# Yusuf Ibrahim Kolade: portfolio

My personal portfolio site: projects, case studies, experience, education, skills and a contact form.
Live at <https://portfolio-kols.vercel.app>.

## Stack

- Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript
- Tailwind CSS 4
- Zod for contact-form validation, Resend for sending contact-form email
- Deployed on Vercel

## Content structure

All site copy lives in typed data files, so most updates never touch a component.

| Path | What it holds |
| --- | --- |
| `content/site-config.ts` | Name, headline, tagline, links, CV path, site URL |
| `content/about.ts` | About page chapters: the fallback. The live version is edited at `/admin/about` and stored in Postgres. |
| `content/experience.ts` | Work history |
| `content/education.ts` | Degrees, training and certifications |
| `content/skills.ts` | Skill groups |
| `content/projects/short-projects.ts` | Compact cards shown first on /projects |
| `content/projects/*.ts` | One file per full case study, listed in `index.ts` |
| `content/projects/other-projects.ts` | Smaller projects |
| `lib/types.ts` | Types every content file must satisfy |
| `public/cv.pdf` | The downloadable CV |

## Running it

```bash
npm install
cp .env.example .env.local   # add RESEND_API_KEY to test the contact form
npm run dev                  # http://localhost:3000
```

Other scripts: `npm run lint`, `npm run build`, `npm start`.

To test a production build locally (`npm run build && npm start`), also set
`AUTH_TRUST_HOST=true` for that shell. Auth.js trusts the host automatically
in development and on Vercel, but not under `next start` on your machine,
where admin sign-in would otherwise fail with `UntrustedHost`.

## Admin

`/admin` (GitHub sign-in, one allowlisted account) edits site content without
a redeploy.

- **About** (`/admin/about`): every save is a new version in `AboutVersion` and
  goes live at once; any earlier version can be restored. The public `/about`
  page is static and refreshed on demand (`updateTag("about")`). It falls back
  to `content/about.ts` if the database is not configured, unreachable (3 s
  timeout) or empty.
- **Rate limits** (Postgres `RateLimit` table, `lib/rate-limit.ts`): admin writes
  are limited to 20 per 10 minutes and are refused if the database check fails.
  The contact form is limited to 3 per 10 minutes per IP and falls back to an
  in-memory limiter if the database is unavailable. IPs are stored only as an
  HMAC keyed from `AUTH_SECRET`.

## Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `RESEND_API_KEY` | Vercel and `.env.local` | Sends contact-form messages |
| `NEXT_PUBLIC_SITE_URL` | Vercel (Production) | Canonical URL for metadata, OG images, sitemap and robots. Locally it falls back to `http://localhost:3000`. |
| `DATABASE_URL` | Vercel (Production, set by the Neon integration) and `.env.local` (`dev` branch) | Neon **pooled** connection string, used by the app at runtime (`lib/db.ts`). |
| `DATABASE_URL_UNPOOLED` | Vercel (Production, set by the Neon integration) and `.env.local` (`dev` branch) | Neon **direct** connection string, used only by `prisma migrate` (`prisma.config.ts`). |
| `AUTH_SECRET` | Vercel (Production) and `.env.local` | Encrypts the admin session cookie. Use a different value in each place. |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | Vercel (Production) and `.env.local` | GitHub OAuth app credentials: the **production** app on Vercel, the **local** app in `.env.local`. |
| `ADMIN_GITHUB_ID` | Vercel (Production) and `.env.local` | Numeric GitHub user ID of the only account allowed into `/admin`. It also has to match the login in `lib/admin/allowlist.ts`. If unset, nobody can sign in. |

## Database (Neon)

- **Region:** Neon is in AWS `eu-west-2` (London) and the Vercel Function Region
  is `lhr1` (London). **These must match.** Every page that reads the database
  makes a round trip per query, so a cross-region setup adds latency to each one.
- **Vercel integration:** connected to **Production only**. Preview and
  Development deployments get no database variables, so pages that read the
  database fall back to the static content in `content/`.
- **Branches:**
  - `main` is production.
  - `dev` is for local work, with auto-delete set to **Never**. `.env.local`
    holds the `dev` branch's pooled (`DATABASE_URL`) and direct
    (`DATABASE_URL_UNPOOLED`) URLs.
  - Never point `.env.local` at `main`: `prisma migrate dev` can reset the
    database it targets.
- **New migration (local):** `npm run db:migrate -- --name <change>` creates the
  migration and applies it to `dev`. Commit the `prisma/migrations/` folder.
- **Apply committed migrations to production** (one-off, from a fresh PowerShell
  window):

  ```powershell
  $env:DATABASE_URL_UNPOOLED = Read-Host "Paste main direct URL"
  npm run db:deploy
  Remove-Item Env:DATABASE_URL_UNPOOLED
  ```

  `Read-Host` keeps the URL, which includes the password, out of PowerShell
  history. A variable set in the shell takes priority over `.env.local`, so
  this targets `main`. **Before trusting the result, check the host Prisma
  prints:** it must be the `main` branch's endpoint and must **not** contain
  `-pooler`. `migrate deploy` only applies committed migrations and never
  resets data.

## Maintenance

### `effect` override (temporary)

`package.json` has `"overrides": { "effect": "3.22.6" }`. Prisma 7.10.1's CLI
(`prisma` → `@prisma/config`) pins `effect@3.20.0`, which has a high-severity
ReDoS advisory ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw)).
It only runs inside Prisma CLI commands, which read our own `prisma.config.ts`,
so it is not reachable from site traffic. The override is there to keep
`npm audit` at zero. `npm audit fix --force` would downgrade Prisma to 6.x instead.

**Remove the override** once a Prisma release depends on `effect` ≥ 3.22.0
(check with `npm view @prisma/config@<version> dependencies`). After removing
it, run `npm install`, `npm audit`, `npx prisma validate` and `npx prisma generate`.

### Install-script approvals

npm 11 only runs dependency install scripts listed under `allowScripts` in
`package.json`. Entries are pinned to exact versions (`prisma@7.10.1`), so
after upgrading Prisma or eslint's `unrs-resolver`, run `npm install-scripts ls`
and approve the new versions with `npm install-scripts approve <pkg>`.
