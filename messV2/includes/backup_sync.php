<?php
/**
 * মেসের হিসাব V2 — JSON Backup Serializer & Transactional MySQL Synchronizer
 * Exact 1:1 compatibility with MesserHisab Android App V2 (schemaVersion: 1)
 */

declare(strict_types=1);

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath((string) $_SERVER['SCRIPT_FILENAME']) === realpath(__FILE__)) {
    http_response_code(403);
    exit('Forbidden');
}

require_once __DIR__ . '/database.php';

/**
 * Formats DECIMAL values cleanly as strings matching Android Room/BigDecimal JSON backup.
 */
function formatDecimalForBackup($val): string
{
    $num = is_numeric($val) ? (float) $val : 0.0;
    if (abs($num) < 0.00001) {
        return '0';
    }
    return number_format($num, 2, '.', '');
}

/**
 * Builds the exact MesserHisab JSON structure directly from live MySQL tables.
 */
function buildMesserHisabBackupArray(PDO $pdo): array
{
    // 1. userProfile
    $profileRow = $pdo->query('SELECT `id`, `name`, `mobile_number`, `updated_at` FROM `user_profile` WHERE `id` = 1 LIMIT 1')->fetch();
    $userProfile = [
        'id'           => $profileRow ? (int) $profileRow['id'] : 1,
        'name'         => $profileRow ? (string) $profileRow['name'] : '',
        'mobileNumber' => $profileRow ? (string) $profileRow['mobile_number'] : '',
        'updatedAt'    => $profileRow ? (int) $profileRow['updated_at'] : nowEpochMs(),
    ];

    // 2. appSettings
    $settingsRow = $pdo->query('SELECT `id`, `theme`, `currency_symbol`, `last_selected_period_id` FROM `app_settings` WHERE `id` = 1 LIMIT 1')->fetch();
    $appSettings = [
        'id'                   => $settingsRow ? (int) $settingsRow['id'] : 1,
        'theme'                => $settingsRow ? (string) $settingsRow['theme'] : 'LIGHT',
        'currencySymbol'       => $settingsRow ? (string) $settingsRow['currency_symbol'] : '₹',
        'lastSelectedPeriodId' => ($settingsRow && $settingsRow['last_selected_period_id'] !== null)
            ? (int) $settingsRow['last_selected_period_id']
            : null,
    ];

    // 3. teamMembers
    $teamMembers = [];
    $stmt = $pdo->query('SELECT `id`, `name`, `initial_balance`, `created_at`, `is_active` FROM `team_members` ORDER BY `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $teamMembers[] = [
            'id'             => (int) $row['id'],
            'name'           => (string) $row['name'],
            'initialBalance' => formatDecimalForBackup($row['initial_balance']),
            'createdAt'      => (int) $row['created_at'],
            'isActive'       => ((int) $row['is_active']) === 1,
        ];
    }

    // 4. mealPeriods
    $mealPeriods = [];
    $stmt = $pdo->query('SELECT `id`, `period_name`, `start_date`, `end_date`, `created_at` FROM `meal_periods` ORDER BY `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $mealPeriods[] = [
            'id'         => (int) $row['id'],
            'periodName' => (string) $row['period_name'],
            'startDate'  => (int) $row['start_date'],
            'endDate'    => (int) $row['end_date'],
            'createdAt'  => (int) $row['created_at'],
        ];
    }

    // 5. marketExpenses
    $marketExpenses = [];
    $stmt = $pdo->query('SELECT `id`, `period_id`, `description`, `amount`, `paid_by_member_id`, `date`, `notes`, `created_at` FROM `market_expenses` ORDER BY `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $marketExpenses[] = [
            'id'             => (int) $row['id'],
            'periodId'       => (int) $row['period_id'],
            'description'    => (string) $row['description'],
            'amount'         => number_format((float) $row['amount'], 2, '.', ''),
            'paidByMemberId' => (int) $row['paid_by_member_id'],
            'date'           => (int) $row['date'],
            'notes'          => (string) ($row['notes'] ?? ''),
            'createdAt'      => (int) $row['created_at'],
        ];
    }

    // 6. mealEntries
    $mealEntries = [];
    $stmt = $pdo->query('SELECT `id`, `period_id`, `date`, `meal_session`, `created_at` FROM `meal_entries` ORDER BY `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $mealEntries[] = [
            'id'          => (int) $row['id'],
            'periodId'    => (int) $row['period_id'],
            'date'        => (int) $row['date'],
            'mealSession' => strtoupper((string) $row['meal_session']),
            'createdAt'   => (int) $row['created_at'],
        ];
    }

    // 7. mealParticipants
    $mealParticipants = [];
    $stmt = $pdo->query('SELECT `id`, `meal_entry_id`, `member_id` FROM `meal_participants` ORDER BY `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $mealParticipants[] = [
            'id'          => (int) $row['id'],
            'mealEntryId' => (int) $row['meal_entry_id'],
            'memberId'    => (int) $row['member_id'],
        ];
    }

    // 8. exportedPdfs
    $exportedPdfs = [];
    $stmt = $pdo->query('SELECT `id`, `period_id`, `file_name`, `file_path`, `period_name`, `exported_at`, `extra_json` FROM `exported_pdfs` ORDER BY `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        if (!empty($row['extra_json'])) {
            $decodedExtra = json_decode((string) $row['extra_json'], true);
            if (is_array($decodedExtra)) {
                $exportedPdfs[] = $decodedExtra;
                continue;
            }
        }
        $exportedPdfs[] = [
            'id'         => (int) $row['id'],
            'periodId'   => $row['period_id'] !== null ? (int) $row['period_id'] : null,
            'fileName'   => (string) $row['file_name'],
            'filePath'   => (string) ($row['file_path'] ?? ''),
            'periodName' => (string) ($row['period_name'] ?? ''),
            'exportedAt' => (int) $row['exported_at'],
        ];
    }

    // 9. periodMemberBalances (Per-period initial deposits)
    $periodMemberBalances = [];
    $stmt = $pdo->query('SELECT `id`, `period_id`, `member_id`, `initial_balance`, `updated_at` FROM `period_member_balances` ORDER BY `period_id` ASC, `member_id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $periodMemberBalances[] = [
            'id'             => (int) $row['id'],
            'periodId'       => (int) $row['period_id'],
            'memberId'       => (int) $row['member_id'],
            'initialBalance' => formatDecimalForBackup($row['initial_balance']),
            'updatedAt'      => (int) $row['updated_at'],
        ];
    }

    // 10. messOwner (Mess Owner UPI & Mobile config)
    $ownerRow = $pdo->query(
        'SELECT m.`id`, m.`owner_member_id`, m.`upi_id`, m.`mobile_number`, m.`updated_at`, t.`name` AS `owner_name`
         FROM `mess_owner_config` m
         LEFT JOIN `team_members` t ON t.`id` = m.`owner_member_id`
         WHERE m.`id` = 1 LIMIT 1'
    )->fetch();
    $messOwner = [
        'memberId'     => ($ownerRow && $ownerRow['owner_member_id'] !== null) ? (int) $ownerRow['owner_member_id'] : null,
        'memberName'   => ($ownerRow && !empty($ownerRow['owner_name'])) ? (string) $ownerRow['owner_name'] : '',
        'upiId'        => $ownerRow ? (string) $ownerRow['upi_id'] : '',
        'mobileNumber' => $ownerRow ? (string) $ownerRow['mobile_number'] : '',
        'updatedAt'    => $ownerRow ? (int) $ownerRow['updated_at'] : nowEpochMs(),
    ];

    return [
        'app'                  => 'MesserHisab',
        'schemaVersion'        => 1,
        'exportedAt'           => nowEpochMs(),
        'userProfile'          => $userProfile,
        'appSettings'          => $appSettings,
        'messOwner'            => $messOwner,
        'teamMembers'          => $teamMembers,
        'mealPeriods'          => $mealPeriods,
        'periodMemberBalances' => $periodMemberBalances,
        'marketExpenses'       => $marketExpenses,
        'mealEntries'          => $mealEntries,
        'mealParticipants'     => $mealParticipants,
        'exportedPdfs'         => $exportedPdfs,
    ];
}

/**
 * Validates decoded backup JSON against MesserHisab Android schema.
 * Returns null if valid, or a descriptive error string.
 */
function validateMesserHisabBackup($decoded): ?string
{
    if (!is_array($decoded) || ($decoded !== [] && array_keys($decoded) === range(0, count($decoded) - 1))) {
        return 'Invalid JSON format: root must be a JSON object.';
    }

    if (($decoded['app'] ?? null) !== 'MesserHisab') {
        return 'Invalid backup file: expected "app": "MesserHisab".';
    }

    $requiredLists = [
        'teamMembers',
        'mealPeriods',
        'marketExpenses',
        'mealEntries',
        'mealParticipants',
    ];
    foreach ($requiredLists as $key) {
        if (!array_key_exists($key, $decoded) || !is_array($decoded[$key])) {
            return sprintf('Invalid backup schema: missing "%s" array.', $key);
        }
    }

    return null;
}

/**
 * Strict single-file atomic overwrite of data/MesserHisab_Backup.json.
 * Never accumulates duplicate files on the server.
 */
function saveSingleBackupFile(string $cleanJson): void
{
    if (!is_dir(MESS_DATA_DIR)) {
        @mkdir(MESS_DATA_DIR, 0755, true);
    }

    if (!is_dir(MESS_DATA_DIR) || !is_writable(MESS_DATA_DIR)) {
        throw new RuntimeException('Protected data/ directory is not writable by PHP (set permission 755).');
    }

    $tmpPath = MESS_DATA_DIR . DIRECTORY_SEPARATOR . '.MesserHisab_Backup.tmp.' . bin2hex(random_bytes(8));
    $expected = strlen($cleanJson);
    $written = @file_put_contents($tmpPath, $cleanJson, LOCK_EX);

    if ($written !== $expected) {
        @unlink($tmpPath);
        throw new RuntimeException('Failed to write temporary backup file to data/ directory.');
    }

    @chmod($tmpPath, 0644);

    if (!@rename($tmpPath, MESS_BACKUP_FILE)) {
        $fallback = @file_put_contents(MESS_BACKUP_FILE, $cleanJson, LOCK_EX);
        @unlink($tmpPath);
        if ($fallback !== $expected) {
            throw new RuntimeException('Could not replace data/MesserHisab_Backup.json.');
        }
        @chmod(MESS_BACKUP_FILE, 0644);
    }

    // Cleanup any stale temporary upload files if left from previous interrupted requests
    $stale = @glob(MESS_DATA_DIR . DIRECTORY_SEPARATOR . '.MesserHisab_Backup.tmp.*');
    if (is_array($stale)) {
        foreach ($stale as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
    }
}

/**
 * Replaces all MesserHisab MySQL tables inside a single atomic PDO transaction,
 * preserving exact IDs and relationships, then resets AUTO_INCREMENT counters post-commit.
 */
function syncBackupToDatabase(PDO $pdo, array $decoded): array
{
    $now = nowEpochMs();
    $pdo->beginTransaction();

    try {
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');

        // Delete child tables before parent tables cleanly
        $pdo->exec('DELETE FROM `meal_participants`');
        $pdo->exec('DELETE FROM `meal_entries`');
        $pdo->exec('DELETE FROM `market_expenses`');
        $pdo->exec('DELETE FROM `period_member_balances`');
        $pdo->exec('DELETE FROM `exported_pdfs`');
        $pdo->exec('DELETE FROM `meal_periods`');
        $pdo->exec('DELETE FROM `team_members`');
        $pdo->exec('DELETE FROM `app_settings`');
        $pdo->exec('DELETE FROM `user_profile`');

        // 1. user_profile
        $profile = is_array($decoded['userProfile'] ?? null) ? $decoded['userProfile'] : [];
        $insProfile = $pdo->prepare(
            'INSERT INTO `user_profile` (`id`, `name`, `mobile_number`, `updated_at`)
             VALUES (:id, :name, :mobile, :updated)'
        );
        $insProfile->execute([
            ':id'      => (int) ($profile['id'] ?? 1),
            ':name'    => trim((string) ($profile['name'] ?? '')),
            ':mobile'  => trim((string) ($profile['mobileNumber'] ?? '')),
            ':updated' => (int) ($profile['updatedAt'] ?? $now),
        ]);

        // 2. app_settings
        $settings = is_array($decoded['appSettings'] ?? null) ? $decoded['appSettings'] : [];
        $lastPeriod = isset($settings['lastSelectedPeriodId']) && $settings['lastSelectedPeriodId'] !== null
            ? (int) $settings['lastSelectedPeriodId']
            : null;
        $insSettings = $pdo->prepare(
            'INSERT INTO `app_settings` (`id`, `theme`, `currency_symbol`, `last_selected_period_id`)
             VALUES (:id, :theme, :sym, :last_pid)'
        );
        $insSettings->execute([
            ':id'       => (int) ($settings['id'] ?? 1),
            ':theme'    => strtoupper(trim((string) ($settings['theme'] ?? 'LIGHT'))),
            ':sym'      => trim((string) ($settings['currencySymbol'] ?? '₹')) ?: '₹',
            ':last_pid' => $lastPeriod,
        ]);

        // 3. team_members
        $validMemberIds = [];
        $insMember = $pdo->prepare(
            'INSERT INTO `team_members` (`id`, `name`, `initial_balance`, `created_at`, `is_active`)
             VALUES (:id, :name, :bal, :created, :active)'
        );
        foreach ($decoded['teamMembers'] as $m) {
            if (!is_array($m)) {
                continue;
            }
            $id = (int) ($m['id'] ?? 0);
            if ($id <= 0) {
                continue;
            }
            $validMemberIds[$id] = true;
            $insMember->execute([
                ':id'      => $id,
                ':name'    => trim((string) ($m['name'] ?? 'Unnamed')),
                ':bal'     => is_numeric($m['initialBalance'] ?? null) ? number_format((float) $m['initialBalance'], 2, '.', '') : '0.00',
                ':created' => (int) ($m['createdAt'] ?? $now),
                ':active'  => (($m['isActive'] ?? true) === false || ($m['isActive'] ?? 1) === 0) ? 0 : 1,
            ]);
        }

        // 4. meal_periods
        $validPeriodIds = [];
        $insPeriod = $pdo->prepare(
            'INSERT INTO `meal_periods` (`id`, `period_name`, `start_date`, `end_date`, `created_at`)
             VALUES (:id, :pname, :sdate, :edate, :created)'
        );
        foreach ($decoded['mealPeriods'] as $p) {
            if (!is_array($p)) {
                continue;
            }
            $id = (int) ($p['id'] ?? 0);
            if ($id <= 0) {
                continue;
            }
            $validPeriodIds[$id] = true;
            $insPeriod->execute([
                ':id'      => $id,
                ':pname'   => trim((string) ($p['periodName'] ?? 'Period')),
                ':sdate'   => (int) ($p['startDate'] ?? 0),
                ':edate'   => (int) ($p['endDate'] ?? 0),
                ':created' => (int) ($p['createdAt'] ?? $now),
            ]);
        }

        // 5. market_expenses
        $expenseCount = 0;
        $insExpense = $pdo->prepare(
            'INSERT INTO `market_expenses` (`id`, `period_id`, `description`, `amount`, `paid_by_member_id`, `date`, `notes`, `created_at`)
             VALUES (:id, :pid, :desc, :amt, :mid, :dt, :notes, :created)'
        );
        foreach ($decoded['marketExpenses'] as $e) {
            if (!is_array($e)) {
                continue;
            }
            $id = (int) ($e['id'] ?? 0);
            $pid = (int) ($e['periodId'] ?? 0);
            $mid = (int) ($e['paidByMemberId'] ?? 0);
            if ($id <= 0 || !isset($validPeriodIds[$pid]) || !isset($validMemberIds[$mid])) {
                continue;
            }
            $insExpense->execute([
                ':id'      => $id,
                ':pid'     => $pid,
                ':desc'    => (string) ($e['description'] ?? ''),
                ':amt'     => is_numeric($e['amount'] ?? null) ? number_format((float) $e['amount'], 2, '.', '') : '0.00',
                ':mid'     => $mid,
                ':dt'      => (int) ($e['date'] ?? 0),
                ':notes'   => (string) ($e['notes'] ?? ''),
                ':created' => (int) ($e['createdAt'] ?? $now),
            ]);
            $expenseCount++;
        }

        // 6. meal_entries
        $validMealEntryIds = [];
        $insMeal = $pdo->prepare(
            'INSERT INTO `meal_entries` (`id`, `period_id`, `date`, `meal_session`, `created_at`)
             VALUES (:id, :pid, :dt, :sess, :created)'
        );
        foreach ($decoded['mealEntries'] as $me) {
            if (!is_array($me)) {
                continue;
            }
            $id = (int) ($me['id'] ?? 0);
            $pid = (int) ($me['periodId'] ?? 0);
            if ($id <= 0 || !isset($validPeriodIds[$pid])) {
                continue;
            }
            $validMealEntryIds[$id] = true;
            $session = strtoupper(trim((string) ($me['mealSession'] ?? 'DINNER')));
            if (!in_array($session, ['BREAKFAST', 'LUNCH', 'DINNER'], true)) {
                $session = 'DINNER';
            }
            $insMeal->execute([
                ':id'      => $id,
                ':pid'     => $pid,
                ':dt'      => (int) ($me['date'] ?? 0),
                ':sess'    => $session,
                ':created' => (int) ($me['createdAt'] ?? $now),
            ]);
        }

        // 7. meal_participants
        $participantCount = 0;
        $insPart = $pdo->prepare(
            'INSERT IGNORE INTO `meal_participants` (`id`, `meal_entry_id`, `member_id`)
             VALUES (:id, :meid, :mid)'
        );
        foreach ($decoded['mealParticipants'] as $mp) {
            if (!is_array($mp)) {
                continue;
            }
            $id = (int) ($mp['id'] ?? 0);
            $meid = (int) ($mp['mealEntryId'] ?? 0);
            $mid = (int) ($mp['memberId'] ?? 0);
            if ($id <= 0 || !isset($validMealEntryIds[$meid]) || !isset($validMemberIds[$mid])) {
                continue;
            }
            $insPart->execute([
                ':id'   => $id,
                ':meid' => $meid,
                ':mid'  => $mid,
            ]);
            $participantCount++;
        }

        // 8. exported_pdfs (optional metadata array)
        if (is_array($decoded['exportedPdfs'] ?? null)) {
            $insPdf = $pdo->prepare(
                'INSERT INTO `exported_pdfs` (`period_id`, `file_name`, `file_path`, `period_name`, `exported_at`, `extra_json`)
                 VALUES (:pid, :fname, :fpath, :pname, :exp, :extra)'
            );
            foreach ($decoded['exportedPdfs'] as $pdf) {
                if (!is_array($pdf)) {
                    continue;
                }
                $insPdf->execute([
                    ':pid'   => isset($pdf['periodId']) && is_numeric($pdf['periodId']) ? (int) $pdf['periodId'] : null,
                    ':fname' => (string) ($pdf['fileName'] ?? $pdf['name'] ?? ''),
                    ':fpath' => (string) ($pdf['filePath'] ?? ''),
                    ':pname' => (string) ($pdf['periodName'] ?? ''),
                    ':exp'   => (int) ($pdf['exportedAt'] ?? $now),
                    ':extra' => json_encode($pdf, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ]);
            }
        }

        // 9. period_member_balances (if present in JSON, or migrate non-zero legacy initialBalance to lastSelectedPeriodId)
        $hasPeriodBalancesInJson = is_array($decoded['periodMemberBalances'] ?? null) && count($decoded['periodMemberBalances']) > 0;
        $insPmb = $pdo->prepare(
            'INSERT INTO `period_member_balances` (`period_id`, `member_id`, `initial_balance`, `updated_at`)
             VALUES (:pid, :mid, :bal, :upd)
             ON DUPLICATE KEY UPDATE `initial_balance` = VALUES(`initial_balance`), `updated_at` = VALUES(`updated_at`)'
        );
        if ($hasPeriodBalancesInJson) {
            foreach ($decoded['periodMemberBalances'] as $pmb) {
                if (!is_array($pmb)) {
                    continue;
                }
                $pid = (int) ($pmb['periodId'] ?? 0);
                $mid = (int) ($pmb['memberId'] ?? 0);
                if (!isset($validPeriodIds[$pid]) || !isset($validMemberIds[$mid])) {
                    continue;
                }
                $insPmb->execute([
                    ':pid' => $pid,
                    ':mid' => $mid,
                    ':bal' => is_numeric($pmb['initialBalance'] ?? null) ? number_format((float) $pmb['initialBalance'], 2, '.', '') : '0.00',
                    ':upd' => (int) ($pmb['updatedAt'] ?? $now),
                ]);
            }
        } else {
            $fallbackPid = $lastPeriod && isset($validPeriodIds[$lastPeriod]) ? $lastPeriod : (count($validPeriodIds) ? (int) array_key_first($validPeriodIds) : 0);
            if ($fallbackPid > 0) {
                foreach ($decoded['teamMembers'] as $m) {
                    if (!is_array($m)) {
                        continue;
                    }
                    $mid = (int) ($m['id'] ?? 0);
                    $bal = is_numeric($m['initialBalance'] ?? null) ? (float) $m['initialBalance'] : 0.0;
                    if ($mid > 0 && isset($validMemberIds[$mid]) && abs($bal) > 0.0001) {
                        $insPmb->execute([
                            ':pid' => $fallbackPid,
                            ':mid' => $mid,
                            ':bal' => number_format($bal, 2, '.', ''),
                            ':upd' => $now,
                        ]);
                    }
                }
            }
        }

        // 10. mess_owner_config (if present in JSON, preserve existing config if omitted in standard Android JSON)
        if (is_array($decoded['messOwner'] ?? null)) {
            $owner = $decoded['messOwner'];
            $ownerMid = isset($owner['memberId']) && is_numeric($owner['memberId']) && isset($validMemberIds[(int) $owner['memberId']])
                ? (int) $owner['memberId']
                : null;
            $updOwner = $pdo->prepare(
                'INSERT INTO `mess_owner_config` (`id`, `owner_member_id`, `upi_id`, `mobile_number`, `updated_at`)
                 VALUES (1, :mid, :upi, :mob, :upd)
                 ON DUPLICATE KEY UPDATE `owner_member_id` = VALUES(`owner_member_id`), `upi_id` = VALUES(`upi_id`), `mobile_number` = VALUES(`mobile_number`), `updated_at` = VALUES(`updated_at`)'
            );
            $updOwner->execute([
                ':mid' => $ownerMid,
                ':upi' => trim((string) ($owner['upiId'] ?? '')),
                ':mob' => trim((string) ($owner['mobileNumber'] ?? '')),
                ':upd' => (int) ($owner['updatedAt'] ?? $now),
            ]);
        }

        $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
        $pdo->commit();
    } catch (Throwable $ex) {
        if ($pdo->inTransaction()) {
            try {
                $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            } catch (Throwable $_ignore) {
            }
            $pdo->rollBack();
        }
        throw $ex;
    }

    // Reset AUTO_INCREMENT counters strictly AFTER commit (ALTER TABLE causes implicit commit in MySQL)
    $tablesToReset = [
        'team_members',
        'meal_periods',
        'period_member_balances',
        'market_expenses',
        'meal_entries',
        'meal_participants',
        'exported_pdfs',
    ];
    foreach ($tablesToReset as $table) {
        $maxId = (int) $pdo->query("SELECT COALESCE(MAX(`id`), 0) FROM `{$table}`")->fetchColumn();
        $nextId = max(1, $maxId + 1);
        $pdo->exec("ALTER TABLE `{$table}` AUTO_INCREMENT = {$nextId}");
    }

    return [
        'members'      => count($validMemberIds),
        'periods'      => count($validPeriodIds),
        'expenses'     => $expenseCount,
        'meals'        => count($validMealEntryIds),
        'participants' => $participantCount,
    ];
}
