<?php

ob_start(); // mo-buffer sa stray output aron dili mo-break ang headers
// Every endpoint starts with: require __DIR__ . '/helpers.php';
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

// ---------------------------------------------------------------- CORS
// The React app can run on another site (for example Vercel) while this API
// runs on a PHP host. The browser then needs CORS headers and a cross-site cookie.
$selfHost = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '');
$origin = rtrim((string)($_SERVER['HTTP_ORIGIN'] ?? ''), '/');
$originHost = $origin !== '' ? (string)parse_url($origin, PHP_URL_HOST) : '';
$sameHost = $originHost !== '' && strcasecmp($originHost, $selfHost) === 0;
$allowed = $sameHost;
foreach (ALLOWED_ORIGINS as $o) {
    if ($origin === '') break;
    $o = rtrim($o, '/');
    if (strcasecmp($o, $origin) === 0) $allowed = true;
    // "*.example.com" allows every subdomain of example.com.
    if (str_starts_with($o, '*.')) {
        $suffix = substr($o, 1);
        if (str_ends_with(strtolower($origin), strtolower($suffix))) $allowed = true;
    }
}
if ($origin !== '' && !$allowed) {
    http_response_code(403);
    echo json_encode(['error' => 'This site is not allowed to use the API. Add it to ALLOWED_ORIGINS in api/config.php.']);
    exit;
}
if ($origin !== '') {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
}
// Preflight: the browser asks first before a JSON POST, PUT or DELETE.
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Max-Age: 86400');
    http_response_code(204);
    exit;
}

// SameSite=None is needed when the app and the API are on different sites.
// Browsers accept it only with Secure, so the API must run on HTTPS.
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || ($_SERVER['SERVER_PORT'] ?? '') === '443'
    || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
$crossSite = $origin !== '' && !$sameHost;
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $https || $crossSite,
    'httponly' => true,
    'samesite' => $crossSite ? 'None' : 'Lax',
]);
session_start();

// ---------------------------------------------------------------- responses
function respond($data, int $code = 200)
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $message, int $code = 400)
{
    respond(['error' => $message], $code);
}

// Any database error that was not caught: never show SQL to the browser.
set_exception_handler(function (Throwable $e) {
    error_log($e);
    if ($e instanceof PDOException && $e->getCode() === '23000') {
        fail('That record is already used by something else (duplicate or still linked).', 409);
    }
    fail('Server error. Please try again.', 500);
});

// ---------------------------------------------------------------- database
function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER,
            DB_PASS,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]
        );
        // MySQL NOW() uses the same clock as PHP (Asia/Manila = +08:00).
        // Inside the try, so a rejected time zone shows the friendly message below.
        $pdo->exec("SET time_zone = '" . date('P') . "'");
    } catch (PDOException $e) {
        fail('Cannot connect to the database. Check api/config.php and that MySQL is running.', 500);
    }
    return $pdo;
}

function one(string $sql, array $params = [])
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetch() ?: null;
}

function run(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

// ---------------------------------------------------------------- request
function method(): string
{
    return $_SERVER['REQUEST_METHOD'];
}

// An empty body is fine (logout, DELETE). A body that is not valid JSON is an error.
function body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) return [];
    $data = json_decode($raw, true);
    if (!is_array($data)) fail('The request body must be valid JSON.');
    return $data;
}

function id_param(): int
{
    $id = (int)($_GET['id'] ?? 0);
    if ($id < 1) fail('Missing or invalid id.');
    return $id;
}

// ---------------------------------------------------------------- login and roles
function public_user(array $u): array
{
    return ['id' => (int)$u['id'], 'name' => $u['name'], 'username' => $u['username'], 'role' => $u['role']];
}

// Reads the user fresh from the database, so a deleted user is logged out at once.
function require_login(): array
{
    $id = $_SESSION['uid'] ?? null;
    $u = $id ? one('SELECT id, name, username, role FROM users WHERE id = ?', [$id]) : null;
    if (!$u) fail('Please log in.', 401);
    return public_user($u);
}

function require_admin(): array
{
    $u = require_login();
    if ($u['role'] !== 'admin') fail('Only the admin can do this.', 403);
    return $u;
}

function is_admin(array $u): bool
{
    return $u['role'] === 'admin';
}

// ---------------------------------------------------------------- validation
function text(array $b, string $key, string $label, int $max, bool $required = true): string
{
    $raw = $b[$key] ?? '';
    if (!is_scalar($raw)) fail("$label is not valid.");   // "name": [] or {} must not become "Array"
    $v = trim((string)$raw);
    if ($required && $v === '') fail("$label is required.");
    if (preg_match_all('/./us', $v) > $max) fail("$label must be $max characters or less.");
    return $v;
}

function check_username(string $u): void
{
    if (!preg_match('/^[A-Za-z0-9._-]{3,30}$/', $u)) {
        fail('Username must be 3-30 letters, numbers, dots, dashes or underscores.');
    }
}

function check_password(string $p): void
{
    if (strlen($p) < 8) fail('Password must be at least 8 characters.');
    if (strlen($p) > 72) fail('Password must be 72 characters or less.');
}

// Accepts "2026-12-02T09:00", "2026-12-02 09:00" or "2026-12-02 09:00:00". Returns MySQL DATETIME.
function datetime_in($value, string $label): string
{
    $v = trim((string)$value);
    foreach (['Y-m-d\TH:i', 'Y-m-d\TH:i:s', 'Y-m-d H:i', 'Y-m-d H:i:s'] as $f) {
        $d = DateTime::createFromFormat('!' . $f, $v);
        if ($d && $d->format($f) === $v) return $d->format('Y-m-d H:i:s');
    }
    fail("$label is not a valid date and time.");
}

// ---------------------------------------------------------------- lists with paging
// Every list endpoint returns { data, total, page, per_page, total_pages }.
function paged(string $select, string $from, array $where, array $params, string $order)
{
    $per = max(1, min(100, (int)($_GET['per_page'] ?? 20)));
    $page = max(1, (int)($_GET['page'] ?? 1));
    $w = $where ? ' WHERE ' . implode(' AND ', $where) : '';

    $total = (int)run("SELECT COUNT(*) FROM $from $w", $params)->fetchColumn();
    $offset = ($page - 1) * $per;
    $rows = run("SELECT $select FROM $from $w ORDER BY $order LIMIT $per OFFSET $offset", $params)->fetchAll();

    respond([
        'data' => $rows,
        'total' => $total,
        'page' => $page,
        'per_page' => $per,
        'total_pages' => max(1, (int)ceil($total / $per)),
    ]);
}

// Adds "(a LIKE ? OR b LIKE ?)" for the search box.
function search(array &$where, array &$params, array $columns): void
{
    $q = trim((string)($_GET['q'] ?? ''));
    if ($q === '') return;
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $where[] = '(' . implode(' OR ', array_map(fn($c) => "$c LIKE ?", $columns)) . ')';
    foreach ($columns as $c) $params[] = $like;
}

// ---------------------------------------------------------------- booking rules
// No-show rule: a 'reserved' booking not checked in by start + grace minutes becomes 'expired'.
function expire_no_shows(): void
{
    db()->exec(
        "UPDATE reservations r JOIN settings s ON s.id = 1
         SET r.status = 'expired'
         WHERE r.status = 'reserved' AND r.start_time + INTERVAL s.grace_minutes MINUTE < NOW()"
    );
}

function settings(): array
{
    $s = one('SELECT max_duration_minutes, grace_minutes FROM settings WHERE id = 1');
    return [
        'max_duration_minutes' => (int)($s['max_duration_minutes'] ?? 240),
        'grace_minutes' => (int)($s['grace_minutes'] ?? 15),
    ];
}
