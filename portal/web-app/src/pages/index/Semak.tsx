// Semak Kelayakan: the self-check form (POST /api/check), three document slots and the two result cards.
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { request, errorText } from '@/lib/api';
import { bytes } from '@/lib/format';
import type { CheckResult, Config, Values } from '@/lib/types';
import { ConfigForm, fieldsOf, pick, useConfigForm } from '@/components/form/ConfigForm';
import { DocSlots, useDocSlots } from '@/components/form/DocSlots';
import { DocCard, ResultCard } from '@/components/form/ResultCards';
import { Note } from '@/components/shared/bits';
import { Button } from '@/components/ui/button';
import { kicker, secH, secSub } from './styles';

const CHECK_DOCS = ['sijil', 'tujuan', 'akaun_pengurusan'];
const card = 'card rounded-lg border border-line bg-white p-6 shadow-card';
const blockH = 'mb-6 flex items-center gap-3 border-b border-line pb-4';

// What an earlier check on this browser tab left behind.
function readSaved(): Values {
  try { return JSON.parse(sessionStorage.getItem('semy_semak') || 'null') || {}; } catch { return {}; }
}

/** cfg is undefined until /api/config answers; loadError is the text to show when it failed. */
export function Semak({ cfg, loadError, signedIn, test }: { cfg?: Config; loadError: string; signedIn: boolean; test: boolean }) {
  return (
    <section className="band py-24" id="semak">
      <div className="wrap">
        <span className={kicker}>Semakan</span>
        <h2 className={secH}>Semak Kelayakan</h2>
        <p className={secSub}>Isi semakan kelayakan dan muat naik 3 dokumen. Anda akan dapat 2 keputusan: kelayakan dan dokumen. Tidak perlu log masuk.</p>
        {cfg ? <SemakForm cfg={cfg} signedIn={signedIn} test={test} /> : (
          <Note tone="no" wide id="semak-err" role="alert" hidden={!loadError}>{loadError}</Note>
        )}
      </div>
    </section>
  );
}

function SemakForm({ cfg, signedIn, test }: { cfg: Config; signedIn: boolean; test: boolean }) {
  const cf = cfg.checkFields;
  const fields = useMemo(() => [...fieldsOf(cfg.profileFields, cf.profil), ...fieldsOf(cfg.financialFields, cf.kewangan)], [cfg, cf]);
  const [saved] = useState(readSaved);
  const form = useConfigForm({ fields, initial: saved, prefix: 'sk' });
  const slots = useMemo(() => cfg.docSlots.filter((s) => CHECK_DOCS.includes(s.id)), [cfg]);
  const docs = useDocSlots(cfg.upload);
  const [last, setLast] = useState<CheckResult | null>(null);
  const errRef = useRef<HTMLDivElement | null>(null);

  const check = useMutation({
    mutationFn: (all: Values) => request<CheckResult>('POST', '/api/check', { profil: pick(all, cf.profil), kewangan: pick(all, cf.kewangan) }),
    onSuccess(res, all) {
      sessionStorage.setItem('semy_semak', JSON.stringify(all));
      setLast(res);
      requestAnimationFrame(() => {
        const h = document.getElementById('hasil-h');
        h?.scrollIntoView({ behavior: 'smooth' });
        h?.focus({ preventScroll: true });
      });
    },
    onError() { requestAnimationFrame(() => errRef.current?.scrollIntoView({ block: 'center' })); },
  });
  function submit(ev: FormEvent) {
    ev.preventDefault();
    check.reset();
    if (form.validate()) check.mutate(form.get());
  }

  const mohon = signedIn ? 'Teruskan permohonan' : last?.sesuai && last.tahap ? `Log masuk dan mohon ${last.tahap.ringkas}` : 'Log masuk dan mohon';
  return (
    <>
      <Note ref={errRef} tone="no" wide id="semak-err" role="alert" hidden={!check.isError}>{check.isError ? errorText(check.error) : ''}</Note>
      <form id="f-semak" noValidate onSubmit={submit}>
        <div className="grid grid-cols-[1.25fr_1fr] items-start gap-6 max-[900px]:grid-cols-1">
          <div className={card}>
            <div className={blockH}>
              <h3 className="m-0 text-h3 font-bold text-brand">Semak kelayakan<small className="block text-sm font-normal text-ink-2">Semua ruangan wajib diisi</small></h3>
            </div>
            <ConfigForm form={form} layout="pill" id="semak-fields" />
          </div>
          <div className={`${card} sticky top-[88px] max-[900px]:static`}>
            <div className={blockH}>
              <h3 className="m-0 text-h3 font-bold text-brand">Dokumen<small className="block text-sm font-normal text-ink-2" id="semak-doc-sub">PDF, JPG atau PNG, maksimum {bytes(cfg.upload.maxBytes)}</small></h3>
            </div>
            <p className="-mt-2 mb-4 text-sm text-ink-2">Gunakan dokumen contoh sahaja. Jangan muat naik dokumen sebenar.</p>
            <DocSlots api={docs} slots={slots} upload={cfg.upload} prefix="sk-doc" id="semak-slots" />
            <p className="my-4 text-sm text-ink-2" id="hint-contoh" hidden={!test}>Tiada dokumen? Muat turun di <a href="/contoh.html" id="link-contoh">Dokumen Contoh</a>.</p>
          </div>
        </div>
        <div className="mt-8 text-center">
          <Button className="leaf" type="submit" id="btn-semak" disabled={check.isPending}>{check.isPending ? 'Menyemak...' : 'Semak'}</Button>
        </div>
      </form>

      <div id="hasil" className="hasil mt-12" hidden={!last}>
        <h3 className="mb-3 text-center text-h2 leading-tight font-bold tracking-[-0.01em] text-brand" tabIndex={-1} id="hasil-h">Keputusan</h3>
        <div className="grid grid-cols-2 items-start gap-6 max-[900px]:grid-cols-1" id="hasil-kad">
          {last && <ResultCard r={last} />}
          {last && <DocCard slots={slots} files={docs.files} problems={docs.problems} />}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild><a id="btn-mohon" href={signedIn ? '/pemohon.html' : '/login.html'}>{mohon}</a></Button>
          <Button type="button" variant="outline" id="btn-ulang" onClick={() => document.getElementById('semak')?.scrollIntoView({ behavior: 'smooth' })}>Ubah dan semak semula</Button>
        </div>
      </div>
    </>
  );
}
