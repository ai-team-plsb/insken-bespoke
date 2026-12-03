/*!
 * SEMY 2030 — page UI (prototype)
 * Renders the 4-step agent flow into #semy360-root using window.SEMY360.
 */
(function () {
  'use strict';
  var A = window.SEMY360;
  var root = document.getElementById('semy360-root');
  if (!A || !root) return;
  var U = A.util;

  var PEGAWAI = /(?:\?|&)mode=pegawai\b/.test(location.search);
  // Assessments are never stored: leaving or reloading the page discards everything.
  try { localStorage.removeItem('semy360-state-v1'); } catch (e) { /* storage unavailable */ } // data from older builds

  var LANGKAH = [
    { id: 0, label: 'Dokumen' },
    { id: 1, label: 'Profil Organisasi' },
    { id: 2, label: 'Data Kewangan' },
    { id: 3, label: 'Kad Skor Kriteria' },
    { id: 4, label: 'Syor Penarafan' }
  ];

  var state = fresh();
  var busy = false;
  var runId = 0; // bumped on reset so pending analysis results are dropped

  function fresh() {
    return {
      langkah: 0, senarioId: null, dokumen: {},
      profil: null, profilMeta: null, profilDisahkan: false,
      kewangan: null, kewanganMeta: null, kewanganDisahkan: false,
      notis: null, // latest message from the agent, shown above the step
      bendera: []
    };
  }
  function hasProgress() { return state.langkah > 0 || Object.keys(state.dokumen).length > 0; }

  function reset(ask) {
    if (ask && hasProgress() && !confirm('Reset permohonan? Semua dokumen, data dan keputusan penilaian akan dipadam dan tidak boleh dilihat semula.')) return;
    runId++; busy = false; state = fresh();
    closeCase();
    render(); toTop();
  }

  // Bring the stepper (and the agent's status / notice under it) into view below the sticky header
  function toTop() {
    var header = document.querySelector('header.elementor-location-header');
    var offset = (header ? header.getBoundingClientRect().height : 0) + 16;
    var y = root.getBoundingClientRect().top + window.pageYOffset - offset;
    if (Math.abs(window.pageYOffset - y) > 4) window.scrollTo({ top: y, behavior: 'smooth' });
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function $(sel, ctx) { return (ctx || root).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || root).querySelectorAll(sel)); }
  // Agent messages: shown live in the loading panel while analysing, then above the step
  function say(teks) {
    state.notis = teks;
    var st = document.getElementById('s360-status');
    if (st) st.textContent = teks;
  }
  function statusClass(s) {
    return { 'LULUS': 'ok', 'GAGAL': 'fail', 'T/B': 'na', 'TIADA DATA': 'missing' }[s] || 'na';
  }
  function statusBadge(s) { return '<span class="s360-st s360-st--' + statusClass(s) + '">' + esc(s) + '</span>'; }
  function tierClass(t) { return t ? 's360-tier--' + t.id : 's360-tier--none'; }
  function fileSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------
  function render() {
    root.innerHTML =
      '<ol class="s360-stepper" aria-label="Langkah penilaian">' + LANGKAH.map(function (l) {
        var cls = l.id === state.langkah ? 'is-active' : (l.id < state.langkah ? 'is-done' : '');
        return '<li class="' + cls + '"><span class="s360-stepper__n">' + (l.id === 0 ? '<i class="fa-solid fa-file-arrow-up"></i>' : l.id) + '</span><span class="s360-stepper__l">' + esc(l.label) + '</span></li>';
      }).join('') + '</ol>' +
      (hasProgress() ? '<div class="s360-toolbar"><button type="button" class="s360-link" id="s360-reset"><i class="fa-solid fa-rotate-left"></i> Reset Permohonan</button></div>' : '') +
      (!busy && state.notis && state.langkah > 0 ? '<div class="s360-notis" role="status"><img src="https://semy.com.my/wp-content/uploads/2022/10/favicon.png" alt=""><span>' + esc(state.notis) + '</span></div>' : '') +
      '<section class="s360-panel" id="s360-panel"></section>';
    var rb = $('#s360-reset');
    if (rb) rb.addEventListener('click', function () { reset(true); });
    var panel = $('#s360-panel');
    [renderDokumen, renderProfil, renderKewangan, renderKadSkor, renderSyor][state.langkah](panel);
    if (PEGAWAI) panel.insertAdjacentHTML('afterbegin', '<div class="s360-mode">Mod pegawai: ulasan Sekretariat dipaparkan.</div>');
  }

  function goto(n) {
    state.langkah = n; render();
    toTop();
  }

  // ---------------------------------------------------------------------------
  // Step 0 — documents
  // ---------------------------------------------------------------------------
  function renderDokumen(panel) {
    var scenarios = Object.keys(A.SCENARIOS).map(function (id) {
      var s = A.SCENARIOS[id];
      return '<button type="button" class="s360-demo' + (state.senarioId === id ? ' is-on' : '') + '" data-demo="' + id + '">' +
        '<strong>' + esc(s.tajuk) + '</strong><span>' + esc(s.ringkasan) + '</span></button>';
    }).join('');

    var slots = A.DOC_SLOTS.map(function (d) {
      var f = state.dokumen[d.id];
      return '<div class="s360-slot' + (f ? ' has-file' : '') + '" data-slot="' + d.id + '">' +
        '<div class="s360-slot__meta"><span class="s360-slot__label">' + esc(d.label) + '</span>' +
        (d.wajib ? '<span class="s360-tag s360-tag--req">Wajib</span>' : '<span class="s360-tag">Pilihan</span>') + '</div>' +
        (f
          ? '<div class="s360-slot__file"><i class="fa-solid fa-file-lines"></i><span>' + esc(f.name) + '</span><small>' + (f.size ? fileSize(f.size) : 'contoh') + '</small>' +
            '<button type="button" class="s360-link" data-remove="' + d.id + '">Buang</button></div>'
          : '<label class="s360-drop"><input type="file" data-upload="' + d.id + '" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.csv"><i class="fa-solid fa-cloud-arrow-up"></i> Seret fail ke sini atau <u>pilih fail</u></label>') +
        '</div>';
    }).join('');

    var count = Object.keys(state.dokumen).length;
    panel.innerHTML =
      '<h2 class="s360-h2">Muat Naik Dokumen</h2>' +
      '<p class="s360-p">Dokumen yang diperlukan adalah sama seperti permohonan Penarafan Perusahaan Sosial. Ejen akan mengekstrak profil dan data kewangan daripada dokumen ini.</p>' +
      '<div class="s360-demos"><span class="s360-demos__t">Cuba dengan contoh organisasi:</span>' + scenarios + '</div>' +
      '<div class="s360-slots">' + slots + '</div>' +
      '<div class="s360-actions">' +
        '<span class="s360-hint">' + count + ' daripada ' + A.DOC_SLOTS.length + ' dokumen dimuat naik</span>' +
        '<button type="button" class="theme_styling_button s360-btn" id="s360-start"' + (count ? '' : ' disabled') + '>Mulakan Penilaian SEMY 2030</button>' +
      '</div>';

    $all('[data-demo]', panel).forEach(function (b) {
      b.addEventListener('click', function () { pickScenario(b.getAttribute('data-demo')); });
    });
    $all('[data-upload]', panel).forEach(function (inp) {
      inp.addEventListener('change', function () { if (inp.files[0]) addFile(inp.getAttribute('data-upload'), inp.files[0]); });
      var drop = inp.parentNode;
      ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('is-over'); }); });
      drop.addEventListener('drop', function (e) {
        e.preventDefault();
        if (e.dataTransfer.files[0]) addFile(inp.getAttribute('data-upload'), e.dataTransfer.files[0]);
      });
    });
    $all('[data-remove]', panel).forEach(function (b) {
      b.addEventListener('click', function () {
        delete state.dokumen[b.getAttribute('data-remove')];
        if (state.senarioId) state.senarioId = null;
        render();
      });
    });
    panel.insertAdjacentHTML('beforeend', casesGallery());
    $('#s360-start', panel).addEventListener('click', startStep1);
  }

  function pickScenario(id) {
    var s = A.SCENARIOS[id];
    state = fresh();
    state.senarioId = id;
    Object.keys(s.fail).forEach(function (k) { state.dokumen[k] = { name: s.fail[k], size: 0, contoh: true }; });
    state.notis = Object.keys(s.fail).length + ' dokumen contoh dimuatkan. Tekan "Mulakan Penilaian SEMY 2030" apabila sedia.';
    render();
  }

  function addFile(slot, file) {
    if (state.senarioId) { // switching from a demo to real uploads
      state.senarioId = null;
      Object.keys(state.dokumen).forEach(function (k) { if (state.dokumen[k].contoh) delete state.dokumen[k]; });
    }
    state.dokumen[slot] = { name: file.name, size: file.size };
    render();
  }

  // ---------------------------------------------------------------------------
  // Step 1 — profile
  // ---------------------------------------------------------------------------
  function startStep1() {
    state.profilDisahkan = false; state.kewanganDisahkan = false;
    state.langkah = 1; state.profil = null;
    state.notis = 'Ejen sedang membaca ' + Object.keys(state.dokumen).length + ' dokumen anda…';
    busy = true; render(); toTop();
    var id = runId;
    A.extractor.extractProfile(state.dokumen, state.senarioId, function (m) { if (id === runId && m !== 'Selesai.') say(m); })
      .then(function (res) {
        if (id !== runId) return;
        busy = false;
        keepOriginal(res);
        state.profil = res.values; state.profilMeta = res.meta;
        var miss = countStatus(res.meta);
        say('Langkah 1 selesai: ' + miss.diekstrak + ' medan diekstrak' +
          (miss.tiada ? ', ' + miss.tiada + ' medan tiada data' : '') +
          (miss.perlu_isi ? ', ' + miss.perlu_isi + ' medan perlu diisi' : '') +
          '. Sila semak dan sahkan profil organisasi.');
        render();
      });
  }

  function countStatus(meta) {
    var c = { diekstrak: 0, tiada: 0, perlu_isi: 0 };
    Object.keys(meta).forEach(function (k) { c[meta[k].status] = (c[meta[k].status] || 0) + 1; });
    return c;
  }

  function loadingPanel(panel, title) {
    panel.innerHTML = '<h2 class="s360-h2">' + esc(title) + '</h2>' +
      '<p class="s360-status"><span class="s360-dots"><span></span><span></span><span></span></span><span id="s360-status" aria-live="polite">' + esc(busy && state.notis ? state.notis : 'Ejen sedang menganalisis…') + '</span></p>' +
      '<div class="s360-skel"><div></div><div></div><div></div><div></div><div></div></div>';
  }

  function fieldInput(f, value, scope) {
    var id = 's360-' + scope + '-' + f.key;
    var v = value;
    switch (f.type) {
      case 'select':
        return '<select id="' + id + '" data-field="' + f.key + '"><option value="">— Sila Pilih —</option>' +
          f.options.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
      case 'textarea':
        return '<textarea id="' + id + '" data-field="' + f.key + '" rows="3">' + esc(v) + '</textarea>';
      case 'date':
        return '<input type="date" id="' + id + '" data-field="' + f.key + '" value="' + esc(v) + '">';
      case 'multi':
        v = v || [];
        return '<div class="s360-chips" id="' + id + '" data-field="' + f.key + '" data-multi="1">' + f.options.map(function (o) {
          return '<label class="s360-chip"><input type="checkbox" value="' + esc(o) + '"' + (v.indexOf(o) >= 0 ? ' checked' : '') + '><span>' + esc(o) + '</span></label>';
        }).join('') + '</div>';
      case 'pct':
        return '<div class="s360-suffix"><input type="number" min="0" max="100" step="0.1" id="' + id + '" data-field="' + f.key + '" data-num="1" value="' + (U.isMissing(v) ? '' : v) + '"><span>%</span></div>';
      case 'money':
        return '<div class="s360-prefix"><span>RM</span><input type="number" step="1" id="' + id + '" data-field="' + f.key + '" data-num="1" value="' + (U.isMissing(v) ? '' : v) + '"></div>';
      case 'bool':
        return '<select id="' + id + '" data-field="' + f.key + '" data-bool="1"><option value="">— Tiada data —</option>' +
          '<option value="1"' + (v === true ? ' selected' : '') + '>Ya</option><option value="0"' + (v === false ? ' selected' : '') + '>Tidak</option></select>';
      default:
        return '<input type="text" id="' + id + '" data-field="' + f.key + '" value="' + esc(v) + '">';
    }
  }

  function asalText(v) {
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak';
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return U.tarikhBM(v);
    return v;
  }
  // Remember what the agent extracted, so user edits can be shown as such
  function keepOriginal(res) {
    Object.keys(res.meta).forEach(function (k) { res.meta[k].asal = JSON.parse(JSON.stringify(res.values[k])); });
    return res;
  }

  function metaChip(meta, value) {
    if (!meta) return '';
    var filled = !U.isMissing(value);
    if (meta.status === 'diekstrak') {
      if (JSON.stringify(value) !== JSON.stringify(meta.asal)) {
        return '<span class="s360-src s360-src--user"><i class="fa-solid fa-user-pen"></i> Diubah oleh pengguna (asal: ' + esc(asalText(meta.asal)) + ')</span>';
      }
      return '<span class="s360-src s360-src--ok" title="' + esc(meta.sumber) + '"><i class="fa-solid fa-wand-magic-sparkles"></i> Diekstrak: ' + esc(meta.sumber) + '</span>';
    }
    if (filled) return '<span class="s360-src s360-src--user"><i class="fa-solid fa-user-pen"></i> Diisi oleh pengguna</span>';
    if (meta.status === 'perlu_isi') return '<span class="s360-src s360-src--todo"><i class="fa-solid fa-pen"></i> Perlu diisi — ' + esc(meta.sumber) + '</span>';
    return '<span class="s360-src s360-src--missing"><i class="fa-solid fa-triangle-exclamation"></i> Tiada data — ' + esc(meta.sumber) + '</span>';
  }

  function readFields(panel, target) {
    $all('[data-field]', panel).forEach(function (el) {
      var k = el.getAttribute('data-field');
      if (el.getAttribute('data-multi')) {
        target[k] = $all('input:checked', el).map(function (c) { return c.value; });
      } else if (el.getAttribute('data-num')) {
        target[k] = el.value === '' ? null : Number(el.value);
      } else if (el.getAttribute('data-bool')) {
        target[k] = el.value === '' ? null : el.value === '1';
      } else {
        target[k] = el.value === '' ? null : el.value;
      }
    });
  }

  function flagsHtml(flags) {
    if (!flags.length) return '<div class="s360-flags s360-flags--ok"><i class="fa-solid fa-circle-check"></i> Tiada isu dikesan.</div>';
    return '<ul class="s360-flags">' + flags.map(function (b) {
      return '<li class="s360-flag s360-flag--' + b.tahap + '"><i class="fa-solid ' + (b.tahap === 'amaran' ? 'fa-triangle-exclamation' : 'fa-circle-info') + '"></i> ' + esc(b.teks) + '</li>';
    }).join('') + '</ul>';
  }

  function renderProfil(panel) {
    if (!state.profil) return loadingPanel(panel, 'Langkah 1 — Pengekstrakan Profil Organisasi');
    var p = state.profil;
    var fields = A.PROFILE_FIELDS.map(function (f) {
      return '<div class="s360-field' + (f.type === 'multi' || f.type === 'textarea' ? ' s360-field--wide' : '') + '" data-wrap="' + f.key + '">' +
        '<label for="s360-p-' + f.key + '">' + esc(f.label) + '</label>' + fieldInput(f, p[f.key], 'p') +
        '<div class="s360-field__src">' + metaChip(state.profilMeta[f.key], p[f.key]) + '</div></div>';
    }).join('');
    panel.innerHTML =
      '<h2 class="s360-h2">Langkah 1 — Profil Organisasi</h2>' +
      '<p class="s360-p">Semak maklumat yang diekstrak oleh ejen. Medan yang tiada data <strong>tidak diandaikan</strong>: lengkapkan jika anda mempunyai maklumat tersebut, atau biarkan dan ia akan ditanda dalam laporan.</p>' +
      '<form class="s360-form" id="s360-form" autocomplete="off">' + fields + '</form>' +
      '<h3 class="s360-h3">Bendera Langkah 1</h3><div id="s360-flags"></div>' +
      '<div class="s360-actions">' +
        '<button type="button" class="s360-btn-ghost" id="s360-back">Kembali</button>' +
        '<button type="button" class="theme_styling_button s360-btn" id="s360-next">Sahkan Profil &amp; Teruskan</button>' +
      '</div>';
    var form = $('#s360-form', panel);
    function refresh() {
      readFields(form, state.profil);
      $('#s360-flags', panel).innerHTML = flagsHtml(A.validateProfile(state.profil));
      A.PROFILE_FIELDS.forEach(function (f) {
        var w = form.querySelector('[data-wrap="' + f.key + '"] .s360-field__src');
        if (w) w.innerHTML = metaChip(state.profilMeta[f.key], state.profil[f.key]);
      });
    }
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);
    $('#s360-flags', panel).innerHTML = flagsHtml(A.validateProfile(p));
    $('#s360-back', panel).addEventListener('click', function () { goto(0); });
    $('#s360-next', panel).addEventListener('click', function () {
      refresh();
      state.profilDisahkan = true;
      var f1 = A.validateProfile(state.profil);
      say('Profil disahkan' + (f1.length ? ' dengan ' + f1.length + ' bendera' : '') + '. Langkah 2: saya akan mengekstrak data kewangan dan menyemak silang dengan profil.');
      startStep2();
    });
  }

  // ---------------------------------------------------------------------------
  // Step 2 — financials
  // ---------------------------------------------------------------------------
  function startStep2() {
    state.langkah = 2; state.kewangan = null; state.kewanganDisahkan = false;
    busy = true; render(); toTop();
    var id = runId;
    A.extractor.extractFinancials(state.dokumen, state.senarioId, function (m) { if (id === runId && m !== 'Selesai.') say(m); })
      .then(function (res) {
        if (id !== runId) return;
        busy = false;
        keepOriginal(res);
        state.kewangan = res.values; state.kewanganMeta = res.meta;
        var flags = A.validateFinancials(state.kewangan, state.profil, state.dokumen);
        var warn = flags.filter(function (b) { return b.tahap === 'amaran'; }).length;
        say('Langkah 2 selesai. ' + (warn ? warn + ' amaran memerlukan perhatian anda' : 'Tiada amaran kritikal') + '. Sila semak angka kewangan sebelum saya menjana kad skor.');
        render();
      });
  }

  function thresholdBar(f, v) {
    if (!f.metrik) return '';
    var ts = A.TIERS.map(function (t) { return t[f.metrik]; });
    var marks = A.TIERS.map(function (t) {
      return '<i class="s360-bar__mark" style="left:' + t[f.metrik] + '%" title="' + esc(t.ringkas) + ' ≥' + t[f.metrik] + '%"><b>' + esc(t.ringkas) + '</b></i>';
    }).join('');
    var w = U.isMissing(v) ? 0 : Math.min(100, Math.max(0, v));
    var cls = U.isMissing(v) ? 'missing' : (v >= ts[2] ? 'seac' : v >= ts[1] ? 'seb' : v >= ts[0] ? 'aspiring' : 'none');
    return '<div class="s360-bar s360-bar--' + cls + '"><span style="width:' + w + '%"></span>' + marks + '</div>';
  }

  function renderKewangan(panel) {
    if (!state.kewangan) return loadingPanel(panel, 'Langkah 2 — Pengekstrakan Data Kewangan');
    var k = state.kewangan;
    var kop = U.isKoperasi(state.profil);
    var fields = A.FINANCIAL_FIELDS.filter(function (f) { return !f.koperasiSahaja || kop; }).map(function (f) {
      return '<div class="s360-field' + (f.metrik ? ' s360-field--metric' : '') + '" data-wrap="' + f.key + '">' +
        '<label for="s360-k-' + f.key + '">' + esc(f.label) + '</label>' + fieldInput(f, k[f.key], 'k') +
        '<div class="s360-field__bar">' + thresholdBar(f, k[f.key]) + '</div>' +
        '<div class="s360-field__src">' + metaChip(state.kewanganMeta[f.key], k[f.key]) + '</div></div>';
    }).join('');
    panel.innerHTML =
      '<h2 class="s360-h2">Langkah 2 — Data Kewangan</h2>' +
      '<p class="s360-p">Angka diekstrak daripada penyata kewangan dan disemak silang dengan profil Langkah 1. Garisan pada setiap peratusan menunjukkan ambang <strong>Aspiring SE</strong>, <strong>SE.B</strong> dan <strong>SE.Ac</strong>.' +
      (kop ? ' Organisasi didaftarkan di bawah SKM, jadi <strong>Kriteria Keahlian (Koperasi)</strong> turut dinilai.' : '') + '</p>' +
      '<form class="s360-form" id="s360-form" autocomplete="off">' + fields + '</form>' +
      '<h3 class="s360-h3">Semakan Silang dengan Profil</h3><div id="s360-cross"></div>' +
      '<h3 class="s360-h3">Bendera Langkah 2</h3><div id="s360-flags"></div>' +
      '<div class="s360-actions">' +
        '<button type="button" class="s360-btn-ghost" id="s360-back">Kembali ke Profil</button>' +
        '<button type="button" class="theme_styling_button s360-btn" id="s360-next">Sahkan &amp; Jana Kad Skor</button>' +
      '</div>';
    var form = $('#s360-form', panel);
    function paint() {
      var flags = A.validateFinancials(state.kewangan, state.profil, state.dokumen);
      $('#s360-flags', panel).innerHTML = flagsHtml(flags.filter(function (b) { return !/Ketidakpadanan|Semakan silang/.test(b.teks); }));
      $('#s360-cross', panel).innerHTML = '<ul class="s360-cross">' + A.crossCheck(state.kewangan, state.profil).map(function (c) {
        var ic = c.status === 'padan' ? 'fa-circle-check' : c.status === 'tiada' ? 'fa-circle-question' : 'fa-circle-xmark';
        return '<li class="s360-cross--' + c.status + '"><i class="fa-solid ' + ic + '"></i> ' + esc(c.teks) + '</li>';
      }).join('') + '</ul>';
      A.FINANCIAL_FIELDS.forEach(function (f) {
        var w = form.querySelector('[data-wrap="' + f.key + '"]');
        if (!w) return;
        w.querySelector('.s360-field__src').innerHTML = metaChip(state.kewanganMeta[f.key], state.kewangan[f.key]);
        w.querySelector('.s360-field__bar').innerHTML = thresholdBar(f, state.kewangan[f.key]);
      });
    }
    function refresh() { readFields(form, state.kewangan); paint(); }
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);
    paint();
    $('#s360-back', panel).addEventListener('click', function () { state.profilDisahkan = false; goto(1); });
    $('#s360-next', panel).addEventListener('click', function () {
      refresh();
      state.kewanganDisahkan = true;
      state.bendera = A.validateProfile(state.profil).map(function (b) { b.langkah = 1; return b; })
        .concat(A.validateFinancials(state.kewangan, state.profil, state.dokumen).map(function (b) { b.langkah = 2; return b; }));
      busy = true; state.langkah = 3; render(); toTop();
      say('Langkah 3: menilai organisasi terhadap semua kriteria bagi ketiga-tiga tahap penarafan…');
      var id = runId;
      setTimeout(function () {
        if (id !== runId) return;
        busy = false;
        var card = A.scoreCriteria(state);
        say(card.tahapLayak
          ? 'Kad skor siap. Organisasi anda memenuhi semua kriteria ' + card.tahapLayak.nama + '. Skor SEMY 2030: ' + card.skor360 + '/100.'
          : 'Kad skor siap. Organisasi anda belum memenuhi semua kriteria Aspiring SE. Skor SEMY 2030: ' + card.skor360 + '/100.');
        render();
      }, 1200);
    });
  }

  // ---------------------------------------------------------------------------
  // Step 3 — scorecard
  // ---------------------------------------------------------------------------
  function ring(score, size) {
    size = size || 148;
    var r = size / 2 - 10, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    return '<svg class="s360-ring" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="Skor ' + score + ' daripada 100">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" class="s360-ring__bg"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" class="s360-ring__fg" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
      '<text x="50%" y="48%" class="s360-ring__v">' + score + '</text><text x="50%" y="66%" class="s360-ring__s">/ 100</text></svg>';
  }

  function tierCards(card) {
    return '<div class="s360-tiers">' + card.perTier.map(function (s) {
      return '<div class="s360-tiercard ' + tierClass(s.tier) + (s.layak ? ' is-ok' : '') + '">' +
        '<div class="s360-tiercard__h">' + esc(s.tier.nama) + '</div>' +
        '<div class="s360-tiercard__b"><span class="s360-tiercard__pct">' + s.pematuhan + '%</span><span>pematuhan</span>' +
        '<div class="s360-tiercard__meter"><span style="width:' + s.pematuhan + '%"></span></div>' +
        '<small>' + s.lulus + ' daripada ' + s.jumlah + ' kriteria dipenuhi</small>' +
        (s.layak ? '<em><i class="fa-solid fa-circle-check"></i> Layak</em>' : '<em class="no">Belum layak</em>') + '</div></div>';
    }).join('') + '</div>';
  }

  function scoreTable(card) {
    var rowsByTier = card.perTier.map(function (s) { return s.rows; });
    var base = rowsByTier[0];
    var html = '<div class="s360-tablewrap"><table class="s360-table"><thead><tr><th>Kriteria</th>' +
      card.perTier.map(function (s) { return '<th class="' + tierClass(s.tier) + '">' + esc(s.tier.ringkas) + '</th>'; }).join('') + '</tr></thead><tbody>';
    var lastGroup = '';
    base.forEach(function (r, i) {
      if (r.kumpulan !== lastGroup) {
        lastGroup = r.kumpulan;
        html += '<tr class="s360-table__group"><td colspan="4">' + esc(r.kumpulan) + '</td></tr>';
      }
      html += '<tr class="' + (r.sub ? 's360-table__sub' : '') + (r.rumusan ? ' s360-table__sum' : '') + '"><td><span class="s360-table__crit">' + esc(r.label) + '</span>' +
        (r.nilai ? '<small>Nilai: ' + esc(r.nilai) + '</small>' : '') + '</td>' +
        rowsByTier.map(function (rows) {
          var x = rows[i];
          return '<td>' + statusBadge(x.status) + (x.ambang ? '<small>' + esc(x.ambang) + '</small>' : '') + '</td>';
        }).join('') + '</tr>';
    });
    html += '<tr class="s360-table__total"><td>Pematuhan keseluruhan</td>' + card.perTier.map(function (s) {
      return '<td><strong>' + s.pematuhan + '%</strong></td>';
    }).join('') + '</tr></tbody></table></div>' +
      '<p class="s360-note">Pematuhan dikira daripada kriteria bertanda tebal (kriteria pecahan penyaluran digabungkan dalam baris "Keputusan penyaluran"). SE.Ac: keuntungan ≥51% <strong>DAN</strong> satu kriteria operasi ≥51%; Aspiring SE dan SE.B: <strong>ATAU</strong>. T/B = Tidak Berkenaan.</p>';
    return html;
  }

  function renderKadSkor(panel) {
    if (busy || !state.kewanganDisahkan) return loadingPanel(panel, 'Langkah 3 — Kad Skor Kriteria');
    var card = A.scoreCriteria(state);
    panel.innerHTML =
      '<h2 class="s360-h2">Langkah 3 — Kad Skor Kriteria</h2>' +
      '<div class="s360-scorehead">' + ring(card.skor360) +
        '<div><span class="s360-eyebrow">Skor SEMY 2030</span>' +
        '<p class="s360-p">Purata pematuhan merentas ketiga-tiga tahap penarafan. Tahap tertinggi yang dipenuhi sepenuhnya: ' +
        (card.tahapLayak ? '<span class="s360-pill ' + tierClass(card.tahapLayak) + '">' + esc(card.tahapLayak.nama) + '</span>' : '<span class="s360-pill s360-tier--none">Belum Layak</span>') + '</p></div></div>' +
      tierCards(card) +
      '<h3 class="s360-h3">Semakan kriteria mengikut tahap</h3>' + scoreTable(card) +
      '<div class="s360-actions">' +
        '<button type="button" class="s360-btn-ghost" id="s360-back">Kembali ke Data Kewangan</button>' +
        '<button type="button" class="theme_styling_button s360-btn" id="s360-next">Jana Syor Penarafan</button>' +
      '</div>';
    $('#s360-back', panel).addEventListener('click', function () { state.kewanganDisahkan = false; goto(2); });
    $('#s360-next', panel).addEventListener('click', function () {
      var rep = A.recommend(state, card, { audience: PEGAWAI ? 'pegawai' : 'awam' });
      say(rep.tindakan.length
        ? 'Syor siap. Saya kenal pasti ' + rep.jurang.length + ' jurang dan ' + rep.tindakan.length + ' tindakan untuk meningkatkan skor anda.'
        : 'Syor siap. Organisasi anda memenuhi tahap tertinggi; tiada tindakan wajib.');
      goto(4);
    });
  }

  // ---------------------------------------------------------------------------
  // Step 4 — recommendation + consolidated report
  // ---------------------------------------------------------------------------
  function list(items, empty) {
    if (!items.length) return '<p class="s360-empty">' + esc(empty) + '</p>';
    return '<ul class="s360-list">' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  }

  function renderSyor(panel) {
    if (!state.kewanganDisahkan) return goto(2);
    var card = A.scoreCriteria(state);
    var rep = A.recommend(state, card, { audience: PEGAWAI ? 'pegawai' : 'awam' });
    var t = rep.tahapDisyorkan;
    panel.innerHTML =
      '<h2 class="s360-h2">Langkah 4 — Syor Penarafan</h2>' +
      '<div class="s360-verdict ' + tierClass(t) + '">' +
        '<div class="s360-verdict__main"><span class="s360-eyebrow">Tahap disyorkan (anggaran)</span>' +
        '<strong class="s360-verdict__tier">' + (t ? esc(t.nama) : 'Belum Layak') + '</strong>' +
        (t ? '<span class="s360-verdict__meta">Tempoh sah laku ' + esc(t.sahLaku) + ' · Yuran pemprosesan ' + esc(t.yuran) + '</span>'
          : '<span class="s360-verdict__meta">Belum memenuhi semua kriteria Tunas Perusahaan Sosial (Aspiring SE)</span>') +
        '</div>' + ring(rep.skor360, 120) + '</div>' +
      '<div class="s360-breakdown">' + rep.pecahanSkor.map(function (s) {
        return '<div class="' + tierClass(s.tier) + '"><span>' + esc(s.tier.ringkas) + '</span><strong>' + s.pematuhan + '%</strong><small>' + s.lulus + '/' + s.jumlah + ' kriteria</small></div>';
      }).join('') + '</div>' +
      '<div class="s360-cols">' +
        '<div class="s360-box s360-box--ok"><h3 class="s360-h3"><i class="fa-solid fa-star"></i> Kekuatan</h3>' + list(rep.kekuatan, 'Tiada kekuatan ketara dikenal pasti lagi.') + '</div>' +
        '<div class="s360-box s360-box--gap"><h3 class="s360-h3"><i class="fa-solid fa-bullseye"></i> Jurang &amp; Syarat' + (rep.sasaranSeterusnya ? ' ke ' + esc(rep.sasaranSeterusnya.ringkas) : '') + '</h3>' +
          list(rep.jurang, rep.sasaranSeterusnya ? 'Tiada jurang dikesan.' : 'Organisasi berada pada tahap tertinggi (SE.Ac).') + '</div>' +
      '</div>' +
      '<h3 class="s360-h3">Tindakan disyorkan untuk meningkatkan skor</h3>' +
      (rep.tindakan.length ? '<ol class="s360-actionsList">' + rep.tindakan.map(function (a) {
        return '<li><div class="s360-act"><span>' + esc(a.teks) + refMarks(a) + '</span>' + citeNotes(a) + '</div><em>' + esc(a.kesan) + '</em></li>';
      }).join('') + '</ol>' : '<p class="s360-empty">Tiada tindakan wajib. Kekalkan pematuhan dan perbaharui penarafan sebelum tamat tempoh sah laku.</p>') +
      (rep.rujukan && rep.rujukan.length
        ? '<h3 class="s360-h3"><i class="fa-solid fa-book-open"></i> Rujukan: permohonan terdahulu yang diluluskan</h3>' + rujukanHtml(rep.rujukan, true) : '') +
      (rep.ulasanSekretariat ? '<div class="s360-remark"><h3 class="s360-h3">Ulasan Sekretariat (untuk Surat Syor)</h3><p>' + esc(rep.ulasanSekretariat) + '</p></div>' : '') +
      '<div class="s360-unsaved"><i class="fa-solid fa-triangle-exclamation"></i> <span><strong>Keputusan ini tidak disimpan.</strong> Cetak atau simpan sebagai PDF sekarang — selepas anda meninggalkan halaman ini, penilaian tidak boleh dilihat semula.</span></div>' +
      '<div class="s360-actions s360-actions--wrap">' +
        '<button type="button" class="s360-btn-ghost" id="s360-restart"><i class="fa-solid fa-rotate-left"></i> Reset Permohonan</button>' +
        '<button type="button" class="s360-btn-ghost" id="s360-report-toggle"><i class="fa-solid fa-file-lines"></i> Lihat Laporan Penuh</button>' +
        '<button type="button" class="s360-btn-ghost" id="s360-print"><i class="fa-solid fa-print"></i> Cetak / Simpan PDF</button>' +
        '<a class="theme_styling_button s360-btn" href="' + (window.SEMY_BASE || '') + '/log-masuk/">Mohon Sekarang</a>' +
      '</div>' +
      '<div id="s360-report" class="s360-report" hidden>' + reportHtml(A.consolidatedReport(state, card, rep)) + '</div>';

    $('#s360-restart', panel).addEventListener('click', function () { reset(true); });
    $('#s360-report-toggle', panel).addEventListener('click', function () {
      var r = $('#s360-report', panel); r.hidden = !r.hidden;
      if (!r.hidden) r.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#s360-print', panel).addEventListener('click', function () {
      $('#s360-report', panel).hidden = false;
      window.print();
    });
  }

  // ---------------------------------------------------------------------------
  // Past approved applications: citations, gallery and read-only viewer
  // ---------------------------------------------------------------------------
  function caseById(id) { return (A.CASES || []).filter(function (c) { return c.id === id; })[0]; }
  function tierOf(c) { return A.TIERS.filter(function (t) { return t.id === c.tier; })[0]; }

  function refMarks(a) {
    return (a.rujukan || []).map(function (r) {
      return '<button type="button" class="s360-ref" data-kes="' + esc(r.kesId) + '" title="Lihat permohonan rujukan [' + r.no + ']">' + r.no + '</button>';
    }).join('');
  }
  function citeNotes(a) {
    if (!a.rujukan || !a.rujukan.length) return '';
    return '<ul class="s360-cite">' + a.rujukan.map(function (r) {
      var c = caseById(r.kesId);
      return '<li><button type="button" class="s360-ref" data-kes="' + esc(r.kesId) + '">' + r.no + '</button>' +
        '<span><strong>' + esc(c ? c.tajuk : r.kesId) + ':</strong> ' + esc(r.nota) + '</span></li>';
    }).join('') + '</ul>';
  }
  function rujukanHtml(refs, interactive) {
    return '<ol class="s360-refs">' + refs.map(function (r) {
      var c = r.kes;
      return '<li><span class="s360-refs__no">[' + r.no + ']</span><div><strong>' + esc(r.label) + '</strong>' +
        '<small>No. Sijil ' + esc(c.noSijil) + ' · ' + esc(c.ringkasan) + '</small>' +
        (interactive ? '<button type="button" class="s360-link" data-kes="' + esc(c.id) + '">Lihat permohonan <i class="fa-solid fa-arrow-right"></i></button>'
          : '<ul class="s360-refs__notes">' + r.petikan.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>') +
        '</div></li>';
    }).join('') + '</ol>' +
      '<p class="s360-note">Rujukan dipilih secara automatik: permohonan yang memenuhi kriteria yang sama pada tahap sasaran, bermula dari kedudukan yang hampir sama dengan anda. Contoh rekaan untuk prototaip.</p>';
  }

  function casesGallery() {
    var cases = A.CASES || [];
    if (!cases.length) return '';
    return '<section class="s360-cases"><h3 class="s360-h3"><i class="fa-solid fa-award"></i> Contoh Permohonan Diluluskan</h3>' +
      '<p class="s360-p">Lihat bagaimana organisasi lain memenuhi kriteria dan langkah yang mereka ambil sebelum diluluskan. <em>Contoh rekaan untuk prototaip.</em></p>' +
      '<div class="s360-cases__grid">' + cases.map(function (c) {
        var t = tierOf(c);
        return '<button type="button" class="s360-case ' + tierClass(t) + '" data-kes="' + esc(c.id) + '">' +
          '<span class="s360-pill ' + tierClass(t) + '">' + esc(t.ringkas) + '</span>' +
          '<strong>' + esc(c.tajuk) + '</strong><span class="s360-case__sub">' + esc(c.ringkasan) + '</span>' +
          '<span class="s360-case__meta">Lulus ' + esc(U.tarikhBM(c.tarikhLulus)) + ' · ' + esc(c.noSijil) + '</span>' +
          '<span class="s360-case__go">Lihat permohonan <i class="fa-solid fa-arrow-right"></i></span></button>';
      }).join('') + '</div></section>';
  }

  function approvedStamp(c) {
    var t = tierOf(c);
    return '<div class="s360-approved ' + tierClass(t) + '" role="img" aria-label="Diluluskan: ' + esc(t.nama) + ', no. sijil ' + esc(c.noSijil) + '">' +
      '<span class="s360-approved__word">DILULUS</span>' +
      '<span class="s360-approved__tier">' + esc(t.nama) + '</span>' +
      '<span class="s360-approved__meta">No. Sijil ' + esc(c.noSijil) + '</span>' +
      '<span class="s360-approved__meta">' + esc(U.tarikhBM(c.tarikhLulus)) + ' · Sah hingga ' + esc(U.tarikhBM(A.caseSahHingga(c))) + '</span></div>';
  }

  function caseHtml(c) {
    var st = A.caseState(c);
    var card = A.scoreCriteria(st);
    var R = A.consolidatedReport(st, card, {});
    var t = tierOf(c);
    var docs = A.DOC_SLOTS.filter(function (d) { return c.dokumen[d.id]; }).map(function (d) { return d.label + ': ' + c.dokumen[d.id]; });
    var langkah = (c.perjalanan || []).map(function (s) {
      var m = s.dari !== undefined ? ' (' + U.pct(s.dari) + ' → ' + U.pct(s.ke) + ')' : '';
      return s.langkah + m;
    });
    var sebelumTahap = c.sebelum && c.sebelum.tahap ? A.TIERS.filter(function (x) { return x.id === c.sebelum.tahap; })[0] : null;
    return '<p class="s360-fict"><i class="fa-solid fa-circle-info"></i> Contoh rekaan untuk prototaip — bukan permohonan sebenar.</p>' +
      approvedStamp(c) +
      '<div class="s360-report s360-report--case">' +
      '<section><h3>' + esc(R.bahagian1.tajuk) + '</h3>' + kv(R.bahagian1.medan) + '</section>' +
      '<section><h3>' + esc(R.bahagian2.tajuk) + '</h3>' + kv(R.bahagian2.medan) + '</section>' +
      '<section><h3>' + esc(R.bahagian3.tajuk) + ' <small>(pada tarikh kelulusan)</small></h3>' + scoreTable(card) + '</section>' +
      '<section><h3>Bahagian 4 — Syor Penarafan</h3>' +
        kv([['Tahap diluluskan', t.nama], ['No. sijil', c.noSijil], ['Tarikh kelulusan', U.tarikhBM(c.tarikhLulus)],
            ['Sah hingga', U.tarikhBM(A.caseSahHingga(c))], ['Skor SEMY 2030 pada tarikh kelulusan', card.skor360 + ' / 100']]) +
        (c.sebelum ? '<h4>Penilaian awal (' + esc(U.tarikhBM(c.sebelum.tarikh)) + ')</h4><p>' +
          (sebelumTahap ? 'Tahap ketika itu: ' + esc(sebelumTahap.nama) + '. ' : 'Belum layak ketika itu. ') + esc(c.sebelum.catatan) + '</p>' : '') +
        '<h4>Langkah penambahbaikan sebelum kelulusan</h4>' + list(langkah, 'Tiada.') +
        '<h4>Dokumen dikemukakan</h4>' + list(docs, 'Tiada.') +
        '<h4>Ulasan Sekretariat</h4><p>' + esc(c.ulasanSekretariat) + '</p>' +
      '</section></div>';
  }

  var drawer = null, lastFocus = null;
  function openCase(id) {
    var c = caseById(id);
    if (!c) return;
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.className = 's360-drawer';
      drawer.innerHTML = '<div class="s360-drawer__overlay" data-close></div>' +
        '<aside class="s360 s360-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="s360-drawer-title">' +
        '<header class="s360-drawer__head"><div><span class="s360-eyebrow">Permohonan terdahulu yang diluluskan</span>' +
        '<h2 id="s360-drawer-title"></h2></div><button type="button" class="s360-drawer__close" data-close aria-label="Tutup">&times;</button></header>' +
        '<div class="s360-drawer__body"></div></aside>';
      document.body.appendChild(drawer);
      drawer.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeCase(); });
    }
    lastFocus = document.activeElement;
    drawer.querySelector('#s360-drawer-title').textContent = c.tajuk;
    drawer.querySelector('.s360-drawer__body').innerHTML = caseHtml(c);
    drawer.querySelector('.s360-drawer__body').scrollTop = 0;
    drawer.classList.add('is-open');
    document.documentElement.classList.add('s360-noscroll');
    drawer.querySelector('.s360-drawer__close').focus();
  }
  function closeCase() {
    if (!drawer || !drawer.classList.contains('is-open')) return;
    drawer.classList.remove('is-open');
    document.documentElement.classList.remove('s360-noscroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-kes]');
    if (b && !(drawer && drawer.contains(b))) { e.preventDefault(); openCase(b.getAttribute('data-kes')); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCase(); });

  function kv(rows) {
    return '<table class="s360-kv">' + rows.map(function (r) {
      return '<tr><th>' + esc(r[0]) + '</th><td>' + (U.isMissing(r[1]) ? '<span class="s360-st s360-st--missing">TIADA DATA</span>' : esc(r[1])) + '</td></tr>';
    }).join('') + '</table>';
  }

  function reportHtml(R) {
    var L = R.bahagian4.laporan, t = L.tahapDisyorkan;
    var stamp = PEGAWAI ? 'DRAF PENILAIAN — UNTUK KEGUNAAN PEGAWAI' : 'PENILAIAN KENDIRI — ANGGARAN, BUKAN KEPUTUSAN RASMI';
    return '<div class="s360-report__stamp">' + stamp + '</div>' +
      '<header class="s360-report__head"><img src="https://semy.com.my/wp-content/uploads/2022/10/favicon.png" alt="">' +
      '<div><h2>Laporan Penilaian SEMY 2030</h2><p>Penarafan Perusahaan Sosial SEMy2030 · Dijana pada ' + esc(R.tarikh) + '</p></div></header>' +
      '<section><h3>' + esc(R.bahagian1.tajuk) + '</h3>' + kv(R.bahagian1.medan) + '</section>' +
      '<section><h3>' + esc(R.bahagian2.tajuk) + '</h3>' + kv(R.bahagian2.medan) +
        (R.bahagian2.bendera.length ? '<h4>Bendera kewangan</h4>' + list(R.bahagian2.bendera.map(function (b) { return b.teks; }), '') : '') + '</section>' +
      '<section><h3>' + esc(R.bahagian3.tajuk) + '</h3>' + scoreTable(R.bahagian3.scorecard) + '</section>' +
      '<section><h3>' + esc(R.bahagian4.tajuk) + '</h3>' +
        kv([['Tahap disyorkan', t ? t.nama : 'Belum Layak'], ['Skor SEMY 2030', L.skor360 + ' / 100']].concat(
          L.pecahanSkor.map(function (s) { return ['Pematuhan ' + s.tier.ringkas, s.pematuhan + '% (' + s.lulus + '/' + s.jumlah + ')']; }))) +
        '<h4>Kekuatan</h4>' + list(L.kekuatan, 'Tiada.') +
        '<h4>Jurang &amp; syarat</h4>' + list(L.jurang, 'Tiada.') +
        '<h4>Tindakan disyorkan</h4>' + list(L.tindakan.map(function (a) {
          return a.teks + (a.rujukan && a.rujukan.length ? ' ' + a.rujukan.map(function (r) { return '[' + r.no + ']'; }).join('') : '');
        }), 'Tiada.') +
        (L.rujukan && L.rujukan.length ? '<h4>Rujukan: permohonan terdahulu yang diluluskan</h4>' + rujukanHtml(L.rujukan, false) : '') +
        (L.ulasanSekretariat ? '<h4>Ulasan Sekretariat</h4><p>' + esc(L.ulasanSekretariat) + '</p>' : '') +
      '</section>' +
      '<footer class="s360-report__foot">Laporan ini dijana secara automatik oleh prototaip SEMY 2030 berdasarkan maklumat yang dikemukakan oleh pemohon. ' +
      (PEGAWAI ? 'Draf untuk semakan pegawai penarafan.' : 'Ia bukan keputusan rasmi penarafan. Keputusan muktamad tertakluk kepada semakan Sekretariat INSKEN.') + '</footer>';
  }

  // ---------------------------------------------------------------------------
  // Leaving the page discards the assessment
  // ---------------------------------------------------------------------------
  window.addEventListener('beforeunload', function (e) {
    if (!hasProgress()) return;
    e.preventDefault();
    e.returnValue = ''; // browser shows its own "leave site?" dialog
  });
  // Coming back with the Back button can restore the old page from cache: start fresh instead
  window.addEventListener('pageshow', function (e) { if (e.persisted) reset(false); });
  window.addEventListener('pagehide', function () { runId++; state = fresh(); busy = false; root.innerHTML = ''; });

  render();
})();
