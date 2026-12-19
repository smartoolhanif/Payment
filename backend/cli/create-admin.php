<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}
require_once dirname(__DIR__) . '/bootstrap.php';

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Validator;

$email = Validator::email((string) ($argv[1] ?? ''));
$password = (string) ($argv[2] ?? '');
$name = trim((string) ($argv[3] ?? 'Super Admin'));
$phone = trim((string) ($argv[4] ?? '01700000000'));

if ($email === null || strlen($password) < 10) {
    fwrite(STDERR, "Usage: php cli/create-admin.php <email> <password(min 10)> [name] [phone]\n");
    exit(1);
}

$now = Db::nowUtc();
$id = Crypto::id('usr_admin');
$hash = Crypto::hashPassword($password);

Db::execute(
    'INSERT INTO users (id, name, email, phone, password_hash, role, role_id, status, email_verified_at,
                        plan_id, api_ip_allow_list_json, limits_override_json, tags_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role), role_id = VALUES(role_id), status = VALUES(status)',
    [$id, $name, $email, $phone, $hash, 'super_admin', 'role_super_admin', 'active', $now, 'plan_business', '[]', '{}', '["founder"]', $now]
);

echo "Super admin ready: {$email}\n";
