# CRP-1 — Commitment Receipt Protocol, version 1.0

**Status:** draft 1.0 · **License:** Apache-2.0 · **Reference implementation:** [`@crp-protocol/spec`](../packages/crp-spec)

CRP-1 is a small, open format for recording a *post-signature change* to an agreed piece of work (a change order) and the counterparty's *decision* about it (a receipt). Both documents are plain JSON, signed with Ed25519 over RFC 8785 canonical JSON, and verifiable offline by anyone holding the file. No server, account or vendor is needed to check a receipt.

The keywords MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

## 1. Artifacts

| `type` | Signed by | Purpose |
| --- | --- | --- |
| `crp.change_order.v1` | Originator (the agency or freelancer) | Proposes a priced, scheduled change to a baseline agreement. |
| `crp.receipt.v1` | Witness (the service that recorded the decision) | Embeds the signed change order and the counterparty's approve/decline decision. |
| `crp.keys.v1` | — (published) | An organisation's public keys, e.g. at `/.well-known/crp-keys.json`. |

JSON Schemas (draft 2020-12) for all three live in [`packages/crp-spec/schemas`](../packages/crp-spec/schemas). Cross-implementation test vectors live in [`packages/crp-spec/test-vectors/crp1-vectors.json`](../packages/crp-spec/test-vectors/crp1-vectors.json).

## 2. Encoding rules

- Money is an integer number of **minor units** (cents, pence). Floating-point amounts MUST NOT appear.
- Currencies: `USD`, `GBP`, `EUR`, `AUD`, `CAD`, `NZD`.
- Timestamps are UTC RFC 3339 with a `Z` suffix and no fractional seconds, e.g. `2026-12-14T09:00:00Z`. Dates are `YYYY-MM-DD`.
- Public keys and signatures are base64url without padding. Hashes are lowercase hex SHA-256.
- `key_id` = `"ed25519:"` + the first 16 hex characters of SHA-256(raw 32-byte public key).

## 3. Signing

For an artifact of kind `change_order` or `receipt`:

```
payload = DOMAIN_SEPARATOR + "\n" + JCS(artifact without the "signature" member)
signature.value = base64url(Ed25519.sign(private_key, UTF-8(payload)))
```

| Kind | `DOMAIN_SEPARATOR` |
| --- | --- |
| change order | `CRP-1/change_order/v1` |
| receipt | `CRP-1/receipt/v1` |

The signature envelope is `{ "algorithm": "Ed25519", "encoding": "base64url", "value": "…" }`. Domain separation prevents a change-order signature from ever being replayed as a receipt signature and vice versa.

The **document hash** of a signed artifact is `SHA-256(JCS(full artifact including signature))`.

## 4. Change order (`crp.change_order.v1`)

Key members: `number` and `sequence` (position in the engagement), `engagement` (baseline reference and total), `parent_sha256`, `originator` (org id, name, key id, public key), `counterparty`, `title`, `summary`, `currency`, `line_items`, `pricing`, `timeline`, `terms`, `issued_at`, `expires_at`.

Arithmetic MUST hold exactly:

- each line: `amount_minor = quantity × unit_amount_minor`, negated when `kind = "remove"`; only `kind = "change"` MAY carry a negative unit amount;
- `pricing.delta_minor = Σ amount_minor` and `new_total_minor = previous_total_minor + delta_minor ≥ 0`;
- `timeline.new_due_date = previous_due_date + delta_days` (both `null` with `delta_days = 0` when no date was agreed).

`parent_sha256` is the document hash of the previously **approved** change order in the same engagement, or `null` when amending the baseline. This forms a hash chain: a change order issued against an old head is *stale* and MUST NOT be approved once another change was approved first.

## 5. Receipt (`crp.receipt.v1`)

A receipt embeds the full signed change order and binds it with `change_order_sha256` (its document hash). The `decision` member holds:

- `outcome`: `approved` or `declined`; `decided_at`; `method`: `share_link`, `offline` or `in_person`;
- `signer` (name, email, optional title) and `typed_name`, which MUST equal the signer name after NFC normalisation, whitespace collapsing and case folding;
- `consent`: the exact statement the signer agreed to and its SHA-256. Implementations SHOULD use the canonical CRP-1 statement, which names the change order, the engagement, the price delta, the new total and the schedule delta;
- optional `reason` (typically for declines).

`evidence` MAY carry the share-link id and a SHA-256 of the user agent. The receipt is signed by a **witness** key: the party that observed the decision (CommitRail, or the originator for offline receipts).

## 6. Verification

A verifier MUST check, and report each check individually:

1. Structure against the schema; `crp = "1.0"` and the expected `type`.
2. `key_id` matches the embedded public key, for the originator and the witness.
3. The originator signature over the change order, and the witness signature over the receipt.
4. Arithmetic (§4) and `change_order_sha256`.
5. `typed_name` matches the signer; `consent.sha256` matches `consent.text` (a non-canonical text is a warning).
6. `issued_at ≤ decided_at ≤ expires_at` and `decided_at ≤ receipt.issued_at`.

Result statuses:

| Status | Meaning |
| --- | --- |
| `VALID` | Every check passes and both keys are pinned to supplied `crp.keys.v1` documents. |
| `VALID_UNPINNED` | Integrity is proven, but identities rest on the embedded keys because no trusted key documents were supplied. |
| `INVALID` | At least one check failed. Do not trust the document. |

**Key pinning.** When trusted key documents are supplied, a key MUST be listed for the matching `org_id`; a key whose `created_at` is after the signing time, or which was `revoked` before it, fails.

**Chains.** Given an engagement's receipts, approved receipts MUST link through `parent_sha256` from `null`, and running totals MUST agree. Declined receipts are valid records but do not advance the chain.

## 7. Key discovery

Organisations SHOULD publish a `crp.keys.v1` document at `https://<domain>/.well-known/crp-keys.json`. Rotated keys stay listed with `status: "retired"` so old receipts remain verifiable; compromised keys are listed with `status: "revoked"` and `revoked_at`.

## 8. Security considerations

- Receipts prove *who signed which bytes and when the witness recorded it*. They are evidence, not legal advice, and do not by themselves establish authority to bind an organisation.
- Share links are bearer secrets: store only their SHA-256 server-side, set `Referrer-Policy: no-referrer` and serve with `Cache-Control: no-store`.
- The demo keys in `examples/` are public on purpose. Never use them for real receipts.
