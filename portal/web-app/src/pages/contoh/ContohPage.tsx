// Dokumen Contoh: shows /samples/index.json (CONTRACT 13). Test environment only.
import { useQuery } from '@tanstack/react-query';
import { useConfig } from '@/lib/api';
import { fmtValue } from '@/lib/format';
import type { FieldDef, SampleFile, SampleIndex, SampleSet, Values } from '@/lib/types';
import { PublicHeader } from '@/components/shell/PublicHeader';
import { Note } from '@/components/shared/bits';
import { Skeleton } from '@/components/ui/skeleton';

const TYPES: Record<string, string> = { 'application/pdf': 'PDF', 'image/png': 'PNG', 'image/jpeg': 'JPG' };

// A path from the JSON is used only when it is relative and has no "..". Anything else is dropped.
function href(p: unknown): string | null {
  if (typeof p !== 'string' || !p || p.startsWith('/') || p.includes('..') || p.includes('\\') || /^[a-z][a-z0-9+.-]*:/i.test(p)) return null;
  return '/samples/' + p.split('/').map(encodeURIComponent).join('/');
}

async function loadSamples(): Promise<SampleIndex> {
  const r = await fetch('/samples/index.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('tiada');
  const d = await r.json();
  if (!d || !Array.isArray(d.sets)) throw new Error('tiada');
  return d;
}

function FileRows({ files, labelOf }: { files: SampleFile[]; labelOf: (f: SampleFile) => string }) {
  return (
    <>
      {files.map((f) => {
        const u = href(f.path);
        if (!u) return null;
        const name = f.path.split('/').pop()!;
        return (
          <li key={f.path} className="flex flex-wrap justify-between gap-3 border-t border-line py-2 text-sm">
            <span>{labelOf(f)}</span>
            <a className="font-semibold" href={u} download={name} rel="noopener">
              Muat turun {name}{f.type && TYPES[f.type] ? ` (${TYPES[f.type]})` : ''}
            </a>
          </li>
        );
      })}
    </>
  );
}

// Fields in the order of the config first, then any other key.
function ValueList({ values, fields }: { values: Values; fields: FieldDef[] }) {
  const known = fields.filter((f) => f.key in values);
  const rest = Object.keys(values).filter((k) => !known.some((f) => f.key === k)).map((k): FieldDef => ({ key: k, label: k, type: 'text' }));
  return (
    <dl className="sum m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
      {[...known, ...rest].map((f) => (
        <div key={f.key} className="contents">
          <dt className="text-ink-2">{f.label}</dt>
          <dd className="m-0 text-right font-semibold">{fmtValue(f, values[f.key])}</dd>
        </div>
      ))}
    </dl>
  );
}

const h3 = 'mt-4 mb-1 text-base font-bold text-brand';
const h4 = 'mt-3 mb-1 text-sm font-bold text-ink-2';

function SetCard({ s, profileFields, financialFields }: { s: SampleSet; profileFields: FieldDef[]; financialFields: FieldDef[] }) {
  const angka = s.angka || {};
  return (
    <section className="card set rounded-lg border border-line bg-white p-6 shadow-card" aria-labelledby={`set-${s.id}`}>
      <h2 id={`set-${s.id}`} className="my-2 text-h3 font-bold text-brand">{s.nama || s.id}</h2>
      <p className="my-2">
        <span className="pill inline-flex min-h-6 items-center rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-brand">Keputusan dijangka: {s.jangkaan || '—'}</span>
      </p>
      {s.penerangan && <p className="my-2">{s.penerangan}</p>}
      <h3 className={h3}>Fail untuk dimuat naik</h3>
      <ul className="files mt-2 mb-0 list-none p-0">
        <FileRows files={s.fail || []} labelOf={(f) => f.label || f.slot || ''} />
      </ul>
      <h3 className={h3}>Angka untuk ditaip</h3>
      {angka.profil && (<><h4 className={h4}>Profil</h4><ValueList values={angka.profil} fields={profileFields} /></>)}
      {angka.kewangan && (<><h4 className={h4}>Kewangan</h4><ValueList values={angka.kewangan} fields={financialFields} /></>)}
    </section>
  );
}

export function ContohPage() {
  const cfg = useConfig().data;
  const samples = useQuery({ queryKey: ['samples'], queryFn: loadSamples });
  const d = samples.data;
  const lain = (d?.lain || []).filter((f) => href(f.path));
  return (
    <>
      <PublicHeader current="contoh" />
      <main>
        <section className="bg-band py-16">
          <div className="wrap">
            <h1 className="mb-3 text-center text-h1 font-bold tracking-[-0.01em] text-brand">Dokumen Contoh</h1>
            <p className="mx-auto mb-12 max-w-[680px] text-center text-ink-2">
              Dokumen rekaan untuk menguji permohonan. Muat turun fail, kemudian taip angka yang disenaraikan pada semakan kelayakan dan borang permohonan.
            </p>
            <Note wide id="nota">{d?.catatan || 'Dokumen contoh. Bukan dokumen sebenar.'}</Note>
            <Note tone="no" wide id="err" role="alert" hidden={!samples.isError}>
              {samples.isError ? 'Dokumen contoh tidak tersedia dalam persekitaran ini.' : ''}
            </Note>
            {samples.isPending && <div role="status" aria-label="Memuatkan" className="grid gap-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-2/3" /></div>}
            <div id="sets" className="grid grid-cols-3 gap-6 max-[900px]:grid-cols-1">
              {d?.sets.map((s) => <SetCard key={s.id} s={s} profileFields={cfg?.profileFields || []} financialFields={cfg?.financialFields || []} />)}
            </div>
            <section id="lain" className="card mt-6 rounded-lg border border-line bg-white p-6 shadow-card" aria-labelledby="lain-h" hidden={!lain.length}>
              <h2 id="lain-h" className="my-2 text-h3 font-bold text-brand">Fail lain</h2>
              <ul className="files mt-2 mb-0 list-none p-0" id="lain-list">
                <FileRows files={lain} labelOf={(f) => f.label || ''} />
              </ul>
            </section>
          </div>
        </section>
      </main>
      <footer className="border-t border-line bg-white py-8 text-sm text-ink-2">
        <div className="wrap flex flex-wrap items-center justify-between gap-6">
          <div><b className="text-ink">SEMy2030</b> · Penarafan Perusahaan Sosial</div>
          <div><a href="/index.html">Laman utama</a></div>
        </div>
      </footer>
    </>
  );
}
