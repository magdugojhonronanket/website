<?php
// ============================================================
// HatidFile API settings. Change these to match YOUR database.
// Laragon default: user "root", empty password.
// On live hosting, use the database name, user and password your host gave you.
// ============================================================
const DB_HOST = '127.0.0.1';
const DB_NAME = 'hatidfile';
const DB_USER = 'root';
const DB_PASS = '';

// Philippine time, used by PHP and by MySQL NOW() (see helpers.php).
date_default_timezone_set('Asia/Manila');
