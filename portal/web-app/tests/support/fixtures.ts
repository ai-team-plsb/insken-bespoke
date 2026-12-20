// Shared Playwright setup. Import { test, expect } from here, not from '@playwright/test'.
// Each spec file gets its own local API (empty data) and its own page server, so files do not affect each other.
import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';
import { startApi, startProxy, PORTAL, type Api, type Proxy } from './stack';
import { BAR_POC, BAR_TEST } from '../../src/lib/format';

export { expect };
export type { Page };

export interface Stack { api: Api; proxy: Proxy; origin: string }
interface PageGuard {
  /** Declare a console error this test causes on purpose, for example expectErrors(/status of 401/). */
  expectErrors: (re: RegExp) => void;
}

export const test = base.extend<PageGuard, { stack: Stack }>({
  stack: [async ({}, use) => {
    const api = await startApi();
    const proxy = await startProxy(api.base);
    await use({ api, proxy, origin: proxy.origin });
    await proxy.stop();
    await api.stop();
  }, { scope: 'worker' }],
  baseURL: async ({ stack }, use) => { await use(stack.origin); },

  // Every test fails on a console error, a page error or a Content-Security-Policy violation it did not declare.
  expectErrors: [async ({ page }, use) => {
    const problems: string[] = [];
    const allowed: RegExp[] = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('__CSP__')) problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        console.log(`__CSP__ ${e.violatedDirective} blocked ${e.blockedURI || 'inline'} at ${e.documentURI} ${e.sample || ''}`);
      });
    });
    await use((re) => { allowed.push(re); });
    expect(problems.filter((t) => !allowed.some((re) => re.test(t))), 'unexpected console errors or CSP violations').toEqual([]);
  }, { auto: true }],
});

// ---------------------------------------------------------------- test data

export const STAF = { email: 'staf@example.my', bearer: 'Bearer local-staf:staf@example.my' };
export const pemohonBearer = (email: string) => 'Bearer local:' + email;

/** Call the local API directly: api(stack, 'GET', '/api/admin/applications', { bearer: STAF.bearer }). */
export async function api<T = any>(stack: Stack, method: string, p: string, o: { bearer?: string; body?: unknown } = {}): Promise<{ status: number; body: T }> {
  const r = await fetch(stack.origin + p, {
    method,
    headers: { ...(o.bearer ? { authorization: o.bearer } : {}), ...(o.body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  });
  const text = await r.text();
  return { status: r.status, body: (text ? JSON.parse(text) : {}) as T };
}

/** Values of a complete, valid application (the same ones the API tests use). Override any part. */
export const sampleProfil = () => ({
  nama: 'Kafe Harapan Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '202001012345', tarikhMula: '2020-03-15',
  statusOperasi: 'Beroperasi', misi: 'Memberi pekerjaan kepada OKU pendengaran.', kumpulanSasar: ['Orang Kelainan Upaya'],
  produk: 'Kafe', liputan: 'Lembah Klang', negeri: 'Selangor', bidang: 'Makanan dan Minuman',
});
export const sampleKewangan = () => ({
  tahunKewangan: '2025', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Kafe Harapan Sdn. Bhd.', noDalamAkaun: '202001012345',
  jumlahHasil: 1250000, hasilPerniagaanPct: 94, untungBersih: 180000, untungMisiPct: 55, sokonganPct: 12, bahanMentahPct: 8, pekerjaanPct: 62,
});
const SLOTS = ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit'];

/**
 * Create, upload and submit an application through the API, as a pemohon. Returns its id (status DIHANTAR).
 * Use it in a staff test that needs an application to work on.
 */
export async function submitApplication(stack: Stack, o: { email?: string; profil?: object; kewangan?: object } = {}): Promise<string> {
  const bearer = pemohonBearer(o.email || 'pemohon@example.my');
  const pdf = Buffer.from('%PDF-1.4 test');
  const created = await api<{ id: string; uploads: { slot: string; url: string; fields: Record<string, string> }[] }>(stack, 'POST', '/api/applications', {
    bearer,
    body: {
      profil: { ...sampleProfil(), ...o.profil }, kewangan: { ...sampleKewangan(), ...o.kewangan }, semakanKendiri: { sesuai: true, sebab: 'ok' },
      dokumen: SLOTS.map((slot) => ({ slot, name: slot + '.pdf', type: 'application/pdf', size: pdf.length })),
    },
  });
  if (created.status !== 201) throw new Error('create failed: ' + JSON.stringify(created));
  for (const u of created.body.uploads) {
    const form = new FormData();
    for (const [k, v] of Object.entries(u.fields)) form.append(k, v);
    form.append('file', new Blob([pdf], { type: 'application/pdf' }), u.slot + '.pdf');
    const r = await fetch(u.url, { method: 'POST', body: form });
    if (!r.ok) throw new Error(`upload ${u.slot} failed: ${r.status} ${await r.text()}`);
  }
  const sent = await api(stack, 'POST', `/api/applications/${created.body.id}/submit`, { bearer });
  if (sent.status !== 200) throw new Error('submit failed: ' + JSON.stringify(sent));
  return created.body.id;
}

/** Sign a browser page in without the login form (local mode tokens, CONTRACT 11). Call before page.goto. */
export async function signIn(page: Page, role: 'pemohon' | 'staf', email: string) {
  await page.addInitScript(([r, e]) => {
    sessionStorage.setItem(`semy.${r}.id`, (r === 'staf' ? 'local-staf:' : 'local:') + e);
    sessionStorage.setItem(`semy.${r}.email`, e);
  }, [role, email]);
}

/** Small files to upload in a test: { pdf, png } paths inside the test's own output folder. */
export function sampleFiles(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const pdf = path.join(dir, 'ok.pdf');
  const png = path.join(dir, 'ok.png');
  fs.writeFileSync(pdf, '%PDF-1.4 test');
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  return { pdf, png };
}
/** The real sample index (portal/samples/index.json). */
export const sampleIndex = () => JSON.parse(fs.readFileSync(path.join(PORTAL, 'samples', 'index.json'), 'utf8'));

// ---------------------------------------------------------------- checks every page must pass

/** The environment bar (CONTRACT 12): poc text first, test text and the Dokumen Contoh link when env is test. */
export async function checkShell(page: Page, stack: Stack, p: string) {
  const bar = page.locator('.pocbar');
  const link = page.locator('#nav-contoh');
  stack.proxy.state.env = 'poc';
  await page.goto(p);
  await expect(bar, `${p} env poc: poc bar text`).toHaveText(BAR_POC);
  if (await link.count()) await expect(link, `${p} env poc: no Dokumen Contoh link`).toBeHidden();
  const pocBg = await bar.evaluate((e) => getComputedStyle(e).backgroundColor);

  stack.proxy.state.env = 'test';
  await page.goto(p);
  await expect(bar, `${p} env test: test bar text`).toHaveText(BAR_TEST);
  await expect(bar, `${p} env test: .pocbar--test class`).toHaveClass(/pocbar--test/);
  if (await link.count()) {
    await expect(link, `${p} env test: visible Dokumen Contoh link`).toBeVisible();
    await expect(link).toHaveText('Dokumen Contoh');
    await expect(link).toHaveAttribute('href', '/contoh.html');
  }
  expect(await bar.evaluate((e) => getComputedStyle(e).backgroundColor), `${p}: test bar colour differs from the poc bar`).not.toBe(pocBg);
  const ratio = await bar.evaluate((e) => {
    const rgb = (s: string) => s.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const cs = getComputedStyle(e);
    const a = lum(rgb(cs.color)), b = lum(rgb(cs.backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(ratio, `${p}: test bar text contrast (needs 4.5:1)`).toBeGreaterThanOrEqual(4.5);
}

/** Visual system: SEMy images load, Open Sans is used, no visible text below 12 px. Call on a loaded page. */
export async function checkBrand(page: Page, label: string, minImgs = 1) {
  const b = await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = [...document.images].filter((i) => i.src.includes('/assets/brand/'));
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    const vis = [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
    return {
      imgs: imgs.length,
      broken: imgs.filter((i) => !i.naturalWidth).map((i) => i.src),
      font: document.fonts.check('600 16px "Open Sans"') && getComputedStyle(document.body).fontFamily.startsWith('"Open Sans"'),
      small: vis.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.tagName.toLowerCase() + '.' + String(e.className).slice(0, 40)),
    };
  });
  expect(b.broken, `${label}: SEMy brand images load`).toEqual([]);
  expect(b.imgs, `${label}: number of SEMy brand images`).toBeGreaterThanOrEqual(minImgs);
  expect(b.font, `${label}: Open Sans loaded and used`).toBe(true);
  expect(b.small, `${label}: no visible text below 12 px`).toEqual([]);
}

/** No sideways scroll on a phone (390 px wide). Restores 1280 px afterwards. */
export async function checkNoSidewaysScroll(page: Page, label: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `${label}: no sideways scroll at 390 px`).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 800 });
}

/** Every visible field has a label; every link and button has a name. */
export async function checkNames(page: Page, label: string) {
  const r = await page.evaluate(() => {
    const shown = (e: Element) => !e.closest('[hidden]') && e.getClientRects().length > 0;
    const fields = [...document.querySelectorAll<HTMLInputElement>('input:not([type=hidden]),select,textarea')].filter(shown)
      .filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby'))
      .map((e) => e.outerHTML.slice(0, 80));
    const links = [...document.querySelectorAll('a[href],button')].filter(shown)
      .filter((e) => !(e.textContent!.trim() || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby')))
      .map((e) => e.outerHTML.slice(0, 80));
    return { fields, links };
  });
  expect(r.fields, `${label}: every field has a label`).toEqual([]);
  expect(r.links, `${label}: every link and button has a name`).toEqual([]);
}
