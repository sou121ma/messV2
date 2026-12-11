<?php
/**
 * মেসের হিসাব V2 — Admin Authentication, CSRF & Android Upload API Token Helpers
 */

declare(strict_types=1);

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath((string) $_SERVER['SCRIPT_FILENAME']) === realpath(__FILE__)) {
    http_response_code(403);
    exit('Forbidden');
}

require_once __DIR__ . '/database.php';

/**
 * Starts a hardened PHP session compatible with HTTP (localhost) and HTTPS (thsite.top).
 */
function startMessSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $isHttps = (
        (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') ||
        (isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443) ||
        (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https')
    );

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');

    session_name('MESSERHISAB_ADMIN_SID');

    if (PHP_VERSION_ID >= 70300) {
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'secure'   => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    } else {
        session_set_cookie_params(0, '/; samesite=Lax', '', $isHttps, true);
    }

    session_start();
}

/**
 * Generates or returns the session CSRF token.
 */
function getCsrfToken(): string
{
    startMessSession();
    if (empty($_SESSION['mess_csrf_token']) || !is_string($_SESSION['mess_csrf_token'])) {
        $_SESSION['mess_csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['mess_csrf_token'];
}

/**
 * Verifies a submitted CSRF token in constant time.
 */
function verifyCsrfToken(?string $token): bool
{
    startMessSession();
    if (empty($_SESSION['mess_csrf_token']) || !is_string($token) || $token === '') {
        return false;
    }
    return hash_equals($_SESSION['mess_csrf_token'], $token);
}

/**
 * Reads CSRF token from HTTP header or POST body.
 */
function getSubmittedCsrfToken(): string
{
    if (!empty($_SERVER['HTTP_X_CSRF_TOKEN'])) {
        return trim((string) $_SERVER['HTTP_X_CSRF_TOKEN']);
    }
    if (isset($_POST['csrf_token'])) {
        return trim((string) $_POST['csrf_token']);
    }
    return '';
}

/**
 * Checks whether an admin user is authenticated in the current session.
 */
function isAdminLoggedIn(): bool
{
    startMessSession();
    return !empty($_SESSION['mess_admin_id']) && !empty($_SESSION['mess_admin_username']);
}

/**
 * Returns the logged-in admin username or null.
 */
function getLoggedInAdminUsername(): ?string
{
    startMessSession();
    return isAdminLoggedIn() ? (string) $_SESSION['mess_admin_username'] : null;
}

/**
 * Attempts admin login with session brute-force rate-limiting and password_verify().
 */
function attemptAdminLogin(PDO $pdo, string $username, string $password): array
{
    startMessSession();

    $now = time();
    $attempts = (int) ($_SESSION['mess_login_attempts'] ?? 0);
    $lockUntil = (int) ($_SESSION['mess_login_lock_until'] ?? 0);

    if ($lockUntil > $now) {
        $wait = $lockUntil - $now;
        return [
            'ok'      => false,
            'message' => sprintf('অনেকবার ভুল পাসওয়ার্ড চেষ্টা করা হয়েছে। অনুগ্রহ করে %d সেকেন্ড পর আবার চেষ্টা করুন।', $wait),
        ];
    }

    $cleanUser = trim($username);
    if ($cleanUser === '' || $password === '') {
        return [
            'ok'      => false,
            'message' => 'Username এবং Password দুটিই পূরণ করুন।',
        ];
    }

    $stmt = $pdo->prepare('SELECT `id`, `username`, `password_hash` FROM `admin_users` WHERE `username` = :u LIMIT 1');
    $stmt->execute([':u' => $cleanUser]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string) $user['password_hash'])) {
        $attempts++;
        $_SESSION['mess_login_attempts'] = $attempts;
        if ($attempts >= 5) {
            $_SESSION['mess_login_lock_until'] = $now + 60;
            $_SESSION['mess_login_attempts'] = 0;
        }
        return [
            'ok'      => false,
            'message' => 'ভুল Username অথবা Password। আবার চেষ্টা করুন।',
        ];
    }

    // Upgrade password hash transparently if algorithm defaults changed
    if (password_needs_rehash((string) $user['password_hash'], PASSWORD_DEFAULT)) {
        $newHash = password_hash($password, PASSWORD_DEFAULT);
        $upd = $pdo->prepare('UPDATE `admin_users` SET `password_hash` = :h, `updated_at` = :t WHERE `id` = :id');
        $upd->execute([':h' => $newHash, ':t' => nowEpochMs(), ':id' => (int) $user['id']]);
    }

    session_regenerate_id(true);
    $_SESSION['mess_admin_id'] = (int) $user['id'];
    $_SESSION['mess_admin_username'] = (string) $user['username'];
    $_SESSION['mess_login_attempts'] = 0;
    $_SESSION['mess_login_lock_until'] = 0;
    $_SESSION['mess_csrf_token'] = bin2hex(random_bytes(32));

    return ['ok' => true, 'username' => (string) $user['username']];
}

/**
 * Logs out the admin user and clears the session cookie.
 */
function logoutAdmin(): void
{
    startMessSession();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'] ?? '/',
            $params['domain'] ?? '',
            (bool) ($params['secure'] ?? false),
            (bool) ($params['httponly'] ?? true)
        );
    }
    session_destroy();
}

/**
 * Extracts an API token from Authorization Bearer header, X-API-Token header, or POST api_token.
 */
function extractUploadApiTokenFromRequest(): string
{
    $authHeader = '';
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = (string) $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = (string) $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('apache_request_headers')) {
        $headers = @apache_request_headers();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                if (strtolower((string) $k) === 'authorization') {
                    $authHeader = (string) $v;
                }
            }
        }
    }

    if ($authHeader !== '' && stripos($authHeader, 'Bearer ') === 0) {
        return trim(substr($authHeader, 7));
    }
    if (!empty($_SERVER['HTTP_X_API_TOKEN'])) {
        return trim((string) $_SERVER['HTTP_X_API_TOKEN']);
    }
    if (!empty($_POST['api_token'])) {
        return trim((string) $_POST['api_token']);
    }
    return '';
}

/**
 * Verifies the Android App V2.2 Upload API Token against admin_config.
 */
function verifyAndroidUploadToken(PDO $pdo, string $submittedToken): bool
{
    if ($submittedToken === '') {
        return false;
    }
    $enabled = getAdminConfigValue($pdo, 'upload_token_enabled', '0');
    if ($enabled !== '1') {
        return false;
    }
    $storedToken = getAdminConfigValue($pdo, 'upload_api_token', '');
    if ($storedToken === '' || strlen($storedToken) < 16) {
        return false;
    }
    return hash_equals($storedToken, $submittedToken);
}
