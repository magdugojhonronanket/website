<?php
// ============================================================
// HatidFile API settings. Change these to match YOUR database.
// Laragon default: user "root", empty password.
// On live hosting you can write your host's values here, or set them as
// environment variables with the same names (DB_HOST, DB_NAME, DB_USER, DB_PASS).
// ============================================================
function setting(string $name, string $fallback): string
{
    $v = getenv($name);
    return ($v === false || $v === '') ? $fallback : $v;
}

define('DB_HOST', setting('DB_HOST', '127.0.0.1'));
define('DB_NAME', setting('DB_NAME', 'hatidfile'));
define('DB_USER', setting('DB_USER', 'root'));
define('DB_PASS', setting('DB_PASS', ''));

// Domains allowed to call this API from a browser (CORS).
// Add the site that hosts the React app, for example the Vercel URL.
// Write the full origin, with no trailing slash. Same-origin calls always work.
// You can also set ALLOWED_ORIGINS="https://a.com,https://b.com" on the server.
$origins = [
    'https://hatidfile.vercel.app',
    'https://website-yyqa.ethiodeploy.app',
    // Every Vercel URL: the main site and the preview URLs of new deploys.
    '*.vercel.app',
    // An entry may start with "*." to allow every subdomain, for example
    // every preview URL that a host gives to a new deploy.
    '*.ethiodeploy.app',
    'http://localhost:5173',
];
$extra = getenv('ALLOWED_ORIGINS');
if ($extra) {
    foreach (explode(',', $extra) as $o) {
        $o = trim($o);
        if ($o !== '') $origins[] = $o;
    }
}
define('ALLOWED_ORIGINS', array_values(array_unique($origins)));

// Philippine time, used by PHP and by MySQL NOW() (see helpers.php).
date_default_timezone_set('Asia/Manila');
