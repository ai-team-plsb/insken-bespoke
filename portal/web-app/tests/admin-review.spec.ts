// Staff area, first half: the list, the drawer, screening, asking the documents, giving an application back.
// Ported from the old browser test ("staff flow").
import { test, expect, api, signIn, submitApplication, STAF, checkBrand, checkNoSidewaysScroll, checkNames, checkShell } from './support/fixtures';

const NAMA = 'Kafe <i>Harapan</i> Ujian Sdn. Bhd.';
const ORG = { jenis: 'SSM', no: 'SSM-20240001', email: 'pemohon@example.my', pw: 'Ujian1234' };
const toasts = '[data-sonner-toaster]';

test('admin.html: environment bar', async ({ page, stack }) => {
  await signIn(page, 'staf', STAF.email);
  await checkShell(page, stack, '/admin.html');
});

test('list, drawer, screening, ask, give back', async ({ page, stack }) => {
  // The pemohon registered by organisation number, so the record carries it.
  expect((await api(stack, 'POST', '/api/auth/daftar', { body: { jenis: ORG.jenis, no: ORG.no, email: ORG.email, password: ORG.pw } })).status).toBe(201);
  const id = await submitApplication(stack, { email: ORG.email, profil: { nama: NAMA } });
  await signIn(page, 'staf', STAF.email);
  await page.goto('/admin.html');
  const rows = page.locator('#rows tr');
  await expect(rows, 'one application in the list').toHaveCount(1);
  await expect(rows.locator('td').first(), 'admin list: the new application').toHaveText(id);
  await expect(rows.first(), 'status Dihantar').toContainText('Dihantar');
  await expect(page.locator(`#rows button[aria-label="Buka ${id}"]`), 'admin list: row button named "Buka <id>"').toHaveCount(1);
  await expect(page.locator('#filter'), 'admin list: opens on the "Perlu tindakan" queue').toHaveValue('TINDAKAN');
  await expect(page.locator('#rows-count'), 'admin list: count line above the table').toHaveText('1 permohonan');

  await page.fill('#f-cari', 'tiada-padanan');
  await expect(rows, 'admin list: search with no match').toHaveCount(0);
  await expect(page.locator('#rows-empty'), 'shows the empty note').toBeVisible();
  await expect(page.locator('#rows-empty'), 'empty state: title').toContainText('Tiada permohonan sepadan');
  await expect(page.locator('#rows-count'), 'empty state: count').toHaveText('0 permohonan daripada 1');
  await page.click('#rows-reset');
  await expect(rows, 'empty state: "Kosongkan penapis" brings the row back').toHaveCount(1);
  await expect(page.locator('#f-cari')).toHaveValue('');
  await expect(page.locator('#filter'), 'and clears the filters').toHaveValue('');
  await expect(page.locator('#f-cari')).toBeFocused();

  const skor = page.locator('#v-senarai .sorth[data-sort="skor"]');
  const skorTh = page.locator('#v-senarai th:has(.sorth[data-sort="skor"])');
  await skor.click();
  await expect(skorTh, 'sortable list: Skor header sorts high to low and sets aria-sort').toHaveAttribute('aria-sort', 'descending');
  await skor.click();
  await expect(skorTh, 'sortable list: a second click reverses the order').toHaveAttribute('aria-sort', 'ascending');
  await page.selectOption('#filter', 'DISAHKAN');
  await expect(rows, 'admin list: status filter hides the Dihantar row').toHaveCount(0);
  await page.selectOption('#filter', '');
  await checkNames(page, 'admin.html list');
  await checkNoSidewaysScroll(page, 'admin.html list');
  await checkBrand(page, 'admin.html', 1);

  // the row itself opens the drawer
  await rows.first().locator('td').nth(1).click();
  const drawer = page.locator('#drawer-in');
  await expect(drawer).toBeVisible();
  await expect(page.locator('#d-status'), 'drawer opens with status Dihantar').toHaveText('Dihantar');
  await expect(page.locator('#dr-title')).toHaveText(`${NAMA} (${id})`);
  await expect(page.locator('#dr-prev'), 'drawer: previous is off with one application in the list').toBeDisabled();
  await expect(page.locator('#dr-next'), 'drawer: next is off with one application in the list').toBeDisabled();
  await expect(page.locator('#d-org'), 'drawer shows the organisation login (#d-org)').toContainText(ORG.no.replace(/-/g, ''));
  await expect(page.locator('#d-org')).toContainText('SSM');
  await expect(page.locator('#v-butiran'), 'admin page shows applicant text escaped').toContainText(NAMA);
  await expect(page.locator('#v-butiran i')).toHaveCount(0);
  const docLinks = page.locator('#v-butiran a[target=_blank]');
  expect(await docLinks.count(), 'document links').toBeGreaterThanOrEqual(4);
  for (const rel of await docLinks.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).rel))) expect(rel, 'document links open in a new tab with rel=noopener').toContain('noopener');
  await expect(page.locator('#btn-saring'), 'screening button says "Jalankan Saringan"').toHaveText('Jalankan Saringan');

  await page.click('#btn-saring');
  // The screening runs in the background and the page reads the status every 3 s.
  await expect(page.locator('#d-status')).toHaveText('Disaring', { timeout: 60_000 });
  await expect(page.locator(toasts), 'a toast says the screening started').toContainText('Saringan dimulakan: ' + id);
  const order = await page.evaluate(() => {
    const v = document.getElementById('d-verdict');
    const p = [...document.querySelectorAll('#v-butiran h3')].find((x) => x.textContent === 'Profil');
    return !!v && !!p && !!(v.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) && /skor/.test(v.textContent || '');
  });
  expect(order, 'drawer: verdict line comes before the profile').toBe(true);
  await expect(page.locator('#btn-saring'), 'after screening the button says "... Semula"').toHaveText('Jalankan Saringan Semula');
  const rec = (await api(stack, 'GET', '/api/admin/applications/' + id, { bearer: STAF.bearer })).body.record;
  await expect(page.locator('#k-kat'), 'the decision form preselects the tier of the real rules').toHaveValue(rec.saringan.kadSkor.tahapLayak || 'tidak_layak');
  expect(await page.locator('#bukti tbody tr').count(), 'drawer: evidence table has rows').toBeGreaterThanOrEqual(1);
  await expect(page.locator('#bukti'), 'drawer: evidence table shows quote and page').toContainText('ms 1');
  await expect(page.locator('#d-sejarah li'), 'drawer: history shows every step').toHaveCount(rec.sejarah.length);
  await expect(page.locator('#d-sejarah'), 'and the staff e-mail').toContainText(STAF.email);
  await expect(page.locator('#d-ringkasan .tchip'), 'drawer: summary has one chip per tier').toHaveCount(rec.saringan.kadSkor.perTier.length);
  await expect(page.locator('#d-ringkasan')).toContainText('Perbezaan dokumen');

  await page.locator('details.ask > summary').click();
  await page.fill('#tanya-q', 'Berapa jumlah hasil?');
  await page.click('#tanya-go');
  await expect(page.locator('#tanya-log'), 'drawer: ask the documents shows an answer').toContainText('Jawapan contoh', { timeout: 20_000 });
  await expect(page.locator('#tanya-q'), 'the question box is cleared').toHaveValue('');
  await checkNames(page, 'admin.html drawer with ask');

  // F10: give back
  await page.locator('details.giveback > summary').click();
  await page.click('#kb-go');
  await expect(page.locator('#kb-err'), 'give back: note required').toBeVisible();
  await page.fill('#kb-catatan', 'Sijil tidak jelas. Muat naik semula.');
  await page.click('#kb-go');
  await expect(page.locator('#dlg-t'), 'give back: a confirm dialog opens').toContainText('Kembalikan kepada pemohon');
  await expect(page.locator('#dlg-no'), 'with focus on Batal').toBeFocused();
  await page.click('#dlg-ok');
  await expect(page.locator('#d-status'), 'give back: status Perlu pembetulan').toHaveText('Perlu pembetulan');
  await expect(page.locator(toasts), 'and a toast says so').toContainText('Dikembalikan kepada pemohon');
  const after = (await api(stack, 'GET', '/api/admin/applications/' + id, { bearer: STAF.bearer })).body.record;
  expect(after.status, 'the API stored the give-back').toBe('PERLU_PEMBETULAN');

  // Esc closes the drawer; the list was reloaded and the focus is back on the row button.
  // The confirm dialog takes 100 ms to leave; a key pressed inside that window would still go to it.
  await expect(page.locator('[role=alertdialog]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(rows.first(), 'the list shows the new status').toContainText('Perlu pembetulan');
  await expect(page.locator(`#rows button[aria-label="Buka ${id}"]`), 'focus returns to the row button').toBeFocused();
});

test('drawer: previous and next walk the list, also with the arrow keys', async ({ page, stack }) => {
  const a = await submitApplication(stack, { email: 'satu@example.my', profil: { nama: 'Organisasi Satu' } });
  const b = await submitApplication(stack, { email: 'dua@example.my', profil: { nama: 'Organisasi Dua' } });
  await signIn(page, 'staf', STAF.email);
  await page.goto('/admin.html');
  await expect(page.locator('#rows tr')).toHaveCount(2);
  // "Perlu tindakan" lists the oldest submission first.
  await page.click(`#rows button[aria-label="Buka ${a}"]`);
  await expect(page.locator('#dr-title')).toHaveText(`Organisasi Satu (${a})`);
  await expect(page.locator('#dr-prev')).toBeDisabled();
  await expect(page.locator('#dr-next')).toBeEnabled();
  await page.click('#dr-next');
  await expect(page.locator('#dr-title')).toHaveText(`Organisasi Dua (${b})`);
  await expect(page.locator('#dr-next')).toBeDisabled();
  await page.locator('#drawer-in').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#dr-title')).toHaveText(`Organisasi Satu (${a})`);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#dr-title')).toHaveText(`Organisasi Dua (${b})`);
  // typing in a field does not move
  await page.locator('details.ask > summary').click();
  await page.locator('#tanya-q').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#dr-title')).toHaveText(`Organisasi Dua (${b})`);
  await page.click('#tutup');
  await expect(page.locator('#drawer-in')).toBeHidden();
});
