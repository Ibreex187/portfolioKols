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
