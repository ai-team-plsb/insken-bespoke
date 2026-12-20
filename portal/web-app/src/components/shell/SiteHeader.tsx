// Header of the public and pemohon pages: brand on the left, a menu that folds behind a burger below 981 px.
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The SEMy mark with the product name. `subtitle` is the small line under it. */
export function Brand({ href = '/index.html', subtitle = 'Penarafan Perusahaan Sosial' }: { href?: string; subtitle?: string }) {
  return (
    <a href={href} className="brand flex shrink-0 items-center gap-3 text-h3 leading-tight font-bold whitespace-nowrap text-brand no-underline hover:text-brand">
      <img className="block h-auto w-9 shrink-0" src="/assets/brand/semy-mark.png" alt="" width={36} height={39} />
      <span>
        SEMy2030
        <small className="block text-xs font-semibold text-ink-2">{subtitle}</small>
      </span>
    </a>
  );
}

// Class names for menu entries. Use them on <a> and <button> inside <SiteHeader>.
export const navItem =
  'rounded-md border-0 bg-transparent px-3 py-2 text-left text-sm font-semibold whitespace-nowrap text-ink no-underline transition-colors hover:bg-canvas hover:text-brand aria-[current=page]:rounded-none aria-[current=page]:text-brand aria-[current=page]:shadow-[inset_0_-2px_0_var(--color-brand)]';
export const navGhost = cn(navItem, 'text-brand');
export const navMini = cn(navItem, 'text-ink-2');
export const navCta =
  'rounded-full bg-brand px-6 py-2 text-center text-sm font-semibold whitespace-nowrap text-white no-underline transition-colors hover:bg-brand-hover hover:text-white min-[981px]:ml-2 max-[980px]:mt-2';
/** Pushes the entries after it to the right on wide screens. */
export const NavSpacer = () => <span className="flex-1 max-[980px]:hidden" />;

export function SiteHeader({ subtitle, brandHref, navLabel, children }: { subtitle?: string; brandHref?: string; navLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95">
      <div className="wrap relative flex h-16 items-center gap-8">
        <Brand href={brandHref} subtitle={subtitle} />
        <button
          type="button"
          className="burger ml-auto min-h-11 min-w-11 rounded-md border-0 bg-transparent text-2xl text-brand min-[981px]:hidden"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          &#9776;
        </button>
        {/* Picking an entry closes the phone menu. */}
        <nav
          aria-label={navLabel}
          onClick={(e) => { if ((e.target as HTMLElement).closest('a,button')) setOpen(false); }}
          className={cn(
            'menu flex flex-1 items-center gap-1',
            'max-[980px]:absolute max-[980px]:inset-x-0 max-[980px]:top-16 max-[980px]:flex-col max-[980px]:items-stretch max-[980px]:border-b max-[980px]:border-line max-[980px]:bg-white max-[980px]:px-4 max-[980px]:pt-2 max-[980px]:pb-4 max-[980px]:shadow-float',
            open ? 'open' : 'max-[980px]:hidden',
          )}
        >
          {children}
        </nav>
      </div>
    </header>
  );
}
