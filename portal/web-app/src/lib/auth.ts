// Cognito straight from the browser (CONTRACT 10) and local mode (CONTRACT 11). No library.
// Tokens live in sessionStorage under `semy.<role>.*`, one set per role, as in the old pages.
import { getConfig, request, type AuthLike } from './api';

const RALAT: Record<string, string> = {
  NotAuthorizedException: 'E-mel atau kata laluan tidak betul.',
  UserNotFoundException: 'E-mel atau kata laluan tidak betul.',
  UserNotConfirmedException: 'Akaun belum disahkan. Masukkan kod yang dihantar ke e-mel anda.',
  UsernameExistsException: 'E-mel ini sudah didaftarkan. Sila log masuk.',
  CodeMismatchException: 'Kod tidak betul.',
  ExpiredCodeException: 'Kod sudah tamat tempoh. Minta kod baharu.',
  InvalidPasswordException: 'Kata laluan terlalu lemah. Guna sekurang-kurangnya 8 aksara dengan huruf besar, huruf kecil dan nombor.',
  InvalidParameterException: 'Maklumat tidak sah. Semak e-mel dan kata laluan.',
  LimitExceededException: 'Terlalu banyak percubaan. Cuba lagi sebentar.',
  TooManyRequestsException: 'Terlalu banyak percubaan. Cuba lagi sebentar.',
  TooManyFailedAttemptsException: 'Terlalu banyak percubaan. Cuba lagi sebentar.',
  CodeDeliveryFailureException: 'Kod tidak dapat dihantar ke e-mel ini.',
};

/** An error from Cognito; `code` is the Cognito exception name, for example UserNotConfirmedException. */
export class AuthError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

function decode(jwt: string): { email?: string } {
  try {
    const b = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), (ch) => ch.charCodeAt(0))));
  } catch {
    return {};
  }
}

export type Role = 'pemohon' | 'staf';
interface AuthResult { AuthenticationResult?: { IdToken: string; RefreshToken?: string } }

export interface Auth extends AuthLike {
  role: Role;
  signedIn(): boolean;
  email(): string;
  isLocal(): Promise<boolean>;
  login(email: string, password: string): Promise<void>;
  loginOrg(jenis: string, no: string, password: string): Promise<void>;
  signUpOrg(jenis: string, no: string, email: string, password: string): Promise<{ email: string; perluSah: boolean }>;
  signUp(email: string, password: string): Promise<unknown>;
  confirm(email: string, code: string): Promise<unknown>;
  resend(email: string): Promise<unknown>;
  forgot(email: string): Promise<unknown>;
  confirmForgot(email: string, code: string, password: string): Promise<unknown>;
}

export function createAuth(role: Role): Auth {
  const K = `semy.${role}.`;
  const ss = window.sessionStorage;

  async function cognito<T = unknown>(action: string, body: Record<string, unknown>): Promise<T> {
    const c = await getConfig();
    let r: Response;
    try {
      r = await fetch(`https://cognito-idp.${c.region}.amazonaws.com/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': 'AWSCognitoIdentityProviderService.' + action },
        body: JSON.stringify({ ClientId: c.userPoolClientId, ...body }),
      });
    } catch {
      throw new AuthError('Tidak dapat menghubungi pelayan log masuk. Cuba lagi.');
    }
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j as T;
    const code = String(j.__type || '').split('#').pop() || '';
    throw new AuthError(RALAT[code] || 'Ralat log masuk. Cuba lagi.', code);
  }
  function keep(res: AuthResult) {
    const a = res.AuthenticationResult;
    if (!a) throw new AuthError('Akaun memerlukan tindakan tambahan. Hubungi pentadbir.');
    ss.setItem(K + 'id', a.IdToken);
    if (a.RefreshToken) ss.setItem(K + 'refresh', a.RefreshToken);
    ss.setItem(K + 'email', decode(a.IdToken).email || ss.getItem(K + 'email') || '');
  }

  const A: Auth = {
    role,
    token: () => ss.getItem(K + 'id'),
    signedIn: () => !!ss.getItem(K + 'id'),
    email: () => ss.getItem(K + 'email') || '',
    logout: () => { for (const k of ['id', 'refresh', 'email']) ss.removeItem(K + k); },
    isLocal: async () => !!(await getConfig()).local,

    async login(email, password) {
      const c = await getConfig();
      if (c.local) {
        ss.setItem(K + 'id', (role === 'staf' ? 'local-staf:' : 'local:') + email);
        ss.setItem(K + 'email', email);
        return;
      }
      const res = await cognito<AuthResult>('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: password } });
      ss.setItem(K + 'email', email);
      keep(res);
    },
    // Log in with registration body + organisation number (POST /api/auth/masuk).
    async loginOrg(jenis, no, password) {
      const res = await request<{ idToken: string; refreshToken?: string; email?: string }>('POST', '/api/auth/masuk', { jenis, no, password });
      ss.setItem(K + 'email', res.email || '');
      keep({ AuthenticationResult: { IdToken: res.idToken, RefreshToken: res.refreshToken } });
    },
    // Register an organisation account (POST /api/auth/daftar).
    signUpOrg: (jenis, no, email, password) => request('POST', '/api/auth/daftar', { jenis, no, email, password }),
    async refresh() {
      const c = await getConfig();
      const rt = ss.getItem(K + 'refresh');
      if (c.local || !rt) throw new AuthError('Tiada token segar.');
      keep(await cognito<AuthResult>('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: rt } }));
    },
    signUp: (email, password) => cognito('SignUp', { Username: email, Password: password, UserAttributes: [{ Name: 'email', Value: email }] }),
    confirm: (email, code) => cognito('ConfirmSignUp', { Username: email, ConfirmationCode: code }),
    resend: (email) => cognito('ResendConfirmationCode', { Username: email }),
    forgot: (email) => cognito('ForgotPassword', { Username: email }),
    confirmForgot: (email, code, password) => cognito('ConfirmForgotPassword', { Username: email, ConfirmationCode: code, Password: password }),
  };
  return A;
}
