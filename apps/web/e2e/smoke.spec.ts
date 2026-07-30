import { expect, test } from '@playwright/test';

test.describe('Marketing site', () => {
  test('landing page renders hero and navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ship faster');
    await expect(page.getByRole('link', { name: /get started/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /sign in/i }).first()).toBeVisible();
  });

  test('features section lists core capabilities', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Linear-grade kanban')).toBeVisible();
    await expect(page.getByText('AI project copilot')).toBeVisible();
    await expect(page.getByText('GitHub, integrated')).toBeVisible();
  });
});

test.describe('Authentication pages', () => {
  test('login page renders form and OAuth options', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('link', { name: /google/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /github/i })).toBeVisible();
  });

  test('register form validates weak passwords client-side', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Test User');
    await page.getByLabel('Email').fill('test@example.com');
    await page.getByLabel('Password').fill('weak');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('At least 8 characters')).toBeVisible();
  });

  test('forgot password page renders', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('button', { name: /send reset link/i })).toBeVisible();
  });
});

test.describe('Route protection', () => {
  test('dashboard redirects anonymous visitors to login', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForURL('**/login');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('unknown routes render the 404 page', async ({ page }) => {
    await page.goto('/this-route-does-not-exist');
    await expect(page.getByText('404')).toBeVisible();
  });
});
