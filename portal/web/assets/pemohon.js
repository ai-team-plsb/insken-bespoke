/* Aliran pemohon: semak kelayakan, dokumen, log masuk, permohonan, selesai. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('pemohon');
  var NAMA_LANGKAH = ['Semak Kelayakan', 'Keputusan', 'Dokumen', 'Log Masuk', 'Permohonan', 'Selesai'];
  var cfg = null;
  var st = { step: 1, check: null, files: {}, sub: null, built5: null, forms: {} };

  /* ---------------------------------------------------------------- borang medan */
  // renderForm(bekas, senaraiMedan, nilai, awalan) -> { get(), validate() }
  function renderForm(box, fields, values, pre) {
    clear(box);
    var rows = [];
    function badan() {
      var r = rows.filter(function (x) { return x.f.key === 'badanPendaftaran'; })[0];
      return r ? r.read() : null;
    }
    function visible(f) { return !f.koperasiSahaja || badan() === 'SKM'; }
    fields.forEach(function (f) {
      var id = pre + '-' + f.key, errId = id + '-err', v = values ? values[f.key] : undefined;
      var wide = f.type === 'textarea' || f.type === 'multi';
      var wrap, read, focusEl, control;
      var err = h('p', { class: 'err', id: errId, hidden: true });
      var star = h('span', { class: 'req', 'aria-hidden': 'true' }, ' *');
      function describe(el) { el.setAttribute('aria-describedby', errId); }
      if (f.type === 'multi') {
        wrap = h('fieldset', { class: 'field field--wide' }, h('legend', {}, f.label, star));
        var opts = h('div', { class: 'opts' });
        var boxes = (f.options || []).map(function (o, i) {
          var cb = h('input', { type: 'checkbox', id: id + '-' + i, value: o });
          if (Array.isArray(v) && v.indexOf(o) >= 0) cb.checked = true;
          describe(cb);
          opts.appendChild(h('label', { class: 'opt', for: id + '-' + i }, cb, o));
          return cb;
        });
        wrap.appendChild(opts); focusEl = boxes[0];
        read = function () { return boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }); };
      } else if (f.type === 'bool') {
        wrap = h('fieldset', { class: 'field' }, h('legend', {}, f.label, star));
        var row = h('div', { class: 'opts opts--row' });
        var ya = h('input', { type: 'radio', name: id, id: id + '-ya', value: 'true' });
        var tidak = h('input', { type: 'radio', name: id, id: id + '-tidak', value: 'false' });
        if (v === true) ya.checked = true;
        if (v === false) tidak.checked = true;
        describe(ya); describe(tidak);
        row.appendChild(h('label', { class: 'opt', for: id + '-ya' }, ya, 'Ya'));
        row.appendChild(h('label', { class: 'opt', for: id + '-tidak' }, tidak, 'Tidak'));
        wrap.appendChild(row); focusEl = ya;
        read = function () { return ya.checked ? true : tidak.checked ? false : null; };
      } else {
        wrap = h('div', { class: 'field' + (wide ? ' field--wide' : '') }, h('label', { for: id }, f.label, star));
        if (f.type === 'select') {
          control = h('select', { id: id }, h('option', { value: '' }, '- Pilih -'));
          (f.options || []).forEach(function (o) { control.appendChild(h('option', { value: o }, o)); });
          control.value = v || '';
        } else if (f.type === 'textarea') {
          control = h('textarea', { id: id, rows: 4 }); control.value = v || '';
        } else if (f.type === 'date') {
          control = h('input', { type: 'date', id: id }); control.value = v || '';
        } else if (f.type === 'money' || f.type === 'pct') {
          control = h('input', { type: 'number', id: id, inputmode: 'decimal', step: 'any', min: 0, max: f.type === 'pct' ? 100 : null });
          control.value = v === null || v === undefined ? '' : v;
        } else {
          control = h('input', { type: 'text', id: id }); control.value = v || '';
        }
        describe(control);
        if (f.type === 'money') wrap.appendChild(h('div', { class: 'affix' }, h('span', { class: 'pre' }, 'RM'), control));
        else if (f.type === 'pct') wrap.appendChild(h('div', { class: 'affix' }, control, h('span', { class: 'suf' }, '%')));
        else wrap.appendChild(control);
        focusEl = control;
        read = function () {
          var s = control.value.trim();
          if (f.type === 'money' || f.type === 'pct') return s === '' ? null : Number(s);
          return s === '' ? null : s;
        };
      }
      wrap.appendChild(err);
      box.appendChild(wrap);
      rows.push({ f: f, wrap: wrap, err: err, focusEl: focusEl, read: read });
    });
    function sync() { rows.forEach(function (r) { r.wrap.hidden = !visible(r.f); }); }
    var bd = rows.filter(function (x) { return x.f.key === 'badanPendaftaran'; })[0];
    if (bd) bd.wrap.addEventListener('change', sync);
    sync();

    return {
      get: function () {
        var o = {};
        rows.forEach(function (r) { if (visible(r.f)) o[r.f.key] = r.read(); });
        return o;
      },
      validate: function () {
        var first = null, tiada = badan() === 'Tiada Pendaftaran Organisasi';
        rows.forEach(function (r) {
          var msg = '';
          if (visible(r.f)) {
            var val = r.read(), f = r.f;
            var kosong = val === null || (Array.isArray(val) && !val.length);
            var pilihan = f.key === 'noPendaftaran' || f.key === 'noDalamAkaun';
            if (kosong && !(tiada && pilihan)) msg = f.type === 'select' || f.type === 'bool' || f.type === 'multi' ? 'Sila pilih.' : 'Ruangan ini wajib diisi.';
            else if (!kosong && (f.type === 'money') && (isNaN(val) || val < 0)) msg = 'Masukkan jumlah RM yang sah (0 atau lebih).';
            else if (!kosong && f.type === 'pct' && (isNaN(val) || val < 0 || val > 100)) msg = 'Masukkan nilai antara 0 hingga 100.';
          }
          r.err.hidden = !msg; r.err.textContent = msg;
          r.wrap.classList.toggle('has-error', !!msg);
          [].forEach.call(r.wrap.querySelectorAll('input,select,textarea'), function (el) { el.setAttribute('aria-invalid', msg ? 'true' : 'false'); });
          if (msg && !first) first = r.focusEl;
        });
        if (first) first.focus();
        return !first;
      },
      lock: function () { [].forEach.call(box.querySelectorAll('input,select,textarea'), function (el) { el.disabled = true; }); }
    };
  }

  /* ------------------------------------------------------------------ langkah */
  function stepper() {
    var ol = clear($('stepper'));
    NAMA_LANGKAH.forEach(function (nm, i) {
      var n = i + 1;
      var li = h('li', { class: n === st.step ? 'is-active' : n < st.step ? 'is-done' : '', 'aria-current': n === st.step ? 'step' : null },
        h('span', { class: 'n', 'aria-hidden': 'true' }, n < st.step ? '✓' : n), h('span', { class: 'l' }, nm));
      ol.appendChild(li);
    });
    $('stepnow').textContent = 'Langkah ' + st.step + ' daripada 6: ' + NAMA_LANGKAH[st.step - 1];
  }
  function show(n) {
    st.step = n;
    for (var i = 1; i <= 6; i++) $('s' + i).hidden = i !== n;
    stepper();
    if (n === 4) openLogin();
    if (n === 5) build5();
    var t = $('s' + n).querySelector('h2'); t.focus(); t.scrollIntoView({ block: 'start' });
  }
  function fieldsOf(list, keys) {
    return keys.map(function (k) { return list.filter(function (f) { return f.key === k; })[0]; }).filter(Boolean);
  }
  function pick(obj, keys) { var o = {}; keys.forEach(function (k) { if (k in obj) o[k] = obj[k]; }); return o; }
  function setErr(box, msg) { box.textContent = msg || ''; box.hidden = !msg; }

  /* ---- 1. semak */
  function setup1() {
    var cf = cfg.checkFields;
    var fields = fieldsOf(cfg.profileFields, cf.profil).concat(fieldsOf(cfg.financialFields, cf.kewangan));
    st.forms.check = renderForm($('check-fields'), fields, {}, 'c');
    $('f-check').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!st.forms.check.validate()) return;
      var all = st.forms.check.get(), btn = $('btn-check');
      btn.disabled = true; btn.textContent = 'Menyemak...';
      P.request('POST', '/api/check', { profil: pick(all, cf.profil), kewangan: pick(all, cf.kewangan) })
        .then(function (res) { st.check = res; showResult(res); show(2); })
        .catch(function (e) { showLoadErr(e.message); })
        .then(function () { btn.disabled = false; btn.textContent = 'Semak'; });
    });
  }
  function showLoadErr(msg) { var b = $('load-err'); setErr(b, msg); if (msg) b.scrollIntoView({ block: 'center' }); }

  /* ---- 2. keputusan */
  function showResult(r) {
    showLoadErr('');
    var box = clear($('result'));
    var ok = !!r.sesuai;
    box.appendChild(h('div', { class: 'verdict ' + (ok ? 'verdict--ok' : 'verdict--no') },
      h('h2', {}, ok ? 'Sesuai' : 'Tidak sesuai'), h('p', {}, r.sebab || '')));
    if (r.kriteria && r.kriteria.length) {
      box.appendChild(h('h3', {}, 'Senarai kriteria'));
      var ul = h('ul', { class: 'crit' });
      r.kriteria.forEach(function (k) {
        ul.appendChild(h('li', {}, h('span', {}, h('strong', {}, k.id + ' '), k.label), h('span', { class: 'chip ' + P.chipClass(k.status) }, k.status)));
      });
      box.appendChild(ul);
    }
    (r.bendera || []).forEach(function (b) {
      box.appendChild(h('div', { class: 'alert ' + (b.tahap === 'amaran' ? 'alert--warn' : 'alert--info'), style: 'margin-top:12px' }, b.teks));
    });
    if (!ok) {
      box.appendChild(h('div', { class: 'alert alert--info', style: 'margin-top:16px' },
        'Anda belum boleh meneruskan permohonan. Ubah angka jika ada kesilapan, atau lihat ', h('a', { href: '/program.html' }, 'Senarai Program SE'), '.'));
    }
    $('r-next').hidden = !ok;
  }

  /* ---- 3. dokumen */
  function setup3() {
    var up = cfg.upload;
    $('doc-lead').textContent = 'Pilih dokumen anda. Jenis fail: PDF, JPG atau PNG. Saiz paling besar ' + P.bytes(up.maxBytes) + ' setiap fail. Tanda * wajib.';
    var box = clear($('slots'));
    cfg.docSlots.forEach(function (s) {
      var id = 'doc-' + s.id, errId = id + '-err';
      var info = h('p', { class: 'muted', id: id + '-info' }, 'Belum dipilih.');
      var err = h('p', { class: 'err', id: errId, hidden: true });
      var inp = h('input', { type: 'file', id: id, accept: up.types.join(','), 'aria-describedby': errId + ' ' + id + '-info' });
      var slot = h('div', { class: 'slot', 'data-slot': s.id },
        h('div', { class: 'slot__head' }, h('label', { class: 'slot__label', for: id }, s.label),
          h('span', { class: 'tag' + (s.wajib ? ' tag--req' : '') }, s.wajib ? 'Wajib *' : 'Pilihan')),
        inp, info, err);
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0], msg = '';
        if (f && up.types.indexOf(f.type) < 0) msg = 'Jenis fail tidak dibenarkan. Guna PDF, JPG atau PNG.';
        else if (f && f.size > up.maxBytes) msg = 'Fail terlalu besar. Had ' + P.bytes(up.maxBytes) + '.';
        else if (f && f.size === 0) msg = 'Fail kosong.';
        err.hidden = !msg; err.textContent = msg;
        if (f && !msg) { st.files[s.id] = f; info.textContent = f.name + ' (' + P.bytes(f.size) + ')'; }
        else { delete st.files[s.id]; inp.value = ''; info.textContent = 'Belum dipilih.'; }
        slot.classList.toggle('has-file', !!st.files[s.id]);
      });
      box.appendChild(slot);
    });
  }
  function docsNext() {
    var bad = null;
    cfg.docSlots.forEach(function (s) {
      var slot = document.querySelector('[data-slot="' + s.id + '"]'), err = slot.querySelector('.err');
      if (s.wajib && !st.files[s.id]) { err.hidden = false; err.textContent = 'Dokumen ini wajib.'; bad = bad || slot.querySelector('input'); }
      else if (st.files[s.id]) err.hidden = true;
    });
    if (bad) { bad.focus(); return; }
    show(auth.signedIn() ? 5 : 4);
  }

  /* ---- 4. log masuk (juga untuk Permohonan Saya) */
  function openLogin() { showLogin($('login-box'), function () { navState(); show(5); }); }
  function showLogin(box, onOk) {
    var mode = 'masuk', email = '', pw = '', note = '';
    var local = !!cfg.local;
    function field(id, label, type, val, hint) {
      var input = h('input', { type: type, id: id, required: true, autocomplete: type === 'password' ? 'current-password' : type === 'email' ? 'email' : 'one-time-code' });
      if (val) input.value = val;
      var wrap = h('div', { class: 'field', style: 'margin-bottom:14px' }, h('label', { for: id }, label), input);
      if (hint) { wrap.appendChild(h('p', { class: 'hint', id: id + '-h' }, hint)); input.setAttribute('aria-describedby', id + '-h'); }
      return { wrap: wrap, input: input };
    }
    function draw() {
      clear(box);
      if (mode === 'masuk' || mode === 'daftar' || mode === 'lupa') {
        if (!local) {
          var tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Pilihan akaun' });
          [['masuk', 'Log masuk'], ['daftar', 'Daftar akaun'], ['lupa', 'Lupa kata laluan']].forEach(function (t) {
            tabs.appendChild(h('button', { type: 'button', 'aria-pressed': mode === t[0] ? 'true' : 'false',
              onclick: function () { mode = t[0]; note = ''; draw(); } }, t[1]));
          });
          box.appendChild(tabs);
        }
      }
      var msg = h('div', { class: 'alert alert--err', role: 'alert', hidden: true });
      var info = h('div', { class: 'alert alert--info', hidden: !note }, note);
      var form = h('form', { class: 'narrow', novalidate: true });
      var em, pwd, code, btnLabel, run;
      if (local && mode === 'masuk') box.appendChild(h('p', { class: 'alert alert--warn' }, 'Mod setempat: kata laluan tidak diperlukan.'));
      if (mode === 'masuk') {
        em = field('lg-email', 'E-mel', 'email', email); form.appendChild(em.wrap);
        if (!local) { pwd = field('lg-pw', 'Kata laluan', 'password', ''); form.appendChild(pwd.wrap); }
        btnLabel = 'Log Masuk';
        run = function () {
          email = em.input.value.trim(); pw = pwd ? pwd.input.value : '';
          if (!email || (!local && !pw)) throw new Error('Isi e-mel dan kata laluan.');
          return auth.login(email, pw).then(function () { onOk(); }, function (e) {
            if (e.code === 'UserNotConfirmedException') { mode = 'sah'; note = e.message; draw(); return; }
            throw e;
          });
        };
      } else if (mode === 'daftar') {
        em = field('rg-email', 'E-mel', 'email', email); pwd = field('rg-pw', 'Kata laluan', 'password', '', 'Sekurang-kurangnya 8 aksara, dengan huruf besar, huruf kecil dan nombor.');
        pwd.input.setAttribute('autocomplete', 'new-password');
        form.appendChild(em.wrap); form.appendChild(pwd.wrap);
        btnLabel = 'Daftar';
        run = function () {
          email = em.input.value.trim(); pw = pwd.input.value;
          if (!email || !pw) throw new Error('Isi e-mel dan kata laluan.');
          return auth.signUp(email, pw).then(function () { mode = 'sah'; note = 'Kod pengesahan telah dihantar ke ' + email + '.'; draw(); });
        };
      } else if (mode === 'sah') {
        form.appendChild(h('p', {}, 'Masukkan kod 6 digit yang dihantar ke ', h('strong', {}, email), '.'));
        code = field('cf-code', 'Kod pengesahan', 'text', ''); code.input.setAttribute('inputmode', 'numeric'); form.appendChild(code.wrap);
        btnLabel = 'Sahkan';
        run = function () {
          var c = code.input.value.trim();
          if (!c) throw new Error('Masukkan kod pengesahan.');
          return auth.confirm(email, c).then(function () {
            if (pw) return auth.login(email, pw).then(function () { onOk(); });
            mode = 'masuk'; note = 'Akaun disahkan. Sila log masuk.'; draw();
          });
        };
      } else if (mode === 'lupa') {
        em = field('fp-email', 'E-mel', 'email', email); form.appendChild(em.wrap);
        btnLabel = 'Hantar Kod';
        run = function () {
          email = em.input.value.trim();
          if (!email) throw new Error('Isi e-mel.');
          return auth.forgot(email).then(function () { mode = 'reset'; note = 'Kod telah dihantar ke ' + email + '.'; draw(); });
        };
      } else if (mode === 'reset') {
        code = field('rs-code', 'Kod pengesahan', 'text', ''); pwd = field('rs-pw', 'Kata laluan baharu', 'password', '', 'Sekurang-kurangnya 8 aksara, dengan huruf besar, huruf kecil dan nombor.');
        pwd.input.setAttribute('autocomplete', 'new-password');
        form.appendChild(code.wrap); form.appendChild(pwd.wrap);
        btnLabel = 'Tukar Kata Laluan';
        run = function () {
          if (!code.input.value.trim() || !pwd.input.value) throw new Error('Isi kod dan kata laluan baharu.');
          return auth.confirmForgot(email, code.input.value.trim(), pwd.input.value).then(function () { pw = ''; mode = 'masuk'; note = 'Kata laluan telah ditukar. Sila log masuk.'; draw(); });
        };
      }
      var btn = h('button', { type: 'submit', class: 'btn' }, btnLabel);
      var row = h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;align-items:center' }, btn);
      if (mode === 'sah') {
        row.appendChild(h('button', { type: 'button', class: 'linkbtn', onclick: function () {
          setErr(msg, ''); auth.resend(email).then(function () { info.hidden = false; info.textContent = 'Kod baharu telah dihantar.'; }, function (e) { setErr(msg, e.message); });
        } }, 'Hantar semula kod'));
      }
      form.appendChild(row);
      form.addEventListener('submit', function (ev) {
        ev.preventDefault(); setErr(msg, ''); btn.disabled = true;
        var p; try { p = Promise.resolve(run()); } catch (e) { p = Promise.reject(e); }
        p.catch(function (e) { setErr(msg, e.message); }).then(function () { btn.disabled = false; });
      });
      box.appendChild(info); box.appendChild(msg); box.appendChild(form);
      var first = form.querySelector('input'); if (first) first.focus();
    }
    draw();
  }

  /* ---- 5. permohonan */
  function build5() {
    var seed = st.forms.check.get(), sig = JSON.stringify(seed);
    $('submit-err').hidden = true;
    var list = clear($('file-sum'));
    cfg.docSlots.forEach(function (s) {
      var f = st.files[s.id];
      list.appendChild(h('li', {}, s.label + ': ', f ? f.name + ' (' + P.bytes(f.size) + ')' : 'tidak dipilih'));
    });
    if (st.built5 === sig) return;
    st.built5 = sig;
    st.forms.app = renderForm($('app-fields'), cfg.profileFields.concat(cfg.financialFields), seed, 'a');
  }
  function setProg(items) {
    var ul = clear($('prog'));
    items.forEach(function (it) {
      var t = it.s === 'ok' ? 'Siap' : it.s === 'bad' ? 'Gagal' : it.s === 'run' ? 'Sedang...' : 'Menunggu';
      ul.appendChild(h('li', {}, h('span', { class: 'st ' + it.s }, t), it.label));
    });
  }
  async function submit() {
    var form = st.forms.app;
    if (!st.sub) {
      if (!form.validate()) return;
    }
    var btn = $('a-submit'), errBox = $('submit-err');
    setErr(errBox, ''); btn.disabled = true; $('submit-area').hidden = false;
    var slots = cfg.docSlots.filter(function (s) { return st.files[s.id]; });
    var items = [{ label: 'Simpan permohonan', s: 'wait' }].concat(slots.map(function (s) { return { label: 'Muat naik: ' + s.label, s: 'wait', slot: s.id }; }), [{ label: 'Hantar permohonan', s: 'wait' }]);
    var sub = st.sub || (st.sub = { id: null, uploads: null, done: {}, sent: false });
    items[0].s = sub.id ? 'ok' : 'wait';
    items.forEach(function (it) { if (it.slot && sub.done[it.slot]) it.s = 'ok'; });
    if (sub.sent) items[items.length - 1].s = 'ok';
    var cur = null;
    function mark(it, s) { cur = it; it.s = s; setProg(items); }
    try {
      if (!sub.id) {
        mark(items[0], 'run');
        var all = form.get();
        var profil = pick(all, cfg.profileFields.map(function (f) { return f.key; }));
        var kewangan = pick(all, cfg.financialFields.map(function (f) { return f.key; }));
        var res = await P.request('POST', '/api/applications', {
          profil: profil, kewangan: kewangan,
          semakanKendiri: { sesuai: !!st.check.sesuai, sebab: st.check.sebab || '' },
          dokumen: slots.map(function (s) { var f = st.files[s.id]; return { slot: s.id, name: f.name, type: f.type, size: f.size }; })
        }, auth);
        sub.id = res.id; sub.uploads = res.uploads || [];
        form.lock();
        mark(items[0], 'ok');
      }
      for (var i = 0; i < sub.uploads.length; i++) {
        var u = sub.uploads[i];
        if (sub.done[u.slot]) continue;
        var it = items.filter(function (x) { return x.slot === u.slot; })[0] || { label: u.slot, s: 'wait' };
        mark(it, 'run');
        var fd = new FormData();
        Object.keys(u.fields || {}).forEach(function (k) { fd.append(k, u.fields[k]); });
        fd.append('file', st.files[u.slot]);
        var r;
        try { r = await fetch(u.url, { method: 'POST', body: fd }); } catch (e) { throw new Error('Muat naik gagal. Semak sambungan internet.'); }
        if (!r.ok) throw new Error('Muat naik gagal (kod ' + r.status + ').');
        sub.done[u.slot] = true; mark(it, 'ok');
      }
      if (!sub.sent) {
        mark(items[items.length - 1], 'run');
        await P.request('POST', '/api/applications/' + encodeURIComponent(sub.id) + '/submit', {}, auth);
        sub.sent = true; mark(items[items.length - 1], 'ok');
      }
      $('done-id').textContent = sub.id;
      show(6);
    } catch (e) {
      if (cur) mark(cur, 'bad');
      if (e.status === 401) { show(4); return; }
      setErr(errBox, 'Permohonan belum selesai. ' + e.message + ' Tekan "Cuba Lagi" untuk menyambung.');
      btn.textContent = 'Cuba Lagi';
    }
    btn.disabled = false;
  }

  /* ---- Permohonan Saya */
  function showView(saya) {
    $('view-mohon').hidden = saya; $('view-saya').hidden = !saya;
    document.querySelector('.nav a[href="/index.html"]').setAttribute('aria-current', saya ? 'false' : 'page');
    $('nav-saya').setAttribute('aria-current', saya ? 'page' : 'false');
    if (saya) openSaya(); else { var t = $('s' + st.step).querySelector('h2'); t.focus(); }
  }
  function openSaya() {
    var login = $('saya-login'), body = $('saya-body');
    if (!auth.signedIn()) {
      body.hidden = true; login.hidden = false;
      clear(login).appendChild(h('h2', {}, 'Log masuk untuk melihat permohonan'));
      var inner = h('div'); login.appendChild(inner);
      showLogin(inner, function () { navState(); openSaya(); });
      return;
    }
    login.hidden = true; body.hidden = false; setErr($('saya-err'), '');
    P.request('GET', '/api/applications/mine', null, auth).then(function (res) {
      var tb = clear($('saya-rows')), items = res.items || [];
      $('saya-empty').hidden = items.length > 0;
      items.forEach(function (a) {
        tb.appendChild(h('tr', {}, h('td', {}, a.id), h('td', {}, a.nama || '—'),
          h('td', {}, h('span', { class: 'chip chip--status' }, a.statusLabel || P.STATUS_BM[a.status] || a.status)),
          h('td', {}, P.tarikh(a.createdAt)), h('td', {}, P.tarikh(a.submittedAt))));
      });
    }).catch(function (e) { if (e.status !== 401) setErr($('saya-err'), e.message); else openSaya(); });
    document.querySelector('#view-saya h1').focus();
  }
  function navState() { $('nav-keluar').hidden = !auth.signedIn(); }

  /* ------------------------------------------------------------------- mula */
  function init() {
    P.config().then(function (c) {
      cfg = c;
      setup1(); setup3();
      auth.onLost = function () { navState(); if (st.step === 5) show(4); };
      $('r-back').addEventListener('click', function () { show(1); });
      $('r-next').addEventListener('click', function () { if (st.check && st.check.sesuai) show(3); });
      $('d-back').addEventListener('click', function () { show(2); });
      $('d-next').addEventListener('click', docsNext);
      $('l-back').addEventListener('click', function () { show(3); });
      $('a-back').addEventListener('click', function () { show(3); });
      $('f-app').addEventListener('submit', function (ev) { ev.preventDefault(); submit(); });
      $('nav-saya').addEventListener('click', function () { showView(true); });
      $('done-saya').addEventListener('click', function () { showView(true); });
      $('saya-baru').addEventListener('click', function () { showView(false); });
      document.querySelector('.nav a[href="/index.html"]').addEventListener('click', function (ev) { ev.preventDefault(); showView(false); });
      $('nav-keluar').addEventListener('click', function () {
        auth.logout(); navState();
        if (!$('view-saya').hidden) openSaya(); else if (st.step === 5) show(4);
      });
      navState(); stepper(); show(1);
      if (location.hash === '#saya') showView(true);
    }).catch(function (e) { setErr($('load-err'), 'Laman tidak dapat dimuatkan. ' + e.message); });
  }
  init();
})();
