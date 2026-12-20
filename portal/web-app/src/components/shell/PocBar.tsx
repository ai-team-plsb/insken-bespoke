// The bar on top of every page (CONTRACT 1 and 12). It shows the poc text until /api/config says the environment is test.
import { useConfig } from '@/lib/api';
import { BAR_POC, BAR_TEST } from '@/lib/format';
import { cn } from '@/lib/utils';

/** True once /api/config has answered with env "test". Use it for the Dokumen Contoh links. */
export function useIsTest(): boolean {
  return useConfig().data?.env === 'test';
}

export function PocBar() {
  const test = useIsTest();
  return (
    <div
      className={cn(
        'pocbar border-b border-line px-3 py-1.5 text-center text-xs font-semibold',
        test ? 'pocbar--test bg-warn-bg text-warn' : 'bg-info-bg text-brand',
      )}
    >
      {test ? BAR_TEST : BAR_POC}
    </div>
  );
}
