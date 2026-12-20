// The page after a submit (old #v-selesai).
import { Button } from '@/components/ui/button';

export function SelesaiView({ id, hidden, onSaya }: { id: string; hidden: boolean; onSaya(): void }) {
  return (
    <div id="v-selesai" hidden={hidden}>
      <div className="sheet center rounded-lg border border-line bg-white px-6 py-5 text-center max-[600px]:p-4">
        <div className="result ok done mx-auto max-w-[620px] rounded-lg border border-t-4 border-line border-t-ok bg-white p-6">
          <span className="tag inline-block text-xs font-bold tracking-[0.08em] text-ink-2 uppercase">Permohonan dihantar</span>
          <h4 id="h-selesai" tabIndex={-1} className="mt-1 mb-2 text-h2 font-bold text-ok">No. permohonan: <span id="done-id">{id}</span></h4>
          <p className="my-4">Pasukan INSKEN akan menyemak dokumen dan maklumat anda. Lihat status di "Permohonan Saya".</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button type="button" id="done-saya" data-v="saya" onClick={onSaya}>Lihat Permohonan Saya</Button>
            <Button type="button" variant="outline" id="done-baru" onClick={() => { location.href = '/pemohon.html'; }}>Permohonan Baru</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
