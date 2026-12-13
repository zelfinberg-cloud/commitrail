#!/usr/bin/env bash
# End-to-end CRP-1 walkthrough with the offline CLI. Requires: pnpm build
set -euo pipefail
cd "$(dirname "$0")/.."
CRP="node packages/crp-cli/dist/index.js"
DEMO=examples/agency-demo
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "== 1. Verify the published demo receipts, pinned to their key documents"
$CRP verify $DEMO/receipts/CR-000184.crp.json --keys $DEMO/keys/northbeam.crp-keys.json,$DEMO/keys/witness.crp-keys.json

echo "== 2. Verify the Atlas engagement chain (approved + declined)"
$CRP verify --chain $DEMO/receipts/CR-000184.crp.json $DEMO/receipts/CR-000185.crp.json --keys $DEMO/keys/northbeam.crp-keys.json,$DEMO/keys/witness.crp-keys.json

echo "== 3. Create and sign a change order from a draft with your own key"
export CRP_NOW=2026-12-01T09:00:00Z
$CRP keygen --name studio --org-name "My Studio" --out "$WORK" > /dev/null
KEY=$(ls "$WORK"/*.key)
export CRP_NOW=2026-12-14T09:00:00Z
$CRP create --draft $DEMO/drafts/change-order.draft.json --key "$KEY" --sign --out "$WORK/co.crp.json"
$CRP inspect "$WORK/co.crp.json"

echo "== 4. Record an offline approval countersigned by the demo witness"
CRP_NOW=2026-12-15T10:00:00Z $CRP offline approve --change-order "$WORK/co.crp.json" --name "Maya Chen" --email maya@atlascoffee.example \
  --witness-key $DEMO/keys/witness.demo.key --witness-name "CommitRail Demo Witness" --out "$WORK/receipt.crp.json"
$CRP verify "$WORK/receipt.crp.json" --keys "$(ls "$WORK"/*.crp-keys.json)",$DEMO/keys/witness.crp-keys.json

echo "== 5. Tamper with the price and watch verification fail"
node -e 'const f=process.argv[1];const r=JSON.parse(require("fs").readFileSync(f));r.change_order.pricing.new_total_minor+=1;require("fs").writeFileSync(f,JSON.stringify(r))' "$WORK/receipt.crp.json"
if $CRP verify "$WORK/receipt.crp.json"; then echo "tampering was NOT detected" >&2; exit 1; else echo "tampering detected (exit $?)"; fi
