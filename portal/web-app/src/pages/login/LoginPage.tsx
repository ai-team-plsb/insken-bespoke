// Log masuk / daftar pemohon: by organisation number or by e-mail, confirm code, forgot password (CONTRACT 6 and 10).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useConfig, errorText } from '@/lib/api';
import { createAuth } from '@/lib/auth';
import { SplitLayout, splitH1 } from '@/components/shell/SplitLayout';
import { Note, PasswordInput } from '@/components/shared/bits';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { GUIDE, PW_HINT, TAJUK, need, validateEmail, validateOrg, validatePassword, type Mode, type Tab } from './rules';

const auth = createAuth('pemohon');
const BADAN = ['SSM', 'SKM', 'ROS', 'PBT', 'Pesuruhjaya Sukan'];
const go = () => { location.href = '/pemohon.html'; };

// What the landing page's self-check says about the organisation: its registration body, or none.
function fromSemak(badan: string[]): { jenis: string; tab: Tab } {
  try {
    const sk = JSON.parse(sessionStorage.getItem('semy_semak') || 'null');
    return { jenis: sk && badan.includes(sk.badanPendaftaran) ? sk.badanPendaftaran : '', tab: sk?.badanPendaftaran === 'Tiada Pendaftaran Organisasi' ? 'email' : 'org' };
  } catch { return { jenis: '', tab: 'org' }; }
}

function Fld({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && <p className="hint m-0 text-sm text-ink-2" id={`${id}-h`}>{hint}</p>}
    </div>
  );
}
const linkBtn = 'link border-0 bg-transparent p-0 text-sm font-semibold text-brand underline underline-offset-2 hover:text-brand-hover';

export function LoginPage() {
  const config = useConfig();
  const cfg = config.data;
  const local = !!cfg?.local;
  const badan = cfg?.badanLogin || BADAN;

  const [mode, setMode] = useState<Mode>('masuk');
  const [tab, setTab] = useState<Tab>('org');
  const [v, setV] = useState({ jenis: '', no: '', email: '', pw: '', pw2: '', kod: '' });
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [drawn, setDrawn] = useState(0);
  // Kept between screens: the password for the log-in right after the e-mail is confirmed, and how the user came in.
  const kept = useRef({ pw: '', org: false });
  const formRef = useRef<HTMLFormElement | null>(null);
  const started = useRef(false);

  // A signed-in pemohon has nothing to do here.
  useEffect(() => { if (auth.signedIn()) location.replace('/pemohon.html'); }, []);
  // First draw: take the registration body from the self-check.
  useEffect(() => {
    if (!cfg || started.current) return;
    started.current = true;
    const s = fromSemak(cfg.badanLogin || BADAN);
    setV((x) => ({ ...x, jenis: s.jenis })); setTab(s.tab); setDrawn((n) => n + 1);
  }, [cfg]);
  // Every new screen: the first field takes the focus.
  useEffect(() => {
    if (drawn) formRef.current?.querySelector<HTMLElement>('input:not([readonly]),select')?.focus();
  }, [drawn]);

  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  /** Draw another screen. Typed passwords and codes are dropped; number and e-mail stay. */
  function show(m: Mode, o: { note?: string; tab?: Tab; email?: string } = {}) {
    if (m !== 'sah') kept.current.pw = '';
    setMode(m); if (o.tab) setTab(o.tab);
    setV((x) => ({ ...x, no: x.no.trim(), email: (o.email ?? x.email).trim(), pw: '', pw2: '', kod: '' }));
    setNote(o.note || ''); setErr(''); setDrawn((n) => n + 1);
  }

  const org = tab === 'org';
  const no = v.no.trim();
  const email = v.email.trim();
  const emailOk = () => validateEmail(email, (document.getElementById('email') as HTMLInputElement | null)?.validity.valid !== false);

  async function doMasuk() {
    if (org) {
      validateOrg(v.jenis, no); validatePassword(v.pw, false);
      kept.current = { pw: v.pw, org: true };
      try { await auth.loginOrg(v.jenis, no, v.pw); } catch (e) {
        if ((e as { code?: string }).code === 'UserNotConfirmed') { show('sah', { note: errorText(e) }); return; }
        throw e;
      }
      go(); return;
    }
    emailOk();
    if (!local) validatePassword(v.pw, false);
    kept.current = { pw: v.pw, org: false };
    try { await auth.login(email, v.pw); } catch (e) {
      if ((e as { code?: string }).code === 'UserNotConfirmedException') { show('sah', { note: errorText(e) }); return; }
      throw e;
    }
    go();
  }
  async function doDaftar() {
    if (org) validateOrg(v.jenis, no);
    emailOk();
    if (org) {
      validatePassword(v.pw, true);
      need(v.pw === v.pw2, 'Kata laluan tidak sama.');
      kept.current = { pw: v.pw, org: true };
      const res = await auth.signUpOrg(v.jenis, no, email, v.pw);
      const mel = res.email || email;
      if (res.perluSah) { show('sah', { note: `Kod pengesahan telah dihantar ke ${mel}.`, email: mel }); return; }
      await auth.loginOrg(v.jenis, no, v.pw);
      go(); return;
    }
    kept.current.org = false;
    if (local) { await auth.login(email, ''); go(); return; }
    validatePassword(v.pw, true);
    need(v.pw === v.pw2, 'Kata laluan tidak sama.');
    kept.current.pw = v.pw;
    await auth.signUp(email, v.pw);
    show('sah', { note: `Kod pengesahan telah dihantar ke ${email}.` });
  }
  async function doSah() {
    const kod = v.kod.trim();
    emailOk();
    need(kod, 'Masukkan kod pengesahan yang dihantar ke e-mel anda.');
    await auth.confirm(email, kod);
    const k = kept.current;
    if (!k.pw) { show('masuk', { note: 'E-mel disahkan. Sila log masuk.', tab: 'email' }); return; }
    await (k.org ? auth.loginOrg(v.jenis, no, k.pw) : auth.login(email, k.pw));
    go();
  }
  async function doResend() {
    setErr('');
    try { emailOk(); await auth.resend(email); setNote(`Kod baharu telah dihantar ke ${email}.`); } catch (e) { setErr(errorText(e)); }
  }
  async function doLupa() {
    emailOk();
    await auth.forgot(email);
    show('reset', { note: `Kod telah dihantar ke ${email}.` });
  }
  async function doReset() {
    const kod = v.kod.trim();
    need(kod && v.pw, 'Isi kod dan kata laluan baharu.');
    validatePassword(v.pw, true);
    await auth.confirmForgot(email, kod, v.pw);
    show('masuk', { note: 'Kata laluan telah ditukar. Sila log masuk.', tab: 'email' });
  }
  const RUN: Record<Mode, () => Promise<void>> = { masuk: doMasuk, daftar: doDaftar, sah: doSah, lupa: doLupa, reset: doReset };
  const LABEL: Record<Mode, string> = { masuk: 'Log Masuk', daftar: 'Daftar', sah: 'Sahkan', lupa: 'Hantar Kod', reset: 'Tukar Kata Laluan' };

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setErr(''); setNote(''); setBusy(true);
    try { await RUN[mode](); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }

  const entry = mode === 'masuk' || mode === 'daftar';
  const tanpaKata = local && !org;
  const emailFld = <Fld id="email" label="E-mel"><Input type="email" id="email" autoComplete="email" value={v.email} onChange={set('email')} /></Fld>;
  const kodFld = <Fld id="kod" label="Kod pengesahan"><Input type="text" id="kod" autoComplete="one-time-code" inputMode="numeric" value={v.kod} onChange={set('kod')} /></Fld>;
  const back = <button type="button" className={linkBtn} onClick={() => show('masuk')}>Kembali ke Log Masuk</button>;
  const subH = 'sub-h m-0 text-sm text-ink-2';
  const loadErr = config.error ? 'Laman tidak dapat dimuatkan. ' + errorText(config.error) : '';

  return (
    <SplitLayout asideTitle="Mohon penarafan perusahaan sosial" asideText="Log masuk dengan nombor pendaftaran organisasi atau e-mel anda."
      asideItems={['Borang diisi dari semakan kelayakan anda', 'Muat naik dokumen dan semak sebelum hantar', 'Ikuti status permohonan di Permohonan Saya']}>
      <h1 id="tajuk" tabIndex={-1} className={splitH1}>{TAJUK[mode]}</h1>
      <div id="tabs" role="group" aria-label="Cara log masuk" hidden={!cfg || !entry} className="tabs mt-2 mb-4 grid auto-cols-fr grid-flow-col rounded-full bg-[#ECEDF1] p-[3px]">
        {cfg && entry && ([['org', 'No. Pendaftaran'], ['email', 'E-mel']] as [Tab, string][]).map(([t, label]) => (
          <button key={t} type="button" id={`tab-${t}`} aria-pressed={tab === t} onClick={() => show(mode, { tab: t })}
            className={cn('rounded-full border border-transparent bg-transparent px-3 py-2 text-sm font-semibold text-ink-2 hover:text-brand', tab === t && 'on border-line bg-white text-brand')}>
            {label}
          </button>
        ))}
      </div>
      <p id="login-guide" className="hint my-4 text-sm text-ink-2" hidden={!cfg || !entry}>{cfg && entry ? GUIDE[mode as 'masuk' | 'daftar'][tab] : ''}</p>
      <Note tone="info" id="info" role="status" hidden={!note}>{note}</Note>
      <Note tone="no" id="err" role="alert" hidden={!(err || loadErr)}>{err || loadErr}</Note>
      <div id="body">
        {cfg && (
          <form id="f" ref={formRef} key={drawn} noValidate onSubmit={submit} className="form one grid grid-cols-1 gap-4">
            {entry && org && (
              <>
                <Fld id="jenis" label="Jenis Pendaftaran Organisasi">
                  <NativeSelect id="jenis" value={v.jenis} onChange={set('jenis')}>
                    <NativeSelectOption value="">Sila Pilih</NativeSelectOption>
                    {badan.map((b) => <NativeSelectOption key={b} value={b}>{b}</NativeSelectOption>)}
                  </NativeSelect>
                </Fld>
                <Fld id="no" label="Nombor Pendaftaran Organisasi"><Input type="text" id="no" autoComplete="username" placeholder="Contoh: 202001012345" value={v.no} onChange={set('no')} /></Fld>
              </>
            )}
            {entry && (mode === 'daftar' || !org) && emailFld}
            {entry && !tanpaKata && (
              <Fld id="kata" label="Kata Laluan" hint={mode === 'daftar' ? PW_HINT : undefined}>
                <PasswordInput id="kata" autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'} aria-describedby={mode === 'daftar' ? 'kata-h' : undefined} value={v.pw} onChange={set('pw')} />
              </Fld>
            )}
            {entry && tanpaKata && <p className="hint m-0 text-sm text-ink-2">Mod setempat: kata laluan tidak diperlukan untuk e-mel.</p>}
            {mode === 'daftar' && !tanpaKata && <Fld id="kata2" label="Sahkan Kata Laluan"><PasswordInput id="kata2" autoComplete="new-password" value={v.pw2} onChange={set('pw2')} /></Fld>}
            {mode === 'sah' && (<><p className={subH}>Masukkan kod pengesahan yang dihantar ke e-mel anda.</p>{emailFld}{kodFld}</>)}
            {mode === 'lupa' && (<><p className={subH}>Masukkan e-mel akaun anda. Kod tetapan semula akan dihantar ke e-mel itu.</p>{emailFld}</>)}
            {mode === 'reset' && (
              <>
                {kodFld}
                <Fld id="kata" label="Kata laluan baharu" hint={PW_HINT}><PasswordInput id="kata" autoComplete="new-password" aria-describedby="kata-h" value={v.pw} onChange={set('pw')} /></Fld>
              </>
            )}
            <Button type="submit" id="btn" className="mt-1 w-full" disabled={busy}>{LABEL[mode]}</Button>
            {(mode !== 'daftar' && !(mode === 'masuk' && local)) && (
              <div className="sub-actions flex flex-wrap gap-x-4 gap-y-1.5">
                {mode === 'masuk' && <button type="button" className={linkBtn} id="lupa" onClick={() => show('lupa')}>Lupa Kata Laluan</button>}
                {mode === 'sah' && <button type="button" className={linkBtn} id="hantar-semula" onClick={doResend}>Hantar semula kod</button>}
                {mode !== 'masuk' && back}
              </div>
            )}
            {entry && (
              <p className="m-0 text-center">
                {mode === 'daftar' ? 'Sudah Ada Akaun? ' : 'Belum Ada Akaun? '}
                <Button type="button" variant="outline" size="sm" id="tukar" onClick={() => show(mode === 'daftar' ? 'masuk' : 'daftar')}>{mode === 'daftar' ? 'Log Masuk' : 'Daftar'}</Button>
              </p>
            )}
          </form>
        )}
      </div>
      <Note tone="info" id="test-login-hint" className="mt-4" hidden={cfg?.env !== 'test' || mode !== 'masuk'}>
        Akaun ujian bersama? Pemohon perlu memilih <strong>E-mel</strong>. Staf boleh <a href="/admin-login.html">log masuk di ruang admin</a>.
      </Note>
      <p className="hint mt-4 text-center text-sm text-ink-2"><a href="/index.html">Kembali ke laman utama</a></p>
    </SplitLayout>
  );
}
