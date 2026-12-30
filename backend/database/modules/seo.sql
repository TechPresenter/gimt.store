-- SEO suite (Gimt\Seo, Gimt\Admin\Seo). Titles and descriptions of a record stay in its own table.

-- Patterns, structured data, robots.txt, llms.txt and audit options; defaults are in Seo\SeoSettings.
CREATE TABLE seo_settings (
  name VARCHAR(40) PRIMARY KEY,
  value JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What the meta editor keeps besides title and description.
CREATE TABLE seo_meta (
  type VARCHAR(20) NOT NULL,                  -- key of Seo\Records
  record_key VARCHAR(190) NOT NULL,           -- id of the record; the path for type "route"
  focus_keyword VARCHAR(100) NULL,
  og_image VARCHAR(255) NULL,
  noindex TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (type, record_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Addresses that answered "not found". No address, browser or account of the visitor is kept.
CREATE TABLE seo_misses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  path VARCHAR(255) NOT NULL,
  hits INT UNSIGNED NOT NULL DEFAULT 1,
  referrer VARCHAR(255) NULL,                 -- last page that led here, without its query
  is_ignored TINYINT(1) NOT NULL DEFAULT 0,
  first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seo_misses_path (path),
  KEY ix_seo_misses (is_ignored, hits)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE seo_audits (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  status ENUM('queued','crawling','images','finished','stopped','failed') NOT NULL DEFAULT 'queued',
  started_by INT UNSIGNED NULL,               -- null = weekly run or console
  max_pages INT UNSIGNED NOT NULL,
  delay_ms INT UNSIGNED NOT NULL,
  pages_done INT UNSIGNED NOT NULL DEFAULT 0,
  score TINYINT UNSIGNED NULL,
  indexable INT UNSIGNED NOT NULL DEFAULT 0,
  high INT UNSIGNED NOT NULL DEFAULT 0,       -- problems by severity
  medium INT UNSIGNED NOT NULL DEFAULT 0,
  low INT UNSIGNED NOT NULL DEFAULT 0,
  problems JSON NULL,                         -- {code: {"count": 3, "new": 1, "fixed": 0}}
  site JSON NULL,                             -- robots.txt text, sitemap state
  failures TINYINT UNSIGNED NOT NULL DEFAULT 0, -- requests without an answer in a row
  message VARCHAR(255) NULL,
  claimed_until DATETIME NULL,                -- one worker at a time; runs out when it crashes
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  KEY ix_seo_audits_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seo_audit_pages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audit_id INT UNSIGNED NOT NULL,
  path VARCHAR(500) NOT NULL,
  path_hash CHAR(40) NOT NULL,
  state ENUM('waiting','done','blocked') NOT NULL DEFAULT 'waiting',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  depth SMALLINT UNSIGNED NULL,               -- clicks from the homepage; null = no link found
  in_sitemap TINYINT(1) NOT NULL DEFAULT 0,
  status SMALLINT UNSIGNED NULL,              -- 0 = no answer
  redirect_to VARCHAR(500) NULL,
  indexable TINYINT(1) NOT NULL DEFAULT 0,
  title VARCHAR(500) NULL,
  words INT UNSIGNED NOT NULL DEFAULT 0,
  answer_ms INT UNSIGNED NOT NULL DEFAULT 0,
  bytes INT UNSIGNED NOT NULL DEFAULT 0,
  inlinks INT UNSIGNED NOT NULL DEFAULT 0,    -- pages with a link to this one
  content_links INT UNSIGNED NOT NULL DEFAULT 0, -- of these, links in the content rather than menu or footer
  score TINYINT UNSIGNED NULL,
  facts JSON NULL,                            -- Seo\Audit\PageReader
  UNIQUE KEY uq_seo_audit_pages (audit_id, path_hash),
  KEY ix_seo_audit_pages_next (audit_id, state, depth),
  CONSTRAINT fk_seo_audit_pages FOREIGN KEY (audit_id) REFERENCES seo_audits(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seo_audit_issues (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audit_id INT UNSIGNED NOT NULL,
  page_id INT UNSIGNED NULL,                  -- null = the whole site
  code VARCHAR(40) NOT NULL,                  -- key of Seo\Audit\Problems
  detail VARCHAR(500) NULL,
  is_new TINYINT(1) NOT NULL DEFAULT 0,       -- not found by the audit before
  KEY ix_seo_audit_issues (audit_id, code),
  KEY ix_seo_audit_issues_page (page_id),
  CONSTRAINT fk_seo_audit_issues FOREIGN KEY (audit_id) REFERENCES seo_audits(id) ON DELETE CASCADE,
  CONSTRAINT fk_seo_audit_issues_page FOREIGN KEY (page_id) REFERENCES seo_audit_pages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seo_audit_images (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audit_id INT UNSIGNED NOT NULL,
  page_id INT UNSIGNED NOT NULL,              -- first page that shows it
  path VARCHAR(500) NOT NULL,
  path_hash CHAR(40) NOT NULL,
  status SMALLINT UNSIGNED NULL,              -- null = not asked yet
  bytes INT UNSIGNED NULL,
  UNIQUE KEY uq_seo_audit_images (audit_id, path_hash),
  CONSTRAINT fk_seo_audit_images FOREIGN KEY (audit_id) REFERENCES seo_audits(id) ON DELETE CASCADE,
  CONSTRAINT fk_seo_audit_images_page FOREIGN KEY (page_id) REFERENCES seo_audit_pages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- PageSpeed Insights results.
CREATE TABLE seo_speed_tests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  path VARCHAR(255) NOT NULL,
  strategy ENUM('mobile','desktop') NOT NULL,
  status ENUM('queued','running','done','failed') NOT NULL DEFAULT 'queued',
  score TINYINT UNSIGNED NULL,                -- performance, 0-100
  metrics JSON NULL,                          -- lab and field values, advice; Seo\Google\PageSpeed
  message VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  started_at DATETIME NULL,
  finished_at DATETIME NULL,
  KEY ix_seo_speed (path, strategy, id),
  KEY ix_seo_speed_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where the periodic work of the suite stands (Seo\Jobs, Seo\Job).
CREATE TABLE seo_jobs (
  name VARCHAR(20) PRIMARY KEY,               -- key of Seo\Jobs::STEPS
  next_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, -- not before
  claimed_until DATETIME NULL,                -- one worker at a time; runs out when it crashes
  done_at DATETIME NULL,                      -- last time it went through to the end
  message VARCHAR(500) NULL,                  -- why it is waiting
  state JSON NULL                             -- where to go on
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Search words the owner follows. Their history is kept for good: Google forgets after 16 months.
CREATE TABLE seo_keywords (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  phrase VARCHAR(190) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL, -- lower case, as Search Console writes it
  page VARCHAR(255) NULL,                     -- the page that should be found
  tag VARCHAR(40) NOT NULL DEFAULT '',
  filled_until DATE NULL,                     -- last finished day that is stored; null = nothing fetched yet
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seo_keywords (phrase),
  KEY ix_seo_keywords_filled (filled_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Days are those of Google (Pacific Time). No row = not shown on that day.
CREATE TABLE seo_keyword_days (
  keyword_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  clicks INT UNSIGNED NOT NULL,
  impressions INT UNSIGNED NOT NULL,
  position DECIMAL(6,2) NOT NULL,             -- average over all impressions
  page VARCHAR(255) NOT NULL,                 -- the page that was shown most often
  PRIMARY KEY (keyword_id, day),
  CONSTRAINT fk_seo_keyword_days FOREIGN KEY (keyword_id) REFERENCES seo_keywords(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The whole shop in Google search, day by day.
CREATE TABLE seo_search_days (
  day DATE PRIMARY KEY,
  clicks INT UNSIGNED NOT NULL,
  impressions INT UNSIGNED NOT NULL,
  position DECIMAL(6,2) NULL,
  is_final TINYINT(1) NOT NULL                -- 0 = Google may still change it, so it is fetched again
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What Google's URL inspection says about every page of the sitemap.
CREATE TABLE seo_index_pages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  path VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  name VARCHAR(255) NOT NULL,
  kind VARCHAR(20) NOT NULL,                  -- group of Store\Seo\Sitemap
  changed_at DATETIME NULL,
  state VARCHAR(20) NOT NULL DEFAULT 'waiting', -- key of Seo\Indexing\States
  verdict VARCHAR(30) NULL,                   -- these as Google writes them
  coverage VARCHAR(190) NULL,
  robots VARCHAR(40) NULL,
  indexing VARCHAR(40) NULL,
  fetched VARCHAR(40) NULL,
  crawled_at DATETIME NULL,
  google_canonical VARCHAR(500) NULL,
  own_canonical VARCHAR(500) NULL,
  link VARCHAR(500) NULL,
  checked_at DATETIME NULL,
  UNIQUE KEY uq_seo_index_pages (path),
  KEY ix_seo_index_pages_checked (checked_at),
  KEY ix_seo_index_pages_state (state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seo_index_days (
  day DATE PRIMARY KEY,
  pages INT UNSIGNED NOT NULL,
  checked INT UNSIGNED NOT NULL,              -- pages with a result
  indexed INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Links on other websites that lead to the shop.
CREATE TABLE seo_backlinks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  url VARCHAR(500) NOT NULL,                  -- the page with the link
  url_hash CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  domain VARCHAR(190) NOT NULL,               -- its website, without "www."
  target VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '', -- page of the shop; '' = not known yet
  anchor VARCHAR(255) NULL,                   -- words of the link
  kind ENUM('follow','nofollow','sponsored','ugc') NULL, -- null = not seen yet
  state ENUM('waiting','live','lost','unreachable') NOT NULL DEFAULT 'waiting',
  source ENUM('google','bing','file','visits','hand') NOT NULL,
  message VARCHAR(255) NULL,                  -- why it is lost or could not be checked
  first_seen_at DATETIME NOT NULL,
  last_seen_at DATETIME NOT NULL,
  lost_at DATETIME NULL,
  checked_at DATETIME NULL,
  next_check_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  failures TINYINT UNSIGNED NOT NULL DEFAULT 0, -- checks in a row without an answer
  target_status SMALLINT UNSIGNED NULL,       -- what the page of the shop answers
  is_removed TINYINT(1) NOT NULL DEFAULT 0,   -- taken off the list by staff; stays, so that no source brings it back
  UNIQUE KEY uq_seo_backlinks (url_hash, target),
  KEY ix_seo_backlinks_next (is_removed, next_check_at),
  KEY ix_seo_backlinks_domain (domain, checked_at),
  KEY ix_seo_backlinks_target (target),
  KEY ix_seo_backlinks_checked (checked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chrome UX Report: what visitors with Chrome measured. path '' = the whole shop. No values = too few visitors.
CREATE TABLE seo_field_data (
  path VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  device ENUM('phone','computer') NOT NULL,
  numbers JSON NULL,                          -- Seo\Google\ChromeReport::read()
  history JSON NULL,
  checked_at DATETIME NOT NULL,
  PRIMARY KEY (path, device)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
