// grof.dev: serves the static site from ./public and handles the
// "leave a message" notepad, which emails messages to Sebastian.

import { DurableObject } from 'cloudflare:workers';

const TO = 'sebastian@grof.dev';
const FROM = { email: 'message@notify.grof.dev', name: 'grof.dev message' };
const MAX_LEN = 4000;
const HOUR = 60 * 60 * 1000;
const PER_VISITOR = 3;   // messages per visitor per hour
const PER_EVERYONE = 20; // messages per hour from everyone together
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/message') return handleMessage(request, env, url);
    return env.ASSETS.fetch(request);
  },
};

async function handleMessage(request, env, url) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Only the site itself may post here.
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Forbidden' }, 403);
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return json({ error: 'Bad request' }, 400);
  }

  const raw = await request.text();
  if (raw.length > 16000) return json({ error: 'Too long' }, 413);
  let data;
  try { data = JSON.parse(raw); } catch { return json({ error: 'Bad request' }, 400); }

  // Bot traps: a hidden field people never fill in, and a form sent
  // within 3 seconds of opening the page. Pretend it worked.
  if (data.website) return json({ ok: true });
  if (typeof data.t !== 'number' || data.t < 3000) return json({ ok: true });

  const message = String(data.message ?? '').trim();
  // "From" is free text: a name or an email. Never trusted, never blocks sending.
  const from = String(data.email ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200);
  const replyTo = EMAIL_RE.test(from) ? from : null;
  if (!message) return json({ error: 'Empty message' }, 400);
  if (message.length > MAX_LEN) return json({ error: 'Too long' }, 413);

  // Strict limits, counted one request at a time so bursts can't slip through.
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const allowed = (await hit(env, 'ip:' + ip, PER_VISITOR)) && (await hit(env, 'all', PER_EVERYONE));
  if (!allowed) return json({ error: 'Rate limited' }, 429);

  const country = request.cf?.country || 'unknown';
  const text = `${message}\n\n--\nFrom (as typed, not verified): ${from || '(not given)'}\nCountry: ${country}\nSent from the notepad on grof.dev`;

  try {
    await env.EMAIL.send({
      to: TO,
      from: FROM,
      subject: 'New message on grof.dev',
      text,
      // Lets you press Reply. The address is whatever the visitor typed.
      ...(replyTo ? { replyTo } : {}),
    });
    return json({ ok: true });
  } catch (e) {
    console.error('Email send failed', e?.code, e?.message);
    return json({ error: 'Send failed' }, 502);
  }
}

const hit = (env, name, limit) => env.LIMITER.get(env.LIMITER.idFromName(name)).hit(limit, HOUR);

// One counter per name (a visitor, or "all"). It keeps the times of recent
// messages, refuses once the limit is reached, and wipes itself when idle.
export class MessageLimiter extends DurableObject {
  async hit(limit, windowMs) {
    const now = Date.now();
    const times = ((await this.ctx.storage.get('times')) || []).filter((t) => t > now - windowMs);
    if (times.length >= limit) return false;
    times.push(now);
    await this.ctx.storage.put('times', times);
    await this.ctx.storage.setAlarm(now + windowMs);
    return true;
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
