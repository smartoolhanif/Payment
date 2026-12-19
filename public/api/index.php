<?php
declare(strict_types=1);

// Locate private PHP backend directory (written by /install/index.php as .path.php).
$privatePath = null;
$pathFile = __DIR__ . '/.path.php';
if (is_file($pathFile)) {
    $configured = require $pathFile;
    if (is_string($configured) && is_dir($configured)) {
        $privatePath = rtrim($configured, '/\\');
    }
}

if ($privatePath === null) {
    $candidates = [
        dirname(__DIR__, 2) . '/paynest_private',
        dirname(__DIR__, 2) . '/backend',
    ];
    foreach ($candidates as $cand) {
        if (is_file($cand . '/bootstrap.php')) {
            $privatePath = $cand;
            break;
        }
    }
}

if ($privatePath === null || !is_file($privatePath . '/bootstrap.php')) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => ['code' => 'MISCONFIGURED', 'message' => 'Application backend path not configured. Run /install first.']]);
    exit;
}

define('PAYNEST_BASE_PATH', $privatePath);
require_once $privatePath . '/bootstrap.php';

use App\Core\Request;
use App\Core\Router;
use App\Http\Middleware\CorsMiddleware;

$req = Request::capture();
if (!CorsMiddleware::handle($req)) {
    exit;
}

$router = new Router();
$registerRoutes = require $privatePath . '/routes/api.php';
if (is_callable($registerRoutes)) {
    $registerRoutes($router);
}

$router->dispatch($req);
