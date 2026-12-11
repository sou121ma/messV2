# মেসের হিসাব V2 (MesserHisab V2) — PHP + MySQL Web Application

Production-ready PHP (7.4 / 8.x) + MySQL / MariaDB web application replicating **মেসের হিসাব V2** with a strict **Public Read-Only View** (`/messV2`) and a full **Admin Panel** (`/messV2/admin`).

## 1. Uploading to Shared PHP Hosting (`thsite.top`)

1. Open your hosting File Manager and go to your `/messV2/` folder (e.g., `htdocs/messV2/` or `public_html/messV2/`).
2. Upload `messV2.zip` directly inside `/messV2/` and click **Extract** (all files including `index.html`, `db_config.php`, `.htaccess`, `admin/`, `api/`, `includes/`, and `data/` will extract directly into `/messV2/`).
3. Ensure `data/` and the `/messV2/` folder have writable permissions (`755`).

## 2. Configure MySQL in `db_config.php`

Open `messV2/db_config.php` and fill in your 5 MySQL details from your hosting control panel:

```php
<?php

$db_name = "your_database_name";
$db_host = "sqlXXX.thsite.top";
$db_port = ""; // Leave empty for default 3306
$db_username = "your_mysql_username";
$db_password = "your_mysql_password";

?>
```

- **Automatic Table Creation:** As soon as you visit `/messV2` or `/messV2/admin`, all required InnoDB `utf8mb4_unicode_ci` tables are created automatically (`CREATE TABLE IF NOT EXISTS`).
- **Manual Import (Optional):** You can also import `schema.sql` directly via phpMyAdmin.

## 3. Default Admin Login & Changing Password

Visit `https://sou121ma.thsite.top/messV2/admin` and sign in with the initial default credentials:

- **Username:** `admin`
- **Password:** `Messer@2026`

**Important:** Immediately go to **সেটিংস ও ব্যাকআপ → Admin সিকিউরিটি ও ক্যাশ** inside the Admin Panel and change both your username and password.

## 4. Restoring `MesserHisab_Backup.json` to MySQL

1. Log in to `/messV2/admin` and open **সেটিংস ও ব্যাকআপ (Settings & Backup)**.
2. Under **Upload & Sync JSON Backup to MySQL**, select your exported `MesserHisab_Backup_...json` file from the Android app.
3. Click **আপলোড ও MySQL সিঙ্ক করুন**:
   - Strictly overwrites the single protected file `data/MesserHisab_Backup.json` (never accumulates extra files).
   - Synchronizes all records transactionally into MySQL preserving exact IDs and relationships.
   - Automatically bumps `cache-version.json` so `/messV2` updates immediately.

## 5. Android App V2.2 ("Update to Web") Integration

1. In Admin Panel → **সেটিংস ও ব্যাকআপ → Android App V2.2 — Update to Web API**, check **Enable Token** and click **সেভ করুন**.
2. Copy the **Upload Endpoint URL** (`https://sou121ma.thsite.top/messV2/admin/upload.php`) and **Upload API Token**.
3. Send a `POST multipart/form-data` request with file field `backup_file` (or `file`) and header `Authorization: Bearer <TOKEN>` (or `X-API-Token: <TOKEN>`).
4. On success, the endpoint responds with:
   ```json
   {
     "success": true,
     "message": "Backup successfully uploaded and synced to database.",
     "cacheVersion": "..."
   }
   ```
