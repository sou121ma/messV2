<?php
/**
 * মেসের হিসাব V2 — Core Database Connection & Auto-Setup Engine
 * Compatible with PHP 7.4 and PHP 8.x (PDO MySQL / MariaDB, utf8mb4)
 */

declare(strict_types=1);

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath((string) $_SERVER['SCRIPT_FILENAME']) === realpath(__FILE__)) {
    http_response_code(403);
    exit('Forbidden');
}

date_default_timezone_set('Asia/Kolkata');

define('MESS_ROOT_DIR', dirname(__DIR__));
define('MESS_DATA_DIR', MESS_ROOT_DIR . DIRECTORY_SEPARATOR . 'data');
define('MESS_BACKUP_FILE', MESS_DATA_DIR . DIRECTORY_SEPARATOR . 'MesserHisab_Backup.json');
define('MESS_CACHE_FILE', MESS_ROOT_DIR . DIRECTORY_SEPARATOR . 'cache-version.json');
define('MESS_MAX_UPLOAD_BYTES', 10 * 1024 * 1024); // 10 MB

class MessDbConfigException extends RuntimeException
{
    public string $errorCode;

    public function __construct(string $errorCode, string $message)
    {
        parent::__construct($message);
        $this->errorCode = $errorCode;
    }
}

/**
 * Returns current timestamp in epoch milliseconds.
 */
function nowEpochMs(): int
{
    return (int) round(microtime(true) * 1000);
}

/**
 * Escapes HTML output safely to prevent XSS.
 */
function e($value): string
{
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Sends a clean no-cache JSON response and exits.
 */
function sendJsonResponse(int $statusCode, array $payload): void
{
    if (!headers_sent()) {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('Expires: 0');
        header('X-Content-Type-Options: nosniff');
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Loads db_config.php and returns a configured PDO instance.
 * Runs idempotent Auto-Setup (CREATE TABLE IF NOT EXISTS) once per request.
 */
function getMessDb(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $configPath = MESS_ROOT_DIR . DIRECTORY_SEPARATOR . 'db_config.php';
    if (!is_file($configPath) || !is_readable($configPath)) {
        throw new MessDbConfigException(
            'DB_CONFIG_MISSING',
            'Database configuration file (db_config.php) is missing.'
        );
    }

    $db_name = '';
    $db_host = '';
    $db_port = '';
    $db_username = '';
    $db_password = '';

    include $configPath;

    $host = trim((string) $db_host);
    $name = trim((string) $db_name);
    $user = trim((string) $db_username);
    $pass = (string) $db_password;
    $portRaw = trim((string) $db_port);
    $port = ($portRaw !== '' && ctype_digit($portRaw)) ? (int) $portRaw : 3306;

    if ($host === '' || $name === '' || $user === '') {
        throw new MessDbConfigException(
            'DB_NOT_CONFIGURED',
            'Database is not configured yet. Please open db_config.php and enter your MySQL host, database name, username, and password.'
        );
    }

    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $host, $port, $name);

    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
        ]);
    } catch (PDOException $ex) {
        error_log('[MesserHisab DB] Connection failed: ' . $ex->getMessage());
        throw new MessDbConfigException(
            'DB_CONNECTION_FAILED',
            'Could not connect to MySQL database. Please verify your credentials in db_config.php.'
        );
    }

    ensureDatabaseSchema($pdo);
    return $pdo;
}

/**
 * Automatically creates all required MySQL tables and initial defaults on first run.
 */
function ensureDatabaseSchema(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }

    $ddlStatements = [
        "CREATE TABLE IF NOT EXISTS `user_profile` (
            `id` INT NOT NULL,
            `name` VARCHAR(255) NOT NULL DEFAULT '',
            `mobile_number` VARCHAR(50) NOT NULL DEFAULT '',
            `updated_at` BIGINT NOT NULL DEFAULT 0,
            PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `app_settings` (
            `id` INT NOT NULL,
            `theme` VARCHAR(20) NOT NULL DEFAULT 'LIGHT',
            `currency_symbol` VARCHAR(10) NOT NULL DEFAULT '₹',
            `last_selected_period_id` INT NULL DEFAULT NULL,
            PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `team_members` (
            `id` INT NOT NULL AUTO_INCREMENT,
            `name` VARCHAR(255) NOT NULL,
            `initial_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
            `created_at` BIGINT NOT NULL DEFAULT 0,
            `is_active` TINYINT(1) NOT NULL DEFAULT 1,
            PRIMARY KEY (`id`),
            KEY `idx_team_members_active` (`is_active`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `meal_periods` (
            `id` INT NOT NULL AUTO_INCREMENT,
            `period_name` VARCHAR(255) NOT NULL,
            `start_date` BIGINT NOT NULL DEFAULT 0,
            `end_date` BIGINT NOT NULL DEFAULT 0,
            `created_at` BIGINT NOT NULL DEFAULT 0,
            PRIMARY KEY (`id`),
            KEY `idx_meal_periods_start` (`start_date`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `market_expenses` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `meal_entries` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `meal_participants` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `exported_pdfs` (
            `id` INT NOT NULL AUTO_INCREMENT,
            `period_id` INT NULL DEFAULT NULL,
            `file_name` VARCHAR(255) NOT NULL DEFAULT '',
            `file_path` TEXT NULL,
            `period_name` VARCHAR(255) NULL DEFAULT NULL,
            `exported_at` BIGINT NOT NULL DEFAULT 0,
            `extra_json` LONGTEXT NULL,
            PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `period_member_balances` (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `mess_owner_config` (
            `id` INT NOT NULL,
            `owner_member_id` INT NULL DEFAULT NULL,
            `upi_id` VARCHAR(120) NOT NULL DEFAULT '',
            `mobile_number` VARCHAR(50) NOT NULL DEFAULT '',
            `updated_at` BIGINT NOT NULL DEFAULT 0,
            PRIMARY KEY (`id`),
            CONSTRAINT `fk_mess_owner_member`
                FOREIGN KEY (`owner_member_id`) REFERENCES `team_members` (`id`)
                ON DELETE SET NULL ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `admin_users` (
            `id` INT NOT NULL AUTO_INCREMENT,
            `username` VARCHAR(64) NOT NULL,
            `password_hash` VARCHAR(255) NOT NULL,
            `updated_at` BIGINT NOT NULL DEFAULT 0,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uq_admin_username` (`username`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `admin_config` (
            `config_key` VARCHAR(64) NOT NULL,
            `config_value` TEXT NOT NULL,
            `updated_at` BIGINT NOT NULL DEFAULT 0,
            PRIMARY KEY (`config_key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];

    foreach ($ddlStatements as $sql) {
        $pdo->exec($sql);
    }

    $now = nowEpochMs();

    // Ensure singleton app_settings row
    $stmt = $pdo->prepare('INSERT IGNORE INTO `app_settings` (`id`, `theme`, `currency_symbol`, `last_selected_period_id`) VALUES (1, :theme, :sym, NULL)');
    $stmt->execute([':theme' => 'LIGHT', ':sym' => '₹']);

    // Ensure singleton user_profile row
    $stmt = $pdo->prepare('INSERT IGNORE INTO `user_profile` (`id`, `name`, `mobile_number`, `updated_at`) VALUES (1, :name, :mobile, :updated)');
    $stmt->execute([':name' => 'Mess Manager', ':mobile' => '', ':updated' => $now]);

    // Ensure singleton mess_owner_config row
    $ownerStmt = $pdo->prepare('INSERT IGNORE INTO `mess_owner_config` (`id`, `owner_member_id`, `upi_id`, `mobile_number`, `updated_at`) VALUES (1, NULL, :upi, :mob, :upd)');
    $ownerStmt->execute([':upi' => '', ':mob' => '', ':upd' => $now]);

    // Seed default admin account if admin_users table is empty (documented in README.md)
    $adminCount = (int) $pdo->query('SELECT COUNT(*) FROM `admin_users`')->fetchColumn();
    if ($adminCount === 0) {
        $defaultHash = password_hash('Messer@2026', PASSWORD_DEFAULT);
        $insertAdmin = $pdo->prepare('INSERT INTO `admin_users` (`username`, `password_hash`, `updated_at`) VALUES (:u, :h, :t)');
        $insertAdmin->execute([
            ':u' => 'admin',
            ':h' => $defaultHash,
            ':t' => $now,
        ]);
    }

    // Seed default admin_config entries (Upload API Token + cache timestamp)
    $tokenStmt = $pdo->prepare('SELECT `config_value` FROM `admin_config` WHERE `config_key` = :k');
    $tokenStmt->execute([':k' => 'upload_api_token']);
    if ($tokenStmt->fetchColumn() === false) {
        $randomToken = bin2hex(random_bytes(24));
        $insCfg = $pdo->prepare('INSERT IGNORE INTO `admin_config` (`config_key`, `config_value`, `updated_at`) VALUES (:k, :v, :t)');
        $insCfg->execute([':k' => 'upload_api_token', ':v' => $randomToken, ':t' => $now]);
        $insCfg->execute([':k' => 'upload_token_enabled', ':v' => '0', ':t' => $now]);
        $insCfg->execute([':k' => 'data_version', ':v' => (string) $now, ':t' => $now]);
    }

    // One-time auto-import of bundled data/MesserHisab_Backup.json on fresh empty database
    $seedStmt = $pdo->prepare('SELECT `config_value` FROM `admin_config` WHERE `config_key` = :k');
    $seedStmt->execute([':k' => 'initial_backup_seeded']);
    if ($seedStmt->fetchColumn() === false) {
        $memberCount = (int) $pdo->query('SELECT COUNT(*) FROM `team_members`')->fetchColumn();
        $periodCount = (int) $pdo->query('SELECT COUNT(*) FROM `meal_periods`')->fetchColumn();
        if ($memberCount === 0 && $periodCount === 0 && is_file(MESS_BACKUP_FILE) && is_readable(MESS_BACKUP_FILE)) {
            $rawSeed = @file_get_contents(MESS_BACKUP_FILE);
            if (is_string($rawSeed) && trim($rawSeed) !== '') {
                if (strncmp($rawSeed, "\xEF\xBB\xBF", 3) === 0) {
                    $rawSeed = substr($rawSeed, 3);
                }
                $decodedSeed = json_decode($rawSeed, true);
                require_once __DIR__ . '/backup_sync.php';
                if (is_array($decodedSeed) && validateMesserHisabBackup($decodedSeed) === null) {
                    syncBackupToDatabase($pdo, $decodedSeed);
                }
            }
        }
        setAdminConfigValue($pdo, 'initial_backup_seeded', '1');
    }

    $checked = true;
}

/**
 * Reads a key from admin_config table.
 */
function getAdminConfigValue(PDO $pdo, string $key, string $default = ''): string
{
    $stmt = $pdo->prepare('SELECT `config_value` FROM `admin_config` WHERE `config_key` = :k LIMIT 1');
    $stmt->execute([':k' => $key]);
    $val = $stmt->fetchColumn();
    return $val !== false ? (string) $val : $default;
}

/**
 * Upserts a key into admin_config table.
 */
function setAdminConfigValue(PDO $pdo, string $key, string $value): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO `admin_config` (`config_key`, `config_value`, `updated_at`)
         VALUES (:k, :v, :t)
         ON DUPLICATE KEY UPDATE `config_value` = VALUES(`config_value`), `updated_at` = VALUES(`updated_at`)'
    );
    $stmt->execute([
        ':k' => $key,
        ':v' => $value,
        ':t' => nowEpochMs(),
    ]);
}

/**
 * Updates both DB data_version and cache-version.json atomically so the Public View refreshes immediately.
 */
function bumpSiteCacheVersion(PDO $pdo, string $reason = 'db_update'): array
{
    $nowUnix = time();
    $version = $nowUnix . '-' . bin2hex(random_bytes(4));
    $info = [
        'version'       => $version,
        'updatedAt'     => date('d M Y, h:i:s A', $nowUnix),
        'updatedAtUnix' => $nowUnix,
        'reason'        => $reason,
    ];

    setAdminConfigValue($pdo, 'data_version', $version);

    $encoded = json_encode($info, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if (is_string($encoded) && is_writable(MESS_ROOT_DIR)) {
        $tmp = MESS_ROOT_DIR . DIRECTORY_SEPARATOR . '.cache_ver_' . bin2hex(random_bytes(6)) . '.tmp';
        if (@file_put_contents($tmp, $encoded, LOCK_EX) !== false) {
            @chmod($tmp, 0644);
            if (!@rename($tmp, MESS_CACHE_FILE)) {
                @file_put_contents(MESS_CACHE_FILE, $encoded, LOCK_EX);
                @unlink($tmp);
            }
        }
    }

    return $info;
}

/**
 * Renders a clean, user-friendly configuration message when db_config.php is empty or invalid.
 */
function renderDatabaseSetupErrorPage(MessDbConfigException $ex): void
{
    http_response_code(503);
    header('Content-Type: text/html; charset=utf-8');
    $msg = e($ex->getMessage());
    echo <<<HTML
<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Database Setup Required — মেসের হিসাব V2</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background:#F4F7FB; color:#0F172A; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:20px; }
    .card { max-width:540px; width:100%; background:#fff; border:1px solid #CBD5E1; border-radius:16px; padding:28px; box-shadow:0 8px 24px rgba(13,36,79,0.08); }
    .brand { display:inline-block; background:#0D244F; color:#fff; font-weight:700; font-size:13px; padding:4px 12px; border-radius:999px; margin-bottom:14px; }
    h1 { margin:0 0 10px; font-size:21px; color:#0D244F; }
    p { margin:0 0 14px; font-size:14.5px; color:#475569; line-height:1.6; }
    pre { background:#0F172A; color:#E2E8F0; padding:14px; border-radius:10px; font-size:12.5px; overflow-x:auto; line-height:1.55; }
    .note { background:#EDF3FC; border:1px solid #BFDBFE; color:#1E3A8A; padding:12px 14px; border-radius:10px; font-size:13px; margin-top:14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">মেসের হিসাব V2</div>
    <h1>Database Configuration Required</h1>
    <p>{$msg}</p>
    <p>আপনার হোস্টিং প্যানেল (File Manager) থেকে <strong>db_config.php</strong> ফাইলটি খুলে নিচের ৫টি MySQL তথ্য বসিয়ে সেভ করুন:</p>
    <pre>&lt;?php
\$db_name     = "your_database_name";
\$db_host     = "sqlXXX.thsite.top";
\$db_port     = ""; // empty = 3306
\$db_username = "your_mysql_username";
\$db_password = "your_mysql_password";
?&gt;</pre>
    <div class="note">
      তথ্য সেভ করার পর পেজটি রিফ্রেশ করুন — সমস্ত MySQL টেবিল স্বয়ংক্রিয়ভাবে তৈরি হয়ে যাবে।
    </div>
  </div>
</body>
</html>
HTML;
    exit;
}
