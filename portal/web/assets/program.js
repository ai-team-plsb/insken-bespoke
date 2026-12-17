/* Senarai Program SE, dari /data/program.json. */
(function () {
  'use strict';
  var P = window.Portal;
  fetch('/data/program.json', { cache: 'no-store' }).then(function (r) {
    if (!r.ok) throw new Error('x');
    return r.json();
  }).then(function (d) {
    if (d.nota) P.$('nota').textContent = d.nota;
    var box = P.$('list');
    (d.program || []).forEach(function (p) {
      box.appendChild(P.h('article', {}, P.h('h2', {}, p.nama), P.h('p', {}, p.huraian)));
    });
  }).catch(function () {
    var e = P.$('err'); e.textContent = 'Senarai program tidak dapat dimuatkan. Cuba lagi nanti.'; e.hidden = false;
  });
})();
