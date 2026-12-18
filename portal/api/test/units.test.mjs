import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applicationsCsv, budgetCsv, APP_HEADER, BUDGET_HEADER } from '../src/tables.mjs';
import { createQuick } from '../src/quick.mjs';
import { parseModelJson, createBedrockAi } from '../src/ai.mjs';
import { reportData, buildPptx, buildPdf, ascii } from '../src/report.mjs';
import { mergeFields, cleanBukti, dateFlags, duplicateFlags } from '../src/screening.mjs';
import { setup, submitted, screened, call, STAF } from './helpers.mjs';
import { PROFILE_ALL } from '../src/rules.mjs';

test('CSV: exact headers, empty case', () => {
  assert.equal(APP_HEADER.join(','), 'id,tarikh_mohon,status,disemak,nama,negeri,bidang,badan_pendaftaran,kategori,skor,jumlah_disalurkan,bilangan');
  assert.equal(BUDGET_HEADER.join(','), 'jumlah_bajet,jumlah_disalurkan,baki,dikemaskini');
  assert.equal(applicationsCsv([]), APP_HEADER.join(',') + '\n');
  assert.equal(applicationsCsv([{ id: 'A-1', status: 'DRAF', profil: {} }]), APP_HEADER.join(',') + '\n', 'drafts left out');
  assert.equal(budgetCsv(null, [], new Date('2026-12-17T01:00:00Z')), 'jumlah_bajet,jumlah_disalurkan,baki,dikemaskini\n"0","0","0","2026-12-17"\n');
});

test('CSV: row shapes and quoting', () => {
  const base = { createdAt: '2026-12-01T03:00:00Z', profil: { nama: 'Kedai "Ali", Bhd', negeri: 'Johor', bidang: 'Peruncitan', badanPendaftaran: 'SSM' } };
  const csv = applicationsCsv([
    { ...base, id: 'A-1', status: 'DIHANTAR', saringan: null, keputusan: null },
    { ...base, id: 'A-2', status: 'DISARING', saringan: { kadSkor: { tahapLayak: 'seb', skor: 89 } }, keputusan: null },
    { ...base, id: 'A-3', status: 'DISAHKAN', saringan: { kadSkor: { tahapLayak: 'seb', skor: 89 } }, keputusan: { kategori: 'tidak_layak', jumlahDisalurkan: 300 } }
  ]).trim().split('\n');
  assert.equal(csv[1], '"A-1","2026-12-01","DIHANTAR","0","Kedai ""Ali"", Bhd","Johor","Peruncitan","SSM","Belum disaring","","0","1"');
  assert.equal(csv[2], '"A-2","2026-12-01","DISARING","1","Kedai ""Ali"", Bhd","Johor","Peruncitan","SSM","SE.B","89","0","1"');
  assert.equal(csv[3], '"A-3","2026-12-01","DISAHKAN","1","Kedai ""Ali"", Bhd","Johor","Peruncitan","SSM","Tidak layak","89","300","1"');
});

// ---- Quick user lookup branches
function fakeQuickClient(script) {
  const calls = [];
  return {
    calls,
    async send(cmd) {
      const name = cmd.constructor.name;
      calls.push({ name, input: cmd.input });
      const r = script[name]?.(cmd.input);
      if (r instanceof Error) throw r;
      return r ?? {};
    }
  };
}
const notFound = () => Object.assign(new Error('nf'), { name: 'ResourceNotFoundException' });
const ENV = {
  QUICK_ACCOUNT_ID: '123456789012', QUICK_NAMESPACE: 'default', QUICK_DASHBOARD_ID: 'dash', QUICK_GROUP: 'grp',
  QUICK_USER_ROLE_ARN: 'arn:aws:iam::123456789012:role/svc/QuickRole', QUICK_READER_ROLE: 'READER', PORTAL_ORIGIN: 'https://d1.cloudfront.net'
};
const names = (c) => c.calls.map((x) => x.name);

test('Quick lookup 1: existing QUICKSIGHT user named by email', async () => {
  const c = fakeQuickClient({
    DescribeUserCommand: (i) => ({ User: { UserName: i.UserName, Arn: 'arn:user/' + i.UserName, Active: true } }),
    GenerateEmbedUrlForRegisteredUserCommand: () => ({ EmbedUrl: 'https://embed' })
  });
  const url = await createQuick({ client: c, env: ENV }).embedUrl('a@b.my');
  assert.equal(url, 'https://embed');
  assert.deepEqual(names(c), ['DescribeUserCommand', 'CreateGroupMembershipCommand', 'GenerateEmbedUrlForRegisteredUserCommand']);
  assert.equal(c.calls[0].input.UserName, 'a@b.my');
  assert.equal(c.calls[1].input.GroupName, 'grp');
  const g = c.calls[2].input;
  assert.equal(g.UserArn, 'arn:user/a@b.my');
  assert.equal(g.SessionLifetimeInMinutes, 600);
  assert.deepEqual(g.AllowedDomains, ['https://d1.cloudfront.net']);
  assert.equal(g.ExperienceConfiguration.Dashboard.InitialDashboardId, 'dash');
});

test('Quick lookup 2: IAM user role/email; group "already exists" is ignored', async () => {
  const c = fakeQuickClient({
    DescribeUserCommand: (i) => (i.UserName === 'QuickRole/a@b.my' ? { User: { UserName: i.UserName, Arn: 'arn:user/iam', Active: true } } : notFound()),
    CreateGroupMembershipCommand: () => Object.assign(new Error('x'), { name: 'ResourceExistsException' }),
    GenerateEmbedUrlForRegisteredUserCommand: () => ({ EmbedUrl: 'https://embed2' })
  });
  assert.equal(await createQuick({ client: c, env: ENV }).embedUrl('a@b.my'), 'https://embed2');
  assert.deepEqual(names(c), ['DescribeUserCommand', 'DescribeUserCommand', 'CreateGroupMembershipCommand', 'GenerateEmbedUrlForRegisteredUserCommand']);
  assert.equal(c.calls[2].input.MemberName, 'QuickRole/a@b.my');
});

test('Quick lookup 3: register a new IAM user', async () => {
  const c = fakeQuickClient({
    DescribeUserCommand: () => notFound(),
    RegisterUserCommand: (i) => ({ User: { UserName: `QuickRole/${i.SessionName}`, Arn: 'arn:user/new' } }),
    GenerateEmbedUrlForRegisteredUserCommand: () => ({ EmbedUrl: 'https://embed3' })
  });
  assert.equal(await createQuick({ client: c, env: ENV }).embedUrl('n@b.my'), 'https://embed3');
  assert.deepEqual(names(c), ['DescribeUserCommand', 'DescribeUserCommand', 'RegisterUserCommand', 'CreateGroupMembershipCommand', 'GenerateEmbedUrlForRegisteredUserCommand']);
  const r = c.calls[2].input;
  assert.deepEqual([r.IdentityType, r.IamArn, r.SessionName, r.Email, r.UserRole], ['IAM', ENV.QUICK_USER_ROLE_ARN, 'n@b.my', 'n@b.my', 'READER']);
  assert.equal(c.calls[4].input.UserArn, 'arn:user/new');
});

test('Quick embed: not configured gives 503', async () => {
  await assert.rejects(createQuick({ client: fakeQuickClient({}), env: {} }).embedUrl('a@b.my'), (e) => e.status === 503);
});

// ---- AI
test('parseModelJson strips code fences and rejects junk', () => {
  assert.deepEqual(parseModelJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseModelJson('Ini: {"a":{"b":2}} selesai'), { a: { b: 2 } });
  assert.equal(parseModelJson('tiada'), null);
  assert.equal(parseModelJson('{rosak'), null);
  assert.equal(parseModelJson('[1]'), null);
});

test('Bedrock Converse request: document blocks, no temperature, system prompt', async () => {
  const sent = [];
  const client = { async send(cmd) { sent.push(cmd.input); return { output: { message: { content: [{ text: '{"profil":{}}' }] } } }; } };
  const ai = createBedrockAi({ client, modelExtract: 'model-x', modelReason: 'model-y' });
  const out = await ai.extract({ docs: [
    { slot: 'akaun_pengurusan', label: 'Akaun', name: 'a.b.pdf', type: 'application/pdf', bytes: Buffer.from('p') },
    { slot: 'sijil', label: 'Sijil', name: 's.png', type: 'image/png', bytes: Buffer.from('i') }
  ] });
  assert.equal(out, '{"profil":{}}');
  const i = sent[0];
  assert.equal(i.modelId, 'model-x');
  assert.equal('temperature' in i.inferenceConfig, false); // rejected by the current Claude models on Bedrock
  assert.match(i.system[0].text, /DATA/);
  assert.match(i.system[0].text, /DIABAIKAN/);
  const [txt, doc, img] = i.messages[0].content;
  assert.match(txt.text, /kumpulanSasar/);
  assert.deepEqual([doc.document.name, doc.document.format], ['akaun-pengurusan', 'pdf']);
  assert.equal(img.image.format, 'png');
  await ai.reason({ system: 's', facts: { a: 1 } });
  assert.equal(sent[1].modelId, 'model-y');
  assert.equal(sent[1].inferenceConfig.maxTokens, 1500); // room for the model's thinking, which counts toward the limit
});

test('Bedrock reply cut off at the token limit is dropped, not half-used', async () => {
  let reply = { stopReason: 'max_tokens', usage: { outputTokens: 1500 }, output: { message: { content: [{ reasoningContent: {} }, { text: '{"sepadan": true, "d' }] } } };
  const sent = [];
  const client = { async send(cmd) { sent.push(cmd.input); return reply; } };
  const ai = createBedrockAi({ client, modelExtract: 'model-x', modelReason: 'model-y' });
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(await ai.ask({ docs: [], system: 's', text: 't', maxTokens: 200 }), ''); } finally { console.warn = warn; }
  assert.equal(sent[0].inferenceConfig.maxTokens, 1500, 'a small maxTokens is raised to the minimum');
  reply = { stopReason: 'end_turn', output: { message: { content: [{ reasoningContent: {} }, { text: ' {"sepadan": true} ' }] } } };
  assert.equal(await ai.ask({ docs: [], system: 's', text: 't' }), '{"sepadan": true}', 'thinking blocks are skipped, the text is kept');
});

test('mergeFields: perbezaan only when both present and different', () => {
  const m = mergeFields(PROFILE_ALL, { nama: 'A Sdn Bhd', badanPendaftaran: 'SSM', negeri: 'Johor' }, { nama: 'A Sendirian Berhad', badanPendaftaran: 'ROS' });
  assert.deepEqual(m.perbezaan.map((x) => x.medan), ['badanPendaftaran']);
  assert.equal(m.values.badanPendaftaran, 'ROS');
  assert.equal(m.meta.negeri.status, 'diisytihar');
  assert.equal(m.meta.misi.status, 'tiada');
  assert.deepEqual(m.values.kumpulanSasar, []);
});

// ---- Report
test('ascii mapping removes characters pdfkit cannot draw', () => {
  assert.equal(ascii('≥6 bulan — [x] “a” ✓ …'), '>=6 bulan - [x] "a" [x] ...');
  // eslint-disable-next-line no-control-regex -- the test checks the same Latin-1 boundary as ascii()
  assert.doesNotMatch(ascii('≥ — ✓ ✗ → ฿'), /[^\x00-\xff]/);
});

test('report: PPTX starts with PK, PDF starts with %PDF', async () => {
  const t = setup();
  const id = await submitted(t);
  await screened(t, id);
  await call(t.handler, 'POST', `/api/admin/applications/${id}/decision`, { claims: STAF, body: { kategori: 'seac', catatan: 'Baik ≥ jangkaan', jumlahDisalurkan: 100 } });
  const record = await t.store.getJson(`applications/${id}/record.json`);
  const d = reportData(record);
  assert.ok(d.keputusan);
  assert.equal(d.tiers.length, 3);
  const pptx = await buildPptx(d), pdf = await buildPdf(d);
  assert.equal(pptx.subarray(0, 2).toString(), 'PK');
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 2000 && pptx.length > 2000);
  // without a decision the Keputusan section is absent
  const d2 = reportData({ ...record, keputusan: null });
  assert.equal(d2.keputusan, null);
});

test('cleanBukti: real slot only, page integer, quote trimmed', () => {
  assert.equal(cleanBukti({ slot: 'tiada', halaman: 1, petikan: 'x' }), null);
  assert.deepEqual(cleanBukti({ slot: 'sijil', halaman: 'dua', petikan: '  a \n b ' + 'z'.repeat(300) }).halaman, null);
  assert.equal(cleanBukti({ slot: 'sijil', halaman: 3, petikan: 'a'.repeat(300) }).petikan.length, 200);
});

test('dateFlags: expired certificate and old accounts flagged, current ones not', () => {
  const today = new Date('2026-12-18T00:00:00Z');
  assert.equal(dateFlags({ tarikhTamatSijil: '2026-12-17', tahunAkhirAkaun: 2023 }, today).length, 2);
  assert.equal(dateFlags({ tarikhTamatSijil: '2027-01-01', tahunAkhirAkaun: 2024 }, today).length, 0);
  assert.equal(dateFlags({ tarikhTamatSijil: 'bukan tarikh', tahunAkhirAkaun: 'x' }, today).length, 0);
  assert.equal(dateFlags(undefined, today).length, 0);
});

test('duplicateFlags: same number or same file in another non-draft application', () => {
  const others = [
    { id: 'A-1', status: 'DIHANTAR', profil: { noPendaftaran: '2020-0101 2345' } },
    { id: 'A-2', status: 'DISARING', saringan: { hash: { sijil: 'h1' } } },
    { id: 'A-3', status: 'DRAF', profil: { noPendaftaran: '202001012345' } }
  ];
  const f = duplicateFlags('A-9', '202001012345', { sijil: 'h1' }, others).map((x) => x.teks);
  assert.deepEqual(f, ['No. pendaftaran sama dengan permohonan A-1.', 'Fail dokumen sama dengan permohonan A-2.']);
  assert.equal(duplicateFlags('A-1', '202001012345', {}, others).length, 0, 'itself and drafts are ignored');
});
