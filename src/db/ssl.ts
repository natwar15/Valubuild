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
  const ca = (process.env.SQL_SSL_CA || '').replace(/\\n/g, '\n').trim();
  if (v === 'true' || v === 'require' || v === '1') return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  if (v === 'no-verify') return { rejectUnauthorized: false };
  return false;
}
