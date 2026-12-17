// Store interface (all async):
//   getJson(key) -> object|null          putJson(key, obj)
//   putJsonIfAbsent(key, obj) -> true if written, false if the key already existed
//   getBuffer(key) -> Buffer|null        putBuffer(key, buf, contentType)
//   head(key) -> { size }|null           listKeys(prefix) -> string[]
//   deleteKeys(keys) -> void   (only keys under DELETABLE_PREFIXES; anything else throws, nothing is deleted)
//   presignPost(key, type, maxBytes) -> { url, fields }
//   presignGet(key, { filename, type }) -> url   (valid 15 minutes)
// Three implementations: S3 (Lambda), memory (tests), file (local.mjs).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rm, rename } from 'node:fs/promises';
import path from 'node:path';

export const GET_EXPIRES = 900;
// The only places reset-test may delete from (CONTRACT 14). Every deleteKeys implementation checks this.
export const DELETABLE_PREFIXES = ['applications/', 'reports/', 'config/', 'quick/'];
const DELETE_BATCH = 1000; // S3 DeleteObjects limit
function checkDeletable(keys) {
  if (!Array.isArray(keys) || !keys.every((k) => typeof k === 'string' && DELETABLE_PREFIXES.some((p) => k.startsWith(p)))) throw new Error('kunci di luar awalan yang dibenarkan');
  return keys;
}

export function createS3Store({ bucket, client } = {}) {
  let sdk;
  const load = async () => {
    if (sdk) return sdk;
    const [s3, post, presign] = await Promise.all([
      import('@aws-sdk/client-s3'), import('@aws-sdk/s3-presigned-post'), import('@aws-sdk/s3-request-presigner')
    ]);
    sdk = { ...s3, createPresignedPost: post.createPresignedPost, getSignedUrl: presign.getSignedUrl, client: client || new s3.S3Client({}) };
    return sdk;
  };
  const notFound = (e) => e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404;
  return {
    async getBuffer(key) {
      const k = await load();
      try {
        const r = await k.client.send(new k.GetObjectCommand({ Bucket: bucket, Key: key }));
        return Buffer.from(await r.Body.transformToByteArray());
      } catch (e) { if (notFound(e)) return null; throw e; }
    },
    async getJson(key) { const b = await this.getBuffer(key); return b ? JSON.parse(b.toString('utf8')) : null; },
    async putBuffer(key, buf, contentType) {
      const k = await load();
      await k.client.send(new k.PutObjectCommand({ Bucket: bucket, Key: key, Body: buf, ContentType: contentType || 'application/octet-stream' }));
    },
    async putJson(key, obj) { await this.putBuffer(key, Buffer.from(JSON.stringify(obj)), 'application/json'); },
    async putJsonIfAbsent(key, obj) {
      const k = await load();
      try {
        await k.client.send(new k.PutObjectCommand({ Bucket: bucket, Key: key, Body: Buffer.from(JSON.stringify(obj)), ContentType: 'application/json', IfNoneMatch: '*' }));
        return true;
      } catch (e) { if (e?.name === 'PreconditionFailed' || e?.$metadata?.httpStatusCode === 412) return false; throw e; }
    },
    async head(key) {
      const k = await load();
      try {
        const r = await k.client.send(new k.HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { size: r.ContentLength };
      } catch (e) { if (notFound(e)) return null; throw e; }
    },
    async listKeys(prefix) {
      const k = await load();
      const out = [];
      let token;
      do {
        const r = await k.client.send(new k.ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
        for (const o of r.Contents || []) out.push(o.Key);
        token = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (token);
      return out;
    },
    async deleteKeys(keys) {
      checkDeletable(keys);
      const k = await load();
      for (let i = 0; i < keys.length; i += DELETE_BATCH) {
        const r = await k.client.send(new k.DeleteObjectsCommand({
          Bucket: bucket, Delete: { Objects: keys.slice(i, i + DELETE_BATCH).map((Key) => ({ Key })), Quiet: true }
        }));
        if (r.Errors?.length) throw new Error(`padam gagal: ${r.Errors.length} objek (${r.Errors[0].Code})`);
      }
    },
    async presignPost(key, type, maxBytes) {
      const k = await load();
      return k.createPresignedPost(k.client, {
        Bucket: bucket, Key: key, Expires: 900,
        Fields: { 'Content-Type': type },
        Conditions: [['content-length-range', 1, maxBytes], ['eq', '$Content-Type', type]]
      });
    },
    async presignGet(key, { filename, type } = {}) {
      const k = await load();
      const cmd = new k.GetObjectCommand({
        Bucket: bucket, Key: key,
        ...(filename ? { ResponseContentDisposition: `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"` } : {}),
        ...(type ? { ResponseContentType: type } : {})
      });
      return k.getSignedUrl(k.client, cmd, { expiresIn: GET_EXPIRES });
    }
  };
}

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;
const checkKey = (key) => {
  if (typeof key !== 'string' || !KEY_RE.test(key) || key.includes('..')) throw new Error('kunci tidak sah');
  return key;
};

// Backends for the local store: tiny read/write/list over a Map or a directory.
export function memoryIo() {
  const m = new Map();
  return {
    read: async (k) => m.get(k) ?? null,
    write: async (k, buf) => { m.set(k, Buffer.from(buf)); },
    list: async (p) => [...m.keys()].filter((k) => k.startsWith(p)).sort(),
    remove: async (k) => { m.delete(k); }
  };
}

export function fileIo(root) {
  const file = (k) => path.join(root, ...checkKey(k).split('/'));
  async function walk(dir, rel, out) {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) await walk(path.join(dir, e.name), rel + e.name + '/', out);
      else if (!e.name.endsWith('.tmp~')) out.push(rel + e.name);
    }
  }
  return {
    async read(k) { try { return await readFile(file(k)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } },
    async write(k, buf) { const f = file(k); await mkdir(path.dirname(f), { recursive: true });
      // Write then rename, so a parallel read (staff list during screening) never sees a half-written file.
      const t = f + '.' + randomBytes(4).toString('hex') + '.tmp~'; await writeFile(t, buf); await rename(t, f); },
    async list(p) { const out = []; await walk(root, '', out); return out.filter((k) => k.startsWith(p)).sort(); },
    async remove(k) { await rm(file(k), { force: true }); }
  };
}

// Local store: same interface, signed local URLs instead of S3 presigned URLs.
// The local server calls acceptUpload() for POST /_local/upload and readSigned() for GET /_local/get.
export function createLocalStore(io, baseUrl = 'http://127.0.0.1:8787') {
  const secret = randomBytes(32);
  const sign = (...parts) => createHmac('sha256', secret).update(parts.join('|')).digest('hex');
  const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  return {
    async getBuffer(key) { return io.read(checkKey(key)); },
    async getJson(key) { const b = await io.read(checkKey(key)); return b ? JSON.parse(b.toString('utf8')) : null; },
    async putBuffer(key, buf) { await io.write(checkKey(key), buf); },
    async putJson(key, obj) { await io.write(checkKey(key), Buffer.from(JSON.stringify(obj))); },
    async putJsonIfAbsent(key, obj) {
      if (await io.read(checkKey(key))) return false;
      await io.write(key, Buffer.from(JSON.stringify(obj)));
      return true;
    },
    async head(key) { const b = await io.read(checkKey(key)); return b ? { size: b.length } : null; },
    async listKeys(prefix) { return io.list(prefix); },
    async deleteKeys(keys) { for (const k of checkDeletable(keys)) await io.remove(checkKey(k)); },
    async presignPost(key, type, maxBytes) {
      checkKey(key);
      const exp = String(Date.now() + 900_000);
      return { url: `${baseUrl}/_local/upload`, fields: { key, 'Content-Type': type, maxBytes: String(maxBytes), exp, sig: sign('post', key, type, maxBytes, exp) } };
    },
    async presignGet(key, { filename = '', type = '' } = {}) {
      checkKey(key);
      const exp = String(Date.now() + GET_EXPIRES * 1000);
      const q = new URLSearchParams({ key, exp, filename, type, sig: sign('get', key, exp, filename, type) });
      return `${baseUrl}/_local/get?${q}`;
    },
    // fields: the multipart text fields; file: Buffer. Returns { ok, status, message }.
    async acceptUpload(fields, file) {
      const { key, sig, exp, maxBytes } = fields;
      const type = fields['Content-Type'];
      if (!key || !sig || !same(String(sig), sign('post', key, type, maxBytes, exp))) return { ok: false, status: 403, message: 'Tandatangan tidak sah.' };
      if (Date.now() > Number(exp)) return { ok: false, status: 403, message: 'Pautan tamat tempoh.' };
      if (!file || file.length < 1 || file.length > Number(maxBytes)) return { ok: false, status: 400, message: 'Saiz fail tidak sah.' };
      await io.write(checkKey(key), file);
      return { ok: true, status: 204 };
    },
    async readSigned(params) {
      const key = params.get('key') || '', exp = params.get('exp') || '', filename = params.get('filename') || '', type = params.get('type') || '';
      if (!same(params.get('sig') || '', sign('get', key, exp, filename, type)) || Date.now() > Number(exp)) return null;
      const buf = await io.read(checkKey(key));
      return buf ? { buffer: buf, filename, type } : null;
    }
  };
}

export const createMemoryStore = (baseUrl) => createLocalStore(memoryIo(), baseUrl);
export const createFileStore = (root, baseUrl) => createLocalStore(fileIo(root), baseUrl);

