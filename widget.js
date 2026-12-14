// Inline AI section mounted at #insken-ai (server injects it at the top of the page content).
// Compact suggestions checker styled to the host theme: Poppins, teal #013238, gold #b69562, square corners.
(() => {
  const mount = document.getElementById('insken-ai'); // inline section (Program / Direktori pages only); the chat bubble is on every page
  const PROG = { bangkit: ['BANGKIT', '/insken-bangkit/'], masterclass: ['INSKEN Masterclass', '/insken-masterclass/'], biskaunselor: ['BisKaunselor', '/biskaunselor/'], aim_asean: ['AIM ASEAN', '/aim_asean/'] };
  const BAND = { high: 'Disyorkan', mid: 'Sederhana', low: 'Tidak disyorkan' };
  const INDUSTRIES = ['Kafe & Restoran', 'Bakeri', 'Barbershop', 'Spa and Beauty & Wellness', 'Air Cond & Related Services', 'Food Truck', 'Catering', 'Jahitan & Fesyen', 'Teknologi Digital & Inovasi', 'Perolehan Tenaga & Tenaga Hijau', 'Pengeluaran Makanan & Produk Pertanian Asas', 'Green Economy & Blue Economy', 'Pelancongan Bernilai Tinggi', 'Perniagaan Keluarga', 'Akses Pasaran (Shelf Ready)', 'Halal', 'Destination/Export Ready', 'Lain-lain Industri'];
  const STATES = ['Johor', 'Kedah', 'Kelantan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis', 'Pulau Pinang', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu', 'Wilayah Persekutuan'];

  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v != null && e.setAttribute(k, v);
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  };
  const NS = 'http://www.w3.org/2000/svg';
  const ICON = { arrow: 'M4 12h15M13 6l6 6-6 6', send: 'M4 12l16-8-6 16-3-7z', chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z', x: 'M6 6l12 12M18 6L6 18', ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6' };
  const icon = (name, size = 16) => {
    const s = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICON[name]); s.append(p);
    return s;
  };
  const post = async (url, data) => {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  };
  const opts = (list, ph) => [h('option', { value: '' }, ph), ...list.map(x => h('option', { value: x }, x))];
  const field = (label, control, cls = '') => h('label', { class: ('f ' + cls).trim() }, h('span', {}, label), control);
  const inline = t => t.split(/\*\*(.+?)\*\*/g).map((s, i) => i % 2 ? h('strong', {}, s) : s);
  const md = text => {
    const out = h('div', { class: 'md' }); let list = null, tbl = null;
    for (const raw of text.split('\n')) {
      const line = raw.trim(); if (!line) { list = tbl = null; continue; }
      // markdown table row "| a | b |"; the "|---|---|" separator turns the row above it into a header
      if (/^\|.*\|$/.test(line)) {
        list = null;
        const cells = line.slice(1, -1).split('|').map(c => c.trim());
        if (cells.every(c => /^:?-{2,}:?$/.test(c))) { tbl?.querySelectorAll('tr:first-child td').forEach(td => td.replaceWith(h('th', {}, ...td.childNodes))); continue; }
        if (!tbl) { tbl = h('table'); out.append(h('div', { class: 'tbl' }, tbl)); }
        tbl.append(h('tr', {}, cells.map(c => h('td', {}, c.split(/<br\s*\/?>/i).map((p, i) => [i ? h('br') : null, inline(p.trim())]))))); continue;
      }
      tbl = null;
      const li = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
      if (li) { const tag = /^\d/.test(line) ? 'ol' : 'ul'; if (!list || list.tagName.toLowerCase() !== tag) { list = h(tag); out.append(list); } list.append(h('li', {}, inline(li[1]))); }
      else { list = null; out.append(h('p', {}, inline(line.replace(/^#+\s*/, '')))); }
    }
    return out;
  };

  const CSS = `
    :host{display:block;position:relative;z-index:5;background:#fff;border-bottom:1px solid #e6dfd5;padding:24px 24px 28px;font-family:Poppins,system-ui,sans-serif;font-size:14px;line-height:1.5;color:#444}
    *{box-sizing:border-box;font-family:inherit}
    ::selection{background:#013238;color:#fff}
    .wrap{max-width:1140px;margin:0 auto}
    .head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:8px 24px;border-bottom:1px solid #e3dbd0;margin-bottom:16px}
    h2{margin:0 0 -1px;padding-bottom:10px;font-size:clamp(20px,2.4vw,26px);line-height:1.2;font-weight:700;color:#013238;border-bottom:3px solid #b69562}
    button,input,select,textarea{font-size:14px}
    :focus-visible{outline:2px solid #013238;outline-offset:2px}
    .tabs{display:flex;gap:24px}
    .tabs button{padding:8px 0;background:none;border:0;border-bottom:3px solid transparent;margin-bottom:-1px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;cursor:pointer;min-height:44px}
    .tabs button:hover{color:#013238}.tabs button[aria-selected=true]{color:#013238;border-color:#013238}
    .grid{display:grid;grid-template-columns:minmax(300px,400px) 1fr;gap:24px;align-items:start}
    @media(max-width:880px){:host{padding:20px 16px 24px}.grid{grid-template-columns:1fr}}
    .form{background:#efe9e3;padding:16px;display:grid;gap:10px}
    .f{display:block}.f>span{display:block;margin-bottom:4px;font-size:11px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:#013238}
    textarea,input,select{width:100%;min-height:40px;padding:8px 10px;border:1px solid #cdc3b3;border-radius:0;background:#fff;color:#2b2b2b}
    select{appearance:none;-webkit-appearance:none;font-size:13px;padding-right:34px;cursor:pointer;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8' fill='none' stroke='%23013238' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E") no-repeat right 12px center}
    textarea{min-height:72px;resize:none;line-height:1.45}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .go{display:flex;align-items:center;justify-content:center;gap:10px;min-height:46px;border:0;background:#013238;color:#fff;font-weight:700;font-size:12.5px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;transition:background .2s}
    .go:hover{background:#0a4a52}.go:disabled{opacity:.65;cursor:progress}
    .err{display:none;padding:8px 12px;background:#fff;border:1px solid #9b2c2c;color:#7a1f1f;font-size:13px}.err.on{display:block}
    .ex{background:#faf7f3;border:1px dashed #cdc3b3;padding:24px}.ex h3{margin:0 0 4px;color:#013238;font-size:16px}.ex p{margin:0}
    .lead{margin:0 0 10px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .high{--c:#1b7a43;--f:#2e9e5b;--pill:#1b7a43;--pt:#fff}
    .mid{--c:#8a5a00;--f:#e6a700;--pill:#f2c230;--pt:#3a2c00}
    .low{--c:#b3261e;--f:#d64545;--pill:#b3261e;--pt:#fff}
    .res{display:grid;grid-template-columns:52px 1fr;gap:14px;align-items:center;padding:10px 14px;margin-bottom:8px;background:#fff;border:1px solid #e3dbd0}
    .res.top{background:#faf7f3;border-color:var(--f);box-shadow:0 0 0 1px var(--f)}
    .num{font-size:30px;line-height:1;font-weight:700;color:var(--c);font-variant-numeric:tabular-nums;text-align:center}
    .res h3{margin:0;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center;font-size:15px;line-height:1.3}.res h3 a{color:#013238;text-decoration:none;font-weight:700}.res h3 a:hover{text-decoration:underline;text-decoration-color:#b69562;text-underline-offset:4px}
    .pill{font-size:10.5px;font-weight:600;letter-spacing:.04em;padding:1px 8px;background:var(--pill);color:var(--pt)}
    .subline{display:flex;flex-wrap:wrap;gap:2px 16px;font-size:11.5px;color:#5d6670;margin-top:-2px}.subline b{color:#2b2b2b;margin-left:5px;font-variant-numeric:tabular-nums}
    .card{position:relative;transition:border-color .2s,box-shadow .2s}.card:hover{border-color:#b69562;box-shadow:0 2px 10px rgba(1,50,56,.08)}
    .card .hit{position:absolute;inset:0;z-index:0}.card .hit:focus-visible{outline:2px solid #b69562;outline-offset:2px}
    .card h3 .own{position:relative;z-index:1;display:inline-flex;align-items:center;gap:4px}.card .nm{color:#013238;font-weight:700}
    .meta{font-size:11.5px;font-weight:500;color:#5d6670;text-transform:capitalize}
    .why{margin:2px 0 6px;font-size:13px;line-height:1.4;color:#4a4a4a}
    .bar{height:4px;background:#e6e0d6}.bar i{display:block;height:100%;width:var(--w);background:var(--f);transform-origin:left;animation:fill .8s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--i,0)*70ms)}
    @keyframes fill{from{transform:scaleX(0)}}
    .alloc{margin-top:12px;background:#efe9e3;padding:12px 16px;display:grid;grid-template-columns:auto 1fr;gap:4px 16px;font-size:13px}
    .alloc dt{font-size:11px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:#013238;padding-top:2px}.alloc dd{margin:0}
    .foot{margin:10px 0 0;display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;font-size:12px;color:#5d6670}
    .foot a{color:#013238;font-weight:600}
    .legend{display:flex;gap:14px;list-style:none;margin:0;padding:0}.legend li{display:flex;align-items:center;gap:6px}.legend i{width:10px;height:10px;border-radius:50%;background:var(--f)}
    @media(max-width:560px){.res{grid-template-columns:44px 1fr;gap:10px}.num{font-size:26px}.alloc{grid-template-columns:1fr}}
    .sk{pointer-events:none}.sk i{display:block;background:#e9e3da;height:12px;margin:6px 0;animation:pulse 1.2s ease-in-out infinite}
    @keyframes pulse{50%{opacity:.45}}
    .chat{display:none;flex-direction:column;height:min(420px,60vh);border:1px solid #e3dbd0;background:#fff}
    .log{flex:1;overflow:auto;padding:16px;scrollbar-width:thin;scrollbar-color:#b69562 #efe9e3}
    .msg{max-width:min(78ch,86%);min-width:0;padding:8px 14px;margin:0 0 10px;overflow-wrap:anywhere}
    .md .tbl{max-width:100%;overflow-x:auto;margin:6px 0}.md table{border-collapse:collapse;width:100%;font-size:12.5px;line-height:1.4}
    .md th,.md td{padding:4px 7px;border:1px solid #d9cfbf;text-align:left;vertical-align:top;overflow-wrap:break-word}.md th{background:#e4dbcf;color:#013238;font-weight:600}
    .msg.a{background:#efe9e3}.msg.me{background:#013238;color:#fff;margin-left:auto}
    .md p{margin:0 0 6px}.md>:last-child{margin-bottom:0}.md ul,.md ol{margin:0 0 6px;padding-left:20px}
    .dots{display:inline-flex;gap:4px;padding:4px 0}.dots i{width:6px;height:6px;border-radius:50%;background:#8a6a30;animation:pulse 1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
    .go.alt{background:#fff;color:#013238;border:1px solid #013238}.go.alt:hover{background:#efe9e3}
    .actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.actions .go{padding:0 18px;min-height:42px}
    .links{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
    .lnk{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;background:#013238;color:#fff;font-size:12px;font-weight:600;text-decoration:none}.lnk:hover{background:#0a4a52}.lnk svg{stroke:#b69562}
    .chips{display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin-top:4px}
    .chips button{padding:6px 12px;border:1px solid #013238;background:#fff;color:#013238;font-size:12.5px;line-height:1.4;text-align:left;cursor:pointer;transition:background .2s,color .2s}
    .chips button:hover{background:#013238;color:#fff}
    .send{display:flex;gap:8px;padding:10px;border-top:1px solid #e3dbd0;background:#faf7f3}.send input{flex:1}
    .send button{flex:none;width:44px;border:0;background:#013238;color:#fff;cursor:pointer;display:grid;place-items:center}.send button:hover{background:#0a4a52}
    .ovr{display:grid;grid-template-columns:76px 1fr;gap:14px;align-items:center;padding:12px 14px;margin-bottom:8px;background:#faf7f3;border:1px solid var(--f);box-shadow:0 0 0 1px var(--f)}
    .ovr .num{font-size:40px}.ovr h3{margin:0 0 2px;font-size:16px;color:#013238;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center}.ovr p{margin:0;font-size:13px;line-height:1.4}
    .areas{display:grid;grid-template-columns:1fr 1fr;gap:8px}.areas .res{margin:0;grid-template-columns:40px 1fr;gap:10px;padding:8px 12px}.areas .num{font-size:22px}.areas h3{font-size:13.5px}.areas .bar{margin-top:5px}
    .tips{margin:12px 0 0;padding:0;list-style:none;display:grid;gap:6px;font-size:13px}.tips li{padding-left:12px;border-left:3px solid #b69562}.tips b{color:#013238}
    .alloc a{color:#013238;font-weight:600}
    .plan{margin-top:14px}.plan:empty{display:none}.plan .pe{font-size:13px;color:#8a2a1f}
    .road{container-type:inline-size;margin:4px 0 8px}
    .road ol{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:auto auto auto;column-gap:10px}
    .road ol>li{display:grid;grid-template-rows:subgrid;grid-row:span 3;--c:#013238}.road ol>li:nth-child(2){--c:#b69562}
    .road .lane{grid-row:2;display:grid;place-items:center;margin:0 -5px;background:repeating-linear-gradient(90deg,#9aa3a8 0 6px,transparent 6px 11px) center/100% 2px no-repeat}
    .road ol>li:first-child .lane{background-size:50% 2px;background-position:right center}.road ol>li:last-child .lane{background-size:50% 2px;background-position:left center}
    .road .node{width:88px;height:88px;border-radius:50%;background:#fff;border:7px solid var(--c);box-shadow:inset 0 0 0 3px #efe9df;display:grid;place-content:center;text-align:center;color:#013238;font-size:26px;font-weight:700;line-height:1}
    .road .node small{display:block;margin-top:3px;font-size:9px;font-weight:600;letter-spacing:.12em;color:#5d6670}
    .road .txt{grid-row:3;position:relative;padding:30px 4px 0;text-align:center}.road ol>li:nth-child(even) .txt{grid-row:1;align-self:end;padding:0 4px 30px}
    .road .txt::before{content:'';position:absolute;left:50%;top:0;height:22px;width:1px;background:#5d6670}.road .txt::after{content:'';position:absolute;left:calc(50% - 3.5px);top:21px;width:5px;height:5px;border:1px solid #5d6670;border-radius:50%;background:#fff}
    .road ol>li:nth-child(even) .txt::before{top:auto;bottom:0}.road ol>li:nth-child(even) .txt::after{top:auto;bottom:21px}
    .road .rng{display:block;font-size:10px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--c)}
    .road h4{margin:2px 0 6px;font-size:14.5px;line-height:1.25;color:#013238}
    .road ul{margin:0;padding:0;list-style:none;display:grid;gap:4px;font-size:12.5px;line-height:1.4;color:#3b444c}
    @container (max-width:520px){
      .road ol{grid-template-columns:1fr;row-gap:0}.road ol>li{grid-template-columns:76px 1fr;grid-template-rows:auto;grid-row:auto;column-gap:12px}
      .road .lane,.road ol>li:nth-child(n) .txt{grid-row:1}.road .lane{margin:0;place-items:start center;background:repeating-linear-gradient(180deg,#9aa3a8 0 6px,transparent 6px 11px) center/2px 100% no-repeat}
      .road ol>li:first-child .lane{background-size:2px 100%;background-position:center 30px}.road ol>li:last-child .lane{background-size:2px 30px;background-position:center top}
      .road .node{width:64px;height:64px;border-width:5px;font-size:20px}
      .road ol>li:nth-child(n) .txt{align-self:start;padding:6px 0 18px;text-align:left}.road .txt::before,.road .txt::after{display:none}
    }
    .grid.health{grid-template-columns:minmax(320px,400px) 1fr}
    .health .form{gap:8px}.health .f{display:grid;grid-template-columns:118px 1fr;align-items:center;gap:10px}.health .f>span{margin:0}.health .f.wide{grid-template-columns:1fr}.health .f.wide>span{margin-bottom:4px}
    @media(max-width:880px){.grid.health{grid-template-columns:1fr}}
    @media(max-width:560px){.areas{grid-template-columns:1fr}.ovr{grid-template-columns:60px 1fr}.ovr .num{font-size:32px}}
    @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  `;

  // Print / save as PDF: opens a clean copy of the result in a new window and calls print (user picks "Save as PDF").
  const printBtn = (title, node) => h('button', { class: 'go alt', type: 'button', onclick: () => {
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write(`<!doctype html><meta charset="utf-8"><base href="${location.origin}/"><title>${title}</title><style>${CSS}
      body{margin:24px;font:14px/1.5 Poppins,system-ui,sans-serif;color:#2b2b2b}h1{margin:0 0 2px;font-size:22px;color:#013238}.m{margin:0 0 16px;font-size:12px;color:#5d6670}
      .actions{display:none}*{animation:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.res,.ovr,.alloc{break-inside:avoid}</style>
      <h1>${title}</h1><p class="m">Dijana ${new Date().toLocaleDateString('ms-MY')} · INSKEN · Cadangan AI, bukan keputusan rasmi.</p>${node.innerHTML}`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 400);
  } }, 'Cetak / simpan PDF');

  // "Tanya tentang keputusan ini": hands the result (as text) to the floating chat, which sends it with each question.
  let resultCtx = '', openChat = () => {}, setChips = () => {};
  const askBtn = (build, chipList) => h('button', { class: 'go alt', type: 'button', onclick: () => { resultCtx = build(); setChips(chipList); openChat(); } }, icon('chat', 16), 'Tanya tentang keputusan ini');

  // Demo prompts: every form starts filled with an example (from INSKEN-AI-Prompt-Examples.docx) and keeps
  // whatever was last typed or picked in localStorage, so a reload never empties the form during a presentation.
  const keep = (el, key, demo) => {
    key = 'insken.demo.' + key;
    try { const v = localStorage.getItem(key); el.value = v ?? demo; } catch { el.value = demo; }
    const save = () => { try { localStorage.setItem(key, el.value); } catch {} };
    el.addEventListener('input', save); el.addEventListener('change', save);
    return el;
  };

  // ---- Matcher ----
  const need = h('textarea', { placeholder: 'Ceritakan perniagaan dan cabaran anda dalam satu atau dua ayat…' });
  const years = h('input', { type: 'number', min: 0, max: 80, inputmode: 'numeric', placeholder: 'cth: 3' });
  const industry = h('select', {}, ...opts(INDUSTRIES, 'Pilih'));
  const state = h('select', {}, ...opts(STATES, 'Pilih'));
  const sales = h('select', {}, h('option', { value: '' }, 'Pilih'), h('option', { value: '1' }, 'Ada'), h('option', { value: '0' }, 'Tiada'));
  keep(need, 'need', 'Saya jual kek dan biskut dari rumah, jualan tak naik sejak setahun. Nak belajar pemasaran online dan urus kewangan.');
  keep(years, 'years', '3'); keep(industry, 'industry', 'Bakeri'); keep(state, 'state', 'Kedah'); keep(sales, 'sales', '1');
  const err = h('div', { class: 'err', role: 'alert' });
  const results = h('div', { 'aria-live': 'polite' });
  const showEmpty = () => results.replaceChildren(h('div', { class: 'ex' },
    h('h3', {}, 'Semak program yang sesuai'),
    h('p', {}, 'Isi maklumat perniagaan anda dan AI akan memberi skor kesesuaian untuk BANGKIT, Masterclass, BisKaunselor dan AIM ASEAN.')));
  showEmpty();

  const skeleton = (box = results) => box.replaceChildren(h('div', { 'aria-busy': 'true' }, ...[0, 1, 2, 3].map(() =>
    h('div', { class: 'res sk' }, h('i', { style: 'height:28px' }), h('div', {}, h('i', { style: 'width:40%' }), h('i', { style: 'width:85%' }))))));

  const goBtn = h('button', { class: 'go', type: 'button' }, 'Semak sekarang', icon('arrow'));
  goBtn.addEventListener('click', async () => {
    err.classList.remove('on');
    if (need.value.trim().length < 10) { err.textContent = 'Sila terangkan perniagaan atau cabaran anda dahulu (sekurang-kurangnya satu ayat).'; err.classList.add('on'); need.focus(); return; }
    goBtn.disabled = true; goBtn.firstChild.textContent = 'AI sedang menilai…'; skeleton();
    if (matchMedia('(max-width:880px)').matches) results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const r = await post('/__ai/match', { profile: { need: need.value, years: years.value === '' ? null : +years.value, industry: industry.value, state: state.value, hasSales: sales.value === '' ? null : sales.value === '1' } });
      results.replaceChildren(render(r));
    } catch (e) {
      showEmpty(); err.textContent = 'Penilaian tidak dapat disiapkan (' + e.message + '). Cuba semula sebentar lagi; jika berterusan, hubungi INSKEN di +603-8314 8800.'; err.classList.add('on');
    }
    goBtn.disabled = false; goBtn.firstChild.textContent = 'Semak sekarang';
  });

  const render = r => {
    const A = r.allocation || {};
    const rows = [];
    if (A.industry_track) rows.push(['Trek BANGKIT', A.industry_track]);
    if (A.event) rows.push(['Acara', A.event]);
    if (A.coaches?.length) rows.push(['BisKaunselor', A.coaches.map(c => c.name + (c.region ? ` (${c.region})` : '')).join(', ')]);
    if (A.next_steps?.length) rows.push(['Seterusnya', A.next_steps[0]]);
    return h('div', {},
      h('p', { class: 'lead' }, r.summary),
      r.programs.map((x, i) => {
        const [name, href] = PROG[x.program] || [x.program, '#'];
        return h('article', { class: `res ${x.band} ${i === 0 && !x.blocked ? 'top' : ''}` },
          h('div', { class: 'num', 'aria-label': `Skor ${x.score} daripada 100` }, x.score),
          h('div', { style: 'min-width:0' },
            h('h3', {}, h('a', { href }, name), h('span', { class: 'pill' }, x.blocked ? 'Syarat belum dipenuhi' : BAND[x.band])),
            h('p', { class: 'why' }, x.why),
            h('div', { class: 'bar', style: `--w:${x.score}%;--i:${i}` }, h('i'))));
      }),
      rows.length ? h('dl', { class: 'alloc' }, rows.flatMap(([t, v]) => [h('dt', {}, t), h('dd', {}, v)])) : null,
      h('div', { class: 'actions' },
        askBtn(() => `Keperluan pengguna: ${need.value.slice(0, 400)}\nCadangan program (skor 0-100):\n` + r.programs.map(x => `- ${(PROG[x.program] || [x.program])[0]}: ${x.score}${x.blocked ? ', syarat belum dipenuhi' : ''}. ${x.why}`).join('\n'),
          ['Kenapa program teratas ini sesuai?', 'Apa yang perlu saya sediakan dahulu?', 'Kenapa skor program lain lebih rendah?']),
        printBtn('Keputusan semakan program', results)),
      h('div', { class: 'foot' },
        h('ul', { class: 'legend', 'aria-label': 'Petunjuk warna' }, [['high', 'Disyorkan'], ['mid', 'Sederhana'], ['low', 'Tidak disyorkan']].map(([b, t]) => h('li', { class: b }, h('i'), t))),
        h('span', {}, 'Cadangan AI, bukan keputusan rasmi. Sahkan di ', h('a', { href: '/pendaftaran/' }, 'Senarai Program'), '.')));
  };

  const matchTab = h('div', { class: 'grid', id: 'tab-match', role: 'tabpanel' },
    h('div', { class: 'form' },
      field('Keperluan atau cabaran perniagaan', need),
      h('div', { class: 'row' }, field('Tahun beroperasi', years), field('Rekod jualan', sales)),
      field('Industri', industry), field('Negeri', state),
      goBtn, err),
    results);

  // ---- Q&A ----
  const log = h('div', { class: 'log', 'aria-live': 'polite' }, h('div', { class: 'msg a' }, md('Salam! Tanya apa sahaja tentang program, syarat penyertaan atau BisKaunselor INSKEN. Ask in English if you prefer.')));
  const hist = [];
  const say = (role, content) => { const m = h('div', { class: 'msg ' + role }, content); log.append(m); log.scrollTop = log.scrollHeight; return m; };
  const input = keep(h('input', { placeholder: 'Taip soalan anda…', 'aria-label': 'Soalan anda' }), 'chat2', 'Saya nak belajar guna AI untuk bisnes, ada program?');
  const submit = async () => {
    const q = input.value.trim(); if (!q) return;
    input.value = ''; chips.remove(); say('me', q); hist.push({ role: 'user', content: q });
    const wait = say('a', h('span', { class: 'dots', role: 'status', 'aria-label': 'AI sedang menaip' }, h('i'), h('i'), h('i')));
    try {
      const { reply, links } = await post('/__ai/chat', { messages: hist, page: { path: location.pathname, title: document.title }, result: resultCtx });
      wait.replaceChildren(md(reply), links?.length ? h('div', { class: 'links' }, links.map(l => h('a', { class: 'lnk', href: l.url }, l.label, icon('arrow', 14)))) : null);
      hist.push({ role: 'assistant', content: reply });
    }
    catch (e) { wait.replaceChildren('Maaf, soalan tidak dapat dijawab sekarang. Cuba lagi sebentar.'); hist.pop(); }
    log.scrollTop = log.scrollHeight;
  };
  input.addEventListener('keydown', e => e.key === 'Enter' && submit());
  // Example prompts: shown until the first question is sent
  // examples follow the page the visitor is on (the server also tells the model which page they are reading)
  const CTX = [
    [/bangkit/, ['Apakah syarat BANGKIT?', 'Saya baru setahun beroperasi, layakkah?', 'Apa yang saya dapat dalam 3 bulan?']],
    [/masterclass/, ['Apa itu MOFA?', 'Siapa sesuai sertai Masterclass?', 'Bila acara seterusnya?']],
    [/biskaunselor/, ['Bagaimana memilih BisKaunselor?', 'Apa beza BisKaunselor dengan BANGKIT?', 'Bidang kepakaran apa yang ada?']],
    [/aim_asean/, ['Apa yang diajar dalam AIM ASEAN?', 'Bila AIM ASEAN diadakan?']],
    [/direktori/, ['Apa itu Direktori Usahawan?', 'Bagaimana mencari pembekal?']],
  ];
  const EXAMPLES = (CTX.find(([re]) => re.test(location.pathname)) || [, ['Apakah syarat untuk sertai BANGKIT?', 'Program mana sesuai untuk perniagaan baru?', 'Apa itu BisKaunselor?', 'Ada acara akan datang?']])[1];
  const chipBtn = t => h('button', { type: 'button', onclick: () => { input.value = t; submit(); } }, t);
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Contoh soalan' }, EXAMPLES.map(chipBtn));
  log.append(chips);
  setChips = list => {
    chips.replaceChildren(...list.map(chipBtn));
    say('a', 'Saya sudah baca keputusan anda. Apa yang anda ingin tahu?'); log.append(chips); log.scrollTop = log.scrollHeight;
  };
  const chatTab = h('div', { class: 'chat', id: 'tab-chat', role: 'tabpanel' }, log,
    h('div', { class: 'send' }, input, h('button', { type: 'button', 'aria-label': 'Hantar soalan', onclick: submit }, icon('send', 18))));

  // ---- Partner finder over the public Direktori Usahawan ----
  const pq = h('textarea', { placeholder: 'Siapa atau apa yang anda cari? cth: pembekal bahan bakeri, tempahan jahitan, pembungkusan produk…' });
  const pstate = h('select', {}, ...opts(STATES, 'Mana-mana negeri'));
  keep(pq, 'partner2', 'katering untuk majlis kahwin'); keep(pstate, 'pstate2', 'Johor');
  const perr = h('div', { class: 'err', role: 'alert' });
  const presults = h('div', { 'aria-live': 'polite' });
  const pMsg = (title, text) => presults.replaceChildren(h('div', { class: 'ex' }, h('h3', {}, title), h('p', {}, text)));
  pMsg('Cari rakan niaga', 'Terangkan pembekal, pembeli atau rakan kongsi yang anda cari. AI memadankannya dengan lebih 400 usahawan dalam Direktori Usahawan INSKEN.');
  const pBtn = h('button', { class: 'go', type: 'button' }, 'Cari rakan niaga', icon('arrow'));
  pBtn.addEventListener('click', async () => {
    perr.classList.remove('on');
    if (pq.value.trim().length < 4) { perr.textContent = 'Sila nyatakan apa yang anda cari.'; perr.classList.add('on'); pq.focus(); return; }
    pBtn.disabled = true; pBtn.firstChild.textContent = 'AI sedang mencari…'; skeleton(presults);
    if (matchMedia('(max-width:880px)').matches) presults.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const { results: list, byDistance, state: st } = await post('/__ai/partners', { query: pq.value, state: pstate.value });
      const far = x =>x.km == null ? '' : x.km === 0 ? 'negeri sama' : `≈ ${x.km} km`;
      if (!list.length) pMsg('Tiada padanan', 'Tiada usahawan yang sesuai ditemui. Cuba ayat atau kata kunci lain, atau pilih mana-mana negeri.');
      else presults.replaceChildren(h('div', {},
        list.map(x => h('article', { class: `res ${x.band} card` }, h('a', { class: 'hit', href: x.path, 'aria-label': `Buka profil ${x.name} dalam Direktori Usahawan` }),
          h('div', { class: 'num', 'aria-label': `Skor ${x.score} daripada 100` }, x.score),
          h('div', { style: 'min-width:0' },
            h('h3', {}, x.site ? h('a', { class: 'own', href: x.site, target: '_blank', rel: 'noopener', title: 'Buka laman web ' + x.name }, x.name, icon('ext', 13)) : h('span', { class: 'nm' }, x.name), h('span', { class: 'meta' }, [x.state, x.industry].filter(Boolean).join(' · '), byDistance && far(x) ? h('span', { style: 'text-transform:none' }, ' · ' + far(x)) : null)),
            h('p', { class: 'why' }, x.why),
            h('div', { class: 'subline' }, [['Produk', x.product, 'Padanan produk/perkhidmatan dengan carian'], ['Peranan', x.role, 'Padanan peranan (pembekal, pengeluar, peruncit…)'], ['Butiran', x.detail, 'Kejelasan profil dalam direktori'], x.dist != null && ['Jarak', x.dist, 'Kedekatan dengan negeri pilihan (100 = negeri sama)']].filter(Boolean).map(([l, v, t]) => h('span', { title: t }, l, h('b', {}, v))))))),
        h('div', { class: 'foot' }, h('span', {}, (byDistance ? `Skor = 70% padanan keperluan (60% produk + 25% peranan + 15% butiran) + 30% jarak dari ${st} (negeri sama = 100, 1200 km ke atas = 0; lokasi tidak diketahui = 50). Jarak anggaran antara pusat negeri. ` : 'Skor = 60% produk + 25% peranan + 15% butiran profil. Pilih negeri untuk mengambil kira jarak. ') + 'Disusun mengikut skor tertinggi. ' + 'Daripada Direktori Usahawan INSKEN; buka profil untuk butiran hubungan.'))));
    } catch (e) {
      pMsg('Cari rakan niaga', 'Carian tidak dapat disiapkan. Cuba semula sebentar lagi.'); perr.textContent = 'Ralat: ' + e.message; perr.classList.add('on');
    }
    pBtn.disabled = false; pBtn.firstChild.textContent = 'Cari rakan niaga';
  });
  const partnerTab = h('div', { class: 'grid', id: 'tab-partner', role: 'tabpanel' },
    h('div', { class: 'form' }, field('Siapa atau apa yang anda cari', pq), field('Negeri (pilihan)', pstate), pBtn, perr),
    presults);

  // ---- Business health check (data-mode "health"). Option order must match HEALTH in server.mjs; scores are fixed per answer. ----
  const AREAS = [
    ['sales', 'Jualan 6 bulan', ['Meningkat', 'Stabil', 'Menurun', 'Belum ada jualan']],
    ['customers', 'Pelanggan', ['Ramai, beli semula', 'Ramai, jarang ulang', 'Hanya 1–2 orang', 'Belum ada tetap']],
    ['marketing', 'Pemasaran', ['Pelbagai saluran', 'Media sosial sahaja', 'Mulut ke mulut', 'Belum ada']],
    ['records', 'Rekod kewangan', ['Berkala & diasingkan', 'Catatan asas', 'Tiada rekod']],
    ['margin', 'Untung bersih', ['Tahu setiap produk', 'Anggaran sahaja', 'Tidak pasti']],
    ['cashflow', 'Aliran tunai', ['Ada simpanan', 'Cukup, ketat', 'Kerap kurang']],
  ];
  const HB = { high: 'Kukuh', mid: 'Perlu diperkemas', low: 'Perlu perhatian' };
  const hsel = AREAS.map(([k, , o]) => h('select', { 'data-k': k }, h('option', { value: '' }, 'Pilih'), ...o.map((t, i) => h('option', { value: i }, t))));
  const hyears = h('input', { type: 'number', min: 0, max: 80, inputmode: 'numeric', placeholder: 'cth: 3' });
  const hind = h('select', {}, ...opts(INDUSTRIES, 'Pilih'));
  const hstate = h('select', {}, ...opts(STATES, 'Pilih'));
  // mixed but decent profile (overall ~64, "Perlu diperkemas"): growing sales, room to improve elsewhere, so the
  // result still shows tips, coaches and the 30/60/90-day plan without looking like a failing business
  const HDEMO = { sales: '0', customers: '1', marketing: '1', records: '1', margin: '1', cashflow: '1' };
  hsel.forEach(s => keep(s, 'h2.' + s.dataset.k, HDEMO[s.dataset.k]));
  keep(hyears, 'hyears', '3'); keep(hind, 'hind', 'Bakeri'); keep(hstate, 'hstate', 'Kedah');
  const herr = h('div', { class: 'err', role: 'alert' });
  const hresults = h('div', { 'aria-live': 'polite' });
  hresults.append(h('div', { class: 'ex' }, h('h3', {}, 'Semak kesihatan perniagaan'), h('p', {}, 'Jawab enam soalan pendek. Anda akan nampak bahagian yang kukuh dan yang perlu diperbaiki, serta langkah dan program yang sesuai.')));
  const hBtn = h('button', { class: 'go', type: 'button' }, 'Semak sekarang', icon('arrow'));
  hBtn.addEventListener('click', async () => {
    herr.classList.remove('on');
    if (hsel.some(s => s.value === '')) { herr.textContent = 'Sila jawab semua enam soalan.'; herr.classList.add('on'); hsel.find(s => s.value === '').focus(); return; }
    hBtn.disabled = true; hBtn.firstChild.textContent = 'AI sedang menilai…'; skeleton(hresults);
    if (matchMedia('(max-width:880px)').matches) hresults.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const r = await post('/__ai/health', { answers: Object.fromEntries(hsel.map(s => [s.dataset.k, +s.value])), years: hyears.value === '' ? null : +hyears.value, industry: hind.value, state: hstate.value });
      const rows = [];
      if (r.programs.length) rows.push(['Program', r.programs.map(p => [h('a', { href: p.url }, p.name), ` – ${p.why}`, h('br')])]);
      if (r.coaches.length) rows.push(['BisKaunselor', r.coaches.map(c => [h('strong', {}, c.name), ` (${c.region}) – ${c.reason}`, h('br')])]);
      // snapshot of the answers for the hand-off to the program matcher (kept in sessionStorage, not in the URL)
      const pick = k => { const i = AREAS.findIndex(a => a[0] === k); return AREAS[i][2][hsel[i].value]; };      const handoff = {
        need: `Hasil semakan kesihatan perniagaan (${r.overall}/100). Bahagian lemah: ${r.weak.map(k => `${AREAS.find(a => a[0] === k)[1]} – ${pick(k)}`).join('; ')}.`,
        years: hyears.value, industry: hind.value, state: hstate.value,
        sales: hsel[0].value !== '3' && hsel[3].value !== '2' ? '1' : '0', // no sales yet / no records = no sales records
      };
      // 30/60/90-day plan: generated on demand, shown inside the result so the print button includes it
      const answers = Object.fromEntries(hsel.map(s => [s.dataset.k, +s.value]));
      const planBox = h('div', { class: 'plan', 'aria-live': 'polite' });
      const planBtn = h('button', { class: 'go', type: 'button' }, 'Buat pelan 30/60/90 hari', icon('arrow'));
      planBtn.addEventListener('click', async () => {
        planBtn.disabled = true; planBtn.firstChild.textContent = 'AI sedang menyusun…'; planBox.replaceChildren();
        try {
          const { steps } = await post('/__ai/plan', { answers, years: hyears.value === '' ? null : +hyears.value, industry: hind.value });
          if (!steps.length) throw new Error('tiada pelan');
          const NAMES = ['Asas', 'Bina sistem', 'Ukur & kembang'];
          planBox.replaceChildren(h('div', { class: 'road' }, h('ol', { 'aria-label': 'Pelan tindakan 90 hari' }, steps.map((s, i) => h('li', {},
            h('div', { class: 'lane' }, h('div', { class: 'node', 'aria-hidden': 'true' }, s.days, h('small', {}, 'HARI'))),
            h('div', { class: 'txt' }, h('span', { class: 'rng' }, `Hari ${s.days - 29}–${s.days}`), h('h4', {}, s.title || NAMES[i]), h('ul', {}, s.items.map(t => h('li', {}, t)))))))));
          planBtn.remove();
        } catch (e) {
          planBox.replaceChildren(h('p', { class: 'pe', role: 'alert' }, 'Pelan tidak dapat disiapkan. Cuba semula sebentar lagi.'));
          planBtn.disabled = false; planBtn.firstChild.textContent = 'Buat pelan 30/60/90 hari';
        }
      });
      const toMatcher = () => { try { sessionStorage.setItem('insken.handoff', JSON.stringify(handoff)); } catch {} location.href = '/program-keusahawanan-insken'; };
      hresults.replaceChildren(h('div', {},
        h('div', { class: `ovr ${r.band}` },
          h('div', { class: 'num', 'aria-label': `Skor keseluruhan ${r.overall} daripada 100` }, r.overall),
          h('div', {}, h('h3', {}, 'Kesihatan perniagaan', h('span', { class: 'pill' }, HB[r.band])), h('p', {}, r.summary))),
        h('div', { class: 'areas' }, r.areas.map((x, i) => h('article', { class: `res ${x.band}` },
          h('div', { class: 'num', 'aria-label': `Skor ${x.score} daripada 100` }, x.score),
          h('div', { style: 'min-width:0' }, h('h3', {}, x.label, h('span', { class: 'pill' }, HB[x.band])), h('div', { class: 'bar', style: `--w:${x.score}%;--i:${i}` }, h('i')))))),
        r.actions.length ? h('ul', { class: 'tips' }, r.actions.map(a => h('li', {}, h('b', {}, a.label + ': '), a.tip))) : null,
        rows.length ? h('dl', { class: 'alloc' }, rows.flatMap(([t, v]) => [h('dt', {}, t), h('dd', {}, v)])) : null,
        planBox,
        h('div', { class: 'actions' },
          r.weak.length ? planBtn : null,
          r.weak.length ? h('button', { class: 'go', type: 'button', onclick: toMatcher }, 'Semak program untuk bahagian lemah', icon('arrow')) : null,
          askBtn(() => `Skor keseluruhan ${r.overall}/100. Skor bahagian: ` + r.areas.map(x => `${x.label} ${x.score} (${pick(x.k)})`).join('; ') + `. Bahagian lemah: ${r.weak.map(k => AREAS.find(a => a[0] === k)[1]).join(', ') || 'tiada'}. Ringkasan: ${r.summary}`,
            ['Kenapa bahagian terlemah saya rendah?', 'Apa patut saya buat dahulu minggu ini?', 'Bagaimana naikkan skor keseluruhan?']),
          printBtn('Keputusan semakan kesihatan perniagaan', hresults)),
        h('div', { class: 'foot' },
          h('ul', { class: 'legend', 'aria-label': 'Petunjuk warna' }, [['high', 'Kukuh (70+)'], ['mid', 'Perlu diperkemas (45–69)'], ['low', 'Perlu perhatian']].map(([b, t]) => h('li', { class: b }, h('i'), t))),
          h('span', {}, 'Skor tetap mengikut jawapan anda; AI hanya menulis cadangan. Bukan penilaian rasmi INSKEN.'))));
    } catch (e) {
      hresults.replaceChildren(h('div', { class: 'ex' }, h('h3', {}, 'Semakan tidak dapat disiapkan'), h('p', {}, 'Cuba semula sebentar lagi.')));
      herr.textContent = 'Ralat: ' + e.message; herr.classList.add('on');
    }
    hBtn.disabled = false; hBtn.firstChild.textContent = 'Semak sekarang';
  });
  const healthTab = h('div', { class: 'grid health' },
    h('div', { class: 'form' },
      AREAS.map(([, l], i) => field(l, hsel[i])),
      field('Tahun operasi', hyears), field('Negeri (pilihan)', hstate), field('Industri (pilihan)', hind, 'wide'),
      hBtn, herr),
    hresults);

  // ---- Floating "Tanya INSKEN" bubble: every page ----
  {
    const host = h('div', { id: 'insken-chat' });
    document.body.append(host);
    // the theme's smooth-scroll script cancels every wheel event and scrolls the page itself; it can't see the
    // chat log inside the shadow root, so keep wheel events here and let the browser scroll the log natively
    host.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    const root = host.attachShadow({ mode: 'open' });
    root.append(h('style', {}, CSS), h('style', {}, `
      :host{position:fixed;right:20px;bottom:100px;z-index:99999;display:block;background:none;border:0;padding:0}
      .fab{display:flex;align-items:center;gap:10px;height:56px;padding:0 22px 0 18px;border:0;border-radius:28px;background:#013238;color:#fff;font-weight:600;font-size:13px;letter-spacing:.04em;cursor:pointer;box-shadow:0 6px 20px rgba(1,50,56,.35);transition:background .2s,transform .2s}
      .fab:hover{background:#0a4a52;transform:translateY(-2px)}
      .fab svg{stroke:#b69562}
      .pop{position:absolute;right:0;bottom:70px;width:min(380px,calc(100vw - 32px));background:#fff;box-shadow:0 12px 40px rgba(0,0,0,.25);display:none;flex-direction:column}
      .pop.on{display:flex}
      .top{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#013238;color:#fff;font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;border-bottom:3px solid #b69562}
      .top button{background:none;border:0;color:#fff;cursor:pointer;width:32px;height:32px;display:grid;place-items:center}
      .pop .chat{display:flex;height:min(440px,60vh);border:0}
      @media(max-width:480px){:host{right:12px;bottom:90px}.fab span{display:none}.fab{padding:0 16px}}
    `));
    chatTab.style.display = 'flex';
    const pop = h('div', { class: 'pop', role: 'dialog', 'aria-label': 'Tanya INSKEN' },
      h('div', { class: 'top' }, 'Tanya INSKEN', h('button', { type: 'button', 'aria-label': 'Tutup', onclick: () => toggle(false) }, icon('x', 18))), chatTab);
    const fab = h('button', { class: 'fab', type: 'button', 'aria-label': 'Tanya INSKEN', 'aria-expanded': 'false', onclick: () => toggle() }, icon('chat', 24), h('span', {}, 'Tanya INSKEN'));
    const toggle = on => { on = on ?? !pop.classList.contains('on'); pop.classList.toggle('on', on); fab.setAttribute('aria-expanded', on); if (on) input.focus(); };
    root.append(pop, fab);
    openChat = () => toggle(true);
  }

  // ---- Inline section: data-mode "partners" = Direktori Usahawan, "programs" = Program page ----
  if (!mount) return;
  const root = mount.attachShadow({ mode: 'open' });
  root.append(h('style', {}, CSS));
  const [title, tab] = { partners: ['Cari rakan niaga dalam direktori', partnerTab], health: ['Semak kesihatan perniagaan anda', healthTab] }[mount.dataset.mode] || ['Semak program yang sesuai untuk anda', matchTab];
  root.append(h('div', { class: 'wrap' }, h('div', { class: 'head' }, h('h2', {}, title)), tab));

  // Coming from the health check: fill the matcher with those answers and run it once.
  if (tab === matchTab) {
    try {
      const hd = JSON.parse(sessionStorage.getItem('insken.handoff') || 'null');
      if (hd) { sessionStorage.removeItem('insken.handoff'); need.value = hd.need; years.value = hd.years; industry.value = hd.industry; state.value = hd.state; sales.value = hd.sales; goBtn.click(); }
    } catch {}
  }
})();
