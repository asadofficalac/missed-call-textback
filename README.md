# missed-call-textback

**A missed call is a lost customer.** When a local service business (roofer, plumber, clinic, salon) cannot answer, the caller usually phones the next business on Google. This small open-source tool fixes that: it receives a missed-call webhook and instantly texts the caller back, so the conversation starts instead of ending.

Zero dependencies. Node.js 18+. **Dry-run by default** — it sends nothing until you explicitly turn live mode on.

## How it works

```
Twilio / HighLevel / any webhook
        │  POST /webhook
        ▼
 normalize ──► dedupe ──► cooldown ──► rate limit ──► text-back
 (Twilio,      (same      (one text    (hourly cap)   via YOUR provider
  HighLevel,    callId)    per caller                   webhook (Twilio,
  generic)                 per 24h)                     HighLevel, Make,
                                                        n8n, WhatsApp…)
        │
        └──► CSV log + optional Sheets/CRM log webhook
```

Bring your own sender: the tool POSTs `{ to, message, channel, business }` JSON to `PROVIDER_WEBHOOK_URL`. That keeps it provider-neutral and keeps your API keys in your own automation, not in this code.

## Quickstart

```bash
git clone https://github.com/asadofficalac/missed-call-textback.git
cd missed-call-textback
npm test          # 10 tests, no network needed
npm run demo      # simulate a Twilio missed call (dry-run, sends nothing)
npm start         # webhook server on :3000
```

Try it:

```bash
curl -X POST localhost:3000/webhook -H 'content-type: application/json' \
  -d '{"CallSid":"CA1","From":"+15551234567","To":"+15559876543","CallStatus":"no-answer"}'
# → {"action":"dry-run","message":"Hi, this is Your Business. Sorry we missed your call…"}
```

## Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `DRY_RUN` | `true` | Set `false` only when ready to send for real |
| `BUSINESS_NAME` | `Your Business` | Used in the message |
| `MESSAGE_TEMPLATE` | see `src/config.js` | Supports `{business}`, `{from}`, `{to}` |
| `CHANNEL` | `sms` | `sms` or `whatsapp` (passed to your provider webhook) |
| `PROVIDER_WEBHOOK_URL` | — | Where the text-back JSON is POSTed in live mode |
| `LOG_WEBHOOK_URL` | — | Optional Google Sheets / CRM webhook for log records |
| `LOG_FILE` | `logs/missed-calls.csv` | Local CSV log |
| `PORT` | `3000` | Server port |

## Webhook formats

- **Twilio**: point the call status callback at `/webhook` (JSON or form-encoded both work).
- **HighLevel**: send a workflow webhook to `/webhook?provider=highlevel` with contact phone + call status.
- **Generic**: `{ "callId", "from", "to", "status": "missed" }`.

Examples in [`examples/`](examples/).

## Safety built in

- Dry-run default; live mode refuses to run without a provider webhook.
- Duplicate webhook deliveries are deduped by call ID.
- One text per caller per 24 hours (configurable cooldown).
- Hourly rate limit so a webhook storm cannot burn your SMS balance.
- No secrets in code; no telemetry; logs stay on your machine unless you set a log webhook.

## Roadmap

- [ ] Business-hours aware messages (open vs closed wording)
- [ ] Two-way reply handling + owner notification
- [ ] Direct Twilio / WhatsApp Cloud API sender adapters
- [ ] Persistent store (SQLite) for dedupe across restarts
- [ ] Docker image

## Contributing

Issues and pull requests welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). If this saved you a lead, a star helps other small businesses find it.

## License

MIT © Muhammad Asad
