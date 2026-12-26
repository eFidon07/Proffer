"use client";

import { Check, Clock, Download, MessageSquare, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/quote/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, Select, Textarea } from "@/components/ui/field";
import { EmptyState, ErrorState } from "@/components/ui/misc";
import { Modal } from "@/components/ui/overlay";
import { api, type ClientResponse, type PublicQuote } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/dates";
import { printStyles } from "@/lib/design";
import { formatMoney, statusOf, totals } from "@/lib/money";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";
import { SignaturePad } from "./signature-pad";

type Load = { state: "loading" } | { state: "missing" } | { state: "error"; message: string } | ({ state: "ready" } & PublicQuote);
type Panel = "accept" | "decline" | "ask" | "report" | null;

/** The page a client opens. It needs no account and works well on a phone. */
export function ClientView({ id, preview, print }: { id: string; preview: boolean; print: boolean }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [attempt, setAttempt] = useState(0);
  const counted = useRef(false);

  useEffect(() => {
    let live = true;
    api.publicQuote(id).then(
      (r) => {
        if (!live) return;
        setLoad(r ? { state: "ready", ...r } : { state: "missing" });
        if (r && !preview && !counted.current) {
          counted.current = true;
          void api.respond(id, { kind: "viewed" }).catch(() => undefined);
        }
        if (r && print) setTimeout(() => window.print(), 600);
      },
      (e: Error) => live && setLoad({ state: "error", message: e.message }),
    );
    return () => {
      live = false;
    };
  }, [id, preview, print, attempt]);

  if (load.state === "loading") return <div role="status" aria-label="Loading quotation" className="mx-auto max-w-3xl animate-pulse p-6 pt-20"><div className="aspect-[794/1123] bg-white" /></div>;
  if (load.state === "error") return <ErrorState message={load.message} onRetry={() => { setLoad({ state: "loading" }); setAttempt((n) => n + 1); }} />;
  if (load.state === "missing") return <EmptyState title="This quotation is not available" body="It may have been withdrawn. Ask the business that sent it for a new link." />;

  const { quote, brand, platform } = load;
  const status = statusOf(quote);
  const open = status === "sent" || status === "viewed";
  const selected = chosen ?? quote.items.filter((i) => i.optional && i.selected).map((i) => i.id);
  const content = { ...quote, items: quote.items.map((i) => (i.optional ? { ...i, selected: selected.includes(i.id) } : i)) };
  const amount = totals(content).total;
  const total = formatMoney(amount, quote.currency);
  const hasOptions = quote.items.some((i) => i.optional);

  async function respond(r: ClientResponse, done: string) {
    if (preview) {
      toast.info("This is a preview, so nothing was sent.");
      return setPanel(null);
    }
    try {
      const next = await api.respond(id, r);
      setLoad((l) => (l.state === "ready" ? { ...l, quote: next } : l));
      setPanel(null);
      toast.success(done);
    } catch (e) {
      if ((e as { status?: number }).status === 409) {
        setPanel(null);
        setChosen(null);
        setAttempt((n) => n + 1);
        toast.warning(`${brand.businessName} changed this quotation while you had it open`, { description: "This is the new version. Please check it before you accept." });
        return;
      }
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="pb-28 print:pb-0">
      {/* The paper, and the side column if there is one, fill every printed page. */}
      <style>{printStyles(quote.design)}</style>
      {preview && <p className="no-print bg-canary-200 px-4 py-2 text-center text-sm">You are previewing what your client sees. Opens and responses are not recorded here.</p>}
      <header className="no-print mx-auto flex max-w-[58rem] items-center justify-between gap-4 px-4 py-4">
        <p className="min-w-0 truncate text-sm font-medium">{brand.businessName}</p>
        <Button variant="secondary" size="sm" onClick={() => window.print()}><Download /> Save PDF</Button>
      </header>

      <main className="mx-auto max-w-[58rem] sm:px-4 print:max-w-none print:p-0">
        <h1 className="sr-only">Quotation {quote.number} from {brand.businessName}</h1>
        {!open && status !== "draft" && (
          <div className={cn("no-print mb-4 flex items-start gap-3 p-4 text-sm max-sm:mx-4", status === "accepted" ? "bg-good-soft text-good" : status === "declined" ? "bg-rose-100 text-rose-700" : "bg-white")}>
            {status === "accepted" ? <Check className="size-5 shrink-0" aria-hidden /> : status === "declined" ? <X className="size-5 shrink-0" aria-hidden /> : <Clock className="size-5 shrink-0" aria-hidden />}
            <p>
              {status === "accepted" && (quote.acceptance?.mode === "manual"
                ? <>{brand.businessName} marked this as accepted on {formatDate(quote.acceptance.at, "long")}. If you did not agree to it, contact them.</>
                : <>Accepted by {quote.acceptance?.name} on {formatDate(quote.acceptance?.at ?? "", "long")}. {brand.businessName} has been told.</>)}
              {status === "declined" && <>You declined this quotation. If something has changed, contact {brand.businessName}.</>}
              {status === "expired" && <>This quotation expired on {formatDate(quote.validUntil, "long")}. Ask {brand.businessName} to renew it.</>}
            </p>
          </div>
        )}
        {open && hasOptions && <p className="no-print mb-4 bg-white p-4 text-sm max-sm:mx-4">Some items are optional. Tick the ones you want and the total updates.</p>}

        <Sheet fluid content={content} meta={quote} brand={brand} onToggleOption={open ? (itemId) => setChosen(selected.includes(itemId) ? selected.filter((x) => x !== itemId) : [...selected, itemId]) : undefined} />

        {quote.messages.length > 0 && (
          <section className="no-print mt-8 bg-white p-5 max-sm:mx-4">
            <h2 className="mb-4 font-serif text-lg">Questions and answers</h2>
            <ul className="space-y-3 text-sm">
              {quote.messages.map((m) => (
                <li key={m.id} className={cn("p-3", m.from === "client" ? "bg-canary-50" : "bg-brand-50")}><p className="mb-1 text-[13px] text-muted">{m.author}, {formatDateTime(m.at)}</p><p className="whitespace-pre-line">{m.text}</p></li>
              ))}
            </ul>
          </section>
        )}
        <footer className="no-print mt-8 flex flex-wrap justify-between gap-3 px-4 text-[13px] text-muted sm:px-0">
          <span>Sent with {site.name}. <a href="/privacy#clients" target="_blank" className="underline">Privacy</a></span>
          <button type="button" className="underline" onClick={() => setPanel("report")}>Report this quotation</button>
        </footer>
      </main>

      {open && (
        <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white">
          <div className="mx-auto flex max-w-[58rem] flex-wrap items-center gap-x-2 gap-y-2 px-4 py-3">
            <p className="mr-auto max-sm:w-full"><span className="text-[13px] text-muted">Total </span><span className="tabular text-lg font-semibold">{total}</span></p>
            {platform.clientMessages && <Button variant="ghost" className="max-sm:flex-1 max-sm:px-2" onClick={() => setPanel("ask")}><MessageSquare /> Ask</Button>}
            <Button variant="secondary" className="max-sm:flex-1 max-sm:px-2" onClick={() => setPanel("decline")}>Decline</Button>
            <Button className="max-sm:flex-1 max-sm:px-2" onClick={() => setPanel("accept")}><Check /> Accept</Button>
          </div>
        </div>
      )}

      <Modal open={panel === "accept"} onOpenChange={() => setPanel(null)} title="Accept this quotation" description={`${quote.title}, ${total}`}>
        <AcceptForm
          defaultName={quote.client.name}
          business={brand.businessName}
          canDraw={platform.drawnSignatures}
          onAccept={(a) => respond({ kind: "accept", ...a, optionalItemIds: selected, revision: quote.revision, total: amount }, "Quotation accepted")}
        />
      </Modal>
      <Modal open={panel === "decline"} onOpenChange={() => setPanel(null)} title="Decline this quotation">
        <TextForm label="Reason" hint={`Optional. It helps ${brand.businessName} next time.`} action="Decline quotation" onSubmit={(reason) => respond({ kind: "decline", reason }, "Quotation declined")} />
      </Modal>
      <Modal open={panel === "ask"} onOpenChange={() => setPanel(null)} title={`Ask ${brand.businessName}`}>
        <TextForm label="Your question" required action="Send question" onSubmit={(text) => respond({ kind: "message", text }, "Question sent")} />
      </Modal>
      <Modal open={panel === "report"} onOpenChange={() => setPanel(null)} title="Report this quotation" description={`Our team reviews every report. ${brand.businessName} is not told who sent it.`}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void respond({ kind: "report", reason: String(f.get("reason")), detail: String(f.get("detail")) }, "Report sent");
          }}
        >
          <Field label="What is wrong?"><Select name="reason"><option>Impersonation</option><option>Payment request looks wrong</option><option>Unwanted messages</option><option>Something else</option></Select></Field>
          <Field label="Details"><Textarea name="detail" rows={4} required /></Field>
          <div className="flex justify-end"><Button type="submit">Send report</Button></div>
        </form>
      </Modal>
    </div>
  );
}

function TextForm({ label, hint, required = false, action, onSubmit }: { label: string; hint?: string; required?: boolean; action: string; onSubmit: (text: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void onSubmit(String(new FormData(e.currentTarget).get("text")).trim()).finally(() => setBusy(false));
      }}
    >
      <Field label={label} hint={hint}><Textarea name="text" rows={4} required={required} /></Field>
      <div className="flex justify-end"><Button type="submit" disabled={busy}>{action}</Button></div>
    </form>
  );
}

function AcceptForm({
  defaultName, business, canDraw, onAccept,
}: {
  defaultName: string;
  business: string;
  canDraw: boolean;
  onAccept: (a: { name: string; mode: "typed" | "drawn"; signature?: string }) => Promise<void>;
}) {
  const [name, setName] = useState(defaultName);
  const [mode, setMode] = useState<"typed" | "drawn">("typed");
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = name.trim() && agreed && (mode === "typed" || signature);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void onAccept({ name: name.trim(), mode, signature: mode === "drawn" ? signature : undefined }).finally(() => setBusy(false));
      }}
    >
      <Field label="Your full name"><Input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
      {canDraw && <Segmented label="Signature type" value={mode} onChange={(m) => { setMode(m); setSignature(""); }} options={[{ value: "typed", label: "Type" }, { value: "drawn", label: "Draw" }]} />}
      {mode === "typed" ? (
        <div aria-hidden className="grid h-35 place-items-center overflow-hidden rounded-md bg-panel px-4 text-center font-serif text-3xl italic">{name || <span className="text-base text-muted">Your name appears here</span>}</div>
      ) : (
        <SignaturePad onChange={setSignature} />
      )}
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand-600" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        I accept this quotation from {business} and its terms, and I am allowed to do so.
      </label>
      <p className="text-[13px] text-muted">As proof, {business} gets your name and the time. We also save your IP address and browser.</p>
      <Button type="submit" size="lg" className="w-full" disabled={!ready || busy}>{busy ? "Accepting" : "Accept and sign"}</Button>
    </form>
  );
}
