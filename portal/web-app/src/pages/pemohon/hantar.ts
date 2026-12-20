// The submit flow of the application form (old pemohon.js hantar()): save, upload each file, AI check, submit.
// It can be run again after a failure and carries on from where it stopped, because `sub` remembers what is done.
import { request, ApiError } from '@/lib/api';
import { notify } from '@/components/shared/bits';
import { pick, type ConfigFormApi } from '@/components/form/ConfigForm';
import type { DocSlotsApi } from '@/components/form/DocSlots';
import type { CheckResult, Config, DocCheck, Upload, Values } from '@/lib/types';
import { auth, uploadFile, type Betul } from './session';

/** What the page remembers of the application being sent (old `st.sub`). */
export interface Sub {
  id: string | null;
  uploads: Upload[] | null;
  done: Record<string, boolean>;
  sent: boolean;
  semak: Record<string, DocCheck>;
  terima: boolean;
  ganti: Record<string, boolean>;
}
export const newSub = (): Sub => ({ id: null, uploads: null, done: {}, sent: false, semak: {}, terima: false, ganti: {} });

export interface ProgItem { label: string; s: 'wait' | 'run' | 'ok' | 'bad'; slot?: string }

/** Everything the flow needs from the form. The setters are the state of the form hook. */
export interface HantarCtx {
  cfg: Config;
  betul: Betul | null;
  fP: ConfigFormApi;
  fK: ConfigFormApi;
  docs: DocSlotsApi;
  sub: Sub | null;
  setSub(s: Sub): void;
  nilai(): Values;
  check(): CheckResult | null;
  akuan(): boolean;
  focusAkuan(): void;
  setErr(s: string): void;
  setItems(items: ProgItem[]): void;
  showProg(): void;
  setLabel(s: string): void;
  /** Redraw after `sub` changed. */
  bump(): void;
  /** True when a slot flagged by the AI check still holds the same file. */
  hasFlagged(): boolean;
  pergi(n: number): void;
  onDone(id: string): void;
}

const enc = encodeURIComponent;

export async function hantarFlow(c: HantarCtx): Promise<void> {
  const { cfg, betul, fP, fK, docs } = c;
  const wajib = cfg.docSlots.filter((s) => s.wajib);
  if (!c.sub) {
    c.setErr('');
    if (!fP.validate()) { c.pergi(1); return; }
    if (!fK.validate()) { c.pergi(2); return; }
    const kurang = betul ? [] : wajib.filter((s) => !docs.files[s.id]);
    if (kurang.length) { c.setErr('Lengkapkan semua dokumen wajib dahulu: ' + kurang.map((s) => s.label).join('; ') + '.'); return; }
    if (!c.akuan()) { c.setErr('Sila tandakan pengesahan.'); c.focusAkuan(); return; }
  }
  c.setErr(''); c.showProg();
  const files = docs.files;
  const slots = cfg.docSlots.filter((s) => files[s.id]);
  const items: ProgItem[] = [
    { label: betul ? 'Simpan pembetulan' : 'Simpan permohonan', s: 'wait' },
    ...slots.map((s): ProgItem => ({ label: 'Muat naik: ' + s.label, s: 'wait', slot: s.id })),
    { label: 'Hantar permohonan', s: 'wait' },
  ];
  let sub = c.sub;
  if (!sub) { sub = newSub(); c.setSub(sub); }
  if (sub.id) items[0].s = 'ok';
  items.forEach((it) => { if (it.slot && sub.done[it.slot]) it.s = 'ok'; });
  if (sub.sent) items[items.length - 1].s = 'ok';
  c.setItems([...items]);
  const at: { cur: ProgItem | null } = { cur: null };
  const mark = (it: ProgItem, s: ProgItem['s']) => { at.cur = it; it.s = s; c.setItems([...items]); };
  try {
    if (!sub.id) {
      mark(items[0], 'run');
      const all = c.nilai();
      const check = c.check();
      const res = await request<{ id: string; uploads?: Upload[] }>('POST', betul ? '/api/applications/' + enc(betul.id) + '/kemaskini' : '/api/applications', {
        profil: pick(all, cfg.profileFields.map((f) => f.key)),
        kewangan: pick(all, cfg.financialFields.map((f) => f.key)),
        semakanKendiri: { sesuai: !!(check && check.sesuai), sebab: (check && check.sebab) || '' },
        dokumen: slots.map((s) => { const f = files[s.id]; return { slot: s.id, name: f.name, type: f.type, size: f.size }; }),
      }, auth);
      sub.id = res.id; sub.uploads = res.uploads || [];
      fP.lock(); fK.lock(); c.bump();
      mark(items[0], 'ok');
    }
    for (const g of Object.keys(sub.ganti)) {
      const gf = docs.files[g];
      if (!gf) continue;
      const nu = await request<Upload>('POST', '/api/applications/' + enc(sub.id) + '/dokumen/' + enc(g), { name: gf.name, type: gf.type, size: gf.size }, auth);
      sub.uploads = (sub.uploads || []).filter((x) => x.slot !== nu.slot).concat([nu]);
      delete sub.ganti[g];
    }
    for (const u of sub.uploads || []) {
      const file = docs.files[u.slot];
      if (sub.done[u.slot] || !file) continue;
      const it = items.find((x) => x.slot === u.slot) || { label: u.slot, s: 'wait' as const };
      mark(it, 'run');
      await uploadFile(u, file);
      sub.done[u.slot] = true; mark(it, 'ok');
      // F4: ask the AI whether the file is the requested kind. Best effort: never blocks.
      try {
        const sk = await request<DocCheck>('POST', '/api/applications/' + enc(sub.id) + '/dokumen/' + enc(u.slot) + '/semak', {}, auth);
        sub.semak[u.slot] = sk;
        docs.warn(u.slot, sk.sepadan ? '' : 'Fail ini nampak seperti: ' + sk.dikesan + '.', true);
      } catch { /* the check is optional */ }
    }
    c.bump();
    if (c.hasFlagged() && !sub.terima) {
      sub.terima = true;
      c.setLabel('Hantar Juga');
      requestAnimationFrame(() => document.getElementById('doc-semak')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    if (!sub.sent) {
      mark(items[items.length - 1], 'run');
      await request('POST', '/api/applications/' + enc(sub.id) + '/submit', {}, auth);
      sub.sent = true; mark(items[items.length - 1], 'ok');
    }
    sessionStorage.removeItem('semy_semak');
    if (betul) notify('Pembetulan dihantar: ' + sub.id);
    c.onDone(sub.id);
  } catch (e) {
    if (at.cur) mark(at.cur, 'bad');
    if (e instanceof ApiError && e.status === 401) { location.replace('/login.html'); return; }
    c.setErr('Permohonan belum selesai. ' + (e instanceof Error ? e.message : '') + ' Tekan "Cuba Lagi" untuk menyambung.');
    c.setLabel('Cuba Lagi');
  }
}
