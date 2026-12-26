# Go-live checklist

Tick items off as you finish them.

- **Part 1, must be done:** launching without these risks people's data, their money, or a product that does not work.
- **Part 2, needs to be done:** launch is possible without these, but finish them before you promote the product.
- **Part 3, final check:** run it on the live address just before you open the doors.

Each item is marked **[UI]** (screens), **[Backend]** (server code, which will be built in this repository too), or **[Business]** (a decision, account or document).

---

## Part 1: Must be done

### Decide before building the backend

- [ ] **[Business]** Choose where the site and database will be hosted.
- [ ] **[Business]** Choose the database, and how sign-in is handled: built here, or by a provider.
- [ ] **[Business]** Decide who is an admin and how they are identified.

### Connect real data

- [ ] **[UI]** Set `NEXT_PUBLIC_API_URL` in the hosting environment **before building**. Next.js fixes this value at build time. If it is missing, the build now stops. Do not set `DEMO_BUILD` for the live site.
- [ ] **[UI]** Set `NEXT_PUBLIC_SITE_URL` to the live address.
- [ ] **[UI]** Match the paths and field names in `src/lib/api/http.ts` to your backend. The README lists every request.
- [ ] **[Backend]** Only if the API runs on a different address: allow requests from the live site, with cookies (CORS with credentials), or change `http.ts` to send a token.
- [ ] **[Backend]** Create default `brand` and `settings` records when someone signs up. The screens expect both to exist.
- [ ] **[Backend]** Load the starter templates into the database, including the blank one with the id `tpl_blank`. New quotation needs at least one published template. The content is in `src/lib/content/templates.ts`.

### Sign-in and access

- [ ] **[UI + Backend]** Match the paths in `src/lib/api/auth.ts` to your sign-in routes. The forms, error messages and redirects are done. On demo data, any email and password works.
- [ ] **[Backend]** Send emails that link to `/reset-password?token=…`, `/confirm-email?token=…` and `/accept-invitation?token=…`. Tokens must be random, expire, and work once. Reset links should last one hour, as the pages say.
- [ ] **[Backend]** Return 400, 404 or 410 when one of those tokens is wrong, used or expired, so the page shows "no longer works". For other problems, such as a weak password, return 422 with a `message`, which appears on the form.
- [ ] **[Backend]** Start a session when someone signs up or accepts an invitation. Both go straight into the app afterwards.
- [ ] **[Backend]** Decide what happens when an invited person already has an account. The invitation page only handles new accounts, so return an error with a `message`, or ask for a second version of the page.
- [ ] **[Backend]** Use up a confirmation token only on `POST /auth/confirm-email`, never when the link is opened. Email scanners open links automatically.
- [ ] **[Backend]** Give the same reply from forgot password and resend confirmation whether or not the account exists, so nobody can use them to find out who has one.
- [ ] **[Backend]** Make `POST /auth/sign-out` end the session on the server and clear the cookie. It is used by both users and admins. The UI side is done.
- [ ] **[UI]** Create `src/proxy.ts` to protect the user and admin routes, and send people to sign in when a request returns 401.
- [ ] **[UI]** Show "Admin console" in the account menu to admins only (`shell.tsx`).
- [ ] **[Backend]** Check the session, the role and the owner on **every** request. Hiding a page is not protection. Confirm that one business cannot read or change another's records by changing an id.
- [ ] **[Backend]** Enforce Owner, Editor and Viewer permissions. The UI shows these roles but does not limit anyone.
- [ ] **[Backend]** Add `POST /auth/change-password`, which must check the current password. The form in Settings is connected.
- [ ] **[Backend]** Confirm a new email address before switching to it. Settings changes it at once today, and a person's support requests are found by email.
- [ ] **[Backend]** Protect cookie-based requests against CSRF, and limit repeated sign-in, sign-up and password-reset attempts.

### Quotations and signatures

- [x] **[UI]** Give quotations long, random ids. Anyone with the link can open the quotation.
- [x] **[UI]** Never show the owner's "Mark as accepted" as the client's signature.
- [x] **[UI]** Keep the business details a quotation was sent with, whatever changes later in the Brand kit.
- [x] **[UI]** Send the revision and total the client saw with each acceptance, and show them the new version if it changed.
- [x] **[UI]** Stop accepted quotations being deleted, and ask for a new date before an expired one is sent.
- [ ] **[Backend]** Refuse ids that are too short or belong to another business.
- [ ] **[Backend]** Refuse an acceptance with 409 when its `revision` or `total` does not match. Check and save in one step, so an edit cannot slip in between.
- [ ] **[Backend]** Refuse to delete accepted quotations, and set `mode: "manual"` on the server whenever the business, not the client, records an acceptance.
- [ ] **[Backend]** Store the copy of the brand (`quote.brand`) when a quotation is first sent, and use it on the public route.
- [ ] **[Backend]** Return only what the client should see from the public route. Leave out `internalNote` and `activity`. Block drafts, except for the owner's own preview.
- [ ] **[Backend]** Stop saves from overwriting client responses. The UI sends the **whole** quotation when saving, so a save from an old tab could erase a new question or signature. Reject out-of-date saves by comparing `revision`, and accept `status`, `acceptance` and client messages only through routes made for them.
- [ ] **[Backend]** Lock accepted quotations. Store exactly what was signed, with the time and the signer's details.
- [ ] **[Backend]** Recalculate every total on the server, and check expiry before accepting.
- [ ] **[Backend]** Assign quotation numbers on the server. Two people creating at once would get the same number today. Do the same for support requests, and never let a new record replace an existing one.
- [ ] **[Backend]** Treat everything sent to the public routes as untrusted: validate it, limit its size and limit how often it can be sent.

### Things the UI says it does

These buttons show a success message, but nothing happens outside the app until you connect them.

- [ ] **[UI + Backend]** Email a quotation. The Send window (`src/features/quotes/send-dialog.tsx`) does not pass the recipient, subject and message to the backend yet, so it needs its own request.
- [ ] **[UI + Backend]** "Send reminder", and the automatic reminders in Settings. Hidden until `reminders` is on in `src/lib/features.ts`.
- [ ] **[Backend]** Email the client when the business replies to a question.
- [ ] **[Backend]** Team and user invitations.
- [ ] **[Backend]** Suspending a user blocks sign-in and their client links. Removing a reported quotation disables its link.
- [ ] **[Business]** Set up an email sending service, and verify your domain (SPF, DKIM and DMARC) so quotations do not land in spam.

If something will not be ready, hide its button rather than let it pretend.

### Payments

Skip this section if you launch with the Free plan only. Paid plans, refunds and retries are hidden until `paidPlans` and `refunds` are on in `src/lib/features.ts`. Turn each one on only when its items below are done.

- [ ] **[Business]** Open an account with a payment provider that supports your customers' countries.
- [ ] **[UI]** Open checkout from the Plan tab (`settings-view.tsx`). Choosing a plan switches it for free today.
- [ ] **[Backend]** Change plans only after the provider confirms payment by webhook.
- [ ] **[Backend]** Connect refunds and retries (`src/features/admin/billing-view.tsx`).
- [ ] **[Backend]** Enforce plan limits: quotations a month, seats and Pro templates.
- [ ] **[UI]** Load landing page prices from the backend. They come from `src/lib/content/plans.ts`, so an admin's price change does not appear there.

### Legal and identity

- [ ] **[Business]** Confirm the product name is free to use, then buy the domain. "Proffer" is a placeholder that has not been checked.
- [ ] **[UI]** Update `src/lib/site.ts` with the real name and support email. The current email address does not work.
- [ ] **[Business + UI]** Publish Terms and a Privacy Policy, link them in the footer and at sign-up, and record that people agreed. Neither page exists yet.
- [ ] **[Business]** Ask a lawyer about data protection duties and electronic signatures in each country you serve. In Nigeria, start with the Nigeria Data Protection Act.
- [ ] **[Backend]** Provide a way to export and delete a person's data on request.

### Safety net

- [ ] **[Business]** Serve the site and API over HTTPS only.
- [ ] **[Backend]** Turn on automatic database backups, and **restore one** to prove it works.
- [ ] **[UI + Backend]** Send errors to a tracking service. The UI hook is in `src/app/error.tsx`.
- [ ] **[Backend]** Keep secrets out of the front end. Anything starting with `NEXT_PUBLIC_` is visible to everyone.

---

## Part 2: Needs to be done

### Product

- [ ] **[UI + Backend]** Upload logos, images and drawn signatures to file storage. They are saved inside the records today, which makes them large and slow. Start with `readImage()` in `src/lib/utils.ts`.
- [ ] **[UI]** Apply the platform settings that have no effect yet: closed sign-ups, email confirmation, maintenance mode, trial length and support email. They are hidden until `accountRules` is on in `src/lib/features.ts`.
- [ ] **[UI]** Decide how prices work in other currencies. Templates and catalogue prices are in naira amounts, and choosing dollars only changes the sign.
- [ ] **[UI]** Check a quotation before it is sent: a client, at least one item, and payments that add up to 100%.
- [ ] **[Backend]** Follow each user's notification choices.
- [ ] **[Backend]** Write the audit log on the server, then delete `src/features/admin/audit.ts` and its calls.
- [ ] **[Backend]** Count template use, and calculate the numbers on the admin overview.
- [ ] **[UI]** Replace "Admin User" with the signed-in admin's name (`audit.ts` and `shell.tsx`).
- [ ] **[UI + Backend]** Add paging and server-side search once lists reach several hundred records.
- [ ] **[UI]** Check every claim on the landing page (`src/app/page.tsx`) against what works at launch.

### Quality

- [ ] **[UI]** Add automated tests for the totals in `src/lib/money.ts` and the main journey: create, edit, send, accept. None are included.
- [ ] **[UI]** Test on real devices: Safari on iPhone, Chrome on Android, and Firefox. Checks so far used Chromium only.
- [ ] **[UI]** Print and save a PDF from Safari and Firefox, using a long quotation.
- [ ] **[UI]** Test with a screen reader, and use the whole editor by keyboard.
- [ ] **[UI]** Try it on a slow phone connection.
- [ ] **[UI + Backend]** Run lint, type check and build automatically before each release.

### Launch readiness

- [x] **[UI]** Keep demo data out of what live visitors download.
- [ ] **[UI]** Add a sharing image, `robots.txt` and a sitemap.
- [ ] **[UI]** Add security headers, including a Content Security Policy.
- [ ] **[Business]** Add analytics, with cookie consent where the law requires it.
- [ ] **[Business]** Monitor uptime, and decide who gets the alert.
- [ ] **[Business]** Decide who answers support requests and reviews reported quotations, and how quickly.

---

## Part 3: Final check on the live site

Use two new accounts and a real phone. Every line should pass.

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
- [ ] A test error reaches your error tracker.
- [ ] You know how to return to the previous version if something breaks.
