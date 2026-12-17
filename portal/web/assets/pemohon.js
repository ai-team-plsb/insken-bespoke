/* Ruang pemohon: borang 3 halaman, hantar (simpan -> muat naik S3 -> hantar), Permohonan Saya. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('pemohon');
  if (!auth.signedIn()) { location.replace('/login.html'); return; }
  auth.onLost = function () { location.replace('/login.html'); };

  var cfg = null, fP = null, fK = null, files = {}, slotState = null, hal = 1, seq = 0;
  var st = { check: null, checkErr: '', sub: null };

  function setErr(el, msg) { el.textContent = msg || ''; el.hidden = !msg; }
  function nilai() { var v = fP.get(), k = fK.get(); Object.keys(k).forEach(function (x) { v[x] = k[x]; }); return v; }
  function wajib() { return cfg.docSlots.filter(function (s) { return s.wajib; }); }

  /* ------------------------------------------------------------ halaman borang */
  function drawHasil() {
    var box = clear($('f-hasil'));
    if (st.check) box.appendChild(P.resultCard(st.check));
    else box.appendChild(h('div', { class: 'result', id: 'kad-kelayakan' }, h('span', { class: 'tag' }, 'Keputusan 1 \u00B7 Kelayakan'),
      h('p', { id: 'kad-sebab' }, st.checkErr || 'Menyemak...')));
    box.appendChild(P.docCard(wajib(), files, slotState.problems));
  }
  function runCheck() {
    var n = ++seq, cf = cfg.checkFields, all = nilai();
    st.check = null; st.checkErr = ''; drawHasil();
    P.request('POST', '/api/check', { profil: P.pick(all, cf.profil), kewangan: P.pick(all, cf.kewangan) }).then(function (r) {
      if (n === seq) { st.check = r; drawHasil(); }
    }, function (e) { if (n === seq) { st.checkErr = e.message; drawHasil(); } });
  }
  function pergi(n) {
    hal = n;
    [1, 2, 3].forEach(function (i) { $('p' + i).hidden = i !== n; });
    var pc = Math.round(n / 3 * 100);
    $('hal-lbl').textContent = 'Halaman ' + n + ' dari 3 (' + pc + '%)';
    $('hal-bar').style.width = pc + '%';
    $('hal-prog').setAttribute('aria-valuenow', String(pc));
    $('b-back').hidden = n === 1 || !!(st.sub && st.sub.id);
    $('b-next').hidden = n === 3; $('b-hantar').hidden = n !== 3;
    if (n === 3) runCheck();
    $('h-p' + n).focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------- hantar */
  function setProg(items) {
    var ul = clear($('prog'));
    items.forEach(function (it) {
      var t = it.s === 'ok' ? 'Siap' : it.s === 'bad' ? 'Gagal' : it.s === 'run' ? 'Sedang...' : 'Menunggu';
      ul.appendChild(h('li', {}, h('span', { class: 'st ' + it.s }, t), it.label));
    });
  }
  async function hantar() {
    var errBox = $('hantar-err'), btn = $('b-hantar');
    if (!st.sub) {
      setErr(errBox, '');
      if (!fP.validate()) { pergi(1); return; }
      if (!fK.validate()) { pergi(2); return; }
      var kurang = wajib().filter(function (s) { return !files[s.id]; });
      if (kurang.length) { setErr(errBox, 'Lengkapkan semua dokumen wajib dahulu: ' + kurang.map(function (s) { return s.label; }).join('; ') + '.'); return; }
      if (!$('akuan').checked) { setErr(errBox, 'Sila tandakan pengesahan.'); $('akuan').focus(); return; }
    }
    setErr(errBox, ''); btn.disabled = true; $('hantar-prog').hidden = false;
    var slots = cfg.docSlots.filter(function (s) { return files[s.id]; });
    var items = [{ label: 'Simpan permohonan', s: 'wait' }].concat(slots.map(function (s) { return { label: 'Muat naik: ' + s.label, s: 'wait', slot: s.id }; }), [{ label: 'Hantar permohonan', s: 'wait' }]);
    var sub = st.sub || (st.sub = { id: null, uploads: null, done: {}, sent: false });
    if (sub.id) items[0].s = 'ok';
    items.forEach(function (it) { if (it.slot && sub.done[it.slot]) it.s = 'ok'; });
    if (sub.sent) items[items.length - 1].s = 'ok';
    setProg(items);
    var cur = null;
    function mark(it, s) { cur = it; it.s = s; setProg(items); }
    try {
      if (!sub.id) {
        mark(items[0], 'run');
        var all = nilai();
        var res = await P.request('POST', '/api/applications', {
          profil: P.pick(all, cfg.profileFields.map(function (f) { return f.key; })),
          kewangan: P.pick(all, cfg.financialFields.map(function (f) { return f.key; })),
          semakanKendiri: { sesuai: !!(st.check && st.check.sesuai), sebab: (st.check && st.check.sebab) || '' },
          dokumen: slots.map(function (s) { var f = files[s.id]; return { slot: s.id, name: f.name, type: f.type, size: f.size }; })
        }, auth);
        sub.id = res.id; sub.uploads = res.uploads || [];
        fP.lock(); fK.lock(); $('b-back').hidden = true;
        mark(items[0], 'ok');
      }
      for (var i = 0; i < sub.uploads.length; i++) {
        var u = sub.uploads[i];
        if (sub.done[u.slot]) continue;
        var it = items.filter(function (x) { return x.slot === u.slot; })[0] || { label: u.slot, s: 'wait' };
        mark(it, 'run');
        var fd = new FormData();
        Object.keys(u.fields || {}).forEach(function (k) { fd.append(k, u.fields[k]); });
        fd.append('file', files[u.slot]);
        var r;
        try { r = await fetch(u.url, { method: 'POST', body: fd }); } catch (e) { throw new Error('Muat naik gagal. Semak sambungan internet.', { cause: e }); }
        if (!r.ok) throw new Error('Muat naik gagal (kod ' + r.status + ').');
        sub.done[u.slot] = true; mark(it, 'ok');
      }
      if (!sub.sent) {
        mark(items[items.length - 1], 'run');
        await P.request('POST', '/api/applications/' + encodeURIComponent(sub.id) + '/submit', {}, auth);
        sub.sent = true; mark(items[items.length - 1], 'ok');
      }
      sessionStorage.removeItem('semy_semak');
      $('done-id').textContent = sub.id;
      tunjuk('selesai');
    } catch (e) {
      if (cur) mark(cur, 'bad');
      if (e.status === 401) { location.replace('/login.html'); return; }
      setErr(errBox, 'Permohonan belum selesai. ' + e.message + ' Tekan "Cuba Lagi" untuk menyambung.');
      btn.textContent = 'Cuba Lagi';
    }
    btn.disabled = false;
  }

  /* ------------------------------------------------------------------- paparan */
  function tunjuk(v) {
    if (v === 'borang' && st.sub && st.sub.sent) { location.href = '/pemohon.html'; return; }
    ['borang', 'selesai', 'saya'].forEach(function (x) { $('v-' + x).hidden = x !== v; });
    $('nav-baru').setAttribute('aria-current', v === 'borang' ? 'page' : 'false');
    $('nav-saya').setAttribute('aria-current', v === 'saya' ? 'page' : 'false');
    var menu = document.querySelector('.menu'); if (menu) menu.classList.remove('open');
    if (v === 'saya') loadSaya();
    var hd = { borang: 'h-borang', selesai: 'h-selesai', saya: 'h-saya' }[v];
    $(hd).focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
  function loadSaya() {
    setErr($('saya-err'), '');
    P.request('GET', '/api/applications/mine', null, auth).then(function (res) {
      var tb = clear($('saya-rows')), items = res.items || [];
      $('saya-empty').hidden = items.length > 0;
      items.forEach(function (a) {
        tb.appendChild(h('tr', { 'data-id': a.id }, h('td', {}, a.id), h('td', {}, a.nama || '\u2014'),
          h('td', {}, h('span', { class: 'pill' }, a.statusLabel || P.STATUS_BM[a.status] || a.status)),
          h('td', {}, P.tarikh(a.createdAt)), h('td', {}, P.tarikh(a.submittedAt))));
      });
    }).catch(function (e) { if (e.status !== 401) setErr($('saya-err'), e.message); });
  }

  /* ---------------------------------------------------------------------- mula */
  P.config().then(function (c) {
    cfg = c;
    $('siapa').textContent = auth.email();
    var seed = (function () { try { return JSON.parse(sessionStorage.getItem('semy_semak')) || {}; } catch (_e) { return {}; } })();
    fP = P.renderForm($('f-profil'), cfg.profileFields, seed, 'pp', 'row');
    fK = P.renderForm($('f-kewangan'), cfg.financialFields, seed, 'pk', 'row', function () { return fP.get().badanPendaftaran; });
    $('f-profil').addEventListener('change', fK.sync);
    $('doc-lead').textContent = 'Muat naik dokumen anda. Jenis fail: PDF, JPG atau PNG, paling besar ' + P.bytes(cfg.upload.maxBytes) + ' setiap fail. Fail dari laman utama tidak disimpan, sila pilih semula.';
    slotState = P.renderSlots($('f-slots'), cfg.docSlots, files, cfg.upload, 'doc', drawHasil);
    $('b-next').addEventListener('click', function () { if ((hal === 1 && fP.validate()) || (hal === 2 && fK.validate())) pergi(hal + 1); });
    $('b-back').addEventListener('click', function () { pergi(hal - 1); });
    $('b-hantar').addEventListener('click', hantar);
    $('done-baru').addEventListener('click', function () { location.href = '/pemohon.html'; });
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) tunjuk(b.getAttribute('data-v')); });
    $('keluar').addEventListener('click', function () { auth.logout(); location.href = '/index.html'; });
    pergi(1);
    tunjuk(location.hash === '#saya' ? 'saya' : 'borang');
  }).catch(function (e) { setErr($('load-err'), 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
