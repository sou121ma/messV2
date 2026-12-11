<?php
/**
 * মেসের হিসাব V2 — Authenticated JSON Backup Exporter
 * Generates exact MesserHisab Android V2 compatible backup JSON from live MySQL.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/backup_sync.php';

if (!isAdminLoggedIn()) {
    http_response_code(401);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Unauthorized. Please log in to Admin Panel first.');
}

try {
    $pdo = getMessDb();
    $backup = buildMesserHisabBackupArray($pdo);
    $json = json_encode($backup, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);

    if ($json === false) {
        throw new RuntimeException('Failed to encode JSON backup.');
    }

    $mode = (string) ($_GET['mode'] ?? 'standard');
    $filename = ($mode === 'timestamp')
        ? sprintf('MesserHisab_Backup_%s.json', date('d-m-Y_Hi'))
        : 'MesserHisab_Backup.json';

    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Content-Length: ' . strlen($json));
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    echo $json;
    exit;
} catch (MessDbConfigException $ex) {
    renderDatabaseSetupErrorPage($ex);
} catch (Throwable $ex) {
    error_log('[MesserHisab Export] ' . $ex->getMessage());
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Export failed due to a server error.');
}
