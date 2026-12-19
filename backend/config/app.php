<?php
declare(strict_types=1);

use App\Core\Env;

return [
    'env' => Env::get('APP_ENV', 'production'),
    'debug' => Env::bool('APP_DEBUG', false),
    'url' => rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/'),
    'timezone' => Env::get('APP_TIMEZONE', 'Asia/Dhaka'),
    'app_key' => Env::get('APP_KEY', ''),
    'jwt_secret' => Env::get('JWT_SECRET', ''),
    'cron_token' => Env::get('CRON_TOKEN', ''),
    'cookie_domain' => Env::get('COOKIE_DOMAIN', ''),
    'cors_origins' => array_filter(array_map('trim', explode(',', Env::get('CORS_ALLOWED_ORIGINS', 'https://payment.hanifyt.shop')))),
    'log_level' => Env::get('LOG_LEVEL', 'warning'),
    'log_retention_days' => (int) Env::get('LOG_RETENTION_DAYS', '30'),
    'backup_retention_days' => (int) Env::get('BACKUP_RETENTION_DAYS', '14'),
    'access_ttl' => 900,        // 15 min JWT
    'refresh_ttl' => 604800,    // 7 days refresh cookie
];
