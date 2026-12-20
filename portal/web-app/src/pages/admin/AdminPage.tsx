// Ruang admin: Permohonan (list and detail drawer), Bajet, Dashboard.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useConfig, errorText } from '@/lib/api';
import type { AdminItem, Config } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PocBar } from '@/components/shell/PocBar';
import { Brand } from '@/components/shell/SiteHeader';
import { BudgetView } from './BudgetView';
import { Chat } from './Chat';
import { DashboardView } from './DashboardView';
import { Drawer } from './Drawer';
import { ListView } from './ListView';
import { anyFilter, applyFilters, nextSort, START_FILTERS, type Filters, type Sort } from './listing';
import { admin, auth, is403, LOGIN, toLogin } from './session';
import { Msg, sr } from './ui';

type View = 'senarai' | 'bajet' | 'dashboard';
const TABS: [View, string][] = [['senarai', 'Permohonan'], ['bajet', 'Bajet'], ['dashboard', 'Dashboard']];
const tab = 'rounded-full border-0 bg-transparent px-4 py-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-canvas hover:text-brand';

export function AdminPage() {
  const signedIn = auth.signedIn();
  // Without a staff session this page is not for you.
  useEffect(() => { if (!signedIn) location.replace(LOGIN); }, [signedIn]);
  const config = useConfig();
  if (!signedIn) return null;
  return (
    <>
      <PocBar />
      {config.data ? <Admin cfg={config.data} /> : (
        <main className="wrap pt-8"><Msg tone="err" id="load-err" role="alert" hidden={!config.error}>{config.error ? 'Laman tidak dapat dimuatkan. ' + errorText(config.error) : ''}</Msg></main>
      )}
    </>
  );
}

function Admin({ cfg }: { cfg: Config }) {
  // n counts every visit of a tab, so the figures are read again each time.
  const [nav, setNav] = useState<{ v: View; n: number }>({ v: 'senarai', n: 0 });
  const [filters, setFilters] = useState<Filters>(START_FILTERS);
  const [sort, setSort] = useState<Sort>({ key: null, dir: 1 });
  const [openId, setOpenId] = useState<string | null>(null);
  const [verr, setVerr] = useState('');
  const dirty = useRef(false);

  const list = useQuery({ queryKey: ['admin', 'list'], queryFn: async () => (await admin<{ items?: AdminItem[] }>('GET', '/api/admin/applications')).items || [] });
  const items = useMemo(() => list.data || [], [list.data]);
  const rows = useMemo(() => applyFilters(items, filters, sort), [items, filters, sort]);
  const order = useMemo(() => rows.map((a) => a.id), [rows]);
  const listErr = list.error && !is403(list.error) ? errorText(list.error) : '';
  const reload = list.refetch;

  function go(v: View) {
    setVerr('');
    setNav((s) => ({ v, n: s.n + 1 }));
    if (v !== 'bajet') void reload();
  }
  const open = useCallback((id: string) => { setVerr(''); setOpenId(id); }, []);
  // Reload the list only when something in the drawer changed an application.
  function close() {
    setOpenId(null);
    if (dirty.current) { dirty.current = false; void reload(); }
  }

  return (
    <div className="admin min-h-screen bg-canvas">
      <header className="atop border-b border-line bg-white text-ink">
        <div className="wrap flex min-h-16 flex-wrap items-center justify-between gap-3 py-2">
          <Brand href="/admin.html" subtitle="RUANG ADMIN INSKEN" />
          <nav className="tabs flex flex-wrap gap-1" id="tabs" aria-label="Menu admin">
            {TABS.map(([v, text]) => (
              <button key={v} type="button" data-v={v} aria-current={nav.v === v ? 'true' : 'false'} className={cn(tab, nav.v === v && 'on bg-info-bg text-brand')} onClick={() => go(v)}>{text}</button>
            ))}
            <button type="button" id="nav-keluar" className={tab} onClick={() => { auth.logout(); toLogin(''); }}>Log Keluar</button>
          </nav>
        </div>
      </header>
      <main className="wrap admin__main pt-8 pb-16" id="main">
        <h1 className={sr} tabIndex={-1}>Ruang Admin</h1>
        <Msg tone="err" id="v-err" role="alert" hidden={!(verr || listErr)}>{verr || listErr}</Msg>
        <ListView hidden={nav.v !== 'senarai'} cfg={cfg} items={items} loaded={list.data !== undefined} rows={rows} filters={filters} setFilters={setFilters}
          sort={sort} onSort={(k) => setSort((s) => nextSort(s, k))} onOpen={open} reload={reload} />
        <BudgetView hidden={nav.v !== 'bajet'} visit={nav.n} />
        <DashboardView hidden={nav.v !== 'dashboard'} visit={nav.n} items={items} rows={rows} filtered={anyFilter(filters)} />
        <Chat visible={nav.v === 'dashboard' && cfg.env === 'test'} />
      </main>
      <Drawer id={openId} cfg={cfg} order={order} onOpen={open} onClose={close} onError={setVerr}
        onChanged={() => { dirty.current = true; void reload(); }} />
    </div>
  );
}
