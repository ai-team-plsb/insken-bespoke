/*!
 * SEMY 2030 entry points on every page:
 *  - "SEMY 2030" item in the header menus (desktop + mobile)
 *  - "Semak Skor SEMY 2030" button next to the hero "Mohon Sekarang"
 *  - floating agent launcher (not on the SEMY 2030 page itself)
 *  - small "PROTOTAIP" corner badge (off: build.py adds a PROTOTAIP bar to every page)
 */
(function () {
  'use strict';
  var SHOW_BADGE = false; // the PROTOTAIP bar at the top of every page replaces the corner badge
  var BASE = window.SEMY_BASE || ''; // URL prefix, e.g. '/insken-bespoke' on GitHub Pages (set by build.py)
  var URL = BASE + '/semy-2030/';
  var LOGO = 'https://semy.com.my/wp-content/uploads/2022/10/favicon.png';
  var onAgentPage = /\/semy-(2030|360)\/?$/.test(location.pathname.replace(/index\.html$/, ''));

  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    // 1. Menu items
    document.querySelectorAll('ul.elementor-nav-menu, ul#menu-main-menu').forEach(function (ul) {
      if (ul.querySelector('.menu-item-semy360')) return;
      var sample = ul.querySelector('li > a');
      var li = document.createElement('li');
      li.className = 'menu-item menu-item-type-custom menu-item-semy360' + (onAgentPage ? ' current-menu-item' : '');
      var a = document.createElement('a');
      a.href = URL;
      a.className = sample ? sample.className.replace(/\belementor-item-anchor\b|\belementor-item-active\b/g, '').trim() : 'menu-link';
      if (onAgentPage && /elementor-item/.test(a.className)) a.className += ' elementor-item-active';
      a.textContent = 'SEMY 2030';
      li.appendChild(a);
      ul.appendChild(li);
    });

    // On the agent page the anchor links should point back to the homepage sections
    if (onAgentPage) {
      document.querySelectorAll('a[href^="/#"]').forEach(function (a) { a.classList.remove('elementor-item-active'); });
    }

    // 2. Hero button (homepage)
    var hero = document.querySelector('.elementor-element-cd9f682 .elementor-button-wrapper');
    if (hero && !hero.querySelector('.s360-hero-link')) {
      var b = document.createElement('a');
      b.className = 'elementor-button elementor-button-link elementor-size-sm s360-hero-link';
      b.href = URL;
      b.innerHTML = '<span class="elementor-button-content-wrapper"><span class="elementor-button-text">Semak Skor SEMY 2030</span></span>';
      hero.appendChild(b);
    }

    // 3. Prototype badge
    if (SHOW_BADGE) {
      var badge = document.createElement('div');
      badge.className = 's360-proto-badge';
      badge.textContent = 'PROTOTAIP';
      document.body.appendChild(badge);
    }

    // 4. Floating launcher
    if (onAgentPage) return;
    var wrap = document.createElement('div');
    wrap.className = 's360-launch';
    wrap.innerHTML =
      '<div class="s360-launch__panel" id="s360-launch-panel" role="dialog" aria-label="Ejen SEMY 2030" hidden>' +
        '<div class="s360-launch__head"><img src="' + LOGO + '" alt="" width="32" style="background:#fff;border-radius:50%;padding:4px">' +
        '<div><strong>Ejen SEMY 2030</strong><span>Penilaian kendiri penarafan</span></div>' +
        '<button type="button" aria-label="Tutup" data-close>&times;</button></div>' +
        '<div class="s360-launch__body" id="s360-launch-body">' +
          '<div class="s360-msg s360-msg--ejen">Salam! Saya boleh menilai organisasi anda terhadap kriteria Penarafan Perusahaan Sosial dan memberi skor serta cadangan penambahbaikan — sebelum anda memohon.</div>' +
          '<div class="s360-launch__opts">' +
            '<a class="is-primary" href="' + URL + '"><i class="fa-solid fa-play"></i>&nbsp; Mulakan penilaian SEMY 2030</a>' +
            '<button type="button" data-ask="apa">Apa itu SEMY 2030?</button>' +
            '<button type="button" data-ask="dokumen">Dokumen apa yang diperlukan?</button>' +
            '<button type="button" data-ask="tahap">Apakah tahap penarafan?</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="s360-launch__btn" aria-controls="s360-launch-panel" aria-expanded="false">' +
        '<img src="' + LOGO + '" alt=""><span>SEMY 2030<small>Semak skor penarafan anda</small></span></button>';
    document.body.appendChild(wrap);

    var panel = wrap.querySelector('.s360-launch__panel');
    var btn = wrap.querySelector('.s360-launch__btn');
    var body = wrap.querySelector('#s360-launch-body');
    function toggle(open) {
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    }
    btn.addEventListener('click', function () { toggle(panel.hidden); });
    wrap.querySelector('[data-close]').addEventListener('click', function () { toggle(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });

    var ANSWERS = {
      apa: ['Apa itu SEMY 2030?', 'SEMY 2030 ialah ejen penilaian kendiri. Anda muat naik dokumen, ejen mengekstrak profil dan data kewangan, menilai anda terhadap semua kriteria Aspiring SE, SE.B dan SE.Ac, lalu memberi skor, tahap yang disyorkan dan tindakan untuk meningkatkan skor. Keputusan ialah anggaran, bukan keputusan rasmi.'],
      dokumen: ['Dokumen apa yang diperlukan?', 'Salinan sijil pendaftaran organisasi; dokumen yang menyatakan tujuan penubuhan; Akaun Pengurusan; dan Akaun Beraudit Disatukan. Laporan pengukuran impak adalah pilihan tetapi menyokong permohonan SE.Ac.'],
      tahap: ['Apakah tahap penarafan?', 'Tunas Perusahaan Sosial (Aspiring SE) — 1 tahun, percuma; Perusahaan Sosial Asas (SE.B) — 3 tahun, RM0 (promosi, asal RM50); Perusahaan Sosial Diakreditasi (SE.Ac) — 5 tahun, RM300.']
    };
    wrap.querySelectorAll('[data-ask]').forEach(function (q) {
      q.addEventListener('click', function () {
        var a = ANSWERS[q.getAttribute('data-ask')];
        var opts = body.querySelector('.s360-launch__opts');
        var u = document.createElement('div'); u.className = 's360-msg s360-msg--pengguna'; u.textContent = a[0];
        var r = document.createElement('div'); r.className = 's360-msg s360-msg--ejen'; r.textContent = a[1];
        body.insertBefore(u, opts); body.insertBefore(r, opts);
        q.remove();
      });
    });
  });
})();
