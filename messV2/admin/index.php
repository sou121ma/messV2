<?php
/**
 * মেসের হিসাব V2 — Full App-Like Admin Panel (/messV2/admin)
 * Handles Admin Login (Session + CSRF + password_verify) and complete MySQL Management UI.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

try {
    $pdo = getMessDb();
} catch (MessDbConfigException $ex) {
    renderDatabaseSetupErrorPage($ex);
}

$loginError = '';
$logoutNotice = isset($_GET['logged_out']) ? 'সফলভাবে লগআউট সম্পন্ন হয়েছে।' : '';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && isset($_POST['admin_login_submit'])) {
    if (!verifyCsrfToken($_POST['csrf_token'] ?? '')) {
        $loginError = 'সিকিউরিটি টোকেন যাচাই ব্যর্থ হয়েছে। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।';
    } else {
        $res = attemptAdminLogin(
            $pdo,
            (string) ($_POST['username'] ?? ''),
            (string) ($_POST['password'] ?? '')
        );
        if ($res['ok']) {
            header('Location: index.php');
            exit;
        }
        $loginError = (string) ($res['message'] ?? 'লগইন ব্যর্থ হয়েছে।');
    }
}

$csrfToken = getCsrfToken();
$loggedIn = isAdminLoggedIn();
$adminUser = getLoggedInAdminUsername() ?? '';
?>
<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Admin Panel — মেসের হিসাব V2</title>
  <meta name="robots" content="noindex, nofollow" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="admin.css?v=2.0.0" />
</head>
<body>
<?php if (!$loggedIn): ?>
  <main class="login-page">
    <section class="login-card">
      <div class="login-brand-row">
        <div class="brand-mark">মে</div>
        <div>
          <h1 class="login-title">মেসের হিসাব V2</h1>
          <p class="login-sub">Admin Panel — MySQL Management</p>
        </div>
      </div>

      <?php if ($logoutNotice !== ''): ?>
        <div class="alert alert-success"><?= e($logoutNotice) ?></div>
      <?php endif; ?>

      <?php if ($loginError !== ''): ?>
        <div class="alert alert-error"><?= e($loginError) ?></div>
      <?php endif; ?>

      <form method="POST" action="index.php" class="stack-form" autocomplete="on">
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>" />
        <input type="hidden" name="admin_login_submit" value="1" />

        <div class="form-group">
          <label for="loginUsername">Admin Username</label>
          <input type="text" id="loginUsername" name="username" required autofocus placeholder="admin" />
        </div>

        <div class="form-group">
          <label for="loginPassword">Password</label>
          <input type="password" id="loginPassword" name="password" required placeholder="••••••••" />
        </div>

        <button type="submit" class="btn btn-primary btn-full">লগইন করুন (Sign In)</button>
      </form>

      <div class="login-footer">
        <a href="../" class="text-link">← পাবলিক ড্যাশবোর্ডে ফিরে যান (Public View)</a>
      </div>
    </section>
  </main>
<?php else: ?>
  <div class="admin-shell" data-csrf="<?= e($csrfToken) ?>" data-admin-user="<?= e($adminUser) ?>">
    <aside class="admin-sidebar">
      <div class="sidebar-brand">
        <div class="brand-mark">মে</div>
        <div>
          <div class="sidebar-title">মেসের হিসাব V2</div>
          <div class="sidebar-sub">Admin · <?= e($adminUser) ?></div>
        </div>
      </div>

      <nav class="sidebar-nav" aria-label="Admin Sections">
        <button type="button" class="nav-btn active" data-section="overview">ড্যাশবোর্ড (Overview)</button>
        <button type="button" class="nav-btn" data-section="expenses">বাজার এন্ট্রি (Expenses)</button>
        <button type="button" class="nav-btn" data-section="meals">মিল এন্ট্রি (Meals)</button>
        <button type="button" class="nav-btn" data-section="members">সদস্য (Members)</button>
        <button type="button" class="nav-btn" data-section="periods">সময়কাল (Periods)</button>
        <button type="button" class="nav-btn" data-section="settings">সেটিংস ও ব্যাকআপ</button>
      </nav>

      <div class="sidebar-footer">
        <a href="../" class="btn btn-outline btn-full" target="_blank" rel="noopener">পাবলিক ভিউ দেখুন</a>
        <a href="logout.php" class="btn btn-danger-outline btn-full">লগআউট (Logout)</a>
      </div>
    </aside>

    <div class="admin-main">
      <header class="admin-topbar">
        <div class="topbar-left">
          <h1 class="topbar-title" id="sectionHeading">ড্যাশবোর্ড (Overview)</h1>
          <select id="adminPeriodSelect" class="period-select" aria-label="Select Active Period"></select>
        </div>
        <div class="topbar-actions">
          <button type="button" class="btn btn-outline btn-sm" id="adminThemeBtn">Theme</button>
          <a href="../" class="btn btn-outline btn-sm mobile-only-link">Public View</a>
          <a href="logout.php" class="btn btn-danger-outline btn-sm mobile-only-link">Logout</a>
        </div>
      </header>

      <div id="toastArea" class="toast-area" aria-live="polite"></div>

      <main class="admin-content">
        <!-- SECTION 1: OVERVIEW -->
        <section class="admin-section" id="sec-overview" data-sec="overview">
          <div class="kpi-grid" id="overviewKpiGrid"></div>

          <div class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">সদস্যভিত্তিক হিসাব (Live MySQL Summary)</h2>
                <p class="panel-sub">সব পরিবর্তন সাথে সাথেই Public View-এ আপডেট হয়</p>
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-primary btn-sm" id="quickAddExpenseBtn">+ বাজার যোগ</button>
                <button type="button" class="btn btn-outline btn-sm" id="quickAddMealBtn">+ মিল যোগ</button>
                <button type="button" class="btn btn-outline btn-sm" id="quickAddAdvanceBtn">+ অগ্রিম জমা</button>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>সদস্য</th>
                    <th class="num">Initial</th>
                    <th class="num">বাজার জমা</th>
                    <th class="num">মোট মিল</th>
                    <th class="num">মিল খরচ</th>
                    <th class="num">হিসাব (পাবে / দেবে)</th>
                  </tr>
                </thead>
                <tbody id="overviewSummaryTbody"></tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- SECTION 2: MARKET EXPENSES CRUD -->
        <section class="admin-section hidden" id="sec-expenses" data-sec="expenses">
          <div class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">বাজার এন্ট্রি (Market Expenses)</h2>
                <p class="panel-sub">নতুন বাজার যোগ, সম্পাদনা ও মুছুন</p>
              </div>
              <button type="button" class="btn btn-primary" id="openNewExpenseModalBtn">+ নতুন বাজার</button>
            </div>
            <div class="toolbar-row">
              <input type="search" id="adminExpenseSearch" class="input-field" placeholder="বাজার খুঁজুন..." />
              <select id="adminExpenseMemberFilter" class="input-field select-auto">
                <option value="all">সকল সদস্য</option>
              </select>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>তারিখ</th>
                    <th>বিবরণ (Description)</th>
                    <th>কে দিয়েছে</th>
                    <th class="num">টাকা</th>
                    <th class="actions-col">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody id="adminExpensesTbody"></tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- SECTION 3: MEAL ENTRIES CRUD -->
        <section class="admin-section hidden" id="sec-meals" data-sec="meals">
          <div class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">মিল এন্ট্রি (Daily Meal Entries)</h2>
                <p class="panel-sub">সকাল (Breakfast), দুপুর (Lunch), রাত (Dinner) মিল পরিচালনা করুন</p>
              </div>
              <button type="button" class="btn btn-primary" id="openNewMealModalBtn">+ নতুন মিল এন্ট্রি</button>
            </div>
            <div id="adminMealsList" class="cards-stack"></div>
          </div>
        </section>

        <!-- SECTION 4: TEAM MEMBERS CRUD -->
        <section class="admin-section hidden" id="sec-members" data-sec="members">
          <div class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">সদস্য তালিকা (Team Members)</h2>
                <p class="panel-sub">নতুন সদস্য যোগ, নির্বাচিত Period-এর Initial Balance ও Active/Inactive পরিবর্তন করুন</p>
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-outline" id="openAdvanceDepositModalBtn">+ অগ্রিম জমা</button>
                <button type="button" class="btn btn-primary" id="openNewMemberModalBtn">+ নতুন সদস্য</button>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>নাম</th>
                    <th class="num" id="membersPeriodInitCol">Initial Balance (Period)</th>
                    <th>স্ট্যাটাস</th>
                    <th class="actions-col">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody id="adminMembersTbody"></tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- SECTION 5: MEAL PERIODS CRUD -->
        <section class="admin-section hidden" id="sec-periods" data-sec="periods">
          <div class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">হিসাব সময়কাল (Meal Periods)</h2>
                <p class="panel-sub">নতুন মাস/সময়কাল তৈরি ও Default Period নির্ধারণ করুন</p>
              </div>
              <button type="button" class="btn btn-primary" id="openNewPeriodModalBtn">+ নতুন Period</button>
            </div>
            <div id="adminPeriodsList" class="cards-stack"></div>
          </div>
        </section>

        <!-- SECTION 6: SETTINGS, BACKUP EXPORT/UPLOAD & SECURITY -->
        <section class="admin-section hidden" id="sec-settings" data-sec="settings">
          <div class="settings-grid">
            <!-- JSON Backup Export & Upload (Single-File + MySQL Sync) -->
            <article class="panel-card">
              <h2 class="panel-title">JSON ব্যাকআপ ও রিস্টোর (Backup &amp; Restore)</h2>
              <p class="panel-sub">Android মেসের হিসাব V2 এর সাথে ১০০% সামঞ্জস্যপূর্ণ JSON ব্যাকআপ ডাউনলোড বা আপলোড করুন।</p>

              <div class="sub-block">
                <h3 class="sub-title">A. Download Live MySQL Backup</h3>
                <div class="btn-row">
                  <a href="export.php?mode=standard" class="btn btn-primary">Download MesserHisab_Backup.json</a>
                  <a href="export.php?mode=timestamp" class="btn btn-outline">Timestamped Backup</a>
                </div>
              </div>

              <div class="sub-block">
                <h3 class="sub-title">B. Upload &amp; Sync JSON Backup to MySQL</h3>
                <p class="hint-text">আপলোড করলে সার্ভারের <code>data/MesserHisab_Backup.json</code> প্রতিস্থাপন হবে এবং MySQL ডেটাবেস লেনদেনের (Transaction) মাধ্যমে নিরাপদে সিঙ্ক হবে।</p>
                <form id="backupUploadForm" class="stack-form">
                  <input type="file" id="backupFileInput" name="backup_file" accept=".json,application/json" class="file-input" required />
                  <button type="submit" class="btn btn-primary" id="backupUploadBtn">আপলোড ও MySQL সিঙ্ক করুন</button>
                </form>
                <div id="uploadResultBox" class="hidden"></div>
              </div>
            </article>

            <!-- Android V2.2 Upload API Token -->
            <article class="panel-card">
              <h2 class="panel-title">Android App V2.2 — Update to Web API</h2>
              <p class="panel-sub">অ্যান্ড্রয়েড অ্যাপের "Update to Web" বাটন থেকে সরাসরি আপলোডের জন্য সিকিউর API Token পরিচালনা করুন।</p>

              <div class="stack-form">
                <label class="checkbox-row">
                  <input type="checkbox" id="uploadTokenEnabledChk" />
                  <span>Android App Programmatic Upload চালু করুন (Enable Token)</span>
                </label>

                <div class="form-group">
                  <label for="uploadEndpointField">Upload Endpoint URL</label>
                  <input type="text" id="uploadEndpointField" readonly class="mono-input" />
                </div>

                <div class="form-group">
                  <label for="uploadApiTokenField">Upload API Token (Header: <code>X-API-Token</code> or <code>Authorization: Bearer</code>)</label>
                  <div class="inline-copy">
                    <input type="text" id="uploadApiTokenField" readonly class="mono-input" />
                    <button type="button" class="btn btn-outline btn-sm" id="copyTokenBtn">Copy</button>
                  </div>
                </div>

                <div class="btn-row">
                  <button type="button" class="btn btn-primary btn-sm" id="saveTokenSettingsBtn">সেভ করুন</button>
                  <button type="button" class="btn btn-outline btn-sm" id="regenerateTokenBtn">নতুন Token তৈরি করুন</button>
                </div>
              </div>
            </article>

            <!-- Mess Owner & UPI Payment Config -->
            <article class="panel-card">
              <h2 class="panel-title">মেস মালিক ও UPI পেমেন্ট সেটিংস</h2>
              <p class="panel-sub">সদস্যদের Advance ও Due টাকা গ্রহণ করার জন্য একজন সদস্যকে মেস মালিক (Mess Owner) হিসেবে নির্ধারণ করুন এবং তার UPI ID ও মোবাইল নম্বর দিন।</p>
              <form id="messOwnerForm" class="stack-form" style="margin-top:12px;">
                <div class="form-group">
                  <label for="ownerMemberSelect">মেস মালিক নির্বাচন করুন (Mess Owner)</label>
                  <select id="ownerMemberSelect"></select>
                </div>
                <div class="form-group">
                  <label for="ownerUpiInput">মেস মালিকের UPI ID</label>
                  <input type="text" id="ownerUpiInput" placeholder="যেমন: soumajit@okaxis বা 7585081578@ybl" />
                </div>
                <div class="form-group">
                  <label for="ownerMobileInput">মেস মালিকের মোবাইল নম্বর</label>
                  <input type="text" id="ownerMobileInput" placeholder="যেমন: 7585081578" />
                </div>
                <button type="submit" class="btn btn-primary btn-sm">মেস মালিক ও UPI সেভ করুন</button>
              </form>
            </article>

            <!-- User Profile & App Settings -->
            <article class="panel-card">
              <h2 class="panel-title">প্রোফাইল ও অ্যাপ সেটিংস</h2>
              <form id="profileForm" class="stack-form">
                <div class="form-group">
                  <label for="profileNameInput">Mess Manager Name</label>
                  <input type="text" id="profileNameInput" required />
                </div>
                <div class="form-group">
                  <label for="profileMobileInput">Mobile Number</label>
                  <input type="text" id="profileMobileInput" />
                </div>
                <button type="submit" class="btn btn-primary btn-sm">প্রোফাইল সেভ করুন</button>
              </form>

              <hr class="divider-line" />

              <form id="appSettingsForm" class="stack-form">
                <div class="form-row-2">
                  <div class="form-group">
                    <label for="settingsCurrencyInput">Currency Symbol</label>
                    <input type="text" id="settingsCurrencyInput" maxlength="5" required />
                  </div>
                  <div class="form-group">
                    <label for="settingsThemeSelect">Default Theme</label>
                    <select id="settingsThemeSelect">
                      <option value="LIGHT">Light</option>
                      <option value="DARK">Dark</option>
                    </select>
                  </div>
                </div>
                <div class="form-group">
                  <label for="settingsDefaultPeriodSelect">Default Selected Period</label>
                  <select id="settingsDefaultPeriodSelect"></select>
                </div>
                <button type="submit" class="btn btn-primary btn-sm">অ্যাপ সেটিংস সেভ করুন</button>
              </form>
            </article>

            <!-- Admin Password & Cache Management -->
            <article class="panel-card">
              <h2 class="panel-title">Admin সিকিউরিটি ও ক্যাশ</h2>
              <form id="changePasswordForm" class="stack-form">
                <div class="form-group">
                  <label for="newAdminUsername">Admin Username</label>
                  <input type="text" id="newAdminUsername" value="<?= e($adminUser) ?>" required />
                </div>
                <div class="form-group">
                  <label for="currentAdminPassword">বর্তমান পাসওয়ার্ড (Current Password)</label>
                  <input type="password" id="currentAdminPassword" required />
                </div>
                <div class="form-group">
                  <label for="newAdminPassword">নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</label>
                  <input type="password" id="newAdminPassword" minlength="6" required />
                </div>
                <button type="submit" class="btn btn-primary btn-sm">পাসওয়ার্ড পরিবর্তন করুন</button>
              </form>

              <hr class="divider-line" />

              <div class="btn-row">
                <button type="button" class="btn btn-outline btn-sm" id="clearCacheBtn">Refresh Public Cache Version</button>
              </div>
            </article>
          </div>
        </section>
      </main>
    </div>

    <!-- Mobile Bottom Tabs for Admin -->
    <nav class="admin-mobile-nav" aria-label="Mobile Admin Navigation">
      <button type="button" class="mnav-btn active" data-section="overview">হোম</button>
      <button type="button" class="mnav-btn" data-section="expenses">বাজার</button>
      <button type="button" class="mnav-btn" data-section="meals">মিল</button>
      <button type="button" class="mnav-btn" data-section="members">সদস্য</button>
      <button type="button" class="mnav-btn" data-section="periods">সময়</button>
      <button type="button" class="mnav-btn" data-section="settings">সেটিংস</button>
    </nav>
  </div>

  <!-- Dynamic CRUD Modal -->
  <div class="modal-backdrop hidden" id="adminModalBackdrop" role="dialog" aria-modal="true">
    <div class="modal-card">
      <div class="modal-head">
        <h3 id="adminModalTitle">Edit</h3>
        <button type="button" class="icon-close" id="adminModalCloseBtn" aria-label="Close">✕</button>
      </div>
      <div class="modal-body" id="adminModalBody"></div>
    </div>
  </div>

  <script src="admin.js?v=2.2.0" defer></script>
<?php endif; ?>
</body>
</html>
