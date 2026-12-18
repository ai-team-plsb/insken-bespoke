// Browser test (CONTRACT 16): node portal/web/test/browser.mjs
// Starts portal/api/local.mjs on a free port with an empty data folder, serves the pages through a proxy that adds the
// Content-Security-Policy header, drives headless Edge/Chrome through the pemohon and admin flows and exits non-zero on any failed
// check, unexpected console error or CSP violation.
// Env: BROWSER_PATH (browser executable), SHOTS_DIR (write screenshots there; none when unset).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startApi, startProxy, PORTAL } from './stack.mjs';
import { launch, connect } from './cdp.mjs';

const SHOTS = process.env.SHOTS_DIR || '';
const POC_BAR = 'POC - untuk ujian sahaja, bukan laman rasmi SEMy2030 / INSKEN.';
const TEST_BAR = 'PERSEKITARAN UJIAN - data rekaan sahaja. Jangan muat naik dokumen sebenar.';
let checks = 0, fails = 0;
// On GitHub Actions a failure is also written as an annotation, so it shows on the run page without opening the log.
const annotate = (msg) => { if (process.env.GITHUB_ACTIONS) console.log('::error title=Browser test::' + String(msg).replace(/%/g, '%25').replace(/\r?\n/g, '%0A').slice(0, 1500)); };
const ok = (cond, msg) => { checks++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) { fails++; annotate(msg); } };

let api, proxy, browser, c, scratch;
async function cleanup() {
  try { c?.close(); } catch { /* ignore */ }
  for (const f of [() => browser?.stop(), () => proxy?.stop(), () => api?.stop()]) { try { await f(); } catch (e) { console.log('cleanup: ' + e.message); } }
  if (scratch) fs.rmSync(scratch, { recursive: true, force: true });
}
const watchdog = setTimeout(async () => { console.log('FAIL watchdog: test took longer than 6 minutes'); await cleanup(); process.exit(1); }, 360000);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await cleanup(); process.exit(130); });

// A stand-in /samples/index.json, used only when portal/samples/index.json does not exist yet.
function makeStandIn(dir) {
  const pdf = '%PDF-1.4 stand-in\n';
  for (const [f, body] of [['kafe/sijil.pdf', pdf], ['kafe/tujuan.pdf', pdf], ['lain/imbasan.png', 'PNG']]) {
    fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({
    catatan: 'Dokumen contoh. Bukan dokumen sebenar.',
    sets: [{
      id: 'kafe', nama: 'CONTOH - Kafe Harapan Sdn. Bhd.', jangkaan: 'SE.Ac', penerangan: 'Kafe yang didaftarkan dengan SSM.',
      fail: [{ slot: 'sijil', label: 'Salinan sijil pendaftaran organisasi', path: 'kafe/sijil.pdf', type: 'application/pdf' }, { slot: 'tujuan', label: 'Dokumen tujuan', path: 'kafe/tujuan.pdf', type: 'application/pdf' }],
      angka: { profil: { badanPendaftaran: 'SSM', negeri: 'Selangor', tarikhMula: '2024-01-15' }, kewangan: { jumlahHasil: 1234567.5, untungMisiPct: 60.25, hasilPerniagaanPct: 40 } }
    }],
    lain: [{ label: 'Sijil (imbasan PNG)', path: 'lain/imbasan.png', type: 'image/png' }]
  }));
}

// In-page helpers used by several steps.
const UNLABELLED = `[...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(e=>!e.closest('[hidden]')).filter(e=>!(e.labels&&e.labels.length)&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>e.id||e.name||e.type)`;
const NAMELESS_LINKS = `[...document.querySelectorAll('a[href],button')].filter(e=>!e.closest('[hidden]')).filter(e=>!(e.textContent.trim()||e.getAttribute('aria-label'))).map(e=>e.outerHTML.slice(0,60))`;
// Visual system: SEMy images load, Open Sans is used, no visible text below 12 px.
const BRAND = `(async()=>{await document.fonts.ready;const imgs=[...document.images].filter(i=>i.src.includes('/assets/brand/'));
  const vis=[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
  const small=vis.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.tagName.toLowerCase()+(e.className?'.'+e.className:''));
  return {imgs:imgs.length,broken:imgs.filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src),font:document.fonts.check('600 16px "Open Sans"')&&getComputedStyle(document.body).fontFamily.startsWith('"Open Sans"'),small:[...new Set(small)].slice(0,5)}})()`;
const CONTRAST = `(()=>{const rgb=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number);const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(b)};const s=getComputedStyle(document.querySelector('.pocbar'));const a=lum(rgb(s.color)),b=lum(rgb(s.backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})()`;

try {
  scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'semy-web-scratch-'));
  api = await startApi();
  console.log(`INFO local API ${api.base}, data folder ${api.dataDir}${api.patched ? ' (patched copy of local.mjs: it fixes its data folder)' : ''}`);
  const realSamples = path.join(PORTAL, 'samples');
  const haveSamples = fs.existsSync(path.join(realSamples, 'index.json'));
  const standIn = path.join(scratch, 'samples');
  if (!haveSamples) makeStandIn(standIn);
  proxy = await startProxy(api.base, { sampleDirs: [haveSamples ? realSamples : standIn] });
  console.log(`INFO pages ${proxy.origin}; samples from ${haveSamples ? 'portal/samples' : 'a STAND-IN index.json'}`);
  console.log('INFO CSP ' + proxy.state.csp);
  browser = await launch();
  console.log('INFO browser ' + browser.exe);
  c = await connect(browser.port);
  const B = proxy.origin;
  const staf = { headers: { authorization: 'Bearer local-staf:staf@example.my' } };
  const getJson = async (p, init) => (await fetch(B + p, init)).json();
  fs.writeFileSync(path.join(scratch, 'ok.pdf'), '%PDF-1.4 test');
  const pdf = path.join(scratch, 'ok.pdf');
  const png = path.join(scratch, 'ok.png');
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const cfg = await getJson('/api/config');
  ok(proxy.state.csp.includes("script-src 'self'") && !/unsafe-/.test(proxy.state.csp), 'pages are served with the contract CSP (no unsafe-*)');
  console.log(`INFO config env: ${proxy.state.envAdded ? 'API sent no "env": STAND-IN, the proxy adds "test"' : JSON.stringify(cfg.env)}`);

  // ------------------------------------------------------------ shell: environment bar and nav link (CONTRACT 12)
  // Every page has the bar. Only pages with a #nav-contoh link get the link checks (login, admin pages have none).
  const barBg = {};
  async function shell(pages, tag) {
    proxy.state.env = 'poc';
    for (const p of pages) {
      await c.goto(B + p); await c.waitFor(`document.querySelector('.pocbar')`); await c.sleep(400);
      ok((await c.text('.pocbar')) === POC_BAR && (await c.ev(`(()=>{const a=document.getElementById('nav-contoh');return !a||a.hidden})()`)), `${tag} env poc ${p}: poc bar text, no Dokumen Contoh link`);
    }
    proxy.state.env = 'test';
    for (const p of pages) {
      await c.goto(B + p); await c.waitFor(`document.querySelector('.pocbar').textContent===${JSON.stringify(TEST_BAR)}`);
      barBg[p] = await c.ev(`getComputedStyle(document.querySelector('.pocbar')).backgroundColor`);
      const link = await c.ev(`(()=>{const a=document.getElementById('nav-contoh');return a?{hidden:a.hidden,text:a.textContent,href:a.getAttribute('href')}:null})()`);
      ok(!link || (!link.hidden && link.text === 'Dokumen Contoh' && link.href === '/contoh.html'), `${tag} env test ${p}: test bar text${link ? ' and visible Dokumen Contoh link' : ' (page has no Contoh link)'}`);
      ok(await c.ev(`!!document.querySelector('.pocbar--test')`), `${tag} env test ${p}: .pocbar--test class`);
    }
  }
  const noScroll = async (label) => { await c.viewport(390); ok((await c.overflowX()) <= 1, `${label}: no sideways scroll at 390 px`); await c.viewport(1280); };
  const unlabelled = async (label) => {
    const u = await c.ev(UNLABELLED); ok(u.length === 0, `${label}: every field has a label${u.length ? ' ' + JSON.stringify(u) : ''}`);
    const n = await c.ev(NAMELESS_LINKS); ok(n.length === 0, `${label}: every link and button has a name${n.length ? ' ' + JSON.stringify(n) : ''}`);
  };
  const count = (sel) => c.ev(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const brand = async (label, minImgs = 1) => {
    const b = await c.ev(BRAND);
    ok(b.imgs >= minImgs && b.broken.length === 0, `${label}: ${b.imgs} SEMy brand image(s) load${b.broken.length ? ' BROKEN ' + b.broken.join(' ') : ''}`);
    ok(b.font, `${label}: Open Sans loaded and used`);
    ok(b.small.length === 0, `${label}: no visible text below 12 px${b.small.length ? ' ' + JSON.stringify(b.small) : ''}`);
  };

  await shell(['/index.html', '/login.html', '/contoh.html', '/admin-login.html'], 'public');
  proxy.state.env = 'poc'; await c.goto(B + '/index.html'); await c.sleep(400);
  const pocBg = await c.ev(`getComputedStyle(document.querySelector('.pocbar')).backgroundColor`);
  ok(pocBg !== barBg['/index.html'], `test bar colour differs from poc bar (${barBg['/index.html']} vs ${pocBg})`);
  proxy.state.env = 'test'; await c.goto(B + '/index.html'); await c.waitFor(`document.querySelector('.pocbar--test')`);
  const ratio = await c.ev(CONTRAST);
  ok(ratio >= 4.5, `test bar text contrast ${ratio.toFixed(1)}:1 (needs 4.5:1)`);
  // index: logo, hero, 4 ciri icons, 2 footer logos; sign-in pages: logo and side image.
  for (const [p, n] of [['/index.html', 8], ['/login.html', 2], ['/admin-login.html', 2], ['/contoh.html', 1]]) {
    await c.goto(B + p); await c.waitFor(`document.readyState==='complete'`);
    await brand(p, n); await noScroll(p);
  }
  await c.goto(B + '/index.html'); await c.waitFor(`document.readyState==='complete'`); await c.shot(SHOTS, '00-landing');
  await c.goto(B + '/login.html'); await c.waitFor(`document.readyState==='complete' && document.querySelector('#body input[placeholder]')`);
  const ph = await c.ev(`(()=>{const rgb=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number);const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(b)};const e=document.querySelector('#body input[placeholder]');const a=lum(rgb(getComputedStyle(e,'::placeholder').color)),b=lum(rgb(getComputedStyle(e).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})()`);
  ok(ph >= 4.5, `login: placeholder contrast ${ph.toFixed(1)}:1 (needs 4.5:1)`);
  await c.shot(SHOTS, '01-login');

  // ------------------------------------------------------------ contoh.html (CONTRACT 13)
  const idx = await getJson('/samples/index.json');
  await c.goto(B + '/contoh.html');
  await c.waitFor(`document.querySelectorAll('#sets .card.set').length===${idx.sets.length}`);
  ok(true, `contoh.html shows ${idx.sets.length} set(s)`);
  ok((await c.text('#nota')) === idx.catatan, 'contoh.html shows the catatan from index.json');
  const allFields = cfg.profileFields.concat(cfg.financialFields);
  for (const s of idx.sets) {
    const panel = await c.ev(`(()=>{const p=[...document.querySelectorAll('#sets .card.set')].find(x=>x.querySelector('h2').textContent===${JSON.stringify(s.nama)});if(!p)return null;
      return {chip:p.querySelector('.pill').textContent,text:p.textContent,
        links:[...p.querySelectorAll('ul.files a')].map(a=>({href:a.getAttribute('href'),text:a.textContent})),
        dl:[...p.querySelectorAll('dl.sum')].flatMap(d=>[...d.querySelectorAll('dt')].map(t=>[t.textContent,t.nextElementSibling.textContent]))}})()`);
    ok(!!panel, `set "${s.nama}" shown with its name`);
    if (!panel) continue;
    ok(panel.chip === 'Keputusan dijangka: ' + s.jangkaan && (!s.penerangan || panel.text.includes(s.penerangan)), `set "${s.id}": expected result ${s.jangkaan} and description shown`);
    ok(panel.links.length === s.fail.length && s.fail.every((f, i) => panel.links[i].href === '/samples/' + f.path.split('/').map(encodeURIComponent).join('/')), `set "${s.id}": one download link per file`);
    ok(panel.links.every((l) => /^Muat turun .+ \((PDF|PNG|JPG)\)$/.test(l.text)), `set "${s.id}": download links say what they do`);
    for (const l of panel.links) { const r = await fetch(B + l.href); ok(r.ok, `download ${l.href} answers ${r.status}`); }
    let good = true;
    for (const [kind, vals] of [['profil', s.angka.profil], ['kewangan', s.angka.kewangan]]) {
      for (const [k, v] of Object.entries(vals || {})) {
        const f = allFields.find((x) => x.key === k) || { label: k, type: 'text' };
        const row = panel.dl.find((r) => r[0] === f.label);
        const shown = row && row[1];
        const expect = f.type === 'money' ? /^RM \d{1,3}(,\d{3})*(\.\d{1,2})?$/ : f.type === 'pct' ? /^\d+(\.\d{1,2})?%$/ : null;
        const exact = f.type === 'money' ? 'RM ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) : f.type === 'pct' ? Number(v) + '%' : null;
        if (!row || (expect && !expect.test(shown)) || (exact && shown !== exact)) { good = false; console.log(`  value ${kind}.${k}: label "${f.label}" -> ${JSON.stringify(row)}`); }
      }
    }
    ok(good, `set "${s.id}": values to type use the config labels, money as RM 1,234.50, percent as 60.25%`);
  }
  ok(await c.ev(`document.querySelectorAll('#lain-list a').length===${(idx.lain || []).length} && (${(idx.lain || []).length}===0 || !document.getElementById('lain').hidden)`), 'contoh.html lists the extra files');
  ok((await c.ev(NAMELESS_LINKS)).length === 0, 'contoh.html: every link has a name');
  await noScroll('contoh.html');
  await c.shot(SHOTS, 'contoh');
  proxy.state.samples = 'off'; c.expect(/samples\/index\.json/);
  await c.goto(B + '/contoh.html'); await c.waitFor(`!document.getElementById('err').hidden`);
  ok((await c.text('#err')) === 'Dokumen contoh tidak tersedia dalam persekitaran ini.' && (await count('#sets .card.set')) === 0, 'contoh.html: plain BM note when index.json is missing');
  proxy.state.samples = 'on';

  // ------------------------------------------------------------ landing: programmes
  await c.goto(B + '/index.html');
  await c.waitFor(`document.querySelectorAll('#p-list .prog').length>0 && document.querySelectorAll('#semak-fields .field').length>5`);
  const prog = (await getJson('/data/program.json')).program;
  ok(prog.length === 52 && (await c.text('#st-prog')) === '52', `landing: ${prog.length} programmes, count shown in #st-prog`);
  ok((await count('#p-list .prog')) === 9 && !(await c.ev(`document.getElementById('p-more').hidden`)), 'landing: 9 programmes first, "Lihat lagi" shown');
  await c.click('#p-more');
  ok((await count('#p-list .prog')) === 18, 'landing: "Lihat lagi" shows 9 more');
  const jenis = prog[0].jenis, nJenis = prog.filter((p) => p.jenis === jenis).length;
  await c.set('#p-jenis', jenis);
  ok((await count('#p-list .prog')) === Math.min(9, nJenis), `landing: type filter "${jenis}" gives ${Math.min(9, nJenis)} cards of ${nJenis}`);
  await c.set('#p-jenis', '');
  const word = (prog[3].lokasi || prog[3].tajuk).split(/[\s,]+/).find((w) => w.length > 3) || prog[3].tajuk.slice(0, 4);
  const nWord = prog.filter((p) => ((p.tajuk || '') + ' ' + (p.lokasi || '')).toLowerCase().includes(word.toLowerCase())).length;
  await c.set('#p-cari', word);
  ok((await count('#p-list .prog')) === Math.min(9, nWord), `landing: search "${word}" gives ${Math.min(9, nWord)} cards of ${nWord}`);
  await c.set('#p-cari', 'zzzz-tiada-program');
  ok((await count('#p-list .prog')) === 0 && (await count('#p-list .empty')) === 1, 'landing: no match shows the empty note');
  await c.set('#p-cari', '');
  ok(await c.ev(`document.querySelectorAll('#l-matlamat li,#l-sasar li,#l-tahap li').length>10`), 'landing: Tentang lists filled (#l-matlamat, #l-sasar, #l-tahap)');
  ok(await c.ev(`['nav-login','nav-mohon','hero-mohon'].every(i=>document.getElementById(i).getAttribute('href')==='/login.html')`), 'landing: signed-out links go to /login.html');

  // ------------------------------------------------------------ landing: self-check
  ok((await c.ev(UNLABELLED)).length === 0, 'index.html: every field has a label: ' + JSON.stringify(await c.ev(UNLABELLED)));
  await c.click('#btn-semak');
  ok(await c.ev(`!document.getElementById('sk-misi-err').hidden && !document.getElementById('sk-badanPendaftaran-err').hidden && document.getElementById('hasil').hidden`), 'self-check: empty form shows field errors, no result');
  ok(await c.ev(`document.activeElement.id==='sk-sum' && document.querySelectorAll('#sk-sum a[href="#sk-misi"]').length===1`), 'self-check: error summary gets focus and links to each field');
  await c.set('#sk-misi', 'x');
  ok(await c.ev(`document.getElementById('sk-misi-err').hidden && !document.querySelector('#sk-sum a[href="#sk-misi"]')`), 'self-check: a field error clears as soon as the field is changed');
  const MISI = 'Membantu belia <b>kurang</b> bernasib baik.';
  await c.set('#sk-badanPendaftaran', 'SSM'); await c.set('#sk-tarikhMula', '2024-01-15'); await c.set('#sk-statusOperasi', 'Beroperasi'); await c.set('#sk-misi', MISI);
  await c.click('#sk-kumpulanSasar-0'); await c.click('#sk-kumpulanSasar-8');
  for (const [k, v] of [['hasilPerniagaanPct', 5], ['untungBersih', 12000], ['untungMisiPct', 60], ['sokonganPct', 30], ['bahanMentahPct', 10], ['pekerjaanPct', 20]]) await c.set('#sk-' + k, v);
  ok(await c.ev(`document.getElementById('sk-keahlianKoperasiPct').closest('.field').hidden`), 'self-check: keahlian koperasi field hidden for SSM');
  await c.set('#sk-badanPendaftaran', 'SKM');
  ok(await c.ev(`!document.getElementById('sk-keahlianKoperasiPct').closest('.field').hidden && !!document.getElementById('sk-komunitiManfaat-ya')`), 'self-check: keahlian koperasi and komuniti fields appear for SKM');
  await c.set('#sk-badanPendaftaran', 'SSM');
  // a document of the wrong type
  fs.writeFileSync(path.join(scratch, 'bad.txt'), 'bukan pdf');
  await c.files('#sk-doc-sijil', [path.join(scratch, 'bad.txt')]);
  await c.waitFor(`!document.getElementById('sk-doc-sijil-err').hidden`);
  ok(/jenis fail tidak diterima/.test(await c.text('#sk-doc-sijil-err')) && (await c.text('#sk-doc-sijil-st')) === 'Belum dipilih', 'document slot: .txt file shows a plain BM type error and is not kept');
  await noScroll('index.html filled');
  await c.shot(SHOTS, '02-check-filled');
  await c.click('#btn-semak'); await c.waitFor(`!document.getElementById('hasil').hidden && document.getElementById('kad-tajuk')`);
  ok((await c.text('#kad-tajuk')) === 'Belum layak', 'real rules: 5% trading income gives "Belum layak"');
  ok(await c.ev(`!document.getElementById('kad-tahap') && !!document.getElementById('kad-sebab') && document.getElementById('kad-sebab').textContent.length>5`), 'tidak sesuai: reason shown, no tier detail');
  ok(await c.ev(`[...document.querySelectorAll('#kad-kriteria li')].some(li=>/GAGAL/.test(li.textContent)) && document.querySelectorAll('#kad-kriteria li').length>3`), 'tidak sesuai: criteria listed with at least one GAGAL');
  ok(await c.ev(`document.querySelectorAll('#kad-pill .pill').length===3 && document.querySelectorAll('#kad-pill .pill.ok').length===0 && [...document.querySelectorAll('#kad-pill .pill')].every(p=>p.dataset.tahap)`), 'tidak sesuai: 3 tier pills, none ok');
  ok(/Dokumen belum lengkap/.test(await c.text('#kad-dok-tajuk')) && (await c.text('#kad-dok-kira')) === '0 daripada 3 dokumen diterima.', 'document card: 0 of 3, belum lengkap');
  ok(await c.ev(`!!document.getElementById('btn-ulang') && document.getElementById('btn-mohon').textContent==='Log masuk dan mohon'`), 'btn-ulang present; btn-mohon plain when not layak');
  let saved = await c.ev(`JSON.parse(sessionStorage.getItem('semy_semak'))`);
  ok(saved && saved.hasilPerniagaanPct === 5 && saved.badanPendaftaran === 'SSM' && saved.misi === MISI, 'semy_semak saved after the check');
  ok(await c.ev(`document.getElementById('hasil').querySelector('b,i,u')===null`), 'result card: applicant text is not parsed as HTML');
  await c.shot(SHOTS, '03-result-no');
  await c.click('#btn-ulang');
  await c.set('#sk-hasilPerniagaanPct', 40);
  for (const s of ['sijil', 'tujuan']) await c.files('#sk-doc-' + s, [pdf]);
  await c.files('#sk-doc-akaun_pengurusan', [png]);
  await c.waitFor(`document.getElementById('kad-dok-kira').textContent==='3 daripada 3 dokumen diterima.'`);
  ok(await c.ev(`document.getElementById('sk-doc-sijil-err').hidden`) && /Dokumen lengkap/.test(await c.text('#kad-dok-tajuk')), 'document slots: good PDF and PNG accepted, error cleared, card updates to 3 of 3');
  await c.click('#btn-semak');
  await c.waitFor(`/^Layak: /.test(document.getElementById('kad-tajuk').textContent)`);
  const sasarOpts = cfg.profileFields.find((f) => f.key === 'kumpulanSasar').options;
  const chk = await (await fetch(B + '/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ profil: { badanPendaftaran: 'SSM', tarikhMula: '2024-01-15', statusOperasi: 'Beroperasi', misi: MISI, kumpulanSasar: [sasarOpts[0], sasarOpts[8]] }, kewangan: { hasilPerniagaanPct: 40, untungBersih: 12000, untungMisiPct: 60, sokonganPct: 30, bahanMentahPct: 10, pekerjaanPct: 20 } }) })).json();
  ok(chk.sesuai === true && !!chk.tahap && (await c.text('#kad-tajuk')) === 'Layak: ' + chk.tahap.ringkas, `real rules: 40% gives "Layak: ${chk.tahap && chk.tahap.ringkas}"`);
  ok(await c.ev(`!!document.getElementById('kad-tahap') && document.getElementById('kad-tahap').textContent.includes(${JSON.stringify(chk.tahap.nama)})`), 'sesuai: tier name, validity and fee line shown');
  ok(await c.ev(`document.querySelectorAll('#kad-pill .pill').length===3 && !!document.querySelector('#kad-pill .pill.ok[data-tahap=${chk.tahap.id}]') && document.querySelectorAll('#kad-pill .pill.ok').length===${chk.semua.filter((x) => x.layak).length} && document.querySelectorAll('#kad-pill .pill.g').length===${chk.semua.filter((x) => !x.layak).length}`), 'sesuai: pills mark each tier ok or g as the API says');
  ok((await count('#kad-kriteria li')) > 3, 'sesuai: criteria listed');
  ok(await c.ev(`document.getElementById('btn-mohon').textContent==='Log masuk dan mohon ${chk.tahap.ringkas}' && document.getElementById('btn-mohon').getAttribute('href')==='/login.html'`), 'sesuai: btn-mohon names the tier and goes to /login.html');
  ok(/Dokumen lengkap/.test(await c.text('#kad-dok-tajuk')) && (await c.text('#kad-dok-kira')) === '3 daripada 3 dokumen diterima.', 'document card: 3 of 3 lengkap');
  saved = await c.ev(`JSON.parse(sessionStorage.getItem('semy_semak'))`);
  ok(saved.hasilPerniagaanPct === 40, 'semy_semak updated after the second check');
  await unlabelled('index.html with result');
  await noScroll('index.html with result');
  await c.shot(SHOTS, '04-result-yes');

  // ------------------------------------------------------------ login
  const ORG = { jenis: 'SSM', no: 'SSM-20240001', pw: 'Ujian1234' };
  await c.goto(B + '/login.html'); await c.waitFor(`document.getElementById('f')`);
  await unlabelled('login.html');
  ok((await c.text('#tajuk')) === 'Log Masuk' && (await c.ev(`document.getElementById('jenis').value`)) === 'SSM', 'login: heading, jenis preselected from the self-check');
  await noScroll('login.html');
  await c.click('#tukar'); await c.waitFor(`document.getElementById('kata2')`);
  ok((await c.text('#tajuk')) === 'Daftar Akaun' && (await c.ev(UNLABELLED)).length === 0, 'login: register form (heading, every field labelled)');
  await c.shot(SHOTS, '05-daftar');
  await c.set('#jenis', ORG.jenis); await c.set('#no', ORG.no); await c.set('#email', 'pemohon@example.my'); await c.set('#kata', ORG.pw); await c.set('#kata2', 'Lain1234x');
  await c.click('#btn'); await c.waitFor(`!document.getElementById('err').hidden`);
  ok((await c.text('#err')) === 'Kata laluan tidak sama.', 'register: mismatched passwords give a plain BM error');
  await c.set('#kata2', ORG.pw); await c.click('#btn');
  await c.waitFor(`location.pathname==='/pemohon.html' && document.getElementById('siapa') && document.getElementById('siapa').textContent`);
  ok(true, 'register by organisation number lands on pemohon.html');
  ok((await c.text('#siapa')) === 'pemohon@example.my', 'pemohon.html shows the signed-in e-mail');

  // ------------------------------------------------------------ pemohon: prefill, three pages
  await c.waitFor(`document.getElementById('pp-nama')`);
  const pre = await c.ev(`({bp:document.getElementById('pp-badanPendaftaran').value,tm:document.getElementById('pp-tarikhMula').value,so:document.getElementById('pp-statusOperasi').value,misi:document.getElementById('pp-misi').value,
    ks:[...document.querySelectorAll('[id^=pp-kumpulanSasar-]')].filter(x=>x.checked).length,hp:document.getElementById('pk-hasilPerniagaanPct').value,ub:document.getElementById('pk-untungBersih').value,pk:document.getElementById('pk-pekerjaanPct').value})`);
  ok(pre.bp === 'SSM' && pre.tm === '2024-01-15' && pre.so === 'Beroperasi' && pre.misi === MISI && pre.ks === 2 && pre.hp === '40' && pre.ub === '12000' && pre.pk === '20', 'pemohon: values from the self-check are prefilled in pp-/pk- fields: ' + JSON.stringify(pre));
  ok(await c.ev(`document.querySelector('#p1 b,#p1 i')===null`), 'pemohon: misi with HTML is a text value, not parsed');
  ok((await c.text('#hal-lbl')) === 'Halaman 1 dari 3 (33%)' && await c.ev(`document.getElementById('hal-bar').style.width==='33%' && !document.getElementById('p1').hidden && document.getElementById('p2').hidden && document.getElementById('b-back').hidden`), 'pemohon: page 1 of 3, progress 33%');
  await unlabelled('pemohon page 1');
  await c.click('#b-next');
  ok(await c.ev(`!document.getElementById('p1').hidden && !document.getElementById('pp-nama-err').hidden`), 'pemohon: page 1 blocks Seterusnya while required fields are empty');
  const NAMA = 'Koperasi Contoh <i>Bhd</i>';
  await c.set('#pp-nama', NAMA); await c.set('#pp-noPendaftaran', ORG.no); await c.set('#pp-produk', 'Roti'); await c.set('#pp-liputan', 'Selangor');
  await c.set('#pp-negeri', 'Selangor'); await c.set('#pp-bidang', 'Peruncitan');
  await c.shot(SHOTS, '06-pemohon-p1');
  await noScroll('pemohon page 1');
  await c.click('#b-next'); await c.waitFor(`!document.getElementById('p2').hidden`);
  ok((await c.text('#hal-lbl')) === 'Halaman 2 dari 3 (67%)' && await c.ev(`document.getElementById('p1').hidden && !document.getElementById('b-back').hidden`), 'pemohon: page 2 of 3, back button shown');
  await unlabelled('pemohon page 2');
  await c.click('#b-next');
  ok(await c.ev(`!document.getElementById('p2').hidden && !document.getElementById('pk-tahunKewangan-err').hidden`), 'pemohon: page 2 blocks Seterusnya while required fields are empty');
  await c.set('#pk-tahunKewangan', '2025'); await c.set('#pk-jenisAkaun', 'Pengurusan'); await c.set('#pk-namaDalamAkaun', 'Koperasi Contoh'); await c.set('#pk-noDalamAkaun', ORG.no); await c.set('#pk-jumlahHasil', 250000);
  await noScroll('pemohon page 2');
  await c.click('#b-back'); await c.waitFor(`!document.getElementById('p1').hidden`);
  ok((await c.ev(`document.getElementById('pp-nama').value`)) === NAMA, 'pemohon: back keeps what was typed');
  await c.click('#b-next'); await c.waitFor(`!document.getElementById('p2').hidden`); await c.click('#b-next'); await c.waitFor(`!document.getElementById('p3').hidden`);
  ok((await c.text('#hal-lbl')) === 'Halaman 3 dari 3 (100%)' && await c.ev(`document.getElementById('b-next').hidden && !document.getElementById('b-hantar').hidden && document.getElementById('b-hantar').textContent==='Hantar Permohonan'`), 'pemohon: page 3 of 3 with Hantar Permohonan');
  await c.waitFor(`/^Layak: /.test((document.getElementById('kad-tajuk')||{}).textContent||'')`);
  ok(true, 'pemohon page 3: self-check result card shows the tier');
  await c.click('#b-hantar');
  ok(/Lengkapkan semua dokumen wajib/.test(await c.text('#hantar-err')), 'pemohon: missing documents block submit');
  fs.writeFileSync(path.join(scratch, 'bad2.txt'), 'x');
  await c.files('#doc-sijil', [path.join(scratch, 'bad2.txt')]);
  await c.waitFor(`!document.getElementById('doc-sijil-err').hidden`);
  ok(/jenis fail tidak diterima/.test(await c.text('#doc-sijil-err')), 'pemohon: wrong file type shows an error');
  for (const s of ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit']) await c.files('#doc-' + s, [pdf]);
  await c.files('#doc-laporan_impak', [png]);
  await c.waitFor(`document.getElementById('doc-sijil-err').hidden && document.getElementById('kad-dok-kira') && /4 daripada 4/.test(document.getElementById('kad-dok-kira').textContent)`);
  ok(true, 'pemohon: four required documents and an optional PNG chosen, card shows 4 of 4');
  await unlabelled('pemohon page 3');
  await c.click('#b-hantar');
  ok((await c.text('#hantar-err')) === 'Sila tandakan pengesahan.', 'pemohon: akuan must be ticked');
  await noScroll('pemohon page 3');
  await c.shot(SHOTS, '07-pemohon-p3');
  await c.click('#akuan'); await c.click('#b-hantar');
  try { await c.waitFor(`!document.getElementById('v-selesai').hidden`, 20000); } catch (e) { console.log('submit error text: ' + await c.text('#hantar-err')); throw e; }
  const id = await c.text('#done-id');
  ok(/^A-\d{8}-[A-Z0-9]{6}$/.test(id), 'application id shown: ' + id);
  const list0 = await getJson('/api/admin/applications', staf);
  ok(list0.items.length === 1 && list0.items[0].id === id && list0.items[0].status === 'DIHANTAR', 'API holds exactly one submitted application (fresh data folder)');
  const det0 = await getJson('/api/admin/applications/' + id, staf);
  ok(Object.keys(det0.record.dokumen).length === 5 && det0.record.profil.negeri === 'Selangor' && det0.record.profil.bidang === 'Peruncitan' && det0.record.profil.nama === NAMA, 'record has 5 documents, negeri, bidang and nama');
  ok(!!det0.record.pemohon && det0.record.pemohon.no === ORG.no.replace(/-/g, '') && det0.record.pemohon.jenis === ORG.jenis, 'record keeps the organisation login (jenis and no.): ' + JSON.stringify(det0.record.pemohon));
  const docRes = await fetch(det0.dokumenUrl.sijil); ok(docRes.ok && (await docRes.text()).startsWith('%PDF'), 'uploaded document downloads');
  ok(await c.ev(`sessionStorage.getItem('semy_semak')===null`), 'semy_semak cleared after submit');
  await c.shot(SHOTS, '08-selesai');
  await c.click('#done-saya'); await c.waitFor(`document.querySelectorAll('#saya-rows tr[data-id]').length===1`);
  ok((await c.ev(`document.querySelector('#saya-rows tr[data-id] .pill').textContent`)) === 'Dihantar' && (await c.ev(`document.querySelector('#saya-rows tr').dataset.id`)) === id && await c.ev(`document.getElementById('saya-empty').hidden`), 'Permohonan Saya shows the application as Dihantar');
  ok(await c.ev(`document.querySelector('#saya-rows b, #saya-rows i')===null`) && (await c.text('#saya-rows')).includes(NAMA), 'Permohonan Saya: applicant text is not parsed as HTML');
  ok((await c.text('#saya-rows .st-help')) === 'Diterima. INSKEN akan menyaring permohonan anda.', 'Permohonan Saya: the status says what happens next');
  await unlabelled('pemohon Permohonan Saya');
  await noScroll('pemohon Permohonan Saya');
  await brand('pemohon.html'); await c.shot(SHOTS, '10-saya');
  await c.click(`#saya-rows button[aria-label="Butiran ${id}"]`); await c.waitFor(`document.querySelectorAll('#sd-sejarah li').length===2`);
  ok((await c.text('#sd-sejarah')).includes('Draf') && (await c.text('#sd-sejarah')).includes('Dihantar'), 'Permohonan Saya: details show the status history (Draf, Dihantar)');
  await noScroll('pemohon Permohonan Saya details');
  await shell(['/pemohon.html'], 'signed-in');
  // F5: auto-fill from a document on a fresh form (the fake AI returns a fixed example)
  await c.goto(B + '/pemohon.html'); await c.waitFor(`document.getElementById('isi-go') && document.getElementById('pp-nama')`);
  await c.ev(`document.getElementById('isi').open=true`);
  await c.files('#isi-sijil', [pdf]); await c.click('#isi-go');
  await c.waitFor(`/Diisi daripada dokumen/.test(document.getElementById('isi-msg').textContent)`, 20000);
  ok((await c.ev(`document.getElementById('pp-nama').value`)) === 'Contoh Isian Automatik Sdn. Bhd.' && (await c.ev(`document.getElementById('pp-noPendaftaran').value`)) === '201901000123', 'auto-fill: empty fields filled from the document');
  ok((await c.text('#doc-sijil-st')).includes('ok.pdf'), 'auto-fill: the chosen file is reused in the Dokumen slot');
  await unlabelled('pemohon auto-fill');
  await noScroll('pemohon auto-fill');

  // ------------------------------------------------------------ login again: logout, wrong and right password, email
  await c.goto(B + '/pemohon.html'); await c.waitFor(`document.getElementById('keluar')`);
  await c.click('#keluar'); await c.waitFor(`location.pathname==='/index.html'`);
  ok(await c.ev(`sessionStorage.getItem('semy.pemohon.id')===null`), 'logout clears the pemohon session and returns to the landing page');
  await c.goto(B + '/pemohon.html'); await c.waitFor(`location.pathname==='/login.html'`);
  ok(true, 'pemohon.html without a session goes to login.html');
  await c.waitFor(`document.getElementById('f')`);
  c.expect(/status of 40[013]/);
  await c.set('#jenis', ORG.jenis); await c.set('#no', ORG.no); await c.set('#kata', 'Salah1234'); await c.click('#btn');
  await c.waitFor(`!document.getElementById('err').hidden`);
  ok((await c.text('#err')) === 'No. pendaftaran atau kata laluan tidak betul.' && (await c.ev(`location.pathname`)) === '/login.html', 'org login with a wrong password: plain BM error, stays on login');
  await c.set('#kata', ORG.pw); await c.click('#btn');
  await c.waitFor(`location.pathname==='/pemohon.html' && document.getElementById('siapa') && document.getElementById('siapa').textContent`);
  ok(true, 'org login with the right password lands on pemohon.html');
  await c.click('#nav-saya'); await c.waitFor(`document.querySelectorAll('#saya-rows tr[data-id]').length===1`);
  ok((await c.text('#saya-rows')).includes(id), 'org login again: Permohonan Saya still shows the application');
  await c.click('#keluar'); await c.waitFor(`location.pathname==='/index.html'`);
  await c.goto(B + '/login.html'); await c.waitFor(`document.getElementById('tab-email')`);
  await c.click('#tab-email'); await c.waitFor(`document.getElementById('email') && !document.getElementById('kata')`);
  ok(!(await c.ev(`!!document.getElementById('jenis')`)) && (await c.ev(UNLABELLED)).length === 0, 'login: e-mel tab has no password field in local mode, every field labelled');
  await c.set('#email', 'lain@example.my'); await c.click('#btn');
  await c.waitFor(`location.pathname==='/pemohon.html' && document.getElementById('siapa') && document.getElementById('siapa').textContent==='lain@example.my'`);
  ok(true, 'e-mail login lands on pemohon.html');
  await c.click('#keluar'); await c.waitFor(`location.pathname==='/index.html'`);

  // ------------------------------------------------------------ staff flow
  await c.goto(B + '/staf.html'); await c.waitFor(`location.pathname==='/admin-login.html'`);
  ok(true, 'staf.html redirects to /admin-login.html');
  await c.waitFor(`document.getElementById('login-form') && document.getElementById('pw-wrap').hidden`);
  ok(await c.ev(`document.getElementById('pw-wrap').hidden && !document.getElementById('local-note').hidden`), 'admin-login: no password field in local mode');
  await unlabelled('admin-login.html');
  await noScroll('admin-login.html');
  await c.ev(`sessionStorage.clear(); sessionStorage.setItem('semy.staf.id','local:x@y.my'); sessionStorage.setItem('semy.staf.email','x@y.my')`);
  c.expect(/status of 403/);
  await c.goto(B + '/admin-login.html'); await c.waitFor(`document.getElementById('login-msg').textContent`);
  ok((await c.text('#login-msg')) === 'Akaun ini bukan akaun staf.', 'a pemohon token on the admin login page gets the 403 message');
  await c.set('#st-email', 'staf@example.my'); await c.click('#st-go');
  await c.waitFor(`location.pathname==='/admin.html' && document.querySelectorAll('#rows tr').length===1`);
  ok(true, 'staff login lands on admin.html with one application in the list');
  ok((await c.ev(`document.querySelector('#rows tr td').textContent`)) === id && await c.ev(`document.querySelector('#rows tr').textContent.includes('Dihantar')`), 'admin list: the new application, status Dihantar');
  ok(await c.ev(`!!document.querySelector('#rows button[aria-label="Buka ${id}"]')`), 'admin list: row button named "Buka <id>"');
  ok(await c.ev(`document.getElementById('filter').value==='TINDAKAN'`), 'admin list: opens on the "Perlu tindakan" queue');
  ok((await c.text('#rows-count')) === '1 permohonan', 'admin list: count line above the table');
  await c.set('#f-cari', 'tiada-padanan'); ok((await count('#rows tr')) === 0 && await c.ev(`!document.getElementById('rows-empty').hidden`), 'admin list: search with no match shows the empty note');
  ok(/Tiada permohonan sepadan/.test(await c.text('#rows-empty')) && (await c.text('#rows-count')) === '0 permohonan daripada 1', 'empty state: title and count');
  await c.click('#rows-reset');
  ok((await count('#rows tr')) === 1 && await c.ev(`document.getElementById('f-cari').value==='' && document.getElementById('filter').value===''`), 'empty state: "Kosongkan penapis" clears the filters and brings the row back');
  await c.click('#v-senarai .sorth[data-sort="skor"]');
  ok(await c.ev(`document.querySelector('.sorth[data-sort="skor"]').closest('th').getAttribute('aria-sort')==='descending'`), 'sortable list: Skor header sorts high to low and sets aria-sort');
  await c.click('#v-senarai .sorth[data-sort="skor"]');
  ok(await c.ev(`document.querySelector('.sorth[data-sort="skor"]').closest('th').getAttribute('aria-sort')==='ascending'`), 'sortable list: a second click reverses the order');
  await c.set('#f-cari', ''); await c.set('#filter', 'DISAHKAN'); ok((await count('#rows tr')) === 0, 'admin list: status filter hides the Dihantar row');
  await c.set('#filter', '');
  await unlabelled('admin.html list');
  await noScroll('admin.html list');
  await brand('admin.html'); await c.shot(SHOTS, '12-admin-list');
  await c.click('#rows button'); await c.waitFor(`document.getElementById('drawer').classList.contains('open') && document.getElementById('d-status')`);
  ok(await c.ev(`document.getElementById('dr-prev').disabled && document.getElementById('dr-next').disabled`), 'drawer: previous and next are off with one application in the list');
  ok(await c.ev(`document.getElementById('d-status').textContent==='Dihantar'`), 'drawer opens with status Dihantar');
  ok(await c.ev(`document.getElementById('d-org').textContent.includes(${JSON.stringify(ORG.no.replace(/-/g, ''))}) && document.getElementById('d-org').textContent.includes('SSM')`), 'drawer shows the organisation login (#d-org)');
  ok(await c.ev(`document.querySelector('#v-butiran').textContent.includes(${JSON.stringify(NAMA)}) && !document.querySelector('#v-butiran i')`), 'admin page shows applicant text escaped');
  ok(await c.ev(`[...document.querySelectorAll('#v-butiran a[target=_blank]')].length>=4 && [...document.querySelectorAll('#v-butiran a[target=_blank]')].every(a=>/noopener/.test(a.rel))`), 'document links open in a new tab with rel=noopener');
  ok(await c.ev(`document.getElementById('btn-saring').textContent==='Jalankan Saringan'`), 'screening button says "Jalankan Saringan"');
  await c.shot(SHOTS, '13-admin-detail-before');
  const tScreen = Date.now();
  await c.click('#btn-saring');
  // The screening runs in the background and the page polls every 3 s. A 20 s wait was flaky on CI: poll the chip for up to 60 s.
  await c.waitFor(`document.querySelector('#d-status') && document.querySelector('#d-status').textContent==='Disaring'`, 60000);
  console.log(`INFO screening took ${((Date.now() - tScreen) / 1000).toFixed(1)} s`);
  ok(await c.ev(`(()=>{const v=document.getElementById('d-verdict'),p=[...document.querySelectorAll('#v-butiran h3')].find(x=>x.textContent==='Profil');return !!v&&!!p&&!!(v.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING)&&/skor/.test(v.textContent)})()`), 'drawer: verdict line comes before the profile');
  await c.sleep(500);
  ok(await c.ev(`document.getElementById('btn-saring').textContent==='Jalankan Saringan Semula'`), 'after screening the button says "... Semula"');
  ok((await c.ev(`document.getElementById('k-kat').value`)) === 'seb', 'real rules: screening gives SE.B and the decision form preselects it');
  ok((await count('#bukti tbody tr')) >= 1 && (await c.text('#bukti')).includes('ms 1'), 'drawer: evidence table shows quote and page');
  ok((await count('#d-sejarah li')) === 4 && (await c.text('#d-sejarah')).includes('staf@example.my'), 'drawer: history shows four steps and the staff e-mail');
  await c.ev(`document.querySelector('details.ask').open=true`);
  await c.set('#tanya-q', 'Berapa jumlah hasil?'); await c.click('#tanya-go');
  await c.waitFor(`/Jawapan contoh/.test(document.getElementById('tanya-log').textContent)`, 20000);
  ok(true, 'drawer: ask the documents shows an answer');
  await unlabelled('admin.html drawer with ask');

  // F10: give back, pemohon corrects with a file the AI flags, resubmits
  await c.ev(`document.querySelector('details.giveback').open=true`);
  await c.click('#kb-go'); ok(!(await c.ev(`document.getElementById('kb-err').hidden`)), 'give back: note required');
  await c.set('#kb-catatan', 'Sijil tidak jelas. Muat naik semula.'); await c.click('#kb-go');
  await c.waitFor(`document.querySelector('dialog.dlg[open]')`);
  ok(/Kembalikan kepada pemohon/.test(await c.text('#dlg-t')) && await c.ev(`document.activeElement.id==='dlg-no'`), 'give back: a confirm dialog opens with focus on Batal');
  await c.shot(SHOTS, '13b-confirm-dialog');
  await c.click('#dlg-ok');
  await c.waitFor(`document.getElementById('d-status') && document.getElementById('d-status').textContent==='Perlu pembetulan'`);
  ok(/Dikembalikan kepada pemohon/.test(await c.text('#toasts')) && (await c.ev(`document.getElementById('toasts').getAttribute('role')`)) === 'status', 'give back: status Perlu pembetulan and a toast says so');
  await c.shot(SHOTS, '13c-toast');
  const pemohonEmail = (await getJson('/api/admin/applications/' + id, staf)).record.pemohon.email;
  await c.ev(`sessionStorage.setItem('semy.pemohon.id','local:'+${JSON.stringify(pemohonEmail)}); sessionStorage.setItem('semy.pemohon.email',${JSON.stringify(pemohonEmail)})`);
  await c.goto(B + '/pemohon.html#saya'); await c.waitFor(`document.querySelector('#saya-rows tr[data-id]')`);
  ok((await c.text('#saya-rows')).includes('Catatan pegawai: Sijil tidak jelas'), 'pemohon: list shows the staff note');
  await c.click(`#saya-rows button[aria-label="Butiran ${id}"]`); await c.waitFor(`document.getElementById('sd-betul')`);
  await c.click('#sd-betul'); await c.waitFor(`!document.getElementById('betul-nota').hidden && document.getElementById('pp-nama').value`);
  ok((await c.text('#betul-nota')).includes('Sijil tidak jelas') && (await c.ev(`document.getElementById('pp-nama').value`)) === NAMA, 'correction: note shown and the form keeps the saved values');
  await c.click('#b-next'); await c.waitFor(`!document.getElementById('p2').hidden`); await c.click('#b-next'); await c.waitFor(`!document.getElementById('p3').hidden`);
  ok((await c.text('#doc-sijil-warn')).includes('Fail sedia ada'), 'correction: existing files are named on the slots');
  fs.copyFileSync(pdf, path.join(scratch, 'penyata-bank.pdf'));
  await c.files('#doc-sijil', [path.join(scratch, 'penyata-bank.pdf')]);
  await c.click('#akuan'); await c.click('#b-hantar');
  await c.waitFor(`document.getElementById('b-hantar').textContent==='Hantar Juga'`, 20000);
  ok(/Dokumen mungkin tidak sepadan/.test(await c.text('#doc-semak')) && /nampak seperti: Penyata bank/.test(await c.text('#doc-sijil-warn')) &&
    await c.ev(`document.getElementById('hantar-err').hidden && !document.getElementById('b-tukar').hidden && document.querySelector('#f-slots .slot[data-slot="sijil"]').classList.contains('slot--semak') && !!document.querySelector('#doc-sijil-warn svg.ai-ico')`),
    'document check: a wrong document is flagged before submit, with the AI icon and the Tukar Fail button');
  await noScroll('pemohon correction');
  await c.shot(SHOTS, '09-doc-semak');
  await c.click('#b-tukar');
  ok(await c.ev(`document.activeElement.id==='doc-sijil' && document.querySelector('#f-slots .slot[data-slot="sijil"]').classList.contains('slot--flash')`), 'Tukar Fail: focus goes to the flagged file picker and the slot flashes');
  fs.copyFileSync(pdf, path.join(scratch, 'bank-baharu.pdf'));
  await c.files('#doc-sijil', [path.join(scratch, 'bank-baharu.pdf')]);
  await c.waitFor(`document.getElementById('b-hantar').textContent==='Semak & Hantar'`);
  ok(await c.ev(`document.getElementById('b-tukar').hidden && document.getElementById('doc-semak').hidden && !document.querySelector('#f-slots .slot[data-slot="sijil"]').classList.contains('slot--semak')`), 'replaced file: button reads Semak & Hantar, notice and Tukar Fail are gone');
  await c.click('#b-hantar');
  await c.waitFor(`document.getElementById('b-hantar').textContent==='Hantar Juga' && !document.getElementById('b-tukar').hidden`, 20000);
  ok(await c.ev(`document.getElementById('b-hantar').getAttribute('aria-busy')===null`), 'replaced file still wrong: checked again, Hantar Juga and Tukar Fail come back, no spinner left');
  await c.click('#b-hantar'); await c.waitFor(`!document.getElementById('v-selesai').hidden`, 20000);
  ok(/Pembetulan dihantar/.test(await c.text('#toasts')), 'correction sent: a toast confirms it');
  const recB = (await getJson('/api/admin/applications/' + id, staf)).record;
  ok(recB.status === 'DIHANTAR' && recB.saringan === null && recB.dokumen.sijil.name === 'bank-baharu.pdf' && recB.dokumen.sijil.semakan.sepadan === false, 'resubmitted: DIHANTAR, old screening cleared, the replaced file\'s name and its check stored');

  // F7: screen all from the list
  await c.goto(B + '/admin.html'); await c.waitFor(`!document.getElementById('saring-semua').hidden`);
  ok((await c.text('#saring-semua')) === 'Saring Semua yang Dihantar (1)', 'list: screen-all button counts submitted applications');
  await c.click('#saring-semua'); await c.waitFor(`document.querySelector('dialog.dlg[open]')`);
  ok(/Saring 1 permohonan/.test(await c.text('#dlg-t')), 'screen all: a confirm dialog states how many applications');
  await c.click('#dlg-no'); await c.sleep(300);
  ok(await c.ev(`!document.querySelector('dialog') && document.getElementById('saring-semua-st').textContent==='' && !document.getElementById('saring-semua').hidden`), 'screen all: Batal closes the dialog and starts nothing');
  await c.click('#saring-semua'); await c.waitFor(`document.querySelector('dialog.dlg[open]')`); await c.click('#dlg-ok');
  await c.waitFor(`/1 daripada 1/.test(document.getElementById('saring-semua-st').textContent)`, 20000);
  await c.click(`#rows button[aria-label="Buka ${id}"]`);
  await c.waitFor(`document.querySelector('#d-status') && document.querySelector('#d-status').textContent==='Disaring'`, 60000);
  ok((await c.text('#d-sejarah')).includes('Dihantar semula selepas pembetulan.'), 'screen all: application screened again; history keeps the resubmission');
  ok(await c.ev(`(()=>{const d=document.getElementById('d-ringkasan'),b=[...document.querySelectorAll('#v-butiran h3')].find(x=>/^Bendera/.test(x.textContent));
    return !!d && d.querySelectorAll('.tchip').length>=3 && /Perbezaan dokumen/.test(d.textContent) && !/Cadangan sistem/.test(document.getElementById('v-butiran').textContent) && !!b && /amaran, \\d+ maklumat/.test(b.textContent)})()`),
    'drawer: summary is structured (tier chips, differences), flag counts sit in the Bendera heading');

  // scorecard layout
  const rec = (await getJson('/api/admin/applications/' + id, staf)).record;
  const tiers = rec.saringan.kadSkor.perTier, topName = cfg.tiers.find((t) => t.id === rec.saringan.kadSkor.tahapLayak)?.ringkas;
  const MEASURE = `(()=>{const t=[...document.querySelectorAll('#v-butiran .tiers > section.tier')],r=t.map(x=>x.getBoundingClientRect()),lab=[...document.querySelectorAll('#v-butiran .tier .c-lab')].map(x=>x.getBoundingClientRect().width);
    return {n:t.length,stacked:r.every((x,i)=>i===0||x.top>=r[i-1].bottom-1),minW:Math.min(...r.map(x=>x.width)),minLab:Math.min(...lab),rows:document.querySelectorAll('#v-butiran .tier tbody tr').length,
    top:t.filter(x=>x.classList.contains('is-top')).map(x=>x.querySelector('h4').textContent),
    ids:[...document.querySelectorAll('#v-butiran .tier tbody tr')].every(tr=>tr.querySelector('.c-id').textContent&&tr.querySelector('.c-val')&&tr.querySelector('.c-st .chip')),
    over:document.documentElement.scrollWidth-document.documentElement.clientWidth}})()`;
  for (const [w, minLab, minW] of [[1280, 300, 900], [390, 140, 280]]) {
    await c.viewport(w);
    const m = await c.ev(MEASURE);
    ok(m.n === tiers.length && m.stacked && m.minW >= minW, `scorecard ${w}px: ${m.n} tier cards stacked, each ${Math.round(m.minW)}px wide (>= ${minW})`);
    ok(m.minLab >= minLab, `scorecard ${w}px: criteria column at least ${minLab}px wide (narrowest ${Math.round(m.minLab)}px)`);
    ok(m.rows === tiers.reduce((n, t) => n + t.rows.length, 0) && m.ids, `scorecard ${w}px: all ${m.rows} criteria rows keep id, value and status`);
    ok(m.over <= 1, `scorecard ${w}px: no sideways scroll`);
    ok(m.top.length === (topName ? 1 : 0) && (!topName || m.top[0] === topName), `scorecard ${w}px: qualifying tier highlighted (${m.top[0] || 'none'})`);
  }
  await c.viewport(1280);
  ok(await c.ev(`[...document.querySelectorAll('#v-butiran .tier')].every(t=>t.querySelector('.bar i').style.width!=='' && t.querySelector('caption.sr'))`), 'scorecard: progress bar widths set from script, tables have captions');
  await c.shot(SHOTS, '14-admin-scorecard');
  await c.waitFor(`!document.getElementById('k-amt').disabled`);
  await c.set('#k-amt', 25000); await c.click('#k-confirm'); await c.click('#k-go');
  ok((await c.ev(`document.activeElement.id`)) === 'k-had' && /had biasa/.test(await c.text('#k-err')) && (await c.ev(`document.getElementById('k-confirm').checked`)), 'decision: amount above RM 20,000 needs its own tick; the deficit tick is kept');
  await c.set('#k-cat', 'Lulus saringan'); await c.set('#k-amt', 2500);
  ok(await c.ev(`document.getElementById('k-had').closest('label').hidden && !document.getElementById('k-confirm').checked`), 'decision: changing the amount clears the ticks and hides the limit tick');
  ok((await c.text('#k-projection')).includes('melebihi bajet sebanyak RM 2,500') && !(await c.ev(`document.getElementById('k-confirm').closest('label').hidden`)), 'decision: deficit warning and acknowledgement shown');
  await c.click('#k-go');
  ok(!(await c.ev(`document.getElementById('k-err').hidden`)) && (await c.ev(`document.activeElement.id`)) === 'k-confirm', 'decision: save blocked until the deficit is acknowledged');
  await c.click('#k-confirm');
  await c.click('#k-go'); await c.waitFor(`document.querySelector('#d-status').textContent==='Disahkan' && !document.getElementById('k-ok').hidden`);
  ok(/Keputusan disimpan: .*RM 2,500/.test(await c.text('#toasts')), 'decision: a toast names the application, category and amount');
  const det1 = await getJson('/api/admin/applications/' + id, staf);
  const surat = await getJson('/api/applications/' + id + '/surat', { headers: { authorization: 'Bearer local:' + det1.record.pemohon.email } });
  const suratPdf = Buffer.from(await (await fetch(surat.url)).arrayBuffer());
  ok(suratPdf.subarray(0, 4).toString() === '%PDF', 'offer letter: PDF for the pemohon after approval');
  ok(det1.record.keputusan.jumlahDisalurkan === 2500 && det1.record.keputusan.kategori === 'seb' && det1.record.keputusan.catatan === 'Lulus saringan', 'decision (kategori, catatan, amount) stored by the API');
  await unlabelled('admin.html drawer');
  await c.click('#btn-lap');
  await c.waitFor(`document.querySelectorAll('#lap-links a').length===2`, 30000);
  const links = await c.ev(`[...document.querySelectorAll('#lap-links a')].map(a=>a.href)`);
  ok(await c.ev(`[...document.querySelectorAll('#lap-links a')].every(a=>/noopener/.test(a.rel))`), 'report links carry rel=noopener');
  for (const u of links) {
    const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer());
    const kind = b.subarray(0, 4).toString() === '%PDF' ? 'pdf' : (b.subarray(0, 2).toString() === 'PK' ? 'pptx' : 'unknown');
    ok(r.ok && kind !== 'unknown', `report file downloads: ${kind} ${b.length} bytes`);
  }
  await c.shot(SHOTS, '14b-admin-decided');
  await c.click('#tutup'); await c.waitFor(`!document.getElementById('drawer').classList.contains('open')`);
  await c.waitFor(`document.querySelectorAll('#rows tr').length===0`);
  ok(true, 'admin list: a decided application leaves the "Perlu tindakan" queue');
  await c.set('#filter', '');
  await c.waitFor(`document.querySelector('#rows tr') && document.querySelector('#rows tr').textContent.includes('Disahkan')`);
  ok(true, 'drawer closes and the list shows Disahkan');
  await c.click('#tabs [data-v=bajet]'); await c.waitFor(`document.getElementById('bj-salur').textContent==='RM 2,500'`);
  await c.waitFor(`!document.getElementById('bj-in').disabled`);
  ok((await c.text('#bj-projection')).includes('melebihi bajet') && (await c.ev(`document.getElementById('bj-confirm').closest('label').hidden`)), 'bajet: existing deficit warned, no acknowledgement when the save does not make it worse');
  await c.set('#bj-in', 20000); await c.click('#bj-go'); await c.waitFor(`document.getElementById('bj-bajet').textContent==='RM 20,000' && !document.getElementById('bj-ok').hidden`);
  ok((await c.text('#bj-baki')) === 'RM 17,500', 'bajet baki is RM 17,500');
  await unlabelled('admin.html bajet');
  await noScroll('admin.html bajet');
  await c.shot(SHOTS, '15-admin-bajet');
  ok(await c.ev("!document.getElementById('chat-open').getClientRects().length"), 'assistant hidden outside dashboard');
  const embed = (await getJson('/api/admin/dashboard', staf)).embedUrl;
  await c.click('#tabs [data-v=dashboard]');
  await c.waitFor(`!document.getElementById('dash-msg').hidden || !document.getElementById('dash').hidden`);
  if (/^https:\/\//i.test(embed)) ok(await c.ev(`document.getElementById('dash').src===${JSON.stringify(embed)}`), 'dashboard: https embed url is shown in the frame');
  else ok((await c.text('#dash-msg')) === 'Dashboard tidak tersedia.' && (await c.ev(`document.getElementById('dash').hidden && !document.getElementById('dash').getAttribute('src')`)), `dashboard: non-https embed url (${embed.split('/').slice(0, 3).join('/')}) is refused, message shown, no frame`);
  ok((await count('#d-kpi .kpi')) === 4 && (await c.ev(`document.querySelector('#d-kpi .kpi b').textContent`)) === '1', 'dashboard: four KPI tiles, one application');
  await c.waitFor(`document.getElementById('d-bajet').textContent.includes('baki RM 17,500')`);
  ok((await c.text('#d-scope')) === 'Angka permohonan: semua permohonan.', 'dashboard: overall budget and unfiltered scope labelled');
  await c.set('#filter', 'DIHANTAR');
  ok((await c.ev(`document.querySelector('#d-kpi .kpi b').textContent`)) === '0' && (await c.text('#d-scope')).includes('0 daripada 1'), 'dashboard: KPI tiles follow the list filter');
  await c.set('#filter', '');
  await noScroll('admin.html dashboard');
  await c.shot(SHOTS, '16-admin-dashboard');
  await c.click('#chat-open');
  await c.waitFor("!document.getElementById('chat-basic').hidden");
  await c.click('#chat-choices button:nth-child(2)');
  ok((await c.text('#chat-log')).includes('Baki RM 17,500'), 'chat shows the saved budget balance');
  await c.set('#chat-input', 'Berapa jumlah permohonan?');
  await c.click('#chat-form button');
  ok((await c.text('#chat-log')).includes('1 permohonan keseluruhan'), 'chat counts submitted applications');
  await noScroll('dashboard assistant');
  await c.shot(SHOTS, '16b-chat');
  await c.click('#chat-min');
  await c.click('#chat-open');
  ok((await c.text('#chat-log')).includes('Baki RM 17,500'), 'minimise preserves conversation');
  await c.click('#chat-close');
  ok((await c.text('#chat-log')) === '', 'close clears conversation');
  // No signed URL leaves this test. Exercise the Quick handoff with a simulated SDK.
  await c.ev(`(() => {
    const original = window.Portal.request;
    window.Portal.request = (method, path, ...args) => path === '/api/admin/dashboard/chat'
      ? Promise.resolve({agentId:'test-agent', embedUrl:'https://ap-southeast-2.quicksight.aws.amazon.com/embedding/test/quick/chat'})
      : original(method, path, ...args);
    window.QuickSightEmbedding = {createEmbeddingContext: async () => ({
      embedQuickChat(frame, options) {
        window.testChat = options;
        frame.container.appendChild(document.createElement('iframe'));
        frame.onChange({eventName:'FRAME_LOADED'});
      }
    })};
  })()`);
  await c.click('#chat-open');
  await c.waitFor("document.querySelector('#chat-embed iframe')");
  ok((await c.text('#chat-status')) === '', 'Quick frame load clears timeout without a content message');
  ok(await c.ev("testChat.agentOptions.fixedAgentId==='test-agent' && testChat.promptOptions.enablePrivateMode && !testChat.promptOptions.showWebSearch && !testChat.promptOptions.allowFileAttachments"), 'Quick chat pins the agent and uses private mode');
  await c.ev("testChat.onMessage({eventName:'ERROR_OCCURRED'})");
  ok(await c.ev("!document.getElementById('chat-retry').hidden && !document.querySelector('#chat-embed iframe') && !document.getElementById('v-dashboard').hidden"), 'Quick chat error leaves dashboard usable');
  await c.click('#chat-retry');
  await c.waitFor("document.querySelector('#chat-embed iframe')");
  await c.click('#tabs [data-v=bajet]');
  ok(await c.ev("document.getElementById('chat-panel').hidden && !document.getElementById('chat-log').children.length"), 'tab switch removes chat');
  const csv = fs.readFileSync(path.join(api.dataDir, 'quick/applications/applications.csv'), 'utf8').trim().split('\n');
  ok(csv.length === 2 && csv[1].includes('"DISAHKAN","1"') && csv[1].includes('"SE.B"') && csv[1].includes('"2500"'), 'Quick applications table row: ' + csv[1]);
  const bud = fs.readFileSync(path.join(api.dataDir, 'quick/budget/budget.csv'), 'utf8').trim().split('\n');
  ok(bud[1].startsWith('"20000","2500","17500"'), 'Quick budget table row: ' + bud[1]);
  await shell(['/admin.html'], 'staff');
  await c.click('#nav-keluar'); await c.waitFor(`location.pathname==='/admin-login.html'`);
  ok(await c.ev(`sessionStorage.getItem('semy.staf.id')===null`), 'admin Log Keluar clears the staff session and returns to admin-login');
  await c.goto(B + '/admin.html'); await c.waitFor(`location.pathname==='/admin-login.html'`);
  ok(true, 'admin.html without a session goes to admin-login.html');

  // ------------------------------------------------------------ console and CSP
  ok(c.csp.length === 0, `no Content-Security-Policy violations${c.csp.length ? ': ' + c.csp.slice(0, 5).join(' | ') : ''}`);
  const bad = c.unexpected();
  ok(bad.length === 0, `no unexpected console errors${bad.length ? ': ' + bad.slice(0, 5).join(' | ') : ''}`);
} catch (e) {
  fails++; checks++;
  console.log('FAIL aborted: ' + (e && e.stack || e));
  annotate('aborted: ' + (e && e.stack || e));
  try { if (c) { await c.shot(SHOTS, 'zz-abort'); console.log('CSP violations so far: ' + JSON.stringify(c.csp.slice(0, 5)) + ' errors: ' + JSON.stringify(c.unexpected().slice(0, 5))); } } catch { /* ignore */ }
} finally {
  clearTimeout(watchdog);
  await cleanup();
}
console.log(fails ? `RESULT: ${fails} of ${checks} checks FAILED` : `RESULT: all ${checks} checks passed`);
process.exit(fails ? 1 : 0);
