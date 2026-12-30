-- The shop's own visitor statistics (Gimt\Analytics). No cookie, name, account or internet address of a visitor is kept.
-- Texts are compared letter by letter (utf8mb4_bin): /a and /A are two addresses. Words of campaigns are stored in small letters.
-- The primary keys put rows that are read together next to each other on the disk: visits of a day, pages and goals of a visit.

CREATE TABLE visit_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  token CHAR(22) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,       -- made up by the browser
  visitor CHAR(22) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,     -- a new one every day unless the visitor agreed to be recognised
  day DATE NOT NULL,                          -- Indian day of the start
  started_at DATETIME NOT NULL,
  last_at DATETIME NOT NULL,                  -- last sign of life
  has_arrival TINYINT(1) NOT NULL DEFAULT 0,  -- source and place are known; 0 = the message of the first page is missing
  is_returning TINYINT(1) NOT NULL DEFAULT 0,
  channel VARCHAR(12) NOT NULL,               -- Channel in frontend/src/types/analytics.ts
  source VARCHAR(80) NOT NULL,                -- "Google", "WhatsApp", host of a website, or utm_source; '' = direct
  referrer VARCHAR(255) NULL,                 -- without its query
  medium VARCHAR(80) NULL,
  campaign VARCHAR(120) NULL,
  term VARCHAR(120) NULL,
  content VARCHAR(120) NULL,
  country CHAR(2) NOT NULL DEFAULT '',
  region VARCHAR(80) NOT NULL DEFAULT '',
  city VARCHAR(80) NOT NULL DEFAULT '',
  device ENUM('phone','tablet','computer') NOT NULL,
  browser VARCHAR(30) NOT NULL,
  os VARCHAR(30) NOT NULL,
  screen SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  language VARCHAR(12) NOT NULL DEFAULT '',
  landing VARCHAR(190) NOT NULL,
  exit_path VARCHAR(190) NOT NULL,
  views SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  events SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- goals reached; looking at a product is none
  seconds INT UNSIGNED NOT NULL DEFAULT 0,    -- time in view, over all pages
  step TINYINT UNSIGNED NOT NULL DEFAULT 0,   -- 0 visit, 1 product, 2 cart, 3 checkout, 4 purchase
  orders SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  revenue INT UNSIGNED NOT NULL DEFAULT 0,    -- paise
  PRIMARY KEY (day, id),
  UNIQUE KEY uq_visit_sessions_id (id),
  UNIQUE KEY uq_visit_sessions_token (token),
  KEY ix_visit_sessions_last (last_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE visit_views (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  token CHAR(22) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  day DATE NOT NULL,                          -- of the visit, also after midnight
  at DATETIME NOT NULL,
  path VARCHAR(190) NOT NULL,
  title VARCHAR(190) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  kind VARCHAR(10) NOT NULL,                  -- PageKind
  product_id INT UNSIGNED NULL,
  is_missing TINYINT(1) NOT NULL DEFAULT 0,
  is_first TINYINT(1) NOT NULL,               -- this address was not opened before in the visit: so a visit counts once per page
  is_first_of_kind TINYINT(1) NOT NULL,       -- the same for the kind of page
  seconds SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  scroll TINYINT UNSIGNED NOT NULL DEFAULT 0,
  lcp MEDIUMINT UNSIGNED NULL,                -- milliseconds
  inp MEDIUMINT UNSIGNED NULL,
  cls SMALLINT UNSIGNED NULL,                 -- times 1000
  fcp MEDIUMINT UNSIGNED NULL,
  ttfb MEDIUMINT UNSIGNED NULL,
  PRIMARY KEY (session_id, id),
  UNIQUE KEY uq_visit_views_id (id),
  UNIQUE KEY uq_visit_views_token (token),
  KEY ix_visit_views_path (path, day),
  KEY ix_visit_views_at (at),
  CONSTRAINT fk_visit_views FOREIGN KEY (session_id) REFERENCES visit_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE visit_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  view_id BIGINT UNSIGNED NULL,
  token CHAR(22) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  day DATE NOT NULL,                          -- of the visit
  at DATETIME NOT NULL,
  name VARCHAR(20) NOT NULL,                  -- GoalName
  label VARCHAR(190) NULL,
  product_id INT UNSIGNED NULL,
  order_id INT UNSIGNED NULL,
  value INT UNSIGNED NOT NULL DEFAULT 0,      -- paise, looked up by the server
  PRIMARY KEY (session_id, id),
  UNIQUE KEY uq_visit_events_id (id),
  UNIQUE KEY uq_visit_events_token (token),
  UNIQUE KEY uq_visit_events_order (order_id), -- an order counts once
  CONSTRAINT fk_visit_events FOREIGN KEY (session_id) REFERENCES visit_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Clicks are only added up; which visit they belong to is not kept.
CREATE TABLE visit_clicks (
  day DATE NOT NULL,
  path VARCHAR(190) NOT NULL,
  target VARCHAR(80) NOT NULL,
  device ENUM('phone','tablet','computer') NOT NULL,
  clicks INT UNSIGNED NOT NULL DEFAULT 0,
  rage INT UNSIGNED NOT NULL DEFAULT 0,
  dead INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, target, device),
  KEY ix_visit_clicks_path (path, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Totals of days whose single visits were deleted after some months. The newest day here is the last one that is not in visit_sessions any more.
CREATE TABLE visit_days (
  day DATE PRIMARY KEY,
  visitors INT UNSIGNED NOT NULL,
  sessions INT UNSIGNED NOT NULL,
  views INT UNSIGNED NOT NULL,
  bounces INT UNSIGNED NOT NULL,
  returning_visits INT UNSIGNED NOT NULL,
  seconds BIGINT UNSIGNED NOT NULL,
  conversions INT UNSIGNED NOT NULL,          -- visits with an order
  orders INT UNSIGNED NOT NULL,
  revenue BIGINT UNSIGNED NOT NULL            -- paise
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reports the team put together and saved.
CREATE TABLE visit_reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  config JSON NOT NULL,                       -- ReportConfig
  created_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
