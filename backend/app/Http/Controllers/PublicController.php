<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Db;
use App\Core\Request;
use App\Core\Response;

final class PublicController
{
    public static function health(Request $req): void
    {
        $dbOk = false;
        try {
            $dbOk = Db::fetchValue('SELECT 1') !== null;
        } catch (\Throwable) {
            $dbOk = false;
        }
        Response::json([
            'status' => $dbOk ? 'ok' : 'degraded',
            'time' => Db::toIso(Db::nowUtc()),
        ], $dbOk ? 200 : 503);
    }

    public static function plans(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT id, slug, name_bn, name_en, description, price_bdt, price_usd, billing_cycle, duration_days,
                    trial_days, grace_period_days, max_brands, max_devices, max_wallets, max_monthly_payments,
                    max_payment_links, api_rpm, webhook_retries, sms_retention_days, remove_branding, custom_logo,
                    priority_support, binance_tab, multi_device_failover, custom_domain, advanced_analytics,
                    badge_text, color, popular, features_json, sort_order
             FROM plans
             WHERE active = 1 AND archived = 0 AND visibility = ?
             ORDER BY sort_order ASC, price_bdt ASC',
            ['public']
        );
        $plans = array_map(static function (array $p): array {
            $p['price_bdt'] = (float) $p['price_bdt'];
            $p['price_usd'] = (float) $p['price_usd'];
            $p['features'] = Db::decodeJson((string) ($p['features_json'] ?? '[]'));
            unset($p['features_json']);
            foreach (['remove_branding', 'custom_logo', 'priority_support', 'binance_tab', 'multi_device_failover', 'custom_domain', 'advanced_analytics', 'popular'] as $boolCol) {
                $p[$boolCol] = (bool) $p[$boolCol];
            }
            return $p;
        }, $rows);
        Response::json(['plans' => $plans]);
    }

    public static function settings(Request $req): void
    {
        $row = Db::fetchOne('SELECT value_json FROM settings WHERE setting_key = ?', ['site']);
        $site = $row !== null ? Db::decodeJson((string) $row['value_json']) : [];
        $now = Db::nowUtc();
        $announcements = Db::fetchAll(
            'SELECT id, title, message, placement, audience, tone, link_url, dismissible
             FROM announcements
             WHERE active = 1 AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at >= ?)
             ORDER BY created_at DESC LIMIT 5',
            [$now, $now]
        );
        $faqs = Db::fetchAll('SELECT id, question_bn, question_en, answer_bn, answer_en, sort_order FROM faqs ORDER BY sort_order ASC');
        $testimonials = Db::fetchAll('SELECT id, author_name, role_company, quote_en, quote_bn, rating FROM testimonials WHERE visible = 1 ORDER BY sort_order ASC');

        Response::json([
            'site' => $site,
            'announcements' => $announcements,
            'faqs' => $faqs,
            'testimonials' => $testimonials,
        ]);
    }

    public static function appRelease(Request $req): void
    {
        $track = strtolower((string) $req->queryParam('track', 'user'));
        // Admin APK metadata & download are strictly private (authenticated admin endpoint in Session 2).
        if ($track !== 'user') {
            $track = 'user';
        }
        $release = Db::fetchOne(
            'SELECT id, track, version, version_code, min_version, min_supported_version_code, size_bytes, size_label,
                    sha256, filename, released_at, changelog, mandatory, download_url
             FROM app_releases
             WHERE track = ?
             ORDER BY version_code DESC, released_at DESC
             LIMIT 1',
            [$track]
        );
        if ($release === null) {
            Response::json(['release' => null]);
            return;
        }
        $release['mandatory'] = (bool) $release['mandatory'];
        $release['released_at'] = Db::toIso((string) $release['released_at']);
        Response::json(['release' => $release]);
    }
}
