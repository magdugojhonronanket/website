<?php
// GET    ?q=&status=&page=&per_page=          list slots (any logged-in user)
// GET    ?start=...&end=...                   only slots FREE for that whole time window
// POST   { slot_code, area, hourly_rate, status }           admin
// PUT    ?id=  same body                                    admin
// DELETE ?id=                                               admin
require __DIR__ . '/helpers.php';

function slot_input(int $exceptId = 0): array
{
    $b = body();
    $code = strtoupper(text($b, 'slot_code', 'Slot code', 10));
    if (!preg_match('/^[A-Z0-9-]+$/', $code)) fail('Slot code can only have letters, numbers and dashes (example: A-01).');
    $area = text($b, 'area', 'Area', 50);
    $rate = filter_var($b['hourly_rate'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($rate === false || $rate < 0 || $rate > 9999) fail('Rate per hour must be between 0 and 9999.');
    $status = $b['status'] ?? 'available';
    if (!in_array($status, ['available', 'maintenance'], true)) fail('Status must be available or maintenance.');
    if (one('SELECT id FROM slots WHERE slot_code = ? AND id <> ?', [$code, $exceptId])) fail("Slot $code already exists.", 409);
    return [$code, $area, round($rate, 2), $status];
}

$select = 's.id, s.slot_code, s.area, s.hourly_rate, s.status';

switch (method()) {
    case 'GET':
        require_login();
        $where = [];
        $params = [];
        search($where, $params, ['s.slot_code', 's.area']);

        if (!empty($_GET['start']) && !empty($_GET['end'])) {
            expire_no_shows();
            $start = datetime_in($_GET['start'], 'Start');
            $end = datetime_in($_GET['end'], 'End');
            if ($end <= $start) fail('End must be after start.');
            $where[] = "s.status = 'available'";
            $where[] = "NOT EXISTS (SELECT 1 FROM reservations r WHERE r.slot_id = s.id
                          AND r.status IN ('reserved','checked_in') AND ? < r.end_time AND ? > r.start_time)";
            array_push($params, $start, $end);
        } elseif (in_array($_GET['status'] ?? '', ['available', 'maintenance'], true)) {
            $where[] = 's.status = ?';
            $params[] = $_GET['status'];
        }
        paged($select, 'slots s', $where, $params, 's.slot_code');

    case 'POST':
        require_admin();
        run('INSERT INTO slots (slot_code, area, hourly_rate, status) VALUES (?, ?, ?, ?)', slot_input());
        respond(one("SELECT $select FROM slots s WHERE s.id = ?", [db()->lastInsertId()]), 201);

    case 'PUT':
        require_admin();
        $id = id_param();
        if (!one('SELECT id FROM slots WHERE id = ?', [$id])) fail('Slot not found.', 404);
        run('UPDATE slots SET slot_code = ?, area = ?, hourly_rate = ?, status = ? WHERE id = ?', [...slot_input($id), $id]);
        respond(one("SELECT $select FROM slots s WHERE s.id = ?", [$id]));

    case 'DELETE':
        require_admin();
        $id = id_param();
        if (!one('SELECT id FROM slots WHERE id = ?', [$id])) fail('Slot not found.', 404);
        if (one("SELECT id FROM reservations WHERE slot_id = ? AND status = 'checked_in'", [$id])) {
            fail('A car is parked in this slot. Mark it done parking first.', 409);
        }
        run('DELETE FROM slots WHERE id = ?', [$id]);
        respond(['ok' => true]);
}
fail('Method not allowed.', 405);
