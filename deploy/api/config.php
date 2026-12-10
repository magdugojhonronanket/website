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

// Domains allowed to call this API from a browser (CORS).
// Add the site that hosts the React app, for example the Vercel URL.
// Write the full origin, with no trailing slash. Same-origin calls always work.
const ALLOWED_ORIGINS = [
    'https://hatidfile.vercel.app',
    'http://localhost:5173',
];

// Philippine time, used by PHP and by MySQL NOW() (see helpers.php).
date_default_timezone_set('Asia/Manila');
