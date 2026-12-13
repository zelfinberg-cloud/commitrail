# @crp-protocol/cli

`crp`: create, sign and verify CRP-1 change orders and approval receipts offline.

```bash
npx @crp-protocol/cli verify receipt.crp.json --keys org.crp-keys.json,witness.crp-keys.json
crp keygen --name studio --org-name "My Studio" --out ./keys
crp create --draft draft.json --key ./keys/studio.key --sign --out co.crp.json
crp inspect co.crp.json
crp verify --chain CR-1.crp.json CR-2.crp.json
crp offline approve --change-order co.crp.json --name "Alex Rivera" --email alex@client.example --witness-key ./keys/studio.key
```

Exit codes: `0` valid, `1` verification failed, `2` usage error, `3` file or JSON error. Set `CRP_NOW` to pin the clock for reproducible output.

Spec: [docs/CRP-1.md](https://github.com/zelfinberg-cloud/commitrail/blob/main/docs/CRP-1.md) · License: Apache-2.0
