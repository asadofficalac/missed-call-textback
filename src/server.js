import { createServer } from 'node:http';
import { loadConfig } from './config.js';
import { normalizePayload } from './normalize.js';
import { TextbackEngine } from './engine.js';

export function createApp(cfg = loadConfig(), engine = new TextbackEngine(cfg)) {
  return createServer(async (req, res) => {
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, dryRun: cfg.dryRun });
    if (req.method !== 'POST' || !req.url.startsWith('/webhook')) return send(404, { error: 'not found' });
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body;
    try { body = raw ? JSON.parse(raw) : {}; }
    catch { body = Object.fromEntries(new URLSearchParams(raw)); } // Twilio posts form-encoded
    const provider = new URL(req.url, 'http://x').searchParams.get('provider') || 'auto';
    const result = await engine.handle(normalizePayload(body, provider));
    return send(200, result);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = loadConfig();
  createApp(cfg).listen(cfg.port, () => console.log(`missed-call-textback listening on :${cfg.port} dryRun=${cfg.dryRun}`));
}
