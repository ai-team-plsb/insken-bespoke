// Staff login page and the way in and out of the staff area. Ported from the old browser test ("staff flow", first and last part).
import { test, expect, submitApplication, checkShell, checkBrand, checkNoSidewaysScroll, checkNames } from './support/fixtures';

test('admin-login.html: environment bar, brand, phone width', async ({ page, stack }) => {
  await checkShell(page, stack, '/admin-login.html');
  // logo and side image
  await checkBrand(page, 'admin-login.html', 2);
  await checkNoSidewaysScroll(page, 'admin-login.html');
});

test('staf.html redirects to the staff login; local mode has no password field', async ({ page }) => {
  await page.goto('/staf.html');
  await page.waitForURL('**/admin-login.html');
  await expect(page.locator('#login-form')).toBeVisible();
  await expect(page.locator('#pw-wrap'), 'admin-login: no password field in local mode').toBeHidden();
  await expect(page.locator('#local-note')).toBeVisible();
  await expect(page.locator('#st-email'), 'the e-mail field has the focus').toBeFocused();
  await checkNames(page, 'admin-login.html');
  await page.click('#st-go');
  await expect(page.locator('#login-msg'), 'empty form: plain BM message').toHaveText('Isi e-mel dan kata laluan.');
});

test('a pemohon token is refused; staff login, log out, no way back in without a session', async ({ page, stack, expectErrors }) => {
  const id = await submitApplication(stack);
  await page.goto('/admin-login.html');
  await page.evaluate(() => { sessionStorage.clear(); sessionStorage.setItem('semy.staf.id', 'local:x@y.my'); sessionStorage.setItem('semy.staf.email', 'x@y.my'); });
  expectErrors(/status of 403/);
  await page.goto('/admin-login.html');
  await expect(page.locator('#login-msg'), 'a pemohon token on the admin login page gets the 403 message').toHaveText('Akaun ini bukan akaun staf.');
  expect(await page.evaluate(() => sessionStorage.getItem('semy.staf.id')), 'and the session is dropped').toBeNull();

  await page.fill('#st-email', 'staf@example.my');
  await page.click('#st-go');
  await page.waitForURL('**/admin.html');
  await expect(page.locator('#rows tr'), 'staff login lands on admin.html with one application in the list').toHaveCount(1);
  await expect(page.locator('#rows tr td').first()).toHaveText(id);

  await page.click('#nav-keluar');
  await page.waitForURL('**/admin-login.html');
  expect(await page.evaluate(() => sessionStorage.getItem('semy.staf.id')), 'admin Log Keluar clears the staff session').toBeNull();
  await page.goto('/admin.html');
  await page.waitForURL('**/admin-login.html');
  await expect(page.locator('#login-form'), 'admin.html without a session goes to admin-login.html').toBeVisible();
});

test('a pemohon token on admin.html is sent to the login page with the message', async ({ page, expectErrors }) => {
  expectErrors(/status of 403/);
  await page.goto('/admin-login.html');
  await page.evaluate(() => { sessionStorage.setItem('semy.staf.id', 'local:x@y.my'); sessionStorage.setItem('semy.staf.email', 'x@y.my'); });
  await page.goto('/admin.html');
  await page.waitForURL('**/admin-login.html');
  await expect(page.locator('#login-msg')).toHaveText('Akaun ini bukan akaun staf.');
});
