<?php
// POST { username, password }  ->  the logged-in user
require __DIR__ . '/helpers.php';
if (method() !== 'POST') fail('Use POST.', 405);

$b = body();
$username = trim((string)($b['username'] ?? ''));
$password = (string)($b['password'] ?? '');
if ($username === '' || $password === '') fail('Enter your username and password.');

$u = one('SELECT id, name, username, role, password_hash FROM users WHERE username = ?', [$username]);
if (!$u || !password_verify($password, $u['password_hash'])) fail('Wrong username or password.', 401);

session_regenerate_id(true);
$_SESSION['uid'] = (int)$u['id'];
respond(public_user($u));
