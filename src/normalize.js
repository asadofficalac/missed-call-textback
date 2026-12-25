// Normalize missed-call payloads from common providers into one shape:
// { callId, from, to, status, provider, receivedAt }
export function normalizePayload(body = {}, providerHint = 'auto') {
  const provider = providerHint !== 'auto' ? providerHint : detectProvider(body);
  if (provider === 'twilio') {
    return clean({
      callId: body.CallSid || body.callId,
      from: body.From || body.from,
      to: body.To || body.to,
      status: mapStatus(body.CallStatus || body.status),
      provider,
    });
  }
  if (provider === 'highlevel') {
    const contact = body.contact || {};
    const call = body.call || body;
    return clean({
      callId: call.id || call.callId || body.id,
      from: contact.phone || call.from || body.phone,
      to: call.to || body.to,
      status: mapStatus(call.status || body.status || body.type),
      provider,
    });
  }
  return clean({
    callId: body.callId || body.id,
    from: body.from || body.phone,
    to: body.to,
    status: mapStatus(body.status),
    provider: 'generic',
  });
}

function detectProvider(body) {
  if (body.CallSid || body.CallStatus) return 'twilio';
  if (body.contact || body.locationId || body.type?.includes?.('call')) return 'highlevel';
  return 'generic';
}

export function mapStatus(raw = '') {
  const s = String(raw).toLowerCase();
  if (['no-answer', 'no_answer', 'missed', 'busy', 'failed', 'canceled', 'cancelled', 'voicemail'].some(k => s.includes(k))) return 'missed';
  if (['completed', 'answered', 'in-progress', 'ringing', 'queued'].some(k => s.includes(k))) return 'answered';
  return s || 'unknown';
}

function clean(e) {
  return { ...e, from: normalizePhone(e.from), to: normalizePhone(e.to), receivedAt: new Date().toISOString() };
}

export function normalizePhone(p) {
  if (!p) return '';
  const digits = String(p).replace(/[^\d+]/g, '');
  return digits.startsWith('+') ? digits : (digits.length >= 10 ? '+' + digits : digits);
}
