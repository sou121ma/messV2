<?php
/**
 * মেসের হিসাব V2 — Public Read-Only Live MySQL Data Endpoint
 * Returns exact MesserHisab JSON structure directly from MySQL with strict no-cache headers.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/backup_sync.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    sendJsonResponse(405, [
        'error'   => true,
        'code'    => 'METHOD_NOT_ALLOWED',
        'message' => 'Only GET requests are allowed.',
    ]);
}

try {
    $pdo = getMessDb();
    $payload = buildMesserHisabBackupArray($pdo);
    $cacheVersion = getAdminConfigValue($pdo, 'data_version', (string) nowEpochMs());

    header('X-Backup-Source: mysql-live');
    header('X-Cache-Version: ' . $cacheVersion);
    header('X-Server-Updated-At: ' . date('d M Y, h:i A'));

    sendJsonResponse(200, $payload);
} catch (MessDbConfigException $ex) {
    sendJsonResponse(503, [
        'error'   => true,
        'code'    => $ex->errorCode,
        'message' => $ex->getMessage(),
    ]);
} catch (Throwable $ex) {
    error_log('[MesserHisab Public API] ' . $ex->getMessage());
    sendJsonResponse(500, [
        'error'   => true,
        'code'    => 'SERVER_ERROR',
        'message' => 'সার্ভার থেকে ডেটা লোড করা সম্ভব হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    ]);
}
