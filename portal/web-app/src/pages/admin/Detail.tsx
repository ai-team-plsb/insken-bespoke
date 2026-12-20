// The body of the drawer for one application.
// Order: what the officer decides on first (verdict, AI summary, flags, scorecard, evidence), then what the
// applicant wrote, then history and actions. Finance and documents start folded.
import { useState } from 'react';
import { ApiError, errorText } from '@/lib/api';
import { bytes, STATUS_BM, tarikh } from '@/lib/format';
import type { AdminDetail, ApplicationRecord, Config } from '@/lib/types';
import { notify } from '@/components/shared/bits';
import { Button } from '@/components/ui/button';
import { Ask, Decision, GiveBack, Report } from './Actions';
import { Screening, Verdict } from './Screening';
import { admin, appPath, is403 } from './session';
import { barhead, DASH, ExtLink, Fold, hint, Msg, ValueList } from './ui';

/** A screening that has run for 10 minutes is taken as stuck: staff may start it again. */
const group = 'm-0 min-w-0 border-0 p-0';

export const staleScreen = (rec: ApplicationRecord) => rec.status === 'SARINGAN_BERJALAN' && Date.now() - Date.parse(rec.updatedAt) >= 600000;

/** A promise that fails after 20 s. Never used to repeat a POST, which could start a second screening. */
export function bounded<T>(p: Promise<T>): Promise<T> {
  let timer: number;
  return Promise.race([p, new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error('Pelayan lambat memberi respons.')), 20000); })])
    .finally(() => window.clearTimeout(timer));
}

export function Detail({ cfg, d, reload, onChanged, onSaved, onError }: {
  cfg: Config; d: AdminDetail;
  /** Read the application again. */
  reload(): Promise<unknown>;
  /** Something changed that the list shows. */
  onChanged(): void;
  onSaved(rec: ApplicationRecord): void;
  onError(msg: string): void;
}) {
  const rec = d.record;
  const pm = rec.pemohon || ({} as ApplicationRecord['pemohon']);
  const run = rec.status === 'SARINGAN_BERJALAN';
  const stale = staleScreen(rec);
  // Screening results are shown only when a finished screening exists.
  const has = !run && !!rec.saringan;
  const [start, setStart] = useState<{ busy: boolean; err: string }>({ busy: false, err: '' });

  async function startScreen() {
    onError('');
    setStart({ busy: true, err: '' });
    try {
      await bounded(admin('POST', appPath(rec.id, '/screen'), {}));
      onChanged();
      notify('Saringan dimulakan: ' + rec.id, 'info');
    } catch (e) {
      if (is403(e)) return;
      if (!(e instanceof ApiError && e.status === 409)) { setStart({ busy: true, err: errorText(e) + ' Semak status sebelum mencuba lagi.' }); return; }
    }
    await reload().catch(() => {});
    setStart({ busy: false, err: '' });
  }
  const recheck = () => { setStart({ busy: false, err: '' }); void reload(); };

  return (
    // While a screening is being started every control is off, as on the old page. The note and the way back
    // sit between two switched-off groups, so that button stays usable.
    <>
    <fieldset disabled={start.busy} className={group}>
      <p className={hint}>Pemohon: {pm.email || DASH}. Dihantar: {tarikh(rec.submittedAt)}.</p>
      {(pm.jenis || pm.no) && <p className={hint} id="d-org">Organisasi berdaftar: {[pm.jenis, pm.no].filter(Boolean).join(' ')}.</p>}
      {rec.semakanKendiri && <p className={hint}>Semakan kendiri: {rec.semakanKendiri.sesuai ? 'Sesuai' : 'Tidak sesuai'}. {rec.semakanKendiri.sebab || ''}</p>}

      {has && <Verdict cfg={cfg} s={rec.saringan!} />}

      <h3 className={barhead}>Saringan</h3>
      {rec.saringanRalat && <Msg tone="err" role="alert">{rec.saringanRalat}</Msg>}
      <Button type="button" variant={rec.saringan ? 'outline' : 'default'} id="btn-saring" aria-busy={start.busy || undefined}
        disabled={(run && !stale) || rec.status === 'DISAHKAN' || rec.status === 'DRAF'} onClick={startScreen}>
        {stale ? 'Cuba Saringan Semula' : rec.saringan ? 'Jalankan Saringan Semula' : 'Jalankan Saringan'}
      </Button>
    </fieldset>
      {start.busy && <Msg as="p" tone={start.err ? 'err' : 'info'} role="status">{start.err || 'Memulakan saringan…'}</Msg>}
      {start.busy && start.err && <Button type="button" variant="outline" onClick={recheck}>Semak status semula</Button>}
    <fieldset disabled={start.busy} className={group}>
      {run && !start.busy && (
        <Msg as="p" tone="info" id="screen-progress" role="status">
          {stale ? 'Saringan belum selesai selepas 10 minit. Semak status dahulu sebelum mencuba semula.' : 'Saringan sedang berjalan. Status dikemas kini setiap 3 saat. Anda boleh menutup paparan ini.'}
        </Msg>
      )}
      {has && <Screening cfg={cfg} s={rec.saringan!} urls={d.dokumenUrl || {}} />}

      <h3 className={barhead}>Profil</h3>
      <ValueList fields={cfg.profileFields} values={rec.profil || {}} />
      <Fold title="Kewangan"><ValueList fields={cfg.financialFields} values={rec.kewangan || {}} /></Fold>
      <Fold title="Dokumen">
        <ul className="doclist m-0 list-disc pl-6">
          {cfg.docSlots.map((s) => {
            const dk = rec.dokumen?.[s.id];
            return (
              <li key={s.id} className="mb-1 [overflow-wrap:anywhere]">
                {s.label}: {dk ? <ExtLink url={d.dokumenUrl?.[s.id]}>{dk.name || s.id}</ExtLink> : <span className={hint}>tiada</span>}{dk ? ` (${bytes(dk.size || 0)})` : ''}
              </li>
            );
          })}
        </ul>
      </Fold>

      {/* F9: every status change with who and the note. */}
      {!!rec.sejarah?.length && (
        <>
          <h3 className={barhead}>Sejarah</h3>
          <ol className="timeline mt-2 mb-4 list-none border-l-2 border-line py-0 pr-0 pl-4" id="d-sejarah">
            {rec.sejarah.map((x, i) => (
              <li key={i} className="relative mb-3 text-sm before:absolute before:top-1.5 before:-left-[23px] before:size-3 before:rounded-full before:border-2 before:border-brand before:bg-white before:content-[''] last:before:bg-brand">
                <strong>{STATUS_BM[x.status] || x.status}</strong> · {tarikh(x.at)} · {x.oleh === 'staf' ? x.by || 'Staf' : x.oleh === 'sistem' ? 'Sistem' : 'Pemohon'}
                {x.catatan && <div className={hint}>{x.catatan}</div>}
              </li>
            ))}
          </ol>
        </>
      )}
      {(rec.saringan || rec.status !== 'DRAF') && <Ask id={rec.id} />}
      {(rec.status === 'DIHANTAR' || rec.status === 'DISARING') && <GiveBack id={rec.id} onDone={() => { onChanged(); void reload(); }} />}
      {has && <Decision cfg={cfg} rec={rec} onSaved={onSaved} />}
      {has && <Report id={rec.id} urls={d.laporanUrl} onError={onError} />}
    </fieldset>
    </>
  );
}
