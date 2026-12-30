-- E-mail studio: designs, segments, flows, campaigns and what became of every mail. See docs/STUDIO.md, section 3.

-- One JSON value per name: brand (look shared by all mails), rules (quiet hours, weekly cap), and markers of the engine.
CREATE TABLE email_settings (
  name VARCHAR(40) PRIMARY KEY,
  value JSON NOT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Own designs of the mails the shop sends by itself; a mail without a row uses the built-in design.
CREATE TABLE email_templates (
  template_key VARCHAR(40) PRIMARY KEY,
  design JSON NOT NULL,                       -- MailDesign
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_template_versions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  template_key VARCHAR(40) NOT NULL,
  design JSON NOT NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_etv_key (template_key, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What we know about an address besides the consent, which lives in users and newsletter_subscribers.
-- The row is also the lock that keeps limits per person right when two processes send at once.
CREATE TABLE email_people (
  email VARCHAR(190) PRIMARY KEY,
  last_open_at DATETIME NULL,
  last_click_at DATETIME NULL,
  failures TINYINT UNSIGNED NOT NULL DEFAULT 0, -- mails in a row that could not be delivered
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_tags (
  email VARCHAR(190) NOT NULL,
  tag VARCHAR(40) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (email, tag),
  KEY ix_email_tags_tag (tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_segments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  rules JSON NOT NULL,                        -- RuleSet
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Flows ─────────────────────────
CREATE TABLE email_flows (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  preset VARCHAR(40) NULL,                    -- key of the ready-made flow it came from
  status ENUM('paused','active') NOT NULL DEFAULT 'paused',
  trigger_type VARCHAR(40) NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,    -- the one new steps are taken from
  revision INT UNSIGNED NOT NULL DEFAULT 1,   -- raised by every save
  activated_at DATETIME NULL,                 -- only what happens after this brings people in
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_email_flows_trigger (status, trigger_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Older versions stay while somebody is still on their way through them.
CREATE TABLE email_flow_versions (
  flow_id INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  doc JSON NOT NULL,                          -- FlowDoc
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (flow_id, version),
  CONSTRAINT fk_efv_flow FOREIGN KEY (flow_id) REFERENCES email_flows(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One person on the way through one flow. "subject" names the occasion (order:12, cart:5:1767…), so that an event
-- reported twice never starts a second run. "refused" remembers occasions that did not meet the entry rules.
CREATE TABLE email_flow_runs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  flow_id INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  email VARCHAR(190) NOT NULL,
  user_id INT UNSIGNED NULL,
  subject VARCHAR(80) NOT NULL,
  context JSON NOT NULL,                      -- ids of the order, cart, quote, product or coupon it is about
  status ENUM('active','done','goal','stopped','failed','refused') NOT NULL DEFAULT 'active',
  step_id VARCHAR(40) NULL,
  is_waiting TINYINT(1) NOT NULL DEFAULT 0,   -- inside the wait step step_id until due_at
  due_at DATETIME NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  end_reason VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME NULL,
  UNIQUE KEY uq_efr_subject (flow_id, email, subject),
  KEY ix_efr_due (status, due_at, id),
  KEY ix_efr_flow (flow_id, status, step_id),
  KEY ix_efr_email (email, status),
  CONSTRAINT fk_efr_flow FOREIGN KEY (flow_id) REFERENCES email_flows(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What a step did for a person; the key makes sure that it happens once.
CREATE TABLE email_flow_log (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  flow_id INT UNSIGNED NOT NULL,
  run_id INT UNSIGNED NOT NULL,
  step_id VARCHAR(40) NOT NULL,
  outcome VARCHAR(20) NOT NULL,               -- waited | yes | no | sent | skipped | done
  detail VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_efl_step (run_id, step_id),
  KEY ix_efl_flow (flow_id, step_id, outcome),
  CONSTRAINT fk_efl_run FOREIGN KEY (run_id) REFERENCES email_flow_runs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Product news waiting to be told to everybody who has the product on the wishlist, in portions.
CREATE TABLE email_signals (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('wishlist_cheaper','back_in_stock') NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  old_price INT UNSIGNED NULL,                -- paise
  new_price INT UNSIGNED NULL,
  last_user_id INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Coupons a flow made for one person.
CREATE TABLE email_coupons (
  coupon_id INT UNSIGNED PRIMARY KEY,
  flow_id INT UNSIGNED NOT NULL,
  step_id VARCHAR(40) NOT NULL,
  run_id INT UNSIGNED NOT NULL,
  email VARCHAR(190) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ec_run (run_id, step_id),
  KEY ix_ec_person (email, flow_id, step_id),
  CONSTRAINT fk_ec_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Campaigns ─────────────────────────
CREATE TABLE email_campaigns (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  design JSON NOT NULL,                       -- MailDesign
  segment_id INT UNSIGNED NULL,               -- a saved segment, else the rules below
  rules JSON NOT NULL,                        -- RuleSet
  per_minute SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  status ENUM('draft','scheduled','sending','paused','sent','cancelled') NOT NULL DEFAULT 'draft',
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  scheduled_at DATETIME NULL,
  started_at DATETIME NULL,
  finished_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_campaigns_status (status, scheduled_at),
  CONSTRAINT fk_campaigns_segment FOREIGN KEY (segment_id) REFERENCES email_segments(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The audience as it was when sending began.
CREATE TABLE email_campaign_recipients (
  campaign_id INT UNSIGNED NOT NULL,
  email VARCHAR(190) NOT NULL,
  user_id INT UNSIGNED NULL,
  status ENUM('pending','sent','skipped') NOT NULL DEFAULT 'pending',
  reason VARCHAR(120) NULL,
  handled_at DATETIME NULL,
  PRIMARY KEY (campaign_id, email),
  KEY ix_ecr_status (campaign_id, status, handled_at),
  CONSTRAINT fk_ecr_campaign FOREIGN KEY (campaign_id) REFERENCES email_campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Results ─────────────────────────
-- Every mail of a flow or campaign. Signed links in the mail name this row, never the address or the target.
CREATE TABLE email_sends (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('flow','campaign') NOT NULL,
  source_id INT UNSIGNED NOT NULL,            -- email_flows.id or email_campaigns.id; the row outlives them
  step_id VARCHAR(40) NOT NULL DEFAULT '',
  run_id INT UNSIGNED NULL,
  outbox_id INT UNSIGNED NULL,
  email VARCHAR(190) NOT NULL,
  user_id INT UNSIGNED NULL,
  is_marketing TINYINT(1) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  failed_at DATETIME NULL,
  opened_at DATETIME NULL,
  clicked_at DATETIME NULL,                   -- last click: orders in the days after it count for this mail
  opens SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  clicks SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  unsubscribed_at DATETIME NULL,
  UNIQUE KEY uq_sends_run (run_id, step_id),
  KEY ix_sends_source (kind, source_id, step_id),
  KEY ix_sends_email (email, created_at),
  KEY ix_sends_outbox (outbox_id),
  KEY ix_sends_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Targets of counted links. A mail contains the number, so nobody can point our address at another website.
CREATE TABLE email_links (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  url_hash CHAR(64) NOT NULL,
  url VARCHAR(1000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email_links (url_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_link_clicks (
  kind ENUM('flow','campaign') NOT NULL,
  source_id INT UNSIGNED NOT NULL,
  step_id VARCHAR(40) NOT NULL DEFAULT '',
  link_id INT UNSIGNED NOT NULL,
  clicks INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, source_id, step_id, link_id),
  CONSTRAINT fk_elc_link FOREIGN KEY (link_id) REFERENCES email_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The one mail an order is credited to: the last one the customer clicked in the days before.
CREATE TABLE email_orders (
  order_id INT UNSIGNED PRIMARY KEY,
  send_id INT UNSIGNED NOT NULL,
  KEY ix_email_orders_send (send_id),
  CONSTRAINT fk_eo_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_eo_send FOREIGN KEY (send_id) REFERENCES email_sends(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
