import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { prefix, insist } from './studio-storage.mjs';
import { buildPlayer, playerPage } from './studio-preview.mjs';

const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.lrc': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
};
export async function body(req, max) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    insist(size <= max, '请求内容过大', 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function nextPage(value) {
  return /^preview\/[a-f0-9-]{36}\/$/.test(value || '') ? value : '';
}
function loginPage(next, error = '') {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>登录 · 曲目接入台</title>
  <style>*{box-sizing:border-box}body{background:#faf9f5;color:#252b25;margin:12vh auto;padding:20px;max-width:380px;font:16px/1.6 system-ui}h1{font:28px Georgia,serif}label,input,button{display:block;width:100%;margin:12px 0}input,button{font:inherit;padding:9px;border:1px solid #babcb5;border-radius:3px}button{background:#284c3c;color:white}p{color:#903626}</style>
  <h1>CoScroll · 曲目接入台</h1><form method="post" action="${prefix}login"><input type="hidden" name="next" value="${nextPage(next)}"><label>编辑账号<input name="user" autocomplete="username" required></label><label>密码<input type="password" name="password" autocomplete="current-password" required></label><button>登录</button><p role="status">${error}</p></form></html>`;
}
export function sendBytes(req, res, bytes, type) {
  let from = 0,
    to = bytes.length - 1,
    status = 200;
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (match && (match[1] || match[2])) {
      from = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
      to = match[1] && match[2] ? Math.min(to, Number(match[2])) : to;
    } else from = bytes.length;
    if (from > to) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + bytes.length });
      return res.end();
    }
    res.setHeader('Content-Range', `bytes ${from}-${to}/${bytes.length}`);
    status = 206;
  }
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes' });
  res.end(req.method === 'HEAD' ? undefined : bytes.subarray(from, to + 1));
}

export function webRoutes(store, root, origin) {
  let bundle;
  return async function route(req, res, url, reply) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    const path = url.pathname;
    const redirect = (to) => {
      res.writeHead(303, { Location: prefix + to });
      res.end();
    };
    if (path === prefix.slice(0, -1)) {
      redirect('');
      return true;
    }
    insist(path.startsWith(prefix), '未找到页面', 404);
    if (req.method === 'POST') insist(req.headers.origin === origin, '请求来源无效', 403);
    if (path === prefix + 'login') {
      if (req.method === 'POST') {
        const f = new URLSearchParams((await body(req, 4096)).toString());
        try {
          await store.login(f.get('user'), f.get('password') || '', res);
        } catch (e) {
          reply(
            e.status || 500,
            loginPage(f.get('next'), e.status === 429 ? '请稍后重试' : '账号或密码错误'),
            'text/html; charset=utf-8',
          );
          return true;
        }
        redirect(nextPage(f.get('next')));
      } else reply(200, loginPage(url.searchParams.get('next')), 'text/html; charset=utf-8');
      return true;
    }
    const editor = store.session(req);
    if (!editor) {
      if (req.method === 'GET' && (path === prefix || nextPage(path.slice(prefix.length))))
        redirect('login?next=' + encodeURIComponent(nextPage(path.slice(prefix.length))));
      else reply(401, { error: '请重新登录' });
      return true;
    }
    req.editor = editor;
    if (path === prefix + 'logout' && req.method === 'POST') {
      store.logout(req, res);
      redirect('login');
      return true;
    }
    const m = path.slice(prefix.length).match(/^preview\/([a-f0-9-]{36})\/(.*)$/);
    if (!m) return false;
    insist(['GET', 'HEAD'].includes(req.method), '请求方法无效', 405);
    const row = store.db.prepare('SELECT data FROM previews WHERE revision=?').get(m[1]);
    insist(row, '预览不存在', 404);
    const snapshot = JSON.parse(row.data),
      file = decodeURIComponent(m[2]);
    insist(
      !file.includes('\\') && !file.split('/').some((s) => s === '.' || s === '..' || s.startsWith('.')),
      '无效路径',
      404,
    );
    if (!file) {
      reply(200, playerPage(prefix + 'preview/' + m[1], snapshot), 'text/html; charset=utf-8');
      return true;
    }
    let bytes;
    if (file === 'player.js' || file === 'player.css') {
      bundle ||= buildPlayer(root).catch((e) => {
        bundle = null;
        throw e;
      });
      const p = await bundle;
      bytes = Buffer.from(file.endsWith('.js') ? p.js : p.css);
    } else if (Object.hasOwn(snapshot.files, file)) {
      if (!store.local && file.endsWith('.mp3')) {
        await store.streamAudio(req, res, snapshot.files[file]);
        return true;
      }
      bytes = await store.read(snapshot.files[file]);
    } else if (file === 'fonts/InterVariable.woff2') bytes = await readFile(join(root, 'src/app', file));
    else if (/^(fonts|models|textures|icons)\/[\p{L}\d_./ -]+$/u.test(file))
      bytes = await readFile(join(root, 'public', file));
    else throw Object.assign(new Error('资源不存在'), { status: 404 });
    sendBytes(req, res, bytes, types[extname(file)] || 'application/octet-stream');
    return true;
  };
}
