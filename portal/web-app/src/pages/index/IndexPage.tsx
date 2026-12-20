// Landing page: hero, how it works, Semak Kelayakan, Senarai Program SE, about social enterprise, footer.
import { useState, type ReactNode } from 'react';
import { useConfig, errorText } from '@/lib/api';
import { createAuth } from '@/lib/auth';
import type { Config } from '@/lib/types';
import { PublicHeader } from '@/components/shell/PublicHeader';
import { useIsTest } from '@/components/shell/PocBar';
import { Button } from '@/components/ui/button';
import { Program, usePrograms } from './Program';
import { Semak } from './Semak';
import { kicker, secH, secSub } from './styles';

const auth = createAuth('pemohon');
const MATLAMAT = ['Penyertaan sosial yang inklusif', 'Pendidikan untuk semua', 'Kesaksamaan sosial', 'Melindungi mangsa keganasan', 'Perumahan mampu milik', 'Jaminan makanan', 'Penjagaan kesihatan untuk semua', 'Pemeliharaan budaya dan warisan', 'Akses kepada air bersih dan sanitasi', 'Pemeliharaan alam sekitar', 'Tindakan iklim'];
const CARA: [string, string][] = [
  ['Semak kelayakan', 'Jawab soalan ringkas dan muat naik 3 dokumen.'],
  ['Lihat 2 keputusan', 'Tahap yang layak dan status dokumen.'],
  ['Log masuk dan mohon', 'Borang diisi dari semakan anda.'],
  ['Disemak INSKEN', 'Pegawai menyaring dan mengesahkan permohonan.'],
];
const CIRI = ['Didorong oleh matlamat', 'Perniagaan berdaya maju', 'Menangani cabaran sosial atau alam sekitar', 'Mencapai impak positif'];

function Hero({ signedIn, count }: { signedIn: boolean; count: number }) {
  const stat = 'block text-h2 leading-tight font-bold text-brand tabular-nums';
  return (
    <section className="hero bg-band py-16 text-ink max-[900px]:py-12">
      <div className="wrap grid grid-cols-[1.1fr_.9fr] items-center gap-12 max-[900px]:grid-cols-1 max-[900px]:gap-8">
        <div>
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-brand before:h-2.5 before:w-2 before:rounded-[0_100%_0_100%] before:bg-leaf before:content-['']">Portal penarafan oleh INSKEN</span>
          <h1 className="mb-4 text-display leading-[1.18] font-bold tracking-[-0.01em] text-brand max-[600px]:text-h1">Sahkan status <em className="not-italic">perusahaan sosial</em> anda dalam beberapa minit.</h1>
          <p className="mb-8 max-w-[520px] text-ink-2">Isi semakan ringkas dan muat naik 3 dokumen. Sistem terus beri keputusan kelayakan dan keputusan dokumen, sebelum anda memohon.</p>
          <div className="flex flex-wrap items-center gap-6">
            <Button asChild className="leaf"><a href="#semak">Semak kelayakan</a></Button>
            <a href={signedIn ? '/pemohon.html' : '/login.html'} id="hero-mohon" className="font-semibold underline underline-offset-[3px]">Log masuk untuk mohon</a>
          </div>
          <div className="mt-12 flex flex-wrap gap-8 border-t border-[#DCDDE3] pt-6">
            <div><b className={stat}>3</b><span className="text-sm text-ink-2">Tahap penarafan</span></div>
            <div><b className={stat}>2</b><span className="text-sm text-ink-2">Keputusan serta-merta</span></div>
            <div><b className={stat} id="st-prog">{count}</b><span className="text-sm text-ink-2">Program SE INSKEN</span></div>
          </div>
        </div>
        <img className="ml-auto block h-auto w-full max-w-[460px] max-[900px]:mx-auto max-[900px]:max-w-[280px]" src="/assets/brand/hero.webp" alt="" width={1000} height={754} />
      </div>
    </section>
  );
}

function Cara() {
  return (
    <section className="band border-b border-line bg-white py-24" id="cara">
      <div className="wrap">
        <span className={kicker}>Cara ia berfungsi</span>
        <h2 className={secH}>Dari semakan ke penarafan</h2>
        <p className={secSub}>Penarafan Perusahaan Sosial mengesahkan status organisasi anda supaya mudah mendapat sokongan dan peluang untuk berkembang.</p>
        <div className="grid grid-cols-4 gap-4 max-[900px]:grid-cols-2 max-[480px]:grid-cols-1">
          {CARA.map(([t, x], i) => (
            <div key={t} className="rounded-lg border border-line bg-white p-6">
              <span aria-hidden="true" className="mb-4 grid size-8 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
              <b className="mb-1 block text-brand">{t}</b>
              <p className="m-0 text-sm text-ink-2">{x}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Lipat({ title, id, open, children }: { title: string; id: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group mb-3 rounded-lg border border-white/15 bg-white/5">
      <summary className="flex cursor-pointer list-none justify-between p-4 font-semibold after:text-h3 after:leading-none after:content-['+'] group-open:after:content-['-'] [&::-webkit-details-marker]:hidden">{title}</summary>
      <ul id={id} className="m-0 list-disc columns-2 gap-6 pr-4 pb-4 pl-8 text-sm text-[#DCDDF0] max-[900px]:columns-1 [&>li]:mb-1.5 [&>li]:break-inside-avoid">{children}</ul>
    </details>
  );
}

function Tentang({ cfg }: { cfg?: Config }) {
  const sasar = cfg?.profileFields.find((f) => f.key === 'kumpulanSasar')?.options || [];
  return (
    <section className="band bg-brand py-24 text-white" id="tentang">
      <div className="wrap grid grid-cols-2 items-start gap-12 max-[900px]:grid-cols-1">
        <div>
          <span className={`${kicker} text-left text-[#C9CBE6]`}>Tentang</span>
          <h2 className={`${secH} text-left text-white`}>Apa itu perusahaan sosial?</h2>
          <p className="mb-6 text-[#DCDDF0]">Entiti berdaftar di Malaysia, didorong oleh matlamat sosial, dengan model perniagaan yang berdaya maju untuk menangani cabaran sosial dan/atau alam sekitar.</p>
          <div className="grid grid-cols-2 gap-3">
            {CIRI.map((t, i) => (
              <div key={t} className="flex items-center gap-3 rounded-lg border border-white/15 bg-white/5 p-3 text-sm font-semibold">
                <img className="size-12 shrink-0" src={`/assets/brand/ciri-${i + 1}.png`} alt="" width={48} height={48} />{t}
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-[#C9CBE6]">Organisasi MLM, sistem ejen atau dropship mungkin tidak menepati deskripsi perusahaan sosial.</p>
        </div>
        <div>
          <Lipat title="Matlamat keusahawanan sosial" id="l-matlamat" open>{cfg && MATLAMAT.map((t) => <li key={t}>{t}</li>)}</Lipat>
          <Lipat title="Kumpulan sasar" id="l-sasar">{sasar.map((t) => <li key={t}>{t}</li>)}</Lipat>
          <Lipat title="Tahap penarafan" id="l-tahap">{(cfg?.tiers || []).map((t) => <li key={t.id}><span><b>{t.ringkas}</b>: sah {t.sah}, {t.yuran}</span></li>)}</Lipat>
        </div>
      </div>
    </section>
  );
}

export function IndexPage() {
  const config = useConfig();
  const test = useIsTest();
  const [signedIn] = useState(() => auth.signedIn());
  const programs = usePrograms();
  // The links change only once the config has answered, as on the old page.
  const masuk = signedIn && !!config.data;
  return (
    <>
      <PublicHeader home signedIn={masuk} />
      <main>
        <Hero signedIn={masuk} count={programs.data?.program?.length ?? 52} />
        <Cara />
        <Semak cfg={config.data} loadError={config.error ? 'Laman tidak dapat dimuatkan. ' + errorText(config.error) : ''} signedIn={masuk} test={test} />
        <Program />
        <Tentang cfg={config.data} />
      </main>
      <footer className="border-t border-line bg-white py-8 text-sm text-ink-2">
        <div className="wrap flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <span className="text-xs font-semibold text-ink-2">Inisiatif oleh</span>
            <img className="block h-12 w-auto" src="/assets/brand/kuskop.jpg" alt="Kementerian Pembangunan Usahawan dan Koperasi" width={71} height={48} />
            <img className="block h-12 w-auto" src="/assets/brand/insken.jpg" alt="Institut Keusahawanan Negara (INSKEN)" width={129} height={48} />
          </div>
          <div><b className="text-ink">SEMy2030</b> · Penarafan Perusahaan Sosial<br />Institut Keusahawanan Negara (INSKEN)</div>
          <div><a href="/contoh.html" id="foot-contoh" hidden={!test}>Dokumen Contoh</a> <a href="/login.html">Log Masuk Pemohon</a> · <a href="/admin-login.html">Log Masuk Admin</a></div>
        </div>
      </footer>
    </>
  );
}
