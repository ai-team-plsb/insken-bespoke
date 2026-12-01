/*!
 * Prototype form mocks: the original login / register / forgot-password forms
 * post to the live WordPress backend. Here they are intercepted (capture phase,
 * before the original jQuery handlers) and simulated locally.
 */
(function () {
  'use strict';
  var FORMS = {
    // Prototype: no field checks on any form; anyone can log in, register or reset
    'login-form': { tanpaSemakan: true, ok: function () { location.href = '/semy-360/'; } },
    'register-form': { tanpaSemakan: true, ok: function () { location.href = '/log-masuk/?daftar=berjaya'; } },
    'forgot-form': {
      tanpaSemakan: true,
      ok: function (form) {
        var box = form.querySelector('.s360-proto-msg') || document.createElement('p');
        box.className = 's360-proto-msg';
        box.style.cssText = 'background:#E6F7F4;color:#04776A;padding:12px 16px;border-radius:8px;font-size:14px;margin-top:16px';
        box.textContent = 'Prototaip: pautan tetapan semula kata laluan telah "dihantar" ke emel berdaftar anda.';
        form.appendChild(box);
      }
    }
  };

  function validate(form) {
    var ok = true;
    form.querySelectorAll('.field-wrap').forEach(function (w) { w.classList.remove('sem-error'); });
    form.querySelectorAll('.field-error').forEach(function (e) { e.textContent = ''; });
    // Named fields only (the theme's nice-select adds a nameless search box and hides the real <select>)
    form.querySelectorAll('input[name]:not([type=hidden]):not([type=checkbox]), select[name]').forEach(function (el) {
      if (el.value.trim() !== '') return;
      if (el.tagName !== 'SELECT' && el.offsetParent === null) return;
      ok = false;
      var col = el.closest('.sem-column');
      var wrap = el.closest('.field-wrap');
      if (wrap) wrap.classList.add('sem-error');
      if (col) {
        var label = col.querySelector('label');
        var err = col.querySelector('.field-error');
        if (err) err.textContent = (el.tagName === 'SELECT' ? 'Sila Pilih ' : 'Sila Masukkan ') + (label ? label.textContent.trim() : '');
      }
    });
    return ok;
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.submit-btn');
    if (!btn) return;
    var form = btn.closest('form');
    if (!form || !FORMS[form.id]) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (FORMS[form.id].tanpaSemakan || validate(form)) FORMS[form.id].ok(form);
  }, true);

  document.addEventListener('submit', function (e) {
    if (FORMS[e.target.id]) e.preventDefault();
  }, true);

  // Hint on the login page that any details work
  function loginHint() {
    var btn = document.querySelector('form#login-form .submit-btn');
    if (!btn || document.querySelector('.s360-login-hint')) return;
    var hint = document.createElement('p');
    hint.className = 's360-login-hint';
    hint.style.cssText = 'background:#E6F7F4;color:#04776A;padding:10px 14px;border-radius:8px;font-size:13px;margin:12px 0 0;text-align:center';
    hint.textContent = 'Prototaip: tekan Log Masuk untuk masuk terus — tiada maklumat diperlukan.';
    btn.parentNode.insertBefore(hint, btn.nextSibling);
  }
  if (document.readyState !== 'loading') loginHint(); else document.addEventListener('DOMContentLoaded', loginHint);

  // "Tahniah! Akaun Telah Berjaya Didaftarkan." popup after mock registration
  if (/[?&]daftar=berjaya/.test(location.search)) {
    window.addEventListener('load', function () {
      var t = Array.prototype.filter.call(document.querySelectorAll('div,section'), function (el) {
        return /Tahniah!/.test(el.textContent) && el.children.length < 12 && /popup|modal/i.test(el.className);
      })[0];
      if (t) t.style.display = 'flex';
    });
  }
})();
