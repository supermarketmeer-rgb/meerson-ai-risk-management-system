// Modular REST API Integration Adapter & Background Synchronization Scheduler
// Encrypts API credentials server-side, performs real HTTP requests with retry & timeout,
// never fabricates connected statuses, and runs scheduled DB/API syncs in the background.

import { decryptSecret } from './dbConnector.ts';
import type { DataSourceConfig, SyncScheduleFrequency } from '../src/types.ts';

export interface ApiTestResult {
  ok: boolean;
  url: string;
  statusCode?: number;
  latencyMs: number;
  message: string;
}

export function computeNextSyncIso(freq: SyncScheduleFrequency, fromDate = new Date()): string | undefined {
  const msMap: Partial<Record<SyncScheduleFrequency, number>> = {
    'Every 15 Minutes': 15 * 60 * 1000,
    'Every 30 Minutes': 30 * 60 * 1000,
    Hourly: 60 * 60 * 1000,
    Daily: 24 * 60 * 60 * 1000,
    Weekly: 7 * 24 * 60 * 60 * 1000,
    Monthly: 30 * 24 * 60 * 60 * 1000,
  };
  const delta = msMap[freq];
  if (!delta) return undefined;
  return new Date(fromDate.getTime() + delta).toISOString();
}

function buildAuthHeaders(ds: DataSourceConfig): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const cfg = ds.apiConfig;
  if (!cfg) return headers;

  const apiKey = decryptSecret(cfg.encryptedApiKey);
  if (cfg.authMethod === 'bearer' && apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  } else if (cfg.authMethod === 'api_key' && apiKey) {
    headers[cfg.apiKeyHeader || 'X-API-Key'] = apiKey;
  } else if (cfg.authMethod === 'oauth2_client' && cfg.clientId) {
    const secret = decryptSecret(cfg.encryptedClientSecret);
    const token = Buffer.from(`${cfg.clientId}:${secret}`).toString('base64');
    headers['Authorization'] = `Basic ${token}`;
  }
  return headers;
}

export async function testRealApiConnection(ds: DataSourceConfig): Promise<ApiTestResult> {
  const started = Date.now();
  const baseUrl = (ds.apiBaseUrl || '').trim();
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    return {
      ok: false,
      url: baseUrl,
      latencyMs: Date.now() - started,
      message: 'Valid HTTP/HTTPS API Base URL is required.',
    };
  }

  const timeoutMs = Math.min(Math.max(ds.apiConfig?.timeoutMs || 6000, 1500), 20000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(baseUrl, {
      method: 'GET',
      headers: buildAuthHeaders(ds),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const ok = resp.ok;
    return {
      ok,
      url: baseUrl,
      statusCode: resp.status,
      latencyMs: Date.now() - started,
      message: ok
        ? `API endpoint responded with HTTP ${resp.status} in ${Date.now() - started}ms.`
        : `API endpoint returned HTTP ${resp.status} (${resp.statusText}).`,
    };
  } catch (err) {
    clearTimeout(timer);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      url: baseUrl,
      latencyMs: Date.now() - started,
      message: `API unreachable (${msg}). Excel import or Direct DB remains active.`,
    };
  }
}

export async function fetchApiRecordsWithRetry(
  ds: DataSourceConfig,
  maxRetries = 2
): Promise<{ rows: Record<string, unknown>[]; attempts: number }> {
  const baseUrl = (ds.apiBaseUrl || '').trim();
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    throw new Error('Valid HTTP/HTTPS API Base URL is required.');
  }

  const timeoutMs = Math.min(Math.max(ds.apiConfig?.timeoutMs || 8000, 1500), 25000);
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(baseUrl, {
        method: 'GET',
        headers: buildAuthHeaders(ds),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
      }
      const payload = (await resp.json()) as unknown;
      const rows = Array.isArray(payload)
        ? (payload as Record<string, unknown>[])
        : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? ((payload as { data: Record<string, unknown>[] }).data)
        : payload && typeof payload === 'object' && Array.isArray((payload as { records?: unknown }).records)
        ? ((payload as { records: Record<string, unknown>[] }).records)
        : [];
      return { rows, attempts: attempt };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'API sync failed'));
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startSyncScheduler(
  getSources: () => DataSourceConfig[],
  onDueSync: (ds: DataSourceConfig) => Promise<void>
): void {
  if (schedulerTimer) clearInterval(schedulerTimer);
  schedulerTimer = setInterval(async () => {
    const now = Date.now();
    for (const ds of getSources()) {
      const cfg = ds.apiConfig;
      if (!cfg?.autoSyncEnabled || cfg.scheduleFrequency === 'Manual') continue;
      if (!cfg.nextScheduledSync || new Date(cfg.nextScheduledSync).getTime() <= now) {
        try {
          await onDueSync(ds);
        } catch {
          // Errors logged inside onDueSync
        }
      }
    }
  }, 60 * 1000);
}
