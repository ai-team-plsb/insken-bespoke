// Ruang pemohon: prefill, three pages, submit, Permohonan Saya, auto-fill, logout.
// Ported from the old browser test, section "pemohon: prefill, three pages" and the later checks on /pemohon.html.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, api, signIn, sampleFiles, checkShell, checkBrand, checkNoSidewaysScroll, checkNames, STAF, type Page } from './support/fixtures';

const MISI = 'Membantu belia <b>kurang</b> bernasib baik.';
const NAMA = 'Koperasi Contoh <i>Bhd</i>';
const NO = 'SSM-20240001';

/** Type into a field by its id, whatever the control is (text, number, date, select). */
async function set(page: Page, sel: string, v: string | number) {
  const loc = page.locator(sel);
  if ((await loc.evaluate((e) => e.tagName)) === 'SELECT') await loc.selectOption(String(v));
  else await loc.fill(String(v));
}
const bearerStaf = { bearer: STAF.bearer };

test('pemohon.html: environment bar, brand, phone width, labels', async ({ page, stack }) => {
  await signIn(page, 'pemohon', 'bar@example.my');
  await checkShell(page, stack, '/pemohon.html');
  stack.proxy.state.env = 'poc';
  await page.goto('/pemohon.html');
  await expect(page.locator('#siapa'), 'pemohon.html shows the signed-in e-mail').toHaveText('bar@example.my');
  await expect(page.locator('.brand small'), 'subtitle of the header').toHaveText('RUANG PEMOHON');
  await checkBrand(page, 'pemohon.html', 1);
  await checkNoSidewaysScroll(page, 'pemohon.html');
  await checkNames(page, 'pemohon.html');
  await expect(page.locator('#nav-baru'), 'Permohonan Baru is the current page').toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#nav-saya')).toHaveAttribute('aria-current', 'false');
});

test('pemohon.html: three pages, document slots, submit, Permohonan Saya, auto-fill', async ({ page, stack }, testInfo) => {
  const cfg = (await api(stack, 'GET', '/api/config')).body;
  const sasar: string[] = cfg.profileFields.find((f: { key: string }) => f.key === 'kumpulanSasar').options;
  const files = sampleFiles(testInfo.outputPath('files'));
  const seed = {
    badanPendaftaran: 'SSM', tarikhMula: '2024-01-15', statusOperasi: 'Beroperasi', misi: MISI, kumpulanSasar: [sasar[0], sasar[8]],
    hasilPerniagaanPct: 40, untungBersih: 12000, untungMisiPct: 60, sokonganPct: 30, bahanMentahPct: 10, pekerjaanPct: 20,
  };
  // The landing page leaves its values in sessionStorage; plant them once, so a later reload does not bring them back.
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('t_seeded')) return;
    sessionStorage.setItem('t_seeded', '1');
    sessionStorage.setItem('semy_semak', JSON.stringify(s));
  }, seed);
  await signIn(page, 'pemohon', 'pemohon@example.my');
  await page.goto('/pemohon.html');

  // ---- prefill and page 1
  await expect(page.locator('#pp-nama')).toBeVisible();
  await expect(page.locator('#pp-badanPendaftaran')).toHaveValue('SSM');
  await expect(page.locator('#pp-tarikhMula')).toHaveValue('2024-01-15');
  await expect(page.locator('#pp-statusOperasi')).toHaveValue('Beroperasi');
  await expect(page.locator('#pp-misi')).toHaveValue(MISI);
  await expect(page.locator('[id^=pp-kumpulanSasar-]:checked')).toHaveCount(2);
  await expect(page.locator('#pk-hasilPerniagaanPct')).toHaveValue('40');
  await expect(page.locator('#pk-untungBersih')).toHaveValue('12000');
  await expect(page.locator('#pk-pekerjaanPct')).toHaveValue('20');
  await expect(page.locator('#p1 b, #p1 i'), 'misi with HTML is a text value, not parsed').toHaveCount(0);
  await expect(page.locator('#hal-lbl'), 'page 1 of 3').toHaveText('Halaman 1 dari 3 (33%)');
  await expect(page.locator('#hal-bar')).toHaveAttribute('style', /width:\s*33%/);
  await expect(page.locator('#p1')).toBeVisible();
  await expect(page.locator('#p2')).toBeHidden();
  await expect(page.locator('#b-back')).toBeHidden();
  await checkNames(page, 'pemohon page 1');
  await page.locator('#b-next').click();
  await expect(page.locator('#p1'), 'page 1 blocks Seterusnya while required fields are empty').toBeVisible();
  await expect(page.locator('#pp-nama-err')).toBeVisible();
  await expect(page.locator('#pp-sum'), 'the error summary takes the focus').toBeFocused();
  await set(page, '#pp-nama', NAMA); await set(page, '#pp-noPendaftaran', NO); await set(page, '#pp-produk', 'Roti'); await set(page, '#pp-liputan', 'Selangor');
  await set(page, '#pp-negeri', 'Selangor'); await set(page, '#pp-bidang', 'Peruncitan');
  await checkNoSidewaysScroll(page, 'pemohon page 1');

  // ---- page 2
  await page.locator('#b-next').click();
  await expect(page.locator('#p2')).toBeVisible();
  await expect(page.locator('#hal-lbl'), 'page 2 of 3').toHaveText('Halaman 2 dari 3 (67%)');
  await expect(page.locator('#p1')).toBeHidden();
  await expect(page.locator('#b-back'), 'back button shown').toBeVisible();
  await checkNames(page, 'pemohon page 2');
  await page.locator('#b-next').click();
  await expect(page.locator('#p2'), 'page 2 blocks Seterusnya while required fields are empty').toBeVisible();
  await expect(page.locator('#pk-tahunKewangan-err')).toBeVisible();
  await set(page, '#pk-tahunKewangan', '2025'); await set(page, '#pk-jenisAkaun', 'Pengurusan'); await set(page, '#pk-namaDalamAkaun', 'Koperasi Contoh');
  await set(page, '#pk-noDalamAkaun', NO); await set(page, '#pk-jumlahHasil', 250000);
  await checkNoSidewaysScroll(page, 'pemohon page 2');
  await page.locator('#b-back').click();
  await expect(page.locator('#p1')).toBeVisible();
  await expect(page.locator('#pp-nama'), 'back keeps what was typed').toHaveValue(NAMA);

  // ---- page 3
  await page.locator('#b-next').click(); await expect(page.locator('#p2')).toBeVisible();
  await page.locator('#b-next').click(); await expect(page.locator('#p3')).toBeVisible();
  await expect(page.locator('#hal-lbl'), 'page 3 of 3').toHaveText('Halaman 3 dari 3 (100%)');
  await expect(page.locator('#b-next')).toBeHidden();
  await expect(page.locator('#b-hantar')).toHaveText('Hantar Permohonan');
  await expect(page.locator('#kad-tajuk'), 'the self-check result card shows the tier').toHaveText(/^Layak: /);
  await page.locator('#b-hantar').click();
  await expect(page.locator('#hantar-err'), 'missing documents block submit').toContainText('Lengkapkan semua dokumen wajib');
  const bad = path.join(testInfo.outputPath('files'), 'bad2.txt');
  fs.writeFileSync(bad, 'x');
  await page.setInputFiles('#doc-sijil', bad);
  await expect(page.locator('#doc-sijil-err'), 'wrong file type shows an error').toContainText('jenis fail tidak diterima');
  for (const s of ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit']) await page.setInputFiles('#doc-' + s, files.pdf);
  await page.setInputFiles('#doc-laporan_impak', files.png);
  await expect(page.locator('#doc-sijil-err')).toBeHidden();
  await expect(page.locator('#kad-dok-kira'), 'four required documents and an optional PNG chosen, card shows 4 of 4').toContainText('4 daripada 4');
  await checkNames(page, 'pemohon page 3');
  await page.locator('#b-hantar').click();
  await expect(page.locator('#hantar-err'), 'akuan must be ticked').toHaveText('Sila tandakan pengesahan.');
  await expect(page.locator('#akuan')).toBeFocused();
  await checkNoSidewaysScroll(page, 'pemohon page 3');

  // ---- submit
  await page.locator('#akuan').check();
  await page.locator('#b-hantar').click();
  await expect(page.locator('#v-selesai')).toBeVisible();
  const id = (await page.locator('#done-id').textContent())!;
  expect(id, 'application id shown').toMatch(/^A-\d{8}-[A-Z0-9]{6}$/);
  await expect(page.locator('#prog li .st.ok'), 'every step of the progress list is done').toHaveCount(7);
  const list0 = (await api(stack, 'GET', '/api/admin/applications', bearerStaf)).body;
  expect(list0.items.length === 1 && list0.items[0].id === id && list0.items[0].status === 'DIHANTAR', 'API holds exactly one submitted application').toBe(true);
  const det0 = (await api(stack, 'GET', '/api/admin/applications/' + id, bearerStaf)).body;
  expect(Object.keys(det0.record.dokumen).length === 5 && det0.record.profil.negeri === 'Selangor' && det0.record.profil.bidang === 'Peruncitan' && det0.record.profil.nama === NAMA,
    'record has 5 documents, negeri, bidang and nama').toBe(true);
  const docRes = await fetch(det0.dokumenUrl.sijil);
  expect(docRes.ok && (await docRes.text()).startsWith('%PDF'), 'uploaded document downloads').toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem('semy_semak')), 'semy_semak cleared after submit').toBeNull();

  // ---- Permohonan Saya
  await page.locator('#done-saya').click();
  await expect(page.locator('#saya-rows tr[data-id]')).toHaveCount(1);
  await expect(page.locator('#saya-rows tr[data-id] .pill'), 'shows the application as Dihantar').toHaveText('Dihantar');
  await expect(page.locator('#saya-rows tr[data-id]')).toHaveAttribute('data-id', id);
  await expect(page.locator('#saya-empty')).toBeHidden();
  await expect(page.locator('#saya-rows b, #saya-rows i'), 'applicant text is not parsed as HTML').toHaveCount(0);
  await expect(page.locator('#saya-rows')).toContainText(NAMA);
  await expect(page.locator('#saya-rows .st-help'), 'the status says what happens next').toHaveText('Diterima. INSKEN akan menyaring permohonan anda.');
  await expect(page.locator('#nav-saya')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#h-saya')).toBeFocused();
  await checkNames(page, 'pemohon Permohonan Saya');
  await checkNoSidewaysScroll(page, 'pemohon Permohonan Saya');
  await checkBrand(page, 'pemohon.html', 1);
  await page.locator(`#saya-rows button[aria-label="Butiran ${id}"]`).click();
  await expect(page.locator('#sd-sejarah li')).toHaveCount(2);
  await expect(page.locator('#sd-sejarah'), 'details show the status history (Draf, Dihantar)').toContainText('Draf');
  await expect(page.locator('#sd-sejarah')).toContainText('Dihantar');
  await expect(page.locator('#sd-h')).toBeFocused();
  await checkNoSidewaysScroll(page, 'pemohon Permohonan Saya details');
  // A second visit to the list loads it again.
  await page.locator('#nav-baru').click();
  await expect(page.locator('#v-saya')).toBeHidden();
  await page.locator('#nav-saya').click();
  await expect(page.locator('#saya-rows tr[data-id]'), 'nav-saya: the list still shows the application').toHaveCount(1);
  await expect(page.locator('#saya-rows')).toContainText(id);

  // ---- auto-fill from a document on a fresh form (the fake AI returns a fixed example)
  await page.goto('/pemohon.html');
  await expect(page.locator('#isi-go')).toBeAttached();
  await expect(page.locator('#pp-nama')).toBeVisible();
  await page.locator('#isi > summary').click();
  await page.setInputFiles('#isi-sijil', files.pdf);
  await page.locator('#isi-go').click();
  await expect(page.locator('#isi-msg')).toContainText('Diisi daripada dokumen', { timeout: 20_000 });
  await expect(page.locator('#pp-nama'), 'empty fields filled from the document').toHaveValue('Contoh Isian Automatik Sdn. Bhd.');
  await expect(page.locator('#pp-noPendaftaran')).toHaveValue('201901000123');
  await expect(page.locator('#doc-sijil-st'), 'the chosen file is reused in the Dokumen slot').toContainText('ok.pdf');
  await expect(page.locator('#isi-go')).not.toHaveAttribute('aria-busy', 'true');
  await checkNames(page, 'pemohon auto-fill');
  await checkNoSidewaysScroll(page, 'pemohon auto-fill');
});

test('pemohon.html: auto-fill without a file asks for one', async ({ page }) => {
  await signIn(page, 'pemohon', 'isi@example.my');
  await page.goto('/pemohon.html');
  await page.locator('#isi > summary').click();
  await page.locator('#isi-go').click();
  await expect(page.locator('#isi-msg')).toHaveText('Pilih sekurang-kurangnya satu dokumen.');
});

test('pemohon.html: #saya opens Permohonan Saya with the empty note', async ({ page }) => {
  await signIn(page, 'pemohon', 'kosong@example.my');
  await page.goto('/pemohon.html#saya');
  await expect(page.locator('#v-saya')).toBeVisible();
  await expect(page.locator('#v-borang')).toBeHidden();
  await expect(page.locator('#saya-empty')).toContainText('Belum ada permohonan');
  await expect(page.locator('#saya-empty')).toContainText('Tekan "Permohonan Baru" untuk memohon penarafan perusahaan sosial.');
  await page.locator('#saya-baru').click();
  await expect(page.locator('#v-borang')).toBeVisible();
  await expect(page.locator('#h-borang')).toBeFocused();
});

test('pemohon.html: logout clears the session; without a session it goes to login.html', async ({ page }) => {
  await page.goto('/login.html');
  await page.evaluate(() => { sessionStorage.setItem('semy.pemohon.id', 'local:keluar@example.my'); sessionStorage.setItem('semy.pemohon.email', 'keluar@example.my'); });
  await page.goto('/pemohon.html');
  await expect(page.locator('#keluar')).toBeVisible();
  await page.locator('#keluar').click();
  await page.waitForURL('**/index.html');
  expect(await page.evaluate(() => sessionStorage.getItem('semy.pemohon.id')), 'logout clears the pemohon session and returns to the landing page').toBeNull();
  await page.goto('/pemohon.html');
  await page.waitForURL('**/login.html');
});
