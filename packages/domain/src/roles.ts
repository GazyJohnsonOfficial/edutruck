/** Default role templates seeded per school by app.seed_school_roles(). */
export const ROLE_KEYS = [
  'director',
  'administrator',
  'teacher',
  'headteacher',
  'accountant',
  'hr',
  'store_staff',
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  director: 'Director',
  administrator: 'Administrator',
  teacher: 'Teacher',
  headteacher: 'Headteacher',
  accountant: 'Accountant / Cashier',
  hr: 'HR',
  store_staff: 'Store Staff',
};
