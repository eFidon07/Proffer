/** Product identity. Change the name here and it updates everywhere. */
export const site = {
  name: "Proffer",
  description:
    "Create quotations that carry your brand, send them to clients, and see the moment they are opened, questioned or signed.",
  supportEmail: "support@proffer.example",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  /** Shown in the Terms and the Privacy Policy. Empty values appear in [brackets]. */
  legal: {
    /** The registered name of the business behind the product. */
    company: "",
    registration: "",
    address: "",
    /** The company that sends your emails, such as Resend or Brevo. */
    emailProvider: "Resend",
    /** Who answers privacy requests. */
    privacyContact: "",
    /** Where Netlify, MongoDB Atlas and the others keep data. The README sets both of those up in the United States. */
    dataCountries: "the United States",
    /** How many days you keep a backup before deleting it. 0 means not decided yet. */
    backupDays: 0,
    /** Change this whenever the wording changes. It is stored with every new account. */
    updated: "2026-12-26",
    /** Set to true once a lawyer has checked both pages. Until then they say that they are drafts. */
    reviewed: false,
  },
};
