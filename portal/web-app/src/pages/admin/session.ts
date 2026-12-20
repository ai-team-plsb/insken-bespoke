// The staff session and calls to the staff API. A 403 means the account is not staff: log out and go to the login page.
import { ApiError, request, type Method } from '@/lib/api';
import { createAuth } from '@/lib/auth';

export const auth = createAuth('staf');
export const LOGIN = '/admin-login.html';
/** A message for the login page to show once, kept in sessionStorage. */
export const MSG_KEY = 'semy.staf.msg';
export const NOT_STAF = 'Akaun ini bukan akaun staf.';

export function toLogin(msg: string) {
  if (msg) sessionStorage.setItem(MSG_KEY, msg); else sessionStorage.removeItem(MSG_KEY);
  location.replace(LOGIN);
}
auth.onLost = () => toLogin('Sesi tamat. Sila log masuk semula.');

export const is403 = (e: unknown) => e instanceof ApiError && e.status === 403;

/** A staff API call. Callers skip their own error display when is403(e): the page is already leaving. */
export async function admin<T = unknown>(method: Method, path: string, body?: unknown): Promise<T> {
  try {
    return await request<T>(method, path, body, auth);
  } catch (e) {
    if (is403(e)) { auth.logout(); toLogin(NOT_STAF); }
    throw e;
  }
}

export const appPath = (id: string, tail = '') => '/api/admin/applications/' + encodeURIComponent(id) + tail;
/** Only http(s) and same-site addresses become links. */
export const safeUrl = (u: unknown): string | null => (typeof u === 'string' && /^(https?:\/\/|\/)/i.test(u) ? u : null);
