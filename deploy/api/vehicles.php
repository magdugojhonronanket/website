<?php
// GET    ?q=&vehicle_type=&page=&per_page=   drivers see their own, admin sees all (read-only)
// POST   { plate_number, vehicle_type, model }  driver adds their own vehicle
// PUT    ?id=  same body                         driver, own vehicle only
// DELETE ?id=                                    driver, own vehicle only
require __DIR__ . '/helpers.php';

const TYPES = ['car', 'motorcycle', 'van'];

function vehicle_input(int $exceptId = 0): array
{
    $b = body();
    $plate = strtoupper(preg_replace('/\s+/', ' ', text($b, 'plate_number', 'Plate number', 15)));
    if (!preg_match('/^[A-Z0-9 -]{2,15}$/', $plate)) fail('Plate number can only have letters, numbers, spaces or dashes.');
    $type = $b['vehicle_type'] ?? 'car';
    if (!in_array($type, TYPES, true)) fail('Type must be car, motorcycle or van.');
    $model = text($b, 'model', 'Model', 60);
    if (one('SELECT id FROM vehicles WHERE plate_number = ? AND id <> ?', [$plate, $exceptId])) {
        fail("Plate $plate is already registered.", 409);
    }
    return [$plate, $type, $model];
}

function own_vehicle(array $user): int
{
    if (is_admin($user)) fail('Vehicles are managed by their drivers. Admin can only view them.', 403);
    $id = id_param();
    if (!one('SELECT id FROM vehicles WHERE id = ? AND user_id = ?', [$id, $user['id']])) fail('Vehicle not found.', 404);
    return $id;
}

$select = 'v.id, v.user_id, v.plate_number, v.vehicle_type, v.model, u.name AS driver_name';
$from = 'vehicles v JOIN users u ON u.id = v.user_id';
$user = require_login();

switch (method()) {
    case 'GET':
        $where = [];
        $params = [];
        if (!is_admin($user)) { $where[] = 'v.user_id = ?'; $params[] = $user['id']; }
        search($where, $params, ['v.plate_number', 'v.model', 'u.name']);
        if (in_array($_GET['vehicle_type'] ?? '', TYPES, true)) { $where[] = 'v.vehicle_type = ?'; $params[] = $_GET['vehicle_type']; }
        paged($select, $from, $where, $params, 'v.plate_number');

    case 'POST':
        if (is_admin($user)) fail('Vehicles are added by their drivers. Admin can only view them.', 403);
        run('INSERT INTO vehicles (plate_number, vehicle_type, model, user_id) VALUES (?, ?, ?, ?)', [...vehicle_input(), $user['id']]);
        respond(one("SELECT $select FROM $from WHERE v.id = ?", [db()->lastInsertId()]), 201);

    case 'PUT':
        $id = own_vehicle($user);
        run('UPDATE vehicles SET plate_number = ?, vehicle_type = ?, model = ? WHERE id = ?', [...vehicle_input($id), $id]);
        respond(one("SELECT $select FROM $from WHERE v.id = ?", [$id]));

    case 'DELETE':
        $id = own_vehicle($user);
        if (one("SELECT id FROM reservations WHERE vehicle_id = ? AND status IN ('reserved','checked_in')", [$id])) {
            fail('This vehicle has an active reservation. Cancel or finish it first.', 409);
        }
        run('DELETE FROM vehicles WHERE id = ?', [$id]);
        respond(['ok' => true]);
}
fail('Method not allowed.', 405);
