<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Db;
use App\Core\Request;
use App\Core\Response;
use App\Services\MatchingEngine;
use App\Services\SmsParser;

final class SmsController
{
    public static function index(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $status = trim((string) $req->queryParam('status', ''));
        $limit = max(1, min(150, (int) $req->queryParam('limit', 60)));

        $where = ['s.user_id = ?'];
        $params = [$userId];
        if ($status !== '' && in_array($status, ['unused', 'matched', 'ignored', 'duplicate', 'blocked'], true)) {
            $where[] = 's.status = ?';
            $params[] = $status;
        }
        $rows = Db::fetchAll(
            'SELECT s.*, d.name AS device_name
             FROM sms_messages s
             JOIN devices d ON d.id = s.device_id
             WHERE ' . implode(' AND ', $where) . '
             ORDER BY s.received_at DESC LIMIT ' . $limit,
            $params
        );
        foreach ($rows as &$r) {
            $r['amount'] = $r['amount'] !== null ? (float) $r['amount'] : null;
            $r['balance'] = $r['balance'] !== null ? (float) $r['balance'] : null;
            $r['received_at'] = Db::toIso($r['received_at']);
            $r['created_at'] = Db::toIso($r['created_at']);
        }
        Response::json(['messages' => $rows]);
    }

    public static function ignore(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $count = Db::execute(
            'UPDATE sms_messages SET status = ? WHERE id = ? AND user_id = ? AND status = ?',
            ['ignored', $req->param('id'), $userId, 'unused']
        );
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Unused SMS message not found.', 404);
            return;
        }
        Response::json(['ok' => true]);
    }

    public static function rerunMatching(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT id FROM sms_messages WHERE user_id = ? AND status = ? AND trx_id IS NOT NULL ORDER BY received_at ASC LIMIT 50',
            [$userId, 'unused']
        );
        $matched = 0;
        foreach ($rows as $r) {
            $res = MatchingEngine::autoMatchSms((string) $r['id']);
            if ($res['matched']) {
                $matched++;
            }
        }
        Response::json(['checked' => count($rows), 'matched' => $matched]);
    }

    public static function testParse(Request $req): void
    {
        $sender = (string) $req->input('sender', '');
        $body = (string) $req->input('body', '');
        $result = SmsParser::parse($sender, $body);
        Response::json(['result' => $result]);
    }

    public static function parserRules(Request $req): void
    {
        $rows = Db::fetchAll('SELECT id, method, name, sender_whitelist_json, pattern, flags, groups_json, sample_sms, version, active FROM parser_rules WHERE active = 1 ORDER BY method ASC');
        foreach ($rows as &$r) {
            $r['sender_whitelist'] = Db::decodeJson((string) ($r['sender_whitelist_json'] ?? '[]'));
            $r['groups'] = Db::decodeJson((string) ($r['groups_json'] ?? '{}'));
            unset($r['sender_whitelist_json'], $r['groups_json']);
            $r['active'] = (bool) $r['active'];
        }
        Response::json(['rules' => $rows]);
    }
}
