import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { renderMessage } from './config.js';

// Core engine. All side effects injectable for tests. Dry-run default:
// records what WOULD be sent, sends nothing.
export class TextbackEngine {
  constructor(cfg, deps = {}) {
    this.cfg = cfg;
    this.fetch = deps.fetch || globalThis.fetch;
    this.now = deps.now || (() => Date.now());
    this.seenCalls = new Map(); // callId -> ts
    this.lastTextByCaller = new Map(); // phone -> ts
    this.sentTimestamps = [];
    this.log = deps.log || ((rec) => this.writeCsv(rec));
  }

  async handle(event) {
    const base = { ...event, action: 'ignored', reason: '' };
    if (event.status !== 'missed') return this.record({ ...base, reason: `status=${event.status}` });
    if (!event.from) return this.record({ ...base, reason: 'missing caller number' });

    const now = this.now();
    if (event.callId && this.seenCalls.has(event.callId)) {
      return this.record({ ...base, action: 'duplicate', reason: 'same callId seen' });
    }
    if (event.callId) this.seenCalls.set(event.callId, now);

    const cooldownMs = this.cfg.cooldownHoursPerCaller * 3600_000;
    const last = this.lastTextByCaller.get(event.from);
    if (last && now - last < cooldownMs) {
      return this.record({ ...base, action: 'cooldown', reason: 'caller already texted recently' });
    }

    this.sentTimestamps = this.sentTimestamps.filter(t => now - t < 3600_000);
    if (this.sentTimestamps.length >= this.cfg.rateLimitPerHour) {
      return this.record({ ...base, action: 'rate-limited', reason: 'hourly limit reached' });
    }

    const message = renderMessage(this.cfg, event);
    const payload = { to: event.from, message, channel: this.cfg.channel, business: this.cfg.businessName };

    if (this.cfg.dryRun) {
      this.markSent(event.from, now);
      return this.record({ ...base, action: 'dry-run', message, payload });
    }
    if (!this.cfg.providerWebhookUrl) {
      return this.record({ ...base, action: 'error', reason: 'PROVIDER_WEBHOOK_URL not set and DRY_RUN=false' });
    }
    const res = await this.fetch(this.cfg.providerWebhookUrl, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (!res.ok) return this.record({ ...base, action: 'error', reason: `provider webhook HTTP ${res.status}`, message });
    this.markSent(event.from, now);
    return this.record({ ...base, action: 'sent', message, payload });
  }

  markSent(phone, now) { this.lastTextByCaller.set(phone, now); this.sentTimestamps.push(now); }

  async record(rec) {
    const out = { timestamp: new Date(this.now()).toISOString(), ...rec };
    await this.log(out);
    if (this.cfg.logWebhookUrl && !this.cfg.dryRun) {
      try { await this.fetch(this.cfg.logWebhookUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(out) }); } catch { /* logging must never break text-back */ }
    }
    return out;
  }

  async writeCsv(rec) {
    const cols = ['timestamp', 'callId', 'from', 'to', 'status', 'provider', 'action', 'reason'];
    const esc = v => `"${String(v ?? '').replaceAll('"', '""')}"`;
    await mkdir(dirname(this.cfg.logFile), { recursive: true });
    await appendFile(this.cfg.logFile, cols.map(c => esc(rec[c])).join(',') + '\n');
  }
}
