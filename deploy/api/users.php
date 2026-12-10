<?php
// GET    ?q=&role=&page=&per_page=        admin
// POST   { name, username, role, password }            admin
// PUT    ?id=  admin: any user (name, username, role, password)
//              anyone: their OWN name and password (password needs current_password)
// DELETE ?id=                                          admin, not themselves
require __DIR__ . '/helpers.php';

$select = 'id, name, username, role, created_at';
$user = require_login();

switch (method()) {
    case 'GET':
        require_admin();
        $where = [];
        $params = [];
        search($where, $params, ['name', 'username']);
        if (in_array($_GET['role'] ?? '', ['driver', 'admin'], true)) { $where[] = 'role = ?'; $params[] = $_GET['role']; }
        paged($select, 'users', $where, $params, 'role, name');

    case 'POST':
        require_admin();
        $b = body();
        $name = text($b, 'name', 'Full name', 100);
        $username = trim((string)($b['username'] ?? ''));
        check_username($username);
        $role = $b['role'] ?? 'driver';
        if (!in_array($role, ['driver', 'admin'], true)) fail('Role must be driver or admin.');
        $password = (string)($b['password'] ?? '');
        check_password($password);
        if (one('SELECT id FROM users WHERE username = ?', [$username])) fail('That username is already taken.', 409);

        run('INSERT INTO users (name, username, role, password_hash) VALUES (?, ?, ?, ?)',
            [$name, $username, $role, password_hash($password, PASSWORD_DEFAULT)]);
        respond(one("SELECT $select FROM users WHERE id = ?", [db()->lastInsertId()]), 201);

    case 'PUT':
        $id = id_param();
        $self = $id === $user['id'];
        if (!$self && !is_admin($user)) fail('You can only change your own account.', 403);
        $target = one('SELECT id, name, username, role, password_hash FROM users WHERE id = ?', [$id]);
        if (!$target) fail('User not found.', 404);

        $b = body();
        $sets = [];
        $params = [];

        if (array_key_exists('name', $b)) {
            $sets[] = 'name = ?';
            $params[] = text($b, 'name', 'Full name', 100);
        }

        if (is_admin($user)) {
            if (array_key_exists('username', $b) && $b['username'] !== $target['username']) {
                $username = trim((string)$b['username']);
                check_username($username);
                if (one('SELECT id FROM users WHERE username = ? AND id <> ?', [$username, $id])) fail('That username is already taken.', 409);
                $sets[] = 'username = ?';
                $params[] = $username;
            }
            if (array_key_exists('role', $b) && $b['role'] !== $target['role']) {
                if (!in_array($b['role'], ['driver', 'admin'], true)) fail('Role must be driver or admin.');
                if ($self) fail('You cannot remove your own admin role.');
                $sets[] = 'role = ?';
                $params[] = $b['role'];
            }
        }

        $password = (string)($b['password'] ?? '');
        if ($password !== '') {
            check_password($password);
            // Changing your OWN password always needs the current one.
            if ($self && !password_verify((string)($b['current_password'] ?? ''), $target['password_hash'])) {
                fail('Your current password is wrong.');
            }
            $sets[] = 'password_hash = ?';
            $params[] = password_hash($password, PASSWORD_DEFAULT);
        }

        if ($sets) run('UPDATE users SET ' . implode(', ', $sets) . ' WHERE id = ?', [...$params, $id]);
        respond(one("SELECT $select FROM users WHERE id = ?", [$id]));

    case 'DELETE':
        require_admin();
        $id = id_param();
        if ($id === $user['id']) fail('You cannot delete your own account.');
        if (!one('SELECT id FROM users WHERE id = ?', [$id])) fail('User not found.', 404);
        run('DELETE FROM users WHERE id = ?', [$id]);
        respond(['ok' => true]);
}
fail('Method not allowed.', 405);
