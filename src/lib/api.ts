import { getAccessToken } from '../supabase';

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const token = await getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  } catch {
    // Proceed without token if unavailable
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  // Long AI requests answer 200 straight away (see keepAlive middleware) and
  // report a failure in the body instead.
  if (data && typeof data === 'object' && (data as { failed?: unknown }).failed === true) {
    throw new Error((data as { error?: string }).error || 'Request failed.');
  }

  return data as T;
}
