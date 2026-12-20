// An amount field that shows what the budget balance will be after saving. Used by the Bajet form (prefix "bj")
// and by the decision form (prefix "k"). Staff must tick a box before a save that makes a deficit worse, and
// (decision only) before an amount above the usual limit. Ticks are cleared when the amount changes, not on
// submit, so a failed submit keeps them.
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ApiError, errorText } from '@/lib/api';
import { rm } from '@/lib/format';
import type { Budget } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { admin, is403 } from './session';
import { msgClass } from './ui';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface BudgetPreview {
  /** Props for the amount <input type="number">. */
  input: { value: string; disabled: boolean; step: string; onChange(e: ChangeEvent<HTMLInputElement>): void; 'aria-describedby': string; ref(el: HTMLInputElement | null): void };
  /** Fields and the save button are off while the balance loads or a save runs. */
  busy: boolean;
  err: string;
  ok: boolean;
  /** The balance note, the two tick boxes and the retry button: put it right after the amount field's error line. */
  extras: ReactNode;
  /** Read the budget again. initial: also clear the error and (Bajet form) put the stored budget in the field. */
  load(initial: boolean): void;
  /** Check the amount and the ticks, then call send(amount, balanceAfterSave). */
  submit(send: (n: number, balance: number) => Promise<unknown>): void;
}

/**
 * prefix: "bj" (budget form: the amount is the whole budget) or "k" (decision form: the amount is one payout).
 * start: the amount to show first. previous: the payout already stored for this application (decision form).
 * cap: the usual upper limit of one payout, 0 for none. onBudget: called with every budget read or saved.
 */
export function useBudgetPreview(o: { prefix: 'bj' | 'k'; start: string; previous: number; cap: number; onBudget?: (b: Budget) => void }): BudgetPreview {
  const { prefix, cap } = o;
  const isBudget = prefix === 'bj';
  const [snapshot, setSnapshot] = useState<Budget | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState(o.start);
  const [bad, setBad] = useState(false);
  const [consent, setConsent] = useState(false);
  const [capOk, setCapOk] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(true);
  const previous = useRef(o.previous);
  const token = useRef(0);
  const alive = useRef(true);
  const refs = useRef<{ field: HTMLInputElement | null; consent: HTMLInputElement | null; cap: HTMLInputElement | null }>({ field: null, consent: null, cap: null });
  const onBudget = useRef(o.onBudget);
  onBudget.current = o.onBudget;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // The amount as a number, or null when it is not a valid RM amount with at most two decimals.
  function value(): number | null {
    let n = text.trim() === '' ? NaN : Number(text);
    if (!isBudget && text.trim() === '' && !bad) n = 0;
    if (!Number.isFinite(n) || n < 0 || n > 1e12 || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return null;
    return n;
  }
  const n = value();
  const balance = snapshot && n !== null ? round2(isBudget ? n - snapshot.jumlahDisalurkan : snapshot.baki + previous.current - n) : null;
  const now = snapshot ? round2(snapshot.baki) : 0;
  const needCap = !!snapshot && !!cap && n !== null && n > cap;
  // Ask for the acknowledgement only when this save makes the deficit worse.
  const needAck = balance !== null && balance < 0 && balance < now;
  let info: string;
  if (failed) info = 'Baki bajet tidak dapat disemak. Cuba lagi sebelum menyimpan.';
  else if (!snapshot) info = 'Menyemak baki bajet…';
  else if (balance === null) info = 'Baki semasa: ' + rm(snapshot.baki);
  else {
    info = balance === now ? `Baki: ${rm(balance)}.` : `Baki selepas simpanan: ${rm(balance)} (sekarang ${rm(snapshot.baki)}).`;
    if (balance < 0) info += ` Jumlah disalurkan akan melebihi bajet sebanyak ${rm(-balance)}.`;
  }

  const load = useCallback((initial: boolean) => {
    const t = ++token.current;
    setFailed(false); setOk(false);
    if (initial) setErr('');
    setSnapshot(null); setConsent(false); setCapOk(false); setBusy(true);
    admin<Budget>('GET', '/api/admin/budget').then((b) => {
      if (t !== token.current || !alive.current) return;
      setSnapshot(b);
      onBudget.current?.(b);
      if (isBudget && initial) { setText(String(b.jumlahBajet)); setBad(false); }
      setBusy(false);
    }, (e) => {
      if (t !== token.current || is403(e) || !alive.current) return;
      setFailed(true);
    });
  }, [isBudget]);

  function submit(send: (n: number, balance: number) => Promise<unknown>) {
    if (!snapshot || busy) return;
    setErr(''); setOk(false);
    const miss = n === null ? 'field' : needAck && !consent ? 'consent' : needCap && !capOk ? 'cap' : null;
    if (miss || n === null || balance === null) {
      setErr(miss === 'consent' ? 'Sila sahkan lebihan bajet untuk meneruskan.' : miss === 'cap' ? 'Sila sahkan jumlah yang melebihi had biasa.' : 'Masukkan jumlah RM yang sah dengan maksimum dua tempat perpuluhan.');
      refs.current[miss || 'field']?.focus();
      return;
    }
    setBusy(true);
    const t = ++token.current;
    send(n, balance).then((res) => {
      if (t !== token.current || !alive.current) return;
      if (isBudget) { const b = res as Budget; setSnapshot(b); onBudget.current?.(b); setText(String(b.jumlahBajet)); }
      else { setSnapshot({ ...snapshot, baki: balance }); previous.current = n; }
      setConsent(false); setCapOk(false); setOk(true); setBusy(false);
    }, (e) => {
      if (t !== token.current || is403(e) || !alive.current) return;
      setErr(errorText(e));
      if (e instanceof ApiError && e.status === 409) load(false); else setBusy(false);
    });
  }

  const tick = 'mt-1 flex items-start gap-2 text-sm';
  const extras = (
    <>
      <p id={`${prefix}-projection`} role="status" className={msgClass(balance !== null && balance < 0 ? 'warn' : 'info')}>{info}</p>
      <label htmlFor={`${prefix}-confirm`} hidden={!needAck} className={tick}>
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand" id={`${prefix}-confirm`} aria-describedby={`${prefix}-projection`} checked={consent} disabled={busy}
          ref={(el) => { refs.current.consent = el; }} onChange={(e) => setConsent(e.target.checked)} />
        {' '}Saya faham baki akan menjadi negatif dan ingin meneruskan.
      </label>
      <label htmlFor={`${prefix}-had`} hidden={!needCap} className={tick}>
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand" id={`${prefix}-had`} checked={capOk} disabled={busy}
          ref={(el) => { refs.current.cap = el; }} onChange={(e) => setCapOk(e.target.checked)} />
        {' '}Jumlah melebihi had biasa {rm(cap)}. Saya sahkan jumlah ini betul.
      </label>
      <Button type="button" variant="outline" size="sm" className="self-start" hidden={!failed} onClick={() => load(isBudget && text === '')}>Muat semula bajet</Button>
    </>
  );

  return {
    input: {
      value: text, disabled: busy, step: '0.01', 'aria-describedby': `${prefix}-projection ${prefix}-err`,
      ref: (el) => { refs.current.field = el; },
      onChange: (e) => { setText(e.target.value); setBad(e.target.validity.badInput); setErr(''); setOk(false); setConsent(false); setCapOk(false); },
    },
    busy, err, ok, extras, load, submit,
  };
}
