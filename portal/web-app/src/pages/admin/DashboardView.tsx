// Dashboard: four tiles that follow the list filters, the overall budget, and the Amazon Quick dashboard in a frame.
import { useQuery } from '@tanstack/react-query';
import { errorText } from '@/lib/api';
import { rm } from '@/lib/format';
import type { AdminItem, Budget } from '@/lib/types';
import { cn } from '@/lib/utils';
import { kpi, kpiLabel, kpiValue } from './BudgetView';
import { admin, is403 } from './session';
import { card, cardH, hint, Msg } from './ui';

/** rows: the list after its filters. filtered: any filter is set. visit: goes up each time the tab is opened. */
export function DashboardView({ hidden, visit, items, rows, filtered }: { hidden: boolean; visit: number; items: AdminItem[]; rows: AdminItem[]; filtered: boolean }) {
  const on = !hidden;
  const budget = useQuery({ queryKey: ['admin', 'dash-budget', visit], enabled: on, gcTime: 0, queryFn: () => admin<Budget>('GET', '/api/admin/budget') });
  const dash = useQuery({ queryKey: ['admin', 'dash', visit], enabled: on, gcTime: 0, queryFn: () => admin<{ embedUrl?: string }>('GET', '/api/admin/dashboard') });
  const url = dash.data?.embedUrl;
  const https = /^https:\/\//i.test(url || '');
  const msg = dash.isError ? (is403(dash.error) ? '' : errorText(dash.error)) : dash.data && !https ? 'Dashboard tidak tersedia.' : '';
  const by = (s: string) => rows.filter((a) => a.status === s).length;
  const b = budget.data;
  return (
    <section id="v-dashboard" className={card} hidden={hidden}>
      <h2 className={cardH}>Dashboard</h2>
      <p className={hint} id="d-scope">
        {filtered ? `Angka permohonan mengikut tapisan di tab Permohonan (${rows.length} daripada ${items.length}).` : 'Angka permohonan: semua permohonan.'}
      </p>
      <div className="kpis kpis--4 my-4 grid grid-cols-4 gap-4 max-[760px]:grid-cols-2" id="d-kpi">
        {([['Jumlah permohonan', rows.length], ['Menunggu saringan', by('DIHANTAR')], ['Disaring', by('DISARING')], ['Disahkan', by('DISAHKAN')]] as [string, number][]).map(([t, n]) => (
          <div key={t} className={kpi}><span className={kpiLabel}>{t}</span><b className={kpiValue}>{n}</b></div>
        ))}
      </div>
      <p className={hint} id="d-bajet">{b ? `Bajet keseluruhan (tidak ditapis): ${rm(b.jumlahBajet)}, disalurkan ${rm(b.jumlahDisalurkan)}, baki ${rm(b.baki)}.` : ''}</p>
      <Msg tone="info" id="dash-msg" hidden={!msg}>{msg}</Msg>
      <div id="quick-embed" hidden={!!dash.data && !https}
        className={cn('dash-slot', https ? 'has-frame block' : 'grid min-h-[420px] place-items-center rounded-lg border border-dashed border-line-2 p-6 text-center text-ink-2')}>
        <iframe className="dash block h-[700px] w-full rounded-lg border border-line" id="dash" title="Dashboard Amazon Quick" hidden={!https} src={https ? url : undefined} />
      </div>
    </section>
  );
}
