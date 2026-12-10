<?php
// GET  ->  { max_duration_minutes, grace_minutes }   (any logged-in user)
// PUT  ->  save them                                    (admin only)
require __DIR__ . '/helpers.php';

if (method() === 'GET') {
    require_login();
    respond(settings());
}

if (method() === 'PUT') {
    require_admin();
    $b = body();
    $max = filter_var($b['max_duration_minutes'] ?? null, FILTER_VALIDATE_INT);
    $grace = filter_var($b['grace_minutes'] ?? null, FILTER_VALIDATE_INT);
    if ($max === false || $max < 15 || $max > 1440) fail('Longest reservation must be between 15 and 1440 minutes.');
    if ($grace === false || $grace < 0 || $grace > 120) fail('No-show grace must be between 0 and 120 minutes.');

    run('INSERT INTO settings (id, max_duration_minutes, grace_minutes) VALUES (1, ?, ?)
         ON DUPLICATE KEY UPDATE max_duration_minutes = VALUES(max_duration_minutes), grace_minutes = VALUES(grace_minutes)',
        [$max, $grace]);
    respond(settings());
}

fail('Method not allowed.', 405);
