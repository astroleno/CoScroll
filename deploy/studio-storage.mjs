import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import COS from 'cos-nodejs-sdk-v5';
import bcrypt from 'bcryptjs';

export const prefix = '/CoScroll/studio/';
export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const limit = 96 * 1024 * 1024;
export function insist(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export async function openStorage(directory, origin, local) {
  const secure = new URL(origin).protocol === 'https:';
  insist(secure || new URL(origin).hostname === '127.0.0.1', '网页版需要 HTTPS，回环测试可使用 HTTP');
  const usersPath = process.env.COSCROLL_USERS_FILE;
  insist(usersPath, '请配置 COSCROLL_USERS_FILE');
  await readFile(usersPath);
  const Bucket = process.env.COSCROLL_COS_BUCKET,
    Region = process.env.COSCROLL_COS_REGION;
  const SecretId = process.env.COSCROLL_COS_ID,
    SecretKey = process.env.COSCROLL_COS_KEY;
  const token = process.env.COSCROLL_COS_TOKEN;
  insist(!local || !secure, '本地文件测试仅适用于回环 HTTP');
  insist(
    local ||
      (/^[a-z0-9-]+-\d+$/.test(Bucket || '') &&
        Bucket !== 'tongye-1327162705' &&
        /^ap-[a-z0-9-]+$/.test(Region || '') &&
        SecretId &&
        SecretKey),
    '请配置专用私有 COS 桶及其凭据',
  );
  const cos = local ? null : new COS({ SecretId, SecretKey, SecurityToken: token, Protocol: 'https:' });
  if (cos) {
    const acl = await cos.getBucketAcl({ Bucket, Region }).catch((error) => {
      throw new Error('无法核对专用 COS 桶 ACL：' + (error.statusCode || error.code || '连接失败'));
    });
    insist(acl.ACL === 'private', '草稿桶须使用私有 ACL');
  }
  const db = new DatabaseSync(join(directory, 'studio.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY, revision TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS previews(revision TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, editor TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY, editor TEXT, project TEXT, bytes INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS jobs(revision TEXT PRIMARY KEY, project TEXT, status TEXT, message TEXT);
    UPDATE jobs SET status='queued',message='' WHERE status='running';`);
  await mkdir(join(directory, 'objects'), { recursive: true });
  let attempts = 0,
    reset = 0;
  const cookie = 'coscroll_session';
  const cookieAttrs = '; HttpOnly; SameSite=Strict; Path=' + prefix + (secure ? '; Secure' : '');
  function session(req) {
    const match = (req.headers.cookie || '').match(/(?:^|;\s*)coscroll_session=([a-f0-9]{64})(?:;|$)/);
    return (
      match &&
      db.prepare('SELECT editor FROM sessions WHERE hash=? AND expires>?').get(sha(match[1]), Date.now())
        ?.editor
    );
  }
  async function login(user, password, res) {
    if (Date.now() >= reset) {
      attempts = 0;
      reset = Date.now() + 60000;
    }
    insist(attempts++ < 30, '登录尝试过多，请稍后重试', 429);
    const users = Object.fromEntries(
      (await readFile(usersPath, 'utf8'))
        .trim()
        .split(/\r?\n/)
        .map((line) => line.split(':')),
    );
    insist(Object.hasOwn(users, user) && bcrypt.compareSync(password, users[user]), '账号或密码错误', 401);
    const key = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha(key), user, Date.now() + 8 * 3600000);
    res.setHeader('Set-Cookie', cookie + '=' + key + cookieAttrs + '; Max-Age=28800');
  }
  function logout(req, res) {
    const value = (req.headers.cookie || '').match(/(?:^|;\s*)coscroll_session=([a-f0-9]{64})/)?.[1];
    if (value) db.prepare('DELETE FROM sessions WHERE hash=?').run(sha(value));
    res.setHeader('Set-Cookie', cookie + '=' + cookieAttrs + '; Max-Age=0');
  }
  function get(id) {
    const row = db.prepare('SELECT data FROM drafts WHERE id=?').get(id);
    return row && JSON.parse(row.data);
  }
  function save(d, prior) {
    const result = prior
      ? db
          .prepare('UPDATE drafts SET revision=?,data=? WHERE id=? AND revision=?')
          .run(d.revision, JSON.stringify(d), d.id, prior)
      : db.prepare('INSERT OR IGNORE INTO drafts VALUES (?,?,?)').run(d.id, d.revision, JSON.stringify(d));
    insist(result.changes === 1, '草稿已更新，请重新打开', 409);
  }
  function upload(editor, project, bytes) {
    insist(cos && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= limit, '请选择 96 MiB 以内的 MP3');
    const id = randomUUID(),
      key = 'incoming/' + id,
      now = Math.floor(Date.now() / 1000),
      end = now + 600;
    const time = now + ';' + end;
    const fields = {
      key,
      'Content-Type': 'audio/mpeg',
      acl: 'private',
      'q-sign-algorithm': 'sha1',
      'q-ak': SecretId,
      ...(token ? { 'x-cos-security-token': token } : {}),
    };
    const policy = JSON.stringify({
      expiration: new Date(end * 1000).toISOString(),
      conditions: [
        { bucket: Bucket },
        ...Object.entries(fields).map(([k, v]) => ({ [k]: v })),
        { 'q-sign-time': time },
        ['content-length-range', bytes, bytes],
      ],
    });
    const hmac = (k, v) => createHmac('sha1', k).update(v).digest('hex');
    Object.assign(fields, {
      policy: Buffer.from(policy).toString('base64'),
      'q-key-time': time,
      'q-signature': hmac(hmac(SecretKey, time), createHash('sha1').update(policy).digest('hex')),
    });
    db.prepare('DELETE FROM uploads WHERE expires<?').run(Date.now());
    db.prepare('INSERT INTO uploads VALUES (?,?,?,?,?)').run(id, editor, project, bytes, (end + 600) * 1000);
    return { id, url: 'https://' + Bucket + '.cos.' + Region + '.myqcloud.com/', fields };
  }
  async function receive(id, editor, project) {
    const row = db
      .prepare('SELECT * FROM uploads WHERE id=? AND editor=? AND project=? AND expires>?')
      .get(id, editor, project, Date.now());
    insist(row, '上传已过期，请重新选择文件');
    const Key = 'incoming/' + id;
    const head = await cos.headObject({ Bucket, Region, Key });
    insist(Number(head.headers['content-length']) === row.bytes, '录音长度与声明不符');
    const { Body } = await cos.getObject({
      Bucket,
      Region,
      Key,
      IfMatch: head.headers.etag,
      Range: 'bytes=0-' + (row.bytes - 1),
    });
    insist(Body.length === row.bytes, '录音上传不完整');
    return new File([Body], 'recording.mp3', { type: 'audio/mpeg' });
  }
  async function put(bytes) {
    const hash = sha(bytes);
    if (cos)
      await cos.putObject({
        Bucket,
        Region,
        Key: 'objects/' + hash,
        Body: bytes,
        ContentMD5: createHash('md5').update(bytes).digest('base64'),
        CacheControl: 'private, no-store',
      });
    else await writeFile(join(directory, 'objects', hash), bytes);
    return hash;
  }
  async function read(hash) {
    insist(/^[0-9a-f]{64}$/.test(hash), '无效的对象标识');
    const bytes = cos
      ? (await cos.getObject({ Bucket, Region, Key: 'objects/' + hash })).Body
      : await readFile(join(directory, 'objects', hash));
    insist(sha(bytes) === hash, '对象内容校验失败');
    return bytes;
  }
  async function streamAudio(req, res, hash) {
    insist(cos && /^[0-9a-f]{64}$/.test(hash), '无效的录音对象');
    const range = req.headers.range;
    insist(!range || /^bytes=(?:\d+-\d*|-\d+)$/.test(range), '无效的音频范围', 416);
    const method = req.method === 'HEAD' ? 'HEAD' : 'GET';
    const { Url } = await new Promise((resolve, reject) =>
      cos.getObjectUrl(
        { Bucket, Region, Key: 'objects/' + hash, Method: method, Expires: 90 },
        (error, result) => (error ? reject(error) : resolve(result)),
      ),
    );
    const abort = new AbortController();
    res.once('close', () => abort.abort());
    const upstream = await fetch(Url, {
      method,
      headers: range ? { Range: range } : {},
      redirect: 'error',
      signal: abort.signal,
    });
    if (![200, 206, 416].includes(upstream.status)) {
      await upstream.body?.cancel();
      throw new Error('私有录音暂时无法读取');
    }
    for (const key of ['content-length', 'content-range', 'accept-ranges'])
      if (upstream.headers.has(key)) res.setHeader(key, upstream.headers.get(key));
    res.writeHead(upstream.status, { 'Content-Type': 'audio/mpeg' });
    if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
    else res.end();
  }
  return { streamAudio, db, local, get, save, session, login, logout, put, read, upload, receive };
}
