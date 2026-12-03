import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { keepAlive } from '../src/middleware/keepAlive.ts';

async function withServer(fn: (base: string) => Promise<void>) {
  const app = express();
  app.get('/ok', keepAlive(20), async (_req, res) => {
    await new Promise((r) => setTimeout(r, 70));
    res.json({ hello: 'world' });
  });
  app.get('/fail', keepAlive(20), (_req, res) => {
    res.status(500).json({ error: 'boom' });
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await fn(base);
  } finally {
    server.close();
  }
}

test('keepAlive starts a 200 JSON response and still delivers valid JSON', async () => {
  await withServer(async (base) => {
    const r = await fetch(`${base}/ok`);
    assert.equal(r.status, 200);
    const text = await r.text();
    assert.match(text, /^\s+\{/); // heartbeat spaces before the body
    assert.deepEqual(JSON.parse(text), { hello: 'world' });
  });
});

test('keepAlive reports errors in the body', async () => {
  await withServer(async (base) => {
    const r = await fetch(`${base}/fail`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { error: 'boom', failed: true, status: 500 });
  });
});
