// Report: PPTX (pptxgenjs) and PDF (pdfkit) with the same content.
// INSKEN's slide template has not arrived; plain layout, colours below.
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
// pptxgenjs ships its ES build as a .js file without "type": "module". The Lambda Node.js 22 runtime
// turns module detection off, so importing it fails there. Its CommonJS build loads everywhere.
const PptxGenJS = createRequire(import.meta.url)('pptxgenjs');
import { S, kategoriLabel, PROFILE_ALL, FINANCIAL_ALL } from './rules.mjs';
import { evaluate } from './screening.mjs';

const COLOR = { primary: '1F4E79', text: '222222', muted: '666666', headBg: 'DCE6F1', pass: '2E7D32', fail: 'C62828', other: '8A6D00', line: 'BBBBBB' };
const PPT_FONT = 'Calibri';
const BANNER = 'POC - untuk ujian sahaja, bukan laman rasmi SEMy2030 / INSKEN.';
const dash = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

// pdfkit's built-in fonts only cover Latin-1: map the characters the rules texts use to ASCII.
const MAP = { '\u2265': '>=', '\u2264': '<=', '\u2014': '-', '\u2013': '-', '\u2192': '->', '\u2713': '[x]', '\u2717': '[ ]', '\u2026': '...', '\u201c': '"', '\u201d': '"', '\u2018': "'", '\u2019': "'", '\u00a0': ' ', '\u2022': '-' };
// eslint-disable-next-line no-control-regex -- on purpose: everything outside Latin-1 is mapped or replaced, pdfkit cannot draw it
export const ascii = (s) => String(s ?? '').replace(/[^\x00-\xff]/g, (c) => MAP[c] ?? '?');

export function reportData(record) {
  const s = record.saringan;
  const { card, bendera, laporan } = evaluate(s.ekstrak.profil.values, s.ekstrak.kewangan.values, record.dokumen);
  const state = { profil: s.ekstrak.profil.values, kewangan: s.ekstrak.kewangan.values, bendera };
  const c = S.consolidatedReport(state, card, laporan);
  const syor = [];
  syor.push(['Tahap dicadangkan', laporan.tahapDisyorkan ? `${laporan.tahapDisyorkan.ringkas} (${laporan.tahapDisyorkan.nama})` : 'Belum memenuhi kriteria minimum']);
  syor.push(['Skor kepatuhan', `${card.skor360}%`]);
  const lists = [
    ['Kekuatan', laporan.kekuatan], ['Jurang', laporan.jurang], ['Tindakan', laporan.tindakan.map((t) => t.teks)]
  ].filter(([, l]) => l.length);
  // Checks done outside the rules file (dates, duplicates) and the evidence quotes from the documents.
  const tambahan = (s.bendera || []).filter((x) => ['tarikhTamatSijil', 'tahunAkhirAkaun', 'dokumen'].includes(x.medan) || /sama dengan permohonan/.test(x.teks)).map((x) => x.teks);
  if (tambahan.length) lists.push(['Amaran semakan dokumen', tambahan]);
  const bukti = [];
  for (const part of ['profil', 'kewangan']) {
    for (const [key, m] of Object.entries(s.ekstrak[part].meta || {})) {
      if (!m?.bukti?.petikan) continue;
      const f = [...PROFILE_ALL, ...FINANCIAL_ALL].find((x) => x.key === key);
      const slot = S.DOC_SLOTS.find((d) => d.id === m.bukti.slot);
      bukti.push(`${f ? f.label : key}: "${m.bukti.petikan}" (${slot ? slot.label : m.bukti.slot}${m.bukti.halaman ? ', ms ' + m.bukti.halaman : ''})`);
    }
  }
  if (bukti.length) lists.push(['Bukti dokumen', bukti]);
  const k = record.keputusan;
  return {
    title: `Laporan Penilaian SEMy2030: ${dash(s.ekstrak.profil.values.nama)}`,
    id: record.id,
    banner: BANNER,
    stamp: `Dijana pada ${c.tarikh} | ID ${record.id}`,
    profil: c.bahagian1.medan.map(([a, b]) => [a, dash(b)]),
    kewangan: c.bahagian2.medan.map(([a, b]) => [a, dash(b)]),
    tiers: card.perTier.map((t) => ({
      title: `${t.tier.ringkas}: ${t.lulus}/${t.jumlah} kriteria dipenuhi (${t.pematuhan}%)${t.layak ? ' - LAYAK' : ''}`,
      rows: t.rows.filter((r) => r.kira).map((r) => [r.id, r.label, r.ambang, dash(r.nilai), r.status])
    })),
    syor, lists,
    ulasan: laporan.ulasanSekretariat || '',
    ringkasan: s.ringkasan,
    keputusan: k ? [
      ['Kategori', kategoriLabel(k.kategori) || k.kategori], ['Jumlah disalurkan', S.util.rm(k.jumlahDisalurkan)],
      ['Catatan', dash(k.catatan)], ['Disahkan oleh', `${k.by} (${(k.at || '').slice(0, 10)})`]
    ] : null
  };
}

export async function buildPptx(d) {
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in
  const base = (heading) => {
    const sl = p.addSlide();
    sl.addText(heading, { x: 0.5, y: 0.3, w: 12.3, h: 0.6, fontFace: PPT_FONT, fontSize: 24, bold: true, color: COLOR.primary });
    sl.addText(d.banner + '  ' + d.stamp, { x: 0.5, y: 7.0, w: 12.3, h: 0.3, fontFace: PPT_FONT, fontSize: 9, color: COLOR.muted });
    return sl;
  };
  const cell = (text, o = {}) => ({ text: String(text), options: { fontFace: PPT_FONT, fontSize: 11, color: COLOR.text, valign: 'top', border: { type: 'solid', pt: 0.5, color: COLOR.line }, ...o } });
  const pairs = (sl, rows) => sl.addTable(rows.map(([a, b]) => [cell(a, { bold: true, fill: { color: COLOR.headBg } }), cell(b)]), { x: 0.5, y: 1.1, w: 12.3, colW: [4, 8.3] });

  const t = p.addSlide();
  t.addText(d.title, { x: 0.7, y: 2.2, w: 11.9, h: 1.4, fontFace: PPT_FONT, fontSize: 32, bold: true, color: COLOR.primary });
  t.addText(d.stamp, { x: 0.7, y: 3.8, w: 11.9, h: 0.5, fontFace: PPT_FONT, fontSize: 14, color: COLOR.muted });
  t.addText(d.banner, { x: 0.7, y: 6.8, w: 11.9, h: 0.4, fontFace: PPT_FONT, fontSize: 11, color: COLOR.fail });

  pairs(base('Profil Organisasi'), d.profil);
  pairs(base('Data Kewangan'), d.kewangan);
  for (const tier of d.tiers) {
    const sl = base('Kad Skor Kriteria');
    sl.addText(tier.title, { x: 0.5, y: 1.0, w: 12.3, h: 0.4, fontFace: PPT_FONT, fontSize: 14, bold: true, color: COLOR.text });
    const head = ['ID', 'Kriteria', 'Ambang', 'Nilai', 'Status'].map((h) => cell(h, { bold: true, fill: { color: COLOR.headBg } }));
    const body = tier.rows.map((r) => r.map((v, i) => cell(v, i === 4 ? { bold: true, color: v === 'LULUS' ? COLOR.pass : v === 'GAGAL' ? COLOR.fail : COLOR.other } : {})));
    sl.addTable([head, ...body], { x: 0.5, y: 1.5, w: 12.3, colW: [0.7, 5, 3, 2, 1.6] });
  }
  const sy = base('Syor dan Ulasan Sekretariat');
  const runs = [];
  for (const [a, b] of d.syor) runs.push({ text: `${a}: `, options: { bold: true, breakLine: false } }, { text: b, options: { breakLine: true } });
  for (const [h, list] of d.lists) {
    runs.push({ text: h, options: { bold: true, breakLine: true } });
    for (const x of list.slice(0, 6)) runs.push({ text: x, options: { bullet: true, breakLine: true } });
  }
  if (d.ulasan) runs.push({ text: 'Ulasan Sekretariat', options: { bold: true, breakLine: true } }, { text: d.ulasan, options: { breakLine: true } });
  sy.addText(runs, { x: 0.5, y: 1.1, w: 12.3, h: 5.8, fontFace: PPT_FONT, fontSize: 12, color: COLOR.text, valign: 'top', fit: 'shrink' });
  if (d.keputusan) pairs(base('Keputusan'), d.keputusan);
  return Buffer.from(await p.write({ outputType: 'nodebuffer' }));
}

export function buildPdf(d) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42, info: { Title: ascii(d.title) } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const L = doc.page.margins.left, W = doc.page.width - L - doc.page.margins.right;
    const hex = (h) => '#' + h;
    const room = (h) => { if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage(); };
    const heading = (t) => { room(40); doc.moveDown(0.6).font('Helvetica-Bold').fontSize(14).fillColor(hex(COLOR.primary)).text(ascii(t), L); doc.moveDown(0.3); };
    const row = (cols, widths, { bold = false, bg, colors = [] } = {}) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
      const texts = cols.map(ascii);
      const h = Math.max(...texts.map((t, i) => doc.heightOfString(t, { width: widths[i] - 8 }))) + 8;
      room(h);
      const y = doc.y;
      let x = L;
      texts.forEach((t, i) => {
        if (bg) doc.rect(x, y, widths[i], h).fill(hex(bg));
        doc.rect(x, y, widths[i], h).lineWidth(0.5).stroke(hex(COLOR.line));
        doc.fillColor(hex(colors[i] || COLOR.text)).font(bold ? 'Helvetica-Bold' : 'Helvetica').text(t, x + 4, y + 4, { width: widths[i] - 8 });
        x += widths[i];
      });
      doc.y = y + h; doc.x = L;
    };
    const para = (t, o = {}) => { doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(hex(COLOR.text)).text(ascii(t), L, doc.y, { width: W, ...o }); };

    doc.font('Helvetica-Bold').fontSize(20).fillColor(hex(COLOR.primary)).text(ascii(d.title), L, doc.y, { width: W });
    doc.moveDown(0.3).font('Helvetica').fontSize(10).fillColor(hex(COLOR.muted)).text(ascii(d.stamp), L);
    doc.fillColor(hex(COLOR.fail)).text(ascii(d.banner), L);

    heading('Profil Organisasi');
    d.profil.forEach(([a, b]) => row([a, b], [W * 0.35, W * 0.65], { bg: undefined }));
    heading('Data Kewangan');
    d.kewangan.forEach(([a, b]) => row([a, b], [W * 0.35, W * 0.65]));
    heading('Kad Skor Kriteria');
    const cw = [28, W * 0.38, W * 0.27, W * 0.17, 0].map((v, i, a) => (i === 4 ? W - a.slice(0, 4).reduce((x, y) => x + y, 0) : v));
    for (const t of d.tiers) {
      room(60);
      para(t.title, { bold: true });
      doc.moveDown(0.2);
      row(['ID', 'Kriteria', 'Ambang', 'Nilai', 'Status'], cw, { bold: true, bg: COLOR.headBg });
      t.rows.forEach((r) => row(r, cw, { colors: [null, null, null, null, r[4] === 'LULUS' ? COLOR.pass : r[4] === 'GAGAL' ? COLOR.fail : COLOR.other] }));
      doc.moveDown(0.6);
    }
    heading('Syor dan Ulasan Sekretariat');
    d.syor.forEach(([a, b]) => para(`${a}: ${b}`));
    for (const [h, list] of d.lists) {
      doc.moveDown(0.3); para(h, { bold: true });
      list.forEach((x) => para('- ' + x));
    }
    if (d.ulasan) { doc.moveDown(0.3); para('Ulasan Sekretariat', { bold: true }); para(d.ulasan); }
    if (d.keputusan) { heading('Keputusan'); d.keputusan.forEach(([a, b]) => row([a, b], [W * 0.35, W * 0.65])); }
    doc.end();
  });
}


// Offer letter for the pemohon (F11). Placeholder wording marked CONTOH until INSKEN gives the real template.
export function buildSurat(record, today = new Date()) {
  const k = record.keputusan, p = record.profil || {};
  const tier = S.TIERS.find((t) => t.id === k.kategori);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: ascii(`Surat Tawaran ${record.id}`) } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 112;
    const para = (t, o = {}) => { doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 11).fillColor('#' + (o.color || COLOR.text)).text(ascii(t), 56, doc.y, { width: W }); doc.moveDown(o.gap ?? 0.6); };
    para('CONTOH - templat surat sebenar belum diterima daripada INSKEN. Bukan dokumen rasmi.', { bold: true, color: COLOR.fail, size: 9 });
    para('Institut Keusahawanan Negara (INSKEN)', { bold: true, size: 13, gap: 0.2 });
    para(`Rujukan: ${record.id}`, { size: 10, gap: 0.2 });
    para(`Tarikh: ${today.toISOString().slice(0, 10)}`, { size: 10, gap: 1 });
    para(p.nama || '-', { bold: true, gap: 0.2 });
    if (p.noPendaftaran) para(`No. pendaftaran: ${p.noPendaftaran}`, { size: 10, gap: 1 });
    para('Tuan/Puan,');
    para('PENARAFAN PERUSAHAAN SOSIAL SEMy2030', { bold: true });
    para(`Dengan sukacitanya dimaklumkan bahawa permohonan ${record.id} telah disemak dan organisasi tuan/puan diberi penarafan ${tier ? `${tier.nama} (${tier.ringkas})` : kategoriLabel(k.kategori)}.`);
    if (tier) para(`Tempoh sah penarafan: ${tier.sahLaku}. Yuran: ${tier.yuran}.`);
    if (k.jumlahDisalurkan > 0) para(`Jumlah penyaluran yang diluluskan: ${S.util.rm(k.jumlahDisalurkan)}.`);
    para('Butiran lanjut dan syarat akan dimaklumkan oleh pegawai INSKEN.', { gap: 1.2 });
    para('Sekian, terima kasih.', { gap: 2 });
    para('(Surat ini dijana oleh portal SEMy2030 dan tidak memerlukan tandatangan.)', { size: 9, color: COLOR.muted });
    doc.end();
  });
}
