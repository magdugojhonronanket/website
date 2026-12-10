-- ============================================================
-- HatidFile: Parking Reservation System  (IT304 Final Project)
-- "Book a slot, park with confidence."
-- Developer: Jhon Ronan Ket Magdugo (BSIT-3C)
--
-- HOW TO IMPORT (phpMyAdmin -> Import tab -> choose this file)
-- * Safe to import more than once: every table is dropped first.
-- * Database name: hatidfile. If you use another name, change it here
--   AND in api/config.php (DB_NAME).
-- * On live hosting you usually cannot CREATE DATABASE. If the import
--   complains, delete the three lines marked [LOCAL ONLY] and import
--   into the database your host already gave you.
-- * Demo logins (stored as bcrypt hashes, never as plain text):
--     admin                      / admin@123
--     2026-0001 to 2026-0005     / student@123
-- ============================================================

CREATE DATABASE IF NOT EXISTS hatidfile          -- [LOCAL ONLY]
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;     -- [LOCAL ONLY]
USE hatidfile;                                   -- [LOCAL ONLY]

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS vehicles;
DROP TABLE IF EXISTS slots;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- users: login + role
-- ------------------------------------------------------------
CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100) NOT NULL,
  username      VARCHAR(30) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('driver','admin') NOT NULL DEFAULT 'driver',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------
-- settings: one row, edited by the admin
-- (maximum reservation length + no-show grace period)
-- ------------------------------------------------------------
CREATE TABLE settings (
  id                   TINYINT UNSIGNED NOT NULL DEFAULT 1,
  max_duration_minutes INT UNSIGNED NOT NULL DEFAULT 240,
  grace_minutes        INT UNSIGNED NOT NULL DEFAULT 15,
  PRIMARY KEY (id),
  CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------
-- slots: Resource 1
-- ------------------------------------------------------------
CREATE TABLE slots (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slot_code   VARCHAR(10) NOT NULL,
  area        VARCHAR(50) NOT NULL,
  hourly_rate DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  status      ENUM('available','maintenance') NOT NULL DEFAULT 'available',
  PRIMARY KEY (id),
  UNIQUE KEY uq_slots_code (slot_code),
  KEY idx_slots_area (area)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------
-- vehicles: Resource 2 (each belongs to one driver)
-- ------------------------------------------------------------
CREATE TABLE vehicles (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  plate_number VARCHAR(15) NOT NULL,
  vehicle_type ENUM('car','motorcycle','van') NOT NULL DEFAULT 'car',
  model        VARCHAR(60) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vehicles_plate (plate_number),
  CONSTRAINT fk_vehicles_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------
-- reservations: Resource 3 (key feature lives here)
-- ------------------------------------------------------------
CREATE TABLE reservations (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  vehicle_id INT UNSIGNED NOT NULL,
  slot_id    INT UNSIGNED NOT NULL,
  start_time DATETIME NOT NULL,
  end_time   DATETIME NOT NULL,
  status     ENUM('reserved','checked_in','completed','cancelled','expired')
             NOT NULL DEFAULT 'reserved',
  total_fee  DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_res_slot_time (slot_id, start_time, end_time),
  KEY idx_res_user (user_id),
  KEY idx_res_status (status),
  CONSTRAINT chk_res_time CHECK (end_time > start_time),
  CONSTRAINT fk_res_user
    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  CONSTRAINT fk_res_vehicle
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
  CONSTRAINT fk_res_slot
    FOREIGN KEY (slot_id)    REFERENCES slots(id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- SAMPLE DATA (fake data only: this goes on a public site)
-- Dates are relative to NOW(), so the tests still work on demo day.
-- Logins: admin / admin@123   |   2026-0001 to 2026-0005 / student@123
-- ============================================================

INSERT INTO users (id, name, username, password_hash, role) VALUES
(1, 'Admin TCC',      'admin',     '$2b$12$wkI.DiOrl1s0Zx/SLPuGwuZkWrv58Pyfk4x8MqAUfcc7Iwc17NrOu', 'admin'),
(2, 'Maria Santos',   '2026-0001', '$2b$12$dYTR50HRWpKxaGGGa.2Zpezgnt841YGtrl5lw6AhOUzL5sPOFYgQm', 'driver'),
(3, 'Juan Dela Cruz', '2026-0002', '$2b$12$dYTR50HRWpKxaGGGa.2Zpezgnt841YGtrl5lw6AhOUzL5sPOFYgQm', 'driver'),
(4, 'Ana Reyes',      '2026-0003', '$2b$12$dYTR50HRWpKxaGGGa.2Zpezgnt841YGtrl5lw6AhOUzL5sPOFYgQm', 'driver'),
(5, 'Carlo Mendoza',  '2026-0004', '$2b$12$dYTR50HRWpKxaGGGa.2Zpezgnt841YGtrl5lw6AhOUzL5sPOFYgQm', 'driver'),
(6, 'Liza Fernandez', '2026-0005', '$2b$12$dYTR50HRWpKxaGGGa.2Zpezgnt841YGtrl5lw6AhOUzL5sPOFYgQm', 'driver');

INSERT INTO settings (id, max_duration_minutes, grace_minutes) VALUES
(1, 240, 15);   -- max 4 hours, 15-minute no-show grace

INSERT INTO slots (id, slot_code, area, hourly_rate, status) VALUES
(1, 'A-01', 'Main Gate', 20.00, 'available'),
(2, 'A-02', 'Main Gate', 20.00, 'available'),
(3, 'B-01', 'Library',   30.00, 'available'),
(4, 'B-02', 'Library',   30.00, 'available'),
(5, 'B-03', 'Library',   30.00, 'available'),
(6, 'C-01', 'Gym',       15.00, 'maintenance');

INSERT INTO vehicles (id, user_id, plate_number, vehicle_type, model) VALUES
(1, 2, 'NBQ 5821', 'car',        'Toyota Vios'),
(2, 2, '123 ABC',  'motorcycle', 'Honda Click 125'),
(3, 3, 'GHT 4410', 'car',        'Mitsubishi Mirage'),
(4, 3, 'KLM 9027', 'van',        'Toyota Hiace'),
(5, 4, 'TRX 3305', 'car',        'Honda City'),
(6, 5, 'PQR 7712', 'motorcycle', 'Yamaha Mio'),
(7, 6, 'DEF 6048', 'car',        'Suzuki Celerio');

-- Reservations: [PASS] = rule satisfied, [FAIL] = breaks a rule
INSERT INTO reservations
  (id, user_id, vehicle_id, slot_id, start_time, end_time, status, total_fee) VALUES

-- [PASS] Normal booking: A-01 tomorrow 09:00-11:00
(1, 2, 1, 1, CURDATE() + INTERVAL 1 DAY + INTERVAL 9 HOUR,
              CURDATE() + INTERVAL 1 DAY + INTERVAL 11 HOUR, 'reserved', 40.00),

-- [PASS] Back-to-back with #1 (starts exactly when #1 ends = NOT an overlap)
(2, 3, 3, 1, CURDATE() + INTERVAL 1 DAY + INTERVAL 11 HOUR,
              CURDATE() + INTERVAL 1 DAY + INTERVAL 13 HOUR, 'reserved', 40.00),

-- [PASS] Different slot, same time as #1 (A-02 is free)
(3, 3, 4, 2, CURDATE() + INTERVAL 1 DAY + INTERVAL 9 HOUR,
              CURDATE() + INTERVAL 1 DAY + INTERVAL 10 HOUR, 'reserved', 20.00),

-- [PASS] Cancelled booking overlapping #1: cancelled ones must be ignored
(4, 3, 3, 1, CURDATE() + INTERVAL 1 DAY + INTERVAL 9 HOUR + INTERVAL 30 MINUTE,
              CURDATE() + INTERVAL 1 DAY + INTERVAL 10 HOUR + INTERVAL 30 MINUTE, 'cancelled', 20.00),

-- [PASS] Finished booking from yesterday
(5, 2, 2, 3, CURDATE() - INTERVAL 1 DAY + INTERVAL 8 HOUR,
              CURDATE() - INTERVAL 1 DAY + INTERVAL 10 HOUR, 'completed', 60.00),

-- [PASS] Already marked as no-show earlier
(6, 3, 4, 4, CURDATE() - INTERVAL 1 DAY + INTERVAL 14 HOUR,
              CURDATE() - INTERVAL 1 DAY + INTERVAL 16 HOUR, 'expired', 60.00),

-- [FAIL] No-show rule: still 'reserved' but started 2 hours ago and nobody
-- checked in. After your PHP runs the expiry UPDATE, this row must become 'expired'.
(7, 2, 1, 5, NOW() - INTERVAL 2 HOUR,
              NOW() + INTERVAL 1 HOUR, 'reserved', 90.00),

-- [PASS] Car parked right now (checked in), so the Parking lot page shows a car
(8, 6, 7, 3, NOW() - INTERVAL 30 MINUTE,
              NOW() + INTERVAL 90 MINUTE, 'checked_in', 60.00);

-- ============================================================
-- RULE TESTS (run these one at a time in the SQL tab AFTER import;
-- they are commented out so the import stays clean)
-- ============================================================

-- TEST 1 [PASS] Overlap check for A-01 tomorrow 13:00-14:00. Expect 0 rows.
-- SELECT id FROM reservations
-- WHERE slot_id = 1
--   AND status IN ('reserved','checked_in')
--   AND (CURDATE() + INTERVAL 1 DAY + INTERVAL 13 HOUR) < end_time
--   AND (CURDATE() + INTERVAL 1 DAY + INTERVAL 14 HOUR) > start_time;

-- TEST 2 [FAIL] Overlap check for A-01 tomorrow 10:00-12:00. Expect rows 1 and 2,
-- so the API must reject this booking.
-- SELECT id FROM reservations
-- WHERE slot_id = 1
--   AND status IN ('reserved','checked_in')
--   AND (CURDATE() + INTERVAL 1 DAY + INTERVAL 10 HOUR) < end_time
--   AND (CURDATE() + INTERVAL 1 DAY + INTERVAL 12 HOUR) > start_time;

-- TEST 3 [FAIL] No-show expiry. Before: reservation 7 is 'reserved'. After: 'expired'.
-- UPDATE reservations r
-- JOIN settings s ON s.id = 1
-- SET r.status = 'expired'
-- WHERE r.status = 'reserved'
--   AND r.start_time + INTERVAL s.grace_minutes MINUTE < NOW();
-- SELECT id, status FROM reservations WHERE id = 7;

-- TEST 4 [FAIL] Max duration: a 6-hour request (360 min) is over the 240-min limit.
-- Expect 1, meaning the API must reject it.
-- SELECT 360 > max_duration_minutes AS too_long FROM settings WHERE id = 1;

-- TEST 5 [FAIL] The database itself refuses these (each should give an error):
-- INSERT INTO vehicles (user_id, plate_number, vehicle_type, model)
--   VALUES (2, 'NBQ 5821', 'car', 'Duplicate plate');          -- UNIQUE plate
-- INSERT INTO reservations (user_id, vehicle_id, slot_id, start_time, end_time)
--   VALUES (2, 1, 1, NOW() + INTERVAL 2 HOUR, NOW() + INTERVAL 1 HOUR);  -- end before start
