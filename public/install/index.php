<?php
declare(strict_types=1);

session_start();
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');

// Resolve default private path
$defaultPrivate = is_dir(dirname(__DIR__, 2) . '/paynest_private')
    ? dirname(__DIR__, 2) . '/paynest_private'
    : dirname(__DIR__, 2) . '/backend';

function h(string $v): string
{
    return htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
}

function splitSql(string $sql): array
{
    $sql = preg_replace('/^\s*--.*$/m', '', $sql) ?? $sql;
    $statements = [];
    $buffer = '';
    $inSingle = false;
    $inDouble = false;
    $len = strlen($sql);
    for ($i = 0; $i < $len; $i++) {
        $ch = $sql[$i];
        $prev = $i > 0 ? $sql[$i - 1] : '';
        if ($ch === "'" && !$inDouble && $prev !== '\\') {
            $inSingle = !$inSingle;
        } elseif ($ch === '"' && !$inSingle && $prev !== '\\') {
            $inDouble = !$inDouble;
        }
        if ($ch === ';' && !$inSingle && !$inDouble) {
            $trimmed = trim($buffer);
            if ($trimmed !== '') {
                $statements[] = $trimmed;
            }
            $buffer = '';
            continue;
        }
        $buffer .= $ch;
    }
    $tail = trim($buffer);
    if ($tail !== '') {
        $statements[] = $tail;
    }
    return $statements;
}

function rrmdir(string $dir): bool
{
    if (!is_dir($dir)) {
        return false;
    }
    $items = scandir($dir);
    if ($items === false) {
        return false;
    }
    foreach ($items as $item) {
        if ($item === '.' || $item === '..') {
            continue;
        }
        $path = $dir . DIRECTORY_SEPARATOR . $item;
        if (is_dir($path)) {
            rrmdir($path);
        } else {
            @unlink($path);
        }
    }
    return @rmdir($dir);
}

if (empty($_SESSION['install_csrf'])) {
    $_SESSION['install_csrf'] = bin2hex(random_bytes(16));
}
$csrf = $_SESSION['install_csrf'];

// Self-delete action after install
$deleteMessage = '';
if (($_POST['action'] ?? '') === 'delete_installer') {
    if (!hash_equals($csrf, (string) ($_POST['csrf'] ?? ''))) {
        $deleteMessage = 'Invalid CSRF token.';
    } else {
        $deleted = rrmdir(__DIR__);
        if ($deleted) {
            header('Location: /');
            exit;
        }
        $deleteMessage = 'Could not remove /install automatically. Please delete public_html/install via cPanel File Manager.';
    }
}

// Check installed.lock
$checkPaths = [$defaultPrivate];
$pathHintFile = dirname(__DIR__) . '/api/.path.php';
if (is_file($pathHintFile)) {
    $p = require $pathHintFile;
    if (is_string($p) && is_dir($p)) {
        array_unshift($checkPaths, rtrim($p, '/\\'));
    }
}
$alreadyInstalled = false;
$installedLockPath = '';
foreach ($checkPaths as $cp) {
    if (is_file($cp . '/storage/installed.lock')) {
        $alreadyInstalled = true;
        $installedLockPath = $cp . '/storage/installed.lock';
        break;
    }
}

// Requirement checks
$requiredExts = ['pdo_mysql', 'mbstring', 'openssl', 'curl', 'json', 'ctype', 'fileinfo', 'gd'];
$extStatus = [];
$allExtsOk = true;
foreach ($requiredExts as $ext) {
    $ok = extension_loaded($ext);
    $extStatus[$ext] = $ok;
    if (!$ok) {
        $allExtsOk = false;
    }
}
$phpOk = version_compare(PHP_VERSION, '8.1.0', '>=');
$modRewrite = function_exists('apache_get_modules')
    ? in_array('mod_rewrite', apache_get_modules(), true)
    : true; // Assume enabled on FastCGI/LiteSpeed cPanel

$error = '';
$success = false;
$cronTokenGenerated = '';

if (!$alreadyInstalled && $_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'install') {
    if (!hash_equals($csrf, (string) ($_POST['csrf'] ?? ''))) {
        $error = 'Invalid session CSRF token. Reload and try again.';
    } else {
        $privatePath = rtrim(trim((string) ($_POST['private_path'] ?? $defaultPrivate)), '/\\');
        $appUrl = rtrim(trim((string) ($_POST['app_url'] ?? 'https://payment.hanifyt.shop')), '/');
        $dbHost = trim((string) ($_POST['db_host'] ?? 'localhost'));
        $dbPort = trim((string) ($_POST['db_port'] ?? '3306'));
        $dbName = trim((string) ($_POST['db_name'] ?? ''));
        $dbUser = trim((string) ($_POST['db_user'] ?? ''));
        $dbPass = (string) ($_POST['db_pass'] ?? '');
        $adminName = trim((string) ($_POST['admin_name'] ?? ''));
        $adminEmail = strtolower(trim((string) ($_POST['admin_email'] ?? '')));
        $adminPhone = trim((string) ($_POST['admin_phone'] ?? '01700000000'));
        $adminPass = (string) ($_POST['admin_password'] ?? '');

        if (!$phpOk || !$allExtsOk) {
            $error = 'Server requirements are not met. Enable all required PHP extensions first.';
        } elseif (!is_dir($privatePath) || !is_file($privatePath . '/database/schema.sql')) {
            $error = 'Private backend folder not found or missing database/schema.sql at: ' . $privatePath;
        } elseif ($dbName === '' || $dbUser === '') {
            $error = 'Database name and database username are required.';
        } elseif ($adminName === '' || !filter_var($adminEmail, FILTER_VALIDATE_EMAIL) || strlen($adminPass) < 10) {
            $error = 'Super admin name, valid email, and strong password (min 10 chars) are required.';
        } else {
            try {
                $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $dbHost, $dbPort, $dbName);
                $pdo = new PDO($dsn, $dbUser, $dbPass, [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci, time_zone = '+00:00'",
                ]);

                // Run schema.sql and 001_defaults.sql
                $schemaSql = (string) file_get_contents($privatePath . '/database/schema.sql');
                foreach (splitSql($schemaSql) as $stmt) {
                    $pdo->exec($stmt);
                }
                $seedFile = $privatePath . '/database/seeds/001_defaults.sql';
                if (is_file($seedFile)) {
                    $seedSql = (string) file_get_contents($seedFile);
                    foreach (splitSql($seedSql) as $stmt) {
                        $pdo->exec($stmt);
                    }
                }
                $pdo->prepare('INSERT IGNORE INTO migrations (filename) VALUES (?)')->execute(['001_initial_schema.sql']);

                // Create super admin interactively (never hardcoded password)
                $hash = defined('PASSWORD_ARGON2ID')
                    ? password_hash($adminPass, PASSWORD_ARGON2ID)
                    : password_hash($adminPass, PASSWORD_BCRYPT, ['cost' => 12]);
                $adminId = 'usr_admin_' . bin2hex(random_bytes(5));
                $now = gmdate('Y-m-d H:i:s');
                $stmtAdmin = $pdo->prepare(
                    'INSERT INTO users (id, name, email, phone, password_hash, role, role_id, status, email_verified_at,
                                        plan_id, api_ip_allow_list_json, limits_override_json, tags_json, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role), role_id = VALUES(role_id)'
                );
                $stmtAdmin->execute([
                    $adminId, $adminName, $adminEmail, $adminPhone, $hash,
                    'super_admin', 'role_super_admin', 'active', $now, 'plan_business',
                    '[]', '{}', '["founder"]', $now,
                ]);

                // Ensure system brand exists for Platform Gateway
                $existingAdmin = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
                $existingAdmin->execute([$adminEmail]);
                $ownerId = (string) $existingAdmin->fetchColumn();
                $sysBrandExists = $pdo->query('SELECT COUNT(*) FROM brands WHERE is_system = 1')->fetchColumn();
                if ((int) $sysBrandExists === 0) {
                    $sysKey = 'pn_sys_' . bin2hex(random_bytes(16));
                    $pdo->prepare(
                        'INSERT INTO brands (id, user_id, name, webhook_secret, payment_timeout_minutes, theme_color, brand_key, brand_key_hash, is_system, active, created_at)
                         VALUES (?, ?, ?, ?, 15, ?, ?, ?, 1, 1, ?)'
                    )->execute(['br_system', $ownerId, 'PayNest Platform', 'whsec_' . bin2hex(random_bytes(16)), '#2563eb', $sysKey, hash('sha256', $sysKey), $now]);
                }

                // Ensure storage folders
                foreach (['storage', 'storage/logs', 'storage/backups', 'storage/uploads', 'storage/cache', 'storage/private_apks'] as $sub) {
                    $dir = $privatePath . '/' . $sub;
                    if (!is_dir($dir)) {
                        @mkdir($dir, 0750, true);
                    }
                }

                // Write .env with cryptographically random secrets
                $appKey = bin2hex(random_bytes(32));
                $jwtSecret = bin2hex(random_bytes(32));
                $cronTokenGenerated = bin2hex(random_bytes(24));
                $host = (string) (parse_url($appUrl, PHP_URL_HOST) ?: '');
                $envContent = implode("\n", [
                    'APP_ENV=production',
                    'APP_DEBUG=false',
                    'APP_URL=' . $appUrl,
                    'APP_TIMEZONE=Asia/Dhaka',
                    'APP_KEY=' . $appKey,
                    'JWT_SECRET=' . $jwtSecret,
                    'CRON_TOKEN=' . $cronTokenGenerated,
                    '',
                    'DB_HOST=' . $dbHost,
                    'DB_PORT=' . $dbPort,
                    'DB_NAME=' . $dbName,
                    'DB_USER=' . $dbUser,
                    'DB_PASS="' . str_replace('"', '\\"', $dbPass) . '"',
                    '',
                    'MAIL_HOST=',
                    'MAIL_PORT=587',
                    'MAIL_USER=',
                    'MAIL_PASS=',
                    'MAIL_ENCRYPTION=tls',
                    'MAIL_FROM=no-reply@' . ($host ?: 'payment.hanifyt.shop'),
                    'MAIL_FROM_NAME=PayNest',
                    '',
                    'COOKIE_DOMAIN=' . $host,
                    'CORS_ALLOWED_ORIGINS=' . $appUrl,
                    'LOG_LEVEL=warning',
                    'LOG_RETENTION_DAYS=30',
                    'BACKUP_RETENTION_DAYS=14',
                    '',
                ]);
                file_put_contents($privatePath . '/.env', $envContent, LOCK_EX);
                @chmod($privatePath . '/.env', 0600);

                // Write public/api/.path.php
                $apiDir = dirname(__DIR__) . '/api';
                if (!is_dir($apiDir)) {
                    @mkdir($apiDir, 0755, true);
                }
                $pathPhp = "<?php\nreturn " . var_export($privatePath, true) . ";\n";
                file_put_contents($apiDir . '/.path.php', $pathPhp, LOCK_EX);

                // Write installed.lock
                file_put_contents($privatePath . '/storage/installed.lock', $now . "\n", LOCK_EX);
                $success = true;
                $alreadyInstalled = true;
            } catch (Throwable $e) {
                $error = 'Installation failed: ' . $e->getMessage();
            }
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PayNest cPanel Installer</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;}
  .card{max-width:720px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;box-shadow:0 4px 20px rgba(15,23,42,.05);}
  h1{margin:0 0 6px;font-size:24px;} .muted{color:#64748b;font-size:14px;margin-bottom:20px;}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;} .full{grid-column:1 / -1;}
  label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:5px;}
  input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;}
  .btn{background:#2563eb;color:#fff;border:0;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;}
  .btn-danger{background:#dc2626;}
  .alert{padding:12px 14px;border-radius:10px;margin-bottom:16px;font-size:14px;}
  .err{background:#fef2f2;color:#991b1b;border:1px solid #fecaca;}
  .ok{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;}
  .warn{background:#fffbeb;color:#92400e;border:1px solid #fde68a;}
  .checks{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 20px;}
  .chip{padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600;}
  .chip.pass{background:#dcfce7;color:#166534;} .chip.fail{background:#fee2e2;color:#991b1b;}
  code{background:#f1f5f9;padding:2px 6px;border-radius:4px;font-size:12px;}
</style>
</head>
<body>
<div class="card">
  <h1>PayNest Installer</h1>
  <p class="muted">cPanel PHP 8.1+ &amp; MySQL setup wizard</p>

  <?php if ($deleteMessage !== ''): ?>
    <div class="alert err"><?= h($deleteMessage) ?></div>
  <?php endif; ?>

  <?php if ($success): ?>
    <div class="alert ok">
      <strong>Installation complete!</strong> Database tables, defaults, super admin, and <code>.env</code> secrets have been created.
    </div>
    <div class="alert warn">
      <strong>Important:</strong> Delete the <code>/install</code> folder immediately so no one can access this wizard again.<br>
      Your cPanel cron token (save this for Session 2 <code>cron.php</code>): <code><?= h($cronTokenGenerated) ?></code>
    </div>
    <form method="post" onsubmit="return confirm('Delete /install folder permanently?');">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
      <input type="hidden" name="action" value="delete_installer">
      <button type="submit" class="btn btn-danger">Delete /install folder now</button>
    </form>
  <?php elseif ($alreadyInstalled): ?>
    <div class="alert warn">
      <strong>PayNest is already installed.</strong> Lock file detected at <code><?= h(basename($installedLockPath)) ?></code>.<br>
      For security, this installer refuses to re-run. Please delete the <code>/install</code> directory.
    </div>
    <form method="post" onsubmit="return confirm('Delete /install folder permanently?');">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
      <input type="hidden" name="action" value="delete_installer">
      <button type="submit" class="btn btn-danger">Delete /install folder</button>
    </form>
  <?php else: ?>
    <?php if ($error !== ''): ?>
      <div class="alert err"><?= h($error) ?></div>
    <?php endif; ?>

    <div class="checks">
      <span class="chip <?= $phpOk ? 'pass' : 'fail' ?>">PHP <?= h(PHP_VERSION) ?></span>
      <span class="chip <?= $modRewrite ? 'pass' : 'fail' ?>">mod_rewrite</span>
      <?php foreach ($extStatus as $ext => $ok): ?>
        <span class="chip <?= $ok ? 'pass' : 'fail' ?>"><?= h($ext) ?></span>
      <?php endforeach; ?>
    </div>

    <form method="post" class="grid">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
      <input type="hidden" name="action" value="install">

      <div class="full">
        <label>Private Backend Folder Path (outside public_html)</label>
        <input name="private_path" value="<?= h($defaultPrivate) ?>" required>
      </div>
      <div class="full">
        <label>Application URL</label>
        <input name="app_url" value="https://payment.hanifyt.shop" required>
      </div>
      <div>
        <label>MySQL Host</label>
        <input name="db_host" value="localhost" required>
      </div>
      <div>
        <label>MySQL Port</label>
        <input name="db_port" value="3306" required>
      </div>
      <div>
        <label>Database Name</label>
        <input name="db_name" placeholder="cpaneluser_paynest" required>
      </div>
      <div>
        <label>Database User</label>
        <input name="db_user" placeholder="cpaneluser_dbuser" required>
      </div>
      <div class="full">
        <label>Database Password</label>
        <input type="password" name="db_pass" autocomplete="new-password">
      </div>
      <div>
        <label>Super Admin Name</label>
        <input name="admin_name" placeholder="Site Owner" required>
      </div>
      <div>
        <label>Super Admin Phone</label>
        <input name="admin_phone" placeholder="01712345678" required>
      </div>
      <div>
        <label>Super Admin Email</label>
        <input type="email" name="admin_email" placeholder="owner@hanifyt.shop" required>
      </div>
      <div>
        <label>Super Admin Password (min 10 chars)</label>
        <input type="password" name="admin_password" minlength="10" required autocomplete="new-password">
      </div>
      <div class="full" style="margin-top:8px;">
        <button type="submit" class="btn">Install PayNest</button>
      </div>
    </form>
  <?php endif; ?>
</div>
</body>
</html>
