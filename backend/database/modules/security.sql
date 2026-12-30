-- Sign-in protection of the admin panel and the Security Center (Gimt\Security). The shop works without these tables, with the
-- protection it had before; "migrate" adds them.

-- What the account of a staff member needs beside users.
CREATE TABLE staff_security (
  user_id INT UNSIGNED PRIMARY KEY,
  job_title VARCHAR(80) NULL,
  totp_secret VARCHAR(255) NULL,              -- encrypted with APP_KEY
  totp_since DATETIME NULL,                   -- null = the second step is off
  totp_pending VARCHAR(255) NULL,             -- secret of a new phone, encrypted, until its first code was right
  totp_last_step BIGINT UNSIGNED NULL,        -- 30-second step of the last accepted code: no code works twice
  recovery_codes JSON NULL,                   -- signatures (APP_KEY) of the codes that are left
  password_changed_at DATETIME NULL,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  notify_new_device TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_staff_security_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE password_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_password_history_user (user_id, id),
  CONSTRAINT fk_password_history_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Between password and code, and codes sent by e-mail.
CREATE TABLE sign_in_tickets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,
  user_id INT UNSIGNED NULL,                  -- null = asked for a code for an address that is no staff account
  email VARCHAR(190) NOT NULL,
  stage ENUM('password','otp','otp_app') NOT NULL, -- password: was right. otp: nothing was right yet, only the code from the e-mail counts. otp_app: that code was right, the app is still to come
  browser_hash CHAR(64) NOT NULL,             -- the ticket works only in the browser that got it
  email_code_hash CHAR(64) NULL,              -- sha256 of ticket and code: without the ticket the code cannot be guessed from it
  email_sent_at DATETIME NULL,
  wrong TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  UNIQUE KEY uq_sign_in_tickets (token_hash),
  KEY ix_sign_in_tickets_exp (expires_at),
  CONSTRAINT fk_sign_in_tickets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Computers that skip the code.
CREATE TABLE trusted_devices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  user_agent VARCHAR(255) NULL,
  ip VARCHAR(45) NULL,
  last_used_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_trusted_devices (token_hash),
  KEY ix_trusted_devices_user (user_id),
  CONSTRAINT fk_trusted_devices_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every try to sign in to the panel; kept for 180 days.
CREATE TABLE sign_ins (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,                  -- null = no account with this address
  email VARCHAR(190) NOT NULL,
  result ENUM('ok','failed','blocked') NOT NULL,
  reason VARCHAR(80) NULL,
  second_step ENUM('app','email','recovery','trusted','otp') NULL, -- otp: no password, only a code by e-mail
  browser_hash CHAR(64) NULL,                 -- of a cookie that tells known computers from new ones
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_sign_ins_created (created_at, result),
  KEY ix_sign_ins_user (user_id, created_at),
  KEY ix_sign_ins_ip (ip, created_at),
  CONSTRAINT fk_sign_ins_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- An account that is closed for one network after too many wrong passwords or codes.
CREATE TABLE sign_in_locks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  network VARCHAR(45) NOT NULL,               -- RateLimiter::network(); '' = from everywhere
  ip VARCHAR(45) NULL,
  until DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sign_in_locks (email, network),
  KEY ix_sign_in_locks_until (until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE address_rules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('block','allow') NOT NULL,
  address VARCHAR(50) NOT NULL,               -- address or range in CIDR notation, as shown
  first_ip VARBINARY(16) NOT NULL,            -- inet_pton of both ends, IPv4 as ::ffff:a.b.c.d
  last_ip VARBINARY(16) NOT NULL,
  note VARCHAR(160) NULL,
  is_automatic TINYINT(1) NOT NULL DEFAULT 0,
  expires_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_address_rules (type, address),
  KEY ix_address_rules_range (first_ip, last_ip),
  CONSTRAINT fk_address_rules_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE security_incidents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(40) NOT NULL,
  topic VARCHAR(190) NOT NULL DEFAULT '',     -- what it is about, e.g. an address: an open one of the same kind and topic is counted up
  open_key CHAR(64) NULL,                     -- hash of kind and topic while it is open, so that two requests never make two entries
  severity ENUM('low','medium','high') NOT NULL,
  title VARCHAR(190) NOT NULL,
  text VARCHAR(1000) NULL,
  times INT UNSIGNED NOT NULL DEFAULT 1,
  state ENUM('open','resolved') NOT NULL DEFAULT 'open',
  note VARCHAR(1000) NULL,
  reported_by INT UNSIGNED NULL,              -- null = by itself
  resolved_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  alerted_at DATETIME NULL,                   -- last e-mail about it, at most one an hour
  resolved_at DATETIME NULL,
  UNIQUE KEY uq_security_incidents_open (open_key),
  KEY ix_security_incidents_state (state, last_at),
  CONSTRAINT fk_security_incidents_by FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_security_incidents_done FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Last result of every check, and the fingerprint of the server code that was accepted.
CREATE TABLE security_checks (
  name VARCHAR(40) PRIMARY KEY,
  state ENUM('ok','look','failed') NOT NULL,
  title VARCHAR(120) NOT NULL,
  text VARCHAR(400) NOT NULL,
  href VARCHAR(190) NULL,
  position TINYINT UNSIGNED NOT NULL DEFAULT 0,
  accepted MEDIUMTEXT NULL,                   -- check "code": path and hash of every file, signed with APP_KEY
  ran_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The files lie encrypted in storage/backups.
CREATE TABLE backups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  file VARCHAR(120) NOT NULL,
  state ENUM('ready','working','failed') NOT NULL DEFAULT 'working',
  reason ENUM('schedule','person','restore') NOT NULL,
  user_id INT UNSIGNED NULL,
  size BIGINT UNSIGNED NOT NULL DEFAULT 0,
  tables_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  rows_count INT UNSIGNED NOT NULL DEFAULT 0,
  sha256 CHAR(64) NULL,
  error VARCHAR(300) NULL,
  checked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_backups_file (file),
  CONSTRAINT fk_backups_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rights that differ from config/permissions.php, and roles made in this shop.
CREATE TABLE staff_roles (
  name VARCHAR(20) PRIMARY KEY,
  label VARCHAR(40) NOT NULL,
  permissions JSON NOT NULL,
  is_own TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- HMAC over an entry of audit_logs and the seal before it.
CREATE TABLE audit_seals (
  audit_id BIGINT UNSIGNED PRIMARY KEY,
  seal CHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
