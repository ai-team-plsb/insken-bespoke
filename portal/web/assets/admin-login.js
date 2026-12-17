/* Log masuk staf: Cognito (atau mod setempat) + semakan kumpulan staf melalui GET /api/admin/applications. */
(function () {
  'use strict';
  var P = window.Portal, $ = P.$;
  var auth = P.Auth.create('staf');
  var MSG_KEY = 'semy.staf.msg', NOT_STAF = 'Akaun ini bukan akaun staf.';
  var cfg = null;

  function setErr(box, msg) { box.textContent = msg || ''; box.hidden = !msg; }
  function check() { return P.request('GET', '/api/admin/applications', undefined, auth); }
  function notStaf(e) {
    if (e.status === 403) { auth.logout(); setErr($('login-msg'), NOT_STAF); return true; }
    return false;
  }

  function onLogin(ev) {
    ev.preventDefault();
    var email = $('st-email').value.trim(), pw = $('st-pw').value, btn = $('st-go');
    if (!email || (!cfg.local && !pw)) { setErr($('login-msg'), 'Isi e-mel dan kata laluan.'); return; }
    btn.disabled = true; setErr($('login-msg'), '');
    auth.login(email, pw).then(check).then(function () {
      $('st-pw').value = '';
      location.href = '/admin.html';
    }).catch(function (e) { if (!notStaf(e)) setErr($('login-msg'), e.message); })
      .then(function () { btn.disabled = false; });
  }

  P.config().then(function (c) {
    cfg = c;
    $('pw-wrap').hidden = !!c.local; $('local-note').hidden = !c.local;
    $('login-form').addEventListener('submit', onLogin);
    $('st-lihat').addEventListener('click', function () {
      var f = $('st-pw'), show = f.type === 'password';
      f.type = show ? 'text' : 'password';
      this.textContent = show ? 'Sembunyi' : 'Tunjuk';
      this.setAttribute('aria-label', show ? 'Sembunyikan kata laluan' : 'Tunjuk kata laluan');
      this.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
    var flash = sessionStorage.getItem(MSG_KEY);
    if (flash) { sessionStorage.removeItem(MSG_KEY); setErr($('login-msg'), flash); }
    if (auth.signedIn()) {
      check().then(function () { location.replace('/admin.html'); })
        .catch(function (e) { notStaf(e); });
    }
    $('st-email').focus();
  }).catch(function (e) { setErr($('load-err'), 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
