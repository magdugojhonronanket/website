<?php
// POST  ->  ends the session. Works even when nobody is logged in.
require __DIR__ . '/helpers.php';

$_SESSION = [];
if (ini_get('session.use_cookies')) {
    $p = session_get_cookie_params();
    setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
}
session_destroy();
respond(['ok' => true]);
