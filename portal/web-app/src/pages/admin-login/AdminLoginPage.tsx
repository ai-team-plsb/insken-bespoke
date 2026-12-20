// Staff login: Cognito (or local mode), then a check of the staf group through GET /api/admin/applications.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, request, useConfig, errorText } from '@/lib/api';
import { createAuth } from '@/lib/auth';
import { SplitLayout, splitH1 } from '@/components/shell/SplitLayout';
import { PasswordInput } from '@/components/shared/bits';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const auth = createAuth('staf');
const MSG_KEY = 'semy.staf.msg';
const NOT_STAF = 'Akaun ini bukan akaun staf.';
const check = () => request('GET', '/api/admin/applications', undefined, auth);
const msg = 'amsg my-3 rounded-md border px-4 py-3 text-sm';
const errBox = `${msg} amsg--err border-[#F2C3C6] bg-no-bg text-[#8E2229]`;
const field = 'field flex flex-col gap-1.5';
const label = 'text-sm font-semibold text-ink';

export function AdminLoginPage() {
  const config = useConfig();
  const cfg = config.data;
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const started = useRef(false);

  // A 403 means the account is real but not staff: drop the session and say so.
  function notStaf(e: unknown) {
    if (e instanceof ApiError && e.status === 403) { auth.logout(); setErr(NOT_STAF); return true; }
    return false;
  }
  useEffect(() => {
    if (!cfg || started.current) return;
    started.current = true;
    const flash = sessionStorage.getItem(MSG_KEY);
    if (flash) { sessionStorage.removeItem(MSG_KEY); setErr(flash); }
    if (auth.signedIn()) check().then(() => location.replace('/admin.html'), notStaf);
    emailRef.current?.focus();
  }, [cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!cfg) return;
    const mel = email.trim();
    if (!mel || (!cfg.local && !pw)) { setErr('Isi e-mel dan kata laluan.'); return; }
    setBusy(true); setErr('');
    try {
      await auth.login(mel, pw);
      await check();
      setPw('');
      location.href = '/admin.html';
    } catch (e) { if (!notStaf(e)) setErr(errorText(e)); }
    setBusy(false);
  }

  return (
    <SplitLayout asideTitle="Ruang Admin INSKEN" asideText="Untuk pegawai yang menyaring dan mengesahkan permohonan."
      asideItems={['Senarai dan butiran permohonan', 'Pengurusan bajet penyaluran', 'Dashboard permohonan']}>
      <h1 tabIndex={-1} className={splitH1}>Log Masuk Admin</h1>
      <p className="hint text-sm text-ink-2">Untuk pegawai INSKEN sahaja.</p>
      <div id="load-err" className={errBox} role="alert" hidden={!config.error}>{config.error ? 'Laman tidak dapat dimuatkan. ' + errorText(config.error) : ''}</div>
      <div id="login-msg" className={errBox} role="alert" hidden={!err}>{err}</div>
      <p className={`${msg} amsg--warn border-[#F0D9AE] bg-warn-bg text-[#6B4710]`} id="local-note" hidden={!cfg?.local}>Mod setempat: kata laluan tidak diperlukan.</p>
      <form id="login-form" className="form form--one grid grid-cols-1 gap-4" noValidate onSubmit={submit}>
        <div className={field}>
          <label className={label} htmlFor="st-email">E-mel</label>
          <Input ref={emailRef} type="email" id="st-email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className={field} id="pw-wrap" hidden={!cfg || !!cfg.local}>
          <label className={label} htmlFor="st-pw">Kata laluan</label>
          <PasswordInput id="st-pw" toggleId="st-lihat" hideLabel="Sembunyikan kata laluan" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <Button className="mt-1 w-full" type="submit" id="st-go" disabled={busy || !cfg}>Log Masuk</Button>
      </form>
    </SplitLayout>
  );
}
