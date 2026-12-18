/* Bahagian bersama untuk laman pemohon: borang medan dari /api/config, slot dokumen, kad keputusan.
   Semua teks pemohon masuk sebagai nod teks (P.h): tiada innerHTML. */
(function () {
  'use strict';
  var P = window.Portal, h = P.h, clear = P.clear;

  P.pick = function (obj, keys) { var o = {}; keys.forEach(function (k) { if (k in obj) o[k] = obj[k]; }); return o; };
  P.fieldsOf = function (list, keys) {
    return keys.map(function (k) { return list.filter(function (f) { return f.key === k; })[0]; }).filter(Boolean);
  };

  // renderForm(bekas, senaraiMedan, nilai, awalan, gaya) -> { get(), validate(), lock() }
  // gaya: 'pill' (laman utama, kelas .field) atau 'row' (borang pemohon, kelas .rowf).
  // extBadan (pilihan): fungsi yang beri badanPendaftaran bila medan itu berada dalam borang lain.
  P.renderForm = function (box, fields, values, pre, gaya, extBadan) {
    clear(box);
    var rows = [];
    function badan() {
      if (extBadan) return extBadan();
      var r = rows.filter(function (x) { return x.f.key === 'badanPendaftaran'; })[0];
      return r ? r.read() : null;
    }
    function visible(f) { return !f.koperasiSahaja || badan() === 'SKM'; }
    fields.forEach(function (f) {
      var id = pre + '-' + f.key, errId = id + '-err', v = values ? values[f.key] : undefined;
      var wide = f.type === 'textarea' || f.type === 'multi';
      var star = h('span', { class: 'req', 'aria-hidden': 'true' }, ' *');
      var err = h('p', { class: 'err', id: errId, hidden: true });
      var label, ctl, read, focusEl, group = false;
      if (f.type === 'multi') {
        group = true;
        var opts = h('div', { class: 'opts' });
        var boxes = (f.options || []).map(function (o, i) {
          var cb = h('input', { type: 'checkbox', id: id + '-' + i, value: o, 'aria-describedby': errId });
          if (Array.isArray(v) && v.indexOf(o) >= 0) cb.checked = true;
          opts.appendChild(h('label', { class: 'opt', for: id + '-' + i }, cb, o));
          return cb;
        });
        ctl = opts; focusEl = boxes[0];
        read = function () { return boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }); };
      } else if (f.type === 'bool') {
        group = true;
        var ya = h('input', { type: 'radio', name: id, id: id + '-ya', value: 'true', 'aria-describedby': errId });
        var tidak = h('input', { type: 'radio', name: id, id: id + '-tidak', value: 'false', 'aria-describedby': errId });
        if (v === true) ya.checked = true;
        if (v === false) tidak.checked = true;
        ctl = h('div', { class: 'opts' }, h('label', { class: 'opt', for: id + '-ya' }, ya, 'Ya'), h('label', { class: 'opt', for: id + '-tidak' }, tidak, 'Tidak'));
        focusEl = ya;
        read = function () { return ya.checked ? true : tidak.checked ? false : null; };
      } else {
        var c;
        if (f.type === 'select') {
          c = h('select', { id: id }, h('option', { value: '' }, '- Pilih -'));
          (f.options || []).forEach(function (o) { c.appendChild(h('option', { value: o }, o)); });
          c.value = v || '';
        } else if (f.type === 'textarea') {
          c = h('textarea', { id: id, rows: 4 }); c.value = v || '';
        } else if (f.type === 'date') {
          c = h('input', { type: 'date', id: id }); c.value = v || '';
        } else if (f.type === 'money' || f.type === 'pct') {
          c = h('input', { type: 'number', id: id, inputmode: 'decimal', step: 'any', min: 0, max: f.type === 'pct' ? 100 : null });
          c.value = v === null || v === undefined ? '' : v;
        } else {
          c = h('input', { type: 'text', id: id }); c.value = v || '';
        }
        c.setAttribute('aria-describedby', errId);
        if (f.type === 'money') ctl = h('div', { class: 'affix' }, h('span', { 'aria-hidden': 'true' }, 'RM'), c);
        else if (f.type === 'pct') ctl = h('div', { class: 'affix' }, c, h('span', { 'aria-hidden': 'true' }, '%'));
        else ctl = c;
        focusEl = c;
        read = function () {
          var s = c.value.trim();
          if (f.type === 'money' || f.type === 'pct') return s === '' ? null : Number(s);
          return s === '' ? null : s;
        };
      }
      label = group ? h('span', { class: 'lbl', id: id + '-l' }, f.label, star) : h('label', { for: id }, f.label, star);
      var wrap;
      if (gaya === 'row') {
        wrap = h('div', { class: 'rowf' + (wide ? ' wide' : '') }, label, h('span', { class: 'c', 'aria-hidden': 'true' }, ':'), h('div', {}, ctl, err));
      } else {
        wrap = h('div', { class: 'field' + (wide ? ' wide' : '') }, label, ctl, err);
      }
      if (group) { wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-labelledby', id + '-l'); }
      box.appendChild(wrap);
      var row = { f: f, wrap: wrap, err: err, focusEl: focusEl, read: read, label: f.label };
      rows.push(row);
      // An error goes away as soon as the field is changed; the next submit checks again.
      function fixed() { if (wrap.classList.contains('has-error')) setErr(row, ''); }
      wrap.addEventListener('input', fixed); wrap.addEventListener('change', fixed);
    });
    function setErr(r, msg) {
      r.err.hidden = !msg; r.err.textContent = msg;
      r.wrap.classList.toggle('has-error', !!msg);
      [].forEach.call(r.wrap.querySelectorAll('input,select,textarea'), function (el) { el.setAttribute('aria-invalid', msg ? 'true' : 'false'); });
      var link = summary && summary.querySelector('[data-for="' + r.focusEl.id + '"]');
      if (!msg && link) { link.parentNode.remove(); if (!summary.querySelector('li')) summary.hidden = true; }
    }
    // Error summary above the form: one link per field, focused after a failed submit.
    var summary = h('div', { class: 'err-sum', id: pre + '-sum', role: 'alert', tabindex: '-1', hidden: true });
    var old = document.getElementById(pre + '-sum');
    if (old) old.remove();
    if (box.parentNode) box.parentNode.insertBefore(summary, box);
    function sync() { rows.forEach(function (r) { r.wrap.hidden = !visible(r.f); }); }
    box.addEventListener('change', sync);
    sync();

    return {
      sync: sync,
      get: function () {
        var o = {};
        rows.forEach(function (r) { if (visible(r.f)) o[r.f.key] = r.read(); });
        return o;
      },
      validate: function () {
        var first = null, bad = [], tiada = badan() === 'Tiada Pendaftaran Organisasi';
        rows.forEach(function (r) {
          var msg = '';
          if (visible(r.f)) {
            var val = r.read(), f = r.f;
            var kosong = val === null || (Array.isArray(val) && !val.length);
            var pilihan = f.key === 'noPendaftaran' || f.key === 'noDalamAkaun';
            if (kosong && !(tiada && pilihan)) msg = f.type === 'select' || f.type === 'bool' || f.type === 'multi' ? 'Sila pilih.' : 'Ruangan ini wajib diisi.';
            else if (!kosong && f.type === 'money' && (isNaN(val) || val < 0)) msg = 'Masukkan jumlah RM yang sah (0 atau lebih).';
            else if (!kosong && f.type === 'pct' && (isNaN(val) || val < 0 || val > 100)) msg = 'Masukkan nilai antara 0 hingga 100.';
          }
          setErr(r, msg);
          if (msg) bad.push(r);
          if (msg && !first) first = r.focusEl;
        });
        clear(summary);
        summary.hidden = !bad.length;
        if (bad.length) {
          summary.appendChild(h('p', {}, h('strong', {}, 'Sila betulkan ' + bad.length + ' ruangan:')));
          summary.appendChild(h('ul', {}, bad.map(function (r) {
            return h('li', {}, h('a', { href: '#' + r.focusEl.id, 'data-for': r.focusEl.id, onclick: function (e) { e.preventDefault(); r.focusEl.focus(); } }, r.label));
          })));
          summary.focus();
        }
        return !first;
      },
      lock: function () { [].forEach.call(box.querySelectorAll('input,select,textarea'), function (el) { el.disabled = true; }); }
    };
  };

  // renderSlots(bekas, slot[], files, upload, awalan, onChange) -> { problems }
  // files[slot.id] hanya diisi jika fail lulus semakan jenis dan saiz. Fail kekal dalam memori.
  P.renderSlots = function (box, slots, files, upload, pre, onChange) {
    clear(box);
    var problems = {}, warns = {};
    slots.forEach(function (s) {
      var id = pre + '-' + s.id, errId = id + '-err', stId = id + '-st';
      var st = h('div', { class: 'st', id: stId }, 'Belum dipilih');
      var err = h('p', { class: 'err', id: errId, hidden: true });
      var inp = h('input', { type: 'file', id: id, accept: upload.types.join(','), 'aria-label': 'Pilih fail: ' + s.label, 'aria-describedby': stId + ' ' + errId });
      var txt = document.createTextNode('Pilih fail');
      var pick = h('label', { class: 'btn line sm pick', for: id }, txt, inp);
      var warn = h('p', { class: 'warn', id: id + '-warn', role: 'status', hidden: true });
      warns[s.id] = warn;
      var el = h('div', { class: 'slot', 'data-slot': s.id },
        h('div', { class: 'ico', 'aria-hidden': 'true' }, '📄'),
        h('div', {}, h('div', { class: 'nm' }, s.label + ' ', h('span', { class: 'tag' + (s.wajib ? ' req' : '') }, s.wajib ? '(wajib)' : '(jika ada)')), st, warn),
        pick, err);
      function show() {
        var f = files[s.id], ok = !!f;
        st.textContent = ok ? f.name + ' · ' + P.bytes(f.size) : 'Belum dipilih';
        txt.nodeValue = ok ? 'Tukar' : 'Pilih fail';
        inp.setAttribute('aria-label', (ok ? 'Tukar fail: ' : 'Pilih fail: ') + s.label);
        el.classList.toggle('ok', ok);
        el.querySelector('.ico').textContent = ok ? '✓' : '📄';
      }
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0], msg = '';
        if (f && upload.types.indexOf(f.type) < 0) msg = f.name + ': jenis fail tidak diterima (PDF, JPG, PNG sahaja).';
        else if (f && f.size > upload.maxBytes) msg = f.name + ': melebihi ' + P.bytes(upload.maxBytes) + '.';
        else if (f && f.size === 0) msg = f.name + ': fail kosong.';
        err.hidden = !msg; err.textContent = msg;
        if (msg) problems[s.id] = msg; else delete problems[s.id];
        if (f && !msg) files[s.id] = f; else { delete files[s.id]; inp.value = ''; }
        warn.hidden = true; el.classList.remove('slot--semak', 'slot--flash');
        show();
        if (onChange) onChange(s.id);
      });
      show(); // a file chosen elsewhere (auto-fill) is shown as already picked
      box.appendChild(el);
    });
    // warn(slot, teks, ai): a note under the slot (empty text hides it). ai: the AI document check flagged it.
    return { problems: problems, warn: function (id, t, ai) {
      var w = warns[id]; if (!w) return;
      clear(w); if (ai && t) w.appendChild(P.aiIcon()); if (t) w.appendChild(document.createTextNode(t));
      w.hidden = !t;
      w.parentNode.parentNode.classList.toggle('slot--semak', !!(ai && t));
    } };
  };

  function ckItem(cls, mark, main, small) {
    return h('li', {}, h('span', { class: cls, 'aria-hidden': 'true' }, mark), h('div', {}, main, h('small', { class: 'st-txt' }, small)));
  }

  // Kad keputusan semakan kelayakan, dari jawapan POST /api/check.
  P.resultCard = function (r) {
    var ok = !!r.sesuai, t = r.tahap;
    var card = h('div', { class: 'result ' + (ok ? 'ok' : 'no'), id: 'kad-kelayakan' },
      h('span', { class: 'tag' }, 'Keputusan 1 · Kelayakan'),
      h('h4', { id: 'kad-tajuk' }, ok && t ? 'Layak: ' + t.ringkas : 'Belum layak'));
    if (ok && t) card.appendChild(h('p', { id: 'kad-tahap', class: 'kad-ayat' }, 'Anda layak ' + t.ringkas + ' (' + t.nama + '). Tempoh sah ' + t.sah + ', yuran ' + t.yuran + '.'));
    if (r.sebab) card.appendChild(h('p', { class: 'sebab', id: 'kad-sebab' }, r.sebab));
    if (r.semua && r.semua.length) {
      var pills = h('div', { class: 'pills', id: 'kad-pill' });
      r.semua.forEach(function (s) { pills.appendChild(h('span', { class: 'pill ' + (s.layak ? 'ok' : 'g'), 'data-tahap': s.id }, s.ringkas + (s.layak ? ' ✓' : ''))); });
      card.appendChild(pills);
    }
    // Warnings stay as their own notes; the information notes become one short list.
    var info = (r.bendera || []).filter(function (b) { return b.tahap !== 'amaran'; });
    (r.bendera || []).forEach(function (b) { if (b.tahap === 'amaran') card.appendChild(h('div', { class: 'note' }, b.teks)); });
    if (info.length) {
      card.appendChild(h('div', { class: 'note info kad-naik' }, h('strong', {}, ok ? 'Untuk naik tahap' : 'Catatan'),
        h('ul', {}, info.map(function (b) { return h('li', {}, b.teks); }))));
    }
    // The rule-by-rule detail is there for whoever wants it, folded by default.
    if (r.kriteria && r.kriteria.length) {
      var ul = h('ul', { class: 'ck', id: 'kad-kriteria' });
      r.kriteria.forEach(function (k) {
        var lulus = k.status === 'LULUS', gagal = k.status === 'GAGAL';
        ul.appendChild(ckItem(lulus ? 'y' : gagal ? 'x' : 'q', lulus ? '✓' : gagal ? '✗' : '?', [h('span', { class: 'lbl-id' }, k.id + ' '), k.label], k.status));
      });
      card.appendChild(h('details', { class: 'kad-butiran' }, h('summary', {}, 'Lihat butiran semakan (' + r.kriteria.length + ' kriteria)'), ul));
    }
    return card;
  };

  // Kad semakan dokumen: jenis, saiz, ada atau tiada. Tiada bacaan isi dokumen.
  P.docCard = function (slots, files, problems) {
    var n = 0, list = h('ul', { class: 'ck' });
    slots.forEach(function (s) {
      var f = files[s.id], bad = problems && problems[s.id];
      if (f) n++;
      list.appendChild(ckItem(f ? 'y' : 'x', f ? '✓' : '✗', s.label, f ? f.name + ' (' + P.bytes(f.size) + ')' : bad || 'Belum dimuat naik'));
    });
    var lengkap = n === slots.length;
    return h('div', { class: 'result ' + (lengkap ? 'ok' : 'no'), id: 'kad-dokumen' },
      h('span', { class: 'tag' }, 'Keputusan 2 · Dokumen'),
      h('h4', { id: 'kad-dok-tajuk' }, lengkap ? 'Dokumen lengkap' : 'Dokumen belum lengkap'),
      h('div', { id: 'kad-dok-kira' }, n + ' daripada ' + slots.length + ' dokumen diterima.'), list);
  };
})();
