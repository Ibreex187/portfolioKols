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
| `content/about.ts` | About page chapters |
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

## Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `RESEND_API_KEY` | Vercel and `.env.local` | Sends contact-form messages |
| `NEXT_PUBLIC_SITE_URL` | Vercel (Production) | Canonical URL for metadata, OG images, sitemap and robots. Locally it falls back to `http://localhost:3000`. |
| `DATABASE_URL` | Vercel and `.env.local` | Neon **pooled** connection string, used by the app at runtime (`lib/db.ts`). |
| `DATABASE_URL_UNPOOLED` | Vercel and `.env.local` | Neon **direct** connection string, used only by `prisma migrate` (`prisma.config.ts`). |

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
