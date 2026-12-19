<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;

final class AdminAppReleaseController
{
    public static function index(Request $req): void
    {
        $rows = Db::fetchAll('SELECT * FROM app_releases ORDER BY track ASC, version_code DESC, released_at DESC');
        foreach ($rows as &$r) {
            $r['mandatory'] = (bool) $r['mandatory'];
            $r['released_at'] = Db::toIso((string) $r['released_at']);
            $r['created_at'] = Db::toIso((string) $r['created_at']);
        }
        Response::json(['releases' => $rows]);
    }

    public static function store(Request $req): void
    {
        $admin = $req->attributes['user'];
        $track = Validator::enum($req->input('track', 'user'), ['user', 'admin']) ?? 'user';
        $version = Validator::string($req->input('version'), 1, 32);
        $versionCode = max(1, (int) $req->input('version_code', 1));
        $filename = basename((string) $req->input('filename', "paynest-{$track}-v{$version}.apk"));
        if ($version === null) {
            Response::error('VALIDATION_ERROR', 'Version string is required.', 422);
            return;
        }
        $downloadUrl = $track === 'user'
            ? (string) $req->input('download_url', '/downloads/' . $filename)
            : '/api/v1/admin/app/download';

        $id = Crypto::id('rel');
        Db::execute(
            'INSERT INTO app_releases (id, track, version, version_code, min_version, min_supported_version_code,
                                       size_bytes, size_label, sha256, filename, released_at, changelog, mandatory, download_url, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [
                $id, $track, $version, $versionCode,
                (string) $req->input('min_version', '1.0.0'),
                max(1, (int) $req->input('min_supported_version_code', 1)),
                max(0, (int) $req->input('size_bytes', 0)),
                (string) $req->input('size_label', ''),
                strtolower(substr((string) $req->input('sha256', ''), 0, 64)),
                $filename, Db::nowUtc(), (string) $req->input('changelog', ''),
                (int) ((bool) $req->input('mandatory', false)),
                $downloadUrl, Db::nowUtc(),
            ]
        );
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'release.published', "{$track}:{$version}", null, null, $req);
        Response::json(['release' => Db::fetchOne('SELECT * FROM app_releases WHERE id = ?', [$id])], 201);
    }

    public static function destroy(Request $req): void
    {
        Db::execute('DELETE FROM app_releases WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    /**
     * Private authenticated Admin APK stream (requires app.download_admin permission).
     * Files live OUTSIDE public_html at backend/storage/private_apks/.
     */
    public static function downloadAdminApk(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = trim((string) $req->queryParam('id', ''));
        $release = $id !== ''
            ? Db::fetchOne('SELECT * FROM app_releases WHERE id = ? AND track = ?', [$id, 'admin'])
            : Db::fetchOne('SELECT * FROM app_releases WHERE track = ? ORDER BY version_code DESC, released_at DESC LIMIT 1', ['admin']);

        if ($release === null || empty($release['filename'])) {
            Response::error('NOT_FOUND', 'No admin APK release found.', 404);
            return;
        }
        $safeName = basename((string) $release['filename']);
        $dir = realpath(PAYNEST_BASE_PATH . '/storage/private_apks');
        $fullPath = $dir !== false ? realpath($dir . '/' . $safeName) : false;

        if ($dir === false || $fullPath === false || !str_starts_with($fullPath, $dir) || !is_file($fullPath)) {
            Response::error('FILE_MISSING', 'Admin APK binary is not uploaded to private storage yet.', 404);
            return;
        }

        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'app.admin_apk_downloaded', $safeName, null, null, $req);
        header('Content-Type: application/vnd.android.package-archive');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        header('Content-Length: ' . filesize($fullPath));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, no-store');
        readfile($fullPath);
    }
}
