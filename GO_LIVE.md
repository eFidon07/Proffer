# Go-live checklist

Tick items off as you finish them.

- **Part 1, must be done:** launching without these risks people's data, their money, or a product that does not work.
- **Part 2, needs to be done:** launch is possible without these, but finish them before you promote the product.
- **Part 3, final check:** run it on the live address just before you open the doors.

Each item is marked **[UI]** (screens), **[Backend]** (server code, in `src/server` and `src/app/api`), or **[Business]** (a decision, account or document).

---

## Part 1: Must be done

### Set up the services

- [x] **[Business]** Choose the hosting (Netlify), the database (MongoDB) and how sign-in works (built here, with Better Auth).
- [ ] **[Business]** Create the MongoDB Atlas cluster, in AWS N. Virginia, close to where Netlify runs the site. The README has the steps.
- [ ] **[Business]** Create a Resend account and add `RESEND_API_KEY`. Then buy a domain, verify it with Resend, and set `MAIL_FROM`. **Until then, emails reach only you.** Add a DMARC record too, so quotations do not land in spam. The README has the exact record.
- [x] **[Backend]** Send email through Resend, with only its key.
- [ ] **[Business]** Create a Cloudinary account and add its three values, so images do not fill the database. Later, add R2 the same way.
- [ ] **[Backend]** Add every value in `.env.example` to Netlify **before the first deploy**, and mark only the real secrets as secret. Do not set `DEMO_BUILD` for the live site. Use a separate database for Deploy Previews, or turn them off.
- [x] **[Backend]** Create the `staging` and `production` branches. `main` moves `staging` when the checks pass, and only a push to `production` changes the live site.
- [ ] **[Business]** Link `production` to Netlify and `staging` to Vercel, with a separate database and Paystack test keys for staging. The README has the steps.
- [x] **[Backend]** Prepare the app for Netlify: build settings, the daily job, visitor addresses, and its time and size limits.
- [ ] **[Backend]** After the first deploy, run the `daily` function once by hand and check that its log says `200`.
- [x] **[Backend]** Make everything start from environment variables alone, with `npm run check-setup` and `/api/health` to show what is missing.
- [ ] **[Backend]** Open `/api/health` on the live site, then sign up with the address in `ADMIN_EMAIL` and confirm it to become the first admin.
- [x] **[Backend]** Create default records when someone signs up, and load the starter templates, plans and platform settings on first use.

### Sign-in and access

- [x] **[UI + Backend]** Match the paths in `src/lib/api/auth.ts` to your sign-in routes. The forms, error messages and redirects are done. On demo data, any email and password works.
- [x] **[Backend]** Send emails that link to `/reset-password?token=…`, `/confirm-email?token=…` and `/accept-invitation?token=…`. Tokens must be random, expire, and work once. Reset links should last one hour, as the pages say.
- [x] **[Backend]** Return 400, 404 or 410 when one of those tokens is wrong, used or expired, so the page shows "no longer works". For other problems, such as a weak password, return 422 with a `message`, which appears on the form.
- [x] **[Backend]** Start a session when someone signs up or accepts an invitation. Both go straight into the app afterwards.
- [x] **[Backend]** Someone who already has an account cannot accept an invitation, and is asked to use another email address. A person belongs to one business for now.
- [x] **[Backend]** Confirm an address only when the button on `/confirm-email` is pressed, not when the link is opened. Email scanners open links automatically.
- [x] **[Backend]** Give the same reply from forgot password and resend confirmation whether or not the account exists, so nobody can use them to find out who has one.
- [x] **[Backend]** Make `POST /auth/sign-out` end the session on the server and clear the cookie. It is used by both users and admins. The UI side is done.
- [x] **[UI]** Protect the user and admin routes (`src/proxy.ts`), and send people to sign in when their session ends. They return to the page they wanted.
- [x] **[UI]** Show "Admin console" in the account menu to admins only (`shell.tsx`).
- [x] **[Backend]** Check the session, the role and the owner on **every** request. Hiding a page is not protection. Confirm that one business cannot read or change another's records by changing an id.
- [x] **[Backend]** Enforce Owner, Editor and Viewer permissions.
- [x] **[UI]** Hide what a Viewer or Editor may not do. The server refuses it as well.
- [x] **[Backend]** Check the current password before changing it, and sign out other devices.
- [x] **[Backend]** Confirm a new email address before switching to it.
- [x] **[Backend]** Protect cookie-based requests against CSRF, and limit repeated sign-in, sign-up and password-reset attempts.

### Quotations and signatures

- [x] **[UI]** Give quotations long, random ids. Anyone with the link can open the quotation.
- [x] **[UI]** Never show the owner's "Mark as accepted" as the client's signature.
- [x] **[UI]** Keep the business details a quotation was sent with, whatever changes later in the Brand kit.
- [x] **[UI]** Send the revision and total the client saw with each acceptance, and show them the new version if it changed.
- [x] **[UI]** Stop accepted quotations being deleted, and ask for a new date before an expired one is sent.
- [x] **[Backend]** Refuse ids that are too short or belong to another business.
- [x] **[Backend]** Refuse an acceptance with 409 when its `revision` or `total` does not match. Check and save in one step, so an edit cannot slip in between.
- [x] **[Backend]** Refuse to delete accepted quotations, and set `mode: "manual"` on the server whenever the business, not the client, records an acceptance.
- [x] **[Backend]** Store the copy of the brand (`quote.brand`) when a quotation is first sent, and use it on the public route.
- [x] **[Backend]** Return only what the client should see from the public route. Leave out `internalNote` and `activity`. Block drafts, except for the owner's own preview.
- [x] **[Backend]** Stop saves from an old tab overwriting client responses or another person's edits.
- [x] **[Backend]** Lock accepted quotations. Store exactly what was signed, with the time and the signer's details.
- [x] **[Backend]** Recalculate every total on the server, and check expiry before accepting.
- [x] **[Backend]** Assign quotation numbers on the server. Two people creating at once would get the same number today. Do the same for support requests, and never let a new record replace an existing one.
- [x] **[Backend]** Treat everything sent to the public routes as untrusted: validate it, limit its size and limit how often it can be sent.

### Things the UI says it does

- [x] **[UI + Backend]** Email a quotation. People must confirm their own address first, and a business can send 100 a day.
- [x] **[UI + Backend]** "Send reminder", and the automatic reminders in Settings. They need `CRON_SECRET` in Netlify.
- [x] **[Backend]** Email the client when the business replies to a question.
- [x] **[Backend]** Team and user invitations.
- [x] **[Backend]** Suspending a user blocks sign-in and their client links. Removing a reported quotation disables its link.

Hide the button for anything that is not ready, rather than let it pretend.

### Payments

You can launch with the Free plan only and do this later. Nothing is sold until `NEXT_PUBLIC_PAID_PLANS=1`. The README has the steps.

- [ ] **[Business]** Open a Paystack account and finish their business checks. They can take a while, so start early.
- [ ] **[Business]** Watch the credits on Netlify's free plan. The site goes offline when they run out, so move to a paid plan before customers depend on it.
- [ ] **[Backend]** Add the Paystack keys and the webhook address, then test with **test keys** on a preview: card, bank transfer, a declined card, a renewal and a refund. So far this ran only against a pretend Paystack.
- [x] **[UI + Backend]** Pay for a plan on Paystack's page.
- [x] **[Backend]** Change plans only after Paystack confirms the payment.
- [x] **[Backend]** Refund payments, and try failed cards again.
- [x] **[Backend]** Enforce quotations a month and seats. On Free that is **5 quotations a month and one person**. Admins can change the limits under Plans and billing, or move a user to another plan.
- [x] **[Backend]** Enforce what only paid plans include: Pro templates, drawn signatures, automatic reminders and saving templates.
- [x] **[UI]** Load landing page prices from the backend.
- [ ] **[Business]** Decide whether the refund rules drafted in the Terms suit you (section 8, shown once you sell plans), and ask an accountant about VAT on what you charge.
- [x] **[Backend]** Handle disputed payments (chargebacks): stop charging the card, tell the admins, block a second refund and record the result.
- [ ] **[Business]** Turn on dispute emails on the Paystack dashboard as well, and check the first real dispute by hand. Paystack's documentation could not be opened while this was built, so it was tested only against a pretend one.

### Legal and identity

- [ ] **[Business]** Confirm the product name is free to use, then buy the domain. "Proffer" is a placeholder. A quick web search found [another quoting and invoicing product with that name](https://www.producthunt.com/products/proffer), from 2020, so check the trademark registers or choose another name.
- [ ] **[UI]** Update `src/lib/site.ts` with the real name and support email. The current email address does not work.
- [x] **[UI + Backend]** Draft the Terms and the Privacy Policy, link them in the footer, at sign-up and on the client page, and record who agreed to which version.
- [ ] **[Business]** Fill in the gaps: company, registration, address, privacy contact and days you keep backups. They are all in `legal` in `src/lib/site.ts`. Check there that `dataCountries` is right for the accounts you create.
- [ ] **[Business]** Have a lawyer check both pages, then set `legal.reviewed` to `true`. Until then they say that they are drafts.
- [ ] **[Business]** Ask a lawyer about data protection duties and electronic signatures in each country you serve. In Nigeria, start with the Nigeria Data Protection Act.
- [x] **[UI + Backend]** Let people download or delete their data in Settings, and let admins do it for requests by email.
- [ ] **[Business]** Decide who answers privacy requests. The Privacy Policy promises an answer within 30 days.

### Safety net

- [x] **[Backend]** Tell browsers to use HTTPS only. `npm run check-live` confirms it on the live site.
- [x] **[Backend]** Add `npm run backup` and `npm run restore`, and test that the site runs on a restored copy.
- [ ] **[Business]** Run a backup of the live database every week, and restore one to prove it works. Move to an Atlas cluster with automatic backups before customers depend on the site.
- [x] **[UI + Backend]** Send errors to a tracking service, without personal data.
- [ ] **[Business]** Create a Sentry account and add `NEXT_PUBLIC_SENTRY_DSN`. Nothing is tracked until then.
- [x] **[Backend]** Keep secrets out of the front end. A test looks for them in what browsers download. Anything starting with `NEXT_PUBLIC_` is visible to everyone.

---

## Part 2: Needs to be done

### Product

- [x] **[Backend]** Store logos, images and drawn signatures apart from the records.
- [x] **[Backend]** Keep images in Cloudflare R2 or Cloudinary, and move them across when the service changes.
- [x] **[Backend]** Delete old logos and pictures a week after they are replaced (`src/server/files.ts`).
- [x] **[Backend]** Apply closed sign-ups, email confirmation and maintenance mode.
- [x] **[UI + Backend]** Make prices safe in other currencies. Each catalogue item keeps its own currency, changing a quotation's currency offers to convert the prices at a rate you type, and naira templates start without prices when you quote in another currency.
- [x] **[UI + Backend]** Check a quotation before it is sent: a client, at least one item, and payments that add up to 100%.
- [x] **[Backend]** Follow each user's notification choices.
- [x] **[Backend]** Email people about quotations that are about to expire.
- [x] **[Backend]** Write the audit log on the server.
- [x] **[Backend]** Count template use, and calculate the numbers on the admin overview.
- [x] **[UI]** Replace "Admin User" with the signed-in admin's name (`audit.ts` and `shell.tsx`).
- [x] **[UI + Backend]** Load quotations in parts, so that a large business stays under Netlify's 20 MB limit. The app opens with the 500 changed most recently and fetches the rest behind it. Lists show 50 rows at a time. Tested with 1,100.
- [ ] **[UI + Backend]** Later: search on the server instead of in the browser, if a business reaches tens of thousands of quotations.
- [x] **[UI]** Check every claim on the landing page (`src/app/page.tsx`) against what works. Drawn signatures and automatic reminders are described as paid extras once you sell plans.
- [ ] **[Business]** Decide how you will keep the "Priority support" promise of the Business plan. Its requests are marked urgent for you, but someone has to answer them first.

### Quality

- [x] **[Backend]** Test sign-in, privacy between businesses, signing, roles and admin work (`npm test`).
- [x] **[UI]** Add browser tests for the main journey: create, edit, send, accept (`npm run test:browser`). GitHub runs them in Chromium, Firefox and WebKit, the engine inside Safari.
- [ ] **[UI]** Test on real devices: Safari on iPhone and Chrome on Android. The browser tests do not replace a real phone.
- [x] **[UI]** Save a long quotation as a PDF from Firefox. All five layouts were checked with 45 items.
- [ ] **[UI]** Do the same from Safari, which needs a Mac or an iPhone.
- [x] **[UI]** Use the whole editor by keyboard, and check 16 screens with an automatic accessibility scan.
- [ ] **[UI]** Test with a real screen reader, such as VoiceOver on an iPhone.
- [x] **[UI]** Try it on a slow phone connection. On a simulated slow phone, the pages checked showed their content in about 3 seconds.
- [x] **[UI + Backend]** Run lint, type check, build and tests automatically on every push.
- [ ] **[Business]** Optional: in GitHub, protect `main` and `production` so that nothing reaches them until the checks pass.

### Launch readiness

- [x] **[UI]** Keep demo data out of what live visitors download.
- [x] **[UI]** Add a sharing image, `robots.txt` and a sitemap. Client links, the app and the admin console ask search engines not to list them.
- [x] **[UI]** Add security headers, including a Content Security Policy.
- [ ] **[UI]** After the first deploy, share the live address in WhatsApp and check that the picture shows.
- [ ] **[Business]** Add analytics, with cookie consent where the law requires it.
- [ ] **[Business]** Turn on the uptime check: add the variable `SITE_URL` in GitHub. The README says how. Decide who gets the alert.
- [ ] **[Business]** Decide who answers support requests and reviews reported quotations, and how quickly.

---

## Part 3: Final check on the live site

Run `npm run check-live -- https://your-site.com` first and fix what it lists. Then use two new accounts and a real phone. Every line should pass.

- [ ] "Reset demo data" is **not** in the account menu. If it is, the site is running on demo data.
- [ ] `/dashboard` and `/admin` send a signed-out visitor to sign in.
- [ ] A normal user cannot open `/admin` or call an admin route.
- [ ] Account B cannot open or change account A's quotation through the API.
- [ ] Sign up, confirm the email, reset the password and sign in all work.
- [ ] A quotation sent by email arrives in Gmail and Outlook, not in spam.
- [ ] A client opens it on a phone, picks an optional item, asks a question and signs. The owner sees all of it.
- [ ] The signed quotation can no longer be edited or deleted, and its total matches on both sides.
- [ ] Changing the Brand kit does not change a quotation that was already sent.
- [ ] If the owner edits a quotation while the client has it open, the client is shown the new version before signing.
- [ ] A real payment upgrades the plan, and a refund works.
- [ ] A suspended account cannot sign in, and its client links stop working.
- [ ] A team invitation and an admin invitation both arrive, open and lead into the right account.
- [ ] A used or expired reset, confirmation or invitation link shows "no longer works".
- [ ] After signing out, the Back button shows no private data, and the old session cookie is refused by the API.
- [ ] A test error reaches your error tracker, with no email address or client link in it.
- [ ] A test account can download its data and delete itself, and its client links stop working.
- [ ] `/terms` and `/privacy` show no draft notice and no [brackets].
- [ ] You know how to return to the previous version if something breaks.
