// Ruang pemohon: the application form, the "done" page and Permohonan Saya, one page with three views.
import { useEffect, useRef, useState } from 'react';
import { useConfig } from '@/lib/api';
import type { MyApplication, Values } from '@/lib/types';
import { PocBar, useIsTest } from '@/components/shell/PocBar';
import { SiteHeader, NavSpacer, navGhost, navItem } from '@/components/shell/SiteHeader';
import { Note } from '@/components/shared/bits';
import { BorangView } from './BorangView';
import { SayaView } from './SayaView';
import { SelesaiView } from './SelesaiView';
import { auth, notaPegawai, type Betul } from './session';

type View = 'borang' | 'selesai' | 'saya';
const HEADING: Record<View, string> = { borang: 'h-borang', selesai: 'h-selesai', saya: 'h-saya' };

// The values the landing page's self-check left for this form.
function readSeed(): Values {
  try { return JSON.parse(sessionStorage.getItem('semy_semak') || 'null') || {}; } catch { return {}; }
}

export function PemohonPage() {
  const config = useConfig();
  const cfg = config.data;
  const test = useIsTest();
  // n counts every visit, so a second click on the same view still loads it again.
  const [nav, setNav] = useState<{ v: View; n: number }>({ v: location.hash === '#saya' ? 'saya' : 'borang', n: 0 });
  const [seed, setSeed] = useState<Values>(readSeed);
  const [betul, setBetul] = useState<Betul | null>(null);
  const [gen, setGen] = useState(0);
  const [doneId, setDoneId] = useState('');
  const sent = useRef(false);
  const skipFocus = useRef(false);

  function tunjuk(v: View) {
    if (v === 'borang' && sent.current) { location.href = '/pemohon.html'; return; }
    setNav((s) => ({ v, n: s.n + 1 }));
  }
  // Every visit: the heading takes the focus and the page goes to the top.
  useEffect(() => {
    if (skipFocus.current) skipFocus.current = false;
    else document.getElementById(HEADING[nav.v])?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [nav, !!cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  // F10: open an application for correction. The form starts again from what is stored.
  function betulkan(r: MyApplication) {
    const v: Values = {};
    [r.profil, r.kewangan].forEach((o) => Object.keys(o || {}).forEach((k) => { v[k] = o[k]; }));
    sent.current = false;
    setSeed(v); setBetul({ id: r.id, dokumen: r.dokumen || {}, nota: notaPegawai(r.sejarah) });
    setGen((g) => g + 1);
    skipFocus.current = true;
    tunjuk('borang');
  }
  function selesai(id: string) {
    sent.current = true; setBetul(null); setDoneId(id); tunjuk('selesai');
  }
  const cur = (v: View) => (nav.v === v ? 'page' : 'false');

  return (
    <>
      <PocBar />
      <SiteHeader subtitle="RUANG PEMOHON" brandHref="/index.html" navLabel="Menu pemohon">
        <button type="button" id="nav-baru" data-v="borang" className={navItem} aria-current={cur('borang')} onClick={() => tunjuk('borang')}>Permohonan Baru</button>
        <button type="button" id="nav-saya" data-v="saya" className={navItem} aria-current={cur('saya')} onClick={() => tunjuk('saya')}>Permohonan Saya</button>
        <a className={navItem} href="/index.html#program">Program SE</a>
        <a className={navItem} href="/contoh.html" id="nav-contoh" hidden={!test}>Dokumen Contoh</a>
        <NavSpacer />
        <span className="px-3 text-sm text-ink-2" id="siapa">{auth.email()}</span>
        <button type="button" id="keluar" className={navGhost} onClick={() => { auth.logout(); location.href = '/index.html'; }}>Log Keluar</button>
      </SiteHeader>
      <main className="page min-h-screen bg-canvas pt-8 pb-16">
        <div className="wrap max-[600px]:px-4">
          <Note tone="no" id="load-err" role="alert" hidden={!config.error}>
            {config.error ? 'Laman tidak dapat dimuatkan. ' + config.error.message : ''}
          </Note>
          {cfg && (
            <>
              <BorangView key={gen} cfg={cfg} seed={seed} betul={betul} hidden={nav.v !== 'borang'} onDone={selesai} />
              <SelesaiView id={doneId} hidden={nav.v !== 'selesai'} onSaya={() => tunjuk('saya')} />
              <SayaView hidden={nav.v !== 'saya'} loadKey={nav.n} onBaru={() => tunjuk('borang')} onBetulkan={betulkan} />
            </>
          )}
        </div>
      </main>
    </>
  );
}
