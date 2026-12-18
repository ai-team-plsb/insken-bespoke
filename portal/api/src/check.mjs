// Self-check for the pemohon. The result, including the tier, comes from fixed rules; Bedrock only words the reason.
import { S, PROFILE_ALL, FINANCIAL_ALL, CHECK_FIELDS, tierInfo } from './rules.mjs';
import { cleanFields } from './validation.mjs';
import { REASON_TIMEOUT_MS, withTimeout } from './ai.mjs';

const REASON_SYSTEM = [
  'Anda penolong INSKEN. Tulis 2 atau 3 ayat pendek dalam Bahasa Malaysia untuk pemohon, berdasarkan fakta JSON yang diberi sahaja.',
  'Jangan menyebut skor atau nombor kriteria. Jangan berjanji kelulusan. Jangan menokok fakta baharu.',
  "Ini semakan awal sahaja: jangan guna perkataan 'disahkan', 'diluluskan' atau 'dijamin'.",
  'Balas dengan ayat sahaja.'
].join('\n');
// A reason that sounds like a confirmed approval is replaced by the fixed text.
const APPROVAL_RE = /\b(disahkan|diluluskan|dijamin)\b/i;

export function fixedReason(sesuai, tidakLulus, tiadaData) {
  if (sesuai) return 'Berdasarkan maklumat yang anda berikan, organisasi anda nampaknya memenuhi syarat asas untuk memohon. Sila teruskan dengan memilih dokumen dan menghantar permohonan. Keputusan akhir ditentukan oleh INSKEN selepas semakan dokumen.';
  const bahagian = [];
  if (tidakLulus.length) bahagian.push('belum dipenuhi: ' + tidakLulus.join('; '));
  if (tiadaData.length) bahagian.push('belum ada maklumat: ' + tiadaData.join('; '));
  return `Berdasarkan maklumat yang anda berikan, organisasi anda belum memenuhi syarat asas (${bahagian.join(' | ') || 'maklumat tidak mencukupi'}). Sila semak semula angka anda atau lengkapkan syarat tersebut sebelum memohon.`;
}

export async function selfCheck(body, ai) {
  const profil = cleanFields(PROFILE_ALL, body?.profil);
  const kewangan = cleanFields(FINANCIAL_ALL, body?.kewangan);
  const card = S.scoreCriteria({ profil, kewangan, profilDisahkan: true, kewanganDisahkan: true });
  const sesuai = card.tahapLayak !== null;
  const tahap = sesuai ? tierInfo(card.tahapLayak) : null;
  const semua = card.perTier.map((t) => ({ id: t.tier.id, ringkas: t.tier.ringkas, layak: t.layak }));
  // Criteria of the awarded tier, else of the lowest tier.
  const shown = card.perTier.find((t) => t.tier.id === card.tahapLayak?.id) || card.perTier[0];
  const rows = shown.rows.filter((r) => r.kira);
  const kriteria = rows.map((r) => ({ id: r.id, label: r.label, status: r.status }));

  const keys = new Set([...CHECK_FIELDS.profil, ...CHECK_FIELDS.kewangan]);
  const bendera = [...S.validateProfile(profil), ...S.validateFinancials(kewangan, profil, {})]
    .filter((b) => keys.has(b.medan))
    .map((b) => ({ tahap: b.tahap, teks: b.teks }));

  const tidakLulus = rows.filter((r) => r.status === S.STATUS.GAGAL).map((r) => r.label);
  const tiadaData = rows.filter((r) => r.status === S.STATUS.TIADA).map((r) => r.label);
  let sebab = fixedReason(sesuai, tidakLulus, tiadaData);
  if (ai?.reason) {
    try {
      const facts = { sesuai, tahap: tahap?.nama ?? null, kriteriaBelumDipenuhi: tidakLulus, kriteriaTiadaMaklumat: tiadaData, bilanganKriteria: rows.length };
      const text = await withTimeout((signal) => ai.reason({ system: REASON_SYSTEM, facts, signal }), REASON_TIMEOUT_MS);
      if (typeof text === 'string' && text.trim().length > 10 && text.length < 1200 && !APPROVAL_RE.test(text)) sebab = text.trim();
    } catch (e) { console.warn('check: Bedrock gagal, teks tetap digunakan:', e?.name, e?.message); }
  }
  return { sesuai, tahap, semua, sebab, kriteria, bendera };
}
