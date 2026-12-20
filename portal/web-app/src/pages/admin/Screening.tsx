// What a screening produced: the verdict line with the AI summary and flags, the scorecard, the evidence table
// and the differences between declared and document values. The AI advises; staff decide.
import { fmtValue, pct, tarikh } from '@/lib/format';
import type { Config, FieldDef, Saringan } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AiMark } from '@/components/shared/bits';
import { barhead, DASH, ExtLink, hint, Msg, sr } from './ui';
import { safeUrl } from './session';

const tierName = (cfg: Config, id: string | null) => cfg.tiers.find((t) => t.id === id)?.ringkas || id || DASH;
const shown = (v: unknown) => (v === null || v === undefined ? DASH : String(v));
const fieldOf = (cfg: Config, key: string): FieldDef => [...cfg.profileFields, ...cfg.financialFields].find((f) => f.key === key) || { key, label: key, type: 'text' };
const CHIP: Record<string, string> = {
  LULUS: 'chip--LULUS bg-ok-bg text-ok', GAGAL: 'chip--GAGAL bg-no-bg text-no', 'T/B': 'chip--TB bg-[#EDEEF2] text-ink-2',
};
const th = 'bg-canvas px-3 py-2 text-left text-xs font-semibold text-ink-2';
const plainTh = 'border-b border-line bg-canvas p-3 text-left text-xs font-semibold text-ink-2';
const plainTd = 'border-b border-line px-3 py-3.5 align-top';

/** One line to decide from, then the AI's summary and the flags. */
export function Verdict({ cfg, s }: { cfg: Config; s: Saringan }) {
  const kc = s.kadSkor || ({} as Saringan['kadSkor']);
  const flags = s.bendera || [];
  const amaran = flags.filter((b) => b.tahap === 'amaran').length;
  const beza = (s.perbezaan || []).length;
  const ulasan = typeof s.ulasan === 'string' ? s.ulasan.replace(/\s*Keputusan muktamad[^.]*\.?\s*$/, '') : null;
  return (
    <>
      <p className="verdict mt-4 mb-0 text-h3 font-bold text-brand tabular-nums" id="d-verdict">
        {kc.tahapLayak ? 'Layak ' + tierName(cfg, kc.tahapLayak) : 'Tiada tahap layak'} · skor {shown(kc.skor)} · {flags.length ? flags.length + ' bendera' : 'tiada bendera'}
      </p>
      <h3 className={cn(barhead, 'mt-6')}>Ringkasan</h3>
      <p className={hint}><AiMark />Cadangan AI. Keputusan muktamad dibuat oleh staf.</p>
      {/* Older screenings have no 'ulasan': keep their one-paragraph summary until re-screened. */}
      {ulasan === null ? <p className="prewrap whitespace-pre-wrap">{s.ringkasan || DASH}</p> : (
        <dl className="sumlist mt-3 mb-4 grid grid-cols-[160px_minmax(0,1fr)] gap-x-4 gap-y-2 max-[600px]:grid-cols-1 max-[600px]:gap-0" id="d-ringkasan">
          <dt className="pt-0.5 text-sm text-ink-2">Kriteria</dt>
          <dd className="m-0 max-[600px]:mb-3">
            {(kc.perTier || []).map((t) => (
              <span key={t.tierId} className={cn('tchip mr-2 mb-1 inline-block rounded-full border px-3 py-0.5 text-sm font-semibold tabular-nums', t.layak ? 'ok border-[#A8D5C3] bg-ok-bg text-ok' : 'border-line bg-canvas')}>
                {t.ringkas} {t.lulus}/{t.jumlah}
              </span>
            ))}
          </dd>
          <dt className="pt-0.5 text-sm text-ink-2">Perbezaan dokumen</dt>
          <dd className="m-0 max-[600px]:mb-3">{beza ? `${beza} medan berbeza. Lihat "Perbezaan" di bawah.` : 'Tiada'}</dd>
          {ulasan && (<><dt className="pt-0.5 text-sm text-ink-2">Ulasan</dt><dd className="m-0 max-[600px]:mb-3">{ulasan}</dd></>)}
        </dl>
      )}
      <h3 className={barhead}>Bendera{!!flags.length && <span className="barhead__n text-sm font-normal text-ink-2"> · {amaran} amaran, {flags.length - amaran} maklumat</span>}</h3>
      {!flags.length && <p className={hint}>Tiada bendera.</p>}
      {flags.map((b, i) => (
        <Msg key={i} tone={b.tahap === 'amaran' ? 'warn' : 'info'}><strong>{b.tahap === 'amaran' ? 'Amaran: ' : 'Maklumat: '}</strong>{b.teks}</Msg>
      ))}
    </>
  );
}

// Scorecard: one full block per tier, stacked. On a phone each criteria row becomes a small grid.
function Scorecard({ cfg, s }: { cfg: Config; s: Saringan }) {
  const kc = s.kadSkor || ({} as Saringan['kadSkor']);
  const cell = 'border-b border-line px-3 py-2.5 align-top max-[600px]:block max-[600px]:w-auto max-[600px]:border-0 max-[600px]:p-0';
  return (
    <>
      <h3 className={barhead}>Kad skor</h3>
      <p>Tahap layak: <strong>{kc.tahapLayak ? tierName(cfg, kc.tahapLayak) : 'Tiada'}</strong>. Skor: <strong>{shown(kc.skor)}</strong>. Disaring {tarikh(s.at)} oleh {s.by || DASH}.</p>
      <div className="tiers mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
        {(kc.perTier || []).map((t, n) => {
          const nama = t.ringkas || tierName(cfg, t.tierId);
          const top = t.tierId === kc.tahapLayak;
          return (
            <section key={t.tierId} className={cn('tier w-full min-w-0 rounded-lg border border-line bg-white px-6 py-4 max-[600px]:p-3', top && 'is-top')} aria-labelledby={`tier-${n}`}>
              <div className="tier__head flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
                <h4 id={`tier-${n}`} className="m-0 text-h3 font-bold text-brand">{nama}</h4>
                {top && <span className="tag tag--top inline-block rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white">Tahap layak</span>}
                <span className="tier__res ml-auto max-[600px]:ml-0"><strong>{t.layak ? 'Layak' : 'Belum layak'}</strong></span>
                <span className="big text-h3 font-bold text-brand tabular-nums">{t.lulus} / {t.jumlah}</span>
              </div>
              <div className="bar mt-2 mb-1.5 h-1.5 overflow-hidden rounded-full bg-[#E3E5EC]" role="img" aria-label={`Pematuhan ${t.pematuhan}%`}>
                <i className="block h-full bg-brand" style={{ width: Math.max(0, Math.min(100, Number(t.pematuhan) || 0)) + '%' }} />
              </div>
              <p className={cn(hint, 'mt-0 mb-3')}>Pematuhan {pct(t.pematuhan)}.</p>
              <div className="relative overflow-x-auto">
                <table className="crit-t w-full border-collapse text-sm max-[600px]:block">
                  <caption className={sr}>Kriteria {nama}</caption>
                  <thead className="max-[600px]:sr-only">
                    <tr><th scope="col" className={th}>ID</th><th scope="col" className={th}>Kriteria</th><th scope="col" className={th}>Nilai</th><th scope="col" className={th}>Status</th></tr>
                  </thead>
                  <tbody className="max-[600px]:block">
                    {(t.rows || []).map((r) => (
                      <tr key={r.id} className="max-[600px]:grid max-[600px]:grid-cols-[auto_minmax(0,1fr)_auto] max-[600px]:gap-x-3 max-[600px]:gap-y-0.5 max-[600px]:border-b max-[600px]:border-line max-[600px]:py-3 max-[600px]:[grid-template-areas:'id_lab_lab'_'id_val_st']">
                        <td className={cn(cell, 'c-id w-[1%] font-semibold whitespace-nowrap max-[600px]:[grid-area:id]')} data-label="ID">{r.id}</td>
                        <td className={cn(cell, 'c-lab min-w-[300px] max-[600px]:min-w-0 max-[600px]:[grid-area:lab]')}>{r.label}<div className={hint}>Ambang: {r.ambang || DASH}</div></td>
                        <td className={cn(cell, "c-val w-[22%] [overflow-wrap:anywhere] max-[600px]:[grid-area:val] max-[600px]:before:text-xs max-[600px]:before:font-semibold max-[600px]:before:text-ink-2 max-[600px]:before:content-[attr(data-label)_':_']")} data-label="Nilai">{shown(r.nilai)}</td>
                        <td className={cn(cell, 'c-st w-[1%] whitespace-nowrap max-[600px]:[grid-area:st]')}>
                          <span className={cn('chip inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', CHIP[r.status] || 'chip--TIADA bg-warn-bg text-warn')}>{r.status}</span>
                          {r.kira === false && <span className={hint}> tidak dikira</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

// Values read from the documents with the page and quote they came from (F1).
function Evidence({ cfg, s, urls }: { cfg: Config; s: Saringan; urls: Record<string, string> }) {
  const rows = (['profil', 'kewangan'] as const).flatMap((part) => {
    const e = s.ekstrak?.[part];
    const fields = part === 'profil' ? cfg.profileFields : cfg.financialFields;
    return Object.entries(e?.meta || {}).filter(([, m]) => m?.bukti).map(([k, m]) => {
      const b = m.bukti!;
      const f = fields.find((x) => x.key === k) || ({ key: k, label: k, type: 'text' } as FieldDef);
      const slot = cfg.docSlots.find((x) => x.id === b.slot);
      const url = safeUrl(urls[b.slot]);
      const where = (slot ? slot.label : b.slot) + (b.halaman ? ', ms ' + b.halaman : '');
      return (
        <tr key={part + k}>
          <td className={plainTd}>{f.label}</td>
          <td className={plainTd}>{fmtValue(f, e!.values[k])}</td>
          <td className={plainTd}>{b.petikan ? <q className="italic">{b.petikan}</q> : DASH}<div className={hint}>{url ? <ExtLink url={url + (b.halaman ? '#page=' + b.halaman : '')}>{where}</ExtLink> : where}</div></td>
        </tr>
      );
    });
  });
  return (
    <>
      <h3 className={barhead}>Bukti dokumen</h3>
      {!rows.length ? <p className={hint}>Tiada petikan bukti untuk saringan ini.</p> : (
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse text-sm" id="bukti">
            <caption className={sr}>Bukti dokumen bagi nilai yang diekstrak</caption>
            <thead><tr><th scope="col" className={plainTh}>Medan</th><th scope="col" className={plainTh}>Nilai</th><th scope="col" className={plainTh}>Petikan dan sumber</th></tr></thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function Screening({ cfg, s, urls }: { cfg: Config; s: Saringan; urls: Record<string, string> }) {
  const diff = s.perbezaan || [];
  return (
    <>
      <Scorecard cfg={cfg} s={s} />
      <Evidence cfg={cfg} s={s} urls={urls} />
      <h3 className={barhead}>Perbezaan: diisytihar dengan dokumen</h3>
      {!diff.length ? <p className={hint}>Tiada perbezaan.</p> : (
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead><tr><th scope="col" className={plainTh}>Medan</th><th scope="col" className={plainTh}>Diisytihar</th><th scope="col" className={plainTh}>Dalam dokumen</th></tr></thead>
            <tbody>
              {diff.map((x) => {
                const f = fieldOf(cfg, x.medan);
                return <tr key={x.medan}><td className={plainTd}>{x.label || f.label}</td><td className={plainTd}>{fmtValue(f, x.diisytihar)}</td><td className={plainTd}>{fmtValue(f, x.diekstrak)}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
