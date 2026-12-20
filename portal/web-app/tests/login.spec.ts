// Pemohon login page. Ported from the old browser test: shell checks for /login.html, "login", "login again".
import { test, expect, api, checkShell, checkBrand, checkNoSidewaysScroll, checkNames, type Page } from './support/fixtures';

const ORG = { jenis: 'SSM', no: 'SSM-20240001', pw: 'Ujian1234' };
const seedSemak = (page: Page, v: object) => page.addInitScript((s) => sessionStorage.setItem('semy_semak', s), JSON.stringify(v));

test('login.html: environment bar, brand, phone width, placeholder contrast', async ({ page, stack }) => {
  await checkShell(page, stack, '/login.html');
  await expect(page.locator('#f')).toBeVisible();
  // logo and side image
  await checkBrand(page, 'login.html', 2);
  await checkNames(page, 'login.html');
  await expect(page.locator('#test-login-hint'), 'env test: hint about the shared test logins').toBeVisible();
  const ratio = await page.locator('#body input[placeholder]').first().evaluate((e) => {
    const rgb = (s: string) => s.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const a = lum(rgb(getComputedStyle(e, '::placeholder').color)), b = lum(rgb(getComputedStyle(e).backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(ratio, 'login: placeholder contrast (needs 4.5:1)').toBeGreaterThanOrEqual(4.5);
  await checkNoSidewaysScroll(page, 'login.html');
});

test('login: register by organisation number', async ({ page }) => {
  await seedSemak(page, { badanPendaftaran: 'SSM', hasilPerniagaanPct: 40 });
  await page.goto('/login.html');
  await expect(page.locator('#f')).toBeVisible();
  await expect(page.locator('#tajuk'), 'login: heading').toHaveText('Log Masuk');
  await expect(page.locator('#jenis'), 'jenis preselected from the self-check').toHaveValue('SSM');
  await expect(page.locator('#jenis'), 'the first field has the focus').toBeFocused();
  await expect(page.locator('#login-guide')).toContainText('Gunakan nombor organisasi yang anda daftarkan');

  await page.click('#tukar');
  await expect(page.locator('#kata2')).toBeVisible();
  await expect(page.locator('#tajuk'), 'login: register form heading').toHaveText('Daftar Akaun');
  await expect(page.locator('#kata-h'), 'register: password hint').toContainText('Sekurang-kurangnya 8 aksara');
  await checkNames(page, 'login.html register');
  await page.selectOption('#jenis', ORG.jenis);
  await page.fill('#no', ORG.no);
  await page.fill('#email', 'pemohon@example.my');
  await page.fill('#kata', ORG.pw);
  await page.fill('#kata2', 'Lain1234x');
  await page.click('#btn');
  await expect(page.locator('#err'), 'register: mismatched passwords give a plain BM error').toHaveText('Kata laluan tidak sama.');
  await expect(page.locator('#no'), 'the typed number stays').toHaveValue(ORG.no);
  await page.fill('#kata2', ORG.pw);
  await page.click('#btn');
  await page.waitForURL('**/pemohon.html');
  await expect(page.locator('#siapa'), 'register by organisation number lands on pemohon.html with the e-mail shown').toHaveText('pemohon@example.my');
});

test('login: field checks give plain BM messages', async ({ page }) => {
  await page.goto('/login.html');
  await expect(page.locator('#f')).toBeVisible();
  await page.click('#btn');
  await expect(page.locator('#err')).toHaveText('Pilih jenis pendaftaran organisasi.');
  await page.selectOption('#jenis', 'SSM');
  await page.fill('#no', 'x');
  await page.click('#btn');
  await expect(page.locator('#err')).toContainText('Masukkan 3 hingga 30 aksara');
  await page.fill('#no', 'SSM 123');
  await page.fill('#kata', 'pendek');
  await page.click('#btn');
  await expect(page.locator('#err')).toHaveText('Kata laluan perlu mengandungi sekurang-kurangnya 8 aksara.');
  await page.click('#tab-email');
  await expect(page.locator('#jenis')).toHaveCount(0);
  await page.fill('#email', 'bukan-emel');
  await page.click('#btn');
  await expect(page.locator('#err')).toHaveText('Masukkan e-mel yang sah, contohnya nama@organisasi.my.');
  // the password eye
  await page.click('#tab-org');
  await page.fill('#kata', 'Rahsia123');
  await page.getByRole('button', { name: 'Tunjuk kata laluan' }).click();
  await expect(page.locator('#kata')).toHaveAttribute('type', 'text');
  await expect(page.getByRole('button', { name: 'Sembunyi kata laluan' })).toHaveAttribute('aria-pressed', 'true');
});

test('login again: wrong and right password by number, then by e-mail', async ({ page, stack, expectErrors }) => {
  const org = { jenis: 'SKM', no: 'SKM-7788', pw: 'Ujian1234', email: 'kedua@example.my' };
  const made = await api(stack, 'POST', '/api/auth/daftar', { body: { jenis: org.jenis, no: org.no, email: org.email, password: org.pw } });
  expect(made.status, 'set-up: account registered through the API').toBe(201);

  await page.goto('/pemohon.html');
  await page.waitForURL('**/login.html');
  await expect(page.locator('#f'), 'pemohon.html without a session goes to login.html').toBeVisible();
  expectErrors(/status of 40[013]/);
  await page.selectOption('#jenis', org.jenis);
  await page.fill('#no', org.no);
  await page.fill('#kata', 'Salah1234');
  await page.click('#btn');
  await expect(page.locator('#err'), 'org login with a wrong password: plain BM error').toHaveText('No. pendaftaran atau kata laluan tidak betul.');
  expect(new URL(page.url()).pathname, 'stays on login').toBe('/login.html');
  await page.fill('#kata', org.pw);
  await page.click('#btn');
  await page.waitForURL('**/pemohon.html');
  await expect(page.locator('#siapa'), 'org login with the right password lands on pemohon.html').toHaveText(org.email);

  await page.click('#keluar');
  await page.waitForURL('**/index.html');
  expect(await page.evaluate(() => sessionStorage.getItem('semy.pemohon.id')), 'logout clears the pemohon session').toBeNull();

  await page.goto('/login.html');
  await page.click('#tab-email');
  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('#kata'), 'login: e-mel tab has no password field in local mode').toHaveCount(0);
  await expect(page.locator('#jenis')).toHaveCount(0);
  await checkNames(page, 'login.html e-mel tab');
  await page.fill('#email', 'lain@example.my');
  await page.click('#btn');
  await page.waitForURL('**/pemohon.html');
  await expect(page.locator('#siapa'), 'e-mail login lands on pemohon.html').toHaveText('lain@example.my');
});

test('login: a signed-in pemohon goes straight to pemohon.html', async ({ page }) => {
  await page.addInitScript(() => { sessionStorage.setItem('semy.pemohon.id', 'local:ada@example.my'); sessionStorage.setItem('semy.pemohon.email', 'ada@example.my'); });
  await page.goto('/login.html');
  await page.waitForURL('**/pemohon.html');
});
