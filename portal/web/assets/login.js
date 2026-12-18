/* Log masuk / daftar pemohon: ikut no. pendaftaran organisasi atau e-mel. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('pemohon');
  var cfg = null, local = false;
  var st = { mode: 'masuk', tab: 'org', jenis: '', no: '', email: '', pw: '', org: false, note: '' };
  var TAJUK = { masuk: 'Log Masuk', daftar: 'Daftar Akaun', sah: 'Sahkan E-mel', lupa: 'Lupa Kata Laluan', reset: 'Tetapkan Kata Laluan Baharu' };
  var PW_HINT = 'Sekurang-kurangnya 8 aksara, dengan huruf besar, huruf kecil dan nombor.';

  function setMsg(id, msg) { var b = $(id); b.textContent = msg || ''; b.hidden = !msg; }
  function go() { location.href = '/pemohon.html'; }
  function mode(m, note) { if (m !== 'sah') st.pw = ''; st.mode = m; st.note = note || ''; draw(); }

  // fld(id, label, jenis, nilai, pilihan) -> { wrap, input }
  function fld(id, label, type, val, o) {
    o = o || {};
    var input;
    if (type === 'select') {
      input = h('select', { id: id }, h('option', { value: '' }, 'Sila Pilih'));
      (o.options || []).forEach(function (x) { input.appendChild(h('option', { value: x }, x)); });
      input.value = val || '';
    } else {
      input = h('input', { type: type, id: id, autocomplete: o.auto || null, inputmode: o.inputmode || null, placeholder: o.placeholder || null, readonly: o.readonly || null });
      if (val) input.value = val;
    }
    var kids = [h('label', { for: id }, label)];
    if (type === 'password') {
      var eye = h('button', { type: 'button', 'aria-label': 'Tunjuk kata laluan', 'aria-pressed': 'false', onclick: function () {
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        eye.setAttribute('aria-pressed', show ? 'true' : 'false');
        eye.setAttribute('aria-label', show ? 'Sembunyi kata laluan' : 'Tunjuk kata laluan');
        eye.textContent = show ? 'Sembunyi' : 'Tunjuk';
      } }, 'Tunjuk');
      kids.push(h('div', { class: 'eye' }, input, eye));
    } else kids.push(input);
    if (o.hint) { kids.push(h('p', { class: 'hint', id: id + '-h' }, o.hint)); input.setAttribute('aria-describedby', id + '-h'); }
    return { wrap: h('div', { class: 'field' }, kids), input: input };
  }

  function draw() {
    var m = st.mode, org = st.tab === 'org';
    $('tajuk').textContent = TAJUK[m];
    setMsg('err', ''); setMsg('info', st.note);
    var tabs = clear($('tabs'));
    tabs.hidden = !(m === 'masuk' || m === 'daftar');
    $('test-login-hint').hidden = cfg.env !== 'test' || m !== 'masuk';
    var guide = '';
    if (m === 'masuk') guide = org
      ? 'Gunakan nombor organisasi yang anda daftarkan di portal ini. Kali pertama di sini? Pilih Daftar di bawah.'
      : 'Gunakan e-mel yang disahkan semasa pendaftaran, termasuk jika anda mendaftar dengan nombor organisasi.';
    if (m === 'daftar') guide = org
      ? 'Gunakan nombor organisasi dan e-mel aktif untuk menerima kod pengesahan. Selepas pengesahan, anda boleh log masuk dengan nombor ini atau e-mel.'
      : 'Untuk organisasi tanpa nombor pendaftaran. Gunakan e-mel aktif untuk menerima kod pengesahan dan log masuk.';
    setMsg('login-guide', guide);
    if (!tabs.hidden) {
      [['org', 'No. Pendaftaran'], ['email', 'E-mel']].forEach(function (t) {
        tabs.appendChild(h('button', { type: 'button', id: 'tab-' + t[0], class: st.tab === t[0] ? 'on' : '', 'aria-pressed': st.tab === t[0] ? 'true' : 'false',
          onclick: function () { read(); st.tab = t[0]; draw(); } }, t[1]));
      });
    }
    var box = clear($('body'));
    var form = h('form', { id: 'f', class: 'form one', novalidate: true });
    var f = {}, label, run, below = [];

    if (m === 'masuk' || m === 'daftar') {
      if (org) {
        f.jenis = fld('jenis', 'Jenis Pendaftaran Organisasi', 'select', st.jenis, { options: cfg.badanLogin });
        f.no = fld('no', 'Nombor Pendaftaran Organisasi', 'text', st.no, { auto: 'username', placeholder: 'Contoh: 202001012345' });
        form.appendChild(f.jenis.wrap); form.appendChild(f.no.wrap);
      }
      if (m === 'daftar' || !org) f.email = fld('email', 'E-mel', 'email', st.email, { auto: 'email' });
      if (f.email) form.appendChild(f.email.wrap);
      var tanpaKata = local && !org;
      if (!tanpaKata) {
        f.pw = fld('kata', 'Kata Laluan', 'password', '', { auto: m === 'daftar' ? 'new-password' : 'current-password', hint: m === 'daftar' ? PW_HINT : null });
        form.appendChild(f.pw.wrap);
      } else form.appendChild(h('p', { class: 'hint' }, 'Mod setempat: kata laluan tidak diperlukan untuk e-mel.'));
      if (m === 'daftar' && !tanpaKata) { f.pw2 = fld('kata2', 'Sahkan Kata Laluan', 'password', '', { auto: 'new-password' }); form.appendChild(f.pw2.wrap); }
      label = m === 'daftar' ? 'Daftar' : 'Log Masuk';
      run = m === 'daftar' ? doDaftar : doMasuk;
      if (m === 'masuk' && !local) below.push(h('button', { type: 'button', class: 'link', id: 'lupa', onclick: function () { read(); st.pw = ''; mode('lupa'); } }, 'Lupa Kata Laluan'));
    } else if (m === 'sah') {
      form.appendChild(h('p', { class: 'sub-h' }, 'Masukkan kod pengesahan yang dihantar ke e-mel anda.'));
      f.email = fld('email', 'E-mel', 'email', st.email, { auto: 'email' }); form.appendChild(f.email.wrap);
      f.kod = fld('kod', 'Kod pengesahan', 'text', '', { auto: 'one-time-code', inputmode: 'numeric' }); form.appendChild(f.kod.wrap);
      label = 'Sahkan'; run = doSah;
      below.push(h('button', { type: 'button', class: 'link', id: 'hantar-semula', onclick: doResend }, 'Hantar semula kod'));
      below.push(h('button', { type: 'button', class: 'link', onclick: function () { mode('masuk'); } }, 'Kembali ke Log Masuk'));
    } else if (m === 'lupa') {
      form.appendChild(h('p', { class: 'sub-h' }, 'Masukkan e-mel akaun anda. Kod tetapan semula akan dihantar ke e-mel itu.'));
      f.email = fld('email', 'E-mel', 'email', st.email, { auto: 'email' }); form.appendChild(f.email.wrap);
      label = 'Hantar Kod'; run = doLupa;
      below.push(h('button', { type: 'button', class: 'link', onclick: function () { mode('masuk'); } }, 'Kembali ke Log Masuk'));
    } else {
      f.kod = fld('kod', 'Kod pengesahan', 'text', '', { auto: 'one-time-code', inputmode: 'numeric' });
      f.pw = fld('kata', 'Kata laluan baharu', 'password', '', { auto: 'new-password', hint: PW_HINT });
      form.appendChild(f.kod.wrap); form.appendChild(f.pw.wrap);
      label = 'Tukar Kata Laluan'; run = doReset;
      below.push(h('button', { type: 'button', class: 'link', onclick: function () { mode('masuk'); } }, 'Kembali ke Log Masuk'));
    }
    var btn = h('button', { type: 'submit', class: 'btn block', id: 'btn' }, label);
    form.appendChild(btn);
    if (below.length) form.appendChild(h('div', { class: 'sub-actions' }, below));
    if (m === 'masuk' || m === 'daftar') {
      form.appendChild(h('p', { class: 'center' }, m === 'daftar' ? 'Sudah Ada Akaun? ' : 'Belum Ada Akaun? ',
        h('button', { type: 'button', class: 'btn line sm', id: 'tukar', onclick: function () { read(); mode(m === 'daftar' ? 'masuk' : 'daftar'); } }, m === 'daftar' ? 'Log Masuk' : 'Daftar')));
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); setMsg('err', ''); setMsg('info', ''); btn.disabled = true;
      read();
      var p; try { p = Promise.resolve(run()); } catch (e) { p = Promise.reject(e); }
      p.catch(function (e) {
        if (form.isConnected) setMsg('err', e.message);
      }).then(function () { btn.disabled = false; });
    });
    box.appendChild(form);
    st.f = f;
    var first = form.querySelector('input:not([readonly]),select'); if (first) first.focus();
  }

  // Salin nilai medan semasa ke st supaya tidak hilang bila skrin dilukis semula.
  function read() {
    var f = st.f || {};
    if (f.jenis) st.jenis = f.jenis.input.value;
    if (f.no) st.no = f.no.input.value.trim();
    if (f.email) st.email = f.email.input.value.trim();
  }
  function need(cond, msg) { if (!cond) throw new Error(msg); }
  function pwOf(f) { return f.pw ? f.pw.input.value : ''; }
  function validateOrg() {
    need(st.jenis, 'Pilih jenis pendaftaran organisasi.');
    need(/^[A-Z0-9./]{3,30}$/i.test(st.no.replace(/[\s-]+/g, '')),
      'Masukkan 3 hingga 30 aksara untuk nombor pendaftaran. Gunakan huruf, angka, titik atau garis miring. Ruang dan sengkang diabaikan.');
  }
  function validateEmail() {
    need(st.email && st.f.email.input.validity.valid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.email),
      'Masukkan e-mel yang sah, contohnya nama@organisasi.my.');
  }
  function validatePassword(pw, baru) {
    need(pw.length >= 8, 'Kata laluan perlu mengandungi sekurang-kurangnya 8 aksara.');
    if (baru) need(/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw), 'Gunakan huruf besar, huruf kecil dan nombor dalam kata laluan.');
  }

  function doMasuk() {
    var f = st.f, pw = pwOf(f);
    if (st.tab === 'org') {
      validateOrg();
      validatePassword(pw, false);
      st.org = true; st.pw = pw;
      return auth.loginOrg(st.jenis, st.no, pw).then(go, function (e) {
        if (e.code === 'UserNotConfirmed') { mode('sah', e.message); return; }
        throw e;
      });
    }
    validateEmail();
    if (!local) validatePassword(pw, false);
    st.org = false; st.pw = pw;
    return auth.login(st.email, pw).then(go, function (e) {
      if (e.code === 'UserNotConfirmedException') { mode('sah', e.message); return; }
      throw e;
    });
  }
  function doDaftar() {
    var f = st.f, pw = pwOf(f);
    if (st.tab === 'org') validateOrg();
    validateEmail();
    if (st.tab === 'org') {
      validatePassword(pw, true);
      need(pw === f.pw2.input.value, 'Kata laluan tidak sama.');
      st.org = true; st.pw = pw;
      return auth.signUpOrg(st.jenis, st.no, st.email, pw).then(function (res) {
        if (res.email) st.email = res.email;
        if (res.perluSah) return mode('sah', 'Kod pengesahan telah dihantar ke ' + st.email + '.');
        return auth.loginOrg(st.jenis, st.no, pw).then(go);
      });
    }
    st.org = false;
    if (local) return auth.login(st.email, '').then(go);
    validatePassword(pw, true);
    need(pw === f.pw2.input.value, 'Kata laluan tidak sama.');
    st.pw = pw;
    return auth.signUp(st.email, pw).then(function () { mode('sah', 'Kod pengesahan telah dihantar ke ' + st.email + '.'); });
  }
  function doSah() {
    var kod = st.f.kod.input.value.trim();
    validateEmail();
    need(kod, 'Masukkan kod pengesahan yang dihantar ke e-mel anda.');
    return auth.confirm(st.email, kod).then(function () {
      if (!st.pw) { st.tab = 'email'; return mode('masuk', 'E-mel disahkan. Sila log masuk.'); }
      return (st.org ? auth.loginOrg(st.jenis, st.no, st.pw) : auth.login(st.email, st.pw)).then(go);
    });
  }
  function doResend() {
    read(); setMsg('err', '');
    try { validateEmail(); } catch (e) { setMsg('err', e.message); return; }
    auth.resend(st.email).then(function () { setMsg('info', 'Kod baharu telah dihantar ke ' + st.email + '.'); }, function (e) { setMsg('err', e.message); });
  }
  function doLupa() {
    validateEmail();
    return auth.forgot(st.email).then(function () { mode('reset', 'Kod telah dihantar ke ' + st.email + '.'); });
  }
  function doReset() {
    var kod = st.f.kod.input.value.trim(), pw = pwOf(st.f);
    need(kod && pw, 'Isi kod dan kata laluan baharu.');
    validatePassword(pw, true);
    return auth.confirmForgot(st.email, kod, pw).then(function () { st.pw = ''; st.tab = 'email'; mode('masuk', 'Kata laluan telah ditukar. Sila log masuk.'); });
  }

  if (auth.signedIn()) { location.replace('/pemohon.html'); return; }
  P.config().then(function (c) {
    cfg = c; local = !!c.local;
    cfg.badanLogin = c.badanLogin || ['SSM', 'SKM', 'ROS', 'PBT', 'Pesuruhjaya Sukan'];
    try {
      var sk = JSON.parse(sessionStorage.getItem('semy_semak'));
      if (sk && cfg.badanLogin.indexOf(sk.badanPendaftaran) >= 0) st.jenis = sk.badanPendaftaran;
      if (sk && sk.badanPendaftaran === 'Tiada Pendaftaran Organisasi') st.tab = 'email';
    } catch (_e) { /* tiada semakan */ }
    draw();
  }).catch(function (e) { setMsg('err', 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
