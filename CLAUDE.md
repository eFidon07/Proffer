@AGENTS.md

# Proffer

Quotation builder: user app, client signing page and admin console. The UI and the backend (Next.js routes, MongoDB, Better Auth, hosted on Netlify, with staging on Vercel) are both in this project. Read `README.md` for structure and `GO_LIVE.md` for what is left before launch.

## Commands

- `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`
- `npm run build` needs `NEXT_PUBLIC_API_URL=/api`, or `DEMO_BUILD=1` for a demo build.
- Run lint, typecheck and build before calling work finished. After changing `src/server` or `src/app/api`, also run `npm test` on a fresh build. After changing the editor, sending or the client page, run `npm run test:browser`. The README says how.

## Rules for this project

- Brand fonts are Libre Baskerville (headings) and DM Sans (everything else, including money). Neither has the naira sign, so keep the fallbacks in `globals.css` and `lib/design.ts`.
- Use the colour tokens in `src/app/globals.css`. Main colour: `brand-600`.
- Check the current docs before using or upgrading a package, and use the newest version that works. TypeScript stays on 6.x until `eslint-config-next` supports 7.
- Backend calls belong in `src/lib/api/http.ts` and `src/lib/api/auth.ts`, not in components. Keep `mock.ts` working with the same interface.
- Server code lives in `src/server`; routes only call it. Wrap each one in `route()`, check input with a schema, and include `businessId` from the session in every query.
- Change quotations only through `change()` in `src/server/quotes.ts`.
- What stops a quotation being sent is decided only in `src/lib/send-check.ts`, for both screens and server.
- Quotations arrive in parts. Show `<OlderQuotes />` where totals or lists use them all, and `<MissingQuote />` when one is not found.
- Show buttons that change something only when `useCan()` allows it.
- Never show a price in another currency without converting or clearing it (`src/lib/money.ts`).
- When the browser needs a new outside address, add it to the policy in `next.config.ts`.
- Calculate totals only with `src/lib/money.ts`.
- `src/components/quote/document.tsx` draws the editor, thumbnails, client page and print. After changing it, check all five layouts on a phone width and as a PDF.
- Read `params` and `searchParams` inside `<Suspense>`. Keep `DataGate` in pages, not layouts.
- Hide UI whose server side does not exist. What depends on selling plans goes behind `features.paidPlans` or `isBasic()` in `src/lib/features.ts`.
- Paid time is given only by `settle()` in `src/server/billing.ts`, after asking Paystack.
- Daily work goes in `src/server/daily.ts`. It runs in many 20-second turns each morning, so record that something was done before doing it.
- Netlify stops requests after 60 seconds and answers over 20 MB. Get the visitor's address only from `clientIp()`.
- Images go through `src/server/files.ts` and `src/server/storage.ts` only. R2 is used first, then Cloudinary, then the database. Records hold `/api/files/<hash>`, never a service's own address.
- When a record that holds images changes, call `releaseImages(before, after)`. When it is deleted, call `removeUnusedImages()`.
- Bump `quote.revision` whenever something the client can see changes.
- Server problems go through `report()` in `src/server/report.ts`. Never send personal data to the error tracker.
- When you store something new about people, add it to export and delete in `src/server/privacy.ts` and to `src/app/privacy/page.tsx`.
- Name branches after the work in them, such as `legal-pages-error-tracking-and-data-privacy`. Never use "claude" or random words in a branch name.
- Work reaches people in this order: a branch, `main`, `staging` (moved by GitHub after the checks pass, shown on Vercel), then `production` (live on Netlify). Never commit to `staging` or `production`. Push to `production` only when the user asks for a release.
- Tick off or update items in `GO_LIVE.md` when work changes them.

## Next up

1. Connect the live services: Atlas, Resend, Netlify, Sentry and Paystack. Part 1 of `GO_LIVE.md` lists the steps.
2. Then the rest of Part 1: fill in and legally check the Terms and Privacy Policy, and test a backup of the live database.
