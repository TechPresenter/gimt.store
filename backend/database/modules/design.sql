-- Visual editor: the design document of the shop (frontend/src/types/design.ts), saved blocks and popup statistics.

CREATE TABLE design_versions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  status ENUM('draft','published','archived') NOT NULL,
  doc MEDIUMTEXT NOT NULL,                        -- JSON exactly as Document::encode() wrote it, so equal designs are equal texts
  revision INT UNSIGNED NOT NULL DEFAULT 1,       -- of the draft: grows with every change, a save on an older one is refused
  note VARCHAR(200) NULL,
  user_id INT UNSIGNED NULL,                      -- who saved the draft or published the version
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  published_at DATETIME NULL,
  current_status VARCHAR(10) AS (IF(status = 'archived', NULL, status)) STORED,
  UNIQUE KEY uq_design_current (current_status),  -- one draft and one published version, any number of archived ones
  KEY idx_design_published (status, published_at),
  CONSTRAINT fk_design_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE design_blocks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('section','popup') NOT NULL,
  name VARCHAR(80) NOT NULL,
  doc MEDIUMTEXT NOT NULL,
  doc_schema TINYINT UNSIGNED NOT NULL DEFAULT 1, -- version of the document it was made for, see Support\Design\Upgrade
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_design_blocks_name (kind, name),
  CONSTRAINT fk_design_block_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE popup_stats (
  popup_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  day DATE NOT NULL,
  views INT UNSIGNED NOT NULL DEFAULT 0,
  clicks INT UNSIGNED NOT NULL DEFAULT 0,
  submits INT UNSIGNED NOT NULL DEFAULT 0,
  closes INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (popup_id, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
