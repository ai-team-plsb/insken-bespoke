// The application form (old #v-borang): three pages with a progress bar, then the submit button.
import type { Config, Values } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ConfigForm } from '@/components/form/ConfigForm';
import { Button } from '@/components/ui/button';
import { DocPage } from './DocPage';
import { IsiAuto } from './IsiAuto';
import type { Betul } from './session';
import { useBorang } from './useBorang';
import { barhead, fixnote, h1, hint, pager, sheet } from './styles';

export function BorangView({ cfg, seed, betul, hidden, onDone }: { cfg: Config; seed: Values; betul: Betul | null; hidden: boolean; onDone(id: string): void }) {
  const b = useBorang({ cfg, seed, betul, onDone });
  const { hal, fP, fK } = b;
  const pc = Math.round((hal / 3) * 100);
  const saved = !!b.sub?.id;
  return (
    <div id="v-borang" hidden={hidden}>
      <h1 id="h-borang" tabIndex={-1} className={h1}>Borang Permohonan Penarafan Perusahaan Sosial</h1>
      <p className={cn(hint, 'lead-hint m-0 mb-4')}>Ruangan semak kelayakan diisi dari laman utama. Semak dan lengkapkan.</p>
      <div id="betul-nota" className={fixnote} role="status" hidden={!betul}>
        {betul ? `Pembetulan permohonan ${betul.id}. Catatan pegawai: ${betul.nota || '-'}` : ''}
      </div>
      <div className={sheet}>
        <div className={hint} id="hal-lbl" aria-live="polite">{`Halaman ${hal} dari 3 (${pc}%)`}</div>
        <div className="progress mt-2 mb-6 h-1.5 overflow-hidden rounded-full bg-[#E3E5EC]" role="progressbar" aria-label="Kemajuan borang" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pc} id="hal-prog">
          <i id="hal-bar" className="block h-full bg-brand transition-[width] duration-200 ease-out" style={{ width: `${pc}%` }} />
        </div>

        <div data-p="1" id="p1" hidden={hal !== 1}>
          <div className={barhead} id="h-p1" tabIndex={-1}>Maklumat Organisasi</div>
          <IsiAuto cfg={cfg} fP={fP} fK={fK} docs={b.docs} hidden={!!betul} />
          <ConfigForm form={fP} layout="row" id="f-profil" />
        </div>
        <div data-p="2" id="p2" hidden={hal !== 2}>
          <div className={barhead} id="h-p2" tabIndex={-1}>Maklumat Kewangan</div>
          <ConfigForm form={fK} layout="row" id="f-kewangan" />
        </div>
        <DocPage b={b} />

        <div className={pager}>
          <Button type="button" variant="outline" id="b-back" hidden={hal === 1 || saved} onClick={() => b.pergi(hal - 1)}>&larr; Kembali</Button>
          <span className="flex-1" />
          <Button type="button" id="b-next" hidden={hal === 3} onClick={() => { if ((hal === 1 && fP.validate()) || (hal === 2 && fK.validate())) b.pergi(hal + 1); }}>Seterusnya &rarr;</Button>
          <Button type="button" variant="outline" id="b-tukar" hidden={hal !== 3 || !b.flagged.length} onClick={b.keFail}>Tukar Fail</Button>
          <Button type="button" id="b-hantar" hidden={hal !== 3} disabled={b.busy} aria-busy={b.busy || undefined} onClick={b.hantar}>{b.label}</Button>
        </div>
      </div>
    </div>
  );
}
