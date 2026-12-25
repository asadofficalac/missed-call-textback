export const DEFAULTS = {
  dryRun: true, // safe default: never sends until explicitly disabled
  businessName: 'Your Business',
  messageTemplate: "Hi, this is {business}. Sorry we missed your call. How can we help? Reply here and we will get back to you shortly.",
  channel: 'sms', // sms | whatsapp
  providerWebhookUrl: '', // POST {to, message, channel} JSON; bring your own Twilio/HighLevel/Make/n8n webhook
  logWebhookUrl: '', // optional Sheets/CRM webhook, receives the log record JSON
  logFile: 'logs/missed-calls.csv',
  dedupeWindowMinutes: 60,
  rateLimitPerHour: 30,
  cooldownHoursPerCaller: 24,
  port: 3000,
};

export function loadConfig(env = process.env, overrides = {}) {
  const cfg = { ...DEFAULTS, ...overrides };
  if (env.DRY_RUN !== undefined) cfg.dryRun = env.DRY_RUN !== 'false';
  if (env.BUSINESS_NAME) cfg.businessName = env.BUSINESS_NAME;
  if (env.MESSAGE_TEMPLATE) cfg.messageTemplate = env.MESSAGE_TEMPLATE;
  if (env.CHANNEL) cfg.channel = env.CHANNEL;
  if (env.PROVIDER_WEBHOOK_URL) cfg.providerWebhookUrl = env.PROVIDER_WEBHOOK_URL;
  if (env.LOG_WEBHOOK_URL) cfg.logWebhookUrl = env.LOG_WEBHOOK_URL;
  if (env.LOG_FILE) cfg.logFile = env.LOG_FILE;
  if (env.PORT) cfg.port = Number(env.PORT);
  return cfg;
}

export function renderMessage(cfg, event) {
  return cfg.messageTemplate
    .replaceAll('{business}', cfg.businessName)
    .replaceAll('{from}', event.from || '')
    .replaceAll('{to}', event.to || '');
}
