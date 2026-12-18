/* Dashboard staf sahaja. Sembang Quick dan ringkasan setempat tidak berkongsi sejarah. */
(function () {
  'use strict';
  var P = window.Portal, $ = P.$;
  P.dashboardChat = function (admin) {
    var panel = $('chat-panel'), open = $('chat-open'), input = $('chat-input'), log = $('chat-log');
    var generation = 0, loaded = false, timer, context, summary;

    function reset() {
      generation++;
      clearTimeout(timer);
      loaded = false;
      summary = null;
      input.value = '';
      P.clear(log);
      P.clear($('chat-embed'));
      $('chat-basic').hidden = $('chat-embed').hidden = $('chat-retry').hidden = true;
      $('chat-status').textContent = '';
      $('chat-mode').textContent = 'Dashboard';
    }
    function minimise() {
      panel.hidden = true;
      open.hidden = false;
      open.setAttribute('aria-expanded', 'false');
      if (!$('chat').hidden) open.focus();
    }
    function fail(id) {
      if (generation !== id) return;
      reset();
      $('chat-status').textContent = 'Sembang tidak tersedia. Dashboard masih boleh digunakan.';
      $('chat-retry').hidden = false;
    }
    function sdk() {
      if (window.QuickSightEmbedding) return Promise.resolve();
      return new Promise(function (resolve, reject) {
        var script = P.h('script', { src: '/assets/vendor/quick-2.12.1.min.js' });
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }
    async function embed(data, id) {
      var url = new URL(data.embedUrl);
      if (url.origin !== 'https://ap-southeast-2.quicksight.aws.amazon.com' ||
          !/^\/embedding\/[^/]+\/quick\/chat(\/|$)/.test(url.pathname) || !data.agentId) throw new Error('Sembang tidak sah');
      await sdk();
      if (generation !== id) return;
      if (!context) context = await window.QuickSightEmbedding.createEmbeddingContext();
      if (generation !== id) return;
      var slot = $('chat-embed'), mount = P.h('div', {});
      mount.style.height = '100%';
      slot.appendChild(mount);
      slot.hidden = false;
      $('chat-mode').textContent = 'AWS Quick · Dashboard SEMy';
      function ready() {
        if (generation !== id) return;
        clearTimeout(timer);
        $('chat-status').textContent = '';
      }
      await context.embedQuickChat({
        url: data.embedUrl, container: mount, width: '100%', height: '100%',
        onChange: function (e) {
          if (e.eventLevel === 'ERROR') fail(id);
          else if (e.eventName === 'FRAME_LOADED') ready();
        }
      }, {
        agentOptions: { fixedAgentId: data.agentId },
        promptOptions: { allowFileAttachments: false, showAgentKnowledgeBoundary: false,
          showWebSearch: false, showChatHistory: false, enablePrivateMode: true, showPromptArea: true },
        onMessage: function (e) {
          if (id !== generation) return;
          if (e.eventName === 'ERROR_OCCURRED') fail(id);
          if (e.eventName === 'CONTENT_LOADED') ready();
        }
      });
      var frame = mount.querySelector('iframe');
      if (frame) frame.title = 'Sembang AWS Quick untuk dashboard SEMy';
    }

    function say(text, mine) {
      log.appendChild(P.h('p', { class: mine ? 'chat-me' : 'chat-answer' }, text));
      log.scrollTop = log.scrollHeight;
    }
    function answer(q) {
      var d = summary, b = d.budget;
      if (/bajet|baki|disalurkan|budget/i.test(q)) return 'Jumlah bajet ' + P.rm(b.jumlahBajet) +
        '\nDisalurkan ' + P.rm(b.jumlahDisalurkan) + '\nBaki ' + P.rm(b.baki);
      if (/negeri|state/i.test(q)) return d.states.map(function (x) { return x[0] + ' · ' + x[1]; }).join('\n') || 'Belum ada permohonan.';
      if (/se\.?ac|se\.?b\b|kategori/i.test(q)) return 'SE.Ac · ' + d.seac + '\nSE.B · ' + d.seb + '\nMengikut keputusan atau saringan terkini.';
      if (/bulan ini|this month/i.test(q)) return d.month + ' · ' + d.monthly + ' permohonan.';
      if (/ringkasan|keseluruhan|menunggu|belum disaring|jumlah permohonan|pending|summary/i.test(q)) {
        return d.total + ' permohonan keseluruhan.\n' + d.pending + ' menunggu saringan.\nBaki bajet ' + P.rm(b.baki) + '.';
      }
      return 'Dalam mod ringkasan, pilih topik di bawah atau tanya tentang permohonan bulan ini.';
    }
    function ask(text) {
      if (!summary || !text) return;
      say(text, true);
      say(answer(text));
      input.value = '';
      input.focus();
    }
    ['Ringkasan', 'Baki bajet', 'Mengikut negeri', 'SE.Ac dan SE.B'].forEach(function (label) {
      $('chat-choices').appendChild(P.h('button', { type: 'button', onclick: function () { ask(label); } }, label));
    });
    $('chat-form').onsubmit = function (e) { e.preventDefault(); ask(input.value.trim()); };

    async function start() {
      reset();
      loaded = true;
      var id = generation;
      $('chat-status').textContent = 'Memuatkan pembantu…';
      timer = setTimeout(function () { fail(id); }, 30000);
      try {
        var data = await admin('GET', '/api/admin/dashboard/chat');
        if (id !== generation) return;
        if (!data.summary) return await embed(data, id);
        clearTimeout(timer);
        summary = data.summary;
        $('chat-status').textContent = '';
        $('chat-mode').textContent = 'Ringkasan tanpa AI · Semua data';
        $('chat-basic').hidden = false;
        say('Hai! Pilih topik atau taip soalan ringkas. Angka diambil semasa sembang dibuka, tanpa penapis dashboard.');
        if (!panel.hidden) input.focus();
      } catch { fail(id); }
    }
    open.onclick = function () {
      panel.hidden = false;
      open.hidden = true;
      open.setAttribute('aria-expanded', 'true');
      (summary ? input : $('chat-min')).focus();
      if (!loaded) start();
    };
    $('chat-min').onclick = minimise;
    $('chat-close').onclick = function () { reset(); minimise(); };
    $('chat-retry').onclick = function () { $('chat-min').focus(); start(); };
    panel.onkeydown = function (e) { if (e.key === 'Escape') minimise(); };
    return { visible: function (on) {
      $('chat').hidden = !on;
      if (!on) { reset(); minimise(); }
    } };
  };
})();
