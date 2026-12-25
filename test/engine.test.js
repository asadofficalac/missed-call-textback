import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePayload } from '../src/normalize.js';
import { loadConfig } from '../src/config.js';
import { TextbackEngine } from '../src/engine.js';
import { createApp } from '../src/server.js';

const cfg = (o = {}) => loadConfig({}, { logFile: '/tmp/mct-test.csv', ...o });
const engine = (o = {}, deps = {}) => new TextbackEngine(cfg(o), { log: async () => {}, ...deps });
const missed = { callId: 'CA1', from: '+15551234567', to: '+15559876543', status: 'missed', provider: 'twilio' };

test('normalizes Twilio missed call', () => {
  const e = normalizePayload({ CallSid: 'CA9', From: '+15551234567', To: '+15559876543', CallStatus: 'no-answer' });
  assert.equal(e.status, 'missed'); assert.equal(e.provider, 'twilio'); assert.equal(e.callId, 'CA9');
});
test('normalizes HighLevel payload', () => {
  const e = normalizePayload({ contact: { phone: '15551234567' }, call: { id: 'c1', status: 'missed', to: '+15559876543' } });
  assert.equal(e.status, 'missed'); assert.equal(e.from, '+15551234567');
});
test('dry-run is default and sends nothing', async () => {
  let calls = 0;
  const r = await engine({}, { fetch: async () => { calls++; return { ok: true }; } }).handle(missed);
  assert.equal(r.action, 'dry-run'); assert.equal(calls, 0); assert.match(r.message, /missed your call/);
});
test('answered calls ignored', async () => {
  const r = await engine().handle({ ...missed, status: 'answered' });
  assert.equal(r.action, 'ignored');
});
test('duplicate callId deduped', async () => {
  const e = engine(); await e.handle(missed);
  assert.equal((await e.handle(missed)).action, 'duplicate');
});
test('per-caller cooldown', async () => {
  const e = engine(); await e.handle(missed);
  assert.equal((await e.handle({ ...missed, callId: 'CA2' })).action, 'cooldown');
});
test('hourly rate limit', async () => {
  const e = engine({ rateLimitPerHour: 1, cooldownHoursPerCaller: 0 });
  await e.handle(missed);
  assert.equal((await e.handle({ ...missed, callId: 'CA3', from: '+15550000001' })).action, 'rate-limited');
});
test('live mode posts to provider webhook', async () => {
  let body;
  const e = engine({ dryRun: false, providerWebhookUrl: 'https://example.test/hook' },
    { fetch: async (url, opts) => { body = JSON.parse(opts.body); return { ok: true, status: 200 }; } });
  const r = await e.handle(missed);
  assert.equal(r.action, 'sent'); assert.equal(body.to, '+15551234567'); assert.equal(body.channel, 'sms');
});
test('live mode without webhook errors safely', async () => {
  const r = await engine({ dryRun: false }).handle(missed);
  assert.equal(r.action, 'error');
});
test('server health + webhook end to end (dry-run)', async () => {
  const c = cfg(); const app = createApp(c, engine());
  await new Promise(r => app.listen(0, r));
  const port = app.address().port;
  const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
  assert.equal(health.ok, true);
  const res = await (await fetch(`http://127.0.0.1:${port}/webhook`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ CallSid: 'CA7', From: '+15551234567', To: '+15559876543', CallStatus: 'busy' }),
  })).json();
  assert.equal(res.action, 'dry-run');
  app.close();
});
