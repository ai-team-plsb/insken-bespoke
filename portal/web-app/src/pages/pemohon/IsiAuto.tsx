// "Isi borang daripada dokumen": read a certificate or accounts file and fill the fields that are still empty (F5).
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, request } from '@/lib/api';
import { DocSlots, useDocSlots, type DocSlotsApi } from '@/components/form/DocSlots';
import type { ConfigFormApi } from '@/components/form/ConfigForm';
import { Button } from '@/components/ui/button';
import type { Config, FieldDef, Upload, Values } from '@/lib/types';
import { auth, uploadFile } from './session';
import { hint } from './styles';
import { cn } from '@/lib/utils';

const ISI_SLOTS = ['sijil', 'akaun_beraudit', 'akaun_pengurusan'];
const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

export function IsiAuto({ cfg, fP, fK, docs, hidden }: { cfg: Config; fP: ConfigFormApi; fK: ConfigFormApi; docs: DocSlotsApi; hidden: boolean }) {
  const isi = useDocSlots(cfg.upload);
  const [msg, setMsg] = useState('');
  const slots = cfg.docSlots.filter((d) => ISI_SLOTS.includes(d.id));

  const run = useMutation({
    mutationFn: async () => {
      const picked = Object.keys(isi.files);
      if (!picked.length) { setMsg('Pilih sekurang-kurangnya satu dokumen.'); return; }
      setMsg('Memuat naik dan membaca dokumen. Ini boleh mengambil masa sehingga 30 saat.');
      try {
        const res = await request<{ id: string; uploads: Upload[] }>('POST', '/api/applications/isi-auto', { dokumen: picked.map((k) => { const f = isi.files[k]; return { slot: k, name: f.name, type: f.type, size: f.size }; }) }, auth);
        for (const u of res.uploads) await uploadFile(u, isi.files[u.slot]);
        const v = await request<{ profil?: Values; kewangan?: Values }>('POST', '/api/applications/isi-auto/' + encodeURIComponent(res.id), {}, auth);
        const diisi: string[] = [];
        const fill = (form: ConfigFormApi, fields: FieldDef[], got: Values) => {
          const cur = form.get(), put: Values = {};
          fields.forEach((f) => { if (empty(cur[f.key]) && got[f.key] !== undefined) { put[f.key] = got[f.key]; diisi.push(f.label); } });
          form.fill(put);
        };
        fill(fP, cfg.profileFields, v.profil || {});
        fill(fK, cfg.financialFields, v.kewangan || {});
        picked.forEach((k) => { if (!docs.files[k]) docs.setFile(k, isi.files[k]); });
        setMsg(diisi.length ? 'Diisi daripada dokumen: ' + diisi.join(', ') + '. Sila semak setiap nilai.' : 'Tiada ruangan kosong yang dapat diisi daripada dokumen ini.');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) { location.replace('/login.html'); return; }
        setMsg(e instanceof Error ? e.message : '');
      }
    },
  });

  return (
    <details className="isi mt-3 mb-4 rounded-lg border border-line bg-info-bg px-4 py-3" id="isi" hidden={hidden}>
      <summary className="cursor-pointer font-semibold text-brand">Isi borang daripada dokumen (pilihan)</summary>
      <p className={cn(hint, 'my-4')}>Pilih sijil pendaftaran dan akaun. Sistem membaca dokumen dan mengisi ruangan yang masih kosong. Semak setiap nilai sebelum menghantar. Fail ini juga digunakan di halaman Dokumen.</p>
      <DocSlots api={isi} slots={slots} upload={cfg.upload} prefix="isi" id="isi-slots" />
      <Button type="button" variant="outline" size="sm" id="isi-go" disabled={run.isPending} aria-busy={run.isPending || undefined} onClick={() => run.mutate()}>Isi Borang Daripada Dokumen</Button>
      <p className={cn(hint, 'my-4')} id="isi-msg" role="status" aria-live="polite">{msg}</p>
    </details>
  );
}
