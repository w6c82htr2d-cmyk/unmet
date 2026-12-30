import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redisPipeline } from '../../api/_lib/guard.js';

const NAMES = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN'];

async function connectWith(env) {
  NAMES.forEach((n) => { delete process.env[n]; });
  Object.assign(process.env, env);
  let seen = null;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { seen = { url, auth: init.headers.Authorization }; return { ok: true, json: async () => [{ result: 'PONG' }] }; };
  try { await redisPipeline([['PING']]); } finally { globalThis.fetch = realFetch; NAMES.forEach((n) => { delete process.env[n]; }); }
  return seen;
}

test('storage works with the names Vercel adds (KV_*) and with UPSTASH_*', async () => {
  assert.deepEqual(await connectWith({ KV_REST_API_URL: 'https://kv.test', KV_REST_API_TOKEN: 'k' }), { url: 'https://kv.test/pipeline', auth: 'Bearer k' });
  assert.deepEqual(await connectWith({ UPSTASH_REDIS_REST_URL: 'https://up.test', UPSTASH_REDIS_REST_TOKEN: 'u' }), { url: 'https://up.test/pipeline', auth: 'Bearer u' });
});

test('an address is never paired with the other set\'s token', async () => {
  assert.deepEqual(await connectWith({ UPSTASH_REDIS_REST_URL: 'https://up.test', KV_REST_API_URL: 'https://kv.test', KV_REST_API_TOKEN: 'k' }), { url: 'https://kv.test/pipeline', auth: 'Bearer k' });
  await assert.rejects(connectWith({ UPSTASH_REDIS_REST_URL: 'https://up.test', KV_REST_API_TOKEN: 'k' }), /redis-not-configured/);
});
