<p align="center"><img src="apps/web/public/icon.svg" width="64" height="64" alt="CommitRail logo"></p>

<h1 align="center">CommitRail</h1>

<p align="center"><b>Every change deserves a receipt.</b><br>Send post-signature change orders as a link. Your client approves with one click and no account. Both sides keep a cryptographically signed receipt that anyone can verify offline.</p>

<p align="center">
  <a href="https://github.com/zelfinberg-cloud/commitrail/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/zelfinberg-cloud/commitrail/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/zelfinberg-cloud/commitrail/actions/workflows/security.yml"><img alt="Security" src="https://github.com/zelfinberg-cloud/commitrail/actions/workflows/security.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <a href="docs/CRP-1.md"><img alt="Protocol: CRP-1" src="https://img.shields.io/badge/protocol-CRP--1-3b5bfd.svg"></a>
  <img alt="Node 22.12+" src="https://img.shields.io/badge/node-%E2%89%A522.12-339933.svg">
</p>

![CommitRail landing page](artifacts/landing.png)

## Why

Scope creep is where agency and freelance margins go to die. The SOW is signed, then "can we just add…" arrives in a call, a Slack thread or an email. Weeks later nobody agrees on what was approved, at what price, or how it moved the deadline.

CommitRail turns every change into a small, signed, priced and dated document:

1. **Draft:** you describe the change, with line items, price delta and schedule delta, against the engagement's current approved total.
2. **Sign:** the change order is signed with your organisation's Ed25519 key and gets a private client link.
3. **Decide:** your client opens the link on any device, reads the exact statement, types their name and approves or declines. No account or password is needed.
4. **Receipt:** a witness-signed **CRP-1 receipt** is issued to both sides. It verifies offline forever with the open-source `crp` CLI or the in-browser verifier. Approved changes form a SHA-256 hash chain, so a stale change order can never be approved over a newer one.

Every client link carries a small *Verified by CommitRail* badge.

<table>
<tr><td><img src="artifacts/dashboard.png" alt="Dashboard"></td><td><img src="artifacts/editor.png" alt="Change order editor"></td></tr>
<tr><td><img src="artifacts/client-portal.png" alt="Zero-login client approval"></td><td><img src="artifacts/client-receipt.png" alt="Signed receipt"></td></tr>
<tr><td><img src="artifacts/verify.png" alt="Public verifier"></td><td><img src="artifacts/settings.png" alt="Settings, keys, API tokens and billing"></td></tr>
</table>

A 41-second demo video (`commitrail-demo.mp4`) is attached to the [v0.1.0 release](https://github.com/zelfinberg-cloud/commitrail/releases/tag/v0.1.0).

## Quickstart

Requires Node 22.12+ (uses `node:sqlite`) and pnpm 10.

```bash
git clone https://github.com/zelfinberg-cloud/commitrail && cd commitrail
pnpm install
pnpm build
pnpm start            # http://localhost:3100, seeded with the Northbeam Studio demo workspace
```

Open `/dashboard`, create a change order, click **Open client view**, approve it, then paste the receipt into `/verify`.

```bash
pnpm test             # unit and API tests (vitest)
pnpm test:e2e         # Playwright end-to-end (needs: pnpm --filter @commitrail/web exec playwright install chromium)
pnpm demo:cli         # offline CLI walkthrough: verify, chain, create, sign, offline approval, tamper detection
```

## The protocol: CRP-1

| | |
| --- | --- |
| Canonicalisation | RFC 8785 JSON Canonicalization Scheme (JCS) |
| Signatures | Ed25519 over `"CRP-1/<kind>/v1\n" + JCS(doc without signature)` (domain separated) |
| Hashing | SHA-256; `parent_sha256` chains approved change orders per engagement |
| Money | Integer minor units, exact arithmetic checked by verifiers |
| Trust | Optional key pinning against `crp.keys.v1` documents (`/.well-known/crp-keys.json`) |
| Statuses | `VALID` · `VALID_UNPINNED` · `INVALID` |

Read the full spec in [docs/CRP-1.md](docs/CRP-1.md). JSON Schemas and cross-language test vectors live in [packages/crp-spec](packages/crp-spec).

## CLI

```bash
pnpm build
alias crp="node packages/crp-cli/dist/index.js"
crp verify examples/agency-demo/receipts/CR-000184.crp.json \
  --keys examples/agency-demo/keys/northbeam.crp-keys.json,examples/agency-demo/keys/witness.crp-keys.json
crp verify --chain examples/agency-demo/receipts/CR-000184.crp.json examples/agency-demo/receipts/CR-000185.crp.json
crp keygen --name studio --org-name "My Studio" --out ./keys
crp create --draft examples/agency-demo/drafts/change-order.draft.json --key ./keys/studio.key --sign --out co.crp.json
crp inspect co.crp.json
crp offline approve --change-order co.crp.json --name "Alex Rivera" --email alex@client.example --witness-key ./keys/studio.key
```

Exit codes: `0` valid, `1` verification failed, `2` usage error, `3` file or JSON error.

## Repository layout

| Path | What |
| --- | --- |
| `packages/crp-spec` | `@crp-protocol/spec`: TypeScript reference implementation, JSON Schemas, test vectors |
| `packages/crp-cli` | `@crp-protocol/cli`: the `crp` binary (keygen, create, sign, verify, inspect, offline) |
| `apps/web` | Next.js app: landing page, dashboard and editor, zero-login portal `/a/<token>`, `/verify`, settings and billing, REST API |
| `examples/agency-demo` | Deterministic demo workspace with **public** demo keys (`pnpm demo:generate`) |
| `docs/CRP-1.md` | Protocol specification |

## REST API

Use Bearer tokens (`crp_live_…`, created in Settings) with the scopes `change_orders:read`, `change_orders:write`, `receipts:read` and `keys:read`.

| Method | Path | |
| --- | --- | --- |
| GET/POST | `/api/change-orders` | List or create (sign and issue a client link) |
| GET | `/api/change-orders/:id` | Detail, link stats and receipt |
| POST | `/api/change-orders/:id/share-link` · `/withdraw` | Re-issue the link (revokes the old one), or withdraw |
| GET | `/api/change-orders/:id/receipt` | Download the receipt JSON |
| GET | `/api/engagements` | Engagements with approved totals and chain head |
| POST | `/api/receipts/verify?pin=true` | Server-side verification (the same library as the CLI) |
| GET | `/.well-known/crp-keys.json` · `/api/public/keys/:orgId` | Witness and originator key documents |
| POST | `/api/billing/checkout` · `/api/webhooks/paddle` | Paddle billing (returns 503 until configured) |

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `file:./.data/commitrail.db` | SQLite database file |
| `APP_URL` | request origin | Base URL used in client links |
| `CRP_KEY_ENCRYPTION_SECRET` | (unset) | Seals organisation private keys at rest with AES-256-GCM. **Set in production.** |
| `CRP_WITNESS_PRIVATE_KEY` | public demo witness | Base64url Ed25519 seed for the witness. **Set in production.** |
| `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_SOLO/STUDIO/AGENCY/NETWORK` | (unset) | Billing. Checkout returns 503 until these are set. |

Plans: Free (1 engagement), Solo $49/mo (5), Studio $149/mo (15), Agency $399/mo (100), Network $999/mo (unlimited).

## Security

- Client links are 256-bit bearer secrets. Only their SHA-256 is stored; portal pages send `no-store` and `no-referrer`.
- There is exactly one decision per change order. Stale change orders, whose parent is no longer the engagement head, fail closed with HTTP 409 and are marked *superseded*.
- Same-origin and `Sec-Fetch-Site` checks on cookie-authenticated writes, a strict nonce-based CSP, and rate limits on portal decisions and token auth.
- Every receipt is self-verified before it is stored. Audit events are recorded for every state change.
- `pnpm audit` reports 0 known vulnerabilities, enforced in CI.

## Known limitations

- **Auth is single-workspace local mode.** There is no identity provider or multi-user sign-in yet, so put the dashboard behind your own SSO or proxy before exposing it.
- **SQLite only.** The storage layer sits behind a `Repository` interface, but no Postgres adapter ships yet.
- **No email delivery.** You copy the client link and send it yourself.
- The bundled witness key is a **public demo key**. Receipts signed with it prove nothing until you set `CRP_WITNESS_PRIVATE_KEY`.
- Demo pending change orders expire on 2027-06-30.
- Receipts are evidence of a recorded decision, not legal advice. Check that your contracts allow electronic approval of changes.
- npm packages `@crp-protocol/spec` and `@crp-protocol/cli` are ready to publish but **not yet published**.

## License

[Apache-2.0](LICENSE) © Zelfinberg Studios
