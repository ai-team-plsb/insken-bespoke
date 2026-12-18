/* Pembantu bersama: DOM selamat, format, panggilan API. Tiada innerHTML: semua teks guna textContent. */
(function () {
  'use strict';
  var P = (window.Portal = window.Portal || {});

  // h('div', {class:'x', onclick:fn, hidden:true}, 'teks', childNode, ...) - teks sentiasa nod teks.
  P.h = function (tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'style') return; // CSP: tiada atribut style; guna kelas CSS atau e.style.x selepas dicipta
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
    for (var i = 2; i < arguments.length; i++) P.add(e, arguments[i]);
    return e;
  };
  P.add = function (parent, kid) {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { P.add(parent, k); }); return; }
    parent.appendChild(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
  };
  P.clear = function (e) { while (e.firstChild) e.removeChild(e.firstChild); return e; };
  P.$ = function (id) { return document.getElementById(id); };

  var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  P.tarikh = function (v) {
    if (!v) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
    if (isNaN(d.getTime())) return '—';
    return d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
  };
  P.num = function (n) {
    var s = (Math.round(Number(n) * 100) / 100).toString().split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return s.join('.');
  };
  P.rm = function (n) { return n === null || n === undefined || n === '' || isNaN(Number(n)) ? '—' : 'RM ' + P.num(n); };
  P.pct = function (n) { return n === null || n === undefined || n === '' || isNaN(Number(n)) ? '—' : P.num(n) + '%'; };
  P.fmtValue = function (f, v) {
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return '—';
    if (f.type === 'money') return P.rm(v);
    if (f.type === 'pct') return P.pct(v);
    if (f.type === 'bool') return v === true || v === 'true' ? 'Ya' : 'Tidak';
    if (f.type === 'date') return P.tarikh(v);
    if (f.type === 'multi') return [].concat(v).join(', ');
    return String(v);
  };
  P.bytes = function (n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  P.STATUS_BM = { DRAF: 'Draf', DIHANTAR: 'Dihantar', SARINGAN_BERJALAN: 'Saringan berjalan', DISARING: 'Disaring', PERLU_PEMBETULAN: 'Perlu pembetulan', DISAHKAN: 'Disahkan' };
  // What each status means for the applicant, and what happens next.
  P.STATUS_HELP = {
    DRAF: 'Belum dihantar. Lengkapkan dan hantar borang anda.',
    DIHANTAR: 'Diterima. INSKEN akan menyaring permohonan anda.',
    SARINGAN_BERJALAN: 'INSKEN sedang menyaring permohonan anda.',
    DISARING: 'Saringan selesai. Pegawai INSKEN sedang membuat keputusan.',
    PERLU_PEMBETULAN: 'Lihat catatan pegawai, betulkan dan hantar semula.',
    DISAHKAN: 'Keputusan telah dibuat. Lihat butiran untuk maklumat lanjut.'
  };
  // Sparkle icon that marks an AI check; the hidden text names it for screen readers.
  P.aiIcon = function () {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ai-ico'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    p.setAttribute('d', 'M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z');
    svg.appendChild(p);
    return P.h('span', { class: 'ai-mark' }, svg, P.h('span', { class: 'sr-only' }, 'Semakan AI: '));
  };
  /* ---- Patterns borrowed from shadcn/ui, rebuilt without inline style (CSP). */

  // Toast: a short note after an action. One live region; hides after 4 s, not while hovered or focused.
  P.toast = function (text, kind) {
    var box = P.$('toasts');
    if (!box) { box = P.h('div', { id: 'toasts', class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(box); }
    var t = P.h('div', { class: 'toast toast--' + (kind || 'ok') }, P.h('p', {}, text));
    var timer = null;
    function gone() { if (t.isConnected) t.remove(); }
    function arm() { clearTimeout(timer); timer = setTimeout(gone, 4000); }
    t.appendChild(P.h('button', { type: 'button', class: 'toast__x', 'aria-label': 'Tutup notis', onclick: gone }, '\u00D7'));
    ['mouseenter', 'focusin'].forEach(function (e) { t.addEventListener(e, function () { clearTimeout(timer); }); });
    ['mouseleave', 'focusout'].forEach(function (e) { t.addEventListener(e, arm); });
    box.appendChild(t); arm();
    return t;
  };

  // Confirm dialog on the native <dialog> (focus trap, Esc, backdrop). Resolves true for the OK button only.
  P.confirm = function (o) {
    return new Promise(function (resolve) {
      var d = P.h('dialog', { class: 'dlg', 'aria-labelledby': 'dlg-t', 'aria-describedby': 'dlg-x' });
      var no = P.h('button', { type: 'button', class: 'btn line', id: 'dlg-no' }, o.cancel || 'Batal');
      var yes = P.h('button', { type: 'button', class: 'btn', id: 'dlg-ok' }, o.ok || 'Teruskan');
      d.appendChild(P.h('h2', { class: 'dlg__t', id: 'dlg-t' }, o.title));
      d.appendChild(P.h('p', { class: 'dlg__x', id: 'dlg-x' }, o.text));
      d.appendChild(P.h('div', { class: 'dlg__act' }, no, yes));
      var answer = false;
      no.addEventListener('click', function () { d.close(); });
      yes.addEventListener('click', function () { answer = true; d.close(); });
      d.addEventListener('close', function () { d.remove(); resolve(answer); });
      d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); // click on the backdrop
      document.body.appendChild(d);
      d.showModal(); no.focus();
    });
  };

  // Skeleton: grey placeholder lines while something loads. kind 'rows' = table rows of `cols` cells.
  P.skeleton = function (n, kind, cols) {
    var out = [];
    for (var i = 0; i < n; i++) {
      if (kind === 'rows') {
        var tr = P.h('tr', { class: 'skel-row', 'aria-hidden': 'true' });
        for (var c = 0; c < (cols || 4); c++) tr.appendChild(P.h('td', {}, P.h('span', { class: 'skel' })));
        out.push(tr);
      } else out.push(P.h('span', { class: 'skel skel--line', 'aria-hidden': 'true' }));
    }
    return kind === 'rows' ? out : P.h('div', { class: 'skel-block', role: 'status', 'aria-label': 'Memuatkan' }, out);
  };

  // Empty state inside an existing element: title, one line, optional action button.
  P.empty = function (el, o) {
    P.clear(el).classList.add('empty-st');
    el.appendChild(P.h('p', { class: 'empty-st__t' }, o.title));
    if (o.text) el.appendChild(P.h('p', { class: 'empty-st__x' }, o.text));
    if (o.action) el.appendChild(P.h('button', { type: 'button', class: 'btn line sm', id: o.actionId || null, onclick: o.onAction }, o.action));
    return el;
  };

  // Busy state for a long action: spinner and disabled while the promise runs.
  P.busy = function (btn, on) { btn.disabled = !!on; if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy'); };

  P.chipClass = function (s) { return s === 'LULUS' ? 'chip--LULUS' : s === 'GAGAL' ? 'chip--GAGAL' : s === 'T/B' ? 'chip--TB' : 'chip--TIADA'; };

  var cfgPromise = null;
  P.config = function () {
    if (!cfgPromise) {
      cfgPromise = P.request('GET', '/api/config').catch(function (e) { cfgPromise = null; throw e; });
    }
    return cfgPromise;
  };

  // Bar persekitaran (CONTRACT 12): halaman dihantar dengan teks poc; bertukar selepas /api/config menjawab.
  var BAR_TEST = 'PERSEKITARAN UJIAN - data rekaan sahaja. Jangan muat naik dokumen sebenar.';
  P.applyEnv = function (c) {
    if (!c || c.env !== 'test') return;
    var bar = document.querySelector('.pocbar'), nav = P.$('nav-contoh');
    if (bar) { bar.textContent = BAR_TEST; bar.classList.add('pocbar--test'); }
    if (nav) nav.hidden = false;
  };

  // request(method, path, body, auth) -> JSON. auth = objek Auth (pilihan). Ralat: Error dengan .status.
  P.request = function (method, path, body, auth) {
    function once() {
      var headers = {};
      if (body !== undefined && body !== null) headers['Content-Type'] = 'application/json';
      if (auth && auth.token()) headers.Authorization = 'Bearer ' + auth.token();
      return fetch(path, { method: method, headers: headers, body: body !== undefined && body !== null ? JSON.stringify(body) : undefined, cache: 'no-store' });
    }
    function fail(msg, status) { var e = new Error(msg); e.status = status; return e; }
    function net() { throw fail('Tidak dapat menghubungi pelayan. Semak sambungan internet dan cuba lagi.', 0); }
    function parse(r) {
      return r.text().then(function (t) {
        var j;
        try { j = t ? JSON.parse(t) : {}; } catch (_e) { j = null; }
        if (r.ok) return j || {};
        var msg = j && j.error ? j.error : 'Ralat pelayan (' + r.status + '). Cuba lagi.';
        var err = fail(msg, r.status);
        if (j && j.code) err.code = j.code;
        throw err;
      });
    }
    return once().catch(net).then(function (r) {
      if (r.status === 401 && auth && auth.token()) {
        return auth.refresh().then(function () { return once().catch(net); }, function () {
          auth.logout();
          if (auth.onLost) auth.onLost();
          throw fail('Sesi tamat. Sila log masuk semula.', 401);
        }).then(parse);
      }
      return parse(r);
    });
  };

  // Menu mudah alih (butang .burger buka/tutup .menu).
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.burger');
    if (!b) return;
    var m = document.querySelector('.menu');
    if (m) b.setAttribute('aria-expanded', m.classList.toggle('open') ? 'true' : 'false');
  });

  P.config().then(P.applyEnv, function () {});
})();
