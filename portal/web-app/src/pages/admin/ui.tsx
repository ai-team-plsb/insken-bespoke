// Small pieces used across the staff page: messages, status pills, links, value lists, folded sections.
import type { ComponentProps, ReactNode } from 'react';
import { fmtValue, STATUS_BM } from '@/lib/format';
import type { FieldDef, Status, Values } from '@/lib/types';
import { cn } from '@/lib/utils';
import { safeUrl } from './session';

export const hint = 'hint text-sm text-ink-2';
export const card = 'card rounded-lg border border-line bg-white p-6 shadow-card';
export const cardH = 'mb-4 text-h2 leading-tight font-bold text-brand';
export const barhead = 'barhead mt-8 mb-4 border-b border-line pb-2 text-h3 font-semibold text-brand';
export const label = 'text-sm font-semibold text-ink';
export const field = 'field flex flex-col gap-1.5';
/** Hidden from sight, read by screen readers. */
export const sr = 'sr sr-only';
export const DASH = '—';

const MSG = {
  err: 'amsg--err border-[#F2C3C6] bg-no-bg text-[#8E2229]',
  ok: 'amsg--ok border-[#BFE0D2] bg-ok-bg text-[#145F47]',
  warn: 'amsg--warn border-[#F0D9AE] bg-warn-bg text-[#6B4710]',
  info: 'amsg--info border-[#D6D8EC] bg-info-bg text-brand',
};
export const msgClass = (tone: keyof typeof MSG) => cn('amsg my-3 rounded-md border px-4 py-3 text-sm', MSG[tone]);
export function Msg({ tone, as: Tag = 'div', className, ...props }: ComponentProps<'div'> & { tone: keyof typeof MSG; as?: 'div' | 'p' }) {
  return <Tag className={cn(msgClass(tone), className)} {...props} />;
}

// Colour only for the two states that ask for attention; every pill keeps its text.
export function StatusPill({ status, id }: { status: Status | string; id?: string }) {
  const tone = status === 'DISAHKAN' ? 'ok bg-ok-bg text-ok' : status === 'PERLU_PEMBETULAN' ? 'warn bg-warn-bg text-warn' : 'bg-info-bg text-brand';
  return (
    <span id={id} className={cn('pill chip--status inline-flex min-h-6 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', tone)}>
      {STATUS_BM[status as Status] || status}
    </span>
  );
}

/** A link that opens in a new tab, or plain text when the address is not safe. */
export function ExtLink({ url, children }: { url: unknown; children: ReactNode }) {
  const u = safeUrl(url);
  if (!u) return <span>{children}</span>;
  return <a href={u} target="_blank" rel="noopener noreferrer">{children}<span className={sr}> (dibuka dalam tab baharu)</span></a>;
}

/** Field labels beside their values. koperasiSahaja fields show only when the record holds them. */
export function ValueList({ fields, values }: { fields: FieldDef[]; values: Values }) {
  return (
    <dl className="sum m-0 grid grid-cols-[minmax(140px,240px)_1fr] gap-x-4 gap-y-2 max-[600px]:grid-cols-1 max-[600px]:gap-0.5">
      {fields.filter((f) => !f.koperasiSahaja || f.key in values).map((f) => (
        <div key={f.key} className="contents">
          <dt className="text-sm font-semibold text-ink-2">{f.label}</dt>
          <dd className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere] max-[600px]:mb-2">{fmtValue(f, values[f.key])}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A section that starts folded; the heading is the switch. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="fold group">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <h3 className={cn(barhead, "flex justify-between after:text-ink-2 after:content-['+'] group-open:after:content-['–']")}>{title}</h3>
      </summary>
      {children}
    </details>
  );
}
