import { Badge, Bay, peso, fmtDateTime } from './ui';

// Who may do what (the PHP API checks the same rules again, this only hides buttons).
const isAdmin = (u) => u.role === 'admin';
const isDriver = (u) => u.role === 'driver';

export const slotsCfg = {
  resource: 'slots',
  title: 'Parking slots',
  singular: 'Slot',
  searchPlaceholder: 'Search slot code or area',
  emptyText: 'No slots match your search.',
  columns: [
    { key: 'slot_code', label: 'Slot', render: (r) => <Bay code={r.slot_code} /> },
    { key: 'area', label: 'Area' },
    { key: 'hourly_rate', label: 'Rate per hour', render: (r) => peso(r.hourly_rate) },
    { key: 'status', label: 'Status', render: (r) => <Badge status={r.status} /> },
  ],
  fields: [
    { name: 'slot_code', label: 'Slot code', required: true, maxLength: 10, help: 'Example: A-01' },
    { name: 'area', label: 'Area', required: true, maxLength: 50 },
    { name: 'hourly_rate', label: 'Rate per hour (₱)', type: 'number', required: true, min: 0, max: 9999, step: '0.01' },
    {
      name: 'status', label: 'Status', type: 'select', default: 'available',
      options: [{ value: 'available', label: 'Available' }, { value: 'maintenance', label: 'Under maintenance' }],
    },
  ],
  filters: [{
    name: 'status', label: 'All statuses',
    options: [{ value: 'available', label: 'Available' }, { value: 'maintenance', label: 'Under maintenance' }],
  }],
  canCreate: isAdmin,
  canEdit: isAdmin,
  canDelete: isAdmin,
  confirmDelete: (r) => `Delete slot ${r.slot_code}? Its reservations will be deleted too.`,
};

export const vehiclesCfg = {
  resource: 'vehicles',
  title: 'Vehicles',
  singular: 'Vehicle',
  searchPlaceholder: 'Search plate, model or driver',
  emptyText: 'No vehicles yet. Add the vehicle you will park.',
  columns: [
    { key: 'plate_number', label: 'Plate number' },
    { key: 'vehicle_type', label: 'Type' },
    { key: 'model', label: 'Model' },
    { key: 'driver_name', label: 'Driver', show: isAdmin },
  ],
  fields: [
    { name: 'plate_number', label: 'Plate number', required: true, maxLength: 15, help: 'Letters, numbers, spaces or dashes' },
    {
      name: 'vehicle_type', label: 'Type', type: 'select', default: 'car',
      options: [{ value: 'car', label: 'Car' }, { value: 'motorcycle', label: 'Motorcycle' }, { value: 'van', label: 'Van' }],
    },
    { name: 'model', label: 'Model', required: true, maxLength: 60 },
  ],
  filters: [{
    name: 'vehicle_type', label: 'All types',
    options: [{ value: 'car', label: 'Car' }, { value: 'motorcycle', label: 'Motorcycle' }, { value: 'van', label: 'Van' }],
  }],
  canCreate: isDriver,   // admin is read-only here
  canEdit: isDriver,
  canDelete: isDriver,
  confirmDelete: (r) => `Delete vehicle ${r.plate_number}?`,
};

export const usersCfg = {
  resource: 'users',
  title: 'Users',
  singular: 'User',
  searchPlaceholder: 'Search name or username',
  emptyText: 'No users match your search.',
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'username', label: 'Username' },
    { key: 'role', label: 'Role', render: (r) => (r.role === 'admin' ? 'Admin' : 'Driver') },
    { key: 'created_at', label: 'Created', render: (r) => fmtDateTime(r.created_at) },
  ],
  fields: [
    { name: 'name', label: 'Full name', required: true, maxLength: 100 },
    { name: 'username', label: 'Username', required: true, maxLength: 30, help: 'Used to log in. Letters, numbers, dots, dashes.' },
    {
      name: 'role', label: 'Role', type: 'select', default: 'driver',
      options: [{ value: 'driver', label: 'Driver' }, { value: 'admin', label: 'Admin' }],
    },
    {
      name: 'password', label: 'Password', type: 'password', required: true, optionalOnEdit: true, maxLength: 72,
      help: 'At least 8 characters. When editing, leave blank to keep the current password.',
    },
    {
      name: 'current_password', label: 'Your current password', type: 'password', onlyOn: 'edit', optionalOnEdit: true,
      help: 'Only needed when you change your OWN password.',
    },
  ],
  filters: [{
    name: 'role', label: 'All roles',
    options: [{ value: 'driver', label: 'Driver' }, { value: 'admin', label: 'Admin' }],
  }],
  canCreate: isAdmin,
  canEdit: isAdmin,
  canDelete: (u, row) => isAdmin(u) && Number(row.id) !== Number(u.id), // cannot delete yourself
  confirmDelete: (r) => `Delete ${r.name}? Their vehicles and reservations will be deleted too.`,
};
