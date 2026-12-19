<?php

require_once __DIR__ . '/helpers.php';

if (method() !== 'POST') {
    header('Allow: POST');
    fail('Method not allowed.', 405);
}


// Get request body
$b = body();

$username = trim((string)($b['username'] ?? ''));
$password = (string)($b['password'] ?? '');

// Validate inputs
if ($username === '' || $password === '') {
    fail('Enter your username and password.', 400);
}

// Find user in database
$u = one(
    'SELECT id, name, username, role, password_hash
     FROM users
     WHERE username = ?',
    [$username]
);

// Verify username and password
if (!$u || !password_verify($password, $u['password_hash'])) {
    fail('Wrong username or password.', 401);
}

// Regenerate session ID
if (session_status() !== PHP_SESSION_ACTIVE) {
    fail('Session could not be started.', 500);
}

session_regenerate_id(true);

// Save logged-in user
$_SESSION['uid'] = (int) $u['id'];

// Return public user information
respond(public_user($u));