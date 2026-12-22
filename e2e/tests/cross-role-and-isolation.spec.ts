import { expect, test } from '@playwright/test';

const STAFF_ROLES: Array<{ name: string; email: string; expectedText: RegExp }> = [
  {
    name: 'Ama Kelly',
    email: 'director@school-a.test',
    expectedText: /Executive|Great Step Academy/i,
  },
  {
    name: 'Ama Admin',
    email: 'admin@school-a.test',
    expectedText: /Dashboard|School Structure|Students/i,
  },
  {
    name: 'Kwabena Mensah',
    email: 'headteacher@school-a.test',
    expectedText: /Leadership|Approvals/i,
  },
  { name: 'Efua Teacher', email: 'teacher@school-a.test', expectedText: /Teacher|Classes|Marks/i },
  {
    name: 'Akosua Mensah',
    email: 'accountant@school-a.test',
    expectedText: /Treasury|Fees & Charges|Cashier Desk/i,
  },
  { name: 'Kofi Boateng', email: 'hr@school-a.test', expectedText: /HR|Payroll|Staff/i },
  {
    name: 'Kwame Storekeeper',
    email: 'store@school-a.test',
    expectedText: /Storekeeper|Point of Sale|Parent Orders/i,
  },
];

test.describe('EduTrack Cross-Role Routing & Portal Security', () => {
  for (const role of STAFF_ROLES) {
    test(`signs in cleanly as ${role.email}`, async ({ page }) => {
      await page.goto('/login');
      await page.locator('#name').fill(role.name);
      await page.locator('#email').fill(role.email);
      await page.getByRole('button', { name: /continue/i }).click();
      await page.locator('input[type="password"]').waitFor({ state: 'visible', timeout: 5_000 });
      await page.locator('input[type="password"]').fill('DemoPass123!');
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('body')).toContainText(role.expectedText, { timeout: 20_000 });
    });
  }

  test('director reaches Operations, Spending, and Analytics portals cleanly', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#name').fill('Ama Kelly');
    await page.locator('#email').fill('director@school-a.test');
    await page.getByRole('button', { name: /continue/i }).click();
    await page.locator('input[type="password"]').waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('input[type="password"]').fill('DemoPass123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('body')).toContainText(/Great Step Academy/i, { timeout: 20_000 });

    await page.goto('/app/operations');
    await expect(page.getByText(/Gate Release, Admissions & Welfare/i)).toBeVisible({
      timeout: 15_000,
    });
    await page.goto('/app/spending');
    await expect(page.getByText(/Spending Controls, Suppliers & Budgets/i)).toBeVisible({
      timeout: 15_000,
    });
    await page.goto('/app/analytics');
    await expect(page.getByText(/Cross-Portal Analytics & Transcripts/i)).toBeVisible({
      timeout: 15_000,
    });
  });

  test('isolated Platform Admin console renders on port 5175 and rejects school staff token', async ({
    page,
  }) => {
    await page.goto('http://localhost:5175/');
    await expect(page.getByText(/PLATFORM ADMINISTRATION REALM/i)).toBeVisible();
    await page.locator('#platform-email').fill('director@school-a.test');
    await page.locator('#platform-pass').fill('DemoPass123!');
    await page.getByRole('button', { name: /Enter Platform Console/i }).click();
    await expect(page.getByText(/Platform Access Denied/i)).toBeVisible({ timeout: 15_000 });
  });

  test('Platform Admin loads schools, 4-Eyes governance & isolation checks cleanly', async ({
    page,
  }) => {
    await page.goto('http://localhost:5175/');
    await page.locator('#platform-email').fill('platform@edutrack.local');
    await page.locator('#platform-pass').fill('DemoPass123!');
    await page.getByRole('button', { name: /Enter Platform Console/i }).click();
    await expect(page.getByText(/Schools Status/i)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Schools & Lifecycle/i }).click();
    await expect(page.getByRole('heading', { name: /Great Step Academy/i })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('button', { name: /Audit & Isolation/i }).click();
    await page.getByRole('button', { name: /Run Live Isolation Check/i }).click();
    await expect(page.getByText(/PASS/i)).toBeVisible({ timeout: 10_000 });
  });

  test('Parent Web PWA and Flutter Simulator load cleanly without crash', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://localhost:5174/');
    await expect(page.locator('#root')).toBeVisible({ timeout: 10_000 });
    await page.goto('http://localhost:5176/');
    await expect(page.locator('flutter-view, flt-glass-pane, canvas').first()).toBeVisible({
      timeout: 15_000,
    });
    expect(errors).toEqual([]);
  });
});
