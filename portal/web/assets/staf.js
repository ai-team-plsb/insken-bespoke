/* Ruang staf: senarai, butiran + saringan + keputusan + laporan, bajet, dashboard. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('staf');
  var cfg = null, items = [], poll = null, view = 'senarai', curId = null;

  function setErr(box, msg) { box.textContent = msg || ''; box.hidden = !msg; }
  function verr(msg) { setErr($('v-err'), msg); }
  function safeUrl(u) { return typeof u === 'string' && /^(https?:\/\/|\/)/i.test(u) ? u : null; }
  function link(url, text) {
    var u = safeUrl(url);
    return u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, text, h('span', { class: 'sr' }, ' (dibuka dalam tab baharu)')) : h('span', {}, text);
  }
  function admin(method, path, body) {
    return P.request(method, path, body, auth).catch(function (e) {
      if (e.status === 403) { toLogin('Akaun ini bukan akaun staf.'); auth.logout(); }
      throw e;
    });
  }
  function stopPoll() { if (poll) { clearTimeout(poll); poll = null; } }

  /* ---- log masuk */
  function toLogin(msg) {
    stopPoll();
    $('app').hidden = true; $('login').hidden = false; $('nav-keluar').hidden = true;
    setErr($('login-msg'), msg);
    var f = $('st-email'); if (f) f.focus();
  }
  function toApp() {
    $('login').hidden = true; $('app').hidden = false; $('nav-keluar').hidden = false;
    setErr($('login-msg'), '');
    go('senarai');
  }
  function onLogin(ev) {
    ev.preventDefault();
    var email = $('st-email').value.trim(), pw = $('st-pw').value, btn = $('st-go');
    if (!email || (!cfg.local && !pw)) { setErr($('login-msg'), 'Isi e-mel dan kata laluan.'); return; }
    btn.disabled = true; setErr($('login-msg'), '');
    auth.login(email, pw).then(function () {
      return admin('GET', '/api/admin/applications');
    }).then(function (res) { items = res.items || []; $('pw-wrap').querySelector('input').value = ''; toApp(); })
      .catch(function (e) { if (e.status !== 403) setErr($('login-msg'), e.message); })
      .then(function () { btn.disabled = false; });
  }

  /* ---- navigasi */
  function go(v, id) {
    stopPoll(); verr('');
    view = v;
    ['senarai', 'butiran', 'bajet', 'dashboard'].forEach(function (n) { $('v-' + n).hidden = n !== v; });
    [].forEach.call($('tabs').querySelectorAll('button'), function (b) { b.setAttribute('aria-current', b.dataset.v === v ? 'true' : 'false'); });
    $('tabs').querySelector('[data-v="butiran"]').hidden = !(v === 'butiran' || curId);
    if (v === 'senarai') loadList();
    if (v === 'butiran') { curId = id || curId; loadDetail(curId, false); }
    if (v === 'bajet') loadBudget();
    if (v === 'dashboard') loadDash();
  }

  /* ---- senarai */
  function loadList() {
    admin('GET', '/api/admin/applications').then(function (res) { items = res.items || []; drawList(); }).catch(function (e) { if (e.status !== 403) verr(e.message); });
  }
  function drawList() {
    var f = $('filter').value, tb = clear($('rows'));
    var rows = items.filter(function (a) { return !f || a.status === f; });
    $('rows-empty').hidden = rows.length > 0;
    rows.forEach(function (a) {
      tb.appendChild(h('tr', {},
        h('td', {}, a.id), h('td', {}, a.nama || '—'), h('td', {}, a.negeri || '—'), h('td', {}, a.bidang || '—'), h('td', {}, a.badanPendaftaran || '—'),
        h('td', {}, P.tarikh(a.submittedAt)),
        h('td', {}, h('span', { class: 'chip chip--status' }, P.STATUS_BM[a.status] || a.status)),
        h('td', {}, a.kategoriLabel || '—'),
        h('td', { class: 'num' }, a.skor === null || a.skor === undefined ? '—' : String(a.skor)),
        h('td', { class: 'num' }, a.jumlahDisalurkan ? P.rm(a.jumlahDisalurkan) : '—'),
        h('td', {}, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Buka ' + a.id, onclick: function () { curId = a.id; go('butiran', a.id); } }, 'Buka'))));
    });
  }

  /* ---- butiran */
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
      if (f.koperasiSahaja && !(values && f.key in values) ) return;
      d.appendChild(h('dt', {}, f.label)); d.appendChild(h('dd', {}, P.fmtValue(f, values ? values[f.key] : null)));
    });
    return d;
  }
  function loadDetail(id, quiet) {
    if (!id) { go('senarai'); return; }
    var box = $('v-butiran');
    if (!quiet) { clear(box).appendChild(h('p', { class: 'muted' }, 'Memuatkan...')); }
    admin('GET', '/api/admin/applications/' + encodeURIComponent(id)).then(function (d) {
      if (view !== 'butiran' || curId !== id) return;
      var rec = d.record || {};
      if (quiet && rec.status === 'SARINGAN_BERJALAN') { poll = setTimeout(function () { loadDetail(id, true); }, 3000); return; }
      drawDetail(d);
      if (rec.status === 'SARINGAN_BERJALAN') poll = setTimeout(function () { loadDetail(id, true); }, 3000);
    }).catch(function (e) { if (e.status !== 403) { clear(box); verr(e.message); } });
  }
  function drawDetail(d) {
    var rec = d.record, box = clear($('v-butiran')), run = rec.status === 'SARINGAN_BERJALAN';
    box.appendChild(h('div', { class: 'toolbar' },
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { go('senarai'); } }, '← Senarai'),
      h('h2', { class: 'flat' }, rec.id), h('span', { class: 'chip chip--status', id: 'd-status' }, P.STATUS_BM[rec.status] || rec.status)));
    box.appendChild(h('p', { class: 'muted' }, 'Pemohon: ' + ((rec.pemohon && rec.pemohon.email) || '—') + '. Dihantar: ' + P.tarikh(rec.submittedAt) + '.'));
    if (rec.semakanKendiri) box.appendChild(h('p', { class: 'muted' }, 'Semakan kendiri: ' + (rec.semakanKendiri.sesuai ? 'Sesuai' : 'Tidak sesuai') + '. ' + (rec.semakanKendiri.sebab || '')));

    box.appendChild(h('h3', {}, 'Profil'));
    box.appendChild(dl(cfg.profileFields, rec.profil || {}));
    box.appendChild(h('h3', {}, 'Kewangan'));
    box.appendChild(dl(cfg.financialFields, rec.kewangan || {}));

    box.appendChild(h('h3', {}, 'Dokumen'));
    var ul = h('ul');
    cfg.docSlots.forEach(function (s) {
      var dk = rec.dokumen && rec.dokumen[s.id], url = d.dokumenUrl && d.dokumenUrl[s.id];
      ul.appendChild(h('li', {}, s.label + ': ', dk ? link(url, dk.name || s.id) : h('span', { class: 'muted' }, 'tiada'), dk ? ' (' + P.bytes(dk.size || 0) + ')' : ''));
    });
    box.appendChild(ul);

    box.appendChild(h('h3', {}, 'Saringan'));
    if (rec.saringanRalat) box.appendChild(h('div', { class: 'alert alert--err', role: 'alert' }, 'Saringan gagal: ' + rec.saringanRalat));
    var btn = h('button', { type: 'button', class: 'btn', disabled: run || rec.status === 'DISAHKAN' || rec.status === 'DRAF', onclick: function () { startScreen(rec.id, btn); } },
      rec.saringan ? 'Jalankan Saringan Semula' : 'Jalankan Saringan');
    box.appendChild(btn);
    if (run) box.appendChild(h('p', { class: 'alert alert--info mt12', role: 'status' }, 'Saringan sedang berjalan. Halaman dikemas kini setiap 3 saat.'));
    if (rec.saringan) drawScreening(box, rec.saringan);

    if (rec.saringan) drawDecision(box, rec);
    if (rec.saringan) drawReport(box, rec, d.laporanUrl);
  }
  function startScreen(id, btn) {
    btn.disabled = true; verr('');
    admin('POST', '/api/admin/applications/' + encodeURIComponent(id) + '/screen', {})
      .then(function () { loadDetail(id, false); })
      .catch(function (e) { btn.disabled = false; if (e.status !== 403) verr(e.message); });
  }
  function drawScreening(box, s) {
    var kc = s.kadSkor || {};
    box.appendChild(h('h3', {}, 'Kad skor'));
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
        h('p', { class: 'muted tight' }, 'Pematuhan ' + P.pct(t.pematuhan) + '.'),
        h('div', { class: 'tablewrap' }, h('table', { class: 'crit-t' },
          h('caption', { class: 'sr' }, 'Kriteria ' + nama),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'ID'), h('th', { scope: 'col' }, 'Kriteria'), h('th', { scope: 'col' }, 'Nilai'), h('th', { scope: 'col' }, 'Status'))), tb))));
    });
    box.appendChild(cards);

    box.appendChild(h('h3', {}, 'Perbezaan: diisytihar dengan dokumen'));
    var diff = s.perbezaan || [];
    if (!diff.length) box.appendChild(h('p', { class: 'muted' }, 'Tiada perbezaan.'));
    else {
      var b = h('tbody');
      diff.forEach(function (x) {
        var f = fieldLabel(x.medan);
        b.appendChild(h('tr', {}, h('td', {}, x.label || f.label), h('td', {}, P.fmtValue(f, x.diisytihar)), h('td', {}, P.fmtValue(f, x.diekstrak))));
      });
      box.appendChild(h('div', { class: 'tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Medan'), h('th', {}, 'Diisytihar'), h('th', {}, 'Dalam dokumen'))), b)));
    }

    box.appendChild(h('h3', {}, 'Bendera'));
    if (!(s.bendera || []).length) box.appendChild(h('p', { class: 'muted' }, 'Tiada bendera.'));
    (s.bendera || []).forEach(function (b2) {
      box.appendChild(h('div', { class: 'alert ' + (b2.tahap === 'amaran' ? 'alert--warn' : 'alert--info') }, h('strong', {}, b2.tahap === 'amaran' ? 'Amaran: ' : 'Maklumat: '), b2.teks));
    });
    box.appendChild(h('h3', {}, 'Ringkasan'));
    box.appendChild(h('p', { class: 'prewrap' }, s.ringkasan || '—'));
  }
  function drawDecision(box, rec) {
    var kc = rec.saringan.kadSkor || {};
    var pre = (rec.keputusan && rec.keputusan.kategori) || kc.tahapLayak || 'tidak_layak';
    box.appendChild(h('h3', {}, 'Keputusan'));
    if (rec.keputusan) box.appendChild(h('p', { class: 'alert alert--ok' }, 'Disahkan ' + P.tarikh(rec.keputusan.at) + ' oleh ' + (rec.keputusan.by || '—') + '.'));
    var sel = h('select', { id: 'k-kat' });
    cfg.kategori.forEach(function (k) { sel.appendChild(h('option', { value: k.id }, k.label)); });
    sel.value = pre;
    var cat = h('textarea', { id: 'k-cat', rows: 3 }); cat.value = (rec.keputusan && rec.keputusan.catatan) || '';
    var amt = h('input', { type: 'number', id: 'k-amt', min: 0, step: 'any', inputmode: 'decimal', 'aria-describedby': 'k-err' });
    amt.value = rec.keputusan && rec.keputusan.jumlahDisalurkan !== undefined ? rec.keputusan.jumlahDisalurkan : 0;
    var err = h('p', { class: 'err', id: 'k-err', hidden: true });
    var ok = h('p', { class: 'alert alert--ok', role: 'status', hidden: true }, 'Keputusan disimpan.');
    var go2 = h('button', { type: 'submit', class: 'btn' }, 'Simpan Keputusan');
    var form = h('form', { class: 'narrow', novalidate: true },
      h('div', { class: 'field' }, h('label', { for: 'k-kat' }, 'Kategori'), sel),
      h('div', { class: 'field' }, h('label', { for: 'k-cat' }, 'Catatan'), cat),
      h('div', { class: 'field' }, h('label', { for: 'k-amt' }, 'Jumlah disalurkan (RM)'), h('div', { class: 'affix' }, h('span', { class: 'pre' }, 'RM'), amt), err),
      go2, ok);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); err.hidden = true; ok.hidden = true;
      var n = amt.value.trim() === '' ? 0 : Number(amt.value);
      if (isNaN(n) || n < 0) { err.textContent = 'Masukkan jumlah RM yang sah (0 atau lebih).'; err.hidden = false; amt.focus(); return; }
      go2.disabled = true;
      admin('POST', '/api/admin/applications/' + encodeURIComponent(rec.id) + '/decision', { kategori: sel.value, catatan: cat.value.trim(), jumlahDisalurkan: n })
        .then(function () { ok.hidden = false; $('d-status').textContent = P.STATUS_BM.DISAHKAN; })
        .catch(function (e) { if (e.status !== 403) verr(e.message); })
        .then(function () { go2.disabled = false; });
    });
    box.appendChild(form);
  }
  function drawReport(box, rec, urls) {
    box.appendChild(h('h3', {}, 'Laporan'));
    var out = h('p', { id: 'lap-links' });
    function show(u) {
      clear(out);
      out.appendChild(link(u.pptx, 'Muat turun PPTX')); out.appendChild(document.createTextNode('   '));
      out.appendChild(link(u.pdf, 'Muat turun PDF'));
    }
    var btn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () {
      btn.disabled = true; verr('');
      admin('POST', '/api/admin/applications/' + encodeURIComponent(rec.id) + '/report', {}).then(show)
        .catch(function (e) { if (e.status !== 403) verr(e.message); }).then(function () { btn.disabled = false; });
    } }, 'Jana Laporan');
    box.appendChild(btn); box.appendChild(out);
    if (urls) show(urls);
  }

  /* ---- bajet */
  function drawBudget(b) {
    $('bj-bajet').textContent = P.rm(b.jumlahBajet); $('bj-salur').textContent = P.rm(b.jumlahDisalurkan); $('bj-baki').textContent = P.rm(b.baki);
    $('bj-in').value = b.jumlahBajet;
  }
  function loadBudget() {
    $('bj-ok').hidden = true;
    admin('GET', '/api/admin/budget').then(drawBudget).catch(function (e) { if (e.status !== 403) verr(e.message); });
  }
  function saveBudget(ev) {
    ev.preventDefault();
    var err = $('bj-err'), s = $('bj-in').value.trim(), n = Number(s);
    $('bj-ok').hidden = true;
    if (s === '' || isNaN(n) || n < 0) { err.textContent = 'Masukkan jumlah RM yang sah (0 atau lebih).'; err.hidden = false; $('bj-in').focus(); return; }
    err.hidden = true; verr('');
    admin('PUT', '/api/admin/budget', { jumlahBajet: n }).then(function (b) { drawBudget(b); $('bj-ok').hidden = false; })
      .catch(function (e) { if (e.status !== 403) verr(e.message); });
  }

  /* ---- dashboard */
  function loadDash() {
    var fr = $('dash'), m = $('dash-msg');
    m.hidden = true; fr.hidden = true;
    admin('GET', '/api/admin/dashboard').then(function (d) {
      var u = d.embedUrl;
      if (!/^https:\/\//i.test(u || '')) { m.textContent = 'Dashboard tidak tersedia.'; m.hidden = false; return; }
      fr.src = u; fr.hidden = false;
    }).catch(function (e) {
      if (e.status === 403) return;
      m.textContent = e.message; m.hidden = false;
    });
  }

  /* ---- mula */
  P.config().then(function (c) {
    cfg = c;
    $('pw-wrap').hidden = !!c.local; $('local-note').hidden = !c.local;
    $('login-form').addEventListener('submit', onLogin);
    $('filter').addEventListener('change', drawList);
    $('bj-form').addEventListener('submit', saveBudget);
    [].forEach.call($('tabs').querySelectorAll('button'), function (b) { b.addEventListener('click', function () { go(b.dataset.v); }); });
    $('nav-keluar').addEventListener('click', function () { auth.logout(); curId = null; toLogin(''); });
    auth.onLost = function () { toLogin('Sesi tamat. Sila log masuk semula.'); };
    if (auth.signedIn()) {
      admin('GET', '/api/admin/applications').then(function (res) { items = res.items || []; toApp(); }).catch(function (e) { if (e.status !== 403) toLogin(e.status === 401 ? '' : e.message); });
    } else toLogin('');
  }).catch(function (e) { setErr($('load-err'), 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
