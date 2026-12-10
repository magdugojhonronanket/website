<?php
// GET  ->  the logged-in user, or 401
require __DIR__ . '/helpers.php';
respond(require_login());
