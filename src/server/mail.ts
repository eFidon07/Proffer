import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { createTransport, type Transporter } from "nodemailer";
import { site } from "@/lib/site";
import { emailStatus, env } from "./env";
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

/** The email service said no. `message` is for people. */
class Refused extends Error {
  constructor(message: string, detail: string) {
    super(message, { cause: new Error(detail) });
  }
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Resend's web interface. It answers faster than SMTP, and a repeated try with the same key is never sent twice. */
async function sendWithResend(x: { key: string; url: string }, m: Mail, text: string) {
  const name = (m.from ? `${m.from} via ${site.name}` : site.name).replace(/["\\<>\r\n]/g, " ").trim();
  const body = JSON.stringify({ from: `"${name}" <${env.mailFrom()}>`, to: [m.to], reply_to: m.replyTo, subject: m.subject, text, html: html(m) });
  const headers = { Authorization: `Bearer ${x.key}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID(), "User-Agent": "nodejs" };
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${x.url}/emails`, { method: "POST", headers, body, cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch((e: unknown) => e as Error);
    if (res instanceof Response && res.ok) return;
    const status = res instanceof Response ? res.status : 0;
    const raw = res instanceof Response ? await res.text().catch(() => "") : res.message;
    const quota = /(daily|monthly)_quota_exceeded/.test(raw);
    // Too fast, or a fault on their side or on the way. Anything else would only fail again.
    if (attempt < 3 && !quota && (status === 0 || status === 429 || status >= 500)) {
      await wait(attempt * 1000);
      continue;
    }
    const detail = `Resend answered ${status}: ${raw.slice(0, 300)}`;
    if (quota) throw new Refused("The site has sent all the emails it can for now. Share the link instead, or try again tomorrow.", detail);
    if (status === 403 && emailStatus().testing) throw new Refused("Email is still in test mode, so it reaches only the owner of this site. Share the link instead.", detail);
    throw new Error(detail);
  }
}

/** Sends one email and waits for the email service to take it. */
export async function sendMail(m: Mail) {
  const resend = env.resend();
  const smtp = env.smtp();
  const text = m.link ? `${m.text}\n\n${m.link.label}: ${m.link.url}` : m.text;
  if (!resend && !smtp) {
    if (process.env.NODE_ENV === "production") {
      report("An email was not sent because RESEND_API_KEY is not set.");
      throw new HttpError(503, "Email is not set up yet, so nothing was sent.");
    }
    console.info(`\n--- Email to ${m.to} (not sent, RESEND_API_KEY is empty)\n${m.subject}\n\n${text}\n---\n`);
    return;
  }
  try {
    if (resend) return await sendWithResend(resend, m, text);
    transport ??= createTransport(smtp!);
    await transport.sendMail({
      from: { name: m.from ? `${m.from} via ${site.name}` : site.name, address: env.mailFrom() },
      to: { name: "", address: m.to },
      replyTo: m.replyTo,
      subject: m.subject,
      text,
      html: html(m),
    });
  } catch (e) {
    report("The email service refused an email.", e instanceof Refused ? e.cause : e);
    throw new HttpError(502, e instanceof Refused ? e.message : "The email could not be sent. Check the address and try again.");
  }
}

/** Sends after the reply has gone out, so nobody waits and timing reveals nothing. */
export const sendMailLater = (m: Mail) => after(() => sendMail(m).catch(() => undefined));
