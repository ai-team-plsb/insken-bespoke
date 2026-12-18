// Screening (CONTRACT 5 and 6): AI reads the documents, fixed code works out the tier.
import { createHash } from 'node:crypto';
import { S, PROFILE_ALL, FINANCIAL_ALL, HAD_UMUR_AKAUN } from './rules.mjs';
import { cleanFields, isMissing } from './validation.mjs';
import { parseModelJson } from './ai.mjs';

const NOISY = new Set(['produk', 'liputan', 'tahunKewangan']);
const norm = (s) => String(s).toLowerCase().replace(/\bberhad\b/g, 'bhd').replace(/\bsendirian\b/g, 'sdn').replace(/[^a-z0-9]/g, '');

function same(f, a, b) {
  if (f.type === 'multi') return a.length === b.length && a.every((x) => b.includes(x));
  if (f.type === 'money' || f.type === 'pct') return Math.abs(a - b) <= 0.5;
  if (f.type === 'text') return norm(a) === norm(b);
  return a === b;
}

// Document value wins when found; otherwise the declared value; otherwise nothing (never invented).
export function mergeFields(fields, declared, extracted, slotLabel = () => 'dokumen', bukti = {}) {
  const values = {}, meta = {}, perbezaan = [];
  for (const f of fields) {
    const d = declared?.[f.key], e = extracted?.[f.key];
    const empty = f.type === 'multi' ? [] : null;
    if (!isMissing(e)) {
      values[f.key] = e;
      meta[f.key] = { status: 'diekstrak', sumber: slotLabel(f) };
      const b = cleanBukti(bukti?.[f.key]);
      if (b) meta[f.key].bukti = b;
      if (!isMissing(d) && f.type !== 'textarea' && !NOISY.has(f.key) && !same(f, d, e)) {
        perbezaan.push({ medan: f.key, label: f.label, diisytihar: d, diekstrak: e });
      }
    } else if (!isMissing(d)) {
      values[f.key] = d;
      meta[f.key] = { status: 'diisytihar', sumber: 'Diisytiharkan oleh pemohon' };
    } else {
      values[f.key] = empty;
      meta[f.key] = { status: 'tiada', sumber: 'Tiada nilai dalam dokumen atau pengisytiharan' };
    }
  }
  return { values, meta, perbezaan };
}

// Evidence from the model: {slot, halaman, petikan}. Kept only when the slot is a real slot; the quote is plain text, cut short.
export function cleanBukti(b) {
  if (!b || typeof b !== 'object' || !S.DOC_SLOTS.some((d) => d.id === b.slot)) return null;
  const halaman = Number.isInteger(b.halaman) && b.halaman > 0 && b.halaman < 1000 ? b.halaman : null;
  const petikan = typeof b.petikan === 'string' ? b.petikan.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return { slot: b.slot, halaman, petikan };
}

// Fixed-code checks on dates read from the documents. today: Date.
export function dateFlags(dok, today) {
  const out = [];
  const tamat = typeof dok?.tarikhTamatSijil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dok.tarikhTamatSijil) ? dok.tarikhTamatSijil : null;
  if (tamat && tamat < today.toISOString().slice(0, 10)) out.push({ tahap: 'amaran', medan: 'tarikhTamatSijil', teks: `Sijil pendaftaran telah tamat tempoh pada ${tamat}.` });
  const tahun = Number(dok?.tahunAkhirAkaun);
  if (Number.isInteger(tahun) && tahun > 1900 && today.getUTCFullYear() - tahun > HAD_UMUR_AKAUN) {
    out.push({ tahap: 'amaran', medan: 'tahunAkhirAkaun', teks: `Akaun terkini bagi tahun ${tahun}, lebih ${HAD_UMUR_AKAUN} tahun yang lalu.` });
  }
  return out;
}

// Same document file or same registration number in another (non-draft) application.
export function duplicateFlags(id, noPendaftaran, hash, others) {
  const out = [];
  const no = String(noPendaftaran || '').toUpperCase().replace(/[\s-]+/g, '');
  const mine = new Set(Object.values(hash || {}));
  for (const o of others) {
    if (o.id === id || o.status === 'DRAF') continue;
    const oNo = String(o.saringan?.ekstrak?.profil?.values?.noPendaftaran || o.profil?.noPendaftaran || '').toUpperCase().replace(/[\s-]+/g, '');
    if (no.length >= 3 && no === oNo) out.push({ tahap: 'amaran', medan: 'noPendaftaran', teks: `No. pendaftaran sama dengan permohonan ${o.id}.` });
    if (Object.values(o.saringan?.hash || {}).some((h) => mine.has(h))) out.push({ tahap: 'amaran', medan: 'dokumen', teks: `Fail dokumen sama dengan permohonan ${o.id}.` });
  }
  return out;
}

export function scorecardRows(card) {
  return {
    tahapLayak: card.tahapLayak ? card.tahapLayak.id : null,
    skor: card.skor360,
    perTier: card.perTier.map((s) => ({
      tierId: s.tier.id, ringkas: s.tier.ringkas, lulus: s.lulus, jumlah: s.jumlah, pematuhan: s.pematuhan, layak: s.layak,
      rows: s.rows.map((r) => ({ id: r.id, kumpulan: r.kumpulan, label: r.label, ambang: r.ambang, nilai: r.nilai, status: r.status, kira: r.kira }))
    }))
  };
}

export const docPresence = (dokumen) => Object.fromEntries(Object.keys(dokumen || {}).map((k) => [k, true]));

// Fixed-code summary from the scorecard. No model involved.
export function buildRingkasan(card, laporan, bendera, perbezaan) {
  const t = card.tahapLayak;
  const lines = [
    t ? `Cadangan sistem: ${t.ringkas} (${t.nama}).` : `Cadangan sistem: belum memenuhi kriteria minimum ${S.TIERS[0].ringkas}.`,
    `Skor kepatuhan keseluruhan ${card.skor360}%.`,
    'Keputusan kriteria: ' + card.perTier.map((s) => `${s.tier.ringkas} ${s.lulus}/${s.jumlah}`).join(', ') + '.',
    `Bendera: ${bendera.filter((b) => b.tahap === 'amaran').length} amaran, ${bendera.filter((b) => b.tahap === 'info').length} maklumat. Perbezaan dokumen dengan pengisytiharan: ${perbezaan.length}.`
  ];
  if (laporan.ulasanSekretariat) lines.push(laporan.ulasanSekretariat);
  lines.push('Keputusan muktamad dibuat oleh staf.');
  return lines.join(' ');
}

// Compute scorecard, flags and recommendation from merged values (also used by the report).
// tarikhNilai (optional, YYYY-MM-DD): the "as at" date for operating-period rules. The seed data passes its fixed reference date.
export function evaluate(profil, kewangan, dokumen, tarikhNilai) {
  const docs = docPresence(dokumen);
  const card = S.scoreCriteria({ profil, kewangan, profilDisahkan: true, kewanganDisahkan: true, ...(tarikhNilai ? { tarikhNilai } : {}) });
  const bendera = [...S.validateProfile(profil), ...S.validateFinancials(kewangan, profil, docs)];
  const laporan = S.recommend({ profil, kewangan, dokumen: docs, bendera }, card, { audience: 'pegawai' });
  return { card, bendera, laporan };
}

async function extractRaw(ai, input) {
  let parsed = parseModelJson(await ai.extract(input));
  if (!parsed) parsed = parseModelJson(await ai.extract({ ...input, retry: true }));
  if (!parsed) throw new Error('Model tidak memulangkan JSON yang sah.');
  return parsed;
}

export async function runScreening({ store, ai, modelId, id, by, now = () => new Date(), others = [] }) {
  const key = `applications/${id}/record.json`;
  const record = await store.getJson(key);
  if (!record) throw new Error('Rekod tiada.');
  const docs = await loadDocs(store, record.dokumen);
  const hash = Object.fromEntries(docs.map((d) => [d.slot, createHash('sha256').update(d.bytes).digest('hex')]));
  const raw = await extractRaw(ai, { docs, declared: { profil: record.profil, kewangan: record.kewangan } });

  const labelOf = (f) => {
    const slot = f.sumber ? S.DOC_SLOTS.find((s) => s.id === f.sumber) : null;
    return slot ? slot.label : 'Penyata kewangan';
  };
  const ep = cleanFields(S.PROFILE_FIELDS, raw.profil, { lenient: true });
  const ek = cleanFields(FINANCIAL_ALL, raw.kewangan, { lenient: true });
  const p = mergeFields(PROFILE_ALL, record.profil, ep, labelOf, raw.bukti);
  const k = mergeFields(FINANCIAL_ALL, record.kewangan, ek, labelOf, raw.bukti);

  const s = saringanFrom(p, k, record.dokumen, { at: now().toISOString(), by, model: modelId });
  const extra = [...dateFlags(raw.dokumen, now()), ...duplicateFlags(id, p.values.noPendaftaran, hash, others)];
  s.bendera.push(...extra);
  if (extra.length) s.ringkasan = s.ringkasan.replace('Keputusan muktamad', `Semakan tarikh dan pendua: ${extra.length} amaran tambahan. Keputusan muktamad`);
  s.hash = hash;
  return s;
}

// Read a record's documents from the store, in slot order, with their labels.
export async function loadDocs(store, dokumen, only) {
  const docs = [];
  for (const [slot, d] of Object.entries(dokumen || {})) {
    if (only && !only.includes(slot)) continue;
    const bytes = await store.getBuffer(d.key);
    if (!bytes) throw new Error(`Dokumen ${slot} tiada dalam simpanan.`);
    const def = S.DOC_SLOTS.find((x) => x.id === slot);
    docs.push({ slot, label: def ? def.label : slot, name: d.name, type: d.type, bytes });
  }
  return docs;
}

// Values read from the given documents only (auto-fill): cleaned, no scorecard.
export async function readValues(ai, docs) {
  const raw = await extractRaw(ai, { docs, declared: {} });
  return {
    profil: cleanFields(S.PROFILE_FIELDS, raw.profil, { lenient: true }),
    kewangan: cleanFields(FINANCIAL_ALL, raw.kewangan, { lenient: true })
  };
}

// The saringan object from merged profile (p) and financial (k) results. Shared with the seed data (tarikhNilai = its reference date).
export function saringanFrom(p, k, dokumen, { at, by, model, tarikhNilai }) {
  const { card, bendera, laporan } = evaluate(p.values, k.values, dokumen, tarikhNilai);
  const perbezaan = [...p.perbezaan, ...k.perbezaan];
  return {
    at, by, model,
    ekstrak: { profil: { values: p.values, meta: p.meta }, kewangan: { values: k.values, meta: k.meta } },
    perbezaan, bendera: bendera.map((b) => ({ tahap: b.tahap, medan: b.medan, teks: b.teks })),
    kadSkor: scorecardRows(card),
    ringkasan: buildRingkasan(card, laporan, bendera, perbezaan),
    ulasan: laporan.ulasanSekretariat || ''
  };
}
