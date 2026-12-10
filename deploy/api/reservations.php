<?php
// GET    ?q=&status=&date=&page=&per_page=   drivers see their own, admin sees all
// POST   { vehicle_id, slot_id, start_time, end_time }        driver books a slot
// PUT    ?id=  { status }                                     cancel / check in / complete
// PUT    ?id=  { vehicle_id, slot_id, start_time, end_time }  reschedule
// DELETE ?id=                                                 admin, finished records only
//
// Booking rules (checked here, not only in React):
//  1. No two active bookings ('reserved' or 'checked_in') on the same slot may overlap.
//     Back-to-back is fine: a booking ending 11:00 and one starting 11:00 do not overlap.
//  2. The same vehicle cannot be booked in two slots at the same time.
//  3. Start must be in the future; length is 15 minutes up to the admin's maximum.
//  4. A booking not checked in by start + grace minutes becomes 'expired' (no-show).
require __DIR__ . '/helpers.php';

const STATUSES = ['reserved', 'checked_in', 'completed', 'cancelled', 'expired'];
const ACTIVE = "('reserved','checked_in')";

$select = 'r.id, r.user_id, r.vehicle_id, r.slot_id, r.start_time, r.end_time, r.status, r.total_fee, r.created_at,
           s.slot_code, s.area, v.plate_number, v.vehicle_type, u.name AS driver_name';
$from = 'reservations r
         JOIN slots s ON s.id = r.slot_id
         JOIN vehicles v ON v.id = r.vehicle_id
         JOIN users u ON u.id = r.user_id';

function full_row(int $id): array
{
    global $select, $from;
    return one("SELECT $select FROM $from WHERE r.id = ?", [$id]);
}

function hours_text(int $minutes): string
{
    return $minutes % 60 === 0 ? ($minutes / 60) . ' hour' . ($minutes === 60 ? '' : 's') : "$minutes minutes";
}

// Checks a new or changed booking. Must run inside a transaction (it locks the slot row).
// Returns [vehicle_id, slot_id, start, end, fee].
function check_booking(array $b, int $ownerId, int $exceptId = 0): array
{
    $vehicleId = (int)($b['vehicle_id'] ?? 0);
    $slotId = (int)($b['slot_id'] ?? 0);
    if (!$vehicleId) fail('Choose a vehicle.');
    if (!$slotId) fail('Choose a slot.');
    $start = datetime_in($b['start_time'] ?? '', 'Start');
    $end = datetime_in($b['end_time'] ?? '', 'End');

    if (!one('SELECT id FROM vehicles WHERE id = ? AND user_id = ?', [$vehicleId, $ownerId])) {
        fail('Choose one of the driver\'s own vehicles.');
    }
    // FOR UPDATE: two people booking the same slot at the same moment wait for each other.
    $slot = one('SELECT id, slot_code, hourly_rate, status FROM slots WHERE id = ? FOR UPDATE', [$slotId]);
    if (!$slot) fail('Slot not found.', 404);
    if ($slot['status'] !== 'available') fail("Slot {$slot['slot_code']} is under maintenance.");

    if ($end <= $start) fail('End must be after start.');
    if ($start <= date('Y-m-d H:i:s')) fail('Start time must be in the future.');

    $minutes = (int)((strtotime($end) - strtotime($start)) / 60);
    $max = settings()['max_duration_minutes'];
    if ($minutes < 15) fail('A reservation must be at least 15 minutes.');
    if ($minutes > $max) fail('The longest reservation allowed is ' . hours_text($max) . '.');

    $clash = one("SELECT id FROM reservations WHERE slot_id = ? AND id <> ? AND status IN " . ACTIVE . "
                  AND ? < end_time AND ? > start_time LIMIT 1", [$slotId, $exceptId, $start, $end]);
    if ($clash) fail("Slot {$slot['slot_code']} is already reserved for part of that time. Pick another slot or time.", 409);

    $busyCar = one("SELECT id FROM reservations WHERE vehicle_id = ? AND id <> ? AND status IN " . ACTIVE . "
                    AND ? < end_time AND ? > start_time LIMIT 1", [$vehicleId, $exceptId, $start, $end]);
    if ($busyCar) fail('This vehicle already has a reservation at that time.', 409);

    $fee = round((float)$slot['hourly_rate'] * $minutes / 60, 2);
    return [$vehicleId, $slotId, $start, $end, $fee];
}

$user = require_login();
expire_no_shows();

switch (method()) {
    case 'GET':
        $where = [];
        $params = [];
        if (!is_admin($user)) { $where[] = 'r.user_id = ?'; $params[] = $user['id']; }
        search($where, $params, ['v.plate_number', 's.slot_code', 'u.name']);
        if (in_array($_GET['status'] ?? '', STATUSES, true)) { $where[] = 'r.status = ?'; $params[] = $_GET['status']; }
        $date = $_GET['date'] ?? '';
        if ($date !== '') {
            $d = DateTime::createFromFormat('!Y-m-d', $date);
            if (!$d || $d->format('Y-m-d') !== $date) fail('Date is not valid.');
            $where[] = 'DATE(r.start_time) = ?';
            $params[] = $date;
        }
        paged($select, $from, $where, $params, 'r.start_time DESC, r.id DESC');

    case 'POST':
        if (is_admin($user)) fail('Only drivers book slots.', 403);
        db()->beginTransaction();
        $row = check_booking(body(), $user['id']);
        run("INSERT INTO reservations (vehicle_id, slot_id, start_time, end_time, total_fee, user_id, status)
             VALUES (?, ?, ?, ?, ?, ?, 'reserved')", [...$row, $user['id']]);
        $id = (int)db()->lastInsertId();
        db()->commit();
        respond(full_row($id), 201);

    case 'PUT':
        $id = id_param();
        $res = one('SELECT id, user_id, status, start_time, end_time FROM reservations WHERE id = ?', [$id]);
        if (!$res || (!is_admin($user) && (int)$res['user_id'] !== $user['id'])) fail('Reservation not found.', 404);

        $b = body();
        $now = date('Y-m-d H:i:s');
        $started = $res['start_time'] <= $now;

        // ---- status change
        if (isset($b['status'])) {
            $to = $b['status'];
            $from_ = $res['status'];

            if ($to === 'cancelled') {
                if ($from_ !== 'reserved') fail('Only a reserved booking can be cancelled.');
                if (!is_admin($user) && $started) fail('This booking has already started, so it can no longer be cancelled.');
            } elseif ($to === 'checked_in') {
                if (!is_admin($user)) fail('Only the admin checks cars in.', 403);
                if ($from_ !== 'reserved') fail('Only a reserved booking can be checked in.');
                if (strtotime($res['start_time']) - time() > 30 * 60) fail('Too early: check-in opens 30 minutes before the start time.');
                if ($res['end_time'] <= $now) fail('This booking has already ended.');
            } elseif ($to === 'completed') {
                if (!is_admin($user)) fail('Only the admin marks a car as done parking.', 403);
                if ($from_ !== 'checked_in') fail('Only a checked-in car can be marked done.');
            } else {
                fail('That status change is not allowed.');
            }

            run('UPDATE reservations SET status = ? WHERE id = ?', [$to, $id]);
            respond(full_row($id));
        }

        // ---- reschedule
        if ($res['status'] !== 'reserved') fail('Only a reserved booking can be rescheduled.');
        if (!is_admin($user) && $started) fail('This booking has already started, so it can no longer be changed.');

        db()->beginTransaction();
        $row = check_booking($b, (int)$res['user_id'], $id);
        run('UPDATE reservations SET vehicle_id = ?, slot_id = ?, start_time = ?, end_time = ?, total_fee = ? WHERE id = ?', [...$row, $id]);
        db()->commit();
        respond(full_row($id));

    case 'DELETE':
        if (!is_admin($user)) fail('Only the admin can delete reservation records.', 403);
        $id = id_param();
        $res = one('SELECT status FROM reservations WHERE id = ?', [$id]);
        if (!$res) fail('Reservation not found.', 404);
        if (in_array($res['status'], ['reserved', 'checked_in'], true)) {
            fail('This reservation is still active. Cancel or complete it first.', 409);
        }
        run('DELETE FROM reservations WHERE id = ?', [$id]);
        respond(['ok' => true]);
}
fail('Method not allowed.', 405);
