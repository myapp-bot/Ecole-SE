interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  LICENSE_SECRET: string;
  ALLOWED_ORIGIN?: string;
}

interface LicenseRow {
  id: string;
  license_key: string;
  email: string | null;
  plan: string;
  status: string;
  expires_at: string | null;
}

interface TokenPayload {
  lid: string;
  plan: string;
  exp: number;
}

function corsHeaders(env: Env, origin: string | null): HeadersInit {
  const allow = env.ALLOWED_ORIGIN || origin || '*';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function json(data: unknown, status: number, env: Env, origin: string | null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(env, origin),
    },
  });
}

async function signToken(payload: TokenPayload, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const body = btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  const sigBytes = new Uint8Array(sigBuf);
  let bin = '';
  sigBytes.forEach((b) => (bin += String.fromCharCode(b)));
  const sig = btoa(bin).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${body}.${sig}`;
}

async function verifyToken(token: string, secret: string): Promise<TokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const padded = sig.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((sig.length + 3) % 4);
  const sigBytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(body));
  if (!valid) return null;
  const bodyPadded = body.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((body.length + 3) % 4);
  const payload = JSON.parse(atob(bodyPadded)) as TokenPayload;
  if (!payload.lid || Date.now() > payload.exp) return null;
  return payload;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, origin) });
    }

    const url = new URL(request.url);
    if (!env.LICENSE_SECRET) {
      return json({ error: 'LICENSE_SECRET manquant côté Worker.' }, 500, env, origin);
    }

    // 1. Activate paid license -> returns signed token with offline grace period (14 days)
    if (url.pathname === '/api/license/activate' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { licenseKey?: string; email?: string };
      const key = String(body.licenseKey || '').trim();
      if (!key) return json({ error: 'Clé de licence requise.' }, 400, env, origin);

      const row = await env.DB.prepare(
        'SELECT id, license_key, email, plan, status, expires_at FROM licenses WHERE license_key = ? LIMIT 1'
      )
        .bind(key)
        .first<LicenseRow>();

      if (!row) return json({ error: 'Clé de licence introuvable.' }, 404, env, origin);
      if (row.status !== 'active') return json({ error: 'Cette licence est inactive ou révoquée.' }, 403, env, origin);
      if (row.expires_at && Date.parse(row.expires_at) < Date.now()) {
        return json({ error: 'Cette licence est expirée.' }, 403, env, origin);
      }

      const graceUntilMs = Math.min(
        Date.now() + 14 * 24 * 3600 * 1000,
        row.expires_at ? Date.parse(row.expires_at) : Date.now() + 365 * 24 * 3600 * 1000
      );
      const token = await signToken({ lid: row.id, plan: row.plan, exp: graceUntilMs }, env.LICENSE_SECRET);
      const keyMask = `${key.slice(0, 4)}••••${key.slice(-4)}`;

      return json(
        {
          plan: row.plan,
          keyMask,
          email: row.email || body.email || undefined,
          expiresAt: row.expires_at || undefined,
          graceUntil: new Date(graceUntilMs).toISOString(),
          token,
        },
        200,
        env,
        origin
      );
    }

    // Authenticated endpoints require Bearer token
    const authHeader = request.headers.get('Authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = bearer ? await verifyToken(bearer, env.LICENSE_SECRET) : null;
    if (!session) {
      return json({ error: 'Jeton de licence invalide ou expiré.' }, 401, env, origin);
    }

    // 2. Push workspace snapshot to D1
    if (url.pathname === '/api/sync/push' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { snapshot?: unknown };
      if (!body.snapshot || typeof body.snapshot !== 'object') {
        return json({ error: 'Snapshot invalide.' }, 400, env, origin);
      }
      const syncedAt = new Date().toISOString();
      const serialized = JSON.stringify(body.snapshot);
      if (serialized.length > 5_000_000) {
        return json({ error: 'Données trop volumineuses pour D1 (utilisez R2 pour les fichiers lourds).' }, 413, env, origin);
      }
      await env.DB.prepare(
        `INSERT INTO workspace_snapshots (license_id, snapshot_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(license_id) DO UPDATE SET snapshot_json = excluded.snapshot_json, updated_at = excluded.updated_at`
      )
        .bind(session.lid, serialized, syncedAt)
        .run();
      return json({ ok: true, syncedAt }, 200, env, origin);
    }

    // 3. Pull workspace snapshot from D1
    if (url.pathname === '/api/sync/pull' && request.method === 'GET') {
      const row = await env.DB.prepare(
        'SELECT snapshot_json, updated_at FROM workspace_snapshots WHERE license_id = ? LIMIT 1'
      )
        .bind(session.lid)
        .first<{ snapshot_json: string; updated_at: string }>();

      if (!row) {
        return json({ snapshot: null, syncedAt: new Date().toISOString() }, 200, env, origin);
      }
      return json(
        { snapshot: JSON.parse(row.snapshot_json), syncedAt: row.updated_at },
        200,
        env,
        origin
      );
    }

    return json({ error: 'Route introuvable.' }, 404, env, origin);
  },
};
