// Page 3 of the application form: documents, the two result cards, the declaration, the progress list.
import { bytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DocSlots } from '@/components/form/DocSlots';
import { DocCard, ResultCard } from '@/components/form/ResultCards';
import { Skeleton } from '@/components/ui/skeleton';
import { AiMark } from '@/components/shared/bits';
import type { Borang } from './useBorang';
import { barhead, hint } from './styles';

const ST: Record<string, [string, string]> = { ok: ['Siap', 'text-ok'], bad: ['Gagal', 'text-no'], run: ['Sedang...', 'text-warn'], wait: ['Menunggu', 'text-ink-2'] };

// Keputusan 1 while the check runs (or when it failed): the card with a placeholder or the plain error text.
function WaitingCard({ error }: { error: string }) {
  return (
    <div className="result h-full rounded-lg border border-t-4 border-line bg-white p-6" id="kad-kelayakan">
      <span className="tag inline-block text-xs font-bold tracking-[0.08em] text-ink-2 uppercase">Keputusan 1 · Kelayakan</span>
      {error
        ? <p id="kad-sebab" className="my-4">{error}</p>
        : <div role="status" aria-label="Memuatkan" className="mt-3 grid gap-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-2/3" /></div>}
    </div>
  );
}

export function DocPage({ b }: { b: Borang }) {
  const { cfg, docs, flagged, sub } = b;
  return (
    <div data-p="3" id="p3" hidden={b.hal !== 3}>
      <div className={barhead} id="h-p3" tabIndex={-1}>Dokumen</div>
      <p className={cn(hint, 'my-4')} id="doc-lead">
        {`Muat naik dokumen anda. Jenis fail: PDF, JPG atau PNG, paling besar ${bytes(cfg.upload.maxBytes)} setiap fail. Fail dari laman utama tidak disimpan, sila pilih semula.`}
      </p>
      <DocSlots api={docs} slots={cfg.docSlots} upload={cfg.upload} prefix="doc" id="f-slots" onChange={b.onSlot} />
      <div className={barhead}>Semakan Sebelum Hantar</div>
      <div className="grid2 grid grid-cols-2 gap-6 max-[900px]:grid-cols-1" id="f-hasil">
        {b.check ? <ResultCard r={b.check} /> : <WaitingCard error={b.checkErr} />}
        <DocCard slots={b.wajib} files={docs.files} problems={docs.problems} />
      </div>
      <label className="opt akuan mt-4 flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-line-2 bg-white p-3 text-sm font-normal has-[input:checked]:border-brand has-[input:checked]:bg-info-bg" htmlFor="akuan">
        <input type="checkbox" id="akuan" ref={b.akuanRef} checked={b.akuan} onChange={(e) => b.setAkuan(e.target.checked)} className="m-0 size-6 shrink-0 accent-brand" />
        {' '}Saya mengesahkan maklumat yang diberikan adalah benar.
      </label>
      <div id="hantar-prog" hidden={!b.progShown}>
        <div className={barhead}>Kemajuan</div>
        <ul className="proglist mt-4 mb-0 list-none p-0" id="prog" aria-live="polite">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3 border-t border-line py-1.5 text-sm">
              <span className={cn('st min-w-[70px] font-semibold', it.s, ST[it.s][1])}>{ST[it.s][0]}</span>{it.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="docwarn my-3 rounded-md border border-[#F0D9AE] bg-warn-bg px-4 py-3 text-sm" id="doc-semak" role="status" hidden={!flagged.length}>
        <p className="docwarn__h m-0 mb-2 text-base font-bold text-warn"><AiMark />Dokumen mungkin tidak sepadan</p>
        <ul className="docwarn__list m-0 mb-2 list-none p-0">
          {flagged.map((s) => (
            <li key={s.id} className="flex flex-col border-t border-[#F0D9AE] py-2 last:border-b">
              <strong>{s.label}</strong><span className="text-ink-2">{'Fail ini nampak seperti: ' + (sub?.semak[s.id]?.dikesan ?? '') + '.'}</span>
            </li>
          ))}
        </ul>
        <p className="m-0">Tukar fail atau hantar seperti sedia ada.</p>
      </div>
      <p className="err err-box mt-4 text-no" id="hantar-err" role="alert" hidden={!b.err}>{b.err}</p>
    </div>
  );
}
