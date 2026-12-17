<?php
/**
 * মেসের হিসাব V2 — Authenticated Admin CRUD API Endpoint
 * 100% PDO Prepared Statements + Session & CSRF Verification
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/backup_sync.php';

if (!isAdminLoggedIn()) {
    sendJsonResponse(401, ['success' => false, 'message' => 'Session expired. Please log in again.']);
}

try {
    $pdo = getMessDb();
} catch (MessDbConfigException $ex) {
    sendJsonResponse(503, ['success' => false, 'message' => $ex->getMessage()]);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $action = (string) ($_GET['action'] ?? 'get_state');
    if ($action === 'get_state') {
        $data = buildMesserHisabBackupArray($pdo);
        sendJsonResponse(200, [
            'success' => true,
            'data'    => $data,
            'admin'   => [
                'username'           => getLoggedInAdminUsername(),
                'uploadTokenEnabled' => getAdminConfigValue($pdo, 'upload_token_enabled', '0') === '1',
                'uploadApiToken'     => getAdminConfigValue($pdo, 'upload_api_token', ''),
                'cacheVersion'       => getAdminConfigValue($pdo, 'data_version', ''),
                'backupFileExists'   => is_file(MESS_BACKUP_FILE),
                'backupFileUpdated'  => is_file(MESS_BACKUP_FILE) ? date('d M Y, h:i A', (int) @filemtime(MESS_BACKUP_FILE)) : null,
            ],
        ]);
    }
    sendJsonResponse(400, ['success' => false, 'message' => 'Unsupported GET action.']);
}

if ($method !== 'POST') {
    sendJsonResponse(405, ['success' => false, 'message' => 'Method not allowed.']);
}

// Verify CSRF token on every state-changing request
$rawBody = file_get_contents('php://input');
$input = json_decode((string) $rawBody, true);
if (!is_array($input)) {
    $input = $_POST;
}

$csrf = getSubmittedCsrfToken();
if ($csrf === '' && isset($input['csrf_token'])) {
    $csrf = (string) $input['csrf_token'];
}
if (!verifyCsrfToken($csrf)) {
    sendJsonResponse(403, ['success' => false, 'message' => 'Invalid CSRF token. Please refresh the page.']);
}

$action = trim((string) ($input['action'] ?? ''));
$now = nowEpochMs();

function getPeriodInitialBalanceForMember(PDO $pdo, int $periodId, int $memberId): float
{
    $stmt = $pdo->prepare(
        'SELECT `initial_balance` FROM `period_member_balances` WHERE `period_id` = :pid AND `member_id` = :mid LIMIT 1'
    );
    $stmt->execute([':pid' => $periodId, ':mid' => $memberId]);
    $val = $stmt->fetchColumn();
    if ($val !== false) {
        return (float) $val;
    }

    $hasAnyPmb = $pdo->query('SELECT 1 FROM `period_member_balances` LIMIT 1')->fetchColumn();
    if ($hasAnyPmb === false) {
        $lastPid = $pdo->query('SELECT `last_selected_period_id` FROM `app_settings` WHERE `id` = 1 LIMIT 1')->fetchColumn();
        if ($lastPid !== false && (int) $lastPid === $periodId) {
            $mStmt = $pdo->prepare('SELECT `initial_balance` FROM `team_members` WHERE `id` = :mid LIMIT 1');
            $mStmt->execute([':mid' => $memberId]);
            $legacyVal = $mStmt->fetchColumn();
            if ($legacyVal !== false) {
                return (float) $legacyVal;
            }
        }
    }

    return 0.0;
}

function upsertPeriodInitialBalance(PDO $pdo, int $periodId, int $memberId, float $balance, int $now): void
{
    $formatted = number_format($balance, 2, '.', '');
    $pmb = $pdo->prepare(
        'INSERT INTO `period_member_balances` (`period_id`, `member_id`, `initial_balance`, `updated_at`)
         VALUES (:pid, :mid, :bal, :upd)
         ON DUPLICATE KEY UPDATE `initial_balance` = VALUES(`initial_balance`), `updated_at` = VALUES(`updated_at`)'
    );
    $pmb->execute([':pid' => $periodId, ':mid' => $memberId, ':bal' => $formatted, ':upd' => $now]);
}

function adjustMessOwnerBalanceForDelta(PDO $pdo, int $periodId, int $memberId, float $delta, int $now): ?array
{
    if ($periodId <= 0 || abs($delta) < 0.005) {
        return null;
    }

    $ownerRow = $pdo->query(
        'SELECT m.`owner_member_id`, t.`name` AS `owner_name`
         FROM `mess_owner_config` m
         LEFT JOIN `team_members` t ON t.`id` = m.`owner_member_id`
         WHERE m.`id` = 1 LIMIT 1'
    )->fetch();

    $ownerId = ($ownerRow && $ownerRow['owner_member_id'] !== null) ? (int) $ownerRow['owner_member_id'] : 0;
    if ($ownerId <= 0 || $ownerId === $memberId) {
        return null;
    }

    $ownerCurrent = getPeriodInitialBalanceForMember($pdo, $periodId, $ownerId);
    $ownerNew = round($ownerCurrent - $delta, 2);
    upsertPeriodInitialBalance($pdo, $periodId, $ownerId, $ownerNew, $now);

    return [
        'ownerId'         => $ownerId,
        'ownerName'       => (string) ($ownerRow['owner_name'] ?? 'মেস মালিক'),
        'ownerNewBalance' => $ownerNew,
        'delta'           => $delta,
    ];
}

try {
    switch ($action) {
        // ====================================================================
        // MEAL PERIODS CRUD
        // ====================================================================
        case 'create_period': {
            $name = trim((string) ($input['periodName'] ?? ''));
            $startDate = (int) ($input['startDate'] ?? 0);
            $endDate = (int) ($input['endDate'] ?? 0);
            $setActive = !empty($input['setActive']);

            if ($name === '' || $startDate <= 0 || $endDate <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Period-এর নাম এবং শুরুর/শেষের তারিখ পূরণ করুন।']);
            }
            if ($endDate < $startDate) {
                sendJsonResponse(400, ['success' => false, 'message' => 'শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না।']);
            }

            $stmt = $pdo->prepare(
                'INSERT INTO `meal_periods` (`period_name`, `start_date`, `end_date`, `created_at`)
                 VALUES (:n, :s, :e, :c)'
            );
            $stmt->execute([':n' => $name, ':s' => $startDate, ':e' => $endDate, ':c' => $now]);
            $newId = (int) $pdo->lastInsertId();

            if ($setActive) {
                $upd = $pdo->prepare('UPDATE `app_settings` SET `last_selected_period_id` = :pid WHERE `id` = 1');
                $upd->execute([':pid' => $newId]);
            }

            bumpSiteCacheVersion($pdo, 'create_period');
            sendJsonResponse(200, ['success' => true, 'id' => $newId, 'message' => 'নতুন Period সফলভাবে তৈরি হয়েছে।']);
        }

        case 'update_period': {
            $id = (int) ($input['id'] ?? 0);
            $name = trim((string) ($input['periodName'] ?? ''));
            $startDate = (int) ($input['startDate'] ?? 0);
            $endDate = (int) ($input['endDate'] ?? 0);

            if ($id <= 0 || $name === '' || $startDate <= 0 || $endDate <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সঠিক Period তথ্য প্রদান করুন।']);
            }
            if ($endDate < $startDate) {
                sendJsonResponse(400, ['success' => false, 'message' => 'শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না।']);
            }

            $stmt = $pdo->prepare(
                'UPDATE `meal_periods` SET `period_name` = :n, `start_date` = :s, `end_date` = :e WHERE `id` = :id'
            );
            $stmt->execute([':n' => $name, ':s' => $startDate, ':e' => $endDate, ':id' => $id]);

            bumpSiteCacheVersion($pdo, 'update_period');
            sendJsonResponse(200, ['success' => true, 'message' => 'Period আপডেট হয়েছে।']);
        }

        case 'set_active_period': {
            $id = (int) ($input['id'] ?? 0);
            if ($id <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Invalid period ID.']);
            }
            $stmt = $pdo->prepare('UPDATE `app_settings` SET `last_selected_period_id` = :pid WHERE `id` = 1');
            $stmt->execute([':pid' => $id]);

            bumpSiteCacheVersion($pdo, 'set_active_period');
            sendJsonResponse(200, ['success' => true, 'message' => 'সক্রিয় (Default) Period পরিবর্তন হয়েছে।']);
        }

        case 'delete_period': {
            $id = (int) ($input['id'] ?? 0);
            if ($id <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Invalid period ID.']);
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare('DELETE FROM `meal_periods` WHERE `id` = :id');
                $stmt->execute([':id' => $id]);

                // Update last_selected_period_id if it pointed to deleted period
                $nextPid = $pdo->query('SELECT `id` FROM `meal_periods` ORDER BY `start_date` DESC LIMIT 1')->fetchColumn();
                $upd = $pdo->prepare('UPDATE `app_settings` SET `last_selected_period_id` = :pid WHERE `id` = 1 AND `last_selected_period_id` = :old');
                $upd->execute([':pid' => $nextPid !== false ? (int) $nextPid : null, ':old' => $id]);
                $pdo->commit();
            } catch (Throwable $ex) {
                $pdo->rollBack();
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'delete_period');
            sendJsonResponse(200, ['success' => true, 'message' => 'Period এবং এর সংশ্লিষ্ট হিসাব মুছে ফেলা হয়েছে।']);
        }

        // ====================================================================
        // TEAM MEMBERS CRUD
        // ====================================================================
        case 'create_member': {
            $name = trim((string) ($input['name'] ?? ''));
            $balanceVal = is_numeric($input['initialBalance'] ?? 0) ? (float) $input['initialBalance'] : 0.0;
            $periodId = (int) ($input['periodId'] ?? 0);
            $isActive = !isset($input['isActive']) || !empty($input['isActive']) ? 1 : 0;
            $adjustOwner = !isset($input['adjustMessOwner']) || !empty($input['adjustMessOwner']);

            if ($name === '') {
                sendJsonResponse(400, ['success' => false, 'message' => 'সদস্যের নাম লিখুন।']);
            }

            $ownerAdj = null;
            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare(
                    'INSERT INTO `team_members` (`name`, `initial_balance`, `created_at`, `is_active`)
                     VALUES (:n, :b, :c, :a)'
                );
                $stmt->execute([':n' => $name, ':b' => '0.00', ':c' => $now, ':a' => $isActive]);
                $newId = (int) $pdo->lastInsertId();

                if ($periodId > 0) {
                    upsertPeriodInitialBalance($pdo, $periodId, $newId, $balanceVal, $now);
                    if ($adjustOwner && abs($balanceVal) >= 0.005) {
                        $ownerAdj = adjustMessOwnerBalanceForDelta($pdo, $periodId, $newId, $balanceVal, $now);
                    }
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'create_member');
            $msg = 'নতুন সদস্য যোগ করা হয়েছে।';
            if ($ownerAdj !== null) {
                $msg .= sprintf(' (মেস মালিক %s-এর Initial জমা: %.2f)', $ownerAdj['ownerName'], $ownerAdj['ownerNewBalance']);
            }
            sendJsonResponse(200, ['success' => true, 'id' => $newId, 'message' => $msg]);
        }

        case 'update_member': {
            $id = (int) ($input['id'] ?? 0);
            $name = trim((string) ($input['name'] ?? ''));
            $balanceVal = is_numeric($input['initialBalance'] ?? 0) ? (float) $input['initialBalance'] : 0.0;
            $periodId = (int) ($input['periodId'] ?? 0);
            $isActive = !empty($input['isActive']) ? 1 : 0;
            $adjustOwner = !isset($input['adjustMessOwner']) || !empty($input['adjustMessOwner']);

            if ($id <= 0 || $name === '') {
                sendJsonResponse(400, ['success' => false, 'message' => 'সদস্যের সঠিক তথ্য দিন।']);
            }

            $ownerAdj = null;
            $pdo->beginTransaction();
            try {
                $prevBal = $periodId > 0 ? getPeriodInitialBalanceForMember($pdo, $periodId, $id) : 0.0;
                $delta = round($balanceVal - $prevBal, 2);

                $stmt = $pdo->prepare(
                    'UPDATE `team_members` SET `name` = :n, `is_active` = :a WHERE `id` = :id'
                );
                $stmt->execute([':n' => $name, ':a' => $isActive, ':id' => $id]);

                if ($periodId > 0) {
                    upsertPeriodInitialBalance($pdo, $periodId, $id, $balanceVal, $now);
                    if ($adjustOwner && abs($delta) >= 0.005) {
                        $ownerAdj = adjustMessOwnerBalanceForDelta($pdo, $periodId, $id, $delta, $now);
                    }
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'update_member');
            $msg = 'সদস্যের তথ্য আপডেট হয়েছে।';
            if ($ownerAdj !== null) {
                $msg .= sprintf(' (মেস মালিক %s-এর Initial জমা: %.2f)', $ownerAdj['ownerName'], $ownerAdj['ownerNewBalance']);
            }
            sendJsonResponse(200, ['success' => true, 'message' => $msg]);
        }

        case 'set_period_member_balance': {
            $periodId = (int) ($input['periodId'] ?? 0);
            $memberId = (int) ($input['memberId'] ?? 0);
            $balanceVal = is_numeric($input['initialBalance'] ?? 0) ? (float) $input['initialBalance'] : 0.0;
            $adjustOwner = !isset($input['adjustMessOwner']) || !empty($input['adjustMessOwner']);

            if ($periodId <= 0 || $memberId <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সঠিক Period এবং সদস্য নির্বাচন করুন।']);
            }

            $ownerAdj = null;
            $pdo->beginTransaction();
            try {
                $prevBal = getPeriodInitialBalanceForMember($pdo, $periodId, $memberId);
                $delta = round($balanceVal - $prevBal, 2);

                upsertPeriodInitialBalance($pdo, $periodId, $memberId, $balanceVal, $now);
                if ($adjustOwner && abs($delta) >= 0.005) {
                    $ownerAdj = adjustMessOwnerBalanceForDelta($pdo, $periodId, $memberId, $delta, $now);
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'set_period_member_balance');
            $msg = 'এই মাসের প্রাথমিক জমা আপডেট হয়েছে।';
            if ($ownerAdj !== null) {
                $msg .= sprintf(' (মেস মালিক %s-এর Initial জমা: %.2f)', $ownerAdj['ownerName'], $ownerAdj['ownerNewBalance']);
            }
            sendJsonResponse(200, ['success' => true, 'message' => $msg]);
        }

        case 'record_advance_deposit': {
            $periodId = (int) ($input['periodId'] ?? 0);
            $memberId = (int) ($input['memberId'] ?? 0);
            $amount = is_numeric($input['amount'] ?? 0) ? round((float) $input['amount'], 2) : 0.0;
            $deductFromOwner = !isset($input['deductFromOwner']) || !empty($input['deductFromOwner']);

            if ($periodId <= 0 || $memberId <= 0 || $amount <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সঠিক সদস্য, সময়কাল এবং ০-এর বেশি অগ্রিম টাকার পরিমাণ দিন।']);
            }

            $mStmt = $pdo->prepare('SELECT `name` FROM `team_members` WHERE `id` = :id LIMIT 1');
            $mStmt->execute([':id' => $memberId]);
            $memberName = $mStmt->fetchColumn();
            if ($memberName === false) {
                sendJsonResponse(404, ['success' => false, 'message' => 'সদস্য পাওয়া যায়নি।']);
            }

            $ownerAdj = null;
            $newMemberBal = 0.0;
            $pdo->beginTransaction();
            try {
                $currentBal = getPeriodInitialBalanceForMember($pdo, $periodId, $memberId);
                $newMemberBal = round($currentBal + $amount, 2);
                upsertPeriodInitialBalance($pdo, $periodId, $memberId, $newMemberBal, $now);

                if ($deductFromOwner) {
                    $ownerAdj = adjustMessOwnerBalanceForDelta($pdo, $periodId, $memberId, $amount, $now);
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'record_advance_deposit');
            $msg = sprintf('%s-এর অগ্রিম জমা +%.2f যুক্ত হয়েছে (মোট Initial: %.2f)।', (string) $memberName, $amount, $newMemberBal);
            if ($ownerAdj !== null) {
                $msg .= sprintf(' মেস মালিক %s-এর Initial জমা হয়েছে %.2f।', $ownerAdj['ownerName'], $ownerAdj['ownerNewBalance']);
            }
            sendJsonResponse(200, ['success' => true, 'message' => $msg]);
        }

        case 'toggle_member_active': {
            $id = (int) ($input['id'] ?? 0);
            $isActive = !empty($input['isActive']) ? 1 : 0;
            if ($id <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Invalid member ID.']);
            }
            $stmt = $pdo->prepare('UPDATE `team_members` SET `is_active` = :a WHERE `id` = :id');
            $stmt->execute([':a' => $isActive, ':id' => $id]);

            bumpSiteCacheVersion($pdo, 'toggle_member_active');
            sendJsonResponse(200, ['success' => true, 'message' => 'সদস্যের স্ট্যাটাস পরিবর্তন হয়েছে।']);
        }

        case 'delete_member': {
            $id = (int) ($input['id'] ?? 0);
            if ($id <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Invalid member ID.']);
            }

            $expCountStmt = $pdo->prepare('SELECT COUNT(*) FROM `market_expenses` WHERE `paid_by_member_id` = :id');
            $expCountStmt->execute([':id' => $id]);
            $expCount = (int) $expCountStmt->fetchColumn();

            $mealCountStmt = $pdo->prepare('SELECT COUNT(*) FROM `meal_participants` WHERE `member_id` = :id');
            $mealCountStmt->execute([':id' => $id]);
            $mealCount = (int) $mealCountStmt->fetchColumn();

            if ($expCount > 0 || $mealCount > 0) {
                sendJsonResponse(409, [
                    'success' => false,
                    'message' => sprintf(
                        'এই সদস্যের নামে %d টি বাজার এবং %d টি মিলের হিসাব রয়েছে। হিসাব অক্ষুণ্ণ রাখতে ডিলিট না করে সদস্যকে Inactive করে রাখুন।',
                        $expCount,
                        $mealCount
                    ),
                ]);
            }

            $stmt = $pdo->prepare('DELETE FROM `team_members` WHERE `id` = :id');
            $stmt->execute([':id' => $id]);

            bumpSiteCacheVersion($pdo, 'delete_member');
            sendJsonResponse(200, ['success' => true, 'message' => 'সদস্য সফলভাবে মুছে ফেলা হয়েছে।']);
        }

        // ====================================================================
        // MARKET EXPENSES CRUD
        // ====================================================================
        case 'create_expense': {
            $periodId = (int) ($input['periodId'] ?? 0);
            $paidBy = (int) ($input['paidByMemberId'] ?? 0);
            $date = (int) ($input['date'] ?? 0);
            $desc = trim((string) ($input['description'] ?? ''));
            $amount = (float) ($input['amount'] ?? 0);
            $notes = trim((string) ($input['notes'] ?? ''));

            if ($periodId <= 0 || $paidBy <= 0 || $date <= 0 || $desc === '' || $amount <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সকল প্রয়োজনীয় বাজারের তথ্য সঠিকভাবে পূরণ করুন।']);
            }

            $stmt = $pdo->prepare(
                'INSERT INTO `market_expenses` (`period_id`, `description`, `amount`, `paid_by_member_id`, `date`, `notes`, `created_at`)
                 VALUES (:pid, :desc, :amt, :mid, :dt, :notes, :c)'
            );
            $stmt->execute([
                ':pid'   => $periodId,
                ':desc'  => $desc,
                ':amt'   => number_format($amount, 2, '.', ''),
                ':mid'   => $paidBy,
                ':dt'    => $date,
                ':notes' => $notes,
                ':c'     => $now,
            ]);

            bumpSiteCacheVersion($pdo, 'create_expense');
            sendJsonResponse(200, ['success' => true, 'id' => (int) $pdo->lastInsertId(), 'message' => 'বাজার খরচ যোগ করা হয়েছে।']);
        }

        case 'update_expense': {
            $id = (int) ($input['id'] ?? 0);
            $periodId = (int) ($input['periodId'] ?? 0);
            $paidBy = (int) ($input['paidByMemberId'] ?? 0);
            $date = (int) ($input['date'] ?? 0);
            $desc = trim((string) ($input['description'] ?? ''));
            $amount = (float) ($input['amount'] ?? 0);
            $notes = trim((string) ($input['notes'] ?? ''));

            if ($id <= 0 || $periodId <= 0 || $paidBy <= 0 || $date <= 0 || $desc === '' || $amount <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'বাজার খরচের সঠিক তথ্য দিন।']);
            }

            $stmt = $pdo->prepare(
                'UPDATE `market_expenses`
                 SET `period_id` = :pid, `description` = :desc, `amount` = :amt,
                     `paid_by_member_id` = :mid, `date` = :dt, `notes` = :notes
                 WHERE `id` = :id'
            );
            $stmt->execute([
                ':pid'   => $periodId,
                ':desc'  => $desc,
                ':amt'   => number_format($amount, 2, '.', ''),
                ':mid'   => $paidBy,
                ':dt'    => $date,
                ':notes' => $notes,
                ':id'    => $id,
            ]);

            bumpSiteCacheVersion($pdo, 'update_expense');
            sendJsonResponse(200, ['success' => true, 'message' => 'বাজার খরচ আপডেট হয়েছে।']);
        }

        case 'delete_expense': {
            $id = (int) ($input['id'] ?? 0);
            if ($id <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Invalid expense ID.']);
            }
            $stmt = $pdo->prepare('DELETE FROM `market_expenses` WHERE `id` = :id');
            $stmt->execute([':id' => $id]);

            bumpSiteCacheVersion($pdo, 'delete_expense');
            sendJsonResponse(200, ['success' => true, 'message' => 'বাজার এন্ট্রি মুছে ফেলা হয়েছে।']);
        }

        // ====================================================================
        // MEAL ENTRIES & PARTICIPANTS CRUD
        // ====================================================================
        case 'create_meal': {
            $periodId = (int) ($input['periodId'] ?? 0);
            $date = (int) ($input['date'] ?? 0);
            $session = strtoupper(trim((string) ($input['mealSession'] ?? 'DINNER')));
            $memberIds = is_array($input['memberIds'] ?? null) ? array_values(array_unique(array_map('intval', $input['memberIds']))) : [];
            $memberIds = array_filter($memberIds, fn($v) => $v > 0);

            if ($periodId <= 0 || $date <= 0 || !in_array($session, ['BREAKFAST', 'LUNCH', 'DINNER'], true)) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সঠিক তারিখ এবং মিল সেশন নির্বাচন করুন।']);
            }
            if (count($memberIds) === 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'কমপক্ষে একজন সদস্য নির্বাচন করুন।']);
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare(
                    'INSERT INTO `meal_entries` (`period_id`, `date`, `meal_session`, `created_at`)
                     VALUES (:pid, :dt, :sess, :c)'
                );
                $stmt->execute([':pid' => $periodId, ':dt' => $date, ':sess' => $session, ':c' => $now]);
                $entryId = (int) $pdo->lastInsertId();

                $insPart = $pdo->prepare('INSERT INTO `meal_participants` (`meal_entry_id`, `member_id`) VALUES (:eid, :mid)');
                foreach ($memberIds as $mid) {
                    $insPart->execute([':eid' => $entryId, ':mid' => $mid]);
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                $pdo->rollBack();
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'create_meal');
            sendJsonResponse(200, ['success' => true, 'id' => $entryId, 'message' => 'মিল এন্ট্রি সংরক্ষিত হয়েছে।']);
        }

        case 'update_meal': {
            $id = (int) ($input['id'] ?? 0);
            $periodId = (int) ($input['periodId'] ?? 0);
            $date = (int) ($input['date'] ?? 0);
            $session = strtoupper(trim((string) ($input['mealSession'] ?? 'DINNER')));
            $memberIds = is_array($input['memberIds'] ?? null) ? array_values(array_unique(array_map('intval', $input['memberIds']))) : [];
            $memberIds = array_filter($memberIds, fn($v) => $v > 0);

            if ($id <= 0 || $periodId <= 0 || $date <= 0 || !in_array($session, ['BREAKFAST', 'LUNCH', 'DINNER'], true)) {
                sendJsonResponse(400, ['success' => false, 'message' => 'মিল এন্ট্রির সঠিক তথ্য দিন।']);
            }
            if (count($memberIds) === 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'কমপক্ষে একজন সদস্য নির্বাচন করুন।']);
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare(
                    'UPDATE `meal_entries` SET `period_id` = :pid, `date` = :dt, `meal_session` = :sess WHERE `id` = :id'
                );
                $stmt->execute([':pid' => $periodId, ':dt' => $date, ':sess' => $session, ':id' => $id]);

                $del = $pdo->prepare('DELETE FROM `meal_participants` WHERE `meal_entry_id` = :eid');
                $del->execute([':eid' => $id]);

                $insPart = $pdo->prepare('INSERT INTO `meal_participants` (`meal_entry_id`, `member_id`) VALUES (:eid, :mid)');
                foreach ($memberIds as $mid) {
                    $insPart->execute([':eid' => $id, ':mid' => $mid]);
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                $pdo->rollBack();
                throw $ex;
            }

            bumpSiteCacheVersion($pdo, 'update_meal');
            sendJsonResponse(200, ['success' => true, 'message' => 'মিল এন্ট্রি আপডেট হয়েছে।']);
        }

        case 'delete_meal': {
            $id = (int) ($input['id'] ?? 0);
            if ($id <= 0) {
                sendJsonResponse(400, ['success' => false, 'message' => 'Invalid meal entry ID.']);
            }
            $stmt = $pdo->prepare('DELETE FROM `meal_entries` WHERE `id` = :id');
            $stmt->execute([':id' => $id]);

            bumpSiteCacheVersion($pdo, 'delete_meal');
            sendJsonResponse(200, ['success' => true, 'message' => 'মিল এন্ট্রি মুছে ফেলা হয়েছে।']);
        }

        // ====================================================================
        // PROFILE, SETTINGS, SECURITY & ANDROID API TOKEN
        // ====================================================================
        case 'update_profile': {
            $name = trim((string) ($input['name'] ?? ''));
            $mobile = trim((string) ($input['mobileNumber'] ?? ''));
            $stmt = $pdo->prepare(
                'INSERT INTO `user_profile` (`id`, `name`, `mobile_number`, `updated_at`)
                 VALUES (1, :n, :m, :t)
                 ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `mobile_number` = VALUES(`mobile_number`), `updated_at` = VALUES(`updated_at`)'
            );
            $stmt->execute([':n' => $name, ':m' => $mobile, ':t' => $now]);

            bumpSiteCacheVersion($pdo, 'update_profile');
            sendJsonResponse(200, ['success' => true, 'message' => 'প্রোফাইল আপডেট হয়েছে।']);
        }

        case 'update_settings': {
            $theme = strtoupper(trim((string) ($input['theme'] ?? 'LIGHT')));
            if (!in_array($theme, ['LIGHT', 'DARK'], true)) {
                $theme = 'LIGHT';
            }
            $currency = trim((string) ($input['currencySymbol'] ?? '₹')) ?: '₹';
            $lastPid = isset($input['lastSelectedPeriodId']) && is_numeric($input['lastSelectedPeriodId']) && (int) $input['lastSelectedPeriodId'] > 0
                ? (int) $input['lastSelectedPeriodId']
                : null;

            $stmt = $pdo->prepare(
                'INSERT INTO `app_settings` (`id`, `theme`, `currency_symbol`, `last_selected_period_id`)
                 VALUES (1, :th, :sym, :pid)
                 ON DUPLICATE KEY UPDATE `theme` = VALUES(`theme`), `currency_symbol` = VALUES(`currency_symbol`), `last_selected_period_id` = VALUES(`last_selected_period_id`)'
            );
            $stmt->execute([':th' => $theme, ':sym' => $currency, ':pid' => $lastPid]);

            bumpSiteCacheVersion($pdo, 'update_settings');
            sendJsonResponse(200, ['success' => true, 'message' => 'অ্যাপ সেটিংস সংরক্ষিত হয়েছে।']);
        }

        case 'update_mess_owner': {
            $ownerMemberId = isset($input['memberId']) && is_numeric($input['memberId']) && (int) $input['memberId'] > 0
                ? (int) $input['memberId']
                : null;
            $upiId = trim((string) ($input['upiId'] ?? ''));
            $mobile = trim((string) ($input['mobileNumber'] ?? ''));

            if ($ownerMemberId !== null) {
                $chk = $pdo->prepare('SELECT `id` FROM `team_members` WHERE `id` = :id LIMIT 1');
                $chk->execute([':id' => $ownerMemberId]);
                if ($chk->fetchColumn() === false) {
                    sendJsonResponse(400, ['success' => false, 'message' => 'নির্বাচিত সদস্য পাওয়া যায়নি।']);
                }
            }

            if ($upiId !== '' && strpos($upiId, '@') === false) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সঠিক UPI ID লিখুন (যেমন: name@upi)।']);
            }

            $stmt = $pdo->prepare(
                'INSERT INTO `mess_owner_config` (`id`, `owner_member_id`, `upi_id`, `mobile_number`, `updated_at`)
                 VALUES (1, :mid, :upi, :mob, :upd)
                 ON DUPLICATE KEY UPDATE `owner_member_id` = VALUES(`owner_member_id`), `upi_id` = VALUES(`upi_id`), `mobile_number` = VALUES(`mobile_number`), `updated_at` = VALUES(`updated_at`)'
            );
            $stmt->execute([
                ':mid' => $ownerMemberId,
                ':upi' => $upiId,
                ':mob' => $mobile,
                ':upd' => $now,
            ]);

            bumpSiteCacheVersion($pdo, 'update_mess_owner');
            sendJsonResponse(200, ['success' => true, 'message' => 'মেস মালিক (Mess Owner) এবং UPI তথ্য সংরক্ষিত হয়েছে।']);
        }

        case 'change_password': {
            $currentPassword = (string) ($input['currentPassword'] ?? '');
            $newUsername = trim((string) ($input['newUsername'] ?? getLoggedInAdminUsername()));
            $newPassword = (string) ($input['newPassword'] ?? '');

            if ($newUsername === '' || strlen($newUsername) > 64) {
                sendJsonResponse(400, ['success' => false, 'message' => 'সঠিক Admin Username দিন।']);
            }
            if (strlen($newPassword) < 6) {
                sendJsonResponse(400, ['success' => false, 'message' => 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।']);
            }

            $adminId = (int) $_SESSION['mess_admin_id'];
            $stmt = $pdo->prepare('SELECT `password_hash` FROM `admin_users` WHERE `id` = :id LIMIT 1');
            $stmt->execute([':id' => $adminId]);
            $row = $stmt->fetch();

            if (!$row || !password_verify($currentPassword, (string) $row['password_hash'])) {
                sendJsonResponse(400, ['success' => false, 'message' => 'বর্তমান পাসওয়ার্ড সঠিক নয়।']);
            }

            $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
            $upd = $pdo->prepare('UPDATE `admin_users` SET `username` = :u, `password_hash` = :h, `updated_at` = :t WHERE `id` = :id');
            $upd->execute([':u' => $newUsername, ':h' => $newHash, ':t' => $now, ':id' => $adminId]);

            $_SESSION['mess_admin_username'] = $newUsername;
            sendJsonResponse(200, ['success' => true, 'message' => 'Admin Username ও Password সফলভাবে পরিবর্তন হয়েছে।']);
        }

        case 'update_upload_token': {
            $enabled = !empty($input['enabled']) ? '1' : '0';
            $regenerate = !empty($input['regenerate']);

            setAdminConfigValue($pdo, 'upload_token_enabled', $enabled);
            $token = getAdminConfigValue($pdo, 'upload_api_token', '');
            if ($regenerate || $token === '') {
                $token = bin2hex(random_bytes(24));
                setAdminConfigValue($pdo, 'upload_api_token', $token);
            }

            sendJsonResponse(200, [
                'success'            => true,
                'uploadTokenEnabled' => $enabled === '1',
                'uploadApiToken'     => $token,
                'message'            => $regenerate ? 'নতুন Android Upload API Token তৈরি হয়েছে।' : 'Android Upload API সেটিংস আপডেট হয়েছে।',
            ]);
        }

        case 'clear_cache': {
            $info = bumpSiteCacheVersion($pdo, 'manual_clear');
            sendJsonResponse(200, [
                'success'      => true,
                'cacheVersion' => $info['version'],
                'message'      => 'ওয়েবসাইট ক্যাশ রিফ্রেশ হয়েছে।',
            ]);
        }

        default:
            sendJsonResponse(400, ['success' => false, 'message' => 'Unknown action requested.']);
    }
} catch (Throwable $ex) {
    error_log('[MesserHisab Admin API] ' . $ex->getMessage());
    sendJsonResponse(500, ['success' => false, 'message' => 'অপারেশনটি সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।']);
}
