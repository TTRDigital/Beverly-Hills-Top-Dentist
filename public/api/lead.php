<?php
/*
 * Appointment form handler for SiteGround (the static site has no Node server).
 * Validates the request like the form does, filters spam and posts it as flat
 * JSON to the GoHighLevel inbound webhook.
 *
 * The webhook URLs live in lead-config.php (next to public_html or in this
 * folder; blocked from the web by .htaccess), returning
 *   ['webhook_urls' => ['https://...', ...]]
 * The deploy workflow writes it from the GHL_WEBHOOK_URL GitHub secret (the
 * webhooks are never in the code: the repository is public). Without it, the
 * visitor is asked to call instead and the server error log says so.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function reply(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    reply(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

// Same-site posts only.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
if ($origin !== '' && strtolower((string) parse_url($origin, PHP_URL_HOST)) !== $host) {
    reply(403, ['ok' => false, 'error' => 'Forbidden.']);
}

/* Best-effort per-IP rate limit: 10 requests per 10 minutes. */
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$bucket = sys_get_temp_dir() . '/bh-lead-' . md5($ip);
$now = time();
$recent = array_filter(
    json_decode((string) @file_get_contents($bucket), true) ?: [],
    fn($t) => is_int($t) && $now - $t < 600
);
$recent[] = $now;
@file_put_contents($bucket, json_encode(array_values($recent)), LOCK_EX);
if (count($recent) > 10) {
    reply(429, ['ok' => false, 'error' => 'Too many requests. Please call us instead.']);
}

$raw = file_get_contents('php://input', false, null, 0, 64 * 1024);
$in = json_decode((string) $raw, true);
if (!is_array($in)) {
    reply(400, ['ok' => false, 'error' => 'Invalid request.']);
}

function text(array $in, string $key, int $max): string {
    $v = $in[$key] ?? '';
    if (!is_string($v)) return '';
    return mb_substr(trim($v), 0, $max);
}

// Keep in sync with components/forms/AppointmentForm.tsx.
$lead = [
    'full_name' => text($in, 'full_name', 120),
    'email' => text($in, 'email', 200),
    'phone' => text($in, 'phone', 40),
    'comment' => text($in, 'comment', 3000),
];

$errors = [];
if (mb_strlen($lead['full_name']) < 2) $errors['full_name'] = 'Please enter your full name.';
if (!filter_var($lead['email'], FILTER_VALIDATE_EMAIL)) $errors['email'] = 'Please enter a valid email address.';
if (!preg_match('/^[0-9()#&+*\-=. ]+$/', $lead['phone']) || strlen(preg_replace('/\D/', '', $lead['phone'])) < 10) $errors['phone'] = 'Please enter a phone number with area code.';
if (($in['consent'] ?? false) !== true) $errors['consent'] = 'Please agree so we can contact you.';
if ($errors) {
    reply(422, ['ok' => false, 'error' => 'Please check the form.', 'fields' => $errors]);
}

// Spam: drop only when both signals agree (hidden field filled AND sent faster
// than a person can type). One signal alone can be autofill or a fast typist,
// so that request is delivered with a "suspected-spam" tag.
$trapFilled = text($in, 'website_url', 200) !== '';
$elapsed = is_int($in['elapsed_ms'] ?? null) ? $in['elapsed_ms'] : null;
$tooFast = $elapsed !== null && $elapsed < 2500; // MIN_FILL_MS in lib/lead-options.ts
if ($trapFilled && $tooFast) {
    // It could still be a person, so the answer is an error, never ok: a second press goes through.
    reply(400, ['ok' => false, 'error' => 'Not sent. Please try again, or call us instead.']);
}
$spamCheck = $trapFilled ? 'suspect: hidden field filled' : ($tooFast ? "suspect: sent in {$elapsed} ms" : 'ok');

// Settings
$config = [];
foreach ([dirname(__DIR__, 2) . '/lead-config.php', __DIR__ . '/lead-config.php'] as $file) {
    if (is_file($file)) {
        $config = (array) include $file;
        break;
    }
}
// Every lead goes to each webhook listed (webhook_urls, or a comma-separated webhook_url); see lib/ghl.ts.
$list = $config['webhook_urls'] ?? preg_split('/[\s,]+/', (string) ($config['webhook_url'] ?? ''));
$webhooks = [];
foreach ((array) $list as $url) {
    $url = trim((string) $url, " \t\n\r\0\x0B\"'");
    // https only; plain http is allowed for a local test webhook (localhost).
    if (preg_match('#^https://#', $url) || preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?/#', $url)) $webhooks[] = $url;
    elseif ($url !== '') error_log('[lead] Skipped a webhook URL that is not https. Check lead-config.php.');
}
$webhooks = array_values(array_unique($webhooks));
if (!$webhooks) {
    error_log('[lead] No GoHighLevel webhook configured (lead-config.php, from the GHL_WEBHOOK_URL secret): request NOT sent, the visitor was asked to call.');
    reply(503, ['ok' => false, 'error' => 'The form is not connected yet. Please call us instead.']);
}

/** E.164 for US numbers. */
$digits = preg_replace('/\D/', '', $lead['phone']);
if (strlen($digits) === 10) $phone = '+1' . $digits;
elseif (strlen($digits) === 11 && $digits[0] === '1') $phone = '+' . $digits;
else $phone = (str_starts_with($lead['phone'], '+') ? '+' : '') . $digits;

$parts = preg_split('/\s+/', $lead['full_name']);
$tags = ['website-lead', 'appointment-request'];
if ($spamCheck !== 'ok') $tags[] = 'suspected-spam';

$payload = [
    'source' => 'Website appointment form',
    'submitted_at' => gmdate('c'),
    'name' => $lead['full_name'],
    'first_name' => $parts[0],
    'last_name' => implode(' ', array_slice($parts, 1)),
    'email' => $lead['email'],
    'phone' => $phone,
    'phone_raw' => $lead['phone'],
    'message' => $lead['comment'],
    'consent' => true,
    'tags' => $tags,
    'spam_check' => $spamCheck,
];
foreach (['page_url', 'landing_page', 'referrer', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'] as $key) {
    $payload[$key] = text($in, $key, 1000);
}

// Each webhook gets one retry for rate limits, server errors and network failures.
// The lead is saved when at least one webhook accepts it.
$body = json_encode($payload);
$delivered = false;
foreach ($webhooks as $webhook) {
    for ($attempt = 0; $attempt < 2; $attempt++) {
        $ch = curl_init($webhook);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
        ]);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($status >= 200 && $status < 300) {
            $delivered = true;
            break;
        }
        error_log('[lead] GoHighLevel webhook ' . substr($webhook, -20) . " answered {$status}: " . substr((string) $res, 0, 300));
        if ($status !== 0 && $status !== 429 && $status < 500) break;
        usleep(600000);
    }
}
if ($delivered) {
    reply(200, ['ok' => true, 'delivered' => true]);
}

// Nothing saved the request: tell the visitor so they can call instead.
reply(502, ['ok' => false, 'error' => 'We could not send your request. Please call us instead.']);
