// Runs the real handler on this machine against the real AWS services (S3, Bedrock) of the TEST environment.
//   node test/live.mjs [--set kafe-harapan|koperasi-wanita-tani|hijau-lestari] [--env test]
// Reads the outputs of the CloudFormation stack semy-portal-test (AWS CLI, profile kuskop) and refuses to run when
// that stack does not exist, or when asked for any environment other than test. Creates ONE sample application.
// Not part of `npm test` (skipped when picked up by `node --test`).
import { execFileSync } from 'node:child_process';

if (process.env.NODE_TEST_CONTEXT) process.exit(0);

const PROFILE = 'kuskop', REGION = 'ap-southeast-2', STACK = 'semy-portal-test';
const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const refuse = (msg) => { console.log('REFUSED: ' + msg); console.log('RESULT: NOT RUN'); process.exit(2); };

const envWanted = arg('env', 'test');
if (envWanted !== 'test') refuse(`only the test environment is allowed, not "${envWanted}".`);

let outputs;
try {
  // AWS CLI v2 is aws.exe on Windows, so no shell is needed (shell: true gave Node's DEP0190 warning).
  const raw = execFileSync('aws', ['cloudformation', 'describe-stacks', '--stack-name', STACK, '--profile', PROFILE, '--region', REGION, '--output', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  outputs = Object.fromEntries((JSON.parse(raw).Stacks?.[0]?.Outputs || []).map((o) => [o.OutputKey, o.OutputValue]));
} catch (e) {
  const err = String(e.stderr || e.message).split('\n').filter(Boolean).slice(-1)[0] || 'unknown error';
  refuse(/does not exist/.test(err) ? `stack ${STACK} does not exist yet. Deploy the test environment first.` : `cannot read stack ${STACK}: ${err}`);
}
for (const k of ['EnvName', 'DataBucketName', 'UserPoolId', 'UserPoolClientId']) if (!outputs[k]) refuse(`stack output ${k} is missing.`);
if (outputs.EnvName !== 'test') refuse(`stack ${STACK} reports EnvName "${outputs.EnvName}", not test.`);

Object.assign(process.env, {
  AWS_PROFILE: PROFILE, AWS_REGION: REGION, AWS_DEFAULT_REGION: REGION, ENV_NAME: 'test',
  DATA_BUCKET: outputs.DataBucketName, USER_POOL_ID: outputs.UserPoolId, USER_POOL_CLIENT_ID: outputs.UserPoolClientId,
  PORTAL_ORIGIN: outputs.PortalUrl || '',
  MODEL_ID_EXTRACT: process.env.MODEL_ID_EXTRACT || 'au.anthropic.claude-sonnet-5-5', MODEL_ID_REASON: process.env.MODEL_ID_REASON || 'au.anthropic.claude-haiku-5-5'
});

const { handler } = await import('../src/index.mjs');
const { SAMPLE_SETS, buildDocs } = await import('../src/sampledocs.mjs');
const set = SAMPLE_SETS.find((s) => s.id === arg('set', 'kafe-harapan'));
if (!set) refuse(`unknown sample set "${arg('set')}".`);

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const call = async (method, p, { body, claims } = {}) => {
  const r = await handler({
    rawPath: p, requestContext: { http: { method }, ...(claims ? { authorizer: { jwt: { claims } } } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { status: r.statusCode, body: JSON.parse(r.body) };
};
const PEMOHON = { sub: 'contoh-ujian-live', email: 'contoh.ujian@example.my' };
const STAF = { sub: 'contoh-staf-live', email: 'contoh.staf@example.my', 'cognito:groups': '[staf]' };

try {
  console.log(`Stack ${STACK}, bucket ${outputs.DataBucketName}, sample set ${set.id} (expected ${set.jangkaan})`);
  const cfg = await call('GET', '/api/config');
  ok(cfg.status === 200 && cfg.body.env === 'test' && cfg.body.userPoolClientId === outputs.UserPoolClientId, 'GET /api/config reports env test and the stack ids');

  const chk = await call('POST', '/api/check', { body: {
    profil: Object.fromEntries(cfg.body.checkFields.profil.map((k) => [k, set.profil[k]])),
    kewangan: Object.fromEntries(cfg.body.checkFields.kewangan.map((k) => [k, set.kewangan[k]]))
  } });
  ok(chk.status === 200 && typeof chk.body.sesuai === 'boolean', `POST /api/check answers (sesuai=${chk.body.sesuai})`);

  const docs = await buildDocs(set);
  const slots = ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit'];
  const dokumen = slots.map((slot) => ({ slot, name: `contoh-${slot}.pdf`, type: 'application/pdf', size: docs[slot].length }));
  const cr = await call('POST', '/api/applications', { claims: PEMOHON, body: { profil: set.profil, kewangan: set.kewangan, semakanKendiri: { sesuai: chk.body.sesuai, sebab: chk.body.sebab || '' }, dokumen } });
  ok(cr.status === 201 && cr.body.uploads?.length === slots.length, 'create application ' + (cr.body.id || cr.status));
  const id = cr.body.id;

  for (const u of cr.body.uploads || []) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(u.fields)) fd.append(k, v);
    fd.append('file', new Blob([docs[u.slot]], { type: 'application/pdf' }), `contoh-${u.slot}.pdf`);
    const r = await fetch(u.url, { method: 'POST', body: fd });
    ok(r.ok, `presigned upload ${u.slot}: HTTP ${r.status}`);
  }
  const sb = await call('POST', `/api/applications/${id}/submit`, { claims: PEMOHON });
  ok(sb.status === 200 && sb.body.status === 'DIHANTAR', 'submit');
  ok((await call('GET', '/api/admin/applications', { claims: PEMOHON })).status === 403, 'pemohon cannot open the staff list');

  const sc = await handler({ action: 'screen', id, by: STAF.email });
  const rec = (await call('GET', `/api/admin/applications/${id}`, { claims: STAF })).body.record;
  const s = rec?.saringan;
  ok(sc.ok === true && !!s, 'screening with real Bedrock' + (rec?.saringanRalat ? ': ' + rec.saringanRalat : ''));
  if (s) {
    ok(s.kadSkor.tahapLayak === set.tier, `fixed rules give ${s.kadSkor.tahapLayak}, expected ${set.tier}`);
    const hasil = s.ekstrak.kewangan.values.jumlahHasil;
    ok(hasil === set.kewangan.jumlahHasil, `jumlahHasil read from the document: ${hasil}, declared ${set.kewangan.jumlahHasil}`);
    if (set.id === 'hijau-lestari') ok(s.bendera.some((b) => b.medan === 'noDalamAkaun'), 'registration number mismatch flagged');
  }
  const rep = await call('POST', `/api/admin/applications/${id}/report`, { claims: STAF });
  ok(rep.status === 200, 'report generated');
  for (const [k, u] of Object.entries(rep.body)) {
    const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer());
    ok(r.ok && b.length > 3000, `download ${k}: ${b.length} bytes`);
  }
  const list = await call('GET', '/api/admin/applications', { claims: STAF });
  ok(list.status === 200 && list.body.items.some((i) => i.id === id), 'staff list shows the application');
  const bud = await call('GET', '/api/admin/budget', { claims: STAF });
  ok(bud.status === 200 && typeof bud.body.baki === 'number', 'budget readable');
  console.log('APPLICATION_ID=' + id);
} catch (e) {
  fails++; console.log('FAIL aborted: ' + e.name + ': ' + e.message);
}
console.log(fails ? `RESULT: ${fails} FAILED` : 'RESULT: ALL PASS');
// Set the code and let Node end on its own: process.exit() with open fetch sockets ended with code 1 on Windows after "ALL PASS".
process.exitCode = fails ? 1 : 0;
