<?php
declare(strict_types=1);

namespace App\Core;

final class Mailer
{
    public static function queueTemplate(string $toEmail, string $templateKey, array $vars): bool
    {
        $tpl = Db::fetchOne('SELECT subject, html_body, text_body FROM email_templates WHERE tpl_key = ?', [$templateKey]);
        if ($tpl === null) {
            return false;
        }
        $subject = self::render((string) $tpl['subject'], $vars);
        $html = self::render((string) $tpl['html_body'], $vars);
        $text = self::render((string) $tpl['text_body'], $vars);
        return self::queueRaw($toEmail, $subject, $html, $text);
    }

    public static function queueRaw(string $toEmail, string $subject, string $htmlBody, string $textBody = ''): bool
    {
        $email = Validator::email($toEmail);
        if ($email === null) {
            return false;
        }
        Db::execute(
            'INSERT INTO email_queue (id, to_email, subject, html_body, text_body, status, next_attempt_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [Crypto::id('eml'), $email, substr($subject, 0, 255), $htmlBody, $textBody, 'pending', Db::nowUtc(), Db::nowUtc()]
        );
        return true;
    }

    /** @return array{ok:bool, error:?string} */
    public static function sendNow(string $toEmail, string $subject, string $htmlBody, string $textBody = ''): array
    {
        $cfg = Env::config('mail');
        $host = (string) ($cfg['host'] ?? '');
        $port = (int) ($cfg['port'] ?? 587);
        $user = (string) ($cfg['user'] ?? '');
        $pass = (string) ($cfg['pass'] ?? '');
        $enc = strtolower((string) ($cfg['encryption'] ?? 'tls'));
        $from = (string) ($cfg['from'] ?? 'no-reply@payment.hanifyt.shop');
        $fromName = (string) ($cfg['from_name'] ?? 'PayNest');

        if ($host === '') {
            $headers = "MIME-Version: 1.0\r\n"
                . "Content-Type: text/html; charset=UTF-8\r\n"
                . "From: {$fromName} <{$from}>\r\n";
            $ok = @mail($toEmail, $subject, $htmlBody, $headers);
            return ['ok' => $ok, 'error' => $ok ? null : 'PHP mail() failed'];
        }

        $boundary = 'bnd_' . bin2hex(random_bytes(8));
        $remote = ($enc === 'ssl' ? 'ssl://' : '') . $host . ':' . $port;
        $socket = @stream_socket_client($remote, $errno, $errstr, 15);
        if (!$socket) {
            return ['ok' => false, 'error' => "SMTP connect failed: {$errstr}"];
        }
        stream_set_timeout($socket, 15);

        try {
            self::expect($socket, '220');
            $ehloHost = parse_url(Env::get('APP_URL', 'https://payment.hanifyt.shop'), PHP_URL_HOST) ?: 'localhost';
            self::cmd($socket, "EHLO {$ehloHost}", '250');

            if ($enc === 'tls') {
                self::cmd($socket, 'STARTTLS', '220');
                if (!stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                    throw new \RuntimeException('STARTTLS handshake failed');
                }
                self::cmd($socket, "EHLO {$ehloHost}", '250');
            }

            if ($user !== '' && $pass !== '') {
                self::cmd($socket, 'AUTH LOGIN', '334');
                self::cmd($socket, base64_encode($user), '334');
                self::cmd($socket, base64_encode($pass), '235');
            }

            self::cmd($socket, "MAIL FROM:<{$from}>", '250');
            self::cmd($socket, "RCPT TO:<{$toEmail}>", '250');
            self::cmd($socket, 'DATA', '354');

            $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
            $safeText = $textBody !== '' ? $textBody : strip_tags($htmlBody);
            $msg = "From: {$fromName} <{$from}>\r\n"
                . "To: <{$toEmail}>\r\n"
                . "Subject: {$encodedSubject}\r\n"
                . "MIME-Version: 1.0\r\n"
                . "Content-Type: multipart/alternative; boundary=\"{$boundary}\"\r\n\r\n"
                . "--{$boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n{$safeText}\r\n"
                . "--{$boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n{$htmlBody}\r\n"
                . "--{$boundary}--\r\n.";

            self::cmd($socket, $msg, '250');
            fwrite($socket, "QUIT\r\n");
            fclose($socket);
            return ['ok' => true, 'error' => null];
        } catch (\Throwable $e) {
            @fclose($socket);
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    /** @param array<string, mixed> $vars */
    public static function render(string $template, array $vars): string
    {
        $out = $template;
        foreach ($vars as $k => $v) {
            $out = str_replace('{{' . $k . '}}', htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'), $out);
        }
        return $out;
    }

    /** @param resource $socket */
    private static function cmd($socket, string $command, string $expectedCode): void
    {
        fwrite($socket, $command . "\r\n");
        self::expect($socket, $expectedCode);
    }

    /** @param resource $socket */
    private static function expect($socket, string $expectedCode): void
    {
        $response = '';
        while (($line = fgets($socket, 515)) !== false) {
            $response .= $line;
            if (isset($line[3]) && $line[3] === ' ') {
                break;
            }
        }
        if (!str_starts_with($response, $expectedCode)) {
            throw new \RuntimeException('SMTP error: ' . trim(substr($response, 0, 120)));
        }
    }
}
