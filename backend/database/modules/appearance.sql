-- Appearance beside the design document: feature switches (Support\Features), saved themes, custom scripts and the look of
-- the admin panel (Admin\Appearance).

CREATE TABLE feature_switches (
  feature_key VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, -- key of config/features.php; no row = on for everybody
  is_on TINYINT(1) NOT NULL,
  devices VARCHAR(20) NOT NULL DEFAULT 'all', -- DeviceSet of the design document
  user_id INT UNSIGNED NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_feature_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE feature_changes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  changes JSON NOT NULL,                      -- [{"key", "from", "to", "devices"?: {"from", "to"}}]
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_feature_change_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE design_themes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  theme MEDIUMTEXT NOT NULL,                  -- "theme" of a design document
  doc_schema TINYINT UNSIGNED NOT NULL,       -- version of that document, see Support\Design\Upgrade
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_design_theme_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE custom_scripts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  kind ENUM('inline','file') NOT NULL,
  code MEDIUMTEXT NOT NULL,                   -- the code, or the https address of a file
  place ENUM('head','body') NOT NULL,
  consent ENUM('necessary','analytics','marketing') NOT NULL,
  show_on JSON NOT NULL,
  hide_on JSON NOT NULL,
  hosts JSON NOT NULL,
  user_id INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_custom_script_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every state a script has had. Kept after it is deleted: what ran in the shop must stay traceable.
CREATE TABLE custom_script_versions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  script_id INT UNSIGNED NOT NULL,
  script JSON NOT NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_custom_script_versions (script_id, id),
  CONSTRAINT fk_custom_script_version_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_looks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, -- the newest one is in force; none = the built-in look
  look JSON NOT NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_admin_look_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_look_choices (
  user_id INT UNSIGNED PRIMARY KEY,
  density ENUM('compact','designed','roomy') NULL, -- null = as set for everybody
  sidebar_collapsed TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT fk_admin_look_choice_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
