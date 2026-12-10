<?php
// GET  ->  { data: [ { id, slot_code, area, state, current, next } ] }
// state: free | reserved (booking running, car not here yet) | occupied (checked in) | maintenance
// Drivers only see the plate of their OWN car; the admin sees every plate and driver name.
require __DIR__ . '/helpers.php';
if (method() !== 'GET') fail('Use GET.', 405);

$user = require_login();
$admin = is_admin($user);
expire_no_shows();

$slots = run('SELECT id, slot_code, area, status FROM slots ORDER BY slot_code')->fetchAll();

// Bookings happening right now (or cars still parked).
$now = run("SELECT r.id, r.slot_id, r.user_id, r.status, r.start_time, r.end_time,
                   v.plate_number, v.vehicle_type, u.name AS driver_name
            FROM reservations r
            JOIN vehicles v ON v.id = r.vehicle_id
            JOIN users u ON u.id = r.user_id
            WHERE r.status = 'checked_in'
               OR (r.status = 'reserved' AND r.start_time <= NOW() AND r.end_time > NOW())
            ORDER BY r.status = 'checked_in' DESC, r.start_time")->fetchAll();

// The next upcoming booking per slot.
$next = run("SELECT slot_id, MIN(start_time) AS start_time FROM reservations
             WHERE status = 'reserved' AND start_time > NOW() GROUP BY slot_id")->fetchAll();

$current = [];
foreach ($now as $r) {
    if (!isset($current[$r['slot_id']])) $current[$r['slot_id']] = $r;   // checked-in car wins
}
$upcoming = array_column($next, 'start_time', 'slot_id');

$data = [];
foreach ($slots as $s) {
    $id = (int)$s['id'];
    $item = ['id' => $id, 'slot_code' => $s['slot_code'], 'area' => $s['area'], 'state' => 'free', 'current' => null, 'next' => null];

    if ($s['status'] === 'maintenance') {
        $item['state'] = 'maintenance';
    } elseif (isset($current[$id])) {
        $r = $current[$id];
        $mine = (int)$r['user_id'] === $user['id'];
        $item['state'] = $r['status'] === 'checked_in' ? 'occupied' : 'reserved';
        $item['current'] = [
            'reservation_id' => (int)$r['id'],
            'start_time' => $r['start_time'],
            'end_time' => $r['end_time'],
            'vehicle_type' => $r['vehicle_type'],
            'mine' => $mine,
            'plate_number' => ($admin || $mine) ? $r['plate_number'] : null,
            'driver_name' => $admin ? $r['driver_name'] : null,
        ];
    } elseif (isset($upcoming[$id])) {
        $item['next'] = ['start_time' => $upcoming[$id]];
    }
    $data[] = $item;
}

respond(['data' => $data]);
