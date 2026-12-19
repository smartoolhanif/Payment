<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}
require_once dirname(__DIR__) . '/bootstrap.php';

use App\Core\Db;

$pdo = Db::pdo();
$schemaFile = dirname(__DIR__) . '/database/schema.sql';
$tableCount = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()")->fetchColumn();

if ($tableCount === 0 && is_file($schemaFile)) {
    echo "Applying schema.sql...\n";
    $sql = (string) file_get_contents($schemaFile);
    $sql = preg_replace('/^\s*--.*$/m', '', $sql) ?? $sql;
    foreach (explode(';', $sql) as $stmt) {
        $stmt = trim($stmt);
        if ($stmt !== '') {
            $pdo->exec($stmt);
        }
    }
}

$applied = $pdo->query('SELECT filename FROM migrations')->fetchAll(\PDO::FETCH_COLUMN);
$files = glob(dirname(__DIR__) . '/database/migrations/*.sql') ?: [];
sort($files);

foreach ($files as $file) {
    $name = basename($file);
    if (in_array($name, $applied, true)) {
        echo "Skip (already applied): {$name}\n";
        continue;
    }
    echo "Migrating: {$name}\n";
    $sql = (string) file_get_contents($file);
    $sql = preg_replace('/^\s*--.*$/m', '', $sql) ?? $sql;
    foreach (explode(';', $sql) as $stmt) {
        $stmt = trim($stmt);
        if ($stmt !== '') {
            $pdo->exec($stmt);
        }
    }
    $pdo->prepare('INSERT IGNORE INTO migrations (filename) VALUES (?)')->execute([$name]);
}
echo "Migrations complete.\n";
