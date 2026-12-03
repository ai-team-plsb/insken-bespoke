/*!
 * SEMY 2030 agent (prototype)
 *
 * Runs the SEMy2030 accreditation self-assessment in four steps, following
 * the "SEMy2030 Social Enterprise Accreditation Assessment — Workflow Notes":
 *
 *   Step 1  extractProfile()    Company profile extraction
 *   Step 2  extractFinancials() Financial data extraction (+ cross-check with step 1)
 *   Step 3  scoreCriteria()     Criteria scorecard: PASS/FAIL/N/A per criterion per tier
 *   Step 4  recommend()         Recommendation report
 *   Final   consolidatedReport() Bahagian 1–4 in fixed order
 *
 * Steps 3 and 4 are deterministic rules taken from the criteria table on
 * semy.com.my. Steps 1 and 2 are MOCKED: there is no real document reading in
 * this prototype. To plug in a real model, replace `MockExtractor` (bottom of
 * file) with an implementation that returns the same shape, e.g. one that
 * sends the uploaded files to an LLM and asks for the PROFILE_FIELDS /
 * FINANCIAL_FIELDS as JSON. Nothing else needs to change.
 *
 * Rules kept from the workflow notes:
 *  - Order matters: step 3 refuses to run until steps 1 and 2 are validated.
 *  - Missing data is flagged, never guessed (status "TIADA_DATA").
 *  - Thresholds are cited exactly when explaining a gap.
 *  - Kriteria Keahlian only applies to koperasi, otherwise "T/B" (N/A).
 *  - SE.Ac penyaluran is AND (profit ≥51% AND one operations criterion ≥51%);
 *    Aspiring SE and SE.B are OR.
 *  - All output text is in Bahasa Malaysia.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Reference data (from the "Tahap Penarafan" table on semy.com.my)
  // ---------------------------------------------------------------------------
  var TIERS = [
    {
      id: 'aspiring', tahap: 1, ringkas: 'Aspiring SE',
      nama: 'Tunas Perusahaan Sosial (Aspiring SE)',
      sahLaku: '1 tahun', yuran: 'Percuma',
      wajibDaftar: false, minBulan: 0,
      pendapatan: 10, keuntungan: 10, operasi: 10, logik: 'ATAU', koperasi: 25
    },
    {
      id: 'seb', tahap: 2, ringkas: 'SE.B',
      nama: 'Perusahaan Sosial Asas (SE.B)',
      sahLaku: '3 tahun', yuran: 'RM0 (asal RM50; promosi 1 Ogos – 31 Disember 2026)',
      wajibDaftar: true, minBulan: 6,
      pendapatan: 25, keuntungan: 30, operasi: 30, logik: 'ATAU', koperasi: 51
    },
    {
      id: 'seac', tahap: 3, ringkas: 'SE.Ac',
      nama: 'Perusahaan Sosial Diakreditasi (SE.Ac)',
      sahLaku: '5 tahun', yuran: 'RM300',
      wajibDaftar: true, minBulan: 24,
      pendapatan: 51, keuntungan: 51, operasi: 51, logik: 'DAN', koperasi: 75
    }
  ];

  var KUMPULAN_SASAR = [
    'Kanak-kanak', 'Warga Emas', 'Orang Kelainan Upaya', 'Gelandangan dan Pengemis',
    'Mangsa Bencana Alam', 'Mangsa Keganasan Rumah Tangga',
    'Pesalah di bawah perintah khidmat masyarakat', 'Mangsa Pemerdagangan Manusia',
    'Belia Kurang Bernasib Baik', 'Populasi Rentan', 'Masyarakat Orang Asli/ Asal',
    'Keluarga Rentan: Ibu Tunggal dan Bapa Tunggal', 'Orang yang mengalami ketagihan',
    'Bekas Banduan', 'Individu tanpa Dokumen', 'Golongan miskin dan miskin tegar',
    'Perlindungan Haiwan'
  ];

  var BADAN_PENDAFTARAN = ['SSM', 'SKM', 'ROS', 'PBT', 'Pesuruhjaya Sukan', 'Tiada Pendaftaran Organisasi'];

  // Document slots = "Dokumen Yang Diperlukan" on the site, plus an optional impact report
  var DOC_SLOTS = [
    { id: 'sijil', label: 'Salinan sijil pendaftaran organisasi', wajib: true, langkah: 1 },
    { id: 'tujuan', label: 'Dokumen yang menyatakan tujuan penubuhan dengan jelas', wajib: true, langkah: 1 },
    { id: 'akaun_pengurusan', label: 'Akaun Pengurusan (Management Account)', wajib: true, langkah: 2 },
    { id: 'akaun_beraudit', label: 'Akaun Beraudit Disatukan (Consolidated Audited Account)', wajib: true, langkah: 2 },
    { id: 'laporan_impak', label: 'Laporan pengukuran impak sosial dan/atau alam sekitar', wajib: false, langkah: 2 }
  ];

  var PROFILE_FIELDS = [
    { key: 'nama', label: 'Nama organisasi', type: 'text', sumber: 'sijil' },
    { key: 'badanPendaftaran', label: 'Badan pendaftaran', type: 'select', options: BADAN_PENDAFTARAN, sumber: 'sijil' },
    { key: 'noPendaftaran', label: 'Nombor pendaftaran', type: 'text', sumber: 'sijil' },
    { key: 'tarikhMula', label: 'Tarikh pendaftaran / mula beroperasi', type: 'date', sumber: 'sijil' },
    { key: 'statusOperasi', label: 'Status operasi', type: 'select', options: ['Beroperasi', 'Tidak aktif', 'Dalam proses pembubaran'], sumber: 'sijil' },
    { key: 'misi', label: 'Penyataan misi sosial dan/atau alam sekitar', type: 'textarea', sumber: 'tujuan' },
    { key: 'kumpulanSasar', label: 'Kumpulan sasar', type: 'multi', options: KUMPULAN_SASAR, sumber: 'tujuan' },
    { key: 'produk', label: 'Produk / perkhidmatan', type: 'text', sumber: 'tujuan' },
    { key: 'liputan', label: 'Liputan geografi', type: 'text', sumber: 'tujuan' }
  ];

  var FINANCIAL_FIELDS = [
    { key: 'tahunKewangan', label: 'Tahun kewangan', type: 'text' },
    { key: 'jenisAkaun', label: 'Jenis akaun yang digunakan', type: 'select', options: ['Beraudit', 'Pengurusan'] },
    { key: 'namaDalamAkaun', label: 'Nama organisasi dalam akaun', type: 'text' },
    { key: 'noDalamAkaun', label: 'No. pendaftaran dalam akaun', type: 'text' },
    { key: 'jumlahHasil', label: 'Jumlah hasil tahunan (RM)', type: 'money' },
    { key: 'hasilPerniagaanPct', label: 'Hasil daripada aktiviti perniagaan / dagangan', type: 'pct', metrik: 'pendapatan' },
    { key: 'untungBersih', label: 'Keuntungan / lebihan bersih (RM)', type: 'money' },
    { key: 'untungMisiPct', label: 'Keuntungan disalurkan kepada misi', type: 'pct', metrik: 'keuntungan' },
    { key: 'sokonganPct', label: 'Kos operasi: program sokongan kumpulan sasar', type: 'pct', metrik: 'operasi' },
    { key: 'bahanMentahPct', label: 'Kos operasi: bahan mentah / perolehan sumber', type: 'pct', metrik: 'operasi' },
    { key: 'pekerjaanPct', label: 'Kos operasi: pekerjaan / gaji kumpulan sasar', type: 'pct', metrik: 'operasi' },
    { key: 'keahlianKoperasiPct', label: 'Keahlian koperasi terdiri daripada kumpulan sasar', type: 'pct', koperasiSahaja: true, metrik: 'koperasi' },
    { key: 'komunitiManfaat', label: 'Komuniti penerima manfaat terdiri daripada kumpulan sasar', type: 'bool', koperasiSahaja: true }
  ];

  var STATUS = { LULUS: 'LULUS', GAGAL: 'GAGAL', TB: 'T/B', TIADA: 'TIADA DATA' };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  function isMissing(v) {
    return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0) ||
      (typeof v === 'number' && isNaN(v));
  }
  function mata(v) { return (Math.round(v * 10) / 10) + ' mata peratusan'; }
  function pct(v) { return isMissing(v) ? '—' : (Math.round(v * 10) / 10) + '%'; }
  function rm(v) {
    return isMissing(v) ? '—' : 'RM' + Number(v).toLocaleString('ms-MY', { maximumFractionDigits: 0 });
  }
  function tierById(id) { for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i]; return null; }
  function monthsBetween(dateStr, now) {
    if (isMissing(dateStr)) return null;
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    now = now || new Date();
    var m = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    if (now.getDate() < d.getDate()) m -= 1;
    return Math.max(0, m);
  }
  function addMonths(dateStr, n) {
    var d = new Date(dateStr); d.setMonth(d.getMonth() + n); return d;
  }
  function tarikhBM(d) {
    var bulan = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
    if (!(d instanceof Date)) d = new Date(d);
    return d.getDate() + ' ' + bulan[d.getMonth()] + ' ' + d.getFullYear();
  }
  function tempohText(bulan) {
    if (bulan === null) return '—';
    var t = Math.floor(bulan / 12), b = bulan % 12;
    return ((t ? t + ' tahun ' : '') + (b || !t ? b + ' bulan' : '')).trim();
  }
  function normName(s) {
    return String(s || '').toLowerCase()
      .replace(/\bberhad\b/g, 'bhd').replace(/\bsendirian\b/g, 'sdn')
      .replace(/[^a-z0-9]/g, '');
  }
  function normNo(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function isKoperasi(profile) { return profile && profile.badanPendaftaran === 'SKM'; }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---------------------------------------------------------------------------
  // Step 1 & 2 validation (missing data is flagged, never guessed)
  // ---------------------------------------------------------------------------
  function validateProfile(values) {
    var flags = [];
    var tiadaDaftar = values.badanPendaftaran === 'Tiada Pendaftaran Organisasi';
    PROFILE_FIELDS.forEach(function (f) {
      if (f.key === 'noPendaftaran' && tiadaDaftar) return;
      if (isMissing(values[f.key])) {
        flags.push({ tahap: 'amaran', medan: f.key, teks: f.label + ': tiada data. Medan ini diperlukan untuk penilaian dan tidak diandaikan.' });
      }
    });
    var bulan = monthsBetween(values.tarikhMula);
    if (bulan !== null && bulan < 6) {
      flags.push({ tahap: 'info', medan: 'tarikhMula', teks: 'Tempoh operasi ' + tempohText(bulan) + ' — kurang daripada ambang SE.B (≥6 bulan).' });
    }
    if (values.statusOperasi && values.statusOperasi !== 'Beroperasi') {
      flags.push({ tahap: 'amaran', medan: 'statusOperasi', teks: 'Status operasi "' + values.statusOperasi + '": organisasi perlu masih beroperasi untuk dinilai.' });
    }
    var teks = ((values.misi || '') + ' ' + (values.produk || '')).toLowerCase();
    if (/\bmlm\b|multi-level|dropship|sistem ejen/.test(teks)) {
      flags.push({ tahap: 'amaran', medan: 'produk', teks: 'Organisasi yang menjalankan Multi-Level Marketing (MLM) dan/atau sistem ejen dan dropship mungkin tidak menepati deskripsi perusahaan sosial.' });
    }
    return flags;
  }

  function validateFinancials(values, profile, docs) {
    var flags = [];
    var kop = isKoperasi(profile);
    FINANCIAL_FIELDS.forEach(function (f) {
      if (f.koperasiSahaja && !kop) return;
      if (f.key === 'komunitiManfaat') return; // optional alternative to keahlian
      if (isMissing(values[f.key])) {
        flags.push({ tahap: 'amaran', medan: f.key, teks: f.label + ': tiada data. Angka ini tidak diandaikan; kriteria berkaitan ditanda "TIADA DATA".' });
      }
    });
    if (!isMissing(values.untungBersih) && values.untungBersih <= 0) {
      flags.push({ tahap: 'amaran', medan: 'untungBersih', teks: 'Organisasi mencatat kerugian/defisit (' + rm(values.untungBersih) + '). Penyaluran keuntungan tidak dapat dipenuhi; kriteria operasi perlu digunakan.' });
    }
    // Below-threshold flags, citing exact thresholds
    FINANCIAL_FIELDS.forEach(function (f) {
      if (!f.metrik || isMissing(values[f.key])) return;
      if (f.koperasiSahaja && !kop) return;
      var v = values[f.key];
      var seb = tierById('seb')[f.metrik], seac = tierById('seac')[f.metrik];
      if (v < seb) flags.push({ tahap: 'info', medan: f.key, teks: f.label + ' ' + pct(v) + ' — di bawah ambang SE.B (≥' + seb + '%) dan SE.Ac (≥' + seac + '%).' });
      else if (v < seac) flags.push({ tahap: 'info', medan: f.key, teks: f.label + ' ' + pct(v) + ' — di bawah ambang SE.Ac (≥' + seac + '%).' });
    });
    // Audited vs management accounts
    var adaAudit = docs && docs.akaun_beraudit, adaUrus = docs && docs.akaun_pengurusan;
    if (values.jenisAkaun === 'Pengurusan' || (!adaAudit && adaUrus)) {
      flags.push({ tahap: 'info', medan: 'jenisAkaun', teks: 'Angka kewangan berdasarkan Akaun Pengurusan (tidak beraudit). Akaun Beraudit Disatukan masih diperlukan untuk pengesahan.' });
    }
    // Cross-check with step 1 profile
    var cross = crossCheck(values, profile);
    cross.forEach(function (c) { if (c.status !== 'padan') flags.push({ tahap: 'amaran', medan: c.medan, teks: c.teks }); });
    return flags;
  }

  function crossCheck(fin, profile) {
    var out = [];
    if (isMissing(fin.namaDalamAkaun) || isMissing(profile.nama)) {
      out.push({ medan: 'namaDalamAkaun', status: 'tiada', teks: 'Semakan silang nama organisasi tidak dapat dibuat (tiada data).' });
    } else if (normName(fin.namaDalamAkaun) !== normName(profile.nama)) {
      out.push({ medan: 'namaDalamAkaun', status: 'tidak_padan', teks: 'Ketidakpadanan: nama dalam akaun ("' + fin.namaDalamAkaun + '") berbeza daripada profil ("' + profile.nama + '"). Pastikan dokumen kewangan milik organisasi yang sama.' });
    } else {
      out.push({ medan: 'namaDalamAkaun', status: 'padan', teks: 'Nama organisasi dalam akaun sepadan dengan profil.' });
    }
    if (profile.badanPendaftaran !== 'Tiada Pendaftaran Organisasi') {
      if (isMissing(fin.noDalamAkaun) || isMissing(profile.noPendaftaran)) {
        out.push({ medan: 'noDalamAkaun', status: 'tiada', teks: 'Semakan silang nombor pendaftaran tidak dapat dibuat (tiada data).' });
      } else if (normNo(fin.noDalamAkaun) !== normNo(profile.noPendaftaran)) {
        out.push({ medan: 'noDalamAkaun', status: 'tidak_padan', teks: 'Ketidakpadanan: no. pendaftaran dalam akaun (' + fin.noDalamAkaun + ') berbeza daripada profil (' + profile.noPendaftaran + ').' });
      } else {
        out.push({ medan: 'noDalamAkaun', status: 'padan', teks: 'Nombor pendaftaran dalam akaun sepadan dengan profil.' });
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Step 3 — Criteria scorecard
  // ---------------------------------------------------------------------------
  function cmp(v, ambang) {
    if (isMissing(v)) return STATUS.TIADA;
    return v >= ambang ? STATUS.LULUS : STATUS.GAGAL;
  }
  function anyOf(statuses) {
    if (statuses.indexOf(STATUS.LULUS) >= 0) return STATUS.LULUS;
    if (statuses.indexOf(STATUS.TIADA) >= 0) return STATUS.TIADA;
    return STATUS.GAGAL;
  }

  function scoreTier(tier, p, f, asOf) {
    var rows = [];
    var bulan = monthsBetween(p.tarikhMula, asOf);
    var kop = isKoperasi(p);

    // --- Kriteria Umum
    var u1;
    if (p.statusOperasi && p.statusOperasi !== 'Beroperasi') u1 = STATUS.GAGAL;
    else if (!tier.wajibDaftar) u1 = isMissing(p.statusOperasi) ? STATUS.TIADA : STATUS.LULUS;
    else if (isMissing(p.badanPendaftaran) || bulan === null) u1 = STATUS.TIADA;
    else if (p.badanPendaftaran === 'Tiada Pendaftaran Organisasi') u1 = STATUS.GAGAL;
    else u1 = bulan >= tier.minBulan ? STATUS.LULUS : STATUS.GAGAL;
    rows.push({
      id: 'U1', kumpulan: 'Kriteria Umum', label: 'Berdaftar dan tempoh operasi',
      ambang: tier.wajibDaftar ? 'Berdaftar, ≥' + (tier.minBulan >= 12 ? (tier.minBulan / 12) + ' tahun' : tier.minBulan + ' bulan') : 'Tidak wajib',
      nilai: (p.badanPendaftaran || '—') + ', ' + tempohText(bulan), status: u1, kira: true
    });
    rows.push({
      id: 'U2', kumpulan: 'Kriteria Umum', label: 'Didorong matlamat sosial dan/atau alam sekitar',
      ambang: 'Misi jelas', nilai: isMissing(p.misi) ? '—' : 'Ada', status: isMissing(p.misi) ? STATUS.TIADA : STATUS.LULUS, kira: true
    });
    rows.push({
      id: 'U3', kumpulan: 'Kriteria Umum', label: 'Mempunyai kumpulan sasar yang jelas',
      ambang: '✓', nilai: isMissing(p.kumpulanSasar) ? '—' : p.kumpulanSasar.join(', '),
      status: isMissing(p.kumpulanSasar) ? STATUS.TIADA : STATUS.LULUS, kira: true
    });
    rows.push({
      id: 'U4', kumpulan: 'Kriteria Umum', label: 'Pendapatan daripada aktiviti perniagaan',
      ambang: '≥' + tier.pendapatan + '%', nilai: pct(f.hasilPerniagaanPct), status: cmp(f.hasilPerniagaanPct, tier.pendapatan), kira: true,
      metrik: 'pendapatan', nilaiNum: f.hasilPerniagaanPct, ambangNum: tier.pendapatan
    });

    // --- Kriteria Keahlian (koperasi sahaja)
    var k1;
    if (!kop) k1 = STATUS.TB;
    else k1 = anyOf([cmp(f.keahlianKoperasiPct, tier.koperasi),
      f.komunitiManfaat === true ? STATUS.LULUS : (f.komunitiManfaat === false ? STATUS.GAGAL : STATUS.TIADA)]);
    rows.push({
      id: 'K1', kumpulan: 'Kriteria Keahlian (Koperasi)', label: 'Keahlian koperasi daripada kumpulan sasar ATAU komuniti penerima manfaat daripada kumpulan sasar',
      ambang: '≥' + tier.koperasi + '% ATAU ✓',
      nilai: kop ? pct(f.keahlianKoperasiPct) + (f.komunitiManfaat === true ? ' / ✓' : f.komunitiManfaat === false ? ' / ✗' : ' / —') : 'Bukan koperasi',
      status: k1, kira: kop, metrik: 'koperasi', nilaiNum: f.keahlianKoperasiPct, ambangNum: tier.koperasi
    });

    // --- Kriteria Penyaluran
    var p1 = cmp(f.untungBersih !== null && f.untungBersih <= 0 ? 0 : f.untungMisiPct, tier.keuntungan);
    if (isMissing(f.untungMisiPct)) p1 = STATUS.TIADA;
    var ops = [
      { id: 'P2', key: 'sokonganPct', label: 'Sokongan (program untuk kumpulan sasar)' },
      { id: 'P3', key: 'bahanMentahPct', label: 'Bahan mentah / perolehan sumber' },
      { id: 'P4', key: 'pekerjaanPct', label: 'Pekerjaan kumpulan sasar' }
    ];
    rows.push({
      id: 'P1', kumpulan: 'Kriteria Penyaluran', label: 'Keuntungan disalurkan kepada misi',
      ambang: '≥' + tier.keuntungan + '% ' + tier.logik, nilai: pct(f.untungMisiPct), status: p1, kira: false, sub: true,
      metrik: 'keuntungan', nilaiNum: f.untungMisiPct, ambangNum: tier.keuntungan
    });
    var opStatuses = ops.map(function (o) {
      var s = cmp(f[o.key], tier.operasi);
      rows.push({
        id: o.id, kumpulan: 'Kriteria Penyaluran', label: o.label,
        ambang: '≥' + tier.operasi + '%' + (o.id !== 'P4' ? ' ATAU' : ''), nilai: pct(f[o.key]), status: s, kira: false, sub: true,
        metrik: 'operasi', nilaiNum: f[o.key], ambangNum: tier.operasi
      });
      return s;
    });
    var opsStatus = anyOf(opStatuses);
    var px;
    if (tier.logik === 'DAN') {
      if (p1 === STATUS.GAGAL || opsStatus === STATUS.GAGAL) px = STATUS.GAGAL;
      else if (p1 === STATUS.LULUS && opsStatus === STATUS.LULUS) px = STATUS.LULUS;
      else px = STATUS.TIADA;
    } else {
      px = anyOf([p1, opsStatus]);
    }
    rows.push({
      id: 'PX', kumpulan: 'Kriteria Penyaluran', label: 'Keputusan penyaluran (keuntungan ATAU/DAN kriteria operasi)',
      ambang: 'Keuntungan ≥' + tier.keuntungan + '% ' + tier.logik + ' operasi ≥' + tier.operasi + '%', nilai: '', status: px, kira: true, rumusan: true, opsStatus: opsStatus, p1Status: p1
    });

    var dikira = rows.filter(function (r) { return r.kira; });
    var lulus = dikira.filter(function (r) { return r.status === STATUS.LULUS; }).length;
    return {
      tier: tier,
      rows: rows,
      lulus: lulus,
      jumlah: dikira.length,
      pematuhan: Math.round(lulus / dikira.length * 100),
      layak: lulus === dikira.length
    };
  }

  function scoreCriteria(state) {
    if (!state || !state.profilDisahkan) throw new Error('Langkah 1 (Profil Organisasi) belum disahkan.');
    if (!state.kewanganDisahkan) throw new Error('Langkah 2 (Data Kewangan) belum disahkan.');
    var p = state.profil, f = state.kewangan;
    // state.tarikhNilai: optional "as at" date (e.g. a past application's approval date)
    var asOf = state.tarikhNilai ? new Date(state.tarikhNilai) : undefined;
    var perTier = TIERS.map(function (t) { return scoreTier(t, p, f, asOf); });
    var layak = null;
    perTier.forEach(function (s) { if (s.layak) layak = s; });
    var skor360 = Math.round(perTier.reduce(function (a, s) { return a + s.pematuhan; }, 0) / perTier.length);
    return { perTier: perTier, tahapLayak: layak ? layak.tier : null, skor360: skor360 };
  }

  // ---------------------------------------------------------------------------
  // Step 4 — Recommendation report
  // ---------------------------------------------------------------------------
  var METRIK_LABEL = {
    pendapatan: 'Hasil daripada aktiviti perniagaan',
    keuntungan: 'Keuntungan disalurkan kepada misi',
    operasi: 'Kos operasi disalurkan kepada misi',
    koperasi: 'Keahlian koperasi daripada kumpulan sasar'
  };

  function highestMet(metrik, v) {
    var best = null;
    TIERS.forEach(function (t) { if (!isMissing(v) && v >= t[metrik]) best = t; });
    return best;
  }

  function recommend(state, scorecard, opts) {
    opts = opts || {};
    var p = state.profil, f = state.kewangan, docs = state.dokumen || {};
    var tahap = scorecard.tahapLayak;
    var sasaranIdx = tahap ? tahap.tahap : 0; // index of the next tier
    var sasaran = TIERS[sasaranIdx] || null;
    var kop = isKoperasi(p);
    var bulan = monthsBetween(p.tarikhMula);

    // Strengths
    var kekuatan = [];
    var metrikVals = [
      ['pendapatan', f.hasilPerniagaanPct, METRIK_LABEL.pendapatan],
      ['keuntungan', f.untungMisiPct, METRIK_LABEL.keuntungan],
      ['operasi', f.sokonganPct, 'Kos operasi: program sokongan'],
      ['operasi', f.bahanMentahPct, 'Kos operasi: bahan mentah / perolehan'],
      ['operasi', f.pekerjaanPct, 'Kos operasi: pekerjaan kumpulan sasar']
    ];
    if (kop) metrikVals.push(['koperasi', f.keahlianKoperasiPct, METRIK_LABEL.koperasi]);
    metrikVals.forEach(function (m) {
      var t = highestMet(m[0], m[1]);
      if (t && t.tahap >= 2) kekuatan.push(m[2] + ' ' + pct(m[1]) + ' memenuhi ambang ' + t.ringkas + ' (≥' + t[m[0]] + '%).');
    });
    if (!isMissing(p.kumpulanSasar)) kekuatan.push('Kumpulan sasar dikenal pasti dengan jelas: ' + p.kumpulanSasar.join(', ') + '.');
    if (bulan !== null && bulan >= 24) kekuatan.push('Tempoh operasi ' + tempohText(bulan) + ' memenuhi ambang SE.Ac (≥2 tahun).');
    if (docs.akaun_beraudit && f.jenisAkaun === 'Beraudit') kekuatan.push('Penyata kewangan disokong oleh Akaun Beraudit Disatukan.');
    if (docs.laporan_impak) kekuatan.push('Laporan pengukuran impak sosial dan/atau alam sekitar telah disediakan.');

    // Gaps & conditions for the next tier, with exact thresholds
    var jurang = [];
    var tindakan = [];
    if (sasaran) {
      var sc = scorecard.perTier[sasaranIdx];
      var mataPerKriteria = Math.round(100 / sc.jumlah);
      sc.rows.forEach(function (r) {
        if (!r.kira || r.status === STATUS.LULUS || r.status === STATUS.TB) return;
        var g = gapFor(r, sasaran, p, f, bulan);
        if (!g) return;
        jurang.push(g.teks);
        g.tindakan.forEach(function (t) {
          tindakan.push({ teks: t.teks || t, perlu: t.perlu || null, kesan: '+' + mataPerKriteria + '% pematuhan ' + sasaran.ringkas, tier: sasaran.ringkas, tierId: sasaran.id });
        });
      });
    }

    // Document-based conditions
    DOC_SLOTS.forEach(function (d) {
      if (d.wajib && !docs[d.id]) tindakan.push({ teks: 'Muat naik ' + d.label + ' (dokumen wajib).', kesan: 'Diperlukan untuk permohonan', tier: '',
        perlu: { kriteria: 'DOC', dokumen: d.id } });
    });
    if (docs.akaun_pengurusan && !docs.akaun_beraudit) {
      jurang.push('Angka kewangan hanya berdasarkan Akaun Pengurusan; Akaun Beraudit Disatukan diperlukan untuk pengesahan.');
    }
    if (!docs.laporan_impak) {
      tindakan.push({ teks: 'Sediakan laporan pengukuran impak sosial dan/atau alam sekitar yang jelas untuk menyokong permohonan SE.Ac.', kesan: 'Mengukuhkan permohonan', tier: 'SE.Ac',
        perlu: { kriteria: 'DOC', dokumen: 'laporan_impak' } });
    }
    if (!tahap || tahap.id === 'aspiring') {
      tindakan.push({ teks: 'Ikuti Kursus Asas Keusahawanan Sosial anjuran INSKEN.', kesan: 'Digalakkan sebelum memohon', tier: '',
        perlu: { kriteria: 'KURSUS' } });
    }
    (state.bendera || []).forEach(function (b) {
      if (/Ketidakpadanan/.test(b.teks)) jurang.push(b.teks);
    });

    var laporan = {
      tahapDisyorkan: tahap,
      sasaranSeterusnya: sasaran,
      skor360: scorecard.skor360,
      pecahanSkor: scorecard.perTier.map(function (s) {
        return { tier: s.tier, lulus: s.lulus, jumlah: s.jumlah, pematuhan: s.pematuhan, layak: s.layak };
      }),
      kekuatan: kekuatan,
      jurang: jurang,
      tindakan: tindakan,
      ulasanSekretariat: opts.audience === 'pegawai' ? secretariatRemark(p, tahap, sasaran, jurang) : null
    };
    citeCases(laporan, state, opts.cases);
    return laporan;
  }

  function gapFor(r, sasaran, p, f, bulan) {
    switch (r.id) {
      case 'U1':
        if (p.statusOperasi && p.statusOperasi !== 'Beroperasi') {
          return { teks: 'Organisasi perlu berstatus "Beroperasi" (kini: ' + p.statusOperasi + ').', tindakan: ['Kemas kini status operasi organisasi.'] };
        }
        if (r.status === STATUS.TIADA) return { teks: 'Berdaftar dan tempoh operasi: tiada data (badan pendaftaran / tarikh mula).', tindakan: ['Lengkapkan maklumat pendaftaran dan muat naik sijil pendaftaran.'] };
        if (p.badanPendaftaran === 'Tiada Pendaftaran Organisasi') {
          return { teks: sasaran.ringkas + ' memerlukan organisasi berdaftar dengan undang-undang bertulis di Malaysia (SSM/SKM/ROS/PBT/Pesuruhjaya Sukan).', tindakan: ['Daftarkan organisasi dengan badan pendaftaran yang berkaitan.'] };
        }
        var layakPada = addMonths(p.tarikhMula, sasaran.minBulan);
        return {
          teks: 'Tempoh operasi ' + tempohText(bulan) + ' — ' + sasaran.ringkas + ' memerlukan ≥' + tempohText(sasaran.minBulan) + ' (kurang ' + tempohText(sasaran.minBulan - bulan) + ').',
          tindakan: [{ teks: 'Teruskan operasi; tempoh minimum ' + sasaran.ringkas + ' dicapai pada ' + tarikhBM(layakPada) + '.', perlu: { kriteria: 'U1' } }]
        };
      case 'U2':
        return { teks: 'Penyataan misi sosial dan/atau alam sekitar: tiada data.', tindakan: ['Muat naik dokumen yang menyatakan tujuan penubuhan dengan jelas.'] };
      case 'U3':
        return { teks: 'Kumpulan sasar: tiada data.', tindakan: ['Nyatakan kumpulan sasar yang jelas (rujuk senarai Kumpulan Sasar SEMy2030).'] };
      case 'U4':
        if (r.status === STATUS.TIADA) return { teks: 'Pendapatan daripada aktiviti perniagaan: tiada data (ambang ' + sasaran.ringkas + ' ≥' + sasaran.pendapatan + '%).', tindakan: ['Sediakan pecahan hasil mengikut sumber dalam akaun.'] };
        return {
          teks: 'Pendapatan daripada aktiviti perniagaan ' + pct(f.hasilPerniagaanPct) + ' — ambang ' + sasaran.ringkas + ' ialah ≥' + sasaran.pendapatan + '% (kurang ' + mata(sasaran.pendapatan - f.hasilPerniagaanPct) + ').',
          tindakan: [{ teks: 'Tingkatkan hasil daripada aktiviti perniagaan dari ' + pct(f.hasilPerniagaanPct) + ' ke ≥' + sasaran.pendapatan + '% (kurangkan kebergantungan pada geran/derma).',
            perlu: { kriteria: 'U4', metrik: 'hasilPerniagaanPct', nilai: f.hasilPerniagaanPct, ambang: sasaran.pendapatan } }]
        };
      case 'K1':
        if (r.status === STATUS.TIADA) return { teks: 'Keahlian koperasi: tiada data (ambang ' + sasaran.ringkas + ' ≥' + sasaran.koperasi + '% ATAU komuniti penerima manfaat daripada kumpulan sasar).', tindakan: ['Sediakan data keahlian koperasi mengikut kumpulan sasar.'] };
        return {
          teks: 'Keahlian koperasi daripada kumpulan sasar ' + pct(f.keahlianKoperasiPct) + ' — ambang ' + sasaran.ringkas + ' ialah ≥' + sasaran.koperasi + '% ATAU komuniti penerima manfaat terdiri daripada kumpulan sasar.',
          tindakan: [{ teks: 'Tingkatkan keahlian daripada kumpulan sasar ke ≥' + sasaran.koperasi + '%, atau buktikan komuniti penerima manfaat terdiri daripada kumpulan sasar.',
            perlu: { kriteria: 'K1', metrik: 'keahlianKoperasiPct', nilai: f.keahlianKoperasiPct, ambang: sasaran.koperasi } }]
        };
      case 'PX':
        return gapPenyaluran(r, sasaran, f);
    }
    return null;
  }

  function gapPenyaluran(r, t, f) {
    var opsVals = [['sokongan', f.sokonganPct, 'sokonganPct'], ['bahan mentah / perolehan', f.bahanMentahPct, 'bahanMentahPct'], ['pekerjaan', f.pekerjaanPct, 'pekerjaanPct']]
      .filter(function (o) { return !isMissing(o[1]); })
      .sort(function (a, b) { return b[1] - a[1]; });
    var terbaik = opsVals[0];
    var tindakan = [];
    var teks;
    if (t.logik === 'DAN') {
      var bah = [];
      if (r.p1Status !== STATUS.LULUS) {
        bah.push('keuntungan disalurkan ' + pct(f.untungMisiPct) + ' (perlu ≥' + t.keuntungan + '%, wajib)');
        tindakan.push(isMissing(f.untungMisiPct)
          ? 'Sediakan data peratus keuntungan yang disalurkan kepada misi.'
          : { teks: 'Tingkatkan penyaluran keuntungan kepada misi dari ' + pct(f.untungMisiPct) + ' ke ≥' + t.keuntungan + '% (wajib bagi SE.Ac).',
              perlu: { kriteria: 'P1', metrik: 'untungMisiPct', nilai: f.untungMisiPct, ambang: t.keuntungan } });
      }
      if (r.opsStatus !== STATUS.LULUS) {
        bah.push('kriteria operasi tertinggi ' + (terbaik ? terbaik[0] + ' ' + pct(terbaik[1]) : 'tiada data') + ' (perlu sekurang-kurangnya satu ≥' + t.operasi + '%)');
        tindakan.push(terbaik
          ? { teks: 'Tingkatkan kos operasi ' + terbaik[0] + ' untuk kumpulan sasar dari ' + pct(terbaik[1]) + ' ke ≥' + t.operasi + '%.',
              perlu: { kriteria: 'POPS', metrik: terbaik[2], nilai: terbaik[1], ambang: t.operasi } }
          : 'Sediakan pecahan kos operasi (sokongan, bahan mentah, pekerjaan) untuk kumpulan sasar.');
      }
      teks = 'Penyaluran SE.Ac memerlukan keuntungan ≥' + t.keuntungan + '% DAN sekurang-kurangnya satu kriteria operasi ≥' + t.operasi + '%. Jurang: ' + bah.join('; ') + '.';
    } else {
      var calon = [];
      if (!isMissing(f.untungMisiPct)) calon.push(['keuntungan disalurkan', f.untungMisiPct, t.keuntungan, 'P1', 'untungMisiPct']);
      if (terbaik) calon.push(['kos operasi ' + terbaik[0], terbaik[1], t.operasi, 'POPS', terbaik[2]]);
      calon.sort(function (a, b) { return (a[2] - a[1]) - (b[2] - b[1]); });
      if (calon.length) {
        var c = calon[0];
        teks = 'Penyaluran ' + t.ringkas + ': perlu keuntungan ≥' + t.keuntungan + '% ATAU mana-mana kriteria operasi ≥' + t.operasi + '%. Paling hampir: ' + c[0] + ' ' + pct(c[1]) + ' (kurang ' + mata(c[2] - c[1]) + ').';
        tindakan.push({ teks: 'Tingkatkan ' + c[0] + ' dari ' + pct(c[1]) + ' ke ≥' + c[2] + '% untuk memenuhi kriteria penyaluran ' + t.ringkas + '.',
          perlu: { kriteria: c[3], metrik: c[4], nilai: c[1], ambang: c[2] } });
      } else {
        teks = 'Penyaluran ' + t.ringkas + ': tiada data keuntungan atau kos operasi untuk dinilai.';
        tindakan.push('Sediakan data penyaluran keuntungan dan kos operasi kepada kumpulan sasar.');
      }
    }
    return { teks: teks, tindakan: tindakan };
  }

  // ---------------------------------------------------------------------------
  // Citations: past approved applications (SEMY360.CASES) as evidence for each action
  //
  // Prototype retrieval is deterministic. To use INSKEN's real database later, keep
  // the same case shape in SEMY360.CASES (or pass opts.cases) and/or replace the
  // ranking below with a search step that returns the same { no, kesId, nota } items.
  // ---------------------------------------------------------------------------
  var TIER_RANK = { aspiring: 1, seb: 2, seac: 3 };
  var LABEL_METRIK = {
    hasilPerniagaanPct: 'Hasil daripada aktiviti perniagaan',
    untungMisiPct: 'Keuntungan disalurkan kepada misi',
    sokonganPct: 'Kos operasi program sokongan',
    bahanMentahPct: 'Kos operasi bahan mentah / perolehan',
    pekerjaanPct: 'Kos operasi pekerjaan kumpulan sasar',
    keahlianKoperasiPct: 'Keahlian koperasi daripada kumpulan sasar'
  };
  var MAX_RUJUKAN = 2;

  function bulanTahun(d) {
    var bulan = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
    d = new Date(d); return bulan[d.getMonth()] + ' ' + d.getFullYear();
  }
  function caseState(c) {
    return { profil: c.profil, kewangan: c.kewangan, dokumen: c.dokumen, profilDisahkan: true, kewanganDisahkan: true, tarikhNilai: c.tarikhLulus };
  }
  function caseSahHingga(c) {
    var t = tierById(c.tier); var d = new Date(c.tarikhLulus);
    d.setFullYear(d.getFullYear() + parseInt(t.sahLaku, 10)); return d;
  }
  function caseLabel(c) { return c.tajuk + ' (' + tierById(c.tier).ringkas + ', lulus ' + bulanTahun(c.tarikhLulus) + ')'; }

  function rankFor(t) {
    if (t.tierId) return TIER_RANK[t.tierId];
    var hit = TIERS.filter(function (x) { return x.ringkas === t.tier; })[0];
    return hit ? hit.tahap : 0;
  }

  // Score one case as evidence for one action; null = not valid evidence
  function matchCase(c, t, p) {
    var need = t.perlu, minRank = rankFor(t);
    if (minRank && TIER_RANK[c.tier] < minRank) return null; // must be approved at the target tier or above
    if (need.kriteria === 'U1' && minRank && TIER_RANK[c.tier] !== minRank) return null; // waiting periods differ per tier
    var steps = c.perjalanan || [];
    var step = steps.filter(function (s) {
      return s.kriteria === need.kriteria && (!need.metrik || s.metrik === need.metrik) && (!need.dokumen || s.dokumen === need.dokumen);
    })[0];
    if (!step && need.kriteria === 'POPS') { // another operations criterion that reached the same threshold
      step = steps.filter(function (s) { return s.kriteria === 'POPS' && s.ke >= need.ambang; })[0];
    }
    var nota, skor = 0, metrik = step ? step.metrik : need.metrik;
    if (step && step.ke !== undefined) {
      if (need.ambang !== undefined && step.ke < need.ambang) return null; // did not reach the threshold
      nota = LABEL_METRIK[step.metrik] + ' ' + pct(step.dari) + ' → ' + pct(step.ke) + ': ' + step.langkah;
      skor = 100 - (isMissing(need.nilai) ? 0 : Math.abs(step.dari - need.nilai)) + (step.metrik === need.metrik ? 40 : 0);
    } else if (step) {
      nota = step.langkah; skor = 80;
    } else if (need.metrik && !isMissing(c.kewangan[need.metrik]) && c.kewangan[need.metrik] >= need.ambang) {
      nota = LABEL_METRIK[need.metrik] + ' ' + pct(c.kewangan[need.metrik]) + ' semasa diluluskan (ambang ≥' + need.ambang + '%).';
      skor = 40; // met the criterion, but no recorded improvement step
    } else {
      return null; // no forced citations
    }
    if (p.badanPendaftaran && c.profil.badanPendaftaran === p.badanPendaftaran) skor += 15;
    (p.kumpulanSasar || []).forEach(function (k) { if ((c.profil.kumpulanSasar || []).indexOf(k) >= 0) skor += 10; });
    if (minRank && TIER_RANK[c.tier] === minRank) skor += 15; // approved at exactly the tier being aimed for
    skor += new Date(c.tarikhLulus).getFullYear() - 2020; // slight preference for recent approvals
    return { kes: c, nota: nota, skor: skor, metrik: metrik };
  }

  function citeCases(laporan, state, cases) {
    cases = cases || global.SEMY360 && global.SEMY360.CASES || [];
    var p = state.profil || {};
    var senarai = [], noByKes = {};
    laporan.tindakan.forEach(function (t) {
      t.rujukan = [];
      if (!t.perlu || !cases.length) return;
      cases.map(function (c) { return matchCase(c, t, p); })
        .filter(Boolean)
        .sort(function (a, b) { return b.skor - a.skor; })
        .slice(0, MAX_RUJUKAN)
        .forEach(function (m) {
          var id = m.kes.id;
          if (!noByKes[id]) { noByKes[id] = senarai.length + 1; senarai.push({ no: noByKes[id], kes: m.kes, label: caseLabel(m.kes), petikan: [] }); }
          var ref = senarai[noByKes[id] - 1];
          ref.petikan.push(m.nota);
          t.rujukan.push({ no: noByKes[id], kesId: id, nota: m.nota });
        });
      t.rujukan.sort(function (a, b) { return a.no - b.no; });
    });
    laporan.rujukan = senarai;
    return laporan;
  }

  function secretariatRemark(p, tahap, sasaran, jurang) {
    var nama = p.nama || 'Organisasi pemohon';
    if (!tahap) {
      return 'Berdasarkan semakan dokumen, ' + nama + ' belum memenuhi kriteria minimum Tunas Perusahaan Sosial (Aspiring SE). ' +
        'Sekretariat mengesyorkan pemohon melengkapkan jurang yang dikenal pasti dan mengikuti Kursus Asas Keusahawanan Sosial anjuran INSKEN sebelum memohon semula.';
    }
    var s = 'Berdasarkan semakan dokumen dan data kewangan, ' + nama + ' memenuhi semua kriteria penarafan ' + tahap.nama +
      ' dan disyorkan untuk dianugerahkan penarafan tersebut dengan tempoh sah laku ' + tahap.sahLaku + '.';
    if (sasaran && jurang.length) {
      s += ' Bagi kemajuan ke tahap ' + sasaran.ringkas + ', organisasi perlu menangani ' + jurang.length + ' jurang yang dinyatakan dalam laporan ini.';
    }
    return s;
  }

  // ---------------------------------------------------------------------------
  // Final — consolidated report (Bahagian 1–4, fixed order)
  // ---------------------------------------------------------------------------
  function consolidatedReport(state, scorecard, laporan) {
    var p = state.profil, f = state.kewangan;
    var bulan = monthsBetween(p.tarikhMula);
    return {
      tarikh: tarikhBM(new Date()),
      bahagian1: {
        tajuk: 'Bahagian 1 — Profil Organisasi',
        medan: [
          ['Nama organisasi', p.nama], ['Badan pendaftaran', p.badanPendaftaran],
          ['Nombor pendaftaran', p.noPendaftaran], ['Tarikh pendaftaran / mula beroperasi', p.tarikhMula ? tarikhBM(p.tarikhMula) : null],
          ['Tempoh operasi', bulan === null ? null : tempohText(bulan)], ['Status operasi', p.statusOperasi],
          ['Misi sosial / alam sekitar', p.misi], ['Kumpulan sasar', isMissing(p.kumpulanSasar) ? null : p.kumpulanSasar.join(', ')],
          ['Produk / perkhidmatan', p.produk], ['Liputan geografi', p.liputan]
        ]
      },
      bahagian2: {
        tajuk: 'Bahagian 2 — Ringkasan Kewangan',
        medan: [
          ['Tahun kewangan', f.tahunKewangan], ['Jenis akaun', f.jenisAkaun],
          ['Jumlah hasil tahunan', isMissing(f.jumlahHasil) ? null : rm(f.jumlahHasil)],
          ['Hasil daripada aktiviti perniagaan', isMissing(f.hasilPerniagaanPct) ? null : pct(f.hasilPerniagaanPct)],
          ['Keuntungan / lebihan bersih', isMissing(f.untungBersih) ? null : rm(f.untungBersih)],
          ['Keuntungan disalurkan kepada misi', isMissing(f.untungMisiPct) ? null : pct(f.untungMisiPct)],
          ['Kos operasi: sokongan', isMissing(f.sokonganPct) ? null : pct(f.sokonganPct)],
          ['Kos operasi: bahan mentah / perolehan', isMissing(f.bahanMentahPct) ? null : pct(f.bahanMentahPct)],
          ['Kos operasi: pekerjaan kumpulan sasar', isMissing(f.pekerjaanPct) ? null : pct(f.pekerjaanPct)]
        ].concat(isKoperasi(p) ? [['Keahlian koperasi daripada kumpulan sasar', isMissing(f.keahlianKoperasiPct) ? null : pct(f.keahlianKoperasiPct)]] : []),
        bendera: (state.bendera || []).filter(function (b) { return b.langkah === 2; })
      },
      bahagian3: { tajuk: 'Bahagian 3 — Semakan Kriteria Penarafan', scorecard: scorecard },
      bahagian4: { tajuk: 'Bahagian 4 — Syor Penarafan', laporan: laporan }
    };
  }

  // ---------------------------------------------------------------------------
  // MOCK extraction (replace with a real model later)
  // ---------------------------------------------------------------------------
  var SCENARIOS = {
    kafe: {
      tajuk: 'Kafe Harapan Sdn. Bhd.',
      ringkasan: 'Kafe yang menggaji OKU pendengaran — beroperasi sejak 2020',
      fail: {
        sijil: 'Sijil_SSM_KafeHarapan.pdf', tujuan: 'Perlembagaan_KafeHarapan.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_2025.pdf', akaun_beraudit: 'Akaun_Beraudit_2025.pdf',
        laporan_impak: 'Laporan_Impak_2025.pdf'
      },
      profil: {
        nama: 'Kafe Harapan Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '202001012345 (1361234-K)',
        tarikhMula: '2020-03-15', statusOperasi: 'Beroperasi',
        misi: 'Menyediakan latihan kemahiran dan pekerjaan tetap kepada Orang Kelainan Upaya (OKU) pendengaran dalam industri makanan dan minuman.',
        kumpulanSasar: ['Orang Kelainan Upaya'], produk: 'Kafe, katering korporat dan latihan barista', liputan: 'Lembah Klang (Kuala Lumpur dan Selangor)'
      },
      kewangan: {
        tahunKewangan: '2025', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Kafe Harapan Sendirian Berhad', noDalamAkaun: '202001012345 (1361234-K)',
        jumlahHasil: 1250000, hasilPerniagaanPct: 94, untungBersih: 180000, untungMisiPct: 55,
        sokonganPct: 12, bahanMentahPct: 8, pekerjaanPct: 62, keahlianKoperasiPct: null, komunitiManfaat: null
      }
    },
    koperasi: {
      tajuk: 'Koperasi Wanita Tani Kuala Pilah Berhad',
      ringkasan: 'Koperasi ibu tunggal luar bandar — 15 bulan beroperasi',
      fail: {
        sijil: 'Sijil_SKM_KoperasiWanitaTani.pdf', tujuan: 'UndangUndangKecil_Koperasi.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_Okt2026.xlsx'
      },
      profil: {
        nama: 'Koperasi Wanita Tani Kuala Pilah Berhad', badanPendaftaran: 'SKM', noPendaftaran: 'NS-5-0123',
        tarikhMula: '2025-08-20', statusOperasi: 'Beroperasi',
        misi: 'Meningkatkan pendapatan ibu tunggal luar bandar melalui pertanian fertigasi dan pemasaran hasil secara kolektif.',
        kumpulanSasar: ['Keluarga Rentan: Ibu Tunggal dan Bapa Tunggal', 'Golongan miskin dan miskin tegar'],
        produk: 'Cili dan sayur-sayuran fertigasi', liputan: 'Daerah Kuala Pilah, Negeri Sembilan'
      },
      kewangan: {
        tahunKewangan: 'Nov 2025 – Okt 2026', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Koperasi Wanita Tani Kuala Pilah Bhd', noDalamAkaun: 'NS-5-0123',
        jumlahHasil: 210000, hasilPerniagaanPct: 68, untungBersih: 24000, untungMisiPct: 35,
        sokonganPct: 10, bahanMentahPct: 41, pekerjaanPct: 18, keahlianKoperasiPct: 64, komunitiManfaat: true
      }
    },
    pertubuhan: {
      tajuk: 'Pertubuhan Hijau Lestari Komuniti',
      ringkasan: 'NGO kitar semula bersama belia — baru 5 bulan, data tidak lengkap',
      fail: {
        sijil: 'Sijil_ROS_HijauLestari.jpg', tujuan: 'Perlembagaan_Pertubuhan.pdf', akaun_pengurusan: 'Penyata_Kewangan_Ringkas.pdf'
      },
      profil: {
        nama: 'Pertubuhan Hijau Lestari Komuniti', badanPendaftaran: 'ROS', noPendaftaran: 'PPM-011-10-01072026',
        tarikhMula: '2026-07-01', statusOperasi: 'Beroperasi',
        misi: 'Mengurangkan sisa plastik komuniti melalui kitar semula dan penghasilan kraf bersama belia kurang bernasib baik.',
        kumpulanSasar: ['Belia Kurang Bernasib Baik'], produk: 'Produk kraf daripada plastik kitar semula', liputan: null
      },
      kewangan: {
        tahunKewangan: 'Jul – Nov 2026', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Pertubuhan Hijau Lestari Komuniti', noDalamAkaun: 'PPM-011-10-02072026',
        jumlahHasil: 38000, hasilPerniagaanPct: 18, untungBersih: 4000, untungMisiPct: 12,
        sokonganPct: null, bahanMentahPct: null, pekerjaanPct: null, keahlianKoperasiPct: null, komunitiManfaat: null
      }
    }
  };

  var MockExtractor = {
    /**
     * @param {Object} docs  slotId -> {name, size, scenario?}
     * @param {Function} onLog  progress callback(string)
     * @returns {Promise<{values:Object, meta:Object}>}
     *   meta[key] = {status: 'diekstrak'|'tiada'|'perlu_isi', sumber: string}
     */
    extractProfile: function (docs, scenarioId, onLog) {
      return runExtraction(PROFILE_FIELDS, docs, scenarioId ? SCENARIOS[scenarioId].profil : null, onLog, [
        'Membaca sijil pendaftaran organisasi…',
        'Mengenal pasti badan pendaftaran dan nombor pendaftaran…',
        'Membaca dokumen tujuan penubuhan…',
        'Mengekstrak misi, kumpulan sasar dan produk/perkhidmatan…',
        'Menyusun profil organisasi…'
      ]);
    },
    extractFinancials: function (docs, scenarioId, onLog) {
      return runExtraction(FINANCIAL_FIELDS, docs, scenarioId ? SCENARIOS[scenarioId].kewangan : null, onLog, [
        'Membaca penyata kewangan…',
        'Mengenal pasti jenis akaun (beraudit / pengurusan)…',
        'Mengekstrak jumlah hasil dan pecahan sumber hasil…',
        'Mengira peratus penyaluran keuntungan dan kos operasi…',
        'Semakan silang dengan profil organisasi (Langkah 1)…'
      ]);
    }
  };

  function sourceFor(field, docs) {
    if (field.sumber) return docs[field.sumber] ? field.sumber : null;
    if (docs.akaun_beraudit) return 'akaun_beraudit';
    if (docs.akaun_pengurusan) return 'akaun_pengurusan';
    return null;
  }

  function runExtraction(fields, docs, scenarioValues, onLog, steps) {
    onLog = onLog || function () {};
    var values = {}, meta = {};
    var chain = Promise.resolve();
    steps.forEach(function (s) {
      chain = chain.then(function () { onLog(s); return delay(550 + Math.random() * 400); });
    });
    return chain.then(function () {
      fields.forEach(function (f) {
        var src = sourceFor(f, docs);
        var slot = src && DOC_SLOTS.filter(function (d) { return d.id === src; })[0];
        if (scenarioValues && src && !isMissing(scenarioValues[f.key])) {
          values[f.key] = scenarioValues[f.key];
          meta[f.key] = { status: 'diekstrak', sumber: slot ? slot.label : '' };
        } else if (!src) {
          values[f.key] = f.type === 'multi' ? [] : null;
          meta[f.key] = { status: 'tiada', sumber: 'Dokumen sumber tidak dimuat naik' };
        } else if (scenarioValues) {
          values[f.key] = f.type === 'multi' ? [] : null;
          meta[f.key] = { status: 'tiada', sumber: 'Tidak dijumpai dalam ' + (slot ? slot.label : 'dokumen') };
        } else {
          // Real uploads: the prototype cannot read files, so ask the user (never guess)
          values[f.key] = f.type === 'multi' ? [] : null;
          meta[f.key] = { status: 'perlu_isi', sumber: (slot ? slot.label : 'Dokumen') + ' — pengekstrakan AI belum aktif dalam prototaip' };
        }
      });
      onLog('Selesai.');
      return { values: values, meta: meta };
    });
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  global.SEMY360 = {
    TIERS: TIERS, KUMPULAN_SASAR: KUMPULAN_SASAR, DOC_SLOTS: DOC_SLOTS,
    PROFILE_FIELDS: PROFILE_FIELDS, FINANCIAL_FIELDS: FINANCIAL_FIELDS,
    STATUS: STATUS, SCENARIOS: SCENARIOS,
    extractor: MockExtractor,
    validateProfile: validateProfile,
    validateFinancials: validateFinancials,
    crossCheck: crossCheck,
    scoreCriteria: scoreCriteria,
    recommend: recommend,
    consolidatedReport: consolidatedReport,
    citeCases: citeCases,
    caseState: caseState,
    caseSahHingga: caseSahHingga,
    caseLabel: caseLabel,
    CASES: [],
    util: { isMissing: isMissing, pct: pct, rm: rm, monthsBetween: monthsBetween, tempohText: tempohText, tarikhBM: tarikhBM, isKoperasi: isKoperasi }
  };
})(typeof window !== 'undefined' ? window : globalThis);
