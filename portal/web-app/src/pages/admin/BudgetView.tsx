// Bajet: the budget, how much was paid out and what is left, and a form to set the budget.
import { useEffect, useState, type FormEvent } from 'react';
import { rm } from '@/lib/format';
import type { Budget } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { admin } from './session';
import { card, cardH, field, label, Msg } from './ui';
import { useBudgetPreview } from './useBudgetPreview';

export const kpi = 'kpi rounded-lg border border-line bg-white px-6 py-4';
export const kpiLabel = 'text-sm text-ink-2';
export const kpiValue = 'block text-h1 leading-tight font-bold text-brand tabular-nums';

/** visit: goes up each time the tab is opened, so the figures are read again. */
export function BudgetView({ hidden, visit }: { hidden: boolean; visit: number }) {
  const [b, setB] = useState<Budget | null>(null);
  const preview = useBudgetPreview({ prefix: 'bj', start: '', previous: 0, cap: 0, onBudget: setB });
  useEffect(() => { if (!hidden) preview.load(true); }, [hidden, visit]); // eslint-disable-line react-hooks/exhaustive-deps
  function submit(ev: FormEvent) {
    ev.preventDefault();
    preview.submit((n, balance) => admin<Budget>('PUT', '/api/admin/budget', { jumlahBajet: n, bakiDiunjur: balance }));
  }
  return (
    <section id="v-bajet" className={card} hidden={hidden}>
      <h2 className={cardH}>Bajet</h2>
      <div className="kpis mb-6 grid grid-cols-3 gap-4 max-[760px]:grid-cols-1">
        <div className={kpi}><span className={kpiLabel}>Bajet</span><b className={kpiValue} id="bj-bajet">{b ? rm(b.jumlahBajet) : '-'}</b></div>
        <div className={kpi}><span className={kpiLabel}>Disalurkan</span><b className={kpiValue} id="bj-salur">{b ? rm(b.jumlahDisalurkan) : '-'}</b></div>
        <div className={kpi}><span className={kpiLabel}>Baki</span><b className={kpiValue} id="bj-baki">{b ? rm(b.baki) : '-'}</b></div>
      </div>
      <form id="bj-form" className="form form--one form--narrow grid max-w-[460px] grid-cols-1 gap-4" noValidate onSubmit={submit}>
        <div className={field}>
          <label className={label} htmlFor="bj-in">Jumlah bajet (RM)</label>
          <div className="affix flex items-center overflow-hidden rounded-md border border-input bg-white focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/50">
            <span className="px-3 font-semibold text-ink-2">RM</span>
            <Input type="number" id="bj-in" min={0} inputMode="decimal" className="rounded-none border-0 focus-visible:ring-0" {...preview.input} />
          </div>
          <p className="err m-0 text-sm text-no" id="bj-err" hidden={!preview.err}>{preview.err}</p>
          {preview.extras}
        </div>
        <div><Button type="submit" id="bj-go" disabled={preview.busy}>Simpan Bajet</Button></div>
        <Msg as="p" tone="ok" id="bj-ok" role="status" hidden={!preview.ok}>Bajet disimpan.</Msg>
      </form>
    </section>
  );
}
