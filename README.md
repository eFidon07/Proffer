# Proffer

The UI for a quotation builder. Businesses create branded quotations from ready-made templates, send them to clients, and see when they are opened, questioned or signed. An admin console runs the platform behind it.

This repository is the **front end only**. It runs on demo data in the browser until you connect a backend. **Before launch, work through [GO_LIVE.md](GO_LIVE.md).** It lists what must be done and what needs to be done.

"Proffer" is a placeholder name: change it in `src/lib/site.ts`, and replace the mark in `src/components/ui/misc.tsx` and `src/app/icon.svg`.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run build` then `npm start` | Production build |
| `npm run lint` | ESLint, including the React Compiler rules |
| `npm run typecheck` | Generates route types, then runs TypeScript |

Any email and password works on the sign-in pages. To start over, open the account menu and choose **Reset demo data**.

| Side | Start at |
| --- | --- |
| Marketing page | `/` |
| User app | `/dashboard` |
| Admin console | `/admin` |
| What a client sees | `/q/q_47` |

## Stack

| Package | Used for |
| --- | --- |
| Next.js 16 (App Router, Turbopack, Cache Components) | Routing and rendering |
| React 19 | UI |
| Tailwind CSS 4 with `@tailwindcss/turbopack` | Styling. The theme lives in CSS; there is no `tailwind.config` |
| Base UI (`@base-ui/react`) | Accessible dialogs, menus, tabs and switches, unstyled |
| `@dnd-kit/react` | Drag to reorder, by mouse, touch or keyboard |
| Zustand 5 | Client state |
| Sonner | Toasts |
| Lucide | Icons |
| Fontsource 6 | Self-hosted fonts, so builds never call Google Fonts |

Every package was at its newest release when this was built, with one exception. **TypeScript is on 6.x** because `eslint-config-next` depends on `typescript-eslint`, which refuses to run on TypeScript 7. Next.js itself builds with 7, so upgrade when linting supports it.

Next.js ships its documentation inside the package, at `node_modules/next/dist/docs`. Read it before changing routing or caching, because this version differs from older tutorials.

## How the UI was built, step by step

1. **Scaffolded** with `create-next-app@latest`: TypeScript, Tailwind, ESLint, App Router and `src/`. Then updated the packages the scaffold had pinned to older versions.
2. **Read the bundled docs** for Next.js, Base UI and dnd-kit. Three things shaped the code: Cache Components (see "Rendering rules"), the Tailwind Turbopack loader, and `retry` replacing `reset` in `error.tsx`.
3. **Set the brand** in `src/app/globals.css` as Tailwind theme tokens. See "Brand".
4. **Defined the data shapes** in `src/lib/types.ts`, then the arithmetic in `src/lib/money.ts`, so every screen computes totals the same way.
5. **Built the data layer**: one `Api` interface with a demo version and an HTTP version, and a Zustand store on top. See "Connect your backend".
6. **Wrote the demo content**: 11 templates with real wording and prices, plus sample clients, quotations and admin records. All names are invented.
7. **Built the UI kit** in `src/components/ui`.
8. **Built the document renderer**, `src/components/quote/document.tsx`. One component draws the quotation in the editor, thumbnails, client page and print.
9. **Built the editor** in `src/features/editor`, shared by users (quotations) and admins (templates).
10. **Built the user screens**, then the client page, landing page and sign-in pages.
11. **Built the admin screens**.
12. **Checked it in a browser**: every page on desktop and phone sizes for errors and overflow; the main journeys end to end (template, edit, send, accept, admin actions); and printed PDFs of each layout. This fixed several print and mobile problems, described where relevant below. These were scripted checks and are not included as a test suite.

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
- Send by email, WhatsApp or link; reminders; conversation and activity for each quotation
- Clients, catalogue, team, plans, notifications, help and support requests

**Client page** (`/q/[id]`, no account): accept with a typed or drawn signature, decline, ask a question, save a PDF, report

**Admin side**
- Overview, users (invite, suspend, change plan, notes), and template management with the full editor
- Reported quotations, support inbox, payments and refunds, plan editing
- Announcements that appear in the user app, platform settings, audit log

## Structure

```
src/
  app/
    page.tsx               Landing page
    (auth)/                Sign-in pages, plus the three opened from emails
    (user)/(main)/         User screens with the sidebar
    (user)/quotes/[id]/edit   Full-screen editor
    admin/(main)/          Admin screens with the sidebar
    admin/templates/[id]/edit
    q/[id]/                Client page
  components/
    ui/                    Buttons, fields, dialogs, tables
    quote/                 Document renderer, scaling, design controls
    charts/                Bar charts
    shell/                 Sidebar layouts and the loading gate
  features/                One folder per area; pages only import from here
  lib/
    api/                   The backend connection
    mock/                  Demo content
    types.ts  money.ts  design.ts  quotes.ts
  stores/app-store.ts      Client state with optimistic saves
```

## Connect your backend

1. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL`. The UI then uses `src/lib/api/http.ts` instead of the demo data.
2. Match the `paths` in that file to your routes. If your field names differ from `types.ts`, convert them there, so the screens can keep using the same types.
3. Search the project for `INTEGRATION:` to find the places that need your auth, payment or error-tracking calls.

### Requests the UI makes

For each list below, the UI calls `GET /path` for all items, `PUT /path/:id` to create or replace one, and `DELETE /path/:id`.

| Path | Type |
| --- | --- |
| `/quotations` | `Quote` |
| `/clients` | `Client` |
| `/catalogue-items` | `CatalogueItem` |
| `/templates` | `Template` |
| `/team-members` | `TeamMember` |
| `/notifications` | `Notice` |
| `/tickets` | `Ticket` |
| `/announcements` | `Announcement` |
| `/plans` | `Plan` |
| `/admin/users`, `/admin/payments`, `/admin/reports`, `/admin/audit-log` | `AdminUser`, `Payment`, `Report`, `AuditEntry` |

Single records use `GET` and `PUT` on `/brand`, `/settings` and `/platform-settings`, and `GET` on `/admin/metrics`.

Sign-in requests are in `src/lib/api/auth.ts`:

| Route | Body |
| --- | --- |
| `POST /auth/sign-in`, `POST /admin/auth/sign-in` | `email`, `password` |
| `POST /auth/sign-up` | `name`, `business`, `email`, `password` |
| `POST /auth/sign-out` | None |
| `POST /auth/forgot-password`, `POST /auth/resend-confirmation` | `email` |
| `POST /auth/reset-password` | `token`, `password` |
| `POST /auth/confirm-email` | `token` |
| `GET /auth/invitations/:token` | Returns `Invitation` |
| `POST /auth/invitations/:token/accept` | `name`, `password`. Should also start a session |

Return **400, 404 or 410** when a token is wrong, used or expired, and the page offers a new link. For any other problem, such as a weak password, use 422 with a `message`, which is shown on the form. On demo data, use any token to see these pages, or `?token=expired` to see the failed state.

The client page uses two public routes:

| Route | Purpose |
| --- | --- |
| `GET /public/quotations/:id` | Returns `PublicQuote`. Leave out `internalNote`. Return 404 if withdrawn |
| `POST /public/quotations/:id/responses` | Takes a `ClientResponse` and returns the updated `Quote` |

`PUT` creates records because the UI makes its own ids. If your backend assigns ids, change `save` in `http.ts`. Errors shown to users come from a `message` field in the JSON response.

### What the backend must do itself

The UI shows these, but cannot enforce or perform them:

- **Protect routes.** Nothing is guarded yet, and the account menu links to the admin console for convenience. Check the session in `src/proxy.ts` (the current name for middleware) and check roles on every API request.
- **Use unguessable quotation ids**, since anyone with a client link can open it.
- **Send** emails, reminders and invitations. The Send window currently records the activity only, and the email subject and message are not stored. WhatsApp and Copy link work already.
- **Recalculate totals**, assign quotation numbers, and refuse edits to accepted quotations.
- **Enforce** plan limits, suspensions, removed quotations and platform settings such as maintenance mode and closed sign-ups. Drawn signatures, WhatsApp, client questions and currencies already follow the platform settings in the UI.
- **Write the audit log.** Then delete `src/features/admin/audit.ts` and its calls.
- **Store uploads.** Logos, images and signatures are data URLs for now. Upload the file in `readImage()` (`src/lib/utils.ts`) and return its URL.
- **Paginate.** Lists load in full and are filtered in the browser, which suits hundreds of records. Move search and filters to the server for more.

## Rendering rules

- **Read `params` and `searchParams` inside `<Suspense>`.** Cache Components requires it. The existing pages show the pattern.
- **Keep `DataGate` in the page, not the layout.** In a layout it hides pages from Next.js's instant-navigation checks, which then report errors in development.
- **Pages stay mounted when you leave them.** Next.js hides recent pages instead of removing them, so form state survives. Reset it in the submit handler where a fresh form is expected.
- **No `Date.now()` or random values while prerendering.** Demo data is created only in the browser for this reason.

## Extending it

- **New layout:** add an id to `LayoutId` in `types.ts`, a label in `lib/design.ts`, and a component to `layoutMap` in `document.tsx`.
- **New section type:** add it to `BlockType`, then to `BlockView` in `document.tsx`, and to `kinds`, `newBlock` and `BlockForm` in `content-panel.tsx`.
- **New typeface:** install its Fontsource package, import it in `globals.css`, and add it to `fonts` in `lib/design.ts`.

## Known limits

- PDFs come from the browser's print window. For PDF attachments in emails, open `/q/:id?preview=1` with a headless browser on your server.
- `?preview=1` stops a visit from counting as a client view. The app's own preview links use it.
- One tax rate and one discount apply to the whole quotation.
- Changing the currency relabels prices. It does not convert them.
- The interface has a light theme only.
