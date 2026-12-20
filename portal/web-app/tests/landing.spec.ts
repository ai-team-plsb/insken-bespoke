// Landing page. Ported from the old browser test: shell checks for /index.html, "landing: programmes", "landing: self-check".
import { test, expect, api, signIn, sampleFiles, checkShell, checkBrand, checkNoSidewaysScroll, checkNames } from './support/fixtures';

const MISI = 'Membantu belia <b>kurang</b> bernasib baik.';

test('index.html: environment bar, brand, phone width', async ({ page, stack }) => {
  await checkShell(page, stack, '/index.html');
  // logo, hero, 4 ciri icons, 2 footer logos
  await checkBrand(page, 'index.html', 8);
  await checkNoSidewaysScroll(page, 'index.html');
  await expect(page.locator('#hint-contoh'), 'env test: hint to Dokumen Contoh').toBeVisible();
  await expect(page.locator('#foot-contoh'), 'env test: footer link to Dokumen Contoh').toBeVisible();
});

test('landing: programmes, filters, Tentang lists, signed-out links', async ({ page, stack }) => {
  const prog = (await (await fetch(stack.origin + '/data/program.json')).json()).program;
  await page.goto('/index.html');
  const cards = page.locator('#p-list .prog');
  await expect(cards.first()).toBeVisible();
  await expect(page.locator('#semak-fields .field').nth(5)).toBeVisible();
  expect(prog.length, 'landing: 52 programmes').toBe(52);
  await expect(page.locator('#st-prog'), 'count shown in #st-prog').toHaveText('52');
  await expect(cards, 'landing: 9 programmes first').toHaveCount(9);
  await expect(page.locator('#p-more'), '"Lihat lagi" shown').toBeVisible();
  await expect(page.locator('#p-more')).toHaveText(`Lihat lagi (${prog.length - 9})`);
  await page.click('#p-more');
  await expect(cards, 'landing: "Lihat lagi" shows 9 more').toHaveCount(18);

  const jenis = prog[0].jenis;
  const nJenis = prog.filter((p: { jenis: string }) => p.jenis === jenis).length;
  await page.selectOption('#p-jenis', jenis);
  await expect(cards, `landing: type filter "${jenis}"`).toHaveCount(Math.min(9, nJenis));
  await page.selectOption('#p-jenis', '');

  const word = (prog[3].lokasi || prog[3].tajuk).split(/[\s,]+/).find((w: string) => w.length > 3) || prog[3].tajuk.slice(0, 4);
  const nWord = prog.filter((p: { tajuk?: string; lokasi?: string }) => `${p.tajuk || ''} ${p.lokasi || ''}`.toLowerCase().includes(word.toLowerCase())).length;
  await page.fill('#p-cari', word);
  await expect(cards, `landing: search "${word}"`).toHaveCount(Math.min(9, nWord));
  await page.fill('#p-cari', 'zzzz-tiada-program');
  await expect(cards, 'landing: no match shows no card').toHaveCount(0);
  await expect(page.locator('#p-list .empty'), 'landing: no match shows the empty note').toHaveCount(1);
  await expect(page.locator('#p-more')).toBeHidden();
  await page.fill('#p-cari', '');

  expect(await page.locator('#l-matlamat li,#l-sasar li,#l-tahap li').count(), 'landing: Tentang lists filled').toBeGreaterThan(10);
  for (const id of ['nav-login', 'nav-mohon', 'hero-mohon']) await expect(page.locator('#' + id), `landing: signed-out #${id} goes to /login.html`).toHaveAttribute('href', '/login.html');
});

test('landing: a signed-in pemohon gets links to the application', async ({ page }) => {
  await signIn(page, 'pemohon', 'ada@example.my');
  await page.goto('/index.html');
  await expect(page.locator('#nav-login')).toHaveText('Permohonan Saya');
  await expect(page.locator('#nav-login')).toHaveAttribute('href', '/pemohon.html#saya');
  for (const id of ['nav-mohon', 'hero-mohon']) await expect(page.locator('#' + id)).toHaveAttribute('href', '/pemohon.html');
});

test('landing: programme list that cannot load shows a plain BM note', async ({ page, expectErrors }) => {
  expectErrors(/status of 404/);
  await page.route('**/data/program.json', (r) => r.fulfill({ status: 404, body: 'x' }));
  await page.goto('/index.html');
  await expect(page.locator('#p-err')).toHaveText('Senarai program tidak dapat dimuatkan. Cuba lagi nanti.');
  await expect(page.locator('#p-more')).toBeHidden();
});

test('landing: self-check with the real rules, document slots, result cards', async ({ page, stack }, info) => {
  const { pdf, png } = sampleFiles(info.outputPath('files'));
  const cfg = (await api(stack, 'GET', '/api/config')).body;
  await page.goto('/index.html');
  await expect(page.locator('#semak-fields .field').nth(5)).toBeVisible();
  await checkNames(page, 'index.html');

  await page.click('#btn-semak');
  await expect(page.locator('#sk-misi-err'), 'self-check: empty form shows field errors').toBeVisible();
  await expect(page.locator('#sk-badanPendaftaran-err')).toBeVisible();
  await expect(page.locator('#hasil'), 'no result').toBeHidden();
  await expect(page.locator('#sk-sum'), 'self-check: error summary gets focus').toBeFocused();
  await expect(page.locator('#sk-sum a[href="#sk-misi"]'), 'summary links to each field').toHaveCount(1);
  await page.fill('#sk-misi', 'x');
  await expect(page.locator('#sk-misi-err'), 'self-check: a field error clears as soon as the field is changed').toBeHidden();
  await expect(page.locator('#sk-sum a[href="#sk-misi"]')).toHaveCount(0);

  await page.selectOption('#sk-badanPendaftaran', 'SSM');
  await page.fill('#sk-tarikhMula', '2024-01-15');
  await page.selectOption('#sk-statusOperasi', 'Beroperasi');
  await page.fill('#sk-misi', MISI);
  await page.click('#sk-kumpulanSasar-0');
  await page.click('#sk-kumpulanSasar-8');
  for (const [k, v] of [['hasilPerniagaanPct', 5], ['untungBersih', 12000], ['untungMisiPct', 60], ['sokonganPct', 30], ['bahanMentahPct', 10], ['pekerjaanPct', 20]]) await page.fill('#sk-' + k, String(v));
  await expect(page.locator('#sk-keahlianKoperasiPct'), 'self-check: keahlian koperasi field hidden for SSM').toBeHidden();
  await page.selectOption('#sk-badanPendaftaran', 'SKM');
  await expect(page.locator('#sk-keahlianKoperasiPct'), 'self-check: keahlian koperasi field appears for SKM').toBeVisible();
  await expect(page.locator('#sk-komunitiManfaat-ya'), 'self-check: komuniti field appears for SKM').toBeVisible();
  await page.selectOption('#sk-badanPendaftaran', 'SSM');

  // a document of the wrong type
  await page.setInputFiles('#sk-doc-sijil', { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('bukan pdf') });
  await expect(page.locator('#sk-doc-sijil-err'), 'document slot: .txt file shows a plain BM type error').toContainText('jenis fail tidak diterima');
  await expect(page.locator('#sk-doc-sijil-st'), 'and is not kept').toHaveText('Belum dipilih');
  await checkNoSidewaysScroll(page, 'index.html filled');

  await page.click('#btn-semak');
  await expect(page.locator('#kad-tajuk'), 'real rules: 5% trading income gives "Belum layak"').toHaveText('Belum layak');
  await expect(page.locator('#hasil-h'), 'the result heading gets the focus').toBeFocused();
  await expect(page.locator('#kad-tahap'), 'tidak sesuai: no tier detail').toHaveCount(0);
  expect((await page.locator('#kad-sebab').textContent())!.length, 'tidak sesuai: reason shown').toBeGreaterThan(5);
  expect(await page.locator('#kad-kriteria li').count(), 'tidak sesuai: criteria listed').toBeGreaterThan(3);
  await expect(page.locator('#kad-kriteria li', { hasText: 'GAGAL' }).first(), 'with at least one GAGAL').toBeAttached();
  await expect(page.locator('#kad-pill .pill'), 'tidak sesuai: 3 tier pills').toHaveCount(3);
  await expect(page.locator('#kad-pill .pill.ok'), 'none ok').toHaveCount(0);
  await expect(page.locator('#kad-pill .pill[data-tahap]')).toHaveCount(3);
  await expect(page.locator('#kad-dok-tajuk'), 'document card: belum lengkap').toContainText('Dokumen belum lengkap');
  await expect(page.locator('#kad-dok-kira'), 'document card: 0 of 3').toHaveText('0 daripada 3 dokumen diterima.');
  await expect(page.locator('#btn-mohon'), 'btn-mohon plain when not layak').toHaveText('Log masuk dan mohon');
  let saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('semy_semak')!));
  expect(saved, 'semy_semak saved after the check').toMatchObject({ hasilPerniagaanPct: 5, badanPendaftaran: 'SSM', misi: MISI });
  await expect(page.locator('#hasil').locator('b,i,u'), 'result card: applicant text is not parsed as HTML').toHaveCount(0);

  await page.click('#btn-ulang');
  await page.fill('#sk-hasilPerniagaanPct', '40');
  for (const s of ['sijil', 'tujuan']) await page.setInputFiles('#sk-doc-' + s, pdf);
  await page.setInputFiles('#sk-doc-akaun_pengurusan', png);
  await expect(page.locator('#kad-dok-kira'), 'document slots: good PDF and PNG accepted, card updates to 3 of 3').toHaveText('3 daripada 3 dokumen diterima.');
  await expect(page.locator('#sk-doc-sijil-err'), 'error cleared').toBeHidden();
  await expect(page.locator('#kad-dok-tajuk')).toContainText('Dokumen lengkap');

  await page.click('#btn-semak');
  await expect(page.locator('#kad-tajuk')).toHaveText(/^Layak: /);
  const sasar = cfg.profileFields.find((f: { key: string }) => f.key === 'kumpulanSasar').options;
  const chk = (await api(stack, 'POST', '/api/check', { body: {
    profil: { badanPendaftaran: 'SSM', tarikhMula: '2024-01-15', statusOperasi: 'Beroperasi', misi: MISI, kumpulanSasar: [sasar[0], sasar[8]] },
    kewangan: { hasilPerniagaanPct: 40, untungBersih: 12000, untungMisiPct: 60, sokonganPct: 30, bahanMentahPct: 10, pekerjaanPct: 20 },
  } })).body;
  expect(chk.sesuai && !!chk.tahap, 'real rules: 40% is layak').toBe(true);
  await expect(page.locator('#kad-tajuk'), 'the card names the tier of the API').toHaveText('Layak: ' + chk.tahap.ringkas);
  await expect(page.locator('#kad-tahap'), 'sesuai: tier name, validity and fee line shown').toContainText(chk.tahap.nama);
  await expect(page.locator('#kad-pill .pill')).toHaveCount(3);
  await expect(page.locator(`#kad-pill .pill.ok[data-tahap=${chk.tahap.id}]`), 'sesuai: the reached tier is ok').toHaveCount(1);
  await expect(page.locator('#kad-pill .pill.ok'), 'pills mark each tier as the API says').toHaveCount(chk.semua.filter((x: { layak: boolean }) => x.layak).length);
  await expect(page.locator('#kad-pill .pill.g')).toHaveCount(chk.semua.filter((x: { layak: boolean }) => !x.layak).length);
  expect(await page.locator('#kad-kriteria li').count(), 'sesuai: criteria listed').toBeGreaterThan(3);
  await expect(page.locator('#btn-mohon'), 'sesuai: btn-mohon names the tier').toHaveText('Log masuk dan mohon ' + chk.tahap.ringkas);
  await expect(page.locator('#btn-mohon'), 'and goes to /login.html').toHaveAttribute('href', '/login.html');
  saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('semy_semak')!));
  expect(saved.hasilPerniagaanPct, 'semy_semak updated after the second check').toBe(40);
  await checkNames(page, 'index.html with result');
  await checkNoSidewaysScroll(page, 'index.html with result');
});
