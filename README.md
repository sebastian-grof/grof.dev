# grof.dev

Personal site of Sebastian Grof: a terminal-style landing page served by a Cloudflare Worker with static assets.

- `public/index.html` is the whole site (HTML, CSS and the typable terminal script).
- `public/.well-known/discord` is the Discord domain verification file.
- `wrangler.jsonc` deploys `public/` as the `grof-dev` Worker on the `grof.dev` custom domain.

Short links (`/cv`, `/github`, `/ig`) and the `www` → apex redirect are Cloudflare Redirect Rules on the zone, not files here.

## Deploy

```bash
npx wrangler deploy
```

## Message notepad

`message.txt` on the desktop posts to `/api/message`, handled by `src/index.js`,
which emails the text to sebastian@grof.dev through Cloudflare Email Sending
(sender domain `notify.grof.dev`). The `send_email` binding in `wrangler.jsonc`
can only send to that one address. Spam protection: hidden trap field, a
3-second minimum before sending, length limits, and strict limits counted by a
Durable Object (3 messages an hour per visitor, 20 an hour overall).

Run locally with `npx wrangler dev`; emails are simulated and written to
`.wrangler/tmp/email/` instead of being sent.
