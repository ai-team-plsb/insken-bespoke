// The detail drawer: loads one application, follows a running screening every 3 s, and walks the list with
// the previous / next buttons or the arrow keys.
import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, errorText } from '@/lib/api';
import type { AdminDetail, Config } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { bounded, Detail, staleScreen } from './Detail';
import { admin, appPath, is403 } from './session';
import { Msg, StatusPill } from './ui';

// Try a failed read again when the network or the server was the problem, three times in all.
const retriable = (e: unknown) => !(e instanceof ApiError) || !e.status || e.status === 429 || e.status >= 500;

export function Drawer({ id, cfg, order, onOpen, onClose, onChanged, onError }: {
  /** The application shown, or null when the drawer is closed. */
  id: string | null; cfg: Config;
  /** The ids of the list in its current order. */
  order: string[];
  onOpen(id: string): void; onClose(): void;
  /** Something changed that the list shows. */
  onChanged(): void;
  onError(msg: string): void;
}) {
  const qc = useQueryClient();
  const key = ['admin', 'detail', id];
  const q = useQuery({
    queryKey: key,
    enabled: !!id,
    queryFn: () => bounded(admin<AdminDetail>('GET', appPath(id!))),
    retry: (count, e) => count < 2 && retriable(e),
    retryDelay: 3000,
    refetchInterval: (query) => { const r = query.state.data?.record; return r && r.status === 'SARINGAN_BERJALAN' && !staleScreen(r) ? 3000 : false; },
    // Every opening reads the application afresh.
    gcTime: 0,
  });
  const box = useRef<HTMLDivElement | null>(null);
  // The application shown last, so that closing can put the focus back on its row button.
  const last = useRef<string | null>(null);
  if (id) last.current = id;
  const i = id ? order.indexOf(id) : -1;
  const prev = i > 0 ? order[i - 1] : null;
  const next = i >= 0 && i < order.length - 1 ? order[i + 1] : null;
  const rec = q.data?.record;
  const nama = rec?.profil?.nama ? String(rec.profil.nama) : '';

  // A new application starts at the top.
  useEffect(() => { if (id && box.current) box.current.scrollTop = 0; }, [id]);
  // Keyboard: arrows walk the list while the drawer is open, unless typing in a field or a dialog is open.
  useEffect(() => {
    if (!id) return;
    const keys = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (document.querySelector('[role=alertdialog]') || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      if (e.key === 'ArrowLeft' && prev) { e.preventDefault(); onOpen(prev); }
      if (e.key === 'ArrowRight' && next) { e.preventDefault(); onOpen(next); }
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [id, prev, next, onOpen]);

  const failing = q.failureCount > 0 && q.isFetching && !is403(q.failureReason);
  const failed = q.isError && !is403(q.error);
  return (
    <Sheet open={!!id} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent ref={box} id="drawer-in" showCloseButton={false} aria-describedby={undefined} tabIndex={-1}
        onOpenAutoFocus={(e) => { e.preventDefault(); box.current?.focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); document.querySelector<HTMLElement>(`#rows button[aria-label="Buka ${CSS.escape(last.current || '')}"]`)?.focus(); }}
        className="drawer block w-[min(1120px,100%)]! max-w-none! gap-0 overflow-auto border-0 bg-white px-8 pt-0 pb-12 text-base shadow-float outline-none max-[600px]:px-4 max-[600px]:pb-8">
        <div className="drawer__bar sticky top-0 z-2 mb-3 flex items-center justify-between gap-3 border-b border-line bg-white pt-4 pb-3 max-[700px]:flex-wrap">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <SheetTitle className="m-0 text-h2 leading-tight font-bold text-brand [overflow-wrap:anywhere] max-[600px]:text-h3"><span id="dr-title">{id ? (nama ? `${nama} (${id})` : id) : 'Butiran'}</span></SheetTitle>
            <span id="dr-pill">{rec && <StatusPill status={rec.status} id="d-status" />}</span>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button type="button" variant="ghost" size="sm" id="dr-prev" aria-label="Permohonan sebelumnya" aria-keyshortcuts="ArrowLeft" title="Sebelumnya (←)" disabled={!prev} onClick={() => prev && onOpen(prev)}>‹ Sebelumnya</Button>
            <Button type="button" variant="ghost" size="sm" id="dr-next" aria-label="Permohonan seterusnya" aria-keyshortcuts="ArrowRight" title="Seterusnya (→)" disabled={!next} onClick={() => next && onOpen(next)}>Seterusnya ›</Button>
            <Button type="button" variant="outline" size="sm" id="tutup" aria-keyshortcuts="Escape" title="Tutup (Esc)" onClick={onClose}>Tutup</Button>
          </div>
        </div>
        <div id="v-butiran">
          {failing || failed ? (
            <>
              <Msg as="p" tone="err" role="alert">Status tidak dapat disemak. {errorText(q.failureReason || q.error)}{failing ? ' Mencuba lagi dalam 3 saat.' : ''}</Msg>
              {failed && !failing && <Button type="button" variant="outline" id="detail-retry" onClick={() => q.refetch()}>Semak status semula</Button>}
            </>
          ) : !q.data ? (
            <div role="status" aria-label="Memuatkan" className="grid gap-3 py-2">
              {['w-5/12', 'w-11/12', 'w-8/12', 'w-5/12', 'w-11/12', 'w-8/12', 'w-5/12'].map((w, n) => <Skeleton key={n} className={`h-3 ${w}`} />)}
            </div>
          ) : (
            <Detail key={id} cfg={cfg} d={q.data} reload={() => q.refetch()} onChanged={onChanged} onError={onError}
              onSaved={(record) => { qc.setQueryData<AdminDetail>(key, (d) => (d ? { ...d, record } : d)); onChanged(); }} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
