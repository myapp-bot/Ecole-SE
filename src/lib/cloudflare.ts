import type { CloudflareLicenseState } from './types';
import type { LocalWorkspaceSnapshot } from './localStore';

export const DEFAULT_CF_LICENSE_URL = 'https://appforge-license-api.lalainaadclick.workers.dev';
export const DEFAULT_CF_CLOUD_URL = 'https://appforge-cloud-api.appforge-licences-mg.workers.dev';
export const DEFAULT_CF_PRODUCT_ID = 'ECOLE-SAINT-ESPRIT';
export const DEFAULT_CF_RESOURCE = 'workspace';
export const MAX_SNAPSHOT_BYTES = 450 * 1024; // AppForge V3 snapshot limit (450 Ko)
export const MAX_R2_FILE_BYTES = 10 * 1024 * 1024; // AppForge V3 R2 max per file (10 Mio)

const CF_LICENSE_URL_KEY = 'ese_cf_license_url';
const CF_CLOUD_URL_KEY = 'ese_cf_cloud_url';
const CF_PRODUCT_ID_KEY = 'ese_cf_product_id';
const CF_INSTALL_ID_KEY = 'ese_cf_installation_id';
const CF_LICENSE_KEY = 'ese_cf_license';
const CF_CLOUD_REV_KEY = 'ese_cf_cloud_revision';

interface AppForgeNativeStorageBridge {
  getItem?: (key: string) => string | null;
  setItem?: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

function getSecureStorage(): Storage | AppForgeNativeStorageBridge | null {
  if (typeof window === 'undefined') return null;
  const native = (window as unknown as { AppForgeNativeStorage?: AppForgeNativeStorageBridge })
    .AppForgeNativeStorage;
  if (
    native &&
    typeof native.getItem === 'function' &&
    typeof native.setItem === 'function' &&
    typeof native.removeItem === 'function'
  ) {
    return native;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readKey(key: string): string | null {
  try {
    return getSecureStorage()?.getItem?.(key) ?? null;
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): void {
  try {
    const store = getSecureStorage();
    if (!store) return;
    if (value === null) store.removeItem?.(key);
    else store.setItem?.(key, value);
  } catch {
    // ignore storage errors
  }
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function normalizeProductId(raw: string): string {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  return clean.slice(0, 40) || DEFAULT_CF_PRODUCT_ID;
}

export function isValidProductId(raw: string): boolean {
  return /^[A-Z0-9_-]{3,40}$/.test(raw.trim().toUpperCase());
}

export function getOrCreateInstallationId(): string {
  const existing = readKey(CF_INSTALL_ID_KEY);
  if (existing && existing.length >= 16 && existing.length <= 120) {
    return existing;
  }
  let generated = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      generated = `ese-${crypto.randomUUID()}`;
    }
  } catch {
    // fallback below
  }
  if (!generated) {
    generated = `ese-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  }
  writeKey(CF_INSTALL_ID_KEY, generated);
  return generated;
}

export function getCloudflareProductId(): string {
  const saved = readKey(CF_PRODUCT_ID_KEY);
  if (saved && isValidProductId(saved)) return normalizeProductId(saved);
  return DEFAULT_CF_PRODUCT_ID;
}

export function setCloudflareProductId(productId: string): void {
  writeKey(CF_PRODUCT_ID_KEY, normalizeProductId(productId));
}

export function getCloudflareLicenseUrl(): string {
  const saved = readKey(CF_LICENSE_URL_KEY);
  if (saved && saved.trim()) return normalizeUrl(saved);
  const envUrl = import.meta.env.VITE_CLOUDFLARE_LICENSE_URL as string | undefined;
  if (envUrl && envUrl.trim()) return normalizeUrl(envUrl);
  return DEFAULT_CF_LICENSE_URL;
}

export function setCloudflareLicenseUrl(url: string): void {
  writeKey(CF_LICENSE_URL_KEY, normalizeUrl(url) || DEFAULT_CF_LICENSE_URL);
}

export function getCloudflareCloudUrl(): string {
  const saved = readKey(CF_CLOUD_URL_KEY);
  if (saved && saved.trim()) return normalizeUrl(saved);
  const envUrl = (import.meta.env.VITE_CLOUDFLARE_CLOUD_URL ||
    import.meta.env.VITE_CLOUDFLARE_API_URL) as string | undefined;
  if (envUrl && envUrl.trim()) return normalizeUrl(envUrl);
  return DEFAULT_CF_CLOUD_URL;
}

export function setCloudflareCloudUrl(url: string): void {
  writeKey(CF_CLOUD_URL_KEY, normalizeUrl(url) || DEFAULT_CF_CLOUD_URL);
}

export function loadSavedCloudflareLicense(): CloudflareLicenseState | null {
  try {
    const raw = readKey(CF_LICENSE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CloudflareLicenseState;
  } catch {
    return null;
  }
}

export function saveCloudflareLicense(state: CloudflareLicenseState | null): void {
  writeKey(CF_LICENSE_KEY, state ? JSON.stringify(state) : null);
  if (state && typeof state.revision === 'number') {
    writeKey(CF_CLOUD_REV_KEY, String(state.revision));
  } else if (!state) {
    writeKey(CF_CLOUD_REV_KEY, null);
  }
}

export function getStoredCloudRevision(): number {
  const raw = readKey(CF_CLOUD_REV_KEY);
  const num = raw ? Number(raw) : 0;
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
}

export function setStoredCloudRevision(rev: number): void {
  writeKey(CF_CLOUD_REV_KEY, String(Math.max(0, Math.floor(rev))));
}

export function isLicenseCurrentlyValidOffline(license: CloudflareLicenseState | null): boolean {
  if (!license || !license.active || !license.token) return false;
  const now = Date.now();
  if (license.expiresAt) {
    const exp = Date.parse(license.expiresAt);
    if (!Number.isNaN(exp) && exp < now) return false;
  }
  if (license.graceUntil) {
    const grace = Date.parse(license.graceUntil);
    if (!Number.isNaN(grace) && grace < now) return false;
  }
  return true;
}

export interface EndpointCheckResult {
  url: string;
  reachable: boolean;
  status: number | null;
  message: string;
  protocol?: string;
}

async function fetchWithTimeout(url: string, init?: RequestInit, ms = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkCloudflareEndpoints(
  licenseUrl: string,
  cloudUrl?: string
): Promise<{ license: EndpointCheckResult; cloud: EndpointCheckResult }> {
  const cleanLic = normalizeUrl(licenseUrl);
  const cleanCloud = normalizeUrl(cloudUrl || licenseUrl);

  const checkV3 = async (): Promise<EndpointCheckResult> => {
    if (!cleanLic) return { url: '', reachable: false, status: null, message: 'URL non renseignée.' };
    try {
      const [hRes, cRes] = await Promise.all([
        fetchWithTimeout(`${cleanLic}/health`),
        fetchWithTimeout(`${cleanLic}/v1/config`).catch(() => null),
      ]);
      const hJson = (await hRes.json().catch(() => null)) as { ok?: boolean; service?: string } | null;
      const cJson = cRes
        ? ((await cRes.json().catch(() => null)) as { protocol?: string } | null)
        : null;
      if (hRes.ok && hJson?.ok !== false) {
        return {
          url: cleanLic,
          reachable: true,
          status: hRes.status,
          protocol: cJson?.protocol,
          message: cJson?.protocol
            ? `${hJson?.service || 'AppForge V3'} actif (${cJson.protocol}).`
            : hJson?.service || 'Service AppForge V3 en ligne.',
        };
      }
      return {
        url: cleanLic,
        reachable: true,
        status: hRes.status,
        message: `Réponse HTTP ${hRes.status}.`,
      };
    } catch (err) {
      return {
        url: cleanLic,
        reachable: false,
        status: null,
        message:
          err instanceof Error && err.name === 'AbortError'
            ? 'Délai dépassé.'
            : 'Inaccessible (CORS ou hors ligne).',
      };
    }
  };

  const checkCloud = async (): Promise<EndpointCheckResult> => {
    if (!cleanCloud) return { url: '', reachable: false, status: null, message: 'Non défini.' };
    try {
      const res = await fetchWithTimeout(`${cleanCloud}/health`);
      if (res.ok) {
        return {
          url: cleanCloud,
          reachable: true,
          status: res.status,
          message: 'Worker Cloud secondaire joignable.',
        };
      }
      return {
        url: cleanCloud,
        reachable: true,
        status: res.status,
        message: `En ligne (HTTP ${res.status} — sync V3 servie via API Licence).`,
      };
    } catch {
      return {
        url: cleanCloud,
        reachable: false,
        status: null,
        message: 'Optionnel (la sync V3 utilise /v1/cloud/snapshot sur l’API Licence).',
      };
    }
  };

  const [license, cloud] = await Promise.all([checkV3(), checkCloud()]);
  return { license, cloud };
}

function buildStateFromV3Response(
  json: Record<string, unknown>,
  productId: string,
  installationId: string,
  kind: 'trial' | 'license',
  codeHint?: string
): CloudflareLicenseState {
  const cloudAccess = (json.cloudAccess || {}) as { token?: string; expiresAt?: string };
  const token = String(json.token || '');
  if (!token) {
    throw new Error('Réponse AppForge V3 invalide (jeton de licence absent).');
  }
  const mask =
    kind === 'trial'
      ? 'ESSAI-7J'
      : codeHint && codeHint.length >= 8
        ? `${codeHint.slice(0, 4)}••••${codeHint.slice(-4)}`
        : '••••';

  return {
    active: true,
    kind,
    plan: kind === 'trial' ? 'Essai 7 jours' : String(json.licenseType || json.plan || 'Pro'),
    keyMask: mask,
    productId,
    installationId,
    token,
    expiresAt: json.expiresAt ? String(json.expiresAt) : undefined,
    cloudToken: cloudAccess.token ? String(cloudAccess.token) : undefined,
    cloudExpiresAt: cloudAccess.expiresAt ? String(cloudAccess.expiresAt) : undefined,
    cloudEnabled: Boolean(cloudAccess.token || json.cloudEnabled !== false),
    revision: getStoredCloudRevision(),
    lastVerifiedAt: new Date().toISOString(),
  };
}

export async function startCloudflareTrial(
  licenseWorkerUrl: string,
  productId?: string
): Promise<CloudflareLicenseState> {
  const base = normalizeUrl(licenseWorkerUrl);
  if (!base) throw new Error('Renseignez l’URL de votre API Licence Cloudflare.');
  const pid = normalizeProductId(productId || getCloudflareProductId());
  const installationId = getOrCreateInstallationId();

  const res = await fetchWithTimeout(`${base}/v1/trial`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: pid, installationId }),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(json.error || `Impossible de démarrer l’essai (HTTP ${res.status}).`));
  }

  const state = buildStateFromV3Response(json, pid, installationId, 'trial');
  setCloudflareLicenseUrl(base);
  setCloudflareProductId(pid);
  saveCloudflareLicense(state);
  return state;
}

export async function activateCloudflareLicense(
  licenseWorkerUrl: string,
  code: string,
  productId?: string
): Promise<CloudflareLicenseState> {
  const base = normalizeUrl(licenseWorkerUrl);
  if (!base) throw new Error('Renseignez l’URL de votre API Licence Cloudflare.');
  const cleanCode = code.trim();
  if (!cleanCode) throw new Error('Saisissez votre code de licence.');
  const pid = normalizeProductId(productId || getCloudflareProductId());
  const installationId = getOrCreateInstallationId();

  const res = await fetchWithTimeout(`${base}/v1/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: pid,
      code: cleanCode,
      installationId,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      String(json.error || `Code de licence refusé ou expiré (HTTP ${res.status}).`)
    );
  }

  const state = buildStateFromV3Response(json, pid, installationId, 'license', cleanCode);
  setCloudflareLicenseUrl(base);
  setCloudflareProductId(pid);
  saveCloudflareLicense(state);
  return state;
}

export async function verifyCloudflareStatus(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState
): Promise<CloudflareLicenseState> {
  const base = normalizeUrl(licenseWorkerUrl);
  if (!license.token) throw new Error('Aucun jeton de licence local.');
  const productId = license.productId || getCloudflareProductId();
  const installationId = license.installationId || getOrCreateInstallationId();

  const res = await fetchWithTimeout(`${base}/v1/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId,
      token: license.token,
      installationId,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(json.error || `Vérification refusée (HTTP ${res.status}).`));
  }

  const updated: CloudflareLicenseState = {
    ...license,
    active: Boolean(json.active),
    kind: json.kind === 'trial' ? 'trial' : json.kind === 'license' ? 'license' : license.kind,
    plan:
      json.kind === 'trial'
        ? 'Essai 7 jours'
        : String(json.licenseType || license.plan || 'Pro'),
    expiresAt: json.expiresAt ? String(json.expiresAt) : license.expiresAt,
    cloudEnabled:
      typeof json.cloudEnabled === 'boolean' ? json.cloudEnabled : license.cloudEnabled,
    lastVerifiedAt: String(json.checkedAt || new Date().toISOString()),
  };
  saveCloudflareLicense(updated);
  return updated;
}

export async function refreshCloudflareCloudToken(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState
): Promise<CloudflareLicenseState> {
  const base = normalizeUrl(licenseWorkerUrl);
  if (!license.token) throw new Error('Activez d’abord une licence ou un essai.');
  const productId = license.productId || getCloudflareProductId();
  const installationId = license.installationId || getOrCreateInstallationId();

  const res = await fetchWithTimeout(`${base}/v1/cloud/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId,
      installationId,
      licenseToken: license.token,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(json.error || `Impossible de renouveler le jeton Cloud (HTTP ${res.status}).`));
  }
  const cloudAccess = (json.cloudAccess || json) as { token?: string; expiresAt?: string };
  if (!cloudAccess.token) {
    throw new Error('Jeton Cloud non retourné par le serveur.');
  }

  const updated: CloudflareLicenseState = {
    ...license,
    cloudToken: String(cloudAccess.token),
    cloudExpiresAt: cloudAccess.expiresAt ? String(cloudAccess.expiresAt) : undefined,
    cloudEnabled: true,
    lastVerifiedAt: new Date().toISOString(),
  };
  saveCloudflareLicense(updated);
  return updated;
}

async function ensureFreshCloudToken(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState
): Promise<CloudflareLicenseState> {
  const now = Date.now();
  const expMs = license.cloudExpiresAt ? Date.parse(license.cloudExpiresAt) : NaN;
  const isFresh =
    Boolean(license.cloudToken) && !Number.isNaN(expMs) && expMs - now > 5 * 60 * 1000;
  if (isFresh) return license;
  return refreshCloudflareCloudToken(licenseWorkerUrl, license);
}

export interface CloudflareR2Usage {
  available: boolean;
  usedBytes: number;
  maxBytes: number;
  availableBytes: number;
  fileCount: number;
  maxFiles: number;
  maxFileBytes: number;
  percentUsed: number;
}

export interface CloudflareR2FileItem {
  fileId: string;
  revision: number;
  sizeBytes: number;
  sha256?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CloudflareQuotaInfo {
  raw: Record<string, unknown>;
  summary: string;
  r2?: CloudflareR2Usage;
}

function parseR2Usage(raw: unknown): CloudflareR2Usage | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, fallback = 0) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return {
    available: Boolean(r.available),
    usedBytes: num(r.usedBytes),
    maxBytes: num(r.maxBytes),
    availableBytes: num(r.availableBytes),
    fileCount: num(r.fileCount),
    maxFiles: num(r.maxFiles, 100),
    maxFileBytes: num(r.maxFileBytes, MAX_R2_FILE_BYTES),
    percentUsed: num(r.percentUsed),
  };
}

export function sanitizeR2FileId(raw: string): string {
  const withoutExt = raw.trim().replace(/\s+/g, '_');
  const clean = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (clean || `fichier_${Date.now()}`).slice(0, 80);
}

export async function fetchCloudflareQuota(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState
): Promise<{ quota: CloudflareQuotaInfo; license: CloudflareLicenseState }> {
  const base = normalizeUrl(licenseWorkerUrl);
  const fresh = await ensureFreshCloudToken(base, license);
  const res = await fetchWithTimeout(`${base}/v1/cloud/quota`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${fresh.cloudToken}` },
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(json.error || `Quota indisponible (HTTP ${res.status}).`));
  }
  const used =
    typeof json.usedBytes === 'number'
      ? `${Math.round(json.usedBytes / 1024)} Ko`
      : typeof json.usageBytes === 'number'
        ? `${Math.round(json.usageBytes / 1024)} Ko`
        : null;
  const limit =
    typeof json.limitBytes === 'number'
      ? `${Math.round(json.limitBytes / 1024)} Ko`
      : typeof json.maxBytes === 'number'
        ? `${Math.round(json.maxBytes / 1024)} Ko`
        : '450 Ko / snapshot';
  const r2 = parseR2Usage(json.r2);
  return {
    quota: {
      raw: json,
      summary: used ? `${used} utilisés · limite ${limit}` : `Limite snapshot : ${limit}`,
      r2,
    },
    license: fresh,
  };
}

export interface PushSnapshotResult {
  syncedAt: string;
  revision: number;
  conflict: boolean;
  remoteSnapshot?: Partial<LocalWorkspaceSnapshot> | null;
  license: CloudflareLicenseState;
}

export async function pushCloudflareSync(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState,
  snapshot: LocalWorkspaceSnapshot,
  overrideExpectedRevision?: number
): Promise<PushSnapshotResult> {
  const base = normalizeUrl(licenseWorkerUrl);
  if (!base) throw new Error('Renseignez l’URL de votre API Licence Cloudflare.');

  const serialized = JSON.stringify(snapshot);
  const byteSize = new TextEncoder().encode(serialized).length;
  if (byteSize > MAX_SNAPSHOT_BYTES) {
    throw new Error(
      `Sauvegarde trop volumineuse (${Math.round(byteSize / 1024)} Ko). La règle AppForge V3 limite chaque snapshot à 450 Ko.`
    );
  }

  const fresh = await ensureFreshCloudToken(base, license);
  const expectedRevision =
    typeof overrideExpectedRevision === 'number'
      ? overrideExpectedRevision
      : typeof fresh.revision === 'number'
        ? fresh.revision
        : getStoredCloudRevision();

  const res = await fetchWithTimeout(
    `${base}/v1/cloud/snapshot?resource=${encodeURIComponent(DEFAULT_CF_RESOURCE)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fresh.cloudToken}`,
      },
      body: JSON.stringify({
        expectedRevision,
        snapshot,
      }),
    }
  );

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (res.status === 409) {
    const remoteRev = typeof json.revision === 'number' ? json.revision : expectedRevision;
    return {
      syncedAt: String(json.updatedAt || new Date().toISOString()),
      revision: remoteRev,
      conflict: true,
      remoteSnapshot: (json.snapshot as Partial<LocalWorkspaceSnapshot>) || null,
      license: fresh,
    };
  }

  if (!res.ok) {
    throw new Error(
      String(json.error || `Échec de l’envoi Cloudflare V3 (HTTP ${res.status}).`)
    );
  }

  const nextRev = typeof json.revision === 'number' ? json.revision : expectedRevision + 1;
  setStoredCloudRevision(nextRev);
  const updatedLic: CloudflareLicenseState = { ...fresh, revision: nextRev };
  saveCloudflareLicense(updatedLic);

  return {
    syncedAt: String(json.updatedAt || new Date().toISOString()),
    revision: nextRev,
    conflict: false,
    license: updatedLic,
  };
}

export async function pullCloudflareSync(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState
): Promise<{
  snapshot: Partial<LocalWorkspaceSnapshot> | null;
  syncedAt: string;
  revision: number;
  license: CloudflareLicenseState;
}> {
  const base = normalizeUrl(licenseWorkerUrl);
  if (!base) throw new Error('Renseignez l’URL de votre API Licence Cloudflare.');

  const fresh = await ensureFreshCloudToken(base, license);

  const res = await fetchWithTimeout(
    `${base}/v1/cloud/snapshot?resource=${encodeURIComponent(DEFAULT_CF_RESOURCE)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${fresh.cloudToken}`,
      },
    }
  );

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      String(json.error || `Échec de la récupération Cloudflare V3 (HTTP ${res.status}).`)
    );
  }

  const rev = typeof json.revision === 'number' ? json.revision : 0;
  setStoredCloudRevision(rev);
  const updatedLic: CloudflareLicenseState = { ...fresh, revision: rev };
  saveCloudflareLicense(updatedLic);

  return {
    snapshot: (json.snapshot as Partial<LocalWorkspaceSnapshot>) || null,
    syncedAt: String(json.updatedAt || new Date().toISOString()),
    revision: rev,
    license: updatedLic,
  };
}

/**
 * Lists files stored manually in AppForge V3 Cloudflare R2 (`GET /v1/cloud/files`).
 */
export async function fetchCloudflareR2Files(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState
): Promise<{
  items: CloudflareR2FileItem[];
  truncated: boolean;
  r2?: CloudflareR2Usage;
  license: CloudflareLicenseState;
}> {
  const base = normalizeUrl(licenseWorkerUrl);
  const fresh = await ensureFreshCloudToken(base, license);
  const res = await fetchWithTimeout(`${base}/v1/cloud/files`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${fresh.cloudToken}` },
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(json.error || `Impossible de lister les fichiers R2 (HTTP ${res.status}).`));
  }
  const itemsRaw = Array.isArray(json.items) ? json.items : [];
  const items: CloudflareR2FileItem[] = itemsRaw
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((it) => ({
      fileId: String(it.fileId || ''),
      revision: typeof it.revision === 'number' ? it.revision : 1,
      sizeBytes: typeof it.sizeBytes === 'number' ? it.sizeBytes : 0,
      sha256: it.sha256 ? String(it.sha256) : undefined,
      createdAt: it.createdAt ? String(it.createdAt) : undefined,
      updatedAt: it.updatedAt ? String(it.updatedAt) : undefined,
    }))
    .filter((it) => it.fileId.length > 0);
  return {
    items,
    truncated: Boolean(json.truncated),
    r2: parseR2Usage(json.r2),
    license: fresh,
  };
}

/**
 * Manually uploads a binary backup/file to AppForge V3 Cloudflare R2 (`PUT /v1/cloud/file`).
 * Strictly enforces the 10 Mio/file cap and optimistic `X-AppForge-Expected-Revision`.
 */
export async function uploadCloudflareR2File(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState,
  fileId: string,
  data: Blob | File,
  expectedRevision = 0
): Promise<{
  fileId: string;
  revision: number;
  sizeBytes: number;
  r2?: CloudflareR2Usage;
  license: CloudflareLicenseState;
}> {
  const base = normalizeUrl(licenseWorkerUrl);
  const cleanId = sanitizeR2FileId(fileId);
  if (data.size <= 0) {
    throw new Error('Le fichier sélectionné est vide.');
  }
  if (data.size > MAX_R2_FILE_BYTES) {
    throw new Error(
      `Fichier trop volumineux (${(data.size / (1024 * 1024)).toFixed(1)} Mo). Limite AppForge V3 R2 : 10 Mo maximum par fichier.`
    );
  }
  const fresh = await ensureFreshCloudToken(base, license);
  const res = await fetchWithTimeout(
    `${base}/v1/cloud/file?fileId=${encodeURIComponent(cleanId)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${fresh.cloudToken}`,
        'X-AppForge-Expected-Revision': String(Math.max(0, Math.floor(expectedRevision))),
        'Content-Type': data.type || 'application/octet-stream',
      },
      body: data,
    },
    45000
  );
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 409) {
    throw new Error(
      `Conflit de révision sur « ${cleanId} » (HTTP 409). Actualisez la liste R2 avant de renvoyer ce fichier.`
    );
  }
  if (res.status === 413) {
    throw new Error(
      String(json.error || 'Quota R2 insuffisant ou fichier dépassant 10 Mo (HTTP 413).')
    );
  }
  if (!res.ok) {
    throw new Error(String(json.error || `Échec de l’envoi R2 (HTTP ${res.status}).`));
  }
  return {
    fileId: String(json.fileId || cleanId),
    revision: typeof json.revision === 'number' ? json.revision : expectedRevision + 1,
    sizeBytes: typeof json.sizeBytes === 'number' ? json.sizeBytes : data.size,
    r2: parseR2Usage(json.r2),
    license: fresh,
  };
}

/**
 * Downloads a binary file from AppForge V3 Cloudflare R2 (`GET /v1/cloud/file?fileId=...`).
 */
export async function downloadCloudflareR2File(
  licenseWorkerUrl: string,
  license: CloudflareLicenseState,
  fileId: string
): Promise<{
  blob: Blob;
  revision: number;
  sha256: string | null;
  license: CloudflareLicenseState;
}> {
  const base = normalizeUrl(licenseWorkerUrl);
  const fresh = await ensureFreshCloudToken(base, license);
  const res = await fetchWithTimeout(
    `${base}/v1/cloud/file?fileId=${encodeURIComponent(fileId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${fresh.cloudToken}` },
    },
    45000
  );
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new Error(
      String(json.error || `Impossible de télécharger « ${fileId} » (HTTP ${res.status}).`)
    );
  }
  const blob = await res.blob();
  const revHeader = Number(res.headers.get('X-AppForge-Revision') || 1);
  return {
    blob,
    revision: Number.isFinite(revHeader) && revHeader > 0 ? revHeader : 1,
    sha256: res.headers.get('X-AppForge-SHA256'),
    license: fresh,
  };
}
