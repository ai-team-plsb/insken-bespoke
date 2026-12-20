// Small shared pieces: notes, chips, the AI mark, empty states, form fields, toasts.
import { useState, type ComponentProps, type ReactNode } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { Tone } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const NOTE: Record<Exclude<Tone, 'neutral'>, string> = {
  warn: 'border-[#F0D9AE] bg-warn-bg text-ink',
  no: 'border-[#F2C3C6] bg-no-bg text-[#8E2229]',
  info: 'border-[#D6D8EC] bg-info-bg text-brand',
  ok: 'border-[#BFE0D2] bg-ok-bg text-[#145F47]',
};
/** A message box. tone "no" is an error (give it role="alert"), "info" and "ok" a status, "warn" a caution. */
export function Note({ tone = 'warn', wide, className, ...props }: ComponentProps<'div'> & { tone?: Exclude<Tone, 'neutral'>; wide?: boolean }) {
  return <div className={cn('mb-3 rounded-md border px-4 py-3 text-sm', NOTE[tone], wide && 'mx-auto mb-8 max-w-[760px]', className)} {...props} />;
}

const CHIP: Record<Tone, string> = {
  ok: 'bg-ok-bg text-ok',
  no: 'bg-no-bg text-no',
  warn: 'bg-warn-bg text-warn',
  info: 'bg-info-bg text-brand',
  neutral: 'bg-canvas text-ink-2',
};
/** A small coloured label for a status or a result. */
export function Chip({ tone = 'neutral', className, ...props }: ComponentProps<'span'> & { tone?: Tone }) {
  return <span className={cn('chip inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', CHIP[tone], className)} {...props} />;
}

/** Sparkle icon that marks an AI check; the hidden text names it for screen readers. */
export function AiMark() {
  return (
    <span className="ai-mark mr-1 inline-flex items-center align-[-3px]">
      <svg viewBox="0 0 24 24" className="ai-ico size-4 flex-none fill-current" aria-hidden="true" focusable="false">
        <path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
      </svg>
      <span className="sr-only">Semakan AI: </span>
    </span>
  );
}

/** Shown where a list has nothing: a title, one line, and an optional action. */
export function EmptyState({ id, title, text, action, actionId, onAction }: { id?: string; title: string; text?: string; action?: string; actionId?: string; onAction?: () => void }) {
  return (
    <div id={id} className="empty-st flex flex-col items-center gap-1 px-4 py-8 text-center text-ink-2">
      <p className="m-0 text-base font-bold text-ink">{title}</p>
      {text && <p className="m-0 mb-3 text-sm">{text}</p>}
      {action && <Button type="button" variant="outline" size="sm" id={actionId} onClick={onAction}>{action}</Button>}
    </div>
  );
}

/** A labelled form control with an optional hint and error line. Put the control in as the child and give it `id={id}`. */
export function Field({ id, label, hint, error, wide, className, children }: { id: string; label: ReactNode; hint?: ReactNode; error?: string; wide?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn('field flex flex-col gap-1.5', wide && 'col-span-full', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && <p className="m-0 text-sm text-ink-2">{hint}</p>}
      {error && <p className="err m-0 text-sm text-no" id={`${id}-err`}>{error}</p>}
    </div>
  );
}

/** A password box with a Tunjuk / Sembunyi button. `toggleId` is the id of that button, `hideLabel` its name while the password shows. */
export function PasswordInput({ toggleId, hideLabel = 'Sembunyi kata laluan', className, ...props }: ComponentProps<typeof Input> & { toggleId?: string; hideLabel?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className={cn('pr-20', className)} />
      <button
        type="button"
        id={toggleId}
        className="absolute top-1/2 right-3 -translate-y-1/2 border-0 bg-transparent text-sm font-semibold text-brand"
        aria-label={show ? hideLabel : 'Tunjuk kata laluan'}
        aria-pressed={show}
        onClick={() => setShow((v) => !v)}
      >
        {show ? 'Sembunyi' : 'Tunjuk'}
      </button>
    </div>
  );
}

/** A short note after an action. It hides after 4 s. */
export function notify(text: string, kind: 'ok' | 'info' | 'err' = 'ok') {
  if (kind === 'err') toast.error(text);
  else if (kind === 'info') toast.info(text);
  else toast.success(text);
}
