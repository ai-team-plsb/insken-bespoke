// confirm({ title, text }) -> Promise<boolean>. One dialog for the whole page; <ConfirmHost /> is mounted by mount().
// Test hooks: #dlg-ok and #dlg-no.
import { useSyncExternalStore } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export interface ConfirmOptions { title: string; text: string; ok?: string; cancel?: string }
interface Pending extends ConfirmOptions { resolve: (answer: boolean) => void }

let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Ask a yes/no question. Resolves true only for the OK button; Esc and Batal give false. */
export function confirm(o: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    current?.resolve(false);
    current = { ...o, resolve };
    emit();
  });
}
function answer(value: boolean) {
  const c = current;
  if (!c) return;
  current = null;
  emit();
  c.resolve(value);
}

export function ConfirmHost() {
  const c = useSyncExternalStore(subscribe, () => current);
  return (
    <AlertDialog open={!!c} onOpenChange={(open) => { if (!open) answer(false); }}>
      <AlertDialogContent className="dlg">
        <AlertDialogHeader>
          <AlertDialogTitle id="dlg-t" className="text-h3 font-bold text-brand">{c?.title}</AlertDialogTitle>
          <AlertDialogDescription id="dlg-x">{c?.text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel id="dlg-no" size="sm">{c?.cancel || 'Batal'}</AlertDialogCancel>
          <AlertDialogAction id="dlg-ok" size="sm" onClick={() => answer(true)}>{c?.ok || 'Teruskan'}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
