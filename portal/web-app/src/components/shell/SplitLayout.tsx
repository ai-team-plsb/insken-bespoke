// Two-column page used by the two login pages: the form on the left, a picture and three steps on the right.
import type { ReactNode } from 'react';
import { PocBar } from './PocBar';
import { Brand } from './SiteHeader';

export function SplitLayout({ children, asideTitle, asideText, asideItems }: { children: ReactNode; asideTitle: string; asideText: string; asideItems: string[] }) {
  return (
    <>
      <PocBar />
      <div className="grid min-h-screen grid-cols-2 max-[860px]:grid-cols-1">
        <main className="flex flex-col items-center justify-center px-6 py-12">
          <div className="w-full max-w-[440px]">
            <Brand />
            {children}
          </div>
        </main>
        <aside aria-hidden="true" className="flex flex-col justify-center bg-band p-16 text-ink max-[860px]:hidden">
          <img className="mb-8 h-auto w-full max-w-[320px]" src="/assets/brand/hero.webp" alt="" width={1000} height={754} />
          <h2 className="mb-3 text-h2 font-bold text-brand">{asideTitle}</h2>
          <p className="mb-6 text-ink-2">{asideText}</p>
          <ul className="m-0 list-none p-0">
            {asideItems.map((t, i) => (
              <li key={t} className="flex items-center gap-3 border-t border-[#DCDDE3] py-3 text-sm">
                <b className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs text-white">{i + 1}</b>
                <div>{t}</div>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}

/** The page heading inside <SplitLayout>. */
export const splitH1 = 'mt-6 mb-2 text-h1 font-bold tracking-[-0.01em] text-brand';
