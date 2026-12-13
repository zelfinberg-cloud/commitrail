import { CRP_VERSION } from "@crp-protocol/spec";
import { json } from "@/server/security/http";

export const GET = async () => json({ name: "commitrail", version: "0.1.0", protocol: "CRP-" + CRP_VERSION, artifacts: ["crp.change_order.v1", "crp.receipt.v1", "crp.keys.v1"] });
