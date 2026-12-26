import type { Metadata } from "next";
import Link from "next/link";
import { Contact, legal, LegalPage, Part } from "@/features/legal/legal-page";
import { features } from "@/lib/features";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Terms", description: `The agreement between you and ${site.name}.` };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" lead={`These terms are the agreement between you and ${legal.company} (“we”), which runs ${site.name}. By creating an account you agree to them, for yourself and for the business you act for.`}>
      <Part title="1. Your account">
        <ul>
          <li>You must be at least 18 and allowed to act for your business.</li>
          <li>Give correct details, keep your password private, and tell us at <Contact /> if you think someone else has used your account.</li>
          <li>The person who opens a business account is its owner. The owner decides who joins the team and is responsible for what the team does.</li>
        </ul>
      </Part>
      <Part title="2. What we provide">
        <p>{site.name} helps you write quotations, send them to clients, and see when they are opened, questioned or signed. We work to keep it available and correct, but we do not promise that it will never be interrupted. We may change or remove features. If a change takes away something important that you pay for, we will tell you first.</p>
      </Part>
      <Part title="3. Your quotations are between you and your client">
        <ul>
          <li>We are not a party to your quotations or to any contract that follows from them. We do not check your prices, taxes, terms or promises.</li>
          <li>Check every quotation before you send it. The templates are examples, not legal or tax advice.</li>
          <li>Clients do not pay you through {site.name}. Collecting your money is up to you.</li>
        </ul>
      </Part>
      <Part title="4. Electronic signatures">
        <p>A client accepts by typing or drawing their name. We save the name, the time, the version and total they saw, and their IP address and browser. Nigerian law generally recognises electronic signatures, but some documents need another form, and the law differs between countries. Whether an electronic signature is enough for your document is for you to decide.</p>
        <p>We do not check who a signer is. When you mark a quotation as accepted yourself, the document says so, and it does not count as your client&apos;s signature.</p>
      </Part>
      <Part title="5. What you may not do">
        <ul>
          <li>Send false, misleading or fraudulent quotations, or pretend to be someone else.</li>
          <li>Send unwanted messages, or contact people who have asked you to stop.</li>
          <li>Upload anything unlawful, or anything you have no right to use.</li>
          <li>Try to break, overload or get around the limits or security of the service.</li>
          <li>Resell the service without our written agreement.</li>
        </ul>
        <p>Anyone who receives a quotation can report it. We may remove a quotation or suspend an account that breaks these terms. Unless the law or someone&apos;s safety prevents it, we will tell you why, and you can ask us to look again.</p>
      </Part>
      <Part title="6. Your content and your clients' details">
        <p>What you put into {site.name} stays yours. You let us store it, show it and send it, only as needed to run the service for you.</p>
        <p>For your clients&apos; personal details, you decide why and how they are used, and we handle them on your instructions. In data protection law, you are the controller and we are the processor. So:</p>
        <ul>
          <li>You need a lawful reason to add someone&apos;s details, and you answer their questions and requests about them.</li>
          <li>We use those details only to provide the service, keep them confidential and secure, and help you answer requests.</li>
          <li>We use the companies listed in our <Link href="/privacy#companies">Privacy Policy</Link>, hold them to similar duties, and will tell you before we add another that handles client details.</li>
          <li>If a security incident affects those details, we will tell you without undue delay.</li>
          <li>We delete them when you do, or when you delete your account.</li>
        </ul>
      </Part>
      <Part title="7. Plans and payment">
        {features.paidPlans ? (
          <>
            <ul>
              <li>The Free plan costs nothing and has limits, shown on our <Link href="/#pricing">pricing section</Link>. Paid plans are bought one month at a time, in naira, through Paystack.</li>
              <li><strong>Saved cards renew automatically.</strong> If you pay with a card that can be charged again, we charge it for the next month up to a day before your month ends, until you choose the Free plan in Settings. If a charge fails, we try on up to four days in total, then move you to Free.</li>
              <li>Other payment methods do not renew. We email you before the month ends, and you have three more days to pay before you move to Free.</li>
              <li>Moving to a larger plan starts at once, and the unused time you have paid for is taken off the price. Moving to a smaller plan starts when your paid month ends.</li>
              <li>If a price changes, we email you before you pay the new one.</li>
            </ul>
          </>
        ) : <p>Only the Free plan is offered at the moment. It costs nothing and has limits, shown on our <Link href="/#pricing">pricing section</Link>. We will not charge you unless you choose a paid plan later, and we will update these terms before we offer one.</p>}
      </Part>
      {features.paidPlans && (
        <Part id="refunds" title="8. Refunds">
          <p>You can stop at any time and keep your plan until the month you paid for ends. We do not refund part of a month because you stopped early.</p>
          <p>We refund a payment in full if you were charged by mistake, charged twice, or could not use the service because of a fault on our side that we did not fix in reasonable time. Write to <Contact /> within 14 days of the payment. We reply within 5 working days. Refunds go back the way you paid, and the plan ends when the refund is complete.</p>
          <p>Nothing here takes away rights that consumer protection law gives you.</p>
        </Part>
      )}
      <Part title={`${features.paidPlans ? 9 : 8}. Ending the agreement`}>
        <p>You can delete your account in Settings at any time. If you own a business, that deletes its quotations and clients too, so download your data first. We may close an account that seriously or repeatedly breaks these terms, or if we stop running the service. If we stop the service, we will give you at least 30 days to download your data.</p>
      </Part>
      <Part title={`${features.paidPlans ? 10 : 9}. Our responsibility`}>
        <p>We are not responsible for deals lost, disputes with your clients, or loss that we could not reasonably have expected. Our total responsibility for all claims in any 12 months is limited to what you paid us in those months, or ₦50,000 if that is more.</p>
        <p>These limits do not apply where the law does not allow them, such as for fraud.</p>
      </Part>
      <Part title={`${features.paidPlans ? 11 : 10}. Changes and disputes`}>
        <p>If we change these terms in a way that matters, we will email you at least 14 days before. If you do not agree, you can delete your account before then.</p>
        <p>Nigerian law applies. Please write to us first, so we can try to put things right. If that fails, the courts of Nigeria decide.</p>
      </Part>
      <Part title={`${features.paidPlans ? 12 : 11}. Contact`}>
        <p>{legal.company}, {legal.registration}, {legal.address}. Email: <Contact />.</p>
      </Part>
    </LegalPage>
  );
}
