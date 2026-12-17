/* Dokumen Contoh: memaparkan /samples/index.json (CONTRACT bahagian 13). */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, $ = P.$;
  var TYPES = { 'application/pdf': 'PDF', 'image/png': 'PNG', 'image/jpeg': 'JPG' };

  // Laluan dari JSON hanya dibenarkan jika ia relatif dan tanpa "..": selebihnya diabaikan.
  function href(p) {
    if (typeof p !== 'string' || !p || p.charAt(0) === '/' || p.indexOf('..') >= 0 || p.indexOf('\\') >= 0 || /^[a-z][a-z0-9+.-]*:/i.test(p)) return null;
    return '/samples/' + p.split('/').map(encodeURIComponent).join('/');
  }
  function fileLink(f) {
    var u = href(f && f.path);
    if (!u) return null;
    var name = f.path.split('/').pop();
    var kind = TYPES[f.type] ? ' (' + TYPES[f.type] + ')' : '';
    return h('a', { href: u, download: name, rel: 'noopener' }, 'Muat turun ' + name + kind);
  }
  function showErr(msg) { var e = $('err'); e.textContent = msg; e.hidden = !msg; }

  // Senarai medan mengikut susunan konfigurasi dahulu, kemudian kunci lain.
  function valueList(values, fields) {
    var dl = h('dl', { class: 'sum' }), done = {};
    function row(f) { dl.appendChild(h('dt', {}, f.label)); dl.appendChild(h('dd', {}, P.fmtValue(f, values[f.key]))); done[f.key] = true; }
    fields.forEach(function (f) { if (f.key in values) row(f); });
    Object.keys(values).forEach(function (k) { if (!done[k]) row({ key: k, label: k, type: 'text' }); });
    return dl;
  }
  function drawSet(s, cfg) {
    var angka = s.angka || {}, panel = h('section', { class: 'panel', 'aria-labelledby': 'set-' + s.id });
    panel.appendChild(h('h2', { id: 'set-' + s.id }, s.nama || s.id));
    panel.appendChild(h('p', {}, h('span', { class: 'chip chip--status' }, 'Keputusan dijangka: ' + (s.jangkaan || '—'))));
    if (s.penerangan) panel.appendChild(h('p', {}, s.penerangan));
    panel.appendChild(h('h3', {}, 'Fail untuk dimuat naik'));
    var ul = h('ul', { class: 'files' });
    (s.fail || []).forEach(function (f) {
      var a = fileLink(f);
      if (a) ul.appendChild(h('li', {}, h('span', {}, f.label || f.slot || ''), a));
    });
    panel.appendChild(ul);
    panel.appendChild(h('h3', {}, 'Angka untuk ditaip'));
    if (angka.profil) { panel.appendChild(h('h4', {}, 'Profil')); panel.appendChild(valueList(angka.profil, cfg.profileFields)); }
    if (angka.kewangan) { panel.appendChild(h('h4', {}, 'Kewangan')); panel.appendChild(valueList(angka.kewangan, cfg.financialFields)); }
    return panel;
  }

  Promise.all([
    P.config().catch(function () { return {}; }),
    fetch('/samples/index.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('x');
      return r.json();
    })
  ]).then(function (res) {
    var cfg = { profileFields: res[0].profileFields || [], financialFields: res[0].financialFields || [] }, d = res[1];
    if (!d || !Array.isArray(d.sets)) throw new Error('x');
    if (d.catatan) $('nota').textContent = d.catatan;
    var box = $('sets');
    d.sets.forEach(function (s) { box.appendChild(drawSet(s, cfg)); });
    var lain = (d.lain || []).map(function (f) { var a = fileLink(f); return a ? h('li', {}, h('span', {}, f.label || ''), a) : null; }).filter(Boolean);
    if (lain.length) { lain.forEach(function (li) { $('lain-list').appendChild(li); }); $('lain').hidden = false; }
  }).catch(function () {
    showErr('Dokumen contoh tidak tersedia dalam persekitaran ini.');
  });
})();
