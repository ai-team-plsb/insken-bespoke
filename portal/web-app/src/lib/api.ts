// Calls to the portal API (CONTRACT 6). JSON in and out; errors carry the BM message from the server.
import { QueryClient, useQuery } from '@tanstack/react-query';
import type { Config } from './types';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** What request() needs from a signed-in session. lib/auth.ts provides it. */
export interface AuthLike {
  token(): string | null;
  refresh(): Promise<void>;
  logout(): void;
  /** Called once when the session cannot be renewed, for example to go back to the login page. */
  onLost?: () => void;
}

export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** request('POST', '/api/check', body) -> JSON. With `auth`, sends the token and renews it once on a 401. */
export async function request<T = unknown>(method: Method, path: string, body?: unknown, auth?: AuthLike): Promise<T> {
  const hasBody = body !== undefined && body !== null;
  const once = async () => {
    const headers: Record<string, string> = {};
    if (hasBody) headers['Content-Type'] = 'application/json';
    const token = auth?.token();
    if (token) headers.Authorization = 'Bearer ' + token;
    try {
      return await fetch(path, { method, headers, body: hasBody ? JSON.stringify(body) : undefined, cache: 'no-store' });
    } catch {
      throw new ApiError('Tidak dapat menghubungi pelayan. Semak sambungan internet dan cuba lagi.', 0);
    }
  };
  const parse = async (r: Response): Promise<T> => {
    const text = await r.text();
    let j: Record<string, unknown> | null;
    try { j = text ? JSON.parse(text) : {}; } catch { j = null; }
    if (r.ok) return (j || {}) as T;
    const msg = j && typeof j.error === 'string' ? j.error : `Ralat pelayan (${r.status}). Cuba lagi.`;
    throw new ApiError(msg, r.status, j && typeof j.code === 'string' ? j.code : undefined);
  };

  let r = await once();
  if (r.status === 401 && auth?.token()) {
    try {
      await auth.refresh();
    } catch {
      auth.logout();
      auth.onLost?.();
      throw new ApiError('Sesi tamat. Sila log masuk semula.', 401);
    }
    r = await once();
  }
  return parse(r);
}

let configPromise: Promise<Config> | null = null;
/** GET /api/config, fetched once per page load. A failed call is retried on the next use. */
export function getConfig(): Promise<Config> {
  if (!configPromise) {
    configPromise = request<Config>('GET', '/api/config').catch((e) => { configPromise = null; throw e; });
  }
  return configPromise;
}

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 0 } },
});

/** The config as a query: `const { data: cfg, error } = useConfig()`. */
export function useConfig() {
  return useQuery({ queryKey: ['config'], queryFn: getConfig, staleTime: Infinity });
}

/** The BM text of any thrown value, for an error box. */
export function errorText(e: unknown, fallback = 'Ralat. Cuba lagi.'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}
