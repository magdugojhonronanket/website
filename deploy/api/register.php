<?php
// POST { name, username, password }  ->  new DRIVER account, already logged in
require __DIR__ . '/helpers.php';
if (method() !== 'POST') fail('Use POST.', 405);

$b = body();
$name = text($b, 'name', 'Full name', 100);
$username = trim((string)($b['username'] ?? ''));
$password = (string)($b['password'] ?? '');
check_username($username);
check_password($password);

if (one('SELECT id FROM users WHERE username = ?', [$username])) fail('That username is already taken.', 409);

// The UNIQUE index is the real guard: two people registering the same name at once
// (after the check above) still get a clear message, not a generic server error.
try {
    run("INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, 'driver')",
        [$name, $username, password_hash($password, PASSWORD_DEFAULT)]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') fail('That username is already taken.', 409);
    throw $e;
}
$id = (int)db()->lastInsertId();

session_regenerate_id(true);
$_SESSION['uid'] = $id;
respond(['id' => $id, 'name' => $name, 'username' => $username, 'role' => 'driver'], 201);
