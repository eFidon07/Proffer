import "server-only";
import { after } from "next/server";
import { createTransport, type Transporter } from "nodemailer";
import { site } from "@/lib/site";
import { env } from "./env";
import { HttpError } from "./http";
import { report } from "./report";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** Shown as a button under the text. */
  link?: { label: string; url: string };
  /** Sender name, when it is not the product itself. */
  from?: string;
  replyTo?: string;
}

let transport: Transporter | undefined;

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const html = (m: Mail) => `<!doctype html><html lang="en"><body style="margin:0;padding:32px 16px;background:#f4f8f7;font-family:Arial,sans-serif;color:#16211f">
<div style="max-width:520px;margin:0 auto;padding:32px;background:#ffffff;font-size:16px;line-height:1.6">
<div style="white-space:pre-line">${escape(m.text)}</div>
${m.link ? `<p style="margin:28px 0 0"><a href="${escape(m.link.url)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:#0e5f56;color:#ffffff;text-decoration:none">${escape(m.link.label)}</a></p>
<p style="margin:20px 0 0;font-size:13px;color:#5b6b68;word-break:break-all">Or open ${escape(m.link.url)}</p>` : ""}
</div></body></html>`;

/** Sends one email and waits for the mail server to take it. */
export async function sendMail(m: Mail) {
  const smtp = env.smtp();
  const text = m.link ? `${m.text}\n\n${m.link.label}: ${m.link.url}` : m.text;
  if (!smtp) {
    if (process.env.NODE_ENV === "production") {
      report("An email was not sent because SMTP_HOST is not set.");
      throw new HttpError(503, "Email is not set up yet, so nothing was sent.");
    }
    console.info(`\n--- Email to ${m.to} (not sent, SMTP_HOST is empty)\n${m.subject}\n\n${text}\n---\n`);
    return;
  }
  transport ??= createTransport(smtp);
  try {
    await transport.sendMail({
      from: { name: m.from ? `${m.from} via ${site.name}` : site.name, address: env.mailFrom() },
      to: { name: "", address: m.to },
      replyTo: m.replyTo,
      subject: m.subject,
      text,
      html: html(m),
    });
  } catch (e) {
    report("The mail server refused an email.", e);
    throw new HttpError(502, "The email could not be sent. Check the address and try again.");
  }
}

/** Sends after the reply has gone out, so nobody waits and timing reveals nothing. */
export const sendMailLater = (m: Mail) => after(() => sendMail(m).catch(() => undefined));
