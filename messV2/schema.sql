-- ============================================================================
-- মেসের হিসাব V2 (MesserHisab V2) — MySQL / MariaDB Database Schema
-- Matches MesserHisab Android Backup JSON (schemaVersion: 1)
-- Charset: utf8mb4_unicode_ci (Full Bengali Unicode Support)
-- Engine: InnoDB
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `user_profile` (
  `id` INT NOT NULL,
  `name` VARCHAR(255) NOT NULL DEFAULT '',
  `mobile_number` VARCHAR(50) NOT NULL DEFAULT '',
  `updated_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_settings` (
  `id` INT NOT NULL,
  `theme` VARCHAR(20) NOT NULL DEFAULT 'LIGHT',
  `currency_symbol` VARCHAR(10) NOT NULL DEFAULT '₹',
  `last_selected_period_id` INT NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `team_members` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `initial_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` BIGINT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_team_members_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `meal_periods` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `period_name` VARCHAR(255) NOT NULL,
  `start_date` BIGINT NOT NULL DEFAULT 0,
  `end_date` BIGINT NOT NULL DEFAULT 0,
  `created_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_meal_periods_start` (`start_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `market_expenses` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `period_id` INT NOT NULL,
  `description` TEXT NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `paid_by_member_id` INT NOT NULL,
  `date` BIGINT NOT NULL DEFAULT 0,
  `notes` TEXT NULL,
  `created_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_market_expenses_period` (`period_id`),
  KEY `idx_market_expenses_member` (`paid_by_member_id`),
  KEY `idx_market_expenses_date` (`date`),
  CONSTRAINT `fk_market_expenses_period`
    FOREIGN KEY (`period_id`) REFERENCES `meal_periods` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_market_expenses_member`
    FOREIGN KEY (`paid_by_member_id`) REFERENCES `team_members` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `meal_entries` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `period_id` INT NOT NULL,
  `date` BIGINT NOT NULL DEFAULT 0,
  `meal_session` VARCHAR(50) NOT NULL DEFAULT 'DINNER',
  `created_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_meal_entries_period` (`period_id`),
  KEY `idx_meal_entries_date_session` (`date`, `meal_session`),
  CONSTRAINT `fk_meal_entries_period`
    FOREIGN KEY (`period_id`) REFERENCES `meal_periods` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `meal_participants` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `meal_entry_id` INT NOT NULL,
  `member_id` INT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_meal_entry_member` (`meal_entry_id`, `member_id`),
  KEY `idx_meal_participants_member` (`member_id`),
  CONSTRAINT `fk_meal_participants_entry`
    FOREIGN KEY (`meal_entry_id`) REFERENCES `meal_entries` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_meal_participants_member`
    FOREIGN KEY (`member_id`) REFERENCES `team_members` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `exported_pdfs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `period_id` INT NULL DEFAULT NULL,
  `file_name` VARCHAR(255) NOT NULL DEFAULT '',
  `file_path` TEXT NULL,
  `period_name` VARCHAR(255) NULL DEFAULT NULL,
  `exported_at` BIGINT NOT NULL DEFAULT 0,
  `extra_json` LONGTEXT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `period_member_balances` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `period_id` INT NOT NULL,
  `member_id` INT NOT NULL,
  `initial_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `updated_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_period_member` (`period_id`, `member_id`),
  KEY `idx_pmb_member` (`member_id`),
  CONSTRAINT `fk_pmb_period`
    FOREIGN KEY (`period_id`) REFERENCES `meal_periods` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_pmb_member`
    FOREIGN KEY (`member_id`) REFERENCES `team_members` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mess_owner_config` (
  `id` INT NOT NULL,
  `owner_member_id` INT NULL DEFAULT NULL,
  `upi_id` VARCHAR(120) NOT NULL DEFAULT '',
  `mobile_number` VARCHAR(50) NOT NULL DEFAULT '',
  `updated_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_mess_owner_member`
    FOREIGN KEY (`owner_member_id`) REFERENCES `team_members` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(64) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `updated_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_config` (
  `config_key` VARCHAR(64) NOT NULL,
  `config_value` TEXT NOT NULL,
  `updated_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
