// State of the three-page application form: the two config forms, the document slots, the self-check card,
// the page number and the submit flow. BorangView draws it.
import { useEffect, useReducer, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { request } from '@/lib/api';
import { pick, useConfigForm } from '@/components/form/ConfigForm';
import { useDocSlots } from '@/components/form/DocSlots';
import type { CheckResult, Config, DocSlot, Values } from '@/lib/types';
import { hantarFlow, type ProgItem, type Sub } from './hantar';
import type { Betul } from './session';

export function useBorang(o: { cfg: Config; seed: Values; betul: Betul | null; onDone(id: string): void }) {
  const { cfg, seed, betul, onDone } = o;
  const fP = useConfigForm({ fields: cfg.profileFields, initial: seed, prefix: 'pp' });
  const fK = useConfigForm({ fields: cfg.financialFields, initial: seed, prefix: 'pk', extBadan: () => fP.get().badanPendaftaran });
  const docs = useDocSlots(cfg.upload);
  const [nav, setNav] = useState({ hal: 1, n: 0 });
  const hal = nav.hal;
  const [label, setLabel] = useState(betul ? 'Hantar Semula' : 'Hantar Permohonan');
  const [err, setErr] = useState('');
  const [items, setItems] = useState<ProgItem[]>([]);
  const [progShown, showProg] = useState(false);
  const [akuan, setAkuan] = useState(false);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [checkErr, setCheckErr] = useState('');
  const checkRef = useRef<CheckResult | null>(null);
  const seq = useRef(0);
  const subRef = useRef<Sub | null>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const akuanRef = useRef<HTMLInputElement | null>(null);
  const akuanNow = useRef(false);
  akuanNow.current = akuan;

  const nilai = (): Values => ({ ...fP.get(), ...fK.get() });
  const wajib: DocSlot[] = cfg.docSlots.filter((s) => s.wajib);
  const sub = subRef.current;
  // Slots the AI check flagged whose file has not been replaced yet.
  const flaggedNow = (): DocSlot[] => {
    const s = subRef.current;
    return s && !s.sent ? cfg.docSlots.filter((d) => s.semak[d.id] && s.semak[d.id].sepadan === false) : [];
  };
  const flagged = flaggedNow();

  function runCheck() {
    const n = ++seq.current, cf = cfg.checkFields, all = nilai();
    checkRef.current = null; setCheck(null); setCheckErr('');
    request<CheckResult>('POST', '/api/check', { profil: pick(all, cf.profil), kewangan: pick(all, cf.kewangan) }).then((r) => {
      if (n === seq.current) { checkRef.current = r; setCheck(r); }
    }, (e: Error) => { if (n === seq.current) setCheckErr(e.message); });
  }
  const pergi = (n: number) => { setNav((s) => ({ hal: n, n: s.n + 1 })); if (n === 3) runCheck(); };
  // Each move: focus the page heading and scroll to the top.
  useEffect(() => {
    document.getElementById('h-p' + nav.hal)?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [nav]);

  // Correction: the files already stored are named on their slots.
  useEffect(() => {
    if (betul) Object.keys(betul.dokumen).forEach((k) => docs.warn(k, 'Fail sedia ada: ' + betul.dokumen[k].name + '. Pilih fail baharu hanya jika perlu ditukar.'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A file picked after the application was saved: register it again, upload it and forget its check.
  function onSlot(id: string) {
    const s = subRef.current;
    if (s && s.id && id && !s.sent) {
      if (s.semak[id] && s.semak[id].sepadan === false) setLabel('Semak & Hantar');
      s.done[id] = false; delete s.semak[id]; s.terima = false; s.ganti[id] = true;
      bump();
    }
  }
  // "Tukar Fail": go to the first flagged slot, focus its file picker and flash it.
  function keFail() {
    const s = flaggedNow()[0];
    if (!s) return;
    docs.flash(s.id);
    document.querySelector(`#f-slots .slot[data-slot="${s.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    document.getElementById('doc-' + s.id)?.focus({ preventScroll: true });
  }

  const send = useMutation({
    mutationFn: () => hantarFlow({
      cfg, betul, fP, fK, docs, sub: subRef.current, setSub: (s) => { subRef.current = s; }, nilai, check: () => checkRef.current,
      akuan: () => akuanNow.current, focusAkuan: () => akuanRef.current?.focus(), setErr, setItems, showProg: () => showProg(true), setLabel, bump,
      hasFlagged: () => flaggedNow().length > 0, pergi, onDone,
    }),
  });

  return {
    cfg, fP, fK, docs, hal, label, err, items, progShown, akuan, setAkuan, akuanRef, check, checkErr, wajib, sub, flagged, betul,
    busy: send.isPending, pergi, onSlot, keFail, hantar: () => send.mutate(), subSent: () => !!(subRef.current && subRef.current.sent),
  };
}
export type Borang = ReturnType<typeof useBorang>;
