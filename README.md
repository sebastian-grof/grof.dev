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
