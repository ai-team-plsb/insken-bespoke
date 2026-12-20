// The menu of the public pages (landing and Dokumen Contoh).
import { PocBar, useIsTest } from './PocBar';
import { SiteHeader, NavSpacer, navCta, navGhost, navItem, navMini } from './SiteHeader';

/**
 * home: the page is the landing page, so the first three links jump inside it.
 * signedIn: a pemohon session exists, so "Log Masuk" becomes "Permohonan Saya" and "Mohon" opens the form.
 */
export function PublicHeader({ home = false, signedIn = false, current }: { home?: boolean; signedIn?: boolean; current?: 'contoh' }) {
  const test = useIsTest();
  const at = (hash: string) => (home ? hash : '/index.html' + hash);
  return (
    <>
      <PocBar />
      <SiteHeader navLabel="Menu utama">
        <a className={navItem} href={at('#semak')}>Semak Kelayakan</a>
        <a className={navItem} href={at('#program')}>Program SE</a>
        <a className={navItem} href={at('#tentang')}>Tentang SE</a>
        <a className={navItem} href="/contoh.html" id="nav-contoh" hidden={!test} aria-current={current === 'contoh' ? 'page' : undefined}>Dokumen Contoh</a>
        <NavSpacer />
        <a className={navMini} href="/admin-login.html">Admin</a>
        <a className={navGhost} href={signedIn ? '/pemohon.html#saya' : '/login.html'} id="nav-login">{signedIn ? 'Permohonan Saya' : 'Log Masuk'}</a>
        <a className={navCta} href={signedIn ? '/pemohon.html' : '/login.html'} id="nav-mohon">Mohon</a>
      </SiteHeader>
    </>
  );
}
