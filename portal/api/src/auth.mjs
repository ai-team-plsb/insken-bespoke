// Pemohon sign-up and log-in by organisation number (CONTRACT 10). The user pool keeps email as the user name;
// the organisation number maps to that email in the data bucket:
//   akaun/org/<JENIS>/<NO>.json = { email, sub, at }     akaun/sub/<sub>.json = { jenis, no }
// The email behind an organisation number is never returned to a caller who has not given the right password.
import { HttpError, bad, isObject } from './validation.mjs';
import { BADAN_LOGIN } from './rules.mjs';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,200}\.[^\s@]{1,63}$/;
const NO_RE = /^[A-Z0-9./]{3,30}$/;
const LOGIN_FAIL = 'No. pendaftaran atau kata laluan tidak betul.';

const slug = (s) => s.replace(/[^A-Za-z0-9]+/g, '_');
export const orgKey = (jenis, no) => `akaun/org/${slug(jenis)}/${slug(no)}.json`;
export const subKey = (sub) => `akaun/sub/${slug(sub)}.json`;

export function cleanOrg(body) {
  if (!isObject(body)) throw bad('Format data tidak sah.');
  const jenis = body.jenis;
  if (typeof jenis !== 'string' || !BADAN_LOGIN.includes(jenis)) throw bad('Jenis pendaftaran organisasi tidak sah.');
  const no = typeof body.no === 'string' ? body.no.toUpperCase().replace(/[\s-]+/g, '') : '';
  if (!NO_RE.test(no)) throw bad('Nombor pendaftaran organisasi tidak sah.');
  return { jenis, no };
}
const password = (v) => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 256) throw bad('Kata laluan tidak sah.');
  return v;
};

// Maps a Cognito error to the HTTP answer. Wrong user and wrong password give the same text.
function cognitoError(e) {
  const code = e?.code || '';
  if (code === 'UsernameExistsException') return new HttpError(409, 'E-mel ini sudah didaftarkan. Sila log masuk dengan e-mel.');
  if (code === 'InvalidPasswordException') return new HttpError(400, 'Kata laluan terlalu lemah. Guna sekurang-kurangnya 8 aksara dengan huruf besar, huruf kecil dan nombor.');
  if (code === 'UserNotConfirmedException') return Object.assign(new HttpError(403, 'Akaun belum disahkan. Masukkan kod yang dihantar ke e-mel anda semasa mendaftar.'), { code: 'UserNotConfirmed' });
  if (code === 'NotAuthorizedException' || code === 'UserNotFoundException') return new HttpError(401, LOGIN_FAIL);
  if (code === 'LimitExceededException' || code === 'TooManyRequestsException' || code === 'TooManyFailedAttemptsException') return new HttpError(429, 'Terlalu banyak percubaan. Cuba lagi sebentar.');
  if (code === 'InvalidParameterException') return bad('Maklumat tidak sah. Semak e-mel dan kata laluan.');
  console.error('cognito gagal:', code || e?.name, e?.message);
  return new HttpError(503, 'Pelayan log masuk tidak dapat dihubungi. Cuba lagi.');
}

export async function daftar({ store, cognito, now }, body) {
  const { jenis, no } = cleanOrg(body);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) throw bad('E-mel tidak sah.');
  const pw = password(body.password);
  const key = orgKey(jenis, no);
  if (await store.getJson(key)) throw new HttpError(409, 'Organisasi ini sudah didaftarkan. Sila log masuk.');
  let res;
  try { res = await cognito.signUp(email, pw); } catch (e) { throw cognitoError(e); }
  const sub = String(res?.UserSub || '');
  // Conditional write: if another sign-up for the same organisation won the race, this one stops here.
  // Its Cognito user stays and can still log in by email.
  if (!(await store.putJsonIfAbsent(key, { email, sub, at: now().toISOString() }))) {
    throw new HttpError(409, 'Organisasi ini sudah didaftarkan. Sila log masuk.');
  }
  if (sub) await store.putJson(subKey(sub), { jenis, no });
  return { email, perluSah: !res?.UserConfirmed };
}

export async function masuk({ store, cognito }, body) {
  const { jenis, no } = cleanOrg(body);
  const pw = password(body.password);
  const m = await store.getJson(orgKey(jenis, no));
  if (!m?.email) throw new HttpError(401, LOGIN_FAIL);
  let res;
  try { res = await cognito.login(m.email, pw); } catch (e) { throw cognitoError(e); }
  const a = res?.AuthenticationResult;
  if (!a?.IdToken) throw new HttpError(403, 'Akaun memerlukan tindakan tambahan. Hubungi pentadbir.');
  return { idToken: a.IdToken, refreshToken: a.RefreshToken || null, email: m.email };
}

// The organisation of a signed-in user, or null (users who registered by email only).
export async function orgOf(store, sub) {
  return sub ? store.getJson(subKey(sub)) : null;
}

// Cognito's public JSON API, the same calls the browser makes (no IAM needed).
export function createCognito({ region, clientId }) {
  async function call(action, body) {
    const r = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify({ ClientId: clientId, ...body }),
      signal: AbortSignal.timeout(8000)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.message || 'cognito'), { code: String(j.__type || '').split('#').pop() });
    return j;
  }
  return {
    signUp: (email, pw) => call('SignUp', { Username: email, Password: pw, UserAttributes: [{ Name: 'email', Value: email }] }),
    login: (email, pw) => call('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: pw } })
  };
}
