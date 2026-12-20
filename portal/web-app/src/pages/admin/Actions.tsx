// What staff can do in the drawer: ask the documents, send the application back, decide, make the report.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/api';
import { rm, tarikh } from '@/lib/format';
import type { AdminDetail, ApplicationRecord, Config } from '@/lib/types';
import { notify } from '@/components/shared/bits';
import { confirm } from '@/components/shared/confirm';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { admin, appPath, is403 } from './session';
import { barhead, DASH, ExtLink, field, hint, label, Msg } from './ui';
import { useBudgetPreview } from './useBudgetPreview';

const box = 'my-3 rounded-lg border border-line px-4 py-3';
const summary = 'cursor-pointer font-semibold text-brand';
const form1 = 'form form--one mt-3 grid grid-cols-1 gap-4';
const errCls = 'err m-0 text-sm text-no';

// F6: ask a question about this application's documents. Nothing is stored.
export function Ask({ id }: { id: string }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<{ n: number; soalan: string; jawapan?: string; ralat?: string }[]>([]);
  const input = useRef<HTMLInputElement | null>(null);
  const count = useRef(0);
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const soalan = q.trim();
    if (!soalan) { input.current?.focus(); return; }
    const n = ++count.current;
    const put = (patch: object) => setLog((l) => l.map((x) => (x.n === n ? { ...x, ...patch } : x)));
    setBusy(true);
    setLog((l) => [{ n, soalan }, ...l]);
    try {
      const r = await admin<{ jawapan: string }>('POST', appPath(id, '/tanya'), { soalan });
      put({ jawapan: r.jawapan }); setQ('');
    } catch (e) { if (!is403(e)) put({ ralat: errorText(e) }); }
    setBusy(false);
  }
  return (
    <details className={`ask ${box}`}>
      <summary className={summary}>Tanya dokumen (AI)</summary>
      <p className={hint}>Jawapan daripada dokumen yang dimuat naik sahaja, dengan rujukan muka surat. Semak sendiri sebelum bergantung padanya.</p>
      <form className={form1} id="tanya-form" noValidate onSubmit={submit}>
        <div className={field}>
          <label className={label} htmlFor="tanya-q">Soalan tentang dokumen permohonan ini</label>
          <Input ref={input} type="text" id="tanya-q" maxLength={300} autoComplete="off" placeholder="Contoh: Berapakah jumlah hasil dalam akaun beraudit?" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div><Button type="submit" variant="outline" size="sm" id="tanya-go" disabled={busy} aria-busy={busy || undefined}>Tanya</Button></div>
        <div id="tanya-log" role="log" aria-live="polite">
          {log.map((x) => (
            <div key={x.n} className="qa mt-2 border-t border-line pt-2">
              <p className="my-2"><strong>Soalan: </strong>{x.soalan}</p>
              {x.jawapan !== undefined ? <p className="prewrap my-2 whitespace-pre-wrap">{x.jawapan}</p> : x.ralat ? <p className={errCls}>{x.ralat}</p> : <p className={hint}>Membaca dokumen…</p>}
            </div>
          ))}
        </div>
      </form>
    </details>
  );
}

// F10: send the application back to the pemohon with a note.
export function GiveBack({ id, onDone }: { id: string; onDone(): void }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement | null>(null);
  const go = useRef<HTMLButtonElement | null>(null);
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setErr('');
    if (!note.trim()) { setErr('Nyatakan apa yang perlu dibetulkan.'); area.current?.focus(); return; }
    const yes = await confirm({ title: 'Kembalikan kepada pemohon?', ok: 'Kembalikan', text: 'Pemohon akan menerima e-mel dengan catatan ini dan boleh menghantar semula. Status menjadi "Perlu pembetulan".' });
    if (!yes) { go.current?.focus(); return; }
    setBusy(true);
    try {
      await admin('POST', appPath(id, '/kembalikan'), { catatan: note.trim() });
      notify('Dikembalikan kepada pemohon: ' + id);
      onDone();
    } catch (e) { setBusy(false); if (!is403(e)) setErr(errorText(e)); }
  }
  return (
    <details className={`giveback ${box}`}>
      <summary className={summary}>Kembalikan untuk pembetulan</summary>
      <form className={form1} id="kb-form" noValidate onSubmit={submit}>
        <div className={field}>
          <label className={label} htmlFor="kb-catatan">Perlu dibetulkan (dihantar kepada pemohon)</label>
          <Textarea ref={area} id="kb-catatan" rows={2} maxLength={1000} className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
          <p className={errCls} id="kb-err" role="alert" hidden={!err}>{err}</p>
        </div>
        <div><Button ref={go} type="submit" variant="outline" id="kb-go" disabled={busy} aria-busy={busy || undefined}>Kembalikan kepada Pemohon</Button></div>
      </form>
    </details>
  );
}

/** The decision form. onSaved gets the record as the API stored it. */
export function Decision({ cfg, rec, onSaved }: { cfg: Config; rec: ApplicationRecord; onSaved(rec: ApplicationRecord): void }) {
  const kc = rec.saringan?.kadSkor;
  const k = rec.keputusan;
  const [kat, setKat] = useState<string>(k?.kategori || kc?.tahapLayak || 'tidak_layak');
  const [cat, setCat] = useState(k?.catatan || '');
  const [saving, setSaving] = useState(false);
  const start = k && k.jumlahDisalurkan !== undefined ? k.jumlahDisalurkan : 0;
  const preview = useBudgetPreview({ prefix: 'k', start: String(start), previous: Number(start), cap: cfg.hadSalur });
  useEffect(() => { preview.load(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function submit(ev: FormEvent) {
    ev.preventDefault();
    preview.submit(async (n, balance) => {
      setSaving(true);
      try {
        const res = await admin<{ record: ApplicationRecord }>('POST', appPath(rec.id, '/decision'), { kategori: kat, catatan: cat.trim(), jumlahDisalurkan: n, bakiDiunjur: balance });
        notify(`Keputusan disimpan: ${rec.id} · ${cfg.kategori.find((x) => x.id === kat)?.label || kat}${n ? ' · ' + rm(n) : ''}`);
        onSaved(res.record);
      } finally { setSaving(false); }
    });
  }
  return (
    <>
      <h3 className={barhead}>Keputusan</h3>
      {k && <Msg as="p" tone="ok">Disahkan {tarikh(k.at)} oleh {k.by || DASH}.</Msg>}
      <form className="form form--one grid max-w-[760px] grid-cols-1 gap-4" id="k-form" noValidate onSubmit={submit}>
        <div className="k-row grid grid-cols-2 items-start gap-x-6 gap-y-4 max-[700px]:grid-cols-1">
          <div className={field}>
            <label className={label} htmlFor="k-kat">Kategori</label>
            <NativeSelect id="k-kat" value={kat} disabled={saving} onChange={(e) => setKat(e.target.value)}>
              {cfg.kategori.map((x) => <NativeSelectOption key={x.id} value={x.id}>{x.label}</NativeSelectOption>)}
            </NativeSelect>
          </div>
          <div className={field}>
            <label className={label} htmlFor="k-amt">Jumlah disalurkan (RM)</label>
            <div className="affix flex items-center overflow-hidden rounded-md border border-input bg-white focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/50">
              <span className="px-3 font-semibold text-ink-2">RM</span>
              <Input type="number" id="k-amt" min={0} inputMode="decimal" className="rounded-none border-0 focus-visible:ring-0" {...preview.input} />
            </div>
            <p className={errCls} id="k-err" hidden={!preview.err}>{preview.err}</p>
            {preview.extras}
          </div>
        </div>
        <div className={field}>
          <label className={label} htmlFor="k-cat">Catatan</label>
          <Textarea id="k-cat" rows={3} className="min-h-20" value={cat} disabled={saving} onChange={(e) => setCat(e.target.value)} />
        </div>
        <div><Button type="submit" id="k-go" disabled={preview.busy}>Simpan Keputusan</Button></div>
        <Msg as="p" tone="ok" id="k-ok" role="status" hidden={!preview.ok}>Keputusan disimpan.</Msg>
      </form>
    </>
  );
}

export function Report({ id, urls, onError }: { id: string; urls: AdminDetail['laporanUrl']; onError(msg: string): void }) {
  const [links, setLinks] = useState(urls);
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true); onError('');
    try { setLinks(await admin<NonNullable<AdminDetail['laporanUrl']>>('POST', appPath(id, '/report'), {})); } catch (e) { if (!is403(e)) onError(errorText(e)); }
    setBusy(false);
  }
  return (
    <>
      <h3 className={barhead}>Laporan</h3>
      <Button type="button" variant="outline" id="btn-lap" disabled={busy} onClick={make}>Jana Laporan</Button>
      <p id="lap-links" className="laplinks m-0 ml-3 inline-block">
        {links && (<><ExtLink url={links.pptx}>Muat turun PPTX</ExtLink>{'   '}<ExtLink url={links.pdf}>Muat turun PDF</ExtLink></>)}
      </p>
    </>
  );
}
