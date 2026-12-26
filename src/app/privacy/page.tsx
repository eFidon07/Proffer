import type { Metadata } from "next";
import Link from "next/link";
import { Contact, legal, LegalPage, LegalTable, Part } from "@/features/legal/legal-page";
import { features } from "@/lib/features";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy", description: `What ${site.name} stores about people, why, and how to have it removed.` };

// Both are listed while images move from one to the other.
const stores: string[] = [];
if (process.env.R2_BUCKET) stores.push("Cloudflare");
if (process.env.CLOUDINARY_CLOUD_NAME) stores.push("Cloudinary");

const companies: [string, string, string][] = [
  ["Netlify", "Runs the site", "Everything passes through it, including IP addresses"],
  ["MongoDB Atlas", "Stores the data", stores.length ? "Everything we store, except images" : "Everything we store"],
  ...stores.map((name): [string, string, string] => [name, "Stores images", "Logos, pictures and drawn signatures"]),
  [legal.emailProvider, "Sends our emails", "Email addresses, names and the messages"],
];
if (features.paidPlans) companies.push(["Paystack", "Takes payments", "Your email address, the amount, and the card or bank details you give them"]);
if (process.env.NEXT_PUBLIC_SENTRY_DSN) companies.push(["Sentry", "Tells us about faults", "What went wrong, where, and the type of browser. We remove email addresses and private links first"]);

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" lead={`This explains what ${legal.company} (“we”) stores when you use ${site.name}, why, and what you can do about it. We do not sell personal data, show advertising, or track you across other sites.`}>
      <Part title="If you have an account">
        <LegalTable
          head={["What we store", "Why", "How long"]}
          rows={[
            ["Name, email, job title, business name, country and a scrambled password", "To give you an account. This is needed for our agreement with you", "Until you delete the account"],
            ["Quotations, clients, catalogue, templates, logos and images", "To provide the service you asked for", "Until you delete them or the account"],
            ["IP address and browser, each time you sign in", "To keep accounts safe, which is in your interest and ours", "Until the sign-in ends or expires"],
            ["Which Terms and Privacy Policy you agreed to, and when", "To show what was agreed", "Until you delete the account"],
            ["Messages to our support team", "To help you", "Until you delete the account"],
            ...(features.paidPlans ? [["Payments: amount, date, plan, and the last four digits of a card", "To run your plan, and because tax and accounting law asks for records", "As long as that law requires. If you delete the account, we remove your name"] as [string, string, string]] : []),
          ]}
        />
        {features.paidPlans && <p>We never see or store your full card number. Paystack does that.</p>}
      </Part>
      <Part id="clients" title="If someone sent you a quotation">
        <p>The business that sent it gave us your name and contact details, and decides how they are used. We hold them for that business. When you use the page, we also store:</p>
        <ul>
          <li>when you opened it, and anything you write to the business;</li>
          <li>if you accept: your name, your signature, the time, the version and total you saw, and your IP address and browser, as proof of what was agreed;</li>
          <li>for a short time, your IP address, to stop people flooding the page;</li>
          <li>if you report it: your report, which our team reads. We do not tell the business who sent it.</li>
        </ul>
        <p>To see, correct or remove your details, ask the business first, because the quotation is theirs. They may need to keep a signed one. If they do not answer, write to us at <Contact />.</p>
      </Part>
      <Part title="Cookies">
        <p>We use one kind of cookie: it keeps you signed in, and the site cannot work without it. There are no advertising or analytics cookies. If you only open a quotation, we set no cookies.</p>
      </Part>
      <Part id="companies" title="Companies that help us">
        <p>They may use the data only to do this work for us.</p>
        <LegalTable head={["Company", "What it does", "What it handles"]} rows={companies} />
        <p>Some of them store data outside Nigeria, in [countries of your hosting and database regions]. We send data there only in ways the Nigeria Data Protection Act allows, such as under contracts that protect it. We also share data when the law requires it.</p>
      </Part>
      <Part title="Keeping it safe">
        <p>Connections are encrypted, passwords are scrambled so that nobody can read them, and only staff who need it can reach the data. Client links are long and random, but anyone who has one can open the quotation, so share them with care. If a breach is likely to put you at risk, we will tell you and the Nigeria Data Protection Commission as the law requires.</p>
      </Part>
      <Part title="Your rights">
        <p>You can ask to see your data, get a copy to take elsewhere, correct it, delete it, or limit or object to how we use it. If we rely on your consent, you can withdraw it. We do not make decisions about you by computer alone that have a legal or similar effect.</p>
        <ul>
          <li><strong>Copy or delete:</strong> do it yourself under <Link href="/settings">Settings, Profile, Your data</Link>. If you own a business, deleting your account deletes its quotations and clients as well.</li>
          <li><strong>Anything else:</strong> write to <Contact /> from the address on your account. We answer within 30 days.</li>
        </ul>
        <p>Pictures you replace are deleted about a week later. Deleted data can remain in backups until they are overwritten, within [number of days your backups are kept]. If you are not happy with our answer, you can complain to the Nigeria Data Protection Commission at <a href="https://ndpc.gov.ng">ndpc.gov.ng</a>.</p>
      </Part>
      <Part title="Children">
        <p>{site.name} is for businesses. Accounts are for people aged 18 and over.</p>
      </Part>
      <Part title="Changes and contact">
        <p>If we change this policy in a way that matters, we will email account holders first. The responsible company is {legal.company}, {legal.registration}, {legal.address}. Privacy contact: [name of the responsible person], <Contact />.</p>
      </Part>
    </LegalPage>
  );
}
