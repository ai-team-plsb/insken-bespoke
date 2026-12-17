// Browser test (CONTRACT 16): node portal/web/test/browser.mjs
// Starts portal/api/local.mjs on a free port with an empty data folder, serves the pages through a proxy that adds the
// Content-Security-Policy header, drives headless Edge/Chrome through both flows and exits non-zero on any failed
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
const watchdog = setTimeout(async () => { console.log('FAIL watchdog: test took longer than 4 minutes'); await cleanup(); process.exit(1); }, 240000);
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
  const cfg = await getJson('/api/config');
  ok(proxy.state.csp.includes("script-src 'self'") && !/unsafe-/.test(proxy.state.csp), 'pages are served with the contract CSP (no unsafe-*)');
  console.log(`INFO config env: ${proxy.state.envAdded ? 'API sent no "env": STAND-IN, the proxy adds "test"' : JSON.stringify(cfg.env)}`);

  // ------------------------------------------------------------ environment bar and nav link (CONTRACT 12)
  const pages = ['/index.html', '/program.html', '/staf.html', '/contoh.html'];
  proxy.state.env = 'poc';
  for (const p of pages) {
    await c.goto(B + p); await c.waitFor(`document.querySelector('.pocbar')`); await c.sleep(300);
    ok((await c.text('.pocbar')) === POC_BAR && (await c.ev(`document.getElementById('nav-contoh').hidden`)), `env poc ${p}: poc bar text, no Dokumen Contoh link`);
  }
  proxy.state.env = 'test';
  const bg = {};
  for (const p of pages) {
    await c.goto(B + p); await c.waitFor(`document.querySelector('.pocbar').textContent===${JSON.stringify(TEST_BAR)}`);
    bg[p] = await c.ev(`getComputedStyle(document.querySelector('.pocbar')).backgroundColor`);
    const link = await c.ev(`(()=>{const a=document.getElementById('nav-contoh');return {hidden:a.hidden,text:a.textContent,href:a.getAttribute('href')}})()`);
    ok(!link.hidden && link.text === 'Dokumen Contoh' && link.href === '/contoh.html', `env test ${p}: test bar text and visible Dokumen Contoh link`);
  }
  await c.goto(B + '/index.html'); await c.waitFor(`document.querySelector('.pocbar--test')`);
  proxy.state.env = 'poc'; await c.goto(B + '/index.html'); await c.sleep(300);
  const pocBg = await c.ev(`getComputedStyle(document.querySelector('.pocbar')).backgroundColor`);
  ok(pocBg !== bg['/index.html'], `test bar colour differs from poc bar (${bg['/index.html']} vs ${pocBg})`);
  proxy.state.env = 'test'; await c.goto(B + '/index.html'); await c.waitFor(`document.querySelector('.pocbar--test')`);
  const ratio = await c.ev(CONTRAST);
  ok(ratio >= 4.5, `test bar text contrast ${ratio.toFixed(1)}:1 (needs 4.5:1)`);

  // ------------------------------------------------------------ program.html (script moved out of the page)
  await c.goto(B + '/program.html');
  await c.waitFor(`document.querySelectorAll('#list article').length>0`);
  ok(true, 'program.html lists the programmes');
  await c.shot(SHOTS, 'program');

  // ------------------------------------------------------------ contoh.html (CONTRACT 13)
  const idx = await getJson('/samples/index.json');
  await c.goto(B + '/contoh.html');
  await c.waitFor(`document.querySelectorAll('#sets .panel').length===${idx.sets.length}`);
  ok(true, `contoh.html shows ${idx.sets.length} set(s)`);
  ok((await c.text('#nota')) === idx.catatan, 'contoh.html shows the catatan from index.json');
  const allFields = cfg.profileFields.concat(cfg.financialFields);
  for (const s of idx.sets) {
    const panel = await c.ev(`(()=>{const p=[...document.querySelectorAll('#sets .panel')].find(x=>x.querySelector('h2').textContent===${JSON.stringify(s.nama)});if(!p)return null;
      return {chip:p.querySelector('.chip').textContent,text:p.textContent,
        links:[...p.querySelectorAll('ul.files a')].map(a=>({href:a.getAttribute('href'),text:a.textContent})),
        dl:[...p.querySelectorAll('dl.sum')].flatMap(d=>[...d.querySelectorAll('dt')].map(t=>[t.textContent,t.nextElementSibling.textContent]))}})()`);
    ok(!!panel, `set "${s.nama}" shown with its name`);
    if (!panel) continue;
    ok(panel.chip.includes(s.jangkaan) && (!s.penerangan || panel.text.includes(s.penerangan)), `set "${s.id}": expected result ${s.jangkaan} and description shown`);
    ok(panel.links.length === s.fail.length && s.fail.every((f, i) => panel.links[i].href === '/samples/' + f.path.split('/').map(encodeURIComponent).join('/')), `set "${s.id}": one download link per file`);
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
  ok((await c.ev(`[...document.querySelectorAll('#sets a')].every(a=>/^Muat turun /.test(a.textContent))`)), 'contoh.html: download links say what they do');
  await c.viewport(390); ok((await c.overflowX()) <= 1, 'contoh.html: no sideways scroll at 390 px'); await c.viewport(1280);
  await c.shot(SHOTS, 'contoh');
  proxy.state.samples = 'off'; c.expect(/samples\/index\.json/);
  await c.goto(B + '/contoh.html'); await c.waitFor(`!document.getElementById('err').hidden`);
  ok((await c.text('#err')) === 'Dokumen contoh tidak tersedia dalam persekitaran ini.' && (await c.ev(`document.querySelectorAll('#sets .panel').length===0`)), 'contoh.html: plain BM note when index.json is missing');
  proxy.state.samples = 'on';

  // ------------------------------------------------------------ pemohon flow
  await c.goto(B + '/index.html');
  await c.waitFor(`document.querySelectorAll('#check-fields .field').length>5`);
  ok((await c.ev(UNLABELLED)).length === 0, 'index.html step 1: every field has a label: ' + JSON.stringify(await c.ev(UNLABELLED)));
  await c.set('#c-badanPendaftaran', 'SSM');
  await c.set('#c-tarikhMula', '2024-01-15'); await c.set('#c-statusOperasi', 'Beroperasi'); await c.set('#c-misi', 'Membantu belia <b>kurang</b> bernasib baik.');
  await c.click('#c-kumpulanSasar-0'); await c.click('#c-kumpulanSasar-8');
  for (const [k, v] of [['hasilPerniagaanPct', 5], ['untungBersih', 12000], ['untungMisiPct', 60], ['sokonganPct', 30], ['bahanMentahPct', 10], ['pekerjaanPct', 20]]) await c.set('#c-' + k, v);
  await c.viewport(390); ok((await c.overflowX()) <= 1, 'index.html step 1: no sideways scroll at 390 px'); await c.viewport(1280);
  await c.shot(SHOTS, '02-check-filled');
  await c.click('#btn-check'); await c.waitFor(`!document.getElementById('s2').hidden`);
  ok((await c.text('#result h2')) === 'Tidak sesuai', 'real rules: 5% trading income gives Tidak sesuai');
  ok(await c.ev(`document.getElementById('r-next').hidden && !!document.querySelector('#result a[href="/program.html"]')`), 'cannot continue + link to Senarai Program SE');
  ok(!/Aspiring|SE\.B|SE\.Ac|Tunas/i.test(await c.text('#result')), 'no tier name shown to the pemohon');
  await c.shot(SHOTS, '03-result-no');
  await c.click('#r-back'); await c.set('#c-hasilPerniagaanPct', 40); await c.click('#btn-check');
  await c.waitFor(`!document.getElementById('s2').hidden && document.querySelector('#result h2').textContent==='Sesuai'`);
  ok(await c.ev(`!document.getElementById('r-next').hidden`), 'real rules: 40% gives Sesuai, can continue');
  await c.click('#r-next'); await c.waitFor(`!document.getElementById('s3').hidden`);
  await c.click('#d-next');
  ok(await c.ev(`!document.getElementById('s3').hidden && document.querySelectorAll('#slots .err:not([hidden])').length>=1`), 'missing required documents block step 3');
  for (const s of ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit']) await c.files('#doc-' + s, [pdf]);
  await c.sleep(300);
  ok((await c.ev(UNLABELLED)).length === 0, 'index.html step 3: every file input has a label');
  await c.shot(SHOTS, '05-docs');
  await c.click('#d-next'); await c.waitFor(`!document.getElementById('s4').hidden`);
  await c.set('#lg-email', 'pemohon@example.my'); await c.click('#login-box button[type=submit]');
  await c.waitFor(`!document.getElementById('s5').hidden`);
  ok((await c.ev(`document.getElementById('a-hasilPerniagaanPct').value`)) === '40', 'step 5 is prefilled from step 1');
  await c.set('#a-nama', 'Koperasi Contoh <i>Bhd</i>'); await c.set('#a-noPendaftaran', 'SSM-1'); await c.set('#a-produk', 'Roti'); await c.set('#a-liputan', 'Selangor');
  await c.set('#a-negeri', 'Selangor'); await c.set('#a-bidang', 'Peruncitan'); await c.set('#a-tahunKewangan', '2025'); await c.set('#a-jenisAkaun', 'Pengurusan');
  await c.set('#a-namaDalamAkaun', 'Koperasi Contoh'); await c.set('#a-noDalamAkaun', 'SSM-1'); await c.set('#a-jumlahHasil', 250000);
  ok((await c.ev(UNLABELLED)).length === 0, 'index.html step 5: every field has a label');
  await c.shot(SHOTS, '07-app-filled');
  await c.click('#a-submit');
  try { await c.waitFor(`!document.getElementById('s6').hidden`, 15000); } catch (e) { console.log('submit error text: ' + await c.text('#submit-err')); throw e; }
  const id = await c.text('#done-id');
  ok(/^A-\d{8}-[A-Z0-9]{6}$/.test(id), 'application id shown: ' + id);
  const list0 = await getJson('/api/admin/applications', staf);
  ok(list0.items.length === 1 && list0.items[0].id === id && list0.items[0].status === 'DIHANTAR', 'API holds exactly one submitted application (fresh data folder)');
  const det0 = await getJson('/api/admin/applications/' + id, staf);
  ok(Object.keys(det0.record.dokumen).length === 4 && det0.record.profil.negeri === 'Selangor' && det0.record.profil.bidang === 'Peruncitan', 'record has 4 documents, negeri and bidang');
  const docRes = await fetch(det0.dokumenUrl.sijil); ok(docRes.ok && (await docRes.text()).startsWith('%PDF'), 'uploaded document downloads');
  await c.click('#done-saya'); await c.waitFor(`document.querySelectorAll('#saya-rows tr').length===1`);
  ok((await c.text('#saya-rows')).includes('Dihantar'), 'Permohonan Saya shows the application as Dihantar');
  ok(await c.ev(`document.querySelector('#saya-rows b, #saya-rows i')===null`), 'Permohonan Saya: applicant text is not parsed as HTML');
  await c.shot(SHOTS, '10-saya');

  // ------------------------------------------------------------ staff flow
  await c.goto(B + '/staf.html');
  await c.waitFor(`!document.getElementById('login').hidden`);
  ok((await c.ev(UNLABELLED)).length === 0, 'staf.html login: every field has a label');
  await c.ev(`sessionStorage.clear(); sessionStorage.setItem('semy.staf.id','local:x@y.my'); sessionStorage.setItem('semy.staf.email','x@y.my')`);
  c.expect(/status of 403/);
  await c.goto(B + '/staf.html'); await c.waitFor(`!document.getElementById('login').hidden && document.getElementById('login-msg').textContent`);
  ok((await c.text('#login-msg')) === 'Akaun ini bukan akaun staf.', 'a pemohon token on the staff page gets the 403 message');
  await c.set('#st-email', 'staf@example.my'); await c.click('#st-go');
  await c.waitFor(`!document.getElementById('app').hidden && document.querySelectorAll('#rows tr').length===1`);
  await c.shot(SHOTS, '12-staf-list');
  await c.click('#rows button'); await c.waitFor(`document.querySelector('#v-butiran h2')?.textContent.startsWith('A-')`);
  ok(await c.ev(`document.querySelector('#v-butiran').textContent.includes('Koperasi Contoh <i>Bhd</i>') && !document.querySelector('#v-butiran i')`), 'staff page shows applicant text escaped');
  ok(await c.ev(`[...document.querySelectorAll('#v-butiran a[target=_blank]')].length>=4 && [...document.querySelectorAll('#v-butiran a[target=_blank]')].every(a=>/noopener/.test(a.rel))`), 'document links open in a new tab with rel=noopener');
  await c.shot(SHOTS, '13-staf-detail-before');
  await c.ev(`[...document.querySelectorAll('#v-butiran button')].find(b=>b.textContent==='Jalankan Saringan').click()`);
  await c.waitFor(`document.querySelector('#d-status').textContent==='Disaring'`, 20000);
  await c.sleep(500);
  const tahap = await c.ev(`document.getElementById('k-kat').value`);
  ok(tahap === 'seb', 'real rules: screening gives SE.B and the decision form preselects it');

  // scorecard layout (item 5)
  const rec = (await getJson('/api/admin/applications/' + id, staf)).record;
  const tiers = rec.saringan.kadSkor.perTier, topName = cfg.tiers.find((t) => t.id === rec.saringan.kadSkor.tahapLayak)?.ringkas;
  const MEASURE = `(()=>{const t=[...document.querySelectorAll('#v-butiran .tier')],r=t.map(x=>x.getBoundingClientRect()),lab=[...document.querySelectorAll('#v-butiran .tier .c-lab')].map(x=>x.getBoundingClientRect().width);
    return {n:t.length,stacked:r.every((x,i)=>i===0||x.top>=r[i-1].bottom-1),minW:Math.min(...r.map(x=>x.width)),minLab:Math.min(...lab),rows:document.querySelectorAll('#v-butiran .tier tbody tr').length,
    top:t.filter(x=>x.classList.contains('is-top')).map(x=>x.querySelector('h4').textContent),
    ids:[...document.querySelectorAll('#v-butiran .tier tbody tr')].every(tr=>tr.querySelector('.c-id').textContent&&tr.querySelector('.c-val')&&tr.querySelector('.chip')),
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
  await c.shot(SHOTS, '14-staf-detail-scorecard');
  await c.set('#k-cat', 'Lulus'); await c.set('#k-amt', 2500);
  await c.click('#v-butiran form button[type=submit]'); await c.waitFor(`document.querySelector('#d-status').textContent==='Disahkan'`);
  const det1 = await getJson('/api/admin/applications/' + id, staf);
  ok(det1.record.keputusan.jumlahDisalurkan === 2500 && det1.record.keputusan.kategori === 'seb', 'decision stored by the API');
  ok((await c.ev(UNLABELLED)).length === 0, 'staf.html detail: every field has a label');
  await c.ev(`[...document.querySelectorAll('#v-butiran button')].find(b=>b.textContent==='Jana Laporan').click()`);
  await c.waitFor(`document.querySelectorAll('#lap-links a').length===2`, 20000);
  const links = await c.ev(`[...document.querySelectorAll('#lap-links a')].map(a=>a.href)`);
  ok(await c.ev(`[...document.querySelectorAll('#lap-links a')].every(a=>/noopener/.test(a.rel))`), 'report links carry rel=noopener');
  for (const u of links) {
    const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer());
    const kind = b.subarray(0, 4).toString() === '%PDF' ? 'pdf' : (b.subarray(0, 2).toString() === 'PK' ? 'pptx' : 'unknown');
    ok(r.ok && kind !== 'unknown', `report file downloads: ${kind} ${b.length} bytes`);
  }
  await c.shot(SHOTS, '14b-staf-detail-decided');
  await c.click('#tabs [data-v=bajet]'); await c.waitFor(`document.getElementById('bj-salur').textContent==='RM 2,500'`);
  await c.set('#bj-in', 20000); await c.click('#bj-form button'); await c.waitFor(`document.getElementById('bj-bajet').textContent==='RM 20,000'`);
  ok((await c.text('#bj-baki')) === 'RM 17,500', 'bajet baki is RM 17,500');
  await c.shot(SHOTS, '15-staf-bajet');
  const embed = (await getJson('/api/admin/dashboard', staf)).embedUrl;
  await c.click('#tabs [data-v=dashboard]');
  await c.waitFor(`!document.getElementById('dash-msg').hidden || !document.getElementById('dash').hidden`);
  if (/^https:\/\//i.test(embed)) ok(await c.ev(`document.getElementById('dash').src===${JSON.stringify(embed)}`), 'dashboard: https embed url is shown in the frame');
  else ok((await c.text('#dash-msg')) === 'Dashboard tidak tersedia.' && (await c.ev(`document.getElementById('dash').hidden && !document.getElementById('dash').getAttribute('src')`)), `dashboard: non-https embed url (${embed.split('/').slice(0, 3).join('/')}) is refused, message shown, no frame`);
  await c.shot(SHOTS, '16-staf-dashboard');
  const csv = fs.readFileSync(path.join(api.dataDir, 'quick/applications/applications.csv'), 'utf8').trim().split('\n');
  ok(csv.length === 2 && csv[1].includes('"DISAHKAN","1"') && csv[1].includes('"SE.B"') && csv[1].includes('"2500"'), 'Quick applications table row: ' + csv[1]);
  const bud = fs.readFileSync(path.join(api.dataDir, 'quick/budget/budget.csv'), 'utf8').trim().split('\n');
  ok(bud[1].startsWith('"20000","2500","17500"'), 'Quick budget table row: ' + bud[1]);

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
