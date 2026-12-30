-- Keys of outside services (Support\Integrations) and WhatsApp messages (Messaging\WhatsApp).

CREATE TABLE integrations (
  name VARCHAR(20) PRIMARY KEY,               -- one of Support\Integrations::NAMES
  config JSON NOT NULL,                       -- what may be shown in the admin panel
  secrets TEXT NULL,                          -- JSON object sealed by Core\Crypto, the name is the context
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  checked_at DATETIME NULL,
  check_ok TINYINT(1) NULL,
  check_message VARCHAR(300) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE whatsapp_rules (
  event VARCHAR(40) PRIMARY KEY,              -- key of Messaging\WhatsAppEvents
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  template VARCHAR(190) NOT NULL DEFAULT '',
  language VARCHAR(15) NOT NULL DEFAULT 'en',
  params JSON NOT NULL,                       -- [{"type": "value" | "text", "value": "…"}] for {{1}}, {{2}} …
  delay_hours SMALLINT UNSIGNED NULL,         -- reminders only: hours after the cart or the delivery
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE whatsapp_outbox (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event VARCHAR(40) NULL,                     -- null = sent by another module, e.g. an e-mail flow
  purpose ENUM('order','marketing','staff','test') NOT NULL,
  phone VARCHAR(20) NOT NULL,                 -- E.164; as typed when it is not a mobile number
  user_id INT UNSIGNED NULL,
  order_id INT UNSIGNED NULL,
  template VARCHAR(190) NOT NULL,
  language VARCHAR(15) NOT NULL,
  body JSON NOT NULL,                         -- the values of {{1}}, {{2}} …
  status ENUM('queued','sent','failed','skipped') NOT NULL DEFAULT 'queued',
  reason VARCHAR(300) NULL,                   -- why it failed, waits or was not sent
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  queued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  next_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  idempotency_key VARCHAR(64) NOT NULL,       -- sent to Snapkio, so a repeated request never sends twice
  once_key VARCHAR(80) NULL,                  -- "order_shipped:12": an event of the shop is queued once
  message_id VARCHAR(64) NULL,                -- Snapkio's id
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wa_once (once_key),
  KEY ix_wa_due (status, next_at),
  KEY ix_wa_event (event, created_at),
  KEY ix_wa_phone (phone, created_at),
  CONSTRAINT fk_wa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_wa_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every yes and no, as proof of consent.
CREATE TABLE whatsapp_consents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  phone VARCHAR(20) NOT NULL,
  kind ENUM('orders','marketing') NOT NULL,
  is_granted TINYINT(1) NOT NULL,
  source VARCHAR(60) NOT NULL,                -- "Checkout GIMT2456", "Profile", "Staff: Asha"
  shared_at DATETIME NULL,                    -- when the yes was written to the contact in Snapkio
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_wac_phone (phone, id),
  KEY ix_wac_share (shared_at, is_granted),
  CONSTRAINT fk_wac_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Numbers that get nothing at all, whatever was ticked elsewhere.
CREATE TABLE whatsapp_opt_outs (
  phone VARCHAR(20) PRIMARY KEY,
  note VARCHAR(200) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wao_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE whatsapp_webhooks (
  event_id VARCHAR(64) PRIMARY KEY,           -- "id" of the signed text: the same on every repetition
  type VARCHAR(60) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_waw_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
