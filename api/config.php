
<?php
// ============================================================
// HatidFile API - AwardSpace Configuration
// ============================================================

if (defined('HATIDFILE_CONFIG_LOADED')) {
    return;
}
define('HATIDFILE_CONFIG_LOADED', true);

if (!function_exists('setting')) {
    function setting(string $name, string $fallback): string
    {
        $v = getenv($name);
        return ($v === false || $v === '') ? $fallback : $v;
    }
}

// DATABASE SETTINGS
define('DB_HOST', setting('DB_HOST', 'fdb1029.awardspace.net'));
define('DB_NAME', setting('DB_NAME', '4809167_hatidfile'));
define('DB_USER', setting('DB_USER', '4809167_hatidfile'));
define('DB_PASS', setting('DB_PASS', 'ronan@123'));

// CORS SETTINGS
$origins = [
    'https://hatidfile.vercel.app',
    'https://website-nine-beta-40.vercel.app',
    'https://hatidfile-git-main-ronan.vercel.app',
    'https://hatidfile.atwebpages.com',
    'http://localhost:5173',
];

$extra = getenv('ALLOWED_ORIGINS');

if ($extra) {
    foreach (explode(',', $extra) as $o) {
        $o = trim($o);
        if ($o !== '') {
            $origins[] = $o;
        }
    }
}

define('ALLOWED_ORIGINS', array_values(array_unique($origins)));

// PHILIPPINE TIMEZONE
date_default_timezone_set('Asia/Manila');
