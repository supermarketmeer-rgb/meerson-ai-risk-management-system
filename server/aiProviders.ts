// Modular AI Provider Adapter System
// Supports Google Gemini, OpenAI, Anthropic Claude, Compatible REST APIs, and Local AI (Ollama / vLLM / LM Studio).
// Credentials are strictly read from server-side environment variables — NEVER exposed to or entered in browser code.

import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type { AiProviderConfig, AiSubscriptionSettings, AiUsageCounters, AiServiceStatusBadge } from '../src/types.ts';

export interface AiInvokeRequest {
  systemInstruction: string;
  userPrompt: string;
  maxTokens: number;
}

export interface AiInvokeResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  tokenUsageSource: 'provider_reported' | 'estimated_local';
}

export interface AiTestResult {
  ok: boolean;
  status: AiProviderConfig['status'];
  message: string;
  modelsDetected?: string[];
  latencyMs: number;
}

// ---------- Server-side Encryption Helper (AES-256-GCM) ----------
// Used for encrypting any sensitive server-side metadata stored at rest.
const EPHEMERAL_FALLBACK_KEY = crypto.createHash('sha256').update(process.env.APP_SECRET || 'meerson-local-vault-key').digest();

export function encryptServerSecret(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', EPHEMERAL_FALLBACK_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function estimateTokensRough(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

export function isProviderEnvConfigured(provider: AiProviderConfig): boolean {
  if (provider.kind === 'local') {
    return Boolean(provider.baseUrl && provider.baseUrl.startsWith('http'));
  }
  const envVal = process.env[provider.envKeyName];
  if (!envVal) return false;
  if (envVal.startsWith('MY_') || envVal.trim() === '') return false;
  return true;
}

export function hydrateProviderStatus(provider: AiProviderConfig): AiProviderConfig {
  const configured = isProviderEnvConfigured(provider);
  let credentialStatusLabel = 'Not Configured';
  if (provider.kind === 'local') {
    credentialStatusLabel = configured ? 'Local Endpoint Configured (No Key Required)' : 'Endpoint Missing';
  } else if (configured) {
    credentialStatusLabel = `Server Env ${provider.envKeyName} Active (Masked)`;
  } else {
    credentialStatusLabel = `Awaiting Server Env ${provider.envKeyName}`;
  }

  let status = provider.status;
  if (!provider.enabled) {
    status = 'Disabled';
  } else if (!configured && status !== 'Connection Failed') {
    status = 'Not Configured';
  } else if (configured && status === 'Not Configured') {
    status = 'Ready';
  }

  return {
    ...provider,
    credentialConfigured: configured,
    credentialStatusLabel,
    status,
  };
}

export function computeEffectiveAiStatus(
  sub: AiSubscriptionSettings,
  providers: AiProviderConfig[],
  usage: AiUsageCounters
): AiServiceStatusBadge {
  if (!sub.aiEnabled || sub.operatingMode === 'disabled') {
    return 'AI Disabled';
  }
  if (sub.autoSuspendOnBudget && sub.maxMonthlyBudgetUsd > 0 && usage.estimatedCostUsd >= sub.maxMonthlyBudgetUsd) {
    return 'Budget Limit Reached';
  }
  if (
    (sub.maxMonthlyRequests > 0 && usage.monthlyRequests >= sub.maxMonthlyRequests) ||
    (sub.maxDailyRequests > 0 && usage.dailyRequests >= sub.maxDailyRequests)
  ) {
    return 'Usage Limit Reached';
  }

  const hydrated = providers.map(hydrateProviderStatus);
  if (sub.operatingMode === 'local') {
    const localP = hydrated.find((p) => p.kind === 'local' && p.enabled);
    if (!localP || !localP.credentialConfigured) return 'AI Not Configured';
    if (localP.status === 'Connected') return 'Local AI Connected';
    if (localP.status === 'Connection Failed') return 'Connection Failed';
    return 'Provider Unavailable';
  }

  const primary = hydrated.find((p) => p.id === sub.primaryProviderId);
  if (!primary || !primary.enabled || !primary.credentialConfigured) {
    return 'AI Not Configured';
  }
  if (primary.status === 'Connection Failed') return 'Connection Failed';
  if (primary.status === 'Unavailable') return 'Provider Unavailable';
  return 'AI Enabled';
}

export function calculateEstimatedCostUsd(
  provider: AiProviderConfig,
  inputTokens: number,
  outputTokens: number
): number {
  if (!provider.isCloud) return 0;
  const cost =
    (inputTokens / 1000) * (provider.inputCostPer1kUsd || 0) +
    (outputTokens / 1000) * (provider.outputCostPer1kUsd || 0);
  return Number(cost.toFixed(6));
}

// ---------- Data Minimization & Masking Utility ----------
export function applyPrivacyMasking<T>(payload: T, sub: AiSubscriptionSettings): { sanitized: T; applied: boolean } {
  if (!sub.maskSensitiveFields && !sub.excludePersonalData) {
    return { sanitized: payload, applied: false };
  }
  const redact = (obj: unknown): unknown => {
    if (Array.isArray(obj)) return obj.map(redact);
    if (obj && typeof obj === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        const lower = k.toLowerCase();
        if (
          sub.excludePersonalData &&
          (lower.includes('borrowername') ||
            lower.includes('fullname') ||
            lower.includes('email') ||
            lower.includes('phone') ||
            lower.includes('employeeid') ||
            lower.includes('borrowerid'))
        ) {
          out[k] = '[EXCLUDED_BY_PRIVACY_POLICY]';
        } else if (
          sub.maskSensitiveFields &&
          (lower.includes('officer') || lower.includes('owner') || lower.includes('accountno') || lower.includes('accountnumber'))
        ) {
          out[k] = '[MASKED]';
        } else {
          out[k] = redact(v);
        }
      }
      return out;
    }
    return obj;
  };
  return { sanitized: redact(payload) as T, applied: true };
}

// ---------- Standardized Adapter Dispatch ----------
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(2000, timeoutMs || 20000));
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function testProviderConnection(rawProvider: AiProviderConfig): Promise<AiTestResult> {
  const provider = hydrateProviderStatus(rawProvider);
  const start = Date.now();

  if (!provider.enabled) {
    return { ok: false, status: 'Disabled', message: `${provider.name} is currently disabled.`, latencyMs: 0 };
  }

  if (!provider.credentialConfigured) {
    return {
      ok: false,
      status: 'Not Configured',
      message:
        provider.kind === 'local'
          ? 'Local endpoint URL is missing or invalid.'
          : `Server environment variable ${provider.envKeyName} is not configured. Configure it on the backend environment to enable ${provider.name}.`,
      latencyMs: 0,
    };
  }

  try {
    if (provider.kind === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey: process.env[provider.envKeyName],
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const res = await ai.interactions.create({
        model: provider.model || 'gemini-helium',
        input: 'Reply with exactly: OK',
        store: false,
      });
      const txt = res.output_text?.trim() || '';
      return {
        ok: true,
        status: 'Connected',
        message: `Connected to Google Gemini (${provider.model}). Response: "${txt.slice(0, 40)}"`,
        modelsDetected: provider.availableModels,
        latencyMs: Date.now() - start,
      };
    }

    if (provider.kind === 'openai' || provider.kind === 'custom') {
      const apiKey = process.env[provider.envKeyName] || '';
      const base = provider.baseUrl.replace(/\/+$/, '');
      const resp = await fetchWithTimeout(
        `${base}/models`,
        { headers: { Authorization: `Bearer ${apiKey}` } },
        provider.timeoutMs
      );
      if (!resp.ok) {
        return {
          ok: false,
          status: 'Connection Failed',
          message: `${provider.name} returned HTTP ${resp.status}. Verify endpoint and server credentials.`,
          latencyMs: Date.now() - start,
        };
      }
      const data = (await resp.json().catch(() => ({}))) as { data?: Array<{ id: string }> };
      const models = Array.isArray(data.data) ? data.data.map((m) => m.id).slice(0, 8) : undefined;
      return {
        ok: true,
        status: 'Connected',
        message: `Connected to ${provider.name}. Endpoint reachable and authorized.`,
        modelsDetected: models,
        latencyMs: Date.now() - start,
      };
    }

    if (provider.kind === 'anthropic') {
      const apiKey = process.env[provider.envKeyName] || '';
      const base = provider.baseUrl.replace(/\/+$/, '');
      const resp = await fetchWithTimeout(
        `${base}/messages`,
        {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: provider.model || 'claude-3-5-sonnet-latest',
            max_tokens: 16,
            messages: [{ role: 'user', content: 'Ping' }],
          }),
        },
        provider.timeoutMs
      );
      if (!resp.ok) {
        return {
          ok: false,
          status: 'Connection Failed',
          message: `Anthropic returned HTTP ${resp.status}. Check model name and server credentials.`,
          latencyMs: Date.now() - start,
        };
      }
      return {
        ok: true,
        status: 'Connected',
        message: `Connected to Anthropic Claude (${provider.model}).`,
        latencyMs: Date.now() - start,
      };
    }

    if (provider.kind === 'local') {
      const base = provider.baseUrl.replace(/\/+$/, '');
      const resp = await fetchWithTimeout(`${base}/api/tags`, {}, Math.min(provider.timeoutMs, 8000));
      if (!resp.ok) {
        return {
          ok: false,
          status: 'Connection Failed',
          message: `Local AI server responded with HTTP ${resp.status} at ${base}.`,
          latencyMs: Date.now() - start,
        };
      }
      const data = (await resp.json().catch(() => ({}))) as { models?: Array<{ name: string }> };
      const models = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
      return {
        ok: true,
        status: 'Connected',
        message: `Connected to Local AI server (${models.length} model(s) detected).`,
        modelsDetected: models,
        latencyMs: Date.now() - start,
      };
    }

    return { ok: false, status: 'Unavailable', message: 'Unsupported provider adapter.', latencyMs: 0 };
  } catch (err) {
    return {
      ok: false,
      status: 'Connection Failed',
      message: err instanceof Error ? err.message : 'Unable to reach AI provider endpoint.',
      latencyMs: Date.now() - start,
    };
  }
}

export async function invokeProviderAdapter(
  rawProvider: AiProviderConfig,
  req: AiInvokeRequest
): Promise<AiInvokeResult> {
  const provider = hydrateProviderStatus(rawProvider);
  if (!provider.credentialConfigured) {
    throw new Error(`Provider ${provider.name} is not configured on the server.`);
  }

  if (provider.kind === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey: process.env[provider.envKeyName],
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const interaction = await ai.interactions.create({
      model: provider.model || 'gemini-helium',
      system_instruction: req.systemInstruction,
      input: req.userPrompt,
      store: false,
    });
    const text = interaction.output_text?.trim() || 'No analysis text was returned.';
    return {
      text,
      model: provider.model || 'gemini-helium',
      inputTokens: estimateTokensRough(req.systemInstruction + req.userPrompt),
      outputTokens: estimateTokensRough(text),
      tokenUsageSource: 'estimated_local',
    };
  }

  if (provider.kind === 'openai' || provider.kind === 'custom') {
    const apiKey = process.env[provider.envKeyName] || '';
    const base = provider.baseUrl.replace(/\/+$/, '');
    const resp = await fetchWithTimeout(
      `${base}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: provider.model,
          max_tokens: req.maxTokens,
          messages: [
            { role: 'system', content: req.systemInstruction },
            { role: 'user', content: req.userPrompt },
          ],
        }),
      },
      provider.timeoutMs
    );
    if (!resp.ok) {
      throw new Error(`${provider.name} API error (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content?.trim() || 'No content returned.';
    const hasUsage = typeof data.usage?.prompt_tokens === 'number' && typeof data.usage?.completion_tokens === 'number';
    return {
      text,
      model: provider.model,
      inputTokens: hasUsage ? data.usage!.prompt_tokens! : estimateTokensRough(req.systemInstruction + req.userPrompt),
      outputTokens: hasUsage ? data.usage!.completion_tokens! : estimateTokensRough(text),
      tokenUsageSource: hasUsage ? 'provider_reported' : 'estimated_local',
    };
  }

  if (provider.kind === 'anthropic') {
    const apiKey = process.env[provider.envKeyName] || '';
    const base = provider.baseUrl.replace(/\/+$/, '');
    const resp = await fetchWithTimeout(
      `${base}/messages`,
      {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: provider.model,
          max_tokens: req.maxTokens,
          system: req.systemInstruction,
          messages: [{ role: 'user', content: req.userPrompt }],
        }),
      },
      provider.timeoutMs
    );
    if (!resp.ok) {
      throw new Error(`Anthropic API error (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as {
      content?: Array<{ text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = data.content?.[0]?.text?.trim() || 'No content returned.';
    const hasUsage = typeof data.usage?.input_tokens === 'number' && typeof data.usage?.output_tokens === 'number';
    return {
      text,
      model: provider.model,
      inputTokens: hasUsage ? data.usage!.input_tokens! : estimateTokensRough(req.systemInstruction + req.userPrompt),
      outputTokens: hasUsage ? data.usage!.output_tokens! : estimateTokensRough(text),
      tokenUsageSource: hasUsage ? 'provider_reported' : 'estimated_local',
    };
  }

  if (provider.kind === 'local') {
    const base = provider.baseUrl.replace(/\/+$/, '');
    const resp = await fetchWithTimeout(
      `${base}/api/generate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: provider.model || 'llama3.1',
          system: req.systemInstruction,
          prompt: req.userPrompt,
          stream: false,
          options: { num_predict: req.maxTokens },
        }),
      },
      provider.timeoutMs
    );
    if (!resp.ok) {
      throw new Error(`Local AI server error (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as {
      response?: string;
      prompt_eval_count?: number;
      eval_count?: number;
    };
    const text = data.response?.trim() || 'No content returned from local model.';
    const hasUsage = typeof data.prompt_eval_count === 'number' && typeof data.eval_count === 'number';
    return {
      text,
      model: provider.model,
      inputTokens: hasUsage ? data.prompt_eval_count! : estimateTokensRough(req.systemInstruction + req.userPrompt),
      outputTokens: hasUsage ? data.eval_count! : estimateTokensRough(text),
      tokenUsageSource: hasUsage ? 'provider_reported' : 'estimated_local',
    };
  }

  throw new Error('Unknown AI provider adapter.');
}
