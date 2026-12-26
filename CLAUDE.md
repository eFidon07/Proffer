@AGENTS.md

# Proffer

Quotation builder: user app, client signing page and admin console. The UI is done and runs on demo data. The backend will be built in this project with Next.js. Read `README.md` for structure and `GO_LIVE.md` for what is left before launch.

## Commands

- `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`
- `npm run build` needs `NEXT_PUBLIC_API_URL`, or `DEMO_BUILD=1` for a demo build.
- Run lint, typecheck and build before calling work finished. There is no test suite yet.

## Rules for this project

- Brand fonts are Libre Baskerville (headings) and DM Sans (everything else, including money). Neither has the naira sign, so keep the fallbacks in `globals.css` and `lib/design.ts`.
- Use the colour tokens in `src/app/globals.css`. Main colour: `brand-600`.
- Check the current docs before using or upgrading a package, and use the newest version that works. TypeScript stays on 6.x until `eslint-config-next` supports 7.
- Backend calls belong in `src/lib/api/http.ts` and `src/lib/api/auth.ts`, not in components. Keep `mock.ts` working with the same interface.
- Calculate totals only with `src/lib/money.ts`.
- `src/components/quote/document.tsx` draws the editor, thumbnails, client page and print. After changing it, check all five layouts on a phone width and as a PDF.
- Read `params` and `searchParams` inside `<Suspense>`. Keep `DataGate` in pages, not layouts.
- Hide UI whose server side does not exist behind `src/lib/features.ts`.
- Bump `quote.revision` whenever something the client can see changes.
- Tick off or update items in `GO_LIVE.md` when work changes them.

## Next up

1. `src/proxy.ts` to protect `/admin` and the user routes. Ask the owner for the session cookie name (or whether it uses tokens) and how admins are identified.
2. Build the backend routes that `http.ts` and `auth.ts` call. The README lists them.
