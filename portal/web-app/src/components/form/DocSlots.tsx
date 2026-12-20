// Document slots: one file picker per slot of /api/config docSlots. A picked file stays in memory on the page.
// Ids as in the old pages: `<prefix>-<slot>` (the file input), `-st`, `-warn`, `-err`; the row is `.slot[data-slot]`.
import { useCallback, useMemo, useRef, useState } from 'react';
import type { Config, DocSlot } from '@/lib/types';
import { bytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { AiMark } from '@/components/shared/bits';

export type Files = Record<string, File>;
interface Warn { text: string; ai: boolean }

export interface DocSlotsApi {
  /** Only files that passed the type and size check. */
  files: Files;
  /** The message of a rejected pick, by slot id. */
  problems: Record<string, string>;
  warns: Record<string, Warn>;
  flashing: string | null;
  /** Set or clear a slot from code (for example a file that auto-fill already holds). No checks are run. */
  setFile(slot: string, file: File | null): void;
  /** Called by the picker: checks type and size, keeps the file or records the problem. Clears the slot's warning. */
  choose(slot: string, file: File | null): void;
  /** A note under the slot; empty text hides it. ai: the AI document check flagged the file (the slot turns amber). */
  warn(slot: string, text: string, ai?: boolean): void;
  /** Draw the eye to a slot for two seconds. */
  flash(slot: string): void;
}

export function useDocSlots(upload: Config['upload'] | undefined): DocSlotsApi {
  const [files, setFiles] = useState<Files>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [warns, setWarns] = useState<Record<string, Warn>>({});
  const [flashing, setFlashing] = useState<string | null>(null);
  // Mirror, so a submit handler reads a file set earlier in the same tick.
  const live = useRef(files);
  const putFiles = useCallback((next: Files) => { live.current = next; setFiles(next); }, []);
  const without = <T,>(o: Record<string, T>, k: string) => { const { [k]: _gone, ...rest } = o; return rest; };

  return useMemo<DocSlotsApi>(() => ({
    get files() { return live.current; },
    problems, warns, flashing,
    setFile(slot, file) { putFiles(file ? { ...live.current, [slot]: file } : without(live.current, slot)); },
    choose(slot, f) {
      let msg = '';
      if (f && upload && !upload.types.includes(f.type)) msg = `${f.name}: jenis fail tidak diterima (PDF, JPG, PNG sahaja).`;
      else if (f && upload && f.size > upload.maxBytes) msg = `${f.name}: melebihi ${bytes(upload.maxBytes)}.`;
      else if (f && f.size === 0) msg = `${f.name}: fail kosong.`;
      setProblems((p) => (msg ? { ...p, [slot]: msg } : without(p, slot)));
      putFiles(f && !msg ? { ...live.current, [slot]: f } : without(live.current, slot));
      setWarns((w) => without(w, slot));
      setFlashing((x) => (x === slot ? null : x));
    },
    warn(slot, text, ai = false) { setWarns((w) => (text ? { ...w, [slot]: { text, ai } } : without(w, slot))); },
    flash(slot) { setFlashing(slot); window.setTimeout(() => setFlashing((x) => (x === slot ? null : x)), 2000); },
    // `files` is listed so that readers re-render after a change.
  }), [files, problems, warns, flashing, upload, putFiles]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function DocSlots({ api, slots, upload, prefix, id, onChange }: {
  api: DocSlotsApi; slots: DocSlot[]; upload: Config['upload']; prefix: string; id?: string;
  /** Called after every pick, with the slot id. */
  onChange?: (slot: string) => void;
}) {
  return (
    <div id={id}>
      {slots.map((s) => {
        const sid = `${prefix}-${s.id}`;
        const f = api.files[s.id];
        const warn = api.warns[s.id];
        const problem = api.problems[s.id];
        const amber = !!warn?.ai;
        return (
          <div key={s.id} data-slot={s.id}
            className={cn(
              'slot mb-3 grid grid-cols-[40px_1fr_auto] items-center gap-x-4 gap-y-3 rounded-lg border border-dashed border-line-2 bg-canvas px-4 py-3 max-[700px]:grid-cols-[40px_1fr]',
              f && 'ok border-solid border-[#A8D5C3] bg-ok-bg',
              amber && 'slot--semak border-solid border-[#E7BE74] bg-warn-bg',
              api.flashing === s.id && 'slot--flash',
            )}>
            <div className={cn('ico grid size-10 place-items-center rounded-md border border-line bg-white text-h3', f && 'border-[#A8D5C3]')} aria-hidden="true">{f ? '✓' : '📄'}</div>
            <div>
              <div className="nm text-sm leading-snug font-semibold">
                {s.label} <span className={cn('tag text-xs font-semibold', s.wajib ? 'req text-no' : 'text-ink-2')}>{s.wajib ? '(wajib)' : '(jika ada)'}</span>
              </div>
              <div className="st text-sm text-ink-2" id={`${sid}-st`}>{f ? `${f.name} · ${bytes(f.size)}` : 'Belum dipilih'}</div>
              <p className="warn m-0 mt-1 text-sm text-warn" id={`${sid}-warn`} role="status" hidden={!warn}>
                {warn?.ai && <AiMark />}{warn?.text}
              </p>
            </div>
            <label htmlFor={sid}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'pick relative cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand max-[700px]:col-span-full')}>
              {f ? 'Tukar' : 'Pilih fail'}
              <input type="file" id={sid} accept={upload.types.join(',')} className="absolute inset-0 size-full cursor-pointer opacity-0"
                aria-label={`${f ? 'Tukar fail' : 'Pilih fail'}: ${s.label}`} aria-describedby={`${sid}-st ${sid}-err`}
                onChange={(e) => { api.choose(s.id, e.target.files?.[0] || null); e.target.value = ''; onChange?.(s.id); }} />
            </label>
            <p className="err col-start-2 col-end-[-1] m-0 text-sm text-no max-[700px]:col-span-full" id={`${sid}-err`} hidden={!problem}>{problem}</p>
          </div>
        );
      })}
    </div>
  );
}
