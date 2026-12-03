/**
 * TLS for the Postgres connection, from SQL_SSL:
 * - unset / "false": no TLS (local or private network only)
 * - "true": TLS with certificate checks (Supabase, Neon and most hosted Postgres)
 * - "no-verify": TLS without checking the certificate (Cloud SQL public IP
 *   unless you supply its CA; still encrypted)
 * Set it whenever the database is reached over the internet, e.g. from Netlify.
 *
 * SQL_SSL_CA (optional): the provider's CA certificate as PEM text, for hosts
 * whose certificate isn't signed by a public CA (Supabase: Project Settings >
 * Database > SSL configuration > Download certificate). Used with "true".
 */
export function sqlSsl(): false | { rejectUnauthorized: boolean; ca?: string } {
  const v = (process.env.SQL_SSL || '').trim().toLowerCase();
  const ca = normalisePem(process.env.SQL_SSL_CA || '');
  if (v === 'true' || v === 'require' || v === '1') return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  if (v === 'no-verify') return { rejectUnauthorized: false };
  return false;
}

/**
 * Accepts the certificate however it was pasted into a hosting dashboard:
 * full PEM, PEM with literal "\n" escapes or lost line breaks, or only the
 * base64 body (BEGIN/END lines missing). Returns a proper PEM, or "".
 */
export function normalisePem(raw: string): string {
  const text = raw.replace(/\\n/g, '\n').trim();
  if (!text) return '';
  const blocks = text.match(/-----BEGIN CERTIFICATE-----[\s\S]*?(-----END CERTIFICATE-----|$)/g);
  const bodies = blocks
    ? blocks.map((b) => b.replace(/-----(BEGIN|END) CERTIFICATE-----/g, ''))
    : [text];
  return bodies
    .map((b) => b.replace(/[^A-Za-z0-9+/=]/g, ''))
    .filter(Boolean)
    .map((b) => `-----BEGIN CERTIFICATE-----\n${b.match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----`)
    .join('\n');
}
