// Raw fetch wrapper for the Telegram Bot API.

// Error from a non-2xx Bot API reply. Keeps the HTTP status, Telegram's
// description and its `parameters` (e.g. migrate_to_chat_id) for callers.
export class TelegramError extends Error {
  constructor(method, status, text) {
    super(`telegram ${method} failed: ${status} ${text}`);
    this.name = 'TelegramError';
    this.status = status;
    let body = {};
    try { body = JSON.parse(text); } catch { /* non-JSON body */ }
    this.description = body.description ?? '';
    this.parameters = body.parameters ?? {};
  }
}

// True when the chat can no longer receive messages from the bot: blocked or
// kicked (403), deleted, upgraded to a supergroup, or the bot lost the right
// to post. Network errors, rate limits, 5xx and malformed messages are not.
export function isChatUnreachable(err) {
  if (!(err instanceof TelegramError)) return false;
  if (err.status === 403) return true;
  if (err.status !== 400) return false;
  return /chat not found|upgraded to a supergroup|deactivated|not enough rights|have no rights|CHAT_WRITE_FORBIDDEN/i
    .test(err.description);
}

const TELEGRAM_BASE = 'https://api.telegram.org';

export function createTelegramApi(token) {
  const base = `${TELEGRAM_BASE}/bot${token}`;

  async function callJson(method, payload) {
    const res = await fetch(`${base}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    if (!res.ok) throw new TelegramError(method, res.status, text);
    return JSON.parse(text);
  }

  // multipart/form-data — for sendDocument. WHATWG FormData/Blob is native.
  async function callMultipart(method, fields, file) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, String(v));
    if (file) {
      form.set(
        file.field,
        new Blob([file.body], { type: file.contentType }),
        file.filename,
      );
    }
    const res = await fetch(`${base}/${method}`, { method: 'POST', body: form });
    const text = await res.text();
    if (!res.ok) throw new TelegramError(method, res.status, text);
    return JSON.parse(text);
  }

  return {
    sendMessage: (chatId, text, opts = {}) =>
      callJson('sendMessage', { chat_id: chatId, text, ...opts }),
    sendDocument: (chatId, filename, body, opts = {}) =>
      callMultipart(
        'sendDocument',
        { chat_id: chatId, ...opts },
        { field: 'document', filename, body, contentType: 'application/json' },
      ),
  };
}
