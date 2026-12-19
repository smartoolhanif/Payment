<?php
declare(strict_types=1);

use App\Core\Env;

return [
    'host' => Env::get('MAIL_HOST', ''),
    'port' => (int) Env::get('MAIL_PORT', '587'),
    'user' => Env::get('MAIL_USER', ''),
    'pass' => Env::get('MAIL_PASS', ''),
    'encryption' => Env::get('MAIL_ENCRYPTION', 'tls'),
    'from' => Env::get('MAIL_FROM', 'no-reply@payment.hanifyt.shop'),
    'from_name' => Env::get('MAIL_FROM_NAME', 'PayNest'),
];
