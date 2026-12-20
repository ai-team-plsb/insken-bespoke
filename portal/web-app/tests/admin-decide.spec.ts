// Staff area, second half: screen all, scorecard, decision, report, Bajet, Dashboard and the assistant.
// Ported from the old browser test ("staff flow"). One flow on one application, as before.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, api, signIn, submitApplication, pemohonBearer, STAF, checkNoSidewaysScroll, checkNames, type Page } from './support/fixtures';

const toasts = '[data-sonner-toaster]';
const EMAIL = 'pemohon@example.my';
// Set a control that sits in a hidden tab, the way a person would have left it there.
const setHidden = (page: Page, sel: string, value: string) => page.locator(sel).evaluate((el, v) => {
  (el as HTMLSelectElement).value = v;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}, value);

test('screen all, scorecard, decision, report, bajet, dashboard, assistant', async ({ page, stack }) => {
  test.setTimeout(180_000);
  const id = await submitApplication(stack, { email: EMAIL });
  const cfg = (await api(stack, 'GET', '/api/config')).body;
  const detail = async () => (await api(stack, 'GET', '/api/admin/applications/' + id, { bearer: STAF.bearer })).body;
  await signIn(page, 'staf', STAF.email);
  await page.goto('/admin.html');

  // F7: screen all from the list
  const all = page.locator('#saring-semua');
  await expect(all, 'list: screen-all button counts submitted applications').toHaveText('Saring Semua yang Dihantar (1)');
  await all.click();
  await expect(page.locator('#dlg-t'), 'screen all: a confirm dialog states how many applications').toContainText('Saring 1 permohonan');
  await page.click('#dlg-no');
  await expect(page.locator('#dlg-t'), 'screen all: Batal closes the dialog').toBeHidden();
  await expect(page.locator('#saring-semua-st'), 'and starts nothing').toHaveText('');
  await expect(all).toBeVisible();
  await expect(all, 'focus returns to the button').toBeFocused();
  await all.click();
  await page.click('#dlg-ok');
  await expect(page.locator('#saring-semua-st')).toContainText('1 daripada 1', { timeout: 20_000 });
  await page.click(`#rows button[aria-label="Buka ${id}"]`);
  await expect(page.locator('#d-status')).toHaveText('Disaring', { timeout: 60_000 });

  const rec = (await detail()).record;
  const kc = rec.saringan.kadSkor;
  if (rec.saringan.bendera.length) await expect(page.locator('#v-butiran h3', { hasText: /^Bendera/ }), 'flag counts sit in the Bendera heading').toContainText(/amaran, \d+ maklumat/);
  else await expect(page.locator('#v-butiran'), 'no flags: says so').toContainText('Tiada bendera.');
  await expect(page.locator('#v-butiran'), 'the AI summary is labelled as advice').toContainText('Cadangan AI. Keputusan muktamad dibuat oleh staf.');

  // scorecard layout
  const tiers = kc.perTier;
  const topName = cfg.tiers.find((t: { id: string }) => t.id === kc.tahapLayak)?.ringkas;
  const nRows = tiers.reduce((n: number, t: { rows: unknown[] }) => n + t.rows.length, 0);
  for (const [w, minLab, minW] of [[1280, 300, 900], [390, 140, 280]]) {
    await page.setViewportSize({ width: w, height: 800 });
    const m = await page.evaluate(() => {
      const t = [...document.querySelectorAll('#v-butiran .tiers > section.tier')], r = t.map((x) => x.getBoundingClientRect());
      const lab = [...document.querySelectorAll('#v-butiran .tier .c-lab')].map((x) => x.getBoundingClientRect().width);
      return {
        n: t.length, stacked: r.every((x, i) => i === 0 || x.top >= r[i - 1].bottom - 1), minW: Math.min(...r.map((x) => x.width)), minLab: Math.min(...lab),
        rows: document.querySelectorAll('#v-butiran .tier tbody tr').length,
        top: t.filter((x) => x.classList.contains('is-top')).map((x) => x.querySelector('h4')!.textContent),
        ids: [...document.querySelectorAll('#v-butiran .tier tbody tr')].every((tr) => tr.querySelector('.c-id')!.textContent && tr.querySelector('.c-val') && tr.querySelector('.c-st .chip')),
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(m.n, `scorecard ${w}px: one card per tier`).toBe(tiers.length);
    expect(m.stacked, `scorecard ${w}px: cards stacked`).toBe(true);
    expect(m.minW, `scorecard ${w}px: each card at least ${minW}px wide`).toBeGreaterThanOrEqual(minW);
    expect(m.minLab, `scorecard ${w}px: criteria column at least ${minLab}px wide`).toBeGreaterThanOrEqual(minLab);
    expect(m.rows, `scorecard ${w}px: all criteria rows`).toBe(nRows);
    expect(m.ids, `scorecard ${w}px: rows keep id, value and status`).toBe(true);
    expect(m.over, `scorecard ${w}px: no sideways scroll`).toBeLessThanOrEqual(1);
    expect(m.top, `scorecard ${w}px: qualifying tier highlighted`).toEqual(topName ? [topName] : []);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await page.evaluate(() => [...document.querySelectorAll('#v-butiran .tier')].every((t) => (t.querySelector('.bar i') as HTMLElement).style.width !== '' && t.querySelector('caption.sr'))),
    'scorecard: progress bar widths set, tables have captions').toBe(true);

  // decision
  await expect(page.locator('#k-amt')).toBeEnabled();
  await expect(page.locator('#k-kat')).toHaveValue(kc.tahapLayak || 'tidak_layak');
  await page.fill('#k-amt', '25000');
  await page.check('#k-confirm');
  await page.click('#k-go');
  await expect(page.locator('#k-had'), 'decision: amount above RM 20,000 needs its own tick').toBeFocused();
  await expect(page.locator('#k-err')).toContainText('had biasa');
  await expect(page.locator('#k-confirm'), 'the deficit tick is kept').toBeChecked();
  await page.fill('#k-cat', 'Lulus saringan');
  await page.fill('#k-amt', '2500');
  await expect(page.locator('label[for=k-had]'), 'decision: changing the amount hides the limit tick').toBeHidden();
  await expect(page.locator('#k-confirm'), 'and clears the ticks').not.toBeChecked();
  await expect(page.locator('#k-projection'), 'decision: deficit warning').toContainText('melebihi bajet sebanyak RM 2,500');
  await expect(page.locator('label[for=k-confirm]'), 'and acknowledgement shown').toBeVisible();
  await page.click('#k-go');
  await expect(page.locator('#k-err'), 'decision: save blocked until the deficit is acknowledged').toBeVisible();
  await expect(page.locator('#k-confirm')).toBeFocused();
  await page.check('#k-confirm');
  await page.click('#k-go');
  await expect(page.locator('#d-status')).toHaveText('Disahkan');
  await expect(page.locator('#k-ok')).toBeVisible();
  await expect(page.locator('#btn-saring'), 'a decided application cannot be screened again').toBeDisabled();
  await expect(page.locator(toasts), 'decision: a toast names the application, category and amount').toContainText(/Keputusan disimpan: .*RM 2,500/);
  const det1 = await detail();
  const surat = (await api(stack, 'GET', `/api/applications/${id}/surat`, { bearer: pemohonBearer(EMAIL) })).body;
  const suratPdf = Buffer.from(await (await fetch(surat.url)).arrayBuffer());
  expect(suratPdf.subarray(0, 4).toString(), 'offer letter: PDF for the pemohon after approval').toBe('%PDF');
  expect(det1.record.keputusan, 'decision (kategori, catatan, amount) stored by the API').toMatchObject({ jumlahDisalurkan: 2500, kategori: kc.tahapLayak || 'tidak_layak', catatan: 'Lulus saringan' });
  await checkNames(page, 'admin.html drawer');

  // report
  await page.click('#btn-lap');
  const lap = page.locator('#lap-links a');
  await expect(lap).toHaveCount(2, { timeout: 30_000 });
  for (const a of await lap.evaluateAll((as) => as.map((x) => ({ href: (x as HTMLAnchorElement).href, rel: (x as HTMLAnchorElement).rel })))) {
    expect(a.rel, 'report links carry rel=noopener').toContain('noopener');
    const r = await fetch(a.href);
    const b = Buffer.from(await r.arrayBuffer());
    const kind = b.subarray(0, 4).toString() === '%PDF' ? 'pdf' : b.subarray(0, 2).toString() === 'PK' ? 'pptx' : 'unknown';
    expect(r.ok && kind !== 'unknown', `report file downloads: ${kind} ${b.length} bytes`).toBe(true);
  }

  await page.click('#tutup');
  await expect(page.locator('#drawer-in')).toBeHidden();
  await expect(page.locator('#rows tr'), 'admin list: a decided application leaves the "Perlu tindakan" queue').toHaveCount(0);
  await page.selectOption('#filter', '');
  await expect(page.locator('#rows tr').first(), 'the list shows Disahkan').toContainText('Disahkan');

  // bajet
  await page.click('#tabs [data-v=bajet]');
  await expect(page.locator('#bj-salur')).toHaveText('RM 2,500');
  await expect(page.locator('#bj-in')).toBeEnabled();
  await expect(page.locator('#bj-projection'), 'bajet: existing deficit warned').toContainText('melebihi bajet');
  await expect(page.locator('label[for=bj-confirm]'), 'no acknowledgement when the save does not make it worse').toBeHidden();
  await page.fill('#bj-in', '20000');
  await page.click('#bj-go');
  await expect(page.locator('#bj-bajet')).toHaveText('RM 20,000');
  await expect(page.locator('#bj-ok')).toBeVisible();
  await expect(page.locator('#bj-baki'), 'bajet baki is RM 17,500').toHaveText('RM 17,500');
  await checkNames(page, 'admin.html bajet');
  await checkNoSidewaysScroll(page, 'admin.html bajet');
  await expect(page.locator('#chat-open'), 'assistant hidden outside dashboard').toBeHidden();

  // dashboard
  const embed: string = (await api(stack, 'GET', '/api/admin/dashboard', { bearer: STAF.bearer })).body.embedUrl;
  await page.click('#tabs [data-v=dashboard]');
  if (/^https:\/\//i.test(embed)) await expect(page.locator('#dash'), 'dashboard: https embed url is shown in the frame').toHaveAttribute('src', embed);
  else {
    await expect(page.locator('#dash-msg'), 'dashboard: non-https embed url is refused, message shown').toHaveText('Dashboard tidak tersedia.');
    await expect(page.locator('#dash'), 'no frame').toBeHidden();
    expect(await page.locator('#dash').getAttribute('src'), 'the frame has no address').toBeNull();
  }
  await expect(page.locator('#d-kpi .kpi'), 'dashboard: four KPI tiles').toHaveCount(4);
  await expect(page.locator('#d-kpi .kpi b').first(), 'one application').toHaveText('1');
  await expect(page.locator('#d-bajet')).toContainText('baki RM 17,500');
  await expect(page.locator('#d-scope'), 'dashboard: unfiltered scope labelled').toHaveText('Angka permohonan: semua permohonan.');
  await setHidden(page, '#filter', 'DIHANTAR');
  await expect(page.locator('#d-kpi .kpi b').first(), 'dashboard: KPI tiles follow the list filter').toHaveText('0');
  await expect(page.locator('#d-scope')).toContainText('0 daripada 1');
  await setHidden(page, '#filter', '');
  await checkNoSidewaysScroll(page, 'admin.html dashboard');

  // assistant, summary mode
  const log = page.locator('#chat-log');
  await page.click('#chat-open');
  await expect(page.locator('#chat-basic')).toBeVisible();
  await expect(page.locator('#chat-input'), 'the question box has the focus').toBeFocused();
  await page.locator('#chat-choices button').nth(1).click();
  await expect(log, 'chat shows the saved budget balance').toContainText('Baki RM 17,500');
  await page.fill('#chat-input', 'Berapa jumlah permohonan?');
  await page.click('#chat-form button');
  await expect(log, 'chat counts submitted applications').toContainText('1 permohonan keseluruhan');
  await checkNoSidewaysScroll(page, 'dashboard assistant');
  await page.click('#chat-min');
  await expect(page.locator('#chat-panel')).toBeHidden();
  await page.click('#chat-open');
  await expect(log, 'minimise preserves conversation').toContainText('Baki RM 17,500');
  await page.click('#chat-close');
  await expect(log, 'close clears conversation').toHaveText('');

  // No signed URL leaves this test. Exercise the Quick handoff with a simulated SDK.
  await page.route('**/api/admin/dashboard/chat', (r) => r.fulfill({ json: { agentId: 'test-agent', embedUrl: 'https://ap-southeast-2.quicksight.aws.amazon.com/embedding/test/quick/chat' } }));
  await page.evaluate(() => {
    (window as any).QuickSightEmbedding = { createEmbeddingContext: async () => ({
      embedQuickChat(frame: any, options: any) {
        (window as any).testChat = options;
        frame.container.appendChild(document.createElement('iframe'));
        frame.onChange({ eventName: 'FRAME_LOADED' });
      },
    }) };
  });
  await page.click('#chat-open');
  await expect(page.locator('#chat-embed iframe')).toBeAttached();
  await expect(page.locator('#chat-status'), 'Quick frame load clears timeout without a content message').toHaveText('');
  expect(await page.evaluate(() => { const t = (window as any).testChat; return t.agentOptions.fixedAgentId === 'test-agent' && t.promptOptions.enablePrivateMode && !t.promptOptions.showWebSearch && !t.promptOptions.allowFileAttachments; }),
    'Quick chat pins the agent and uses private mode').toBe(true);
  await page.evaluate(() => (window as any).testChat.onMessage({ eventName: 'ERROR_OCCURRED' }));
  await expect(page.locator('#chat-retry'), 'Quick chat error offers a retry').toBeVisible();
  await expect(page.locator('#chat-embed iframe')).toHaveCount(0);
  await expect(page.locator('#v-dashboard'), 'Quick chat error leaves dashboard usable').toBeVisible();
  await page.click('#chat-retry');
  await expect(page.locator('#chat-embed iframe')).toBeAttached();
  await page.click('#tabs [data-v=bajet]');
  await expect(page.locator('#chat-panel'), 'tab switch removes chat').toBeHidden();
  await expect(page.locator('#chat-log > *')).toHaveCount(0);

  // the tables Quick reads
  const csv = fs.readFileSync(path.join(stack.api.dataDir, 'quick/applications/applications.csv'), 'utf8').trim().split('\n');
  const kategori = cfg.kategori.find((k: { id: string }) => k.id === (kc.tahapLayak || 'tidak_layak')).label;
  expect(csv.length, 'Quick applications table: header and one row').toBe(2);
  expect(csv[1], 'Quick applications table row').toContain('"DISAHKAN","1"');
  expect(csv[1]).toContain(`"${kategori}"`);
  expect(csv[1]).toContain('"2500"');
  const bud = fs.readFileSync(path.join(stack.api.dataDir, 'quick/budget/budget.csv'), 'utf8').trim().split('\n');
  expect(bud[1].startsWith('"20000","2500","17500"'), 'Quick budget table row: ' + bud[1]).toBe(true);
});
