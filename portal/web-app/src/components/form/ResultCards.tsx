// The two result cards a pemohon sees: eligibility (from POST /api/check) and documents (type, size, present or not).
import type { ReactNode } from 'react';
import type { CheckResult, DocSlot } from '@/lib/types';
import { bytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Note } from '@/components/shared/bits';
import type { Files } from './DocSlots';

const card = (good: boolean) => cn('result h-full rounded-lg border border-t-4 border-line bg-white p-6', good ? 'ok border-t-ok' : 'no border-t-no');
const tag = 'tag inline-block text-xs font-bold tracking-[0.08em] text-ink-2 uppercase';
const h4 = (good: boolean) => cn('mt-1 mb-2 text-h2 font-bold', good ? 'text-ok' : 'text-no');

function CkItem({ mark, main, small }: { mark: 'y' | 'x' | 'q'; main: ReactNode; small: string }) {
  const sign = { y: '✓', x: '✗', q: '?' }[mark];
  const colour = { y: 'text-ok', x: 'text-no', q: 'text-warn' }[mark];
  return (
    <li className="grid grid-cols-[24px_1fr] gap-2 border-t border-line py-2 text-sm">
      <span className={cn(mark, 'font-bold', colour)} aria-hidden="true">{sign}</span>
      <div>{main}<small className="st-txt block text-sm text-ink-2">{small}</small></div>
    </li>
  );
}

/** Keputusan 1: the tier the figures reach, or "Belum layak". A guide only; the final category is the staff decision. */
export function ResultCard({ r }: { r: CheckResult }) {
  const ok = !!r.sesuai;
  const t = r.tahap;
  const amaran = (r.bendera || []).filter((b) => b.tahap === 'amaran');
  const info = (r.bendera || []).filter((b) => b.tahap !== 'amaran');
  return (
    <div className={card(ok)} id="kad-kelayakan">
      <span className={tag}>Keputusan 1 · Kelayakan</span>
      <h4 id="kad-tajuk" className={h4(ok)}>{ok && t ? `Layak: ${t.ringkas}` : 'Belum layak'}</h4>
      {ok && t && <p id="kad-tahap" className="kad-ayat m-0">Anda layak {t.ringkas} ({t.nama}). Tempoh sah {t.sah}, yuran {t.yuran}.</p>}
      {r.sebab && <p className="sebab mt-3 mb-0" id="kad-sebab">{r.sebab}</p>}
      {!!r.semua?.length && (
        <div className="pills mt-3 flex flex-wrap gap-1.5" id="kad-pill">
          {r.semua.map((s) => (
            <span key={s.id} data-tahap={s.id}
              className={cn('pill inline-flex min-h-6 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', s.layak ? 'ok bg-ok-bg text-ok' : 'g bg-[#EDEEF2] text-ink-2')}>
              {s.ringkas}{s.layak ? ' ✓' : ''}
            </span>
          ))}
        </div>
      )}
      {/* Warnings stay as their own notes; the information notes become one short list. */}
      {amaran.map((b, i) => <Note key={i} className="note mt-3 mb-0">{b.teks}</Note>)}
      {!!info.length && (
        <Note tone="info" className="note info kad-naik mt-4 mb-0">
          <strong>{ok ? 'Untuk naik tahap' : 'Catatan'}</strong>
          <ul className="mt-1 mb-0 list-disc pl-6">{info.map((b, i) => <li key={i} className="mb-1">{b.teks}</li>)}</ul>
        </Note>
      )}
      {/* The rule-by-rule detail is there for whoever wants it, folded by default. */}
      {!!r.kriteria?.length && (
        <details className="kad-butiran mt-4 border-t border-line pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-brand">Lihat butiran semakan ({r.kriteria.length} kriteria)</summary>
          <ul className="ck mt-2 mb-0 list-none p-0" id="kad-kriteria">
            {r.kriteria.map((k) => (
              <CkItem key={k.id} mark={k.status === 'LULUS' ? 'y' : k.status === 'GAGAL' ? 'x' : 'q'}
                main={<><span className="lbl-id font-semibold">{k.id} </span>{k.label}</>} small={k.status} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Keputusan 2: which documents were picked. The content of a document is not read here. */
export function DocCard({ slots, files, problems }: { slots: DocSlot[]; files: Files; problems?: Record<string, string> }) {
  const n = slots.filter((s) => files[s.id]).length;
  const lengkap = n === slots.length;
  return (
    <div className={card(lengkap)} id="kad-dokumen">
      <span className={tag}>Keputusan 2 · Dokumen</span>
      <h4 id="kad-dok-tajuk" className={h4(lengkap)}>{lengkap ? 'Dokumen lengkap' : 'Dokumen belum lengkap'}</h4>
      <div id="kad-dok-kira">{n} daripada {slots.length} dokumen diterima.</div>
      <ul className="ck mt-4 mb-0 list-none p-0">
        {slots.map((s) => {
          const f = files[s.id];
          return <CkItem key={s.id} mark={f ? 'y' : 'x'} main={s.label} small={f ? `${f.name} (${bytes(f.size)})` : problems?.[s.id] || 'Belum dimuat naik'} />;
        })}
      </ul>
    </div>
  );
}
