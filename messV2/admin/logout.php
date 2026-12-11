<?php
/**
 * মেসের হিসাব V2 — Admin Logout
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

logoutAdmin();
header('Location: index.php?logged_out=1');
exit;
