import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import COS from 'cos-nodejs-sdk-v5';
import { openStorage } from './studio-storage.mjs';

const dir = await mkdtemp(join(tmpdir(), 'coscroll-cos-check-'));
let store;
try {
  const origin = process.env.COSCROLL_STUDIO_ORIGIN;
  store = await openStorage(dir, origin, false);
  const bytes = randomBytes(64),
    ticket = store.upload('check', 'connection', bytes.length);
  const form = new FormData();
  for (const [key, value] of Object.entries(ticket.fields)) form.set(key, value);
  form.set('file', new Blob([bytes]), 'probe');
  const post = await fetch(ticket.url, {
    method: 'POST',
    headers: { Origin: origin },
    body: form,
    redirect: 'error',
  });
  assert.ok(post.ok, '表单上传失败：HTTP ' + post.status);
  assert.equal(post.headers.get('access-control-allow-origin'), origin, '请将草稿桶 CORS 来源设为接入台域名');
  const received = await store.receive(ticket.id, 'check', 'connection');
  assert.deepEqual(Buffer.from(await received.arrayBuffer()), bytes);
  const hash = await store.put(bytes);
  assert.deepEqual(await store.read(hash), bytes);
  const unsigned = await fetch(new URL('objects/' + hash, ticket.url), { headers: { Range: 'bytes=0-0' } });
  assert.equal(unsigned.status, 403, '请检查私有对象的匿名访问策略');
  const cos = new COS({
    SecretId: process.env.COSCROLL_COS_ID,
    SecretKey: process.env.COSCROLL_COS_KEY,
    SecurityToken: process.env.COSCROLL_COS_TOKEN,
  });
  const location = { Bucket: process.env.COSCROLL_COS_BUCKET, Region: process.env.COSCROLL_COS_REGION };
  const { Body, statusCode } = await cos.getObject({
    ...location,
    Key: 'objects/' + hash,
    Range: 'bytes=1-2',
  });
  assert.equal(statusCode, 206);
  assert.deepEqual(Body, bytes.subarray(1, 3));
  console.log('COS 私有 ACL、浏览器表单签名、CORS、读回摘要、匿名拒绝和 Range 均通过');
  for (const Key of [ticket.fields.key, 'objects/' + hash]) {
    try {
      await cos.deleteObject({ ...location, Key });
    } catch {
      console.log('验证对象保留：' + Key);
    }
  }
} finally {
  store?.db.close();
  await rm(dir, { recursive: true, force: true });
}
