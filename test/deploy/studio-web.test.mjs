import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

let dir, origin, base, child, cookie;
const password = randomBytes(24).toString('hex');
async function start() {
  const port = new URL(origin).port;
  child = spawn(process.execPath, ['deploy/studio.mjs', '--web', '--local-files'], {
    env: {
      ...process.env,
      COSCROLL_USERS_FILE: join(dir, 'users'),
      COSCROLL_STUDIO_ORIGIN: origin,
      COSCROLL_STUDIO_PORT: port,
      COSCROLL_STUDIO_DATA: join(dir, 'data'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => reject(Error('studio exit ' + code)));
    child.stdout.on('data', (line) => {
      if (line.includes('CoScroll')) resolve();
    });
  });
}
async function stop() {
  if (child?.exitCode === null) {
    const done = once(child, 'exit');
    child.kill();
    await done;
  }
}
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'coscroll-web-'));
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  origin = 'http://127.0.0.1:' + socket.address().port;
  base = origin + '/CoScroll/studio/';
  await new Promise((resolve) => socket.close(resolve));
  await writeFile(join(dir, 'users'), 'editor:' + bcrypt.hashSync(password, 4), { mode: 0o600 });
  await start();
});
after(async () => {
  await stop();
  await rm(dir, { recursive: true, force: true });
});
const get = (path, headers = {}) =>
  fetch(new URL(path, base), { headers: { Cookie: cookie || '', ...headers }, redirect: 'manual' });
const post = (path, body, headers = {}) =>
  fetch(base + path, {
    method: 'POST',
    body,
    headers: { Origin: origin, Cookie: cookie || '', ...headers },
    redirect: 'manual',
  });
async function json(res) {
  assert.equal(res.status, 200);
  return res.json();
}
test('登录、草稿修订、冻结音频、重启与退出', async () => {
  assert.equal((await get('list')).status, 401);
  const login = await post('login', new URLSearchParams({ user: 'editor', password }));
  assert.equal(login.status, 303);
  cookie = login.headers.get('set-cookie').split(';')[0];
  const track = await json(await get('track/heart-sutra'));
  const f = new FormData();
  for (const key of ['title', 'artist', 'description', 'recording', 'lyrics', 'base', 'revision'])
    f.set(key, track[key]);
  f.set('anchors', JSON.stringify(track.anchors));
  assert.equal((await post('save/heart-sutra', f, { Origin: 'https://elsewhere.invalid' })).status, 403);
  const d = await json(await post('save/heart-sutra', f));
  assert.equal((await post('save/heart-sutra', f)).status, 409);
  const revision = new FormData();
  revision.set('revision', d.revision);
  const pv = await json(await post('preview/heart-sutra', revision));
  assert.ok(pv.url.endsWith('/' + d.revision + '/'));
  const media = pv.url + track.audio.slice(1);
  const bytes = await get(media, { Range: 'bytes=0-15' });
  assert.equal(bytes.status, 206);
  assert.match(bytes.headers.get('cache-control'), /no-store/);
  assert.equal((await bytes.arrayBuffer()).byteLength, 16);
  const original = await (await get(pv.url + 'projects/heart-sutra.json')).json();
  f.set('revision', d.revision);
  f.set('title', '候选修订');
  const changed = await json(await post('save/heart-sutra', f));
  assert.notEqual(changed.revision, d.revision);
  assert.ok(!changed.opening);
  await stop();
  await start();
  assert.equal((await json(await get('track/heart-sutra'))).title, '候选修订');
  assert.deepEqual(await json(await get(pv.url + 'projects/heart-sutra.json')), original);
  const audio = await readFile('public/audio/lotus-sutra-zanshi.mp3');
  const newTrack = new FormData();
  for (const [key, value] of Object.entries({
    title: '试听',
    artist: '测试',
    description: '',
    recording: '测试版',
    lyrics: '[00:00.00]妙',
    base: '',
    revision: '',
    anchors: '{"0":"妙"}',
  }))
    newTrack.set(key, value);
  newTrack.set('mp3', new Blob([audio]), '测试.mp3');
  const uploaded = await json(await post('save/studio-test', newTrack));
  assert.ok(uploaded.audioHash && uploaded.duration > 0);
  assert.equal((await post('logout', new URLSearchParams())).status, 303);
  assert.equal((await get(media)).status, 401);
  assert.equal((await get(pv.url)).status, 303);
});

test('COS 表单绑定编辑、曲目、对象及大小，冻结对象校验 SHA-256', async (t) => {
  const { default: COS } = await import('cos-nodejs-sdk-v5');
  const { openStorage, sha } = await import('../../deploy/studio-storage.mjs');
  const { createHmac, createHash } = await import('node:crypto');
  const settings = {
    COSCROLL_USERS_FILE: join(dir, 'users'),
    COSCROLL_COS_ID: 'test-id',
    COSCROLL_COS_KEY: 'test-key',
    COSCROLL_COS_BUCKET: 'coscroll-test-1234567890',
    COSCROLL_COS_REGION: 'ap-shanghai',
  };
  const previous = Object.fromEntries(Object.keys(settings).map((k) => [k, process.env[k]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const objects = new Map();
  t.mock.method(COS.prototype, 'getBucketAcl', async () => ({ ACL: 'private' }));
  t.mock.method(COS.prototype, 'putObject', async ({ Key, Body }) => objects.set(Key, Body));
  t.mock.method(COS.prototype, 'headObject', async ({ Key }) => ({
    headers: { etag: '"sample"', 'content-length': objects.get(Key).length },
  }));
  t.mock.method(COS.prototype, 'getObject', async ({ Key, IfMatch }) => {
    if (Key.startsWith('incoming/')) assert.equal(IfMatch, '"sample"');
    return { Body: objects.get(Key) };
  });
  const directory = await mkdtemp(join(dir, 'cos-'));
  const store = await openStorage(directory, 'https://studio.example', false);
  t.after(() => store.db.close());
  const bytes = Buffer.from('upload');
  const ticket = store.upload('editor', 'test', bytes.length);
  const raw = Buffer.from(ticket.fields.policy, 'base64');
  const policy = JSON.parse(raw);
  assert.ok(policy.conditions.some((c) => c.key === 'incoming/' + ticket.id));
  assert.deepEqual(policy.conditions.at(-1), ['content-length-range', bytes.length, bytes.length]);
  const h = (k, s) => createHmac('sha1', k).update(s).digest('hex');
  assert.equal(
    ticket.fields['q-signature'],
    h(h('test-key', ticket.fields['q-key-time']), createHash('sha1').update(raw).digest('hex')),
  );
  objects.set(ticket.fields.key, bytes);
  await assert.rejects(store.receive(ticket.id, 'other', 'test'), /过期/);
  await assert.rejects(store.receive(ticket.id, 'editor', 'other'), /过期/);
  const file = await store.receive(ticket.id, 'editor', 'test');
  const hash = await store.put(Buffer.from(await file.arrayBuffer()));
  assert.equal(hash, sha(bytes));
  assert.deepEqual(await store.read(hash), bytes);
  objects.set('objects/' + hash, Buffer.from('changed'));
  await assert.rejects(store.read(hash), /校验/);
});
