# @crp-protocol/spec

The reference TypeScript implementation of **CRP-1**, the Commitment Receipt Protocol: signed change orders and witness-signed approval receipts. It uses RFC 8785 JCS, SHA-256 and Ed25519, with zero native dependencies, and runs in Node 22+ and modern browsers.

```ts
import { verifyReceipt, verifyChain } from "@crp-protocol/spec";

const report = verifyReceipt(receipt, { trustedKeys: [orgKeys, witnessKeys] });
report.status; // "VALID" | "VALID_UNPINNED" | "INVALID"
report.checks; // every check with ok/warn/fail and a human-readable detail
```

Also exported: `buildChangeOrder`, `buildReceipt`, `consentText`, `signChangeOrder`, `signReceipt`, `generateKeyPair`, `documentSha256`, `canonicalize`, `verifyChangeOrder` and `verifyDocument`.

- Spec: [docs/CRP-1.md](https://github.com/zelfinberg-cloud/commitrail/blob/main/docs/CRP-1.md)
- JSON Schemas: `schemas/` · test vectors: `test-vectors/crp1-vectors.json`

License: Apache-2.0
