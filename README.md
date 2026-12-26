# Proffer

A quotation builder. Businesses create branded quotations from ready-made templates, send them to clients, and see when they are opened, questioned or signed. An admin console runs the platform behind it.

The UI and the backend are both in this repository. The UI also runs on its own, with demo data in the browser. **Before launch, work through [GO_LIVE.md](GO_LIVE.md).** It lists what must be done and what needs to be done.

"Proffer" is a placeholder name: change it in `src/lib/site.ts`, and replace the mark in `src/components/ui/misc.tsx` and `src/app/icon.svg`.

## Run it

**The demo**, with no database: `npm install`, then `npm run dev`, and open http://localhost:3000. Any email and password works. To start over, open the account menu and choose **Reset demo data**.

**The real thing:**

1. Create a free cluster at [MongoDB Atlas](https://www.mongodb.com/atlas). A database on your own computer also works, but it must run as a replica set.
2. Copy `.env.example` to `.env.local` and fill it in. Put your own address in `ADMIN_EMAIL`.
3. Run `npm run check-setup`. It tries the database, the email service and Paystack, and says what is wrong. It sends nothing and charges nobody.
4. Run `npm run dev` and sign up. Until `RESEND_API_KEY` is set, emails such as "Confirm your email" appear in the terminal.
5. Open the link that confirms your address. That makes you the first admin. Sign in at `/admin-login`.

The first request creates the indexes, the starter templates, the plans and the platform settings.

| Command | What it does |
| --- | --- |
| `npm run build` then `npm start` | Production build. Needs `NEXT_PUBLIC_API_URL`, or `DEMO_BUILD=1` to build a demo on purpose |
| `npm run test:browser` | Goes through the main journey in a real browser. See [Tests](#tests) |
| `npm test` | Runs the built site against a test database. See [Tests](#tests) |
| `npm run check-setup` | Tries every setting and says what is missing or wrong |
| `npm run check-live -- https://your-site.com` | Looks at the live site from outside and lists what is not ready |
| `npm run backup` | Saves the database to a file in `backups/`. See [Backups](#backups) |
| `npm run restore -- file` | Puts such a file into an empty database |
| `npm run make-admin -- email` | Gives an account admin rights. Add `--remove` before the email to take them away |
| `npm run lint` | ESLint, including the React Compiler rules |
| `npm run typecheck` | Generates route types, then runs TypeScript |

| Side | Start at |
| --- | --- |
| Marketing page | `/` |
| User app | `/dashboard` |
| Admin console | `/admin` |
| What a client sees | `/q/q_47` (demo) |

## Stack

| Package | Used for |
| --- | --- |
| Next.js 16 (App Router, Turbopack, Cache Components) | Routing and rendering |
| React 19 | UI |
| Tailwind CSS 4 with `@tailwindcss/turbopack` | Styling. The theme lives in CSS; there is no `tailwind.config` |
| Base UI (`@base-ui/react`) | Accessible dialogs, menus, tabs and switches, unstyled |
| `@dnd-kit/react` | Drag to reorder, by mouse, touch or keyboard |
| MongoDB driver 7 | Database. Better Auth does not support version 8 yet |
| Better Auth | Accounts, passwords and sessions |
| Zod 4 | Checks every request |
| aws4fetch | Signs requests to R2 |
| Sentry | Error tracking, when `NEXT_PUBLIC_SENTRY_DSN` is set |
| Resend | Sends email, through its web interface |
| Nodemailer | Sends email through any other SMTP service |
| Zustand 5 | Client state |
| Sonner | Toasts |
| Lucide | Icons |
| Fontsource 6 | Self-hosted fonts, so builds never call Google Fonts |

Every package was at its newest release when this was built, with two exceptions. **MongoDB's driver is on 7.x**, the newest that Better Auth accepts. **TypeScript is on 6.x** because `eslint-config-next` depends on `typescript-eslint`, which refuses to run on TypeScript 7. Next.js itself builds with 7, so upgrade when linting supports it.

Next.js ships its documentation inside the package, at `node_modules/next/dist/docs`. Read it before changing routing or caching, because this version differs from older tutorials.

## Brand

| Role | Token | Value |
| --- | --- | --- |
| Primary, "ledger green" | `brand-600` | `#0e5f56` |
| Dark surfaces, admin sidebar | `brand-900` | `#082c2a` |
| Highlight, "canary" | `canary-300` | `#f2d04b` |
| Support, "rose" | `rose-200` | `#f4c2c9` |
| Text | `ink` | `#14221f` |

Green is the ink of account books. Canary and rose are the second and third sheets of a carbonless quotation pad, which is also what the logo shows.

- **Libre Baskerville** (`font-serif`) is for headings. **DM Sans** (`font-sans`) is for everything else, including all money.
- **Neither font contains the naira sign (₦).** The font stacks fall back to Work Sans and Source Serif for that one character. Keep those fallbacks.
- Lora, Work Sans, Archivo and Source Serif are choices for users' own documents. The app interface does not use them, and browsers download them only when needed.
- Chart colours (`series-1`, `series-2`) were checked for colour-blind separation. Keep them as a pair.

## Features

**User side**
- Dashboard: open value, wins, win rate, time to sign, monthly chart, and a "next steps" list
- Quotations: search, status filters, sorting, bulk archive, delete and export, duplicate
- Editor: click a section in the preview to edit it, drag to reorder, undo and redo, autosave, zoom
- Content: text, items, totals, timeline, payment schedule, image, signature and page-break sections
- Layout: five layouts, colour, typefaces, table style, spacing, paper, cover page
- Optional items that the client can tick, with a live total
- Templates by industry, previewed in the user's own brand, plus "Save as template"
- Brand kit, with an offer to update existing drafts
- A check before sending: a client, at least one item, and payments that add up to 100%
- Prices keep their currency. Changing it on a quotation offers to convert them
- Send by email, WhatsApp or link; renew expired quotations; conversation and activity for each quotation
- Clients, catalogue, team, notifications, help and support requests

**Client page** (`/q/[id]`, no account): accept with a typed or drawn signature, decline, ask a question, save a PDF, report

**Admin side**
- Overview, users (invite, suspend, change plan, notes), and template management with the full editor
- Reported quotations, support inbox, payments, plan editing
- Announcements that appear in the user app, platform settings, audit log

**Off until you turn it on:** selling plans (prices, checkout, trials, and what only paid plans include). Set `NEXT_PUBLIC_PAID_PLANS=1` once Paystack is set up. Until then everyone gets every feature within the Free limits.

## Structure

```
src/
  app/
    page.tsx               Landing page
    terms/  privacy/       Legal pages. Drafts until `legal.reviewed` is true in lib/site.ts
    (auth)/                Sign-in pages, plus the three opened from emails
    (user)/(main)/         User screens with the sidebar
    (user)/quotes/[id]/edit   Full-screen editor
    admin/(main)/          Admin screens with the sidebar
    admin/templates/[id]/edit
    q/[id]/                Client page
    api/                   Backend routes
  proxy.ts                 Sends signed-out visitors to sign in
  server/                  The backend. See "How the backend works"
  components/
    ui/                    Buttons, fields, dialogs, tables
    quote/                 Document renderer, scaling, design controls
    charts/                Bar charts
    shell/                 Sidebar layouts and the loading gate
  features/                One folder per area; pages only import from here
  lib/
    api/                   How the UI calls the backend, or the demo
    content/               Starter templates and plans, used by the landing page and the demo
    mock/                  Demo records. Downloaded only when the site runs on demo data
    features.ts            Whether plans are for sale, and what Free leaves out
    types.ts  money.ts  design.ts  quotes.ts
  stores/app-store.ts      Client state with optimistic saves
netlify/functions/daily.mts   Starts the daily job
netlify.toml               Build settings for the live site
vercel.json                Settings for staging
scripts/                   check-setup, check-live, make-admin, and backup and restore
.github/workflows/         The checks that run on every push, and the uptime check
tests/                     Backend tests, and browser tests in tests/browser
```

## How quotations stay trustworthy

- **Sent quotations keep their business details.** Sending stores a copy of the Brand kit in `quote.brand`. Later Brand kit edits change drafts only, until the owner chooses **Apply my brand** in the editor.
- **Clients accept exactly what they saw.** `quote.revision` goes up with every change a client could see. An acceptance names the revision and total on screen. If either is out of date, the answer is 409 and the client is shown the new version.
- **Only clients sign.** When the owner marks a quotation as accepted, it is stored with `mode: "manual"`, and the document says it was not signed by the client.
- **Accepted quotations cannot be deleted**, only archived.
- **Expired quotations need a new date** before they can be sent again.

## How saving works

Every change goes through `src/stores/app-store.ts`. It shows on screen at once, then saves. Changes to the same record are sent one after another, so a slow save cannot overwrite a newer one. If a save fails, only that record goes back. The editor also saves when the tab is hidden or closed, and the browser asks before closing while something is unsaved.

## How quotations load

`/api/data` brings the 500 quotations changed most recently, or fewer if they are large (about 6 MB). The store then fetches older ones from `/api/quotes`, part by part, until it has them all. Totals, search and export work on the whole set, so `OlderQuotes` tells people while some are still missing. Use `MissingQuote` when a quotation is not in the store, because it may still be on its way.

## How the backend works

Routes in `src/app/api` are thin. The work is in `src/server`:

| File | Job |
| --- | --- |
| `db.ts` | Connection, collections, indexes and first records. Raise `SCHEMA` when `prepare` changes |
| `auth.ts` | Better Auth settings: passwords, sessions, email links, attempt limits |
| `session.ts` | Who is asking, their business, and what they may do |
| `http.ts` | Wraps every route: checks the origin, limits size, turns errors into a `message` |
| `schemas.ts` | What each request may contain |
| `data.ts` | Loads everything, and saves everything except quotations |
| `quotes.ts` | Saving, emailing, viewing and signing quotations |
| `invitations.ts` | Team and account invitations, and admin sign-in |
| `files.ts` | Moves images out of records, deletes ones no longer used, and moves them between stores |
| `storage.ts` | Talks to R2 and Cloudinary, and chooses between them |
| `privacy.ts` | Downloads or deletes everything about a person |
| `report.ts` | Logs a problem and sends it to the error tracker |
| `mail.ts` | Email |
| `billing.ts` | Checkout, renewals, refunds, plans that end |
| `paystack.ts` | Calls to Paystack, and webhook signatures |
| `reminders.ts` | Client reminders and expiry warnings |
| `daily.ts` | The daily job |

| Route | Purpose |
| --- | --- |
| `GET /api/data?scope=app` or `admin` | Everything that side shows, in one request |
| `PUT` and `DELETE /api/data/:collection/:id` | Creates, replaces or deletes one record |
| `PUT /api/data/brand`, `settings`, `platform` | Saves a single record |
| `POST /api/quotes/:id/send` | Emails a quotation, then marks it as sent |
| `GET /api/public/quotes/:id` | What a client sees. No sign-in |
| `POST /api/public/quotes/:id/responses` | A client opens, asks, accepts, declines or reports |
| `GET /api/files/:hash` | Logos, images and signatures |
| `POST /api/billing/checkout`, `confirm`, `plan` | Pay for a plan, check a payment, move to a smaller plan |
| `POST /api/paystack/webhook` | Paystack reports a payment or refund |
| `GET /api/account/export`, `POST /api/account/delete` | Someone's own data. Deleting asks for the password |
| `GET /api/admin/users/:id/export` | The same file, for an admin answering a request |
| `GET /api/health` | 200 when the database answers and nothing is missing. Otherwise 503, with the names of the missing settings |
| `GET /api/jobs/daily` | The daily job. Needs `CRON_SECRET` |
| `/api/auth/*`, `POST /api/admin/sign-in` | Accounts. Most are Better Auth's own routes |

Rules to keep when you change it:

- **Every query for business data includes `businessId`.** It always comes from the session, never from the request.
- **The server decides, the UI suggests.** The UI sends whole quotations. `saveQuote` takes only what a business may change, so an old tab cannot remove a client's question or signature.
- **Quotations change only through `change()`.** It saves only if nobody else has written since it read, and otherwise starts again.
- **Mark errors people should read with `HttpError`.** Anything else is logged and shown as "Something went wrong".
- **Roles:** Viewers read. Editors also manage quotations, clients, the catalogue and their own templates. Only the Owner changes the Brand kit, the quotation defaults and the team.
- **Images** are stored once, under their hash. The `files` collection notes where each one is. See [Images](#images). They are deleted with the quotation or account that used them. A picture that was replaced is deleted a week later, so an undo still works.

`src/proxy.ts` sends signed-out visitors to sign in. It only checks that a cookie exists, so the real checks are in the API.

## Payments

Paystack takes the money. Proffer keeps the dates, so prices can be edited in the admin console without touching Paystack.

- **Paying:** the owner pays for one month on Paystack's page. Moving to a larger plan takes off what is left of the time already paid for. Moving to a smaller one waits until that time ends.
- **Renewing:** a card that Paystack can charge again is charged by the daily job, up to a day before the month ends. If it fails, it is tried on four days in total, then the business moves to Free. Bank transfer and USSD cannot renew by themselves, so those owners get an email three days before, and three days' grace after.
- **Only `settle()` gives paid time**, and only after asking Paystack what happened. A webhook or a returning customer just prompts that question, so a payment counts once however often it is reported.
- **Refunds** are full, from **Plans and billing** in the admin console. The time bought ends when Paystack confirms the refund.
- **Free leaves out** Pro templates, drawn signatures, automatic reminders and saving templates (`isBasic()`). If a team is larger than its plan, only the owner can make changes.

To turn payments on:

1. Open a Paystack account and finish their business checks.
2. In the Paystack dashboard, set the webhook address to `https://your-site/api/paystack/webhook`, and generate a **webhook signing secret**.
3. Add the Paystack values and `NEXT_PUBLIC_PAID_PLANS=1` in Netlify, then deploy again. Try it with test keys on a preview first.

## Images

| Values that are set | New images go to |
| --- | --- |
| All four `R2_` values, with or without Cloudinary | Cloudflare R2 |
| Only the three `CLOUDINARY_` values | Cloudinary |
| Neither | The database |

Records only ever hold `/api/files/<hash>`, and the site fetches the image from wherever it is. So both services stay private, neither needs a domain, and changing service breaks no quotation.

**To move from Cloudinary to R2:** add the R2 values, keep the Cloudinary ones, and deploy. New images go to R2 at once, and the daily job moves the rest. When `/api/health` shows `"toMove":0`, remove the Cloudinary values and deploy again.

Give test sites their own database name. It is the folder their images go in, so deleting something on a test site cannot touch live images.

To add another service, write its `put`, `get` and `remove` in `src/server/storage.ts`.

## Personal data

- **Download:** Settings, Profile, **Your data**. Owners get the whole business. Other team members get only their own details, because the records belong to the owner.
- **Delete:** in the same place, after giving the password. An owner's deletion takes the business with it, including accepted quotations. Payments stay for the accounts, without a name. Saved cards are forgotten, so nobody is charged again.
- **Requests by email:** in the admin console, open the user and use **Privacy requests**. Admins cannot be deleted until their rights are removed with `make-admin --remove`. If they are in `ADMIN_EMAIL`, clear that first, or they become an admin again.
- **Clients** should ask the business that sent the quotation. The business can delete the client and any quotation that was not accepted.
- **New data?** If you add a collection that holds anything about people, add it to both halves of `src/server/privacy.ts`, and to the Privacy Policy.

**Terms and Privacy Policy:** company details come from `legal` in `src/lib/site.ts`, where empty values show in [brackets]. When the wording changes, change `legal.updated` too. Each new account stores the version it agreed to.

## Error tracking

Set `NEXT_PUBLIC_SENTRY_DSN` and build again. Errors in the browser, in pages, in routes and in the daily job then go to Sentry. While it is empty, nothing is sent and visitors do not download Sentry.

`src/lib/scrub.ts` turns off everything personal that Sentry collects by default, then removes email addresses, client links and tokens from what is left. In server code, call `report()` instead of `console.error`.

## The daily job

`netlify/functions/daily.mts` calls `/api/jobs/daily` every ten minutes from 8:00 to 9:50 in Lagos. Each turn works for up to 20 seconds and the next one carries on. It reminds clients, warns businesses about quotations that are about to expire, renews plans and ends unpaid ones. Every step records what it did first, so running it twice does nothing twice. To run it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/jobs/daily
```

A client gets at most two automatic reminders for each validity date, and none while their own question is waiting for an answer.

## Email

Set `RESEND_API_KEY` and email works. Until `MAIL_FROM` is set, Resend's test address is used, and **emails reach only the address you joined Resend with**. `/api/health` then says `"testing":true`.

**To reach everyone:** buy a domain, add it at [resend.com/domains](https://resend.com/domains), copy the records it shows to where you bought the domain, and wait for **Verified**. Then set `MAIL_FROM`, such as `hello@yourdomain.com`, and deploy again.

| Email | Without it |
| --- | --- |
| Confirm your address, after sign-up or changing it | People can sign in, but cannot email quotations, and nobody becomes the first admin |
| Reset password | Someone who forgets a password is locked out |
| Team and user invitations | Nobody can join a business |
| Quotations, replies to a client's question, reminders to clients | Copy the link and send it yourself. Automatic reminders do not go out |
| News about a quotation: opened, accepted, question, about to expire | It still shows in the app |
| Payments, renewals, refunds and disputes | Owners still see most of it in the app, but admins miss refund problems and disputes |
| Support replies, and accounts that were deleted | Support replies still show under Help |

Resend's free plan sends 100 emails a day and 3,000 a month **for the whole site**. The app lets one business send 100 quotations a day, so move to a paid plan as you grow.

**To stay out of spam:** where you bought the domain, also add a TXT record named `_dmarc` with the value `v=DMARC1; p=none;`. It tells Gmail and Outlook that you have a rule for emails sent in your name. `npm run check-live` looks for it.

To use another service, leave `RESEND_API_KEY` empty and fill in the `SMTP_` values.

## Backups

Atlas's free cluster makes no backups by itself. Until you pay for one that does, run `npm run backup` with the live `MONGODB_URI`, at a quiet time and at least weekly. The file holds personal data, so keep it somewhere private. Git ignores the `backups` folder. Images are in it only while they are stored in the database.

To restore, name a new database in `MONGODB_URI`, such as `proffer_restored`, and run `npm run restore -- backups/<file>`. It refuses a database that already holds something. Everyone has to sign in again afterwards.

## Uptime

`.github/workflows/uptime.yml` opens `/api/health` every half hour. It does nothing until you add the site's address in GitHub: **Settings > Secrets and variables > Actions > Variables**, with the name `SITE_URL` and a value such as `https://your-site.com`.

When the check fails, GitHub emails the person who last changed the schedule in that file. GitHub can start it late, and turns it off after 60 days without changes to a public repository. Once customers depend on the site, use a monitoring service on `/api/health` instead. It answers 200 when all is well and 503 when not.

## Tests

`npm test` starts the built site with pretend copies of the services it uses. It tests sign-in, privacy between businesses, signing, roles, admin work, payments, reminders, images, email and backups. It needs a MongoDB replica set used only for tests, and erases the databases on it whose names start with `proffer_test` each time. GitHub runs these tests, lint, the type check and a build on every push (`.github/workflows/checks.yml`).

```bash
NEXT_PUBLIC_API_URL=/api NEXT_PUBLIC_PAID_PLANS=1 NEXT_PUBLIC_SITE_URL=http://localhost:3000 npm run build
TEST_MONGODB_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" npm test
```

`npm run test:browser` uses the same build and database, and goes through the main journey in a real browser: create, edit, send, accept, what a Viewer sees, and an account with over a thousand quotations. It also fails if the Content Security Policy blocks something. Run `npx playwright install chromium` once first. Set `BROWSERS=chromium,firefox,webkit` to test all three, as GitHub does.

## Branches and releases

| Branch | What happens on a push | Site |
| --- | --- | --- |
| Any other branch | GitHub runs the checks | None |
| `main` | GitHub runs the checks. If they pass, it moves `staging` to the same commit | None |
| `staging` | Vercel deploys it. GitHub does the pushing, so never commit here yourself | Staging, for testing |
| `production` | Netlify deploys it | Live, for customers |

**To release**, try the change on staging, then send exactly that version live:

```bash
git fetch origin
git push origin origin/staging:production
```

If it goes wrong, open **Deploys** in Netlify, choose the last good one and publish it. Then fix the problem on `main`. Never commit to `production` directly, or the next release is refused.

## Set up staging on Vercel

Vercel's free plan does not allow commercial use, so staging is only for your own testing. Customers belong on Netlify.

1. Import the repository into Vercel. Under **Settings > Environments > Production**, set the branch to `staging`. Vercel calls it "Production", but it is only your test site.
2. Add the values from `.env.example`. **These must differ from the live site:**
   - `MONGODB_URI`: the same cluster is fine, with another database name, such as `/proffer_staging`. Never use the live one, because testing would change real quotations.
   - `BETTER_AUTH_SECRET` and `CRON_SECRET`: make new ones.
   - `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SECRET`: test keys only.
3. Deploy, then open `/api/health` on the staging address.

`vercel.json` stops Vercel from building other branches, and asks search engines to ignore staging. Reminders and renewals do not run there by themselves. To try them, [run the daily job by hand](#the-daily-job) with staging's address and `CRON_SECRET`.

## Deploy to Netlify

`netlify.toml` holds the build settings, and Netlify adds its Next.js support by itself.

1. **Database:** in Atlas, create a cluster in **AWS, N. Virginia (us-east-1)**. Netlify's free plan runs the site in Ohio, and a database far away makes every page slow. Create a database user with a long random password, and allow access from anywhere (`0.0.0.0/0`), because Netlify's addresses change.
2. **Values:** fill in a copy of `.env.example`. You do not need the live address: Netlify gives it to the build, and links follow when you add a domain and deploy again. Try it with `npm run check-setup`.
3. **Project:** in Netlify, import the repository from GitHub and choose `production` as the branch to deploy. If the project already exists, change the production branch under **Project configuration**, in **Branches and deploy contexts**. Add the values **before the first deploy**. Pasting the whole file works.
4. **Secrets:** mark only these as secret: `MONGODB_URI`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `CRON_SECRET`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `SENTRY_AUTH_TOKEN`, `CLOUDINARY_API_SECRET` and `R2_SECRET_ACCESS_KEY`, and `SMTP_PASSWORD` if you use it. Leave out the ones you have not filled in. Netlify stops a build if a secret shows up in the site's files, so marking a public value, such as `NEXT_PUBLIC_API_URL`, breaks the build.
5. **Previews:** give Deploy Previews a different `MONGODB_URI`, so they never touch real data, or turn them off.
6. **Check:** deploy, then open `/api/health`. It should say `"ok":true`. If not, it names what is missing. After changing a value, deploy again.
   Then run `npm run check-live -- https://your-site.com` on your computer. It looks at the live site as a visitor would, and lists what is not ready: settings, HTTPS, private data, sharing picture, support email, legal pages and the DMARC record.
7. **Admin:** sign up with the address in `ADMIN_EMAIL` and confirm it.
8. **Daily job:** under **Logs > Functions**, open `daily` and choose **Run now**. The log should say `Daily job: 200`.

**Watch the credits.** The free plan allows commercial use and gives 300 credits a month. Each live deploy takes 15, and visits take some too. When they run out, **the whole site goes offline** until the next month or an upgrade. Pushes to `main` and `staging` cost nothing here, so release to `production` in batches, and move to a paid plan before customers depend on the site.

Limits the code already works within: 60 seconds for a request, 30 for a scheduled function, 6 MB for what is sent, and 20 MB for an answer.

**On another host**, call `/api/jobs/daily` every morning with `Authorization: Bearer <CRON_SECRET>`, and repeat while it answers `"unfinished":true`. Put the site behind a proxy that **replaces** the `X-Forwarded-For` header, because attempt limits rely on it.

## Rendering rules

- **Read `params` and `searchParams` inside `<Suspense>`.** Cache Components requires it. The existing pages show the pattern.
- **Keep `DataGate` in the page, not the layout.** In a layout it hides pages from Next.js's instant-navigation checks, which then report errors in development.
- **Pages stay mounted when you leave them.** Next.js hides recent pages instead of removing them, so form state survives. Reset it in the submit handler where a fresh form is expected. The editor is the exception: it starts afresh on each visit, so it cannot save an old copy.
- **Security headers are set in `next.config.ts`.** A new outside service that the browser contacts must be added to the policy there, or the browser blocks it.
- **Search engines** may list only the pages in `src/app/sitemap.ts`. Give any other page `robots: { index: false }`.
- **No `Date.now()` or random values while prerendering.** Demo data is created only in the browser for this reason.

## Extending it

- **New layout:** add an id to `LayoutId` in `types.ts`, a label in `lib/design.ts`, and a component to `layoutMap` in `document.tsx`.
- **New section type:** add it to `BlockType`, then to `BlockView` in `document.tsx`, and to `kinds`, `newBlock` and `BlockForm` in `content-panel.tsx`.
- **New typeface:** install its Fontsource package, import it in `globals.css`, and add it to `fonts` in `lib/design.ts`.

## Known limits

- PDFs come from the browser's print window. For PDF attachments in emails, open `/q/:id?preview=1` with a headless browser on your server.
- `?preview=1` stops a visit from counting as a client view. The app's own preview links use it.
- Everything loads in one request, which suits hundreds of quotations. Add paging before a business has thousands.
- One tax rate and one discount apply to the whole quotation.
- Exchange rates are typed by hand. Nothing looks them up.
- The Content Security Policy allows inline scripts, because pages built in advance need them.
- The interface has a light theme only.
