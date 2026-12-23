// @ts-check
const { test, expect } = require('@playwright/test');

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'local-admin-token';

// A fresh CNIC per run, so the tests can run again against the same database.
const rand = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const cnic = `${rand(5)}-${rand(7)}-${rand(1)}`;

async function fillForm(page, overrides = {}) {
  const data = {
    fullName: 'Ayesha Khan',
    fatherName: 'Imran Khan',
    cnic,
    phone: '0300-1234567',
    email: 'ayesha.khan@example.com',
    ...overrides,
  };
  await page.fill('#fullName', data.fullName);
  await page.fill('#fatherName', data.fatherName);
  await page.fill('#cnic', data.cnic);
  await page.fill('#phone', data.phone);
  await page.fill('#email', data.email);
  await page.selectOption('#sessionId', { label: 'NSTC Spring 2027 (Session I)' });
  await page.selectOption('#centreId', { label: 'Wah Cantt - COMSATS University, Wah Campus' });
  await page.selectOption('#category', 'Computer Science');
}

test.describe.serial('NSTC registration flows', () => {
  test('home page lists exam sessions and all test centres', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/NSTC Exam Registration/);
    await expect(page.getByTestId('session-card')).toHaveCount(3);
    await expect(page.getByTestId('centre-card')).toHaveCount(7);
    await expect(page.getByText('Registration open').first()).toBeVisible();
  });

  test('empty form shows validation errors', async ({ page }) => {
    await page.goto('/register.html');
    await expect(page.locator('#sessionId option')).not.toHaveCount(1);
    await page.getByTestId('submit').click();
    await expect(page.getByTestId('errors')).toContainText('Please fix the following');
    await expect(page.getByTestId('errors')).toContainText('CNIC must look like');
  });

  test('closed session cannot be selected', async ({ page }) => {
    await page.goto('/register.html');
    const closed = page.locator('#sessionId option', { hasText: '(closed)' });
    await expect(closed).toBeDisabled();
  });

  test('applicant registers and gets a registration number', async ({ page }) => {
    await page.goto('/register.html');
    await fillForm(page);
    await page.getByTestId('submit').click();
    await expect(page.getByTestId('result')).toContainText('Registration successful');
    await expect(page.getByTestId('reg-no')).toHaveText(/^NSTC-\d{4}-\d{6}$/);
  });

  test('the same CNIC cannot register twice for one session', async ({ page }) => {
    await page.goto('/register.html');
    await fillForm(page);
    await page.getByTestId('submit').click();
    await expect(page.getByTestId('errors')).toContainText('already registered');
  });

  test('status page shows the pending registration', async ({ page }) => {
    await page.goto('/status.html');
    await page.fill('#cnic', cnic);
    await page.getByTestId('status-submit').click();
    await expect(page.getByTestId('status-card')).toHaveCount(1);
    await expect(page.getByTestId('status-badge')).toHaveText('Fee pending');
  });

  test('admin with a wrong token is refused', async ({ page }) => {
    await page.goto('/admin.html');
    await page.fill('#token', 'wrong-token');
    await page.getByTestId('admin-login').click();
    await expect(page.getByText('Wrong admin token.')).toBeVisible();
    await expect(page.getByTestId('dashboard')).toBeHidden();
  });

  test('admin confirms the fee and a roll number is issued', async ({ page }) => {
    await page.goto('/admin.html');
    await page.fill('#token', ADMIN_TOKEN);
    await page.getByTestId('admin-login').click();
    await expect(page.getByTestId('dashboard')).toBeVisible();

    const row = page.getByTestId('admin-row').filter({ hasText: cnic });
    await row.getByTestId('confirm-btn').click();
    await expect(row).toContainText(/S1-27-WAH-\d{5}/);

    await page.goto('/status.html');
    await page.fill('#cnic', cnic);
    await page.getByTestId('status-submit').click();
    await expect(page.getByTestId('status-badge')).toHaveText('Confirmed');
    await expect(page.getByTestId('roll-no')).toHaveText(/S1-27-WAH-\d{5}/);
  });
});
