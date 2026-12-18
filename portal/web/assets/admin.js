/* Ruang admin: senarai, butiran (laci) + saringan + keputusan + laporan, bajet, dashboard. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('staf');
  var LOGIN = '/admin-login.html', MSG_KEY = 'semy.staf.msg';
  if (!auth.signedIn()) { location.replace(LOGIN); return; }

  var cfg = null, items = [], poll = null, curId = null, opener = null, dirty = false;
  var VIEWS = ['senarai', 'bajet', 'dashboard'];

  function setErr(box, msg) { box.textContent = msg || ''; box.hidden = !msg; }
  function verr(msg) { setErr($('v-err'), msg); }
  function safeUrl(u) { return typeof u === 'string' && /^(https?:\/\/|\/)/i.test(u) ? u : null; }
  function link(url, text) {
    var u = safeUrl(url);
    return u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, text, h('span', { class: 'sr' }, ' (dibuka dalam tab baharu)')) : h('span', {}, text);
  }
  function toLogin(msg) {
    stopPoll();
    if (msg) sessionStorage.setItem(MSG_KEY, msg); else sessionStorage.removeItem(MSG_KEY);
    location.replace(LOGIN);
  }
  function admin(method, path, body) {
    return P.request(method, path, body, auth).catch(function (e) {
      if (e.status === 403) { auth.logout(); toLogin('Akaun ini bukan akaun staf.'); }
      throw e;
    });
  }
  function stopPoll() { if (poll) { clearTimeout(poll); poll = null; } }
  // Colour only for the two states that ask for attention; every pill keeps its text.
  function pillClass(s) { return 'pill chip--status' + (s === 'DISAHKAN' ? ' ok' : s === 'PERLU_PEMBETULAN' ? ' warn' : ''); }

  /* ---- navigasi tab */
  var chat = P.dashboardChat(admin);
  function go(v) {
    stopPoll(); verr('');
    chat.visible(v === 'dashboard' && cfg.env === 'test');
    VIEWS.forEach(function (n) { $('v-' + n).hidden = n !== v; });
    [].forEach.call($('tabs').querySelectorAll('[data-v]'), function (b) {
      var on = b.dataset.v === v;
      b.setAttribute('aria-current', on ? 'true' : 'false'); b.classList.toggle('on', on);
    });
    if (v === 'senarai') loadList();
    if (v === 'bajet') loadBudget();
    if (v === 'dashboard') loadDash();
  }

  /* ---- senarai */
  var loaded = false;
  function loadList() {
    // Placeholder rows only on the first load; later reloads keep the current rows until the new ones arrive.
    if (!loaded) { var tb = clear($('rows')); P.skeleton(6, 'rows', 8).forEach(function (tr) { tb.appendChild(tr); }); $('rows').setAttribute('aria-busy', 'true'); }
    return admin('GET', '/api/admin/applications').then(function (res) { items = res.items || []; loaded = true; $('rows').removeAttribute('aria-busy'); drawList(); drawKpi(); })
      .catch(function (e) { if (e.status !== 403) verr(e.message); });
  }
  // The list filters also scope the dashboard KPI tiles. "TINDAKAN" is the work queue: submitted or screened,
  // oldest submission first. The drawer's previous/next buttons walk the same order.
  var TINDAKAN = ['DIHANTAR', 'SARINGAN_BERJALAN', 'DISARING'];
  function filtered() {
    var st = $('filter').value, kt = $('f-kat').value, q = $('f-cari').value.trim().toLowerCase();
    var list = items.filter(function (a) {
      return (!st || (st === 'TINDAKAN' ? TINDAKAN.indexOf(a.status) >= 0 : a.status === st)) && (!kt || a.kategori === kt) && (!q || ((a.id || '') + ' ' + (a.nama || '')).toLowerCase().indexOf(q) >= 0);
    });
    if (sort.key) {
      // Chosen by a column header. Empty values (no score, not submitted) always go last.
      list.sort(function (x, y) {
        var a = x[sort.key], b = y[sort.key], na = a === null || a === undefined || a === '', nb = b === null || b === undefined || b === '';
        if (na || nb) return na === nb ? 0 : na ? 1 : -1;
        return (typeof a === 'number' ? a - b : String(a).localeCompare(String(b))) * sort.dir;
      });
    } else if (st === 'TINDAKAN') list.sort(function (x, y) { return String(x.submittedAt || '').localeCompare(String(y.submittedAt || '')); });
    return list;
  }
  // Sortable column headers (shadcn data table pattern). First click: Skor high to low, others A to Z / oldest first.
  var sort = { key: null, dir: 1 };
  function sortBy(key) {
    sort = sort.key === key ? { key: key, dir: -sort.dir } : { key: key, dir: key === 'skor' ? -1 : 1 };
    drawList();
  }
  function emptyState() {
    var on = $('filter').value || $('f-kat').value || $('f-cari').value.trim();
    P.empty($('rows-empty'), items.length ? {
      title: 'Tiada permohonan sepadan',
      text: $('filter').value === 'TINDAKAN' && !$('f-cari').value.trim() ? 'Tiada permohonan yang menunggu tindakan.' : 'Cuba carian lain atau tukar penapis.',
      action: on ? 'Kosongkan penapis' : null, actionId: 'rows-reset',
      onAction: function () { $('filter').value = ''; $('f-kat').value = ''; $('f-cari').value = ''; drawList(); drawKpi(); $('f-cari').focus(); }
    } : { title: 'Belum ada permohonan', text: 'Permohonan yang dihantar oleh pemohon akan muncul di sini.' });
  }
  function drawList() {
    var tb = clear($('rows')), rows = filtered();
    var menunggu = items.filter(function (a) { return a.status === 'DIHANTAR'; }).length, sb = $('saring-semua');
    sb.hidden = !menunggu || bulkRunning; sb.textContent = 'Saring Semua yang Dihantar (' + menunggu + ')';
    $('rows-empty').hidden = rows.length > 0;
    if (!rows.length) emptyState();
    $('rows-count').textContent = rows.length + ' permohonan' + (rows.length !== items.length ? ' daripada ' + items.length : '');
    [].forEach.call(document.querySelectorAll('#v-senarai th[aria-sort]'), function (th) {
      var k = th.querySelector('.sorth').dataset.sort;
      th.setAttribute('aria-sort', sort.key === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    rows.forEach(function (a) {
      var meta = [a.negeri, a.bidang, a.badanPendaftaran].filter(Boolean).join(' \u00B7 ');
      var tr = h('tr', { class: 'row-open' },
        h('td', { class: 'nowrap' }, a.id), h('td', {}, a.nama || '—', meta ? h('div', { class: 'hint' }, meta) : null),
        h('td', { class: 'nowrap' }, P.tarikh(a.submittedAt)),
        h('td', {}, h('span', { class: pillClass(a.status) }, P.STATUS_BM[a.status] || a.status)),
        h('td', {}, a.kategoriLabel || '—'),
        h('td', { class: 'num' }, a.skor === null || a.skor === undefined ? '—' : String(a.skor)),
        h('td', { class: 'num' }, a.jumlahDisalurkan ? P.rm(a.jumlahDisalurkan) : '—'),
        h('td', {}, h('button', { type: 'button', class: 'btn line sm', 'aria-label': 'Buka ' + a.id, onclick: function () { opener = this; openDrawer(a.id); } }, 'Buka')));
      // The whole row opens the drawer; the button stays for keyboard and screen-reader users.
      tr.addEventListener('click', function (e) { if (!e.target.closest('button, a')) tr.querySelector('button').click(); });
      tb.appendChild(tr);
    });
  }

  /* ---- laci butiran */
  function setInert(on) {
    ['main'].forEach(function (id) { $(id).inert = on; });
    document.querySelector('.atop').inert = on;
  }
  var detailVersion = 0;
  function openDrawer(id) {
    curId = id; verr('');
    $('dr-title').textContent = id;
    clear($('dr-pill'));
    clear($('v-butiran'));
    navState();
    $('drawer').classList.add('open'); setInert(true);
    $('drawer-in').scrollTop = 0; $('drawer-in').focus();
    loadDetail(id, false);
  }
  function closeDrawer() {
    detailVersion++;
    stopPoll(); curId = null;
    $('drawer').classList.remove('open'); setInert(false);
    var label = opener && opener.getAttribute('aria-label');
    function refocus() {
      var again = [].filter.call($('rows').querySelectorAll('button'), function (x) { return x.getAttribute('aria-label') === label; })[0];
      if (again) again.focus();
    }
    // Reload only when something in the drawer changed an application.
    if (dirty) { dirty = false; loadList().then(refocus); } else refocus();
  }
  // Keyboard: arrows walk the list while the drawer is open, unless typing in a field or a dialog is open.
  function drawerKeys(e) {
    if (!$('drawer').classList.contains('open') || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { closeDrawer(); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (e.key === 'ArrowLeft' && !$('dr-prev').disabled) { e.preventDefault(); step(-1); }
    if (e.key === 'ArrowRight' && !$('dr-next').disabled) { e.preventDefault(); step(1); }
  }
  // Previous / next application in the list's current order.
  function step(d) {
    var list = filtered(), i = list.map(function (a) { return a.id; }).indexOf(curId), next = list[i + d];
    if (i < 0 || !next) return;
    opener = [].filter.call($('rows').querySelectorAll('button'), function (x) { return x.getAttribute('aria-label') === 'Buka ' + next.id; })[0] || opener;
    openDrawer(next.id);
  }
  function navState() {
    var list = filtered(), i = list.map(function (a) { return a.id; }).indexOf(curId);
    $('dr-prev').disabled = i <= 0;
    $('dr-next').disabled = i < 0 || i >= list.length - 1;
  }
  function fieldLabel(key) {
    var f = cfg.profileFields.concat(cfg.financialFields).filter(function (x) { return x.key === key; })[0];
    return f || { key: key, label: key, type: 'text' };
  }
  function tierName(id) {
    var t = cfg.tiers.filter(function (x) { return x.id === id; })[0];
    return t ? t.ringkas : (id || '—');
  }
  function dl(fields, values) {
    var d = h('dl', { class: 'sum' });
    fields.forEach(function (f) {
      if (f.koperasiSahaja && !(values && f.key in values)) return;
      d.appendChild(h('dt', {}, f.label)); d.appendChild(h('dd', {}, P.fmtValue(f, values ? values[f.key] : null)));
    });
    return d;
  }
  // Bound each read. Never automatically repeat a POST, which could trigger a second screening.
  function detailRequest(method, path, body) {
    var timer;
    return Promise.race([
      admin(method, path, body),
      new Promise(function (_, reject) {
        timer = setTimeout(function () { reject(new Error('Pelayan lambat memberi respons.')); }, 20000);
      })
    ]).finally(function () { clearTimeout(timer); });
  }
  function staleScreen(rec) {
    return rec.status === 'SARINGAN_BERJALAN' && Date.now() - Date.parse(rec.updatedAt) >= 600000;
  }
  function loadDetail(id, quiet, failures) {
    if (curId !== id) return;
    stopPoll();
    var version = ++detailVersion;
    var box = $('v-butiran');
    function schedule(count) {
      poll = setTimeout(function () { loadDetail(id, true, count); }, 3000);
    }
    if (!quiet) clear(box).appendChild(P.skeleton(7));
    detailRequest('GET', '/api/admin/applications/' + encodeURIComponent(id)).then(function (d) {
      if (curId !== id || version !== detailVersion) return;
      var rec = d.record || {}, run = rec.status === 'SARINGAN_BERJALAN';
      var stale = staleScreen(rec);
      if (quiet && run && !stale && $('screen-progress')) { schedule(0); return; }
      drawDetail(d);
      if (run && !stale) schedule(0);
    }).catch(function (e) {
      if (e.status === 403 || curId !== id || version !== detailVersion) return;
      var count = (failures || 0) + 1;
      var retry = count < 3 && (!e.status || e.status === 429 || e.status >= 500);
      clear(box).appendChild(h('p', { class: 'amsg amsg--err', role: 'alert' },
        'Status tidak dapat disemak. ' + e.message + (retry ? ' Mencuba lagi dalam 3 saat.' : '')));
      if (retry) schedule(count);
      else box.appendChild(h('button', { type: 'button', class: 'btn line', id: 'detail-retry',
        onclick: function () { loadDetail(id, false); } }, 'Semak status semula'));
    });
  }
  // Order: what the officer decides on first (verdict, AI summary, flags, scorecard, evidence),
  // then what the applicant wrote, then history and actions. Finance and documents start folded.
  function fold(title, body) {
    return h('details', { class: 'fold' }, h('summary', {}, h('h3', { class: 'barhead' }, title)), body);
  }
  function drawDetail(d) {
    var rec = d.record, box = clear($('v-butiran')), run = rec.status === 'SARINGAN_BERJALAN', pm = rec.pemohon || {};
    var nama = (rec.profil && rec.profil.nama) || '';
    $('dr-title').textContent = nama ? nama + ' (' + rec.id + ')' : rec.id;
    clear($('dr-pill')).appendChild(h('span', { class: pillClass(rec.status), id: 'd-status' }, P.STATUS_BM[rec.status] || rec.status));
    navState();
    box.appendChild(h('p', { class: 'hint' }, 'Pemohon: ' + (pm.email || '—') + '. Dihantar: ' + P.tarikh(rec.submittedAt) + '.'));
    if (pm.jenis || pm.no) box.appendChild(h('p', { class: 'hint', id: 'd-org' }, 'Organisasi berdaftar: ' + [pm.jenis, pm.no].filter(Boolean).join(' ') + '.'));
    if (rec.semakanKendiri) box.appendChild(h('p', { class: 'hint' }, 'Semakan kendiri: ' + (rec.semakanKendiri.sesuai ? 'Sesuai' : 'Tidak sesuai') + '. ' + (rec.semakanKendiri.sebab || '')));

    var done = run || !rec.saringan;
    if (!run && rec.saringan) drawVerdict(box, rec.saringan);

    box.appendChild(h('h3', { class: 'barhead' }, 'Saringan'));
    if (rec.saringanRalat) box.appendChild(h('div', { class: 'amsg amsg--err', role: 'alert' }, rec.saringanRalat));
    var stale = staleScreen(rec);
    var btn = h('button', { type: 'button', class: rec.saringan ? 'btn line' : 'btn', id: 'btn-saring', disabled: (run && !stale) || rec.status === 'DISAHKAN' || rec.status === 'DRAF', onclick: function () { startScreen(rec.id, btn); } },
      stale ? 'Cuba Saringan Semula' : rec.saringan ? 'Jalankan Saringan Semula' : 'Jalankan Saringan');
    box.appendChild(btn);
    if (run) {
      box.appendChild(h('p', { id: 'screen-progress', class: 'amsg amsg--info', role: 'status' }, stale
        ? 'Saringan belum selesai selepas 10 minit. Semak status dahulu sebelum mencuba semula.'
        : 'Saringan sedang berjalan. Status dikemas kini setiap 3 saat. Anda boleh menutup paparan ini.'));
      if (stale) box.appendChild(h('button', { type: 'button', class: 'btn line', onclick: function () { loadDetail(rec.id, false); } }, 'Semak status semula'));
    }
    if (!done) drawScreening(box, rec.saringan, d.dokumenUrl || {});

    box.appendChild(h('h3', { class: 'barhead' }, 'Profil'));
    box.appendChild(dl(cfg.profileFields, rec.profil || {}));
    box.appendChild(fold('Kewangan', dl(cfg.financialFields, rec.kewangan || {})));
    var ul = h('ul', { class: 'doclist' });
    cfg.docSlots.forEach(function (s) {
      var dk = rec.dokumen && rec.dokumen[s.id], url = d.dokumenUrl && d.dokumenUrl[s.id];
      ul.appendChild(h('li', {}, s.label + ': ', dk ? link(url, dk.name || s.id) : h('span', { class: 'hint' }, 'tiada'), dk ? ' (' + P.bytes(dk.size || 0) + ')' : ''));
    });
    box.appendChild(fold('Dokumen', ul));

    drawHistory(box, rec);
    if (rec.saringan || rec.status !== 'DRAF') drawAsk(box, rec);
    if (rec.status === 'DIHANTAR' || rec.status === 'DISARING') drawGiveBack(box, rec);
    if (!done) drawDecision(box, rec);
    if (!done) drawReport(box, rec, d.laporanUrl);
  }
  // One line to decide from, then the AI's summary and the flags. The AI advises; staff decide.
  function drawVerdict(box, s) {
    var kc = s.kadSkor || {}, n = (s.bendera || []).length;
    box.appendChild(h('p', { class: 'verdict', id: 'd-verdict' },
      (kc.tahapLayak ? 'Layak ' + tierName(kc.tahapLayak) : 'Tiada tahap layak') +
      ' \u00B7 skor ' + (kc.skor === null || kc.skor === undefined ? '—' : String(kc.skor)) +
      ' \u00B7 ' + (n ? n + ' bendera' : 'tiada bendera')));
    box.appendChild(h('h3', { class: 'barhead' }, 'Ringkasan'));
    box.appendChild(h('p', { class: 'hint' }, P.aiIcon(), 'Cadangan AI. Keputusan muktamad dibuat oleh staf.'));
    // Older screenings have no 'ulasan': keep their one-paragraph summary until re-screened.
    if (typeof s.ulasan !== 'string') box.appendChild(h('p', { class: 'prewrap' }, s.ringkasan || '—'));
    else {
      var beza = (s.perbezaan || []).length;
      var ulasan = s.ulasan.replace(/\s*Keputusan muktamad[^.]*\.?\s*$/, '');
      box.appendChild(h('dl', { class: 'sumlist', id: 'd-ringkasan' },
        h('dt', {}, 'Kriteria'), h('dd', {}, (kc.perTier || []).map(function (t) {
          return h('span', { class: 'tchip' + (t.layak ? ' ok' : '') }, t.ringkas + ' ' + t.lulus + '/' + t.jumlah);
        })),
        h('dt', {}, 'Perbezaan dokumen'), h('dd', {}, beza ? beza + ' medan berbeza. Lihat "Perbezaan" di bawah.' : 'Tiada'),
        ulasan ? [h('dt', {}, 'Ulasan'), h('dd', {}, ulasan)] : null));
    }
    var am = (s.bendera || []).filter(function (b) { return b.tahap === 'amaran'; }).length;
    box.appendChild(h('h3', { class: 'barhead' }, 'Bendera', n ? h('span', { class: 'barhead__n' }, ' \u00B7 ' + am + ' amaran, ' + (n - am) + ' maklumat') : null));
    if (!n) box.appendChild(h('p', { class: 'hint' }, 'Tiada bendera.'));
    (s.bendera || []).forEach(function (b2) {
      box.appendChild(h('div', { class: 'amsg ' + (b2.tahap === 'amaran' ? 'amsg--warn' : 'amsg--info') }, h('strong', {}, b2.tahap === 'amaran' ? 'Amaran: ' : 'Maklumat: '), b2.teks));
    });
  }
  // F9: every status change with who and the note.
  function drawHistory(box, rec) {
    var list = rec.sejarah || [];
    if (!list.length) return;
    box.appendChild(h('h3', { class: 'barhead' }, 'Sejarah'));
    box.appendChild(h('ol', { class: 'timeline', id: 'd-sejarah' }, list.map(function (x) {
      var who = x.oleh === 'staf' ? (x.by || 'Staf') : x.oleh === 'sistem' ? 'Sistem' : 'Pemohon';
      return h('li', {}, h('strong', {}, P.STATUS_BM[x.status] || x.status), ' \u00B7 ' + P.tarikh(x.at) + ' \u00B7 ' + who, x.catatan ? h('div', { class: 'hint' }, x.catatan) : null);
    })));
  }
  // F10: send the application back to the pemohon with a note.
  function drawGiveBack(box, rec) {
    var note = h('textarea', { id: 'kb-catatan', rows: 2, maxlength: 1000 });
    var err = h('p', { class: 'err', id: 'kb-err', role: 'alert', hidden: true });
    var go = h('button', { type: 'submit', class: 'btn line', id: 'kb-go' }, 'Kembalikan kepada Pemohon');
    var form = h('form', { class: 'form form--one', id: 'kb-form', novalidate: true },
      h('div', { class: 'field' }, h('label', { for: 'kb-catatan' }, 'Perlu dibetulkan (dihantar kepada pemohon)'), note, err), h('div', {}, go));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); err.hidden = true;
      if (!note.value.trim()) { err.textContent = 'Nyatakan apa yang perlu dibetulkan.'; err.hidden = false; note.focus(); return; }
      P.confirm({ title: 'Kembalikan kepada pemohon?', text: 'Pemohon akan menerima e-mel dengan catatan ini dan boleh menghantar semula. Status menjadi "Perlu pembetulan".', ok: 'Kembalikan' }).then(function (yes) {
        if (!yes) { go.focus(); return; }
        P.busy(go, true);
        admin('POST', '/api/admin/applications/' + encodeURIComponent(rec.id) + '/kembalikan', { catatan: note.value.trim() })
          .then(function () { dirty = true; P.toast('Dikembalikan kepada pemohon: ' + rec.id); loadDetail(rec.id, false); loadList(); })
          .catch(function (e) { P.busy(go, false); if (e.status !== 403) { err.textContent = e.message; err.hidden = false; } });
      });
    });
    box.appendChild(h('details', { class: 'giveback' }, h('summary', {}, 'Kembalikan untuk pembetulan'), form));
  }
  // F6: ask a question about this application's documents. Nothing is stored.
  function drawAsk(box, rec) {
    var q = h('input', { type: 'text', id: 'tanya-q', maxlength: 300, autocomplete: 'off', placeholder: 'Contoh: Berapakah jumlah hasil dalam akaun beraudit?' });
    var log = h('div', { id: 'tanya-log', role: 'log', 'aria-live': 'polite' });
    var go = h('button', { type: 'submit', class: 'btn line sm', id: 'tanya-go' }, 'Tanya');
    var form = h('form', { class: 'form form--one', id: 'tanya-form', novalidate: true },
      h('div', { class: 'field' }, h('label', { for: 'tanya-q' }, 'Soalan tentang dokumen permohonan ini'), q), h('div', {}, go), log);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var soalan = q.value.trim();
      if (!soalan) { q.focus(); return; }
      P.busy(go, true);
      var item = h('div', { class: 'qa' }, h('p', {}, h('strong', {}, 'Soalan: '), soalan), h('p', { class: 'hint' }, 'Membaca dokumen…'));
      log.prepend(item);
      admin('POST', '/api/admin/applications/' + encodeURIComponent(rec.id) + '/tanya', { soalan: soalan })
        .then(function (r) { item.lastChild.className = 'prewrap'; item.lastChild.textContent = r.jawapan; q.value = ''; })
        .catch(function (e) { if (e.status !== 403) { item.lastChild.className = 'err'; item.lastChild.textContent = e.message; } })
        .then(function () { P.busy(go, false); });
    });
    box.appendChild(h('details', { class: 'ask' }, h('summary', {}, 'Tanya dokumen (AI)'), h('p', { class: 'hint' }, 'Jawapan daripada dokumen yang dimuat naik sahaja, dengan rujukan muka surat. Semak sendiri sebelum bergantung padanya.'), form));
  }
  function startScreen(id, btn) {
    var version = detailVersion;
    $('v-butiran').querySelectorAll('button, input, select, textarea').forEach(function (el) { el.disabled = true; });
    verr('');
    var note = h('p', { role: 'status', class: 'amsg amsg--info' }, 'Memulakan saringan…');
    btn.after(note); btn.setAttribute('aria-busy', 'true');
    detailRequest('POST', '/api/admin/applications/' + encodeURIComponent(id) + '/screen', {})
      .then(function () { dirty = true; P.toast('Saringan dimulakan: ' + id, 'info'); if (version === detailVersion) loadDetail(id, false); })
      .catch(function (e) {
        if (version !== detailVersion || e.status === 403) return;
        if (e.status === 409) { loadDetail(id, false); return; }
        btn.removeAttribute('aria-busy');
        note.className = 'amsg amsg--err';
        note.textContent = e.message + ' Semak status sebelum mencuba lagi.';
        note.after(h('button', { type: 'button', class: 'btn line', onclick: function () { loadDetail(id, false); } }, 'Semak status semula'));
      });
  }
  // Values read from the documents with the page and quote they came from (F1).
  function drawEvidence(box, s, urls) {
    var rows = [];
    ['profil', 'kewangan'].forEach(function (part) {
      var e = (s.ekstrak && s.ekstrak[part]) || {}, fields = part === 'profil' ? cfg.profileFields : cfg.financialFields;
      Object.keys(e.meta || {}).forEach(function (k) {
        var m = e.meta[k], b = m && m.bukti;
        if (!b) return;
        var f = fields.filter(function (x) { return x.key === k; })[0] || { key: k, label: k };
        var slot = cfg.docSlots.filter(function (x) { return x.id === b.slot; })[0];
        var url = safeUrl(urls[b.slot]);
        var where = (slot ? slot.label : b.slot) + (b.halaman ? ', ms ' + b.halaman : '');
        rows.push(h('tr', {}, h('td', {}, f.label), h('td', {}, P.fmtValue(f, e.values[k])),
          h('td', {}, b.petikan ? h('q', {}, b.petikan) : '—', h('div', { class: 'hint' }, url ? link(url + (b.halaman ? '#page=' + b.halaman : ''), where) : where))));
      });
    });
    box.appendChild(h('h3', { class: 'barhead' }, 'Bukti dokumen'));
    if (!rows.length) { box.appendChild(h('p', { class: 'hint' }, 'Tiada petikan bukti untuk saringan ini.')); return; }
    box.appendChild(h('div', { class: 'tablewrap' }, h('table', { class: 'table', id: 'bukti' },
      h('caption', { class: 'sr' }, 'Bukti dokumen bagi nilai yang diekstrak'),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Medan'), h('th', { scope: 'col' }, 'Nilai'), h('th', { scope: 'col' }, 'Petikan dan sumber'))),
      h('tbody', {}, rows))));
  }
  function drawScreening(box, s, urls) {
    var kc = s.kadSkor || {};
    box.appendChild(h('h3', { class: 'barhead' }, 'Kad skor'));
    box.appendChild(h('p', {}, 'Tahap layak: ', h('strong', {}, kc.tahapLayak ? tierName(kc.tahapLayak) : 'Tiada'), '. Skor: ', h('strong', {}, kc.skor === null || kc.skor === undefined ? '—' : String(kc.skor)),
      '. Disaring ' + P.tarikh(s.at) + ' oleh ' + (s.by || '—') + '.'));
    var cards = h('div', { class: 'tiers' });
    (kc.perTier || []).forEach(function (t, n) {
      var nama = t.ringkas || tierName(t.tierId), top = t.tierId === kc.tahapLayak, hid = 'tier-' + n;
      var tb = h('tbody');
      (t.rows || []).forEach(function (r) {
        tb.appendChild(h('tr', {},
          h('td', { class: 'c-id', 'data-label': 'ID' }, r.id),
          h('td', { class: 'c-lab' }, r.label, h('div', { class: 'hint' }, 'Ambang: ' + (r.ambang || '—'))),
          h('td', { class: 'c-val', 'data-label': 'Nilai' }, r.nilai === null || r.nilai === undefined ? '—' : String(r.nilai)),
          h('td', { class: 'c-st' }, h('span', { class: 'chip ' + P.chipClass(r.status) }, r.status), r.kira === false ? h('span', { class: 'hint' }, ' tidak dikira') : null)));
      });
      var fill = h('i'); fill.style.width = Math.max(0, Math.min(100, Number(t.pematuhan) || 0)) + '%';
      cards.appendChild(h('section', { class: 'tier' + (top ? ' is-top' : ''), 'aria-labelledby': hid },
        h('div', { class: 'tier__head' },
          h('h4', { id: hid }, nama),
          top ? h('span', { class: 'tag tag--top' }, 'Tahap layak') : null,
          h('span', { class: 'tier__res' }, h('strong', {}, t.layak ? 'Layak' : 'Belum layak')),
          h('span', { class: 'big' }, t.lulus + ' / ' + t.jumlah)),
        h('div', { class: 'bar', role: 'img', 'aria-label': 'Pematuhan ' + t.pematuhan + '%' }, fill),
        h('p', { class: 'hint tight' }, 'Pematuhan ' + P.pct(t.pematuhan) + '.'),
        h('div', { class: 'tablewrap' }, h('table', { class: 'crit-t' },
          h('caption', { class: 'sr' }, 'Kriteria ' + nama),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'ID'), h('th', { scope: 'col' }, 'Kriteria'), h('th', { scope: 'col' }, 'Nilai'), h('th', { scope: 'col' }, 'Status'))), tb))));
    });
    box.appendChild(cards);

    drawEvidence(box, s, urls);

    box.appendChild(h('h3', { class: 'barhead' }, 'Perbezaan: diisytihar dengan dokumen'));
    var diff = s.perbezaan || [];
    if (!diff.length) box.appendChild(h('p', { class: 'hint' }, 'Tiada perbezaan.'));
    else {
      var b = h('tbody');
      diff.forEach(function (x) {
        var f = fieldLabel(x.medan);
        b.appendChild(h('tr', {}, h('td', {}, x.label || f.label), h('td', {}, P.fmtValue(f, x.diisytihar)), h('td', {}, P.fmtValue(f, x.diekstrak))));
      });
      box.appendChild(h('div', { class: 'tablewrap' }, h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Medan'), h('th', { scope: 'col' }, 'Diisytihar'), h('th', { scope: 'col' }, 'Dalam dokumen'))), b)));
    }

  }
  function budgetPreview(prefix, field, save, previous) {
    var isBudget = prefix === 'bj', snapshot, request = 0, needAck = false;
    var err = $(prefix + '-err'), ok = $(prefix + '-ok');
    var info = h('p', { id: prefix + '-projection', role: 'status' });
    var consent = h('input', { type: 'checkbox', id: prefix + '-confirm', 'aria-describedby': info.id });
    var label = h('label', { for: consent.id, hidden: true }, consent, ' Saya faham baki akan menjadi negatif dan ingin meneruskan.');
    // Decision form only: amounts above the usual limit need their own tick.
    var cap = isBudget ? 0 : cfg.hadSalur, needCap = false;
    var capOk = h('input', { type: 'checkbox', id: prefix + '-had' });
    var capLabel = h('label', { for: capOk.id, hidden: true }, capOk, ' Jumlah melebihi had biasa ' + P.rm(cap) + '. Saya sahkan jumlah ini betul.');
    var retry = h('button', { type: 'button', class: 'btn line sm', hidden: true }, 'Muat semula bajet');
    field.closest('.field').append(info, label, capLabel, retry);
    field.setAttribute('aria-describedby', info.id + ' ' + err.id);
    field.step = '0.01';

    function value() {
      var n = field.valueAsNumber;
      if (!isBudget && !field.value && !field.validity.badInput) n = 0;
      if (!Number.isFinite(n) || n < 0 || n > 1e12 || field.validity.stepMismatch) return null;
      return n;
    }
    // Ticks are cleared when the amount changes, not on submit, so a failed submit keeps them.
    function render() {
      label.hidden = true;
      needAck = false;
      needCap = false;
      capLabel.hidden = true;
      info.className = 'amsg amsg--info';
      if (!snapshot) { info.textContent = 'Menyemak baki bajet…'; return; }
      var n = value();
      if (n === null) { info.textContent = 'Baki semasa: ' + P.rm(snapshot.baki); return; }
      needCap = !!cap && n > cap;
      capLabel.hidden = !needCap;
      var balance = Math.round((isBudget ? n - snapshot.jumlahDisalurkan : snapshot.baki + previous - n) * 100) / 100;
      var same = balance === Math.round(snapshot.baki * 100) / 100;
      info.textContent = same ? 'Baki: ' + P.rm(balance) + '.' : 'Baki selepas simpanan: ' + P.rm(balance) + ' (sekarang ' + P.rm(snapshot.baki) + ').';
      if (balance < 0) {
        info.className = 'amsg amsg--warn';
        info.textContent += ' Jumlah disalurkan akan melebihi bajet sebanyak ' + P.rm(-balance) + '.';
        // Ask for the acknowledgement only when this save makes the deficit worse.
        needAck = balance < Math.round(snapshot.baki * 100) / 100;
        label.hidden = !needAck;
      }
      return balance;
    }
    function busy(on) {
      field.disabled = save.disabled = consent.disabled = capOk.disabled = on;
    }
    function load(initial) {
      var token = ++request;
      retry.hidden = ok.hidden = true;
      if (initial) err.hidden = true;
      snapshot = null;
      consent.checked = capOk.checked = false;
      busy(true);
      render();
      admin('GET', '/api/admin/budget').then(function (b) {
        if (token !== request || !field.isConnected) return;
        snapshot = b;
        if (isBudget) drawBudget(b, initial);
        render();
        busy(false);
      }).catch(function (e) {
        if (token !== request || e.status === 403) return;
        info.textContent = 'Baki bajet tidak dapat disemak. Cuba lagi sebelum menyimpan.';
        retry.hidden = false;
      });
    }
    field.addEventListener('input', function () { err.hidden = ok.hidden = true; consent.checked = capOk.checked = false; render(); });
    retry.onclick = function () { load(isBudget && field.value === ''); };
    return {
      load: load,
      submit: function (send) {
        if (!snapshot || save.disabled) return;
        err.hidden = ok.hidden = true;
        var n = value(), accepted = consent.checked, capAccepted = capOk.checked, balance = render();
        var miss = n === null ? field : needAck && !accepted ? consent : needCap && !capAccepted ? capOk : null;
        if (miss) {
          err.textContent = miss === field ? 'Masukkan jumlah RM yang sah dengan maksimum dua tempat perpuluhan.'
            : miss === consent ? 'Sila sahkan lebihan bajet untuk meneruskan.' : 'Sila sahkan jumlah yang melebihi had biasa.';
          err.hidden = false;
          miss.focus();
          return;
        }
        busy(true);
        var token = ++request;
        send(n, balance).then(function (b) {
          if (token !== request || !field.isConnected) return;
          if (isBudget) { snapshot = b; drawBudget(b, true); }
          else { snapshot.baki = balance; previous = n; }
          consent.checked = capOk.checked = false;
          render();
          ok.hidden = false;
          busy(false);
        }).catch(function (e) {
          if (token !== request || e.status === 403 || !field.isConnected) return;
          err.textContent = e.message;
          err.hidden = false;
          if (e.status === 409) load(false);
          else busy(false);
        });
      }
    };
  }
  function drawDecision(box, rec) {
    var kc = rec.saringan.kadSkor || {};
    var pre = (rec.keputusan && rec.keputusan.kategori) || kc.tahapLayak || 'tidak_layak';
    box.appendChild(h('h3', { class: 'barhead' }, 'Keputusan'));
    if (rec.keputusan) box.appendChild(h('p', { class: 'amsg amsg--ok' }, 'Disahkan ' + P.tarikh(rec.keputusan.at) + ' oleh ' + (rec.keputusan.by || '—') + '.'));
    var sel = h('select', { id: 'k-kat' });
    cfg.kategori.forEach(function (k) { sel.appendChild(h('option', { value: k.id }, k.label)); });
    sel.value = pre;
    var cat = h('textarea', { id: 'k-cat', rows: 3 }); cat.value = (rec.keputusan && rec.keputusan.catatan) || '';
    var amt = h('input', { type: 'number', id: 'k-amt', min: 0, step: 'any', inputmode: 'decimal', 'aria-describedby': 'k-err' });
    amt.value = rec.keputusan && rec.keputusan.jumlahDisalurkan !== undefined ? rec.keputusan.jumlahDisalurkan : 0;
    var err = h('p', { class: 'err', id: 'k-err', hidden: true });
    var ok = h('p', { class: 'amsg amsg--ok', id: 'k-ok', role: 'status', hidden: true }, 'Keputusan disimpan.');
    var go2 = h('button', { type: 'submit', class: 'btn', id: 'k-go' }, 'Simpan Keputusan');
    var form = h('form', { class: 'form form--one', id: 'k-form', novalidate: true },
      h('div', { class: 'k-row' },
        h('div', { class: 'field' }, h('label', { for: 'k-kat' }, 'Kategori'), sel),
        h('div', { class: 'field' }, h('label', { for: 'k-amt' }, 'Jumlah disalurkan (RM)'), h('div', { class: 'affix' }, h('span', {}, 'RM'), amt), err)),
      h('div', { class: 'field' }, h('label', { for: 'k-cat' }, 'Catatan'), cat),
      h('div', {}, go2), ok);
    box.appendChild(form);
    var preview = budgetPreview('k', amt, go2, Number(amt.value));
    preview.load(true);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      preview.submit(function (n, balance) {
        sel.disabled = cat.disabled = true;
        return admin('POST', '/api/admin/applications/' + encodeURIComponent(rec.id) + '/decision',
          { kategori: sel.value, catatan: cat.value.trim(), jumlahDisalurkan: n, bakiDiunjur: balance })
          .then(function () {
            if (form.isConnected) {
              var s = $('d-status');
              s.textContent = P.STATUS_BM.DISAHKAN; s.className = pillClass('DISAHKAN');
              $('btn-saring').disabled = true;
            }
            dirty = true;
            P.toast('Keputusan disimpan: ' + rec.id + ' \u00B7 ' + sel.options[sel.selectedIndex].text + (n ? ' \u00B7 ' + P.rm(n) : ''));
            loadList();
          }).finally(function () { sel.disabled = cat.disabled = false; });
      });
    });
  }
  function drawReport(box, rec, urls) {
    box.appendChild(h('h3', { class: 'barhead' }, 'Laporan'));
    var out = h('p', { id: 'lap-links', class: 'laplinks' });
    function show(u) {
      clear(out);
      out.appendChild(link(u.pptx, 'Muat turun PPTX')); out.appendChild(document.createTextNode('   '));
      out.appendChild(link(u.pdf, 'Muat turun PDF'));
    }
    var btn = h('button', { type: 'button', class: 'btn line', id: 'btn-lap', onclick: function () {
      btn.disabled = true; verr('');
      admin('POST', '/api/admin/applications/' + encodeURIComponent(rec.id) + '/report', {}).then(show)
        .catch(function (e) { if (e.status !== 403) verr(e.message); }).then(function () { btn.disabled = false; });
    } }, 'Jana Laporan');
    box.appendChild(btn); box.appendChild(out);
    if (urls) show(urls);
  }

  /* ---- bajet */
  var budgetForm;
  function drawBudget(b, setInput) {
    $('bj-bajet').textContent = P.rm(b.jumlahBajet); $('bj-salur').textContent = P.rm(b.jumlahDisalurkan); $('bj-baki').textContent = P.rm(b.baki);
    if (setInput) $('bj-in').value = b.jumlahBajet;
  }
  function loadBudget() {
    if (!budgetForm) budgetForm = budgetPreview('bj', $('bj-in'), $('bj-go'), 0);
    budgetForm.load(true);
  }
  function saveBudget(ev) {
    ev.preventDefault();
    budgetForm.submit(function (n, balance) {
      return admin('PUT', '/api/admin/budget', { jumlahBajet: n, bakiDiunjur: balance });
    });
  }

  // F7: screen every DIHANTAR application, two at a time, using the normal screening route.
  var bulkRunning = false;
  function screenAll() {
    var ids = items.filter(function (a) { return a.status === 'DIHANTAR'; }).map(function (a) { return a.id; });
    if (!ids.length) return;
    P.confirm({ title: 'Saring ' + ids.length + ' permohonan?', text: 'Setiap saringan menggunakan AI (Bedrock, beberapa sen setiap satu) dan mengambil masa kira-kira seminit. Keputusan muktamad tetap dibuat oleh staf.', ok: 'Jalankan Saringan' })
      .then(function (yes) { if (yes) runAll(ids); else $('saring-semua').focus(); });
  }
  function runAll(ids) {
    bulkRunning = true; $('saring-semua').hidden = true;
    var st = $('saring-semua-st'), done = 0, failed = 0, next = 0;
    function show() { st.textContent = 'Saringan dimulakan: ' + done + ' daripada ' + ids.length + (failed ? ', gagal ' + failed : '') + '.'; }
    function worker() {
      if (next >= ids.length) return Promise.resolve();
      var id = ids[next++];
      return admin('POST', '/api/admin/applications/' + encodeURIComponent(id) + '/screen', {})
        .then(function () { done++; }, function (e) { if (e.status === 403) throw e; failed++; })
        .then(function () { show(); return worker(); });
    }
    show();
    Promise.all([worker(), worker()]).then(function () {
      st.textContent += ' Hasil muncul dalam senarai apabila setiap saringan selesai.';
      P.toast('Saringan dimulakan untuk ' + done + ' permohonan' + (failed ? ', ' + failed + ' gagal' : '') + '.', failed ? 'err' : 'info');
    }).catch(function () { /* 403 handled by admin() */ }).then(function () { bulkRunning = false; loadList(); });
  }

  /* ---- dashboard */
  function drawKpi() {
    var list = filtered(), on = $('filter').value || $('f-kat').value || $('f-cari').value.trim();
    var by = function (s) { return list.filter(function (a) { return a.status === s; }).length; };
    var box = clear($('d-kpi'));
    $('d-scope').textContent = on ? 'Angka permohonan mengikut tapisan di tab Permohonan (' + list.length + ' daripada ' + items.length + ').' : 'Angka permohonan: semua permohonan.';
    [['Jumlah permohonan', list.length], ['Menunggu saringan', by('DIHANTAR')], ['Disaring', by('DISARING')], ['Disahkan', by('DISAHKAN')]].forEach(function (x) {
      box.appendChild(h('div', { class: 'kpi' }, h('span', {}, x[0]), h('b', {}, String(x[1]))));
    });
  }
  function loadDash() {
    var fr = $('dash'), m = $('dash-msg'), slot = $('quick-embed');
    m.hidden = true; fr.hidden = true; slot.hidden = false; slot.classList.remove('has-frame');
    loadList();
    admin('GET', '/api/admin/budget').then(function (b) {
      $('d-bajet').textContent = 'Bajet keseluruhan (tidak ditapis): ' + P.rm(b.jumlahBajet) + ', disalurkan ' + P.rm(b.jumlahDisalurkan) + ', baki ' + P.rm(b.baki) + '.';
    }).catch(function () { $('d-bajet').textContent = ''; });
    admin('GET', '/api/admin/dashboard').then(function (d) {
      var u = d.embedUrl;
      if (!/^https:\/\//i.test(u || '')) { m.textContent = 'Dashboard tidak tersedia.'; m.hidden = false; slot.hidden = true; return; }
      fr.src = u; fr.hidden = false; slot.classList.add('has-frame');
    }).catch(function (e) {
      if (e.status === 403) return;
      m.textContent = e.message; m.hidden = false;
    });
  }

  /* ---- mula */
  P.config().then(function (c) {
    cfg = c;
    c.kategori.forEach(function (k) { $('f-kat').appendChild(h('option', { value: k.id }, k.label)); });
    ['filter', 'f-kat'].forEach(function (id) { $(id).addEventListener('change', function () { drawList(); drawKpi(); }); });
    $('f-cari').addEventListener('input', function () { drawList(); drawKpi(); });
    $('bj-form').addEventListener('submit', saveBudget);
    $('saring-semua').addEventListener('click', screenAll);
    [].forEach.call(document.querySelectorAll('#v-senarai .sorth'), function (b) { b.addEventListener('click', function () { sortBy(b.dataset.sort); }); });
    [].forEach.call($('tabs').querySelectorAll('[data-v]'), function (b) { b.addEventListener('click', function () { go(b.dataset.v); }); });
    $('nav-keluar').addEventListener('click', function () { auth.logout(); toLogin(''); });
    $('tutup').addEventListener('click', closeDrawer);
    $('dr-prev').addEventListener('click', function () { step(-1); });
    $('dr-next').addEventListener('click', function () { step(1); });
    $('drawer').addEventListener('click', function (e) { if (e.target === $('drawer')) closeDrawer(); });
    document.addEventListener('keydown', drawerKeys);
    auth.onLost = function () { toLogin('Sesi tamat. Sila log masuk semula.'); };
    go('senarai');
  }).catch(function (e) { setErr($('load-err'), 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
