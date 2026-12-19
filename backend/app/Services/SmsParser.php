<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Db;

final class SmsParser
{
    /**
     * Load active parser rules from MySQL.
     * @return array<int, array<string, mixed>>
     */
    public static function loadRules(): array
    {
        $rows = Db::fetchAll('SELECT * FROM parser_rules WHERE active = 1 ORDER BY method ASC, version DESC, id ASC');
        $rules = [];
        foreach ($rows as $row) {
            $rules[] = [
                'id' => (string) $row['id'],
                'method' => (string) $row['method'],
                'name' => (string) $row['name'],
                'sender_whitelist' => Db::decodeJson((string) ($row['sender_whitelist_json'] ?? '[]')),
                'pattern' => (string) $row['pattern'],
                'flags' => (string) ($row['flags'] ?? 'i'),
                'groups' => Db::decodeJson((string) ($row['groups_json'] ?? '{}')),
            ];
        }
        return $rules;
    }

    /**
     * Parse an incoming SMS against active rules (DB rules when $rules is null).
     *
     * @param array<int, array<string, mixed>>|null $rules
     * @return array{
     *   matched:bool,
     *   spoofed_sender:bool,
     *   rule_id:?string,
     *   rule_name:?string,
     *   method:?string,
     *   trx_id:?string,
     *   amount:?float,
     *   counterparty:?string,
     *   balance:?float,
     *   reason:?string
     * }
     */
    public static function parse(string $sender, string $body, ?array $rules = null): array
    {
        $cleanSender = strtoupper(trim($sender));
        $cleanBody = trim(preg_replace('/\s+/', ' ', $body) ?? $body);

        if ($cleanSender === '' || $cleanBody === '') {
            return self::emptyResult('Empty sender or SMS body');
        }

        $activeRules = $rules ?? self::loadRules();
        $patternMatchedButBadSender = false;

        foreach ($activeRules as $rule) {
            $pattern = (string) ($rule['pattern'] ?? '');
            if ($pattern === '') {
                continue;
            }
            $flagsRaw = (string) ($rule['flags'] ?? 'i');
            $flags = preg_replace('/[^imsxu]/i', '', $flagsRaw) ?? 'i';
            if (!str_contains($flags, 's')) {
                $flags .= 's';
            }
            $delimiter = '#';
            $regex = $delimiter . str_replace($delimiter, '\\' . $delimiter, $pattern) . $delimiter . $flags;

            $ok = @preg_match($regex, $cleanBody, $matches);
            if ($ok !== 1) {
                continue;
            }

            $whitelist = $rule['sender_whitelist'] ?? [];
            if (is_string($whitelist)) {
                $whitelist = Db::decodeJson($whitelist);
            }
            $senderAllowed = self::isSenderAllowed($cleanSender, is_array($whitelist) ? $whitelist : []);
            if (!$senderAllowed) {
                $patternMatchedButBadSender = true;
                continue;
            }

            $groups = $rule['groups'] ?? [];
            if (is_string($groups)) {
                $groups = Db::decodeJson($groups);
            }
            $g = is_array($groups) ? $groups : [];

            $trxIdx = isset($g['trx_id']) ? (int) $g['trx_id'] : 0;
            $amtIdx = isset($g['amount']) ? (int) $g['amount'] : 0;
            $cpIdx = isset($g['counterparty']) ? (int) $g['counterparty'] : 0;
            $balIdx = isset($g['balance']) ? (int) $g['balance'] : 0;

            $trxRaw = $trxIdx > 0 && isset($matches[$trxIdx]) ? trim($matches[$trxIdx]) : '';
            $amtRaw = $amtIdx > 0 && isset($matches[$amtIdx]) ? trim($matches[$amtIdx]) : '';

            $trxId = $trxRaw !== '' ? strtoupper($trxRaw) : null;
            $amount = self::parseAmount($amtRaw);
            $counterparty = $cpIdx > 0 && isset($matches[$cpIdx]) ? trim($matches[$cpIdx]) : null;
            $balance = $balIdx > 0 && isset($matches[$balIdx]) ? self::parseAmount($matches[$balIdx]) : null;

            if ($trxId === null || $amount === null || $amount <= 0.0) {
                continue;
            }

            return [
                'matched' => true,
                'spoofed_sender' => false,
                'rule_id' => (string) ($rule['id'] ?? ''),
                'rule_name' => (string) ($rule['name'] ?? ''),
                'method' => strtolower((string) ($rule['method'] ?? '')),
                'trx_id' => $trxId,
                'amount' => $amount,
                'counterparty' => $counterparty,
                'balance' => $balance,
                'reason' => null,
            ];
        }

        if ($patternMatchedButBadSender) {
            $res = self::emptyResult('Sender not in whitelist (possible spoofed SMS)');
            $res['spoofed_sender'] = true;
            return $res;
        }

        return self::emptyResult('No parser rule matched this SMS');
    }

    /** @param array<int, mixed> $whitelist */
    public static function isSenderAllowed(string $sender, array $whitelist): bool
    {
        if ($whitelist === []) {
            return true;
        }
        $norm = strtoupper(trim($sender));
        foreach ($whitelist as $allowed) {
            $a = strtoupper(trim((string) $allowed));
            if ($a !== '' && ($norm === $a || str_ends_with($norm, $a))) {
                return true;
            }
        }
        return false;
    }

    public static function parseAmount(string $raw): ?float
    {
        if ($raw === '') {
            return null;
        }
        $cleaned = str_replace([',', ' '], '', $raw);
        if (!is_numeric($cleaned)) {
            return null;
        }
        $val = round((float) $cleaned, 2);
        return is_finite($val) ? $val : null;
    }

    /** @return array<string, mixed> */
    private static function emptyResult(string $reason): array
    {
        return [
            'matched' => false,
            'spoofed_sender' => false,
            'rule_id' => null,
            'rule_name' => null,
            'method' => null,
            'trx_id' => null,
            'amount' => null,
            'counterparty' => null,
            'balance' => null,
            'reason' => $reason,
        ];
    }
}
