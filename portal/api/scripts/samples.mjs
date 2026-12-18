// npm run samples: writes portal/samples/ (CONTRACT 13): PDFs per set, index.json and ANGKA.md.
// The scanned picture imbasan/sijil-imbasan.png is made separately by portal/samples/make-scan.py.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_SETS, buildDocs } from '../src/sampledocs.mjs';
import { S, PROFILE_ALL, FINANCIAL_ALL, CHECK_FIELDS } from '../src/rules.mjs';

export const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'samples');
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));
const show = (v) => (v === null || v === undefined || (Array.isArray(v) && !v.length) ? '(kosongkan)' : v === true ? 'Ya' : v === false ? 'Tidak' : Array.isArray(v) ? v.join('; ') : String(v));

export function indexJson(sets) {
  return {
    catatan: 'Dokumen contoh. Bukan dokumen sebenar.',
    sets: sets.map((s) => ({
      id: s.id, nama: s.nama, jangkaan: s.jangkaan, penerangan: s.penerangan,
      fail: S.DOC_SLOTS.map((d) => ({ slot: d.id, label: d.label, path: `${s.id}/${d.id}.pdf`, type: 'application/pdf' })),
      angka: { profil: compact(s.profil), kewangan: compact(s.kewangan) }
    })),
    lain: [{ label: 'Sijil (imbasan PNG)', path: 'imbasan/sijil-imbasan.png', type: 'image/png' }]
  };
}

export function angkaMd(sets) {
  const rows = (fields, values, keys) => ['| Medan | Nilai |', '|---|---|', ...fields.filter((f) => !keys || keys.includes(f.key)).map((f) => `| ${f.label} | ${show(values[f.key])} |`)].join('\n');
  const out = ['# Angka untuk dokumen contoh', '', 'Semua data ini rekaan. Taip nilai di bawah semasa menguji. Jangan guna data sebenar.', ''];
  for (const s of sets) {
    out.push(`## ${s.nama} (${s.id})`, '', `Jangkaan saringan: ${s.jangkaan}. ${s.penerangan}`, '',
      '### Langkah 1: semakan kesesuaian', '',
      rows(PROFILE_ALL, s.profil, CHECK_FIELDS.profil), '', rows(FINANCIAL_ALL, s.kewangan, CHECK_FIELDS.kewangan), '',
      '### Langkah 5: butiran penuh', '', rows(PROFILE_ALL, s.profil), '', rows(FINANCIAL_ALL, s.kewangan), '');
  }
  return out.join('\n');
}

async function main() {
  for (const s of SAMPLE_SETS) {
    await mkdir(path.join(OUT, s.id), { recursive: true });
    const docs = await buildDocs(s);
    for (const [slot, buf] of Object.entries(docs)) await writeFile(path.join(OUT, s.id, `${slot}.pdf`), buf);
  }
  await mkdir(path.join(OUT, 'imbasan'), { recursive: true });
  await writeFile(path.join(OUT, 'index.json'), JSON.stringify(indexJson(SAMPLE_SETS), null, 2) + '\n');
  await writeFile(path.join(OUT, 'ANGKA.md'), angkaMd(SAMPLE_SETS));
  console.log(`Dokumen contoh ditulis ke ${OUT}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
