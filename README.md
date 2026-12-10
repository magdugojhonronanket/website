# HatidFile

**Book a slot, park with confidence.**

HatidFile is a campus parking reservation system. Drivers reserve a parking slot before they arrive, and the admin checks cars in and out from a live map of the parking lot. The system makes sure two drivers can never book the same slot for the same time.

IT304 Final Project · Jhon Ronan Ket Magdugo (BSIT-3C)

---

## Features

**For drivers**
- See the live parking lot: which slots are free, reserved, parked or closed. The page refreshes every 15 seconds.
- Add, edit and delete their own vehicles (car, motorcycle or van).
- Reserve a slot for a time window. Only slots that are free for the whole window are offered, and the estimated fee is shown before booking.
- Reschedule or cancel a reservation before it starts.

**For the admin**
- Check a car in when it arrives and mark it "done parking" when it leaves, from the Parking lot page or the Reservations page.
- Manage parking slots (code, area, hourly rate, maintenance).
- Manage users (add, edit, delete, change roles).
- View every vehicle and reservation, with search, filters and paging.
- Change the booking settings: longest reservation and no-show grace period.

**For everyone**
- Every user can change their own name and password on the **My account** page. Changing your password needs your current password.

## Booking rules

These rules are enforced by the PHP API, not only by the screen.

| Rule | What happens |
|---|---|
| No overlapping bookings | A slot cannot have two active bookings (`reserved` or `checked_in`) that overlap. Back-to-back is allowed: one ending at 11:00 and one starting at 11:00 do not overlap. |
| One place per vehicle | The same vehicle cannot be booked in two slots at the same time. |
| Future start | A booking must start in the future. |
| Length limit | At least 15 minutes, and no longer than the admin's maximum (default 240 minutes). |
| No-show expiry | A booking that is not checked in within the grace period after its start (default 15 minutes) becomes `expired`. |
| Maintenance | Slots under maintenance cannot be booked. |
| Check-in window | The admin can check a car in from 30 minutes before the start time until the end time. |
| Fee | Hourly rate × booked hours, saved when the booking is made or rescheduled. |

Two drivers booking the same slot at the same moment cannot both succeed: the API locks the slot row (`SELECT ... FOR UPDATE`) inside a transaction while it checks for overlaps.

### Reservation status flow

```
reserved ──► checked_in ──► completed
   │
   ├──► cancelled   (driver before start, or admin)
   └──► expired     (no-show, automatic)
```

## Roles and permissions

| Action | Driver | Admin |
|---|---|---|
| View parking lot | ✓ (sees only their own plate) | ✓ (sees all plates and drivers) |
| Reserve, reschedule, cancel | Own bookings, before they start | Reschedule or cancel any reserved booking |
| Check in / done parking | | ✓ |
| Delete reservation records | | ✓ (finished ones only) |
| Vehicles | Add, edit, delete their own | View all (read-only) |
| Slots | View | Add, edit, delete |
| Users | | Add, edit, delete (not themselves) |
| Settings | | ✓ |
| Own name and password | ✓ | ✓ |

The React app hides buttons a user cannot use, but the PHP API checks every permission again.

## Tech stack

- **Frontend:** React 19 + Vite
- **Backend:** PHP 8 (plain PHP, PDO, sessions), JSON API
- **Database:** MySQL / MariaDB
- **Local server:** Laragon (Apache + MySQL)

## Project structure

```
it304-3c-magdugo-jhon-ronan-ket/
├── api/                     PHP JSON API
│   ├── config.php           database settings (change this)
│   ├── helpers.php          shared code: DB, sessions, validation, paging, rules
│   ├── login.php  register.php  logout.php  me.php
│   ├── lot.php              live state of every slot
│   ├── slots.php  vehicles.php  reservations.php  users.php
│   └── settings.php
├── frontend/                React app
│   ├── public/favicon.png
│   ├── src/
│   │   ├── assets/          logo.png, mark.png
│   │   ├── pages/           Login, Lot, Reservations, ResourcePage, Settings, Account
│   │   ├── App.jsx          layout, menu, role guard
│   │   ├── api.js           every call to the PHP API
│   │   ├── config.jsx       columns, fields and permissions for slots, vehicles, users
│   │   ├── ui.jsx           shared pieces: forms, badges, paging, formatting
│   │   ├── CarTop.jsx       cars drawn in SVG for the parking lot
│   │   └── styles.css
│   ├── index.html
│   └── vite.config.js
├── hatidfile.sql            database: tables, sample data, rule tests
└── README.md
```

## Setup on Laragon

1. **Start Laragon** (Apache and MySQL).
2. **Import the database.** Open phpMyAdmin (or HeidiSQL), go to Import, and choose `hatidfile.sql`. It creates the `hatidfile` database with sample data. It is safe to import again; every table is dropped first.
3. **Check `api/config.php`.** The defaults work on Laragon:
   ```php
   const DB_HOST = '127.0.0.1';
   const DB_NAME = 'hatidfile';
   const DB_USER = 'root';
   const DB_PASS = '';
   ```
4. **Point Vite to the API.** In `frontend/vite.config.js`, the `rewrite` path must match where the `api/` folder is under Laragon's `www` folder (spaces are written as `%20`):
   ```js
   rewrite: (path) => path.replace(/^\/api/, '/Final%20Project/it304-3c-magdugo-jhon-ronan-ket/api'),
   ```
5. **Run the frontend.**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open http://localhost:5173.

## Demo accounts

Sample data only. Passwords are stored as bcrypt hashes.

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin@123` |
| Driver | `2026-0001` to `2026-0005` | `student@123` |

The sample dates are relative to the import time, so the demo works on any day: there are bookings for tomorrow, finished and expired bookings from yesterday, a no-show that expires on the first page load, and one car parked right now.

## Deploying to live hosting

1. Create a database in your hosting panel. Hosts usually do not allow `CREATE DATABASE`, so delete the three lines marked `[LOCAL ONLY]` at the top of `hatidfile.sql`, then import it into the database the host gave you.
2. Put the host's database name, user and password in `api/config.php`.
3. Build the frontend:
   ```bash
   cd frontend
   npm run build
   ```
4. Upload the contents of `frontend/dist/` and the `api/` folder into the **same** folder on the host:
   ```
   public_html/hatidfile/
   ├── index.html
   ├── assets/
   ├── favicon.png
   └── api/
   ```
   The built app calls `./api/...`, so it works in any folder as long as `api/` sits next to `index.html`.

## API reference

All endpoints return JSON. Errors come back as `{ "error": "message" }` with a matching HTTP status (400, 401, 403, 404, 409). Lists return `{ data, total, page, per_page, total_pages }`. Login uses a PHP session cookie.

| Endpoint | Methods | Notes |
|---|---|---|
| `login.php` | POST | `{ username, password }` → user |
| `register.php` | POST | `{ name, username, password }` → new driver, logged in |
| `logout.php` | POST | Ends the session |
| `me.php` | GET | The logged-in user, or 401 |
| `lot.php` | GET | Every slot with `state`: `free`, `reserved`, `occupied` or `maintenance` |
| `slots.php` | GET, POST, PUT, DELETE | GET supports `q`, `status`, and `start` + `end` (only slots free for that window) |
| `vehicles.php` | GET, POST, PUT, DELETE | GET supports `q`, `vehicle_type` |
| `reservations.php` | GET, POST, PUT, DELETE | GET supports `q`, `status`, `date`. PUT with `{ status }` changes status; PUT with times reschedules |
| `users.php` | GET, POST, PUT, DELETE | PUT on your own id changes your name and password |
| `settings.php` | GET, PUT | `{ max_duration_minutes, grace_minutes }` |

PUT and DELETE take the record id in the query string, for example `reservations.php?id=5`.

## Testing the rules in SQL

The bottom of `hatidfile.sql` has commented-out rule tests. Run them one at a time in phpMyAdmin's SQL tab after importing:

1. Overlap check that should find no clash (back-to-back booking).
2. Overlap check that should find a clash, so the booking must be rejected.
3. No-show expiry: reservation 7 changes from `reserved` to `expired`.
4. Maximum duration: a 6-hour request is over the 4-hour limit.
5. Database constraints: a duplicate plate number and an end time before the start time are both refused.

## Security notes

- Passwords are hashed with `password_hash()` (bcrypt) and checked with `password_verify()`.
- Every query uses prepared statements (PDO), so user input is never pasted into SQL.
- The session ID is renewed on login, and the session cookie is `HttpOnly` and `SameSite=Lax`.
- Database errors are logged on the server and never shown to the browser.
- Sample data is fake. Change the demo passwords, or delete the demo accounts, before putting the site online for real users.
# website
