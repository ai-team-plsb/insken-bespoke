/* Laman utama: semak kelayakan (POST /api/check), senarai program, tentang SE. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$, clear = P.clear;
  var auth = P.Auth.create('pemohon');
  var CHECK_DOCS = ['sijil', 'tujuan', 'akaun_pengurusan'];
  var MATLAMAT = ['Penyertaan sosial yang inklusif', 'Pendidikan untuk semua', 'Kesaksamaan sosial', 'Melindungi mangsa keganasan', 'Perumahan mampu milik', 'Jaminan makanan', 'Penjagaan kesihatan untuk semua', 'Pemeliharaan budaya dan warisan', 'Akses kepada air bersih dan sanitasi', 'Pemeliharaan alam sekitar', 'Tindakan iklim'];
  var cfg = null, files = {}, slotState = null, docs = [], form = null, last = null;

  function showErr(id, msg) { var b = $(id); b.textContent = msg || ''; b.hidden = !msg; }
  function fill(ul, items) { clear(ul); items.forEach(function (t) { ul.appendChild(h('li', {}, t)); }); }

  /* ---------------------------------------------------------------- semak */
  function applyApplicantNav() {
    if (!auth.signedIn()) return;
    $('nav-login').textContent = 'Permohonan Saya'; $('nav-login').setAttribute('href', '/pemohon.html#saya');
    ['nav-mohon', 'hero-mohon', 'btn-mohon'].forEach(function (id) { $(id).setAttribute('href', '/pemohon.html'); });
  }
  function initSemak() {
    var saved = (function () { try { return JSON.parse(sessionStorage.getItem('semy_semak')) || {}; } catch (_e) { return {}; } })();
    var cf = cfg.checkFields;
    var fields = P.fieldsOf(cfg.profileFields, cf.profil).concat(P.fieldsOf(cfg.financialFields, cf.kewangan));
    form = P.renderForm($('semak-fields'), fields, saved, 'sk', 'pill');
    docs = cfg.docSlots.filter(function (s) { return CHECK_DOCS.indexOf(s.id) >= 0; });
    $('semak-doc-sub').textContent = 'PDF, JPG atau PNG, maksimum ' + P.bytes(cfg.upload.maxBytes);
    slotState = P.renderSlots($('semak-slots'), docs, files, cfg.upload, 'sk-doc', function () { if (last) drawResult(); });
    $('f-semak').addEventListener('submit', function (ev) {
      ev.preventDefault();
      showErr('semak-err', '');
      if (!form.validate()) return;
      var all = form.get(), btn = $('btn-semak');
      btn.disabled = true; btn.textContent = 'Menyemak...';
      P.request('POST', '/api/check', { profil: P.pick(all, cf.profil), kewangan: P.pick(all, cf.kewangan) })
        .then(function (res) {
          sessionStorage.setItem('semy_semak', JSON.stringify(all));
          last = res; drawResult();
          $('hasil').hidden = false;
          $('hasil-h').scrollIntoView({ behavior: 'smooth' });
          $('hasil-h').focus({ preventScroll: true });
        })
        .catch(function (e) { showErr('semak-err', e.message); $('semak-err').scrollIntoView({ block: 'center' }); })
        .then(function () { btn.disabled = false; btn.textContent = 'Semak'; });
    });
    $('btn-ulang').addEventListener('click', function () { $('semak').scrollIntoView({ behavior: 'smooth' }); });
  }
  function drawResult() {
    var box = clear($('hasil-kad'));
    box.appendChild(P.resultCard(last));
    box.appendChild(P.docCard(docs, files, slotState.problems));
    $('btn-mohon').textContent = last.sesuai && last.tahap ? 'Log masuk dan mohon ' + last.tahap.ringkas : 'Log masuk dan mohon';
    if (auth.signedIn()) $('btn-mohon').textContent = 'Teruskan permohonan';
  }

  /* ---------------------------------------------------------------- program */
  function initProgram() {
    var PG = [], lim = 9;
    function draw() {
      var j = $('p-jenis').value, q = $('p-cari').value.trim().toLowerCase();
      var l = PG.filter(function (p) { return (!j || p.jenis === j) && (!q || ((p.tajuk || '') + ' ' + (p.lokasi || '')).toLowerCase().indexOf(q) >= 0); });
      var box = clear($('p-list'));
      l.slice(0, lim).forEach(function (p) {
        var ok = typeof p.pautan === 'string' && /^https:\/\//.test(p.pautan);
        box.appendChild(h('article', { class: 'prog' },
          h('span', { class: 'k' }, p.jenis || 'Program'),
          h('h4', {}, p.tajuk),
          h('div', { class: 'meta' }, 'Lokasi: ' + (p.lokasi || '-') + ' \u00B7 ' + P.tarikh(p.tarikh) + (p.penuh ? ' \u00B7 ' : ''), p.penuh ? h('span', { class: 'pill no' }, 'Kelas penuh') : null),
          h('p', {}, p.ringkas || ''),
          ok ? h('a', { href: p.pautan, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Maklumat lanjut: ' + p.tajuk + ' (tab baharu)' }, 'Maklumat lanjut \u2192') : null));
      });
      if (!l.length) box.appendChild(h('p', { class: 'empty' }, 'Tiada program dijumpai.'));
      $('p-more').hidden = l.length <= lim;
      $('p-more').textContent = 'Lihat lagi (' + (l.length - lim) + ')';
    }
    $('p-jenis').addEventListener('change', function () { lim = 9; draw(); });
    $('p-cari').addEventListener('input', function () { lim = 9; draw(); });
    $('p-more').addEventListener('click', function () { lim += 9; draw(); });
    fetch('/data/program.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('x');
      return r.json();
    }).then(function (d) {
      PG = d.program || [];
      PG.map(function (p) { return p.jenis; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; })
        .forEach(function (jn) { $('p-jenis').appendChild(h('option', { value: jn }, jn)); });
      if (d.nota) $('p-nota').textContent = d.nota;
      $('st-prog').textContent = PG.length;
      draw();
    }).catch(function () {
      $('p-more').hidden = true;
      showErr('p-err', 'Senarai program tidak dapat dimuatkan. Cuba lagi nanti.');
    });
  }

  /* ---------------------------------------------------------------- tentang */
  function initTentang() {
    fill($('l-matlamat'), MATLAMAT);
    var sasar = cfg.profileFields.filter(function (f) { return f.key === 'kumpulanSasar'; })[0];
    fill($('l-sasar'), sasar ? sasar.options || [] : []);
    fill($('l-tahap'), (cfg.tiers || []).map(function (t) { return h('span', {}, h('b', {}, t.ringkas), ': sah ' + t.sah + ', ' + t.yuran); }));
  }

  initProgram();
  P.config().then(function (c) {
    cfg = c;
    applyApplicantNav();
    if (c.env === 'test') { $('hint-contoh').hidden = false; $('foot-contoh').hidden = false; }
    initSemak(); initTentang();
  }).catch(function (e) { showErr('semak-err', 'Laman tidak dapat dimuatkan. ' + e.message); });
})();
