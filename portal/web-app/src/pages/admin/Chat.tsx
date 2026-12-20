// Pembantu SEMy on the dashboard, staff only, test environment only. Two modes that share no history:
// an embedded Amazon Quick chat (when the API gives an agent), or a plain summary without AI.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { rm } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { admin } from './session';

interface Summary { total: number; pending: number; month: string; monthly: number; states: [string, number][]; seb: number; seac: number; budget: { jumlahBajet: number; jumlahDisalurkan: number; baki: number } }
interface ChatData { summary?: Summary; agentId?: string; embedUrl?: string }
interface QuickSdk { createEmbeddingContext(): Promise<{ embedQuickChat(frame: object, options: object): Promise<unknown> }> }

const CHOICES = ['Ringkasan', 'Baki bajet', 'Mengikut negeri', 'SE.Ac dan SE.B'];
const START = { status: '', mode: 'Dashboard', basic: false, embed: false, retry: false, log: [] as { text: string; mine: boolean }[] };
// One embedding context for the page, as the SDK asks.
let context: Awaited<ReturnType<QuickSdk['createEmbeddingContext']>> | null = null;

function answer(d: Summary, q: string): string {
  const b = d.budget;
  if (/bajet|baki|disalurkan|budget/i.test(q)) return `Jumlah bajet ${rm(b.jumlahBajet)}\nDisalurkan ${rm(b.jumlahDisalurkan)}\nBaki ${rm(b.baki)}`;
  if (/negeri|state/i.test(q)) return d.states.map((x) => `${x[0]} · ${x[1]}`).join('\n') || 'Belum ada permohonan.';
  if (/se\.?ac|se\.?b\b|kategori/i.test(q)) return `SE.Ac · ${d.seac}\nSE.B · ${d.seb}\nMengikut keputusan atau saringan terkini.`;
  if (/bulan ini|this month/i.test(q)) return `${d.month} · ${d.monthly} permohonan.`;
  if (/ringkasan|keseluruhan|menunggu|belum disaring|jumlah permohonan|pending|summary/i.test(q)) return `${d.total} permohonan keseluruhan.\n${d.pending} menunggu saringan.\nBaki bajet ${rm(b.baki)}.`;
  return 'Dalam mod ringkasan, pilih topik di bawah atau tanya tentang permohonan bulan ini.';
}

/** visible: the dashboard tab is open in the test environment. Leaving it clears the conversation. */
export function Chat({ visible }: { visible: boolean }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(START);
  const [text, setText] = useState('');
  const [mountKey, setMountKey] = useState(0);
  const gen = useRef(0);
  const loaded = useRef(false);
  const timer = useRef(0);
  const summary = useRef<Summary | null>(null);
  const el = useRef<{ open: HTMLButtonElement | null; min: HTMLButtonElement | null; input: HTMLInputElement | null; log: HTMLDivElement | null; mount: HTMLDivElement | null }>({ open: null, min: null, input: null, log: null, mount: null });

  function reset() {
    gen.current++;
    window.clearTimeout(timer.current);
    loaded.current = false; summary.current = null;
    setText(''); setS(START); setMountKey((k) => k + 1);
  }
  function minimise(focus = true) {
    setOpen(false);
    if (focus && visible) requestAnimationFrame(() => el.current.open?.focus());
  }
  function fail(id: number) {
    if (gen.current !== id) return;
    reset();
    setS({ ...START, status: 'Sembang tidak tersedia. Dashboard masih boleh digunakan.', retry: true });
  }
  async function embed(data: ChatData, id: number) {
    const url = new URL(data.embedUrl || '');
    if (url.origin !== 'https://ap-southeast-2.quicksight.aws.amazon.com' || !/^\/embedding\/[^/]+\/quick\/chat(\/|$)/.test(url.pathname) || !data.agentId) throw new Error('Sembang tidak sah');
    // A test can put its own SDK on the window; otherwise the real one is loaded only now.
    const sdk = ((window as unknown as { QuickSightEmbedding?: QuickSdk }).QuickSightEmbedding || (await import('amazon-quicksight-embedding-sdk'))) as QuickSdk;
    if (gen.current !== id) return;
    if (!context) context = await sdk.createEmbeddingContext();
    if (gen.current !== id) return;
    const mount = el.current.mount;
    if (!mount) return;
    setS((x) => ({ ...x, embed: true, mode: 'AWS Quick · Dashboard SEMy' }));
    const ready = () => { if (gen.current !== id) return; window.clearTimeout(timer.current); setS((x) => ({ ...x, status: '' })); };
    await context.embedQuickChat({
      url: data.embedUrl, container: mount, width: '100%', height: '100%',
      onChange: (e: { eventLevel?: string; eventName?: string }) => { if (e.eventLevel === 'ERROR') fail(id); else if (e.eventName === 'FRAME_LOADED') ready(); },
    }, {
      agentOptions: { fixedAgentId: data.agentId },
      promptOptions: { allowFileAttachments: false, showAgentKnowledgeBoundary: false, showWebSearch: false, showChatHistory: false, enablePrivateMode: true, showPromptArea: true },
      onMessage: (e: { eventName?: string }) => {
        if (id !== gen.current) return;
        if (e.eventName === 'ERROR_OCCURRED') fail(id);
        if (e.eventName === 'CONTENT_LOADED') ready();
      },
    });
    const frame = mount.querySelector('iframe');
    if (frame) frame.title = 'Sembang AWS Quick untuk dashboard SEMy';
  }
  async function start() {
    reset();
    loaded.current = true;
    const id = gen.current;
    setS({ ...START, status: 'Memuatkan pembantu…' });
    timer.current = window.setTimeout(() => fail(id), 30000);
    try {
      const data = await admin<ChatData>('GET', '/api/admin/dashboard/chat');
      if (id !== gen.current) return;
      if (!data.summary) { await embed(data, id); return; }
      window.clearTimeout(timer.current);
      summary.current = data.summary;
      setS({ ...START, mode: 'Ringkasan tanpa AI · Semua data', basic: true,
        log: [{ text: 'Hai! Pilih topik atau taip soalan ringkas. Angka diambil semasa sembang dibuka, tanpa penapis dashboard.', mine: false }] });
      requestAnimationFrame(() => el.current.input?.focus());
    } catch { fail(id); }
  }
  function ask(q: string) {
    const d = summary.current;
    if (!d || !q) return;
    setS((x) => ({ ...x, log: [...x.log, { text: q, mine: true }, { text: answer(d, q), mine: false }] }));
    setText('');
    el.current.input?.focus();
  }
  function show() {
    setOpen(true);
    requestAnimationFrame(() => (summary.current ? el.current.input : el.current.min)?.focus());
    if (!loaded.current) void start();
  }
  // Leaving the dashboard removes the chat.
  useEffect(() => { if (!visible) { reset(); setOpen(false); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  // The newest line stays in view.
  useEffect(() => { const l = el.current.log; if (l) l.scrollTop = l.scrollHeight; }, [s.log]);

  const headBtn = 'size-10 rounded-md border-0 bg-transparent text-2xl text-white hover:bg-white/10';
  return (
    <div id="chat" hidden={!visible} className="fixed right-[max(16px,env(safe-area-inset-right))] bottom-[max(16px,env(safe-area-inset-bottom))] z-60">
      <button id="chat-open" type="button" ref={(e) => { el.current.open = e; }} hidden={open} aria-label="Buka Pembantu SEMy" aria-controls="chat-panel" aria-expanded={open} onClick={show}
        className="flex items-center gap-3 rounded-full border-0 bg-brand px-6 py-3 text-white shadow-float transition-colors hover:bg-brand-hover max-[600px]:p-3">
        <svg className="text-leaf" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 3h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-9l-6 3v-3a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3Z" />
          <path d="M7 11h2m2 0h2m2 0h2" />
        </svg>
        <span className="text-base font-semibold max-[600px]:hidden">Pembantu SEMy</span>
      </button>
      <section id="chat-panel" role="dialog" aria-labelledby="chat-title" hidden={!open} onKeyDown={(e) => { if (e.key === 'Escape') minimise(); }}
        className="flex h-[min(610px,calc(100vh-40px))] max-h-[calc(100dvh-40px)] w-[min(420px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg bg-white shadow-[var(--shadow-float),0_0_0_1px_var(--color-line)]">
        <div className="chat-head flex items-center gap-3 bg-brand py-3 pr-3 pl-6 text-white">
          <div className="flex-1"><strong id="chat-title">Pembantu SEMy</strong><small id="chat-mode" className="block text-xs text-[#C9CBE6]">{s.mode}</small></div>
          <button type="button" id="chat-min" ref={(e) => { el.current.min = e; }} className={headBtn} aria-label="Minimumkan sembang" onClick={() => minimise()}>−</button>
          <button type="button" id="chat-close" className={headBtn} aria-label="Tutup dan kosongkan sembang" onClick={() => { reset(); minimise(); }}>×</button>
        </div>
        <div id="chat-status" role="status" className={cn('text-sm', s.status && 'p-4')}>{s.status}</div>
        <Button type="button" size="sm" id="chat-retry" className="mx-auto" hidden={!s.retry} onClick={() => { el.current.min?.focus(); void start(); }}>Cuba lagi</Button>
        <div id="chat-embed" hidden={!s.embed} className="min-h-0 flex-1 [&_iframe]:block [&_iframe]:border-0">
          <div key={mountKey} ref={(e) => { el.current.mount = e; }} style={{ height: '100%' }} />
        </div>
        <div id="chat-basic" hidden={!s.basic} className="flex min-h-0 flex-1 flex-col">
          <div id="chat-log" role="log" aria-label="Perbualan" ref={(e) => { el.current.log = e; }} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-canvas p-4">
            {s.log.map((m, i) => (
              <p key={i} className={cn('mt-0 mb-3 w-fit max-w-[92%] border px-4 py-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]',
                m.mine ? 'chat-me ml-auto rounded-[12px_12px_4px_12px] border-brand bg-brand text-white' : 'chat-answer rounded-[12px_12px_12px_4px] border-line bg-white')}>{m.text}</p>
            ))}
          </div>
          <div id="chat-choices" className="flex flex-wrap gap-1.5 px-4 pt-3 [@media(max-height:450px)]:hidden">
            {CHOICES.map((c) => <button key={c} type="button" className="rounded-full border border-line-2 bg-white px-3 py-1.5 text-sm font-semibold text-brand transition-colors hover:bg-info-bg" onClick={() => ask(c)}>{c}</button>)}
          </div>
          <form id="chat-form" className="flex gap-2 px-4 py-3" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text.trim()); }}>
            <Input id="chat-input" ref={(e) => { el.current.input = e; }} className="min-w-0 flex-1" aria-label="Soalan dashboard" placeholder="Tanya tentang dashboard…" maxLength={300} required autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" size="sm" className="h-11">Hantar</Button>
          </form>
        </div>
      </section>
    </div>
  );
}
