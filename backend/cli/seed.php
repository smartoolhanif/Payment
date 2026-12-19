<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}
require_once dirname(__DIR__) . '/bootstrap.php';

use App\Core\Db;

$pdo = Db::pdo();
$files = glob(dirname(__DIR__) . '/database/seeds/*.sql') ?: [];
sort($files);

foreach ($files as $file) {
    echo 'Seeding: ' . basename($file) . "\n";
    $sql = (string) file_get_contents($file);
    $sql = preg_replace('/^\s*--.*$/m', '', $sql) ?? $sql;
    foreach (explode(';', $sql) as $stmt) {
        $stmt = trim($stmt);
        if ($stmt !== '') {
            $pdo->exec($stmt);
        }
    }
}
echo "Seeds complete.\n";
