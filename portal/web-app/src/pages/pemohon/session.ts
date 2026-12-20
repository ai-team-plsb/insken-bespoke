// The pemohon session of this page (storage keys semy.pemohon.*). A session that cannot be renewed goes back to login.
import { createAuth } from '@/lib/auth';
import type { MyApplication, Upload } from '@/lib/types';

export const auth = createAuth('pemohon');
auth.onLost = () => location.replace('/login.html');

/** An application opened for correction (old `st.betul`): id, the files already stored, and the officer's note. */
export interface Betul { id: string; dokumen: MyApplication['dokumen']; nota: string }

/** The last PERLU_PEMBETULAN note in the history ('' when none). */
export function notaPegawai(sejarah: MyApplication['sejarah'] | undefined): string {
  let nota = '';
  (sejarah || []).forEach((x) => { if (x.status === 'PERLU_PEMBETULAN' && x.catatan) nota = x.catatan; });
  return nota;
}

/** POST a file to its pre-signed target (S3, or the local stand-in). */
export async function uploadFile(u: Upload, file: File): Promise<void> {
  const fd = new FormData();
  Object.keys(u.fields || {}).forEach((k) => fd.append(k, u.fields[k]));
  fd.append('file', file);
  let r: Response;
  try { r = await fetch(u.url, { method: 'POST', body: fd }); } catch (e) { throw new Error('Muat naik gagal. Semak sambungan internet.', { cause: e }); }
  if (!r.ok) throw new Error('Muat naik gagal (kod ' + r.status + ').');
}
