<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}
$cacheDir = dirname(__DIR__) . '/storage/cache';
if (!is_dir($cacheDir)) {
    echo "Cache directory empty.\n";
    exit(0);
}
$removed = 0;
foreach (glob($cacheDir . '/*') ?: [] as $file) {
    if (is_file($file) && basename($file) !== '.htaccess') {
        @unlink($file);
        $removed++;
    }
}
echo "Cleared {$removed} cache file(s).\n";
