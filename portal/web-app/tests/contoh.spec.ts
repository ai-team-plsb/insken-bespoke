// Dokumen Contoh (CONTRACT 13). Ported from the old browser test, section "contoh.html".
import { test, expect, api, sampleIndex, checkShell, checkBrand, checkNoSidewaysScroll, checkNames } from './support/fixtures';

test('contoh.html: environment bar, brand, phone width', async ({ page, stack }) => {
  await checkShell(page, stack, '/contoh.html');
  await checkBrand(page, 'contoh.html', 1);
  await checkNoSidewaysScroll(page, 'contoh.html');
});

test('contoh.html shows every sample set with files and values', async ({ page, stack }) => {
  const idx = sampleIndex();
  const cfg = (await api(stack, 'GET', '/api/config')).body;
  const allFields = [...cfg.profileFields, ...cfg.financialFields];
  await page.goto('/contoh.html');
  const sets = page.locator('#sets .card.set');
  await expect(sets, 'one card per set').toHaveCount(idx.sets.length);
  await expect(page.locator('#nota'), 'the catatan from index.json').toHaveText(idx.catatan);

  for (const s of idx.sets) {
    const panel = sets.filter({ has: page.locator('h2', { hasText: s.nama }) });
    await expect(panel, `set "${s.nama}" shown with its name`).toHaveCount(1);
    await expect(panel.locator('.pill'), `set "${s.id}": expected result`).toHaveText('Keputusan dijangka: ' + s.jangkaan);
    if (s.penerangan) await expect(panel, `set "${s.id}": description`).toContainText(s.penerangan);

    const links = await panel.locator('ul.files a').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href')!, text: a.textContent! })));
    expect(links.map((l) => l.href), `set "${s.id}": one download link per file`)
      .toEqual(s.fail.map((f: { path: string }) => '/samples/' + f.path.split('/').map(encodeURIComponent).join('/')));
    for (const l of links) {
      expect(l.text, `set "${s.id}": download links say what they do`).toMatch(/^Muat turun .+ \((PDF|PNG|JPG)\)$/);
      expect((await fetch(stack.origin + l.href)).ok, `download ${l.href} answers`).toBe(true);
    }

    const rows = await panel.locator('dl.sum dt').evaluateAll((dts) => dts.map((t) => [t.textContent!, t.nextElementSibling!.textContent!]));
    for (const vals of [s.angka.profil, s.angka.kewangan]) {
      for (const [k, v] of Object.entries(vals || {})) {
        const f = allFields.find((x: { key: string }) => x.key === k) || { label: k, type: 'text' };
        const row = rows.find((r) => r[0] === f.label);
        expect(row, `set "${s.id}": value ${k} uses the config label "${f.label}"`).toBeTruthy();
        if (f.type === 'money') expect(row![1], `${k} as RM 1,234.50`).toBe('RM ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }));
        if (f.type === 'pct') expect(row![1], `${k} as 60.25%`).toBe(Number(v) + '%');
      }
    }
  }

  const lain = idx.lain || [];
  await expect(page.locator('#lain-list a'), 'the extra files').toHaveCount(lain.length);
  if (lain.length) await expect(page.locator('#lain')).toBeVisible();
  await checkNames(page, 'contoh.html');
});

test('contoh.html: plain BM note when index.json is missing', async ({ page, stack, expectErrors }) => {
  stack.proxy.state.samples = 'off';
  expectErrors(/status of 404/);
  try {
    await page.goto('/contoh.html');
    await expect(page.locator('#err')).toHaveText('Dokumen contoh tidak tersedia dalam persekitaran ini.');
    await expect(page.locator('#sets .card.set')).toHaveCount(0);
  } finally {
    stack.proxy.state.samples = 'on';
  }
});
