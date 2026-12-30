-- Numbers of Microsoft Clarity (Gimt\Clarity). Clarity only gives out the last three days, so the shop keeps its own history.

-- One period Clarity was asked about. Clarity counts 24, 48 or 72 hours back from the request and sends one number for all of it.
CREATE TABLE clarity_periods (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  last_day DATE NULL,                         -- last day of the period, UTC: 05:30 to 05:30 in India; null = "the last 24 hours" of the button
  days TINYINT UNSIGNED NOT NULL DEFAULT 1,   -- 2 or 3 after days without a request: what belongs to which of them is not known
  ends_at DATETIME NOT NULL,                  -- moment of the request
  parts SET('total','device','page','source','country','browser','os') NOT NULL DEFAULT '', -- what has been fetched so far
  is_cut TINYINT(1) NOT NULL DEFAULT 0,       -- more addresses than the 1,000 rows Clarity sends
  UNIQUE KEY uq_clarity_periods_day (last_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What Clarity counted. Null = Clarity did not say. A share is the percentage of the sessions in which it happened.
CREATE TABLE clarity_numbers (
  period_id INT UNSIGNED NOT NULL,
  part ENUM('total','device','page','source','country','browser','os') NOT NULL,
  name VARCHAR(190) NOT NULL DEFAULT '',      -- path of a page, "Mobile", "India"; '' = the total, or not known
  sessions INT UNSIGNED NOT NULL,
  bot_sessions INT UNSIGNED NULL,
  visitors INT UNSIGNED NULL,
  pages_per_session DECIMAL(8,2) NULL,
  scroll DECIMAL(5,2) NULL,                   -- average depth, 0 to 100
  total_time DECIMAL(14,2) NULL,              -- seconds as Clarity sends them: a sum or an average, see Clarity\Numbers
  active_time DECIMAL(14,2) NULL,
  rage INT UNSIGNED NULL,
  rage_share DECIMAL(5,2) NULL,
  dead INT UNSIGNED NULL,
  dead_share DECIMAL(5,2) NULL,
  quick_back INT UNSIGNED NULL,
  quick_back_share DECIMAL(5,2) NULL,
  excessive_scroll INT UNSIGNED NULL,
  excessive_scroll_share DECIMAL(5,2) NULL,
  script_error INT UNSIGNED NULL,
  script_error_share DECIMAL(5,2) NULL,
  click_error INT UNSIGNED NULL,
  click_error_share DECIMAL(5,2) NULL,
  PRIMARY KEY (period_id, part, name),
  CONSTRAINT fk_clarity_numbers FOREIGN KEY (period_id) REFERENCES clarity_periods(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Every request, failed ones too: Clarity allows ten a day. The key makes an eleventh impossible to miscount.
CREATE TABLE clarity_calls (
  day DATE NOT NULL,                          -- UTC
  number TINYINT UNSIGNED NOT NULL,           -- 1 to 10
  at DATETIME NOT NULL,
  purpose ENUM('days','latest','test') NOT NULL,
  part VARCHAR(10) NOT NULL,
  dimension VARCHAR(20) NULL,                 -- as it was sent to Clarity
  status SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- HTTP status; 0 = no answer
  is_ok TINYINT(1) NOT NULL DEFAULT 0,        -- 0 with status 200 = an answer the shop cannot read
  PRIMARY KEY (day, number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
