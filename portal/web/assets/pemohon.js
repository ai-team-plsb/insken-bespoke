/* Ruang pemohon: borang 3 halaman, hantar (simpan -> muat naik S3 -> hantar), Permohonan Saya. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('pemohon');
  if (!auth.signedIn()) { location.replace('/login.html'); return; }
  auth.onLost = function () { location.replace('/login.html'); };

  var cfg = null, fP = null, fK = null, files = {}, slotState = null, hal = 1, seq = 0;
  var st = { check: null, checkErr: '', sub: null, betul: null };
  var isiFiles = {};

  function setErr(el, msg) { el.textContent = msg || ''; el.hidden = !msg; }
  function nilai() { var v = fP.get(), k = fK.get(); Object.keys(k).forEach(function (x) { v[x] = k[x]; }); return v; }
  function wajib() { return cfg.docSlots.filter(function (s) { return s.wajib; }); }

  function borang(values) {
    fP = P.renderForm($('f-profil'), cfg.profileFields, values, 'pp', 'row');
    fK = P.renderForm($('f-kewangan'), cfg.financialFields, values, 'pk', 'row', function () { return fP.get().badanPendaftaran; });
  }
  function drawSlots() { slotState = P.renderSlots($('f-slots'), cfg.docSlots, files, cfg.upload, 'doc', onSlot); }
  // A file picked after the application was saved: register it again (new name and type), upload it and forget its check.
  function onSlot(id) {
    var sub = st.sub;
    if (sub && sub.id && id && !sub.sent) {
      if (sub.semak[id] && sub.semak[id].sepadan === false) $('b-hantar').textContent = 'Semak & Hantar';
      sub.done[id] = false; delete sub.semak[id]; sub.terima = false; sub.ganti[id] = true;
      drawSemak();
    }
    drawHasil();
  }
  // Slots the AI check flagged whose file has not been replaced yet.
  function flagged() {
    var sub = st.sub;
    return sub && !sub.sent ? cfg.docSlots.filter(function (s) { return sub.semak[s.id] && sub.semak[s.id].sepadan === false; }) : [];
  }
  function drawSemak() {
    var box = clear($('doc-semak')), salah = flagged();
    box.hidden = !salah.length; $('b-tukar').hidden = !salah.length;
    if (!salah.length) return;
    box.appendChild(h('p', { class: 'docwarn__h' }, P.aiIcon(), 'Dokumen mungkin tidak sepadan'));
    box.appendChild(h('ul', { class: 'docwarn__list' }, salah.map(function (s) {
      return h('li', {}, h('strong', {}, s.label), h('span', {}, 'Fail ini nampak seperti: ' + st.sub.semak[s.id].dikesan + '.'));
    })));
    box.appendChild(h('p', {}, 'Tukar fail atau hantar seperti sedia ada.'));
  }
  // "Tukar Fail": go to the first flagged slot, focus its file picker and flash it.
  function keFail() {
    var s = flagged()[0]; if (!s) return;
    var el = document.querySelector('#f-slots .slot[data-slot="' + s.id + '"]');
    el.classList.remove('slot--flash'); void el.offsetWidth; el.classList.add('slot--flash');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    $('doc-' + s.id).focus({ preventScroll: true });
    setTimeout(function () { el.classList.remove('slot--flash'); }, 2000);
  }
  async function upload(u, file) {
    var fd = new FormData();
    Object.keys(u.fields || {}).forEach(function (k) { fd.append(k, u.fields[k]); });
    fd.append('file', file);
    var r;
    try { r = await fetch(u.url, { method: 'POST', body: fd }); } catch (e) { throw new Error('Muat naik gagal. Semak sambungan internet.', { cause: e }); }
    if (!r.ok) throw new Error('Muat naik gagal (kod ' + r.status + ').');
  }

  /* ------------------------------------------------------ isi daripada dokumen (F5) */
  async function isiAuto() {
    var msg = $('isi-msg'), btn = $('isi-go'), picked = Object.keys(isiFiles);
    if (!picked.length) { msg.textContent = 'Pilih sekurang-kurangnya satu dokumen.'; return; }
    P.busy(btn, true); msg.textContent = 'Memuat naik dan membaca dokumen. Ini boleh mengambil masa sehingga 30 saat.';
    try {
      var res = await P.request('POST', '/api/applications/isi-auto', { dokumen: picked.map(function (k) { var f = isiFiles[k]; return { slot: k, name: f.name, type: f.type, size: f.size }; }) }, auth);
      for (var i = 0; i < res.uploads.length; i++) await upload(res.uploads[i], isiFiles[res.uploads[i].slot]);
      var v = await P.request('POST', '/api/applications/isi-auto/' + encodeURIComponent(res.id), {}, auth);
      var cur = nilai(), diisi = [];
      [['profil', cfg.profileFields], ['kewangan', cfg.financialFields]].forEach(function (x) {
        var got = v[x[0]] || {};
        x[1].forEach(function (f) {
          var now = cur[f.key], empty = now === null || now === undefined || (Array.isArray(now) && !now.length);
          if (empty && got[f.key] !== undefined) { cur[f.key] = got[f.key]; diisi.push(f.label); }
        });
      });
      borang(cur);
      picked.forEach(function (k) { if (!files[k]) files[k] = isiFiles[k]; });
      drawSlots();
      msg.textContent = diisi.length ? 'Diisi daripada dokumen: ' + diisi.join(', ') + '. Sila semak setiap nilai.' : 'Tiada ruangan kosong yang dapat diisi daripada dokumen ini.';
    } catch (e) {
      if (e.status === 401) { location.replace('/login.html'); return; }
      msg.textContent = e.message;
    }
    P.busy(btn, false);
  }

  /* ---------------------------------------------------------- pembetulan (F10) */
  function betulkan(id) {
    setErr($('saya-err'), '');
    P.request('GET', '/api/applications/' + encodeURIComponent(id), null, auth).then(function (r) {
      var nota = '';
      (r.sejarah || []).forEach(function (x) { if (x.status === 'PERLU_PEMBETULAN' && x.catatan) nota = x.catatan; });
      st.betul = { id: r.id, dokumen: r.dokumen || {} }; st.sub = null;
      var v = {}; [r.profil, r.kewangan].forEach(function (o) { Object.keys(o || {}).forEach(function (k) { v[k] = o[k]; }); });
      borang(v);
      Object.keys(files).forEach(function (k) { delete files[k]; });
      drawSlots();
      Object.keys(st.betul.dokumen).forEach(function (k) { slotState.warn(k, 'Fail sedia ada: ' + st.betul.dokumen[k].name + '. Pilih fail baharu hanya jika perlu ditukar.'); });
      $('isi').hidden = true;
      var b = $('betul-nota'); b.textContent = 'Pembetulan permohonan ' + r.id + '. Catatan pegawai: ' + (nota || '-'); b.hidden = false;
      $('akuan').checked = false; $('b-hantar').textContent = 'Hantar Semula';
      tunjuk('borang'); pergi(1);
    }).catch(function (e) { if (e.status !== 401) setErr($('saya-err'), e.message); });
  }

  /* ------------------------------------------------------------ halaman borang */
  function drawHasil() {
    var box = clear($('f-hasil'));
    if (st.check) box.appendChild(P.resultCard(st.check));
    else box.appendChild(h('div', { class: 'result', id: 'kad-kelayakan' }, h('span', { class: 'tag' }, 'Keputusan 1 \u00B7 Kelayakan'),
      st.checkErr ? h('p', { id: 'kad-sebab' }, st.checkErr) : P.skeleton(3)));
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
    $('b-next').hidden = n === 3; $('b-hantar').hidden = n !== 3; $('b-tukar').hidden = n !== 3 || !flagged().length;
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
      var kurang = st.betul ? [] : wajib().filter(function (s) { return !files[s.id]; });
      if (kurang.length) { setErr(errBox, 'Lengkapkan semua dokumen wajib dahulu: ' + kurang.map(function (s) { return s.label; }).join('; ') + '.'); return; }
      if (!$('akuan').checked) { setErr(errBox, 'Sila tandakan pengesahan.'); $('akuan').focus(); return; }
    }
    setErr(errBox, ''); P.busy(btn, true); $('hantar-prog').hidden = false;
    var slots = cfg.docSlots.filter(function (s) { return files[s.id]; });
    var items = [{ label: st.betul ? 'Simpan pembetulan' : 'Simpan permohonan', s: 'wait' }].concat(slots.map(function (s) { return { label: 'Muat naik: ' + s.label, s: 'wait', slot: s.id }; }), [{ label: 'Hantar permohonan', s: 'wait' }]);
    var sub = st.sub || (st.sub = { id: null, uploads: null, done: {}, sent: false, semak: {}, terima: false, ganti: {} });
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
        var res = await P.request('POST', st.betul ? '/api/applications/' + encodeURIComponent(st.betul.id) + '/kemaskini' : '/api/applications', {
          profil: P.pick(all, cfg.profileFields.map(function (f) { return f.key; })),
          kewangan: P.pick(all, cfg.financialFields.map(function (f) { return f.key; })),
          semakanKendiri: { sesuai: !!(st.check && st.check.sesuai), sebab: (st.check && st.check.sebab) || '' },
          dokumen: slots.map(function (s) { var f = files[s.id]; return { slot: s.id, name: f.name, type: f.type, size: f.size }; })
        }, auth);
        sub.id = res.id; sub.uploads = res.uploads || [];
        fP.lock(); fK.lock(); $('b-back').hidden = true;
        mark(items[0], 'ok');
      }
      for (var g in sub.ganti) {
        if (!files[g]) continue;
        var gf = files[g];
        var nu = await P.request('POST', '/api/applications/' + encodeURIComponent(sub.id) + '/dokumen/' + encodeURIComponent(g), { name: gf.name, type: gf.type, size: gf.size }, auth);
        sub.uploads = sub.uploads.filter(function (x) { return x.slot !== nu.slot; }).concat([nu]);
        delete sub.ganti[g];
      }
      for (var i = 0; i < sub.uploads.length; i++) {
        var u = sub.uploads[i];
        if (sub.done[u.slot] || !files[u.slot]) continue;
        var it = items.filter(function (x) { return x.slot === u.slot; })[0] || { label: u.slot, s: 'wait' };
        mark(it, 'run');
        await upload(u, files[u.slot]);
        sub.done[u.slot] = true; mark(it, 'ok');
        // F4: ask the AI whether the file is the requested kind. Best effort: never blocks.
        try {
          var sk = await P.request('POST', '/api/applications/' + encodeURIComponent(sub.id) + '/dokumen/' + encodeURIComponent(u.slot) + '/semak', {}, auth);
          sub.semak[u.slot] = sk;
          slotState.warn(u.slot, sk.sepadan ? '' : 'Fail ini nampak seperti: ' + sk.dikesan + '.', true);
        } catch (_e) { /* the check is optional */ }
      }
      drawSemak();
      if (flagged().length && !sub.terima) {
        sub.terima = true;
        btn.textContent = 'Hantar Juga'; P.busy(btn, false);
        $('doc-semak').scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      if (!sub.sent) {
        mark(items[items.length - 1], 'run');
        await P.request('POST', '/api/applications/' + encodeURIComponent(sub.id) + '/submit', {}, auth);
        sub.sent = true; mark(items[items.length - 1], 'ok');
      }
      sessionStorage.removeItem('semy_semak');
      if (st.betul) P.toast('Pembetulan dihantar: ' + sub.id);
      st.betul = null; $('betul-nota').hidden = true;
      $('done-id').textContent = sub.id;
      tunjuk('selesai');
    } catch (e) {
      if (cur) mark(cur, 'bad');
      if (e.status === 401) { location.replace('/login.html'); return; }
      setErr(errBox, 'Permohonan belum selesai. ' + e.message + ' Tekan "Cuba Lagi" untuk menyambung.');
      btn.textContent = 'Cuba Lagi';
    }
    P.busy(btn, false);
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
    var sk = clear($('saya-rows')); P.skeleton(3, 'rows', 6).forEach(function (tr) { sk.appendChild(tr); });
    P.request('GET', '/api/applications/mine', null, auth).then(function (res) {
      var tb = clear($('saya-rows')), items = res.items || [];
      $('saya-empty').hidden = items.length > 0;
      if (!items.length) P.empty($('saya-empty'), { title: 'Belum ada permohonan', text: 'Tekan "Permohonan Baru" untuk memohon penarafan perusahaan sosial.' });
      items.forEach(function (a) {
        var help = P.STATUS_HELP[a.status];
        tb.appendChild(h('tr', { 'data-id': a.id }, h('td', { 'data-label': 'No.' }, a.id), h('td', { 'data-label': 'Nama' }, a.nama || '\u2014'),
          h('td', { 'data-label': 'Status' }, h('span', { class: 'pill' + (a.status === 'PERLU_PEMBETULAN' ? ' warn' : a.status === 'DISAHKAN' ? ' ok' : '') }, a.statusLabel || P.STATUS_BM[a.status] || a.status),
            help ? h('div', { class: 'hint st-help' }, help) : null,
            a.catatanPembetulan ? h('div', { class: 'hint' }, 'Catatan pegawai: ' + a.catatanPembetulan) : null),
          h('td', { 'data-label': 'Dicipta' }, P.tarikh(a.createdAt)), h('td', { 'data-label': 'Dihantar' }, P.tarikh(a.submittedAt)),
          h('td', { class: 'td-act' }, h('button', { type: 'button', class: 'btn line sm', 'aria-label': 'Butiran ' + a.id, onclick: function () { butiran(a.id); } }, 'Butiran'))));
      });
    }).catch(function (e) { clear($('saya-rows')); if (e.status !== 401) setErr($('saya-err'), e.message); });
  }

  // F9 timeline, F10 correction button, F11 offer letter.
  function butiran(id) {
    var box = $('saya-detail');
    P.request('GET', '/api/applications/' + encodeURIComponent(id), null, auth).then(function (r) {
      clear(box).hidden = false;
      box.appendChild(h('h2', { id: 'sd-h', tabindex: '-1' }, 'Permohonan ' + r.id));
      box.appendChild(h('p', {}, 'Status: ', h('strong', {}, r.statusLabel || r.status)));
      if (P.STATUS_HELP[r.status]) box.appendChild(h('p', { class: 'hint', id: 'sd-help' }, P.STATUS_HELP[r.status]));
      if (r.status === 'PERLU_PEMBETULAN') {
        var nota = ''; (r.sejarah || []).forEach(function (x) { if (x.status === 'PERLU_PEMBETULAN' && x.catatan) nota = x.catatan; });
        box.appendChild(h('div', { class: 'fixnote' }, 'Catatan pegawai: ' + (nota || '-')));
        box.appendChild(h('button', { type: 'button', class: 'btn', id: 'sd-betul', onclick: function () { betulkan(r.id); } }, 'Betulkan Permohonan'));
      }
      if (r.surat) {
        var serr = h('p', { class: 'err', role: 'alert', hidden: true });
        box.appendChild(h('button', { type: 'button', class: 'btn teal', id: 'sd-surat', onclick: function () {
          P.request('GET', '/api/applications/' + encodeURIComponent(r.id) + '/surat', null, auth)
            .then(function (x) { location.assign(x.url); }, function (e) { serr.textContent = e.message; serr.hidden = false; });
        } }, 'Muat Turun Surat Tawaran'), serr);
      }
      box.appendChild(h('h3', {}, 'Sejarah'));
      box.appendChild(h('ol', { class: 'timeline', id: 'sd-sejarah' }, (r.sejarah || []).map(function (x) {
        var who = x.oleh === 'staf' ? 'Pegawai INSKEN' : x.oleh === 'sistem' ? 'Sistem' : 'Anda';
        return h('li', {}, h('strong', {}, x.statusLabel || x.status), ' \u00B7 ' + P.tarikh(x.at) + ' \u00B7 ' + who, x.catatan ? h('div', { class: 'hint' }, x.catatan) : null);
      })));
      $('sd-h').focus();
    }).catch(function (e) { if (e.status !== 401) setErr($('saya-err'), e.message); });
  }

  /* ---------------------------------------------------------------------- mula */
  P.config().then(function (c) {
    cfg = c;
    $('siapa').textContent = auth.email();
    var seed = (function () { try { return JSON.parse(sessionStorage.getItem('semy_semak')) || {}; } catch (_e) { return {}; } })();
    borang(seed);
    $('f-profil').addEventListener('change', function () { fK.sync(); });
    var isiSlots = cfg.docSlots.filter(function (d) { return ['sijil', 'akaun_beraudit', 'akaun_pengurusan'].indexOf(d.id) >= 0; });
    P.renderSlots($('isi-slots'), isiSlots, isiFiles, cfg.upload, 'isi', null);
    $('isi-go').addEventListener('click', isiAuto);
    $('doc-lead').textContent = 'Muat naik dokumen anda. Jenis fail: PDF, JPG atau PNG, paling besar ' + P.bytes(cfg.upload.maxBytes) + ' setiap fail. Fail dari laman utama tidak disimpan, sila pilih semula.';
    drawSlots();
    $('b-next').addEventListener('click', function () { if ((hal === 1 && fP.validate()) || (hal === 2 && fK.validate())) pergi(hal + 1); });
    $('b-back').addEventListener('click', function () { pergi(hal - 1); });
    $('b-hantar').addEventListener('click', hantar);
    $('b-tukar').addEventListener('click', keFail);
    $('done-baru').addEventListener('click', function () { location.href = '/pemohon.html'; });
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) tunjuk(b.getAttribute('data-v')); });
    $('keluar').addEventListener('click', function () { auth.logout(); location.href = '/index.html'; });
    pergi(1);
    tunjuk(location.hash === '#saya' ? 'saya' : 'borang');
  }).catch(function (e) { setErr($('load-err'), 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
