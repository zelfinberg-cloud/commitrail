#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  buildChangeOrder, buildReceipt, deterministicUuid, documentSha256, fingerprint, formatDays, formatMoney, keyDocument, keyIdFor, newSigningKey,
  parseStrictJson, publicKeyFromPrivate, signChangeOrder, signReceipt, verifyChain, verifyChangeOrder, verifyDocument, verifyReceipt,
  validateChangeOrderShape, type ChangeOrder, type ChangeOrderDraft, type KeyDocument, type Receipt, type VerificationReport, type Currency
} from "@crp-protocol/spec";

const VERSION = "0.1.0";
const EXIT = { OK: 0, INVALID: 1, USAGE: 2, IO: 3 } as const;

class CliError extends Error {
  constructor(readonly exit: number, message: string) { super(message); }
}

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code: string) => (s: string) => (tty ? "\u001b[" + code + "m" + s + "\u001b[0m" : s);
const green = c("32"), red = c("31"), yellow = c("33"), dim = c("2"), bold = c("1");

const HELP = bold("crp") + " " + VERSION + " \u2014 CRP-1 Commitment Receipt Protocol (offline)\n\n" +
  "Usage:\n" +
  "  crp keygen [--name <name>] [--org-id <uuid>] [--org-name <name>] [--out <dir>]\n" +
  "  crp create --draft <draft.json> --key <file.key> [--sign] [--out <file>]\n" +
  "  crp sign <unsigned.json> --key <file.key> [--out <file>]\n" +
  "  crp verify <file...> [--keys <a.json,b.json>] [--strict] [--chain] [--json]\n" +
  "  crp inspect <file> [--json]\n" +
  "  crp offline <approve|decline> --change-order <co.json> --name <signer> --email <email>\n" +
  "              --witness-key <file.key> [--witness-name <name>] [--reason <text>] [--number <CR-...>] [--out <file>]\n\n" +
  "Exit codes: 0 valid/ok, 1 verification failed, 2 usage error, 3 file or JSON error.\n" +
  "Docs: https://github.com/zelfinberg-cloud/commitrail";

function readJson(path: string): unknown {
  let raw: Buffer;
  try { raw = readFileSync(resolve(path)); } catch { throw new CliError(EXIT.IO, "Cannot read " + path); }
  try { return parseStrictJson(new Uint8Array(raw)); } catch (e) { throw new CliError(EXIT.IO, path + ": " + (e as Error).message); }
}

function write(path: string | undefined, value: unknown, mode?: number) {
  const text = JSON.stringify(value, null, 2) + "\n";
  if (!path) return void process.stdout.write(text);
  writeFileSync(resolve(path), text, mode ? { mode } : undefined);
  process.stderr.write(dim("wrote " + path) + "\n");
}

interface KeyFile { key_id: string; public_key: string; private_key: string; org_id?: string; name?: string }
function readKey(path: string | undefined): KeyFile {
  if (!path) throw new CliError(EXIT.USAGE, "--key is required.");
  const k = readJson(path) as Partial<KeyFile>;
  if (typeof k.private_key !== "string") throw new CliError(EXIT.IO, path + " is not a crp private key file.");
  let pub: string;
  try { pub = publicKeyFromPrivate(k.private_key); } catch { throw new CliError(EXIT.IO, path + ": invalid Ed25519 private key."); }
  if (k.public_key && k.public_key !== pub) throw new CliError(EXIT.IO, path + ": public_key does not match private_key.");
  return { key_id: keyIdFor(pub), public_key: pub, private_key: k.private_key, org_id: k.org_id, name: k.name };
}

function nowIso(): string {
  return (process.env.CRP_NOW ?? new Date().toISOString()).replace(/\.\d{3}Z$/, "Z");
}

function printReport(file: string, r: VerificationReport) {
  const badge = r.status === "VALID" ? green("\u2714 VALID") : r.status === "VALID_UNPINNED" ? yellow("\u2714 VALID (keys not pinned)") : red("\u2718 INVALID");
  console.log(bold(basename(file)) + "  " + badge + dim("  " + r.kind));
  for (const ch of r.checks) {
    const icon = ch.status === "pass" ? green("  \u2713") : ch.status === "warn" ? yellow("  !") : red("  \u2717");
    console.log(icon + " " + ch.label + dim(" \u2014 " + ch.detail));
  }
}

function money(minor: number | null, cur: string | null, signed = false) {
  return minor === null || !cur ? "\u2014" : formatMoney(minor, cur as Currency, { signed });
}

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") { console.log(HELP); return EXIT.OK; }
  if (cmd === "--version" || cmd === "-v") { console.log(VERSION); return EXIT.OK; }
  const opts = {
    out: { type: "string" }, name: { type: "string" }, "org-id": { type: "string" }, "org-name": { type: "string" }, draft: { type: "string" }, key: { type: "string" },
    sign: { type: "boolean" }, keys: { type: "string" }, strict: { type: "boolean" }, chain: { type: "boolean" }, json: { type: "boolean" },
    "change-order": { type: "string" }, email: { type: "string" }, title: { type: "string" }, "witness-key": { type: "string" }, "witness-name": { type: "string" },
    reason: { type: "string" }, number: { type: "string" }, help: { type: "boolean", short: "h" }
  } as const;
  let parsed;
  try { parsed = parseArgs({ args: rest, options: opts, allowPositionals: true, strict: true }); } catch (e) { throw new CliError(EXIT.USAGE, (e as Error).message); }
  const { values: v, positionals: pos } = parsed;
  if (v.help) { console.log(HELP); return EXIT.OK; }

  switch (cmd) {
    case "keygen": {
      const name = v.name ?? "crp";
      if (!/^[A-Za-z0-9._-]{1,64}$/.test(name)) throw new CliError(EXIT.USAGE, "--name may only contain letters, digits, dot, dash and underscore.");
      const dir = resolve(v.out ?? ".");
      mkdirSync(dir, { recursive: true });
      const keyPath = join(dir, name + ".key");
      if (existsSync(keyPath)) throw new CliError(EXIT.IO, keyPath + " already exists; refusing to overwrite a private key.");
      const k = newSigningKey();
      const orgId = v["org-id"] ?? deterministicUuid("org:" + k.publicKey);
      const orgName = v["org-name"] ?? name;
      writeFileSync(keyPath, JSON.stringify({ key_id: k.key_id, public_key: k.publicKey, private_key: k.privateKey, org_id: orgId, name: orgName }, null, 2) + "\n", { mode: 0o600 });
      const doc = keyDocument(orgId, orgName, [{ key_id: k.key_id, public_key: k.publicKey, status: "active", created_at: nowIso() }]);
      writeFileSync(join(dir, name + ".crp-keys.json"), JSON.stringify(doc, null, 2) + "\n");
      if (v.json) console.log(JSON.stringify({ key_id: k.key_id, public_key: k.publicKey, fingerprint: fingerprint(k.publicKey), private_key_file: keyPath, key_document: join(dir, name + ".crp-keys.json") }));
      else console.log(green("\u2714") + " Generated " + bold(k.key_id) + "\n  private key  " + keyPath + dim(" (0600, keep secret)") + "\n  public keys  " + join(dir, name + ".crp-keys.json") + dim(" (publish at /.well-known/crp-keys.json)") + "\n  fingerprint  " + fingerprint(k.publicKey));
      return EXIT.OK;
    }
    case "create": {
      if (!v.draft) throw new CliError(EXIT.USAGE, "--draft is required.");
      const key = readKey(v.key);
      const draft = readJson(v.draft) as ChangeOrderDraft;
      // The key file's organisation is authoritative for the originator, so pinned verification lines up.
      if (key.org_id && key.name) draft.originator = { org_id: key.org_id, name: key.name };
      let unsigned;
      try { unsigned = buildChangeOrder(draft, key.public_key); } catch (e) { throw new CliError(EXIT.IO, "Draft is incomplete: " + (e as Error).message); }
      const issues = validateChangeOrderShape(unsigned, { allowUnsigned: true });
      if (issues.length) throw new CliError(EXIT.INVALID, "Draft produces an invalid change order:\n" + issues.map((i) => "  " + i.path + " " + i.message).join("\n"));
      const out = v.sign ? signChangeOrder(unsigned, key.private_key) : unsigned;
      if (v.sign) { const rep = verifyChangeOrder(out); if (!rep.ok) { printReport(v.draft, rep); return EXIT.INVALID; } }
      write(v.out, out);
      return EXIT.OK;
    }
    case "sign": {
      const file = pos[0];
      if (!file) throw new CliError(EXIT.USAGE, "Usage: crp sign <unsigned.json> --key <file.key>");
      const key = readKey(v.key);
      const doc = readJson(file) as { type?: string };
      if (doc.type === "crp.change_order.v1") {
        const co = doc as ChangeOrder;
        if (co.originator?.public_key !== key.public_key) throw new CliError(EXIT.USAGE, "The key does not match originator.public_key in the change order.");
        const signed = signChangeOrder(co, key.private_key);
        const rep = verifyChangeOrder(signed);
        if (!rep.ok) { printReport(file, rep); return EXIT.INVALID; }
        write(v.out, signed);
        return EXIT.OK;
      }
      if (doc.type === "crp.receipt.v1") {
        const r = doc as Receipt;
        if (r.witness?.public_key !== key.public_key) throw new CliError(EXIT.USAGE, "The key does not match witness.public_key in the receipt.");
        write(v.out, signReceipt(r, key.private_key));
        return EXIT.OK;
      }
      throw new CliError(EXIT.USAGE, "Unsupported document type: " + String(doc.type));
    }
    case "verify": {
      if (!pos.length) throw new CliError(EXIT.USAGE, "Usage: crp verify <file...> [--keys a.json,b.json]");
      const trustedKeys = v.keys ? v.keys.split(",").filter(Boolean).map((p) => readJson(p.trim()) as KeyDocument) : undefined;
      const docs = pos.map((p) => ({ file: p, doc: readJson(p) }));
      if (v.chain) {
        const rep = verifyChain(docs.map((d) => d.doc), { trustedKeys });
        const unpinned = rep.receipts.some((r) => r.status === "VALID_UNPINNED");
        const ok = rep.ok && !(v.strict && unpinned);
        if (v.json) console.log(JSON.stringify(rep, null, 2));
        else {
          rep.receipts.forEach((r, i) => printReport(docs[i]!.file, r));
          console.log(bold("chain") + "  " + (ok ? green("\u2714 LINKED") : red("\u2718 BROKEN")));
          for (const ch of rep.checks) console.log((ch.status === "pass" ? green("  \u2713") : ch.status === "warn" ? yellow("  !") : red("  \u2717")) + " " + ch.label + dim(" \u2014 " + ch.detail));
          if (ok && rep.approved_total_minor !== null) {
            const cur = rep.receipts[0]?.summary.currency ?? "USD";
            console.log(dim("  approved total ") + money(rep.approved_total_minor, cur) + (rep.due_date ? dim("  due ") + rep.due_date : ""));
          }
        }
        return ok ? EXIT.OK : EXIT.INVALID;
      }
      let ok = true;
      const reports = docs.map(({ file, doc }) => {
        const r = verifyDocument(doc, { trustedKeys });
        if (!r.ok || (v.strict && r.status !== "VALID")) ok = false;
        return { file, report: r };
      });
      if (v.json) console.log(JSON.stringify(reports.length === 1 ? reports[0]!.report : reports, null, 2));
      else reports.forEach((r) => printReport(r.file, r.report));
      return ok ? EXIT.OK : EXIT.INVALID;
    }
    case "inspect": {
      const file = pos[0];
      if (!file) throw new CliError(EXIT.USAGE, "Usage: crp inspect <file>");
      const doc = readJson(file) as { type?: string };
      const co = (doc.type === "crp.receipt.v1" ? (doc as Receipt).change_order : doc) as ChangeOrder;
      if (doc.type !== "crp.receipt.v1" && doc.type !== "crp.change_order.v1") throw new CliError(EXIT.USAGE, "Not a CRP-1 document.");
      const rep = doc.type === "crp.receipt.v1" ? verifyReceipt(doc) : verifyChangeOrder(doc);
      if (v.json) { console.log(JSON.stringify({ type: doc.type, document_sha256: documentSha256(doc as object), summary: rep.summary, status: rep.status }, null, 2)); return EXIT.OK; }
      const r = doc.type === "crp.receipt.v1" ? (doc as Receipt) : null;
      console.log(bold((r ? r.number + " \u00b7 " : "") + co.number + " \u00b7 " + co.title));
      console.log(dim("engagement ") + co.engagement.title + dim(" (" + co.engagement.baseline_reference + ")"));
      console.log(dim("from       ") + co.originator.name + dim(" " + co.originator.key_id));
      console.log(dim("to         ") + co.counterparty.name + (co.counterparty.organization ? ", " + co.counterparty.organization : "") + dim(" <" + co.counterparty.email + ">"));
      for (const li of co.line_items) console.log("  " + (li.kind === "remove" ? red("\u2212") : li.kind === "add" ? green("+") : yellow("~")) + " " + li.description.padEnd(44).slice(0, 44) + " " + String(li.quantity).padStart(4) + " \u00d7 " + money(li.unit_amount_minor, co.currency).padStart(12) + "  " + money(li.amount_minor, co.currency, true).padStart(14));
      console.log(dim("price      ") + money(co.pricing.previous_total_minor, co.currency) + " \u2192 " + bold(money(co.pricing.new_total_minor, co.currency)) + dim(" (" + money(co.pricing.delta_minor, co.currency, true) + ")"));
      console.log(dim("schedule   ") + (co.timeline.previous_due_date ? co.timeline.previous_due_date + " \u2192 " + co.timeline.new_due_date + dim(" (" + formatDays(co.timeline.delta_days) + ")") : "no due date"));
      if (r) console.log(dim("decision   ") + (r.decision.outcome === "approved" ? green("APPROVED") : red("DECLINED")) + " by " + r.decision.signer.name + dim(" at " + r.decision.decided_at + " via " + r.decision.method) + (r.decision.reason ? dim("\n           reason: ") + r.decision.reason : ""));
      console.log(dim("sha256     ") + documentSha256(doc as object));
      console.log(dim("status     ") + (rep.ok ? green(rep.status) : red(rep.status)) + dim(" (run crp verify for details)"));
      return EXIT.OK;
    }
    case "offline": {
      const outcome = pos[0];
      if (outcome !== "approve" && outcome !== "decline") throw new CliError(EXIT.USAGE, "Usage: crp offline <approve|decline> --change-order <co.json> --name <signer> --email <email> --witness-key <file.key>");
      if (!v["change-order"] || !v.name || !v.email) throw new CliError(EXIT.USAGE, "--change-order, --name and --email are required.");
      const wkey = readKey(v["witness-key"]);
      const co = readJson(v["change-order"]) as ChangeOrder;
      const rep = verifyChangeOrder(co);
      if (!rep.ok) { printReport(v["change-order"], rep); throw new CliError(EXIT.INVALID, "Refusing to record a decision on an invalid change order."); }
      const now = nowIso();
      if (Date.parse(now) > Date.parse(co.expires_at)) throw new CliError(EXIT.INVALID, co.number + " expired at " + co.expires_at + ".");
      if (Date.parse(now) < Date.parse(co.issued_at)) throw new CliError(EXIT.INVALID, co.number + " is not issued until " + co.issued_at + ".");
      const number = v.number ?? "CR-OFF-" + documentSha256(co).slice(0, 8).toUpperCase();
      const receipt = signReceipt(buildReceipt({
        id: deterministicUuid("offline:" + documentSha256(co) + ":" + outcome + ":" + now), number, changeOrder: co, outcome: outcome === "approve" ? "approved" : "declined",
        decidedAt: now, method: "offline", signer: { name: v.name, email: v.email, title: v.title ?? null }, typedName: v.name, reason: v.reason ?? null,
        witness: { name: v["witness-name"] ?? wkey.name ?? "Offline witness", publicKey: wkey.public_key }, issuedAt: now
      }), wkey.private_key);
      const check = verifyReceipt(receipt);
      if (!check.ok) { printReport("receipt", check); return EXIT.INVALID; }
      write(v.out, receipt);
      return EXIT.OK;
    }
    default:
      throw new CliError(EXIT.USAGE, "Unknown command \"" + cmd + "\". Run crp --help.");
  }
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (e) => {
    if (e instanceof CliError) { process.stderr.write(red("error: ") + e.message + "\n"); process.exitCode = e.exit; }
    else { process.stderr.write(red("error: ") + String((e as Error)?.message ?? e) + "\n"); process.exitCode = EXIT.IO; }
  }
);
