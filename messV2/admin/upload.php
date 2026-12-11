<?php
/**
 * মেসের হিসাব V2 — JSON Backup Upload, Single-File Replacement & Transactional MySQL Sync
 *
 * Supports BOTH:
 * 1) Admin Panel Settings UI (Session + CSRF protected)
 * 2) Android App V2.2 "Update to Web" programmatic multipart/form-data upload
 *    using Upload API Token (Authorization: Bearer <token> or X-API-Token or POST api_token)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/backup_sync.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    sendJsonResponse(405, [
        'success' => false,
        'message' => 'Only POST requests are permitted.',
    ]);
}

try {
    $pdo = getMessDb();
} catch (MessDbConfigException $ex) {
    sendJsonResponse(503, [
        'success' => false,
        'message' => $ex->getMessage(),
    ]);
}

// Dual Authentication Check: Session+CSRF OR Android App V2.2 Upload API Token
$authMethod = null;
$apiToken = extractUploadApiTokenFromRequest();

if ($apiToken !== '') {
    if (!verifyAndroidUploadToken($pdo, $apiToken)) {
        sendJsonResponse(401, [
            'success' => false,
            'message' => 'Invalid or disabled Upload API Token.',
        ]);
    }
    $authMethod = 'android_api_token';
} else {
    if (!isAdminLoggedIn()) {
        sendJsonResponse(401, [
            'success' => false,
            'message' => 'Authentication required. Please log in to Admin Panel.',
        ]);
    }
    if (!verifyCsrfToken(getSubmittedCsrfToken())) {
        sendJsonResponse(403, [
            'success' => false,
            'message' => 'Security check failed (invalid CSRF token). Please reload the page.',
        ]);
    }
    $authMethod = 'admin_session';
}

// Accept field name "backup_file" (web UI) or "file" (Android multipart clients)
$file = $_FILES['backup_file'] ?? $_FILES['file'] ?? null;
if (!is_array($file)) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'কোনো JSON ব্যাকআপ ফাইল নির্বাচন করা হয়নি।',
    ]);
}

$uploadErr = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
if ($uploadErr !== UPLOAD_ERR_OK) {
    $errMap = [
        UPLOAD_ERR_INI_SIZE   => 'ফাইলের সাইজ সার্ভারের সর্বোচ্চ সীমার চেয়ে বড়।',
        UPLOAD_ERR_FORM_SIZE  => 'ফাইলের সাইজ সর্বোচ্চ অনুমোদিত সীমা (10 MB) অতিক্রম করেছে।',
        UPLOAD_ERR_PARTIAL    => 'ফাইলটি সম্পূর্ণ আপলোড হয়নি। আবার চেষ্টা করুন।',
        UPLOAD_ERR_NO_FILE    => 'অনুগ্রহ করে একটি .json ব্যাকআপ ফাইল নির্বাচন করুন।',
        UPLOAD_ERR_NO_TMP_DIR => 'সার্ভারে temporary upload ফোল্ডার পাওয়া যায়নি।',
        UPLOAD_ERR_CANT_WRITE => 'সার্ভারে ফাইল সংরক্ষণ করা যায়নি।',
        UPLOAD_ERR_EXTENSION  => 'PHP এক্সটেনশন ফাইল আপলোড ব্লক করেছে।',
    ];
    sendJsonResponse(400, [
        'success' => false,
        'message' => $errMap[$uploadErr] ?? 'ফাইল আপলোড ব্যর্থ হয়েছে।',
    ]);
}

$tmpPath = (string) ($file['tmp_name'] ?? '');
if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'অবৈধ আপলোড সোর্স।',
    ]);
}

$origName = basename((string) ($file['name'] ?? ''));
$lowerName = strtolower($origName);
if (strlen($lowerName) < 6 || substr($lowerName, -5) !== '.json') {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'শুধুমাত্র .json ব্যাকআপ ফাইল অনুমোদিত।',
    ]);
}
if (preg_match('/\.(php\d*|phtml|phar|htaccess|js|html?|exe|sh|cgi|pl|py|jsp|asp|aspx)(\.|$)/i', $lowerName) === 1) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'নিরাপত্তার কারণে এই ফাইলনাম অনুমোদিত নয়।',
    ]);
}

$size = (int) ($file['size'] ?? 0);
if ($size <= 0) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'আপলোড করা JSON ফাইলটি খালি।',
    ]);
}
if ($size > MESS_MAX_UPLOAD_BYTES) {
    sendJsonResponse(413, [
        'success' => false,
        'message' => 'ফাইলটি অনেক বড় (সর্বোচ্চ 10 MB অনুমোদিত)।',
    ]);
}

$raw = @file_get_contents($tmpPath);
if ($raw === false || trim($raw) === '') {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'আপলোড করা ফাইলটি পড়া সম্ভব হয়নি।',
    ]);
}

// Strip optional UTF-8 BOM
if (strncmp($raw, "\xEF\xBB\xBF", 3) === 0) {
    $raw = substr($raw, 3);
}

$trimmedStart = ltrim($raw);
if (
    stripos($trimmedStart, '<?php') === 0 ||
    stripos($trimmedStart, '<?=') === 0 ||
    stripos($trimmedStart, '<script') === 0
) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'অবৈধ JSON ফাইল কন্টেন্ট।',
    ]);
}

$decoded = json_decode($raw, true);
if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => 'অবৈধ JSON সিনট্যাক্স। অনুগ্রহ করে মেসের হিসাব V2 থেকে এক্সপোর্ট করা সঠিক ব্যাকআপ ফাইল আপলোড করুন।',
    ]);
}

$schemaErr = validateMesserHisabBackup($decoded);
if ($schemaErr !== null) {
    sendJsonResponse(400, [
        'success' => false,
        'message' => $schemaErr,
    ]);
}

$cleanJson = json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
if ($cleanJson === false) {
    sendJsonResponse(500, [
        'success' => false,
        'message' => 'JSON ব্যাকআপ প্রসেস করতে সমস্যা হয়েছে।',
    ]);
}

try {
    // 1. Transactional MySQL Synchronization (rolls back completely on any DB error)
    $summary = syncBackupToDatabase($pdo, $decoded);

    // 2. Strict Single-File Replacement (overwrites data/MesserHisab_Backup.json only)
    saveSingleBackupFile($cleanJson);

    // 3. Auto-update cache-version.json & DB timestamp so public view refreshes immediately
    $cacheInfo = bumpSiteCacheVersion($pdo, $authMethod === 'android_api_token' ? 'android_upload' : 'admin_upload');

    sendJsonResponse(200, [
        'success'      => true,
        'message'      => 'Backup successfully uploaded and synced to database.',
        'messageBn'    => 'ব্যাকআপ সফলভাবে আপলোড এবং MySQL ডেটাবেসে সিঙ্ক হয়েছে।',
        'cacheVersion' => $cacheInfo['version'],
        'updatedAt'    => $cacheInfo['updatedAt'],
        'summary'      => $summary,
    ]);
} catch (Throwable $ex) {
    error_log('[MesserHisab Upload Sync] ' . $ex->getMessage());
    sendJsonResponse(500, [
        'success' => false,
        'message' => 'ডেটাবেস সিঙ্ক ব্যর্থ হয়েছে (আগের সমস্ত ডেটা সুরক্ষিত আছে)। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
    ]);
}
