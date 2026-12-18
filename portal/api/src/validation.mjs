// Input validation at the trust boundary. Strict mode throws HttpError(400); lenient mode (model output)
// drops bad values to null instead.
import { UPLOAD, S } from './rules.mjs';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const bad = (msg) => new HttpError(400, msg);

export const MAX_TEXT = 2000;
export const ID_RE = /^A-\d{8}-[A-Z0-9]{6}$/;

export const isMissing = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'number' && Number.isNaN(v));
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function cleanOne(f, v) {
  switch (f.type) {
    case 'text': case 'textarea':
      if (typeof v !== 'string' || v.length > MAX_TEXT) return undefined;
      return v.trim();
    case 'select': return typeof v === 'string' && f.options.includes(v) ? v : undefined;
    case 'date': return validDate(v) ? v : undefined;
    case 'multi': {
      if (!Array.isArray(v) || v.length > 50) return undefined;
      if (!v.every((x) => typeof x === 'string' && f.options.includes(x))) return undefined;
      return [...new Set(v)];
    }
    case 'money': case 'pct': {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
      if (f.type === 'pct') return n >= 0 && n <= 100 ? n : undefined;
      return Math.abs(n) <= 1e12 ? n : undefined;
    }
    case 'bool': return typeof v === 'boolean' ? v : undefined;
    default: return undefined;
  }
}

// Returns an object holding every key of `fields` (null, or [] for multi, when absent).
export function cleanFields(fields, input, { lenient = false } = {}) {
  if (input !== undefined && input !== null && !isObject(input)) throw bad('Format data tidak sah.');
  const src = input || {};
  const out = {};
  for (const f of fields) {
    const raw = src[f.key];
    out[f.key] = f.type === 'multi' ? [] : null;
    if (isMissing(raw)) continue;
    let v = cleanOne(f, raw);
    if (v === undefined && lenient) {
      if (typeof raw === 'string' && (f.type === 'text' || f.type === 'textarea')) v = raw.slice(0, MAX_TEXT).trim();
      else if (f.type === 'multi' && Array.isArray(raw)) v = [...new Set(raw.filter((x) => f.options.includes(x)))];
    }
    if (v === undefined) {
      if (lenient) continue;
      throw bad(`Medan "${f.label}" tidak sah.`);
    }
    out[f.key] = v;
  }
  return out;
}

export function cleanText(v, label, { max = MAX_TEXT, required = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`${label} diperlukan.`);
    return '';
  }
  if (typeof v !== 'string' || v.length > max) throw bad(`${label} tidak sah.`);
  return v.trim();
}

export function cleanNumber(v, label, { min = 0, max = 1e12 } = {}) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw bad(`${label} tidak sah.`);
  return v;
}

// partial: a correction may replace only some slots, so required slots are not enforced.
export function cleanDokumen(list, { partial = false } = {}) {
  if (!Array.isArray(list) || list.length > S.DOC_SLOTS.length) throw bad('Senarai dokumen tidak sah.');
  const seen = new Map();
  for (const d of list) {
    if (!isObject(d)) throw bad('Senarai dokumen tidak sah.');
    const slot = S.DOC_SLOTS.find((s) => s.id === d.slot);
    if (!slot) throw bad('Slot dokumen tidak dikenali.');
    if (seen.has(slot.id)) throw bad('Slot dokumen berulang.');
    if (!UPLOAD.types.includes(d.type)) throw bad('Jenis fail tidak dibenarkan. Gunakan PDF, JPEG atau PNG.');
    if (!Number.isInteger(d.size) || d.size < 1 || d.size > UPLOAD.maxBytes) throw bad('Saiz fail tidak sah (maksimum 4 MB).');
    if (typeof d.name !== 'string' || d.name.length < 1 || d.name.length > 200) throw bad('Nama fail tidak sah.');
    // eslint-disable-next-line no-control-regex -- on purpose: control characters are stripped from uploaded file names
    seen.set(slot.id, { name: d.name.replace(/[\u0000-\u001f"\\/]/g, '_'), type: d.type, size: d.size });
  }
  if (!partial) for (const s of S.DOC_SLOTS) if (s.wajib && !seen.has(s.id)) throw bad(`Dokumen wajib belum dipilih: ${s.label}.`);
  return seen;
}

export function parseGroups(v) {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v !== 'string') return [];
  return v.split(/[\s,]+/).map((x) => x.replace(/[[\]"']/g, '')).filter(Boolean);
}

export function requireId(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new HttpError(404, 'Permohonan tidak dijumpai.');
  return id;
}
