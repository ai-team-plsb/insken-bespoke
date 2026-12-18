// Sample documents (CONTRACT 13): made-up organisations and the PDFs that go with them.
// SAMPLE_SETS come from the demo organisations (SCENARIOS) in the rules file, renamed so they are plainly examples.
// buildDocs(set) draws one PDF per document slot with pdfkit. The seed data (CONTRACT 14) reuses it for its own records.
import PDFDocument from 'pdfkit';
import { S } from './rules.mjs';
import { ascii } from './report.mjs';

export const STAMP = 'DOKUMEN CONTOH - BUKAN DOKUMEN SEBENAR';

const SC = S.SCENARIOS;
const prefix = (s) => `CONTOH - ${s}`;
const mk = (id, key, tier, penerangan, extraProfil, impak) => ({
  id, nama: prefix(SC[key].tajuk), tier, jangkaan: S.TIERS.find((t) => t.id === tier).ringkas, penerangan,
  profil: { ...SC[key].profil, nama: prefix(SC[key].profil.nama), ...extraProfil },
  kewangan: { ...SC[key].kewangan, namaDalamAkaun: prefix(SC[key].kewangan.namaDalamAkaun) },
  impak
});

export const SAMPLE_SETS = [
  mk('kafe-harapan', 'kafe', 'seac',
    'Kafe di Lembah Klang yang menggaji OKU pendengaran, beroperasi sejak 2020, dengan akaun beraudit dan semua angka lengkap.',
    { negeri: 'Selangor', bidang: 'Makanan dan Minuman' },
    { penerima: 46, ringkas: 'Seramai 18 pekerja OKU pendengaran diberi pekerjaan tetap dan 28 peserta menamatkan latihan barista pada tahun 2025.', petunjuk: [['Pekerja OKU pendengaran bergaji tetap', '18 orang'], ['Peserta latihan barista tamat kursus', '28 orang'], ['Purata gaji bulanan pekerja sasaran', 'RM 2,150']] }),
  mk('koperasi-wanita-tani', 'koperasi', 'seb',
    'Koperasi ibu tunggal luar bandar di Kuala Pilah, 15 bulan beroperasi, memakai akaun pengurusan; kriteria keahlian koperasi dikira.',
    { negeri: 'Negeri Sembilan', bidang: 'Pertanian dan Agromakanan' },
    { penerima: 64, ringkas: 'Seramai 64 ahli koperasi, kebanyakannya ibu tunggal, memperoleh pendapatan tambahan daripada hasil fertigasi yang dipasarkan secara kolektif.', petunjuk: [['Ahli koperasi daripada kumpulan sasar', '64 daripada 100 orang'], ['Purata pendapatan tambahan sebulan setiap ahli', 'RM 380'], ['Tapak fertigasi yang diusahakan', '3 tapak']] }),
  mk('hijau-lestari', 'pertubuhan', 'aspiring',
    'Pertubuhan kitar semula bersama belia, baru 5 bulan; sebahagian angka tiada dan nombor pendaftaran dalam akaun berbeza daripada sijil.',
    { negeri: 'Pulau Pinang', bidang: 'Alam Sekitar dan Kitar Semula' },
    { penerima: 22, ringkas: 'Seramai 22 belia mengambil bahagian dalam program kitar semula dan kraf sejak Julai 2026. Pengukuran impak belum lengkap.', petunjuk: [['Belia yang mengambil bahagian', '22 orang'], ['Sisa plastik dikumpul', 'kira-kira 1.2 tan'], ['Pengiraan impak kewangan', 'belum dibuat']] })
];

// ---------- text helpers
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const tarikh = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : '-'; };
const rm = (n) => 'RM ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const has = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);

const BADAN = {
  SSM: { pihak: 'SURUHANJAYA SYARIKAT MALAYSIA', tajuk: 'PERAKUAN PENDAFTARAN SYARIKAT', jenis: 'Syarikat sendirian berhad', akta: 'Akta Syarikat 2016', noLabel: 'Nombor pendaftaran syarikat', ketua: 'Pendaftar Syarikat' },
  SKM: { pihak: 'SURUHANJAYA KOPERASI MALAYSIA', tajuk: 'PERAKUAN PENDAFTARAN KOPERASI', jenis: 'Koperasi', akta: 'Akta Koperasi 1993', noLabel: 'Nombor pendaftaran koperasi', ketua: 'Pesuruhjaya Koperasi' },
  ROS: { pihak: 'JABATAN PENDAFTARAN PERTUBUHAN MALAYSIA', tajuk: 'PERAKUAN PENDAFTARAN PERTUBUHAN', jenis: 'Pertubuhan', akta: 'Akta Pertubuhan 1966', noLabel: 'Nombor pendaftaran pertubuhan', ketua: 'Pendaftar Pertubuhan' },
  PBT: { pihak: 'PIHAK BERKUASA TEMPATAN', tajuk: 'LESEN PERNIAGAAN', jenis: 'Perniagaan berlesen', akta: 'Undang-undang Kecil Pelesenan Tred, Perniagaan dan Perindustrian', noLabel: 'Nombor lesen', ketua: 'Pegawai Pelesenan' },
  'Pesuruhjaya Sukan': { pihak: 'PESURUHJAYA SUKAN MALAYSIA', tajuk: 'PERAKUAN PENDAFTARAN PERSATUAN SUKAN', jenis: 'Persatuan sukan', akta: 'Akta Pembangunan Sukan 1997', noLabel: 'Nombor pendaftaran', ketua: 'Pesuruhjaya Sukan' }
};
const badanOf = (p) => BADAN[p.badanPendaftaran] || { pihak: 'TIADA PENDAFTARAN', tajuk: 'SURAT AKUAN ORGANISASI', jenis: 'Organisasi', akta: 'peraturan dalaman organisasi', noLabel: 'Nombor rujukan', ketua: 'Pengerusi' };

// Money figures worked out from the declared numbers. A figure that is missing stays missing (never invented).
function angka(k) {
  const hasil = k.jumlahHasil, untung = k.untungBersih;
  const kos = has(hasil) && has(untung) ? hasil - untung : null;
  const dari = (base, pct) => (has(base) && has(pct) ? Math.round((base * pct) / 100) : null);
  return {
    hasil, untung, kos,
    niaga: dari(hasil, k.hasilPerniagaanPct), lain: dari(hasil, has(k.hasilPerniagaanPct) ? 100 - k.hasilPerniagaanPct : null),
    misi: dari(untung, k.untungMisiPct),
    sokongan: dari(kos, k.sokonganPct), bahan: dari(kos, k.bahanMentahPct), kerja: dari(kos, k.pekerjaanPct)
  };
}

// ---------- pdf helpers
const L = 56, W = 483; // left margin, text width on A4 with 56pt margins
function makePdf(title, draw) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margins: { top: 64, bottom: 56, left: L, right: L },
      info: { Title: ascii(title), Producer: 'SEMy Portal POC (dokumen contoh)', CreationDate: new Date('2026-01-01T00:00:00Z') }
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
    // The sample line sits in the top margin of every page.
    const stamp = () => {
      const { x, y } = doc;
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#aa0000').text(STAMP, L, 30, { width: W, align: 'center', lineBreak: false });
      doc.fillColor('#000000'); doc.x = x; doc.y = y;
    };
    stamp();
    doc.on('pageAdded', stamp);
    try { draw(kit(doc)); doc.end(); } catch (e) { reject(e); }
  });
}

function kit(doc) {
  const room = (h) => { if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage(); };
  const t = (s) => ascii(s);
  const api = {
    doc,
    h1(s) { doc.font('Helvetica-Bold').fontSize(16).fillColor('#1a1a1a').text(t(s), L, doc.y, { width: W, align: 'center' }); doc.moveDown(0.6); return api; },
    h2(s) { room(40); doc.moveDown(0.5).font('Helvetica-Bold').fontSize(11.5).fillColor('#1a1a1a').text(t(s), L, doc.y, { width: W }); doc.moveDown(0.3); return api; },
    p(s, o = {}) { doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10.5).fillColor('#1a1a1a').text(t(s), L, doc.y, { width: W, align: o.align || 'left' }); doc.moveDown(0.5); return api; },
    // rows: array of cell arrays. widths sum to W. head: true draws the first row bold.
    table(rows, widths, { head = false } = {}) {
      rows.forEach((r, i) => {
        doc.font(head && i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
        const h = Math.max(...r.map((c, j) => doc.heightOfString(t(c), { width: widths[j] - 10 }))) + 8;
        room(h);
        let x = L; const y = doc.y;
        r.forEach((c, j) => {
          doc.rect(x, y, widths[j], h).strokeColor('#999999').lineWidth(0.5).stroke();
          doc.fillColor('#1a1a1a').text(t(c), x + 5, y + 4, { width: widths[j] - 10 });
          x += widths[j];
        });
        doc.x = L; doc.y = y + h;
      });
      doc.moveDown(0.7);
      return api;
    }
  };
  return api;
}

const jumlahSasar = (p) => (has(p.kumpulanSasar) ? p.kumpulanSasar.join('; ') : '-');

// ---------- the five documents
function sijil(s) {
  const p = s.profil, b = badanOf(p);
  return makePdf(`${b.tajuk} - ${p.nama}`, (k) => {
    k.p(b.pihak, { bold: true, align: 'center', size: 12 }).h1(b.tajuk);
    k.p(`Adalah dengan ini diperakui bahawa ${p.nama} telah didaftarkan di bawah ${b.akta} pada ${tarikh(p.tarikhMula)}.`, { align: 'center' });
    k.table([
      ['Nama', p.nama], [b.noLabel, p.noPendaftaran || '-'], ['Jenis', b.jenis],
      ['Tarikh pendaftaran', tarikh(p.tarikhMula)], ['Status', p.statusOperasi || '-'], ['Negeri', p.negeri || '-']
    ], [160, W - 160]);
    k.p('Perakuan ini dikeluarkan di bawah meterai pendaftaran (contoh).');
    k.doc.moveDown(2);
    k.doc.circle(L + 40, k.doc.y + 30, 30).strokeColor('#aa0000').lineWidth(1).stroke();
    k.doc.font('Helvetica-Bold').fontSize(8).fillColor('#aa0000').text('MATERAI CONTOH', L + 10, k.doc.y + 26, { width: 60, align: 'center' });
    k.doc.fillColor('#1a1a1a').font('Helvetica').fontSize(10).text(`( ${b.ketua} )`, L + 300, k.doc.y - 8, { width: 180, align: 'center' });
  });
}

function tujuan(s) {
  const p = s.profil;
  const jenis = p.badanPendaftaran === 'SKM' ? 'Undang-undang Kecil Koperasi' : p.badanPendaftaran === 'ROS' ? 'Perlembagaan Pertubuhan' : 'Penyata Tujuan Penubuhan';
  return makePdf(`${jenis} - ${p.nama}`, (k) => {
    k.h1(jenis).p(p.nama, { bold: true, align: 'center' });
    k.h2('Fasal 1: Nama dan pendaftaran').p(`Organisasi ini dikenali sebagai ${p.nama}, nombor pendaftaran ${p.noPendaftaran || '-'}, mula beroperasi pada ${tarikh(p.tarikhMula)}.`);
    k.h2('Fasal 2: Tujuan penubuhan (misi sosial dan/atau alam sekitar)').p(p.misi || '-');
    k.h2('Fasal 3: Kumpulan sasar').p(`Kumpulan sasar organisasi ini ialah: ${jumlahSasar(p)}.`);
    k.h2('Fasal 4: Produk dan perkhidmatan').p(has(p.produk) ? p.produk : 'Tidak dinyatakan.');
    if (has(p.liputan)) k.h2('Fasal 5: Liputan geografi').p(p.liputan);
    k.h2('Fasal terakhir: Pengagihan keuntungan').p('Keuntungan organisasi digunakan terutamanya untuk mencapai tujuan penubuhan di atas dan tidak diagihkan sebagai dividen kepada pemilik.');
  });
}

// One table of money lines. Lines whose figure is missing are left out; the caller says so in words.
function ringkasanKewangan(s) {
  const k = s.kewangan, a = angka(k);
  const rows = [['Perkara', 'Jumlah', 'Peratus']];
  if (has(a.hasil)) rows.push(['Jumlah hasil tahunan', rm(a.hasil), '100%']);
  if (has(a.niaga)) rows.push(['Hasil daripada jualan dan aktiviti perniagaan', rm(a.niaga), `${k.hasilPerniagaanPct}% daripada jumlah hasil`]);
  if (has(a.lain)) rows.push(['Geran, derma dan hasil lain', rm(a.lain), `${100 - k.hasilPerniagaanPct}% daripada jumlah hasil`]);
  if (has(a.untung)) rows.push(['Keuntungan / lebihan bersih', rm(a.untung), has(a.hasil) ? `${Math.round((a.untung / a.hasil) * 1000) / 10}% daripada jumlah hasil` : '-']);
  if (has(a.misi)) rows.push(['Keuntungan disalurkan kepada misi sosial', rm(a.misi), `${k.untungMisiPct}% daripada keuntungan`]);
  if (has(a.kos)) rows.push(['Jumlah kos operasi', rm(a.kos), '100%']);
  if (has(a.sokongan)) rows.push(['Kos program sokongan kumpulan sasar', rm(a.sokongan), `${k.sokonganPct}% daripada kos operasi`]);
  if (has(a.bahan)) rows.push(['Kos bahan mentah daripada pembekal kumpulan sasar', rm(a.bahan), `${k.bahanMentahPct}% daripada kos operasi`]);
  if (has(a.kerja)) rows.push(['Gaji pekerja daripada kumpulan sasar', rm(a.kerja), `${k.pekerjaanPct}% daripada kos operasi`]);
  return { rows, a, k };
}

function ayatKewangan(s) {
  const { a, k } = ringkasanKewangan(s);
  const out = [];
  if (has(a.hasil)) out.push(`Jumlah hasil tahunan ialah ${rm(a.hasil)}.`);
  if (has(a.niaga)) out.push(`Daripada jumlah itu, ${rm(a.niaga)} (${k.hasilPerniagaanPct}%) datang daripada aktiviti perniagaan.`);
  if (has(a.untung)) out.push(`Keuntungan bersih ialah ${rm(a.untung)}${has(a.misi) ? `, dan ${rm(a.misi)} (${k.untungMisiPct}% daripada keuntungan) disalurkan kepada misi sosial` : ''}.`);
  if (has(a.sokongan) || has(a.bahan) || has(a.kerja)) {
    out.push('Daripada kos operasi: ' + [
      has(a.sokongan) && `${rm(a.sokongan)} (${k.sokonganPct}%) untuk program sokongan`,
      has(a.bahan) && `${rm(a.bahan)} (${k.bahanMentahPct}%) untuk bahan mentah daripada kumpulan sasar`,
      has(a.kerja) && `${rm(a.kerja)} (${k.pekerjaanPct}%) untuk gaji pekerja kumpulan sasar`
    ].filter(Boolean).join('; ') + '.');
  } else out.push('Pecahan kos operasi mengikut program belum disediakan dalam akaun ini.');
  return out.join(' ');
}

function akaunPengurusan(s) {
  const p = s.profil, k = s.kewangan;
  return makePdf(`Akaun Pengurusan - ${k.namaDalamAkaun}`, (d) => {
    d.h1('Akaun Pengurusan (Management Account)');
    d.p(`${k.namaDalamAkaun}`, { bold: true, align: 'center' });
    d.p(`Nombor pendaftaran: ${k.noDalamAkaun || '-'}`, { align: 'center' });
    d.p(`Tempoh kewangan: ${k.tahunKewangan || '-'}. Disediakan oleh pihak pengurusan, belum diaudit.`, { align: 'center' });
    d.h2('Ringkasan hasil dan perbelanjaan').table(ringkasanKewangan(s).rows, [215, 100, 168], { head: true });
    d.h2('Catatan pengurusan').p(ayatKewangan(s));
    if (p.badanPendaftaran === 'SKM' && has(k.keahlianKoperasiPct)) {
      d.p(`Keahlian koperasi: ${k.keahlianKoperasiPct}% daripada ahli terdiri daripada kumpulan sasar.${k.komunitiManfaat === true ? ' Komuniti penerima manfaat juga terdiri daripada kumpulan sasar.' : ''}`);
    }
  });
}

function akaunBeraudit(s) {
  const k = s.kewangan;
  return makePdf(`Penyata Kewangan Beraudit - ${k.namaDalamAkaun}`, (d) => {
    d.h1('Penyata Kewangan Beraudit Disatukan');
    d.p('(Consolidated Audited Account)', { align: 'center' });
    d.p(k.namaDalamAkaun, { bold: true, align: 'center' });
    d.p(`Nombor pendaftaran: ${k.noDalamAkaun || '-'}`, { align: 'center' });
    d.p(`Tempoh kewangan: ${k.tahunKewangan || '-'}`, { align: 'center' });
    d.h2('Laporan juruaudit bebas').p('Pada pendapat kami, penyata kewangan ini memberikan gambaran yang benar dan saksama mengenai kedudukan kewangan organisasi. Laporan ini dibuat untuk tujuan contoh sahaja. Tetuan Azman & Rakan (CONTOH), Akauntan Berkanun.');
    d.h2('Penyata pendapatan yang diaudit').table(ringkasanKewangan(s).rows, [215, 100, 168], { head: true });
    d.h2('Nota 1: Ringkasan').p(ayatKewangan(s));
    d.h2('Nota 2: Dasar perakaunan').p('Penyata ini disediakan atas asas akruan dan mengikut piawaian perakaunan yang diterima pakai.');
  });
}

const defaultImpak = (s) => ({ penerima: 5 + Math.round((s.kewangan.jumlahHasil || 0) / 5000), ringkas: null, petunjuk: null });

function laporanImpak(s) {
  const p = s.profil, im = s.impak || defaultImpak(s);
  return makePdf(`Laporan Impak - ${p.nama}`, (d) => {
    d.h1('Laporan Pengukuran Impak Sosial dan Alam Sekitar').p(p.nama, { bold: true, align: 'center' });
    d.h2('Misi').p(p.misi || '-');
    d.h2('Hasil yang dicapai').p(im.ringkas || `Organisasi ini memberi manfaat secara langsung kepada kira-kira ${im.penerima} orang daripada kumpulan sasar: ${jumlahSasar(p)}.`);
    d.table([['Petunjuk', 'Nilai'], ...(im.petunjuk || [['Penerima manfaat langsung', `${im.penerima} orang`]])], [320, 163], { head: true });
    d.h2('Kaedah pengukuran').p('Angka dikumpul daripada senarai kehadiran, rekod gaji dan tinjauan ringkas kepada penerima manfaat pada akhir tempoh laporan. Angka ini ialah contoh rekaan.');
  });
}

export const SLOT_BUILDERS = { sijil, tujuan, akaun_pengurusan: akaunPengurusan, akaun_beraudit: akaunBeraudit, laporan_impak: laporanImpak };

// set: { profil, kewangan, impak? } (a SAMPLE_SETS entry, or the same shape built from a seed record). Returns { slot: Buffer }.
export async function buildDocs(set) {
  const slots = S.DOC_SLOTS.map((d) => d.id);
  const bufs = await Promise.all(slots.map((slot) => SLOT_BUILDERS[slot](set)));
  return Object.fromEntries(slots.map((slot, i) => [slot, bufs[i]]));
}
