import type { AuditEvent, Repository } from "../repository";
import { newId, nowIso } from "../security/crypto";

export function appendAudit(repo: Repository, e: { orgId: string | null; actor: string; type: string; resourceType: string; resourceId: string; metadata?: AuditEvent["metadata"] }, at = nowIso()) {
  repo.insertAudit({ id: newId(), org_id: e.orgId, actor: e.actor, type: e.type, resource_type: e.resourceType, resource_id: e.resourceId, metadata: e.metadata ?? {}, created_at: at });
}
