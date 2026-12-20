// A form drawn from the field lists of /api/config (profileFields, financialFields). Used by the landing page
// self-check and by the pemohon application form. The ids are the ones the old pages used: `<prefix>-<key>`,
// `<prefix>-<key>-err`, `<prefix>-sum`; a checkbox group has `<prefix>-<key>-0..n`, a yes/no has `-ya` and `-tidak`.
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import type { FieldDef, Values } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

/** What a control holds: text for inputs and selects, a list for checkbox groups, true/false/null for yes/no. */
type Raw = string | string[] | boolean | null;

export const pick = (obj: Values, keys: string[]): Values => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));
/** The field definitions for `keys`, in the order of `keys`. */
export const fieldsOf = (list: FieldDef[], keys: string[]): FieldDef[] => keys.map((k) => list.find((f) => f.key === k)).filter((f): f is FieldDef => !!f);

const isNumber = (f: FieldDef) => f.type === 'money' || f.type === 'pct';
const isGroup = (f: FieldDef) => f.type === 'multi' || f.type === 'bool';
function toRaw(f: FieldDef, v: unknown): Raw {
  if (f.type === 'multi') return Array.isArray(v) ? v.map(String) : [];
  if (f.type === 'bool') return v === true || v === false ? v : null;
  if (isNumber(f)) return v === null || v === undefined ? '' : String(v);
  return v ? String(v) : '';
}
function read(f: FieldDef, raw: Raw): unknown {
  if (f.type === 'multi') return Array.isArray(raw) ? raw : [];
  if (f.type === 'bool') return typeof raw === 'boolean' ? raw : null;
  const s = String(raw ?? '').trim();
  if (isNumber(f)) return s === '' ? null : Number(s);
  return s === '' ? null : s;
}
const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

export interface ConfigFormApi {
  prefix: string;
  fields: FieldDef[];
  errors: Record<string, string>;
  locked: boolean;
  summaryRef: RefObject<HTMLDivElement | null>;
  /** What the control of `f` holds now. */
  raw(f: FieldDef): Raw;
  change(f: FieldDef, v: Raw): void;
  /** koperasiSahaja fields show only when badanPendaftaran is SKM. */
  visible(f: FieldDef): boolean;
  /** The id of the element to focus for `f`. */
  focusId(f: FieldDef): string;
  /** The values of the visible fields: text trimmed, empty as null, money and percent as numbers. */
  get(): Values;
  /** Put values in. With onlyEmpty, a field that already has a value keeps it. Returns the keys that changed. */
  fill(values: Values, onlyEmpty?: boolean): string[];
  /** Check every visible field. Shows the errors and the summary; returns true when all is well. */
  validate(): boolean;
  /** Disable every control (after a successful submit). */
  lock(): void;
}

/**
 * const form = useConfigForm({ fields, initial, prefix: 'pf' });  <ConfigForm form={form} layout="row" id="f-profil" />
 * extBadan: gives badanPendaftaran when that field lives in another form.
 */
export function useConfigForm(o: { fields: FieldDef[]; initial?: Values; prefix: string; extBadan?: () => unknown }): ConfigFormApi {
  const { fields, initial, prefix, extBadan } = o;
  const [changed, setChanged] = useState<Record<string, Raw>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [locked, setLocked] = useState(false);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  // Mirror of `changed`, so get() and validate() see a value set earlier in the same event handler.
  const live = useRef(changed);

  const raw = useCallback((f: FieldDef): Raw => (f.key in live.current ? live.current[f.key] : toRaw(f, initial?.[f.key])), [initial]);
  const badan = useCallback(() => {
    if (extBadan) return extBadan();
    const f = fields.find((x) => x.key === 'badanPendaftaran');
    return f ? read(f, raw(f)) : null;
  }, [extBadan, fields, raw]);
  const visible = useCallback((f: FieldDef) => !f.koperasiSahaja || badan() === 'SKM', [badan]);
  const focusId = useCallback((f: FieldDef) => {
    const id = `${prefix}-${f.key}`;
    return f.type === 'multi' ? `${id}-0` : f.type === 'bool' ? `${id}-ya` : id;
  }, [prefix]);

  const put = (next: Record<string, Raw>) => { live.current = next; setChanged(next); };

  return useMemo<ConfigFormApi>(() => ({
    prefix, fields, errors, locked, summaryRef, raw, visible, focusId,
    change(f, v) {
      put({ ...live.current, [f.key]: v });
      // An error goes away as soon as the field is changed; the next submit checks again.
      setErrors((e) => { if (!e[f.key]) return e; const { [f.key]: _gone, ...rest } = e; return rest; });
    },
    get() {
      return Object.fromEntries(fields.filter(visible).map((f) => [f.key, read(f, raw(f))]));
    },
    fill(values, onlyEmpty = false) {
      const next = { ...live.current };
      const done: string[] = [];
      for (const f of fields) {
        if (!(f.key in values) || isEmpty(values[f.key])) continue;
        if (onlyEmpty && !isEmpty(read(f, raw(f)))) continue;
        next[f.key] = toRaw(f, values[f.key]);
        done.push(f.key);
      }
      if (done.length) put(next);
      return done;
    },
    validate() {
      const tiada = badan() === 'Tiada Pendaftaran Organisasi';
      const found: Record<string, string> = {};
      for (const f of fields) {
        if (!visible(f)) continue;
        const val = read(f, raw(f));
        const kosong = isEmpty(val);
        const pilihan = f.key === 'noPendaftaran' || f.key === 'noDalamAkaun';
        if (kosong && !(tiada && pilihan)) found[f.key] = isGroup(f) || f.type === 'select' ? 'Sila pilih.' : 'Ruangan ini wajib diisi.';
        else if (!kosong && f.type === 'money' && (Number.isNaN(val) || (val as number) < 0)) found[f.key] = 'Masukkan jumlah RM yang sah (0 atau lebih).';
        else if (!kosong && f.type === 'pct' && (Number.isNaN(val) || (val as number) < 0 || (val as number) > 100)) found[f.key] = 'Masukkan nilai antara 0 hingga 100.';
      }
      setErrors(found);
      const ok = !Object.keys(found).length;
      if (!ok) requestAnimationFrame(() => summaryRef.current?.focus());
      return ok;
    },
    lock() { setLocked(true); },
    // `changed` is listed so that readers of raw() re-render after a change.
  }), [prefix, fields, errors, locked, changed, raw, visible, focusId, badan]); // eslint-disable-line react-hooks/exhaustive-deps
}

const optCls = 'opt flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-line-2 bg-white px-3 py-1.5 text-sm font-normal transition-colors hover:border-[#A9ADBF] has-[input:checked]:border-brand has-[input:checked]:bg-info-bg';
const optsCls = 'opts grid grid-cols-2 gap-2 max-[359px]:grid-cols-1';
const boxCls = 'm-0 size-4 shrink-0 accent-brand';

function Control({ form, f }: { form: ConfigFormApi; f: FieldDef }) {
  const id = `${form.prefix}-${f.key}`;
  const errId = `${id}-err`;
  const bad = !!form.errors[f.key];
  const raw = form.raw(f);
  const common = { 'aria-describedby': errId, 'aria-invalid': bad, disabled: form.locked };

  if (f.type === 'multi') {
    const list = Array.isArray(raw) ? raw : [];
    return (
      <div className={optsCls}>
        {(f.options || []).map((o, i) => (
          <label key={o} className={optCls} htmlFor={`${id}-${i}`}>
            <input type="checkbox" className={boxCls} id={`${id}-${i}`} value={o} checked={list.includes(o)} {...common}
              onChange={(e) => form.change(f, e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />
            {o}
          </label>
        ))}
      </div>
    );
  }
  if (f.type === 'bool') {
    return (
      <div className={optsCls}>
        <label className={optCls} htmlFor={`${id}-ya`}>
          <input type="radio" className={boxCls} name={id} id={`${id}-ya`} value="true" checked={raw === true} onChange={() => form.change(f, true)} {...common} />Ya
        </label>
        <label className={optCls} htmlFor={`${id}-tidak`}>
          <input type="radio" className={boxCls} name={id} id={`${id}-tidak`} value="false" checked={raw === false} onChange={() => form.change(f, false)} {...common} />Tidak
        </label>
      </div>
    );
  }
  const value = typeof raw === 'string' ? raw : '';
  if (f.type === 'select') {
    return (
      <NativeSelect id={id} value={value} onChange={(e) => form.change(f, e.target.value)} {...common}>
        <NativeSelectOption value="">- Pilih -</NativeSelectOption>
        {(f.options || []).map((o) => <NativeSelectOption key={o} value={o}>{o}</NativeSelectOption>)}
      </NativeSelect>
    );
  }
  if (f.type === 'textarea') return <Textarea id={id} rows={4} value={value} onChange={(e) => form.change(f, e.target.value)} {...common} />;
  if (f.type === 'date') return <Input type="date" id={id} value={value} onChange={(e) => form.change(f, e.target.value)} {...common} />;
  if (isNumber(f)) {
    const affix = <span aria-hidden="true" className="px-3 font-semibold text-ink-2">{f.type === 'money' ? 'RM' : '%'}</span>;
    return (
      <div className={cn('affix flex items-center overflow-hidden rounded-md border border-input bg-white focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/50', bad && 'border-no')}>
        {f.type === 'money' && affix}
        <Input type="number" id={id} inputMode="decimal" step="any" min={0} max={f.type === 'pct' ? 100 : undefined} value={value}
          className="rounded-none border-0 focus-visible:ring-0" onChange={(e) => form.change(f, e.target.value)} {...common} />
        {f.type === 'pct' && affix}
      </div>
    );
  }
  return <Input type="text" id={id} value={value} onChange={(e) => form.change(f, e.target.value)} {...common} />;
}

/**
 * layout "pill": label above the control, two columns (landing page).
 * layout "row": label, colon, control on one line, two columns (application form).
 * `id` goes on the grid that holds the fields; the error summary `<prefix>-sum` sits right above it.
 */
export function ConfigForm({ form, layout, id, className }: { form: ConfigFormApi; layout: 'pill' | 'row'; id?: string; className?: string }) {
  const shown = form.fields.filter(form.visible);
  const bad = shown.filter((f) => form.errors[f.key]);
  const labelCls = 'text-sm font-semibold text-ink';
  return (
    <>
      <div ref={form.summaryRef} id={`${form.prefix}-sum`} role="alert" tabIndex={-1} hidden={!bad.length}
        className="err-sum mb-4 rounded-md border border-[#F2C3C6] bg-no-bg px-4 py-3 text-sm text-[#8E2229]">
        <p className="m-0 mb-1"><strong>Sila betulkan {bad.length} ruangan:</strong></p>
        <ul className="m-0 list-disc pl-6">
          {bad.map((f) => (
            <li key={f.key}>
              <a className="text-[#8E2229]" href={`#${form.focusId(f)}`} data-for={form.focusId(f)}
                onClick={(e) => { e.preventDefault(); document.getElementById(form.focusId(f))?.focus(); }}>{f.label}</a>
            </li>
          ))}
        </ul>
      </div>
      <div id={id} className={cn(layout === 'row'
        ? 'rows grid grid-cols-2 gap-x-8 gap-y-4 max-[860px]:grid-cols-1'
        : 'form grid grid-cols-2 gap-x-6 gap-y-4 max-[760px]:grid-cols-1', className)}>
        {shown.map((f) => {
          const fid = `${form.prefix}-${f.key}`;
          const group = isGroup(f);
          const wide = f.type === 'textarea' || f.type === 'multi';
          const error = form.errors[f.key];
          const star = <span className="req text-no" aria-hidden="true"> *</span>;
          const label = group
            ? <span className={cn('lbl', labelCls)} id={`${fid}-l`}>{f.label}{star}</span>
            : <label className={labelCls} htmlFor={fid}>{f.label}{star}</label>;
          const err = <p className="err m-0 mt-1 text-sm text-no" id={`${fid}-err`} hidden={!error}>{error}</p>;
          const groupProps = group ? { role: 'group', 'aria-labelledby': `${fid}-l` } : {};
          return layout === 'row' ? (
            <div key={f.key} {...groupProps} className={cn('rowf grid grid-cols-[200px_12px_1fr] items-center gap-1.5 max-[860px]:grid-cols-1', wide && 'wide col-span-full', error && 'has-error')}>
              {label}
              <span className="c text-ink-2 max-[860px]:hidden" aria-hidden="true">:</span>
              <div><Control form={form} f={f} />{err}</div>
            </div>
          ) : (
            <div key={f.key} {...groupProps} className={cn('field flex flex-col gap-1.5', wide && 'wide col-span-full', error && 'has-error')}>
              {label}
              <Control form={form} f={f} />
              {err}
            </div>
          );
        })}
      </div>
    </>
  );
}
