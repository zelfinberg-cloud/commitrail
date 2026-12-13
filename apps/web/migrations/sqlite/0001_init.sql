CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  location TEXT,
  contact_email TEXT,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','solo','studio','agency','network')),
  created_at TEXT NOT NULL
);
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','member')),
  created_at TEXT NOT NULL,
  UNIQUE (org_id, email)
);
CREATE TABLE signing_keys (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  private_key_enc TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','retired','revoked')),
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE TABLE witness_keys (
  key_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  org_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  private_key_enc TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','retired','revoked')),
  created_at TEXT NOT NULL
);
CREATE TABLE engagements (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_organization TEXT NOT NULL,
  client_email TEXT NOT NULL,
  baseline_reference TEXT NOT NULL,
  baseline_total_minor INTEGER NOT NULL CHECK (baseline_total_minor >= 0),
  currency TEXT NOT NULL,
  due_date TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX engagements_org ON engagements(org_id, created_at);
CREATE TABLE change_orders (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  engagement_id TEXT NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  number TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','declined','superseded','withdrawn')),
  title TEXT NOT NULL,
  currency TEXT NOT NULL,
  delta_minor INTEGER NOT NULL,
  new_total_minor INTEGER NOT NULL,
  delta_days INTEGER NOT NULL,
  document_json TEXT NOT NULL,
  document_sha256 TEXT NOT NULL UNIQUE,
  parent_sha256 TEXT,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  decided_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (org_id, number),
  UNIQUE (engagement_id, sequence)
);
CREATE INDEX change_orders_org ON change_orders(org_id, issued_at);
CREATE TABLE share_links (
  id TEXT PRIMARY KEY,
  change_order_id TEXT NOT NULL REFERENCES change_orders(id) ON DELETE CASCADE,
  token_sha256 TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  first_opened_at TEXT,
  last_opened_at TEXT,
  open_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX share_links_co ON share_links(change_order_id);
CREATE TABLE receipts (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  change_order_id TEXT NOT NULL UNIQUE REFERENCES change_orders(id) ON DELETE CASCADE,
  number TEXT NOT NULL UNIQUE,
  outcome TEXT NOT NULL CHECK (outcome IN ('approved','declined')),
  document_json TEXT NOT NULL,
  document_sha256 TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE counters (
  scope TEXT NOT NULL,
  name TEXT NOT NULL,
  value INTEGER NOT NULL,
  PRIMARY KEY (scope, name)
);
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key_prefix TEXT NOT NULL UNIQUE,
  key_hash TEXT NOT NULL,
  scopes TEXT NOT NULL,
  name TEXT NOT NULL,
  expires_at TEXT,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  paddle_customer_id TEXT,
  paddle_subscription_id TEXT NOT NULL UNIQUE,
  paddle_price_id TEXT,
  status TEXT NOT NULL,
  current_period_end TEXT,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  last_event_occurred_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  detail TEXT
);
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  org_id TEXT,
  actor TEXT NOT NULL,
  type TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  metadata TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX audit_events_org ON audit_events(org_id, created_at);
