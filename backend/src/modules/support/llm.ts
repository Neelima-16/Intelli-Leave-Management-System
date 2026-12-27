import { env, isAllowedLlmBaseUrl } from '../../config/env.js';

export type LlmProvider = 'none' | 'openai' | 'nim' | 'gemini';

export interface LlmConfig {
  provider: LlmProvider;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  timeoutMs: number;
}

const DEFAULTS: Record<Exclude<LlmProvider, 'none'>, { baseUrl: string; model: string }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  nim: { baseUrl: 'https://integrate.api.nvidia.com/v1', model: 'meta/llama-3.1-8b-instruct' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' },
};

export async function generateAssistantReply(params: {
  systemPrompt: string;
  userPrompt: string;
  fallbackReply: string;
  config?: LlmConfig;
}): Promise<{ reply: string; provider: 'local' | Exclude<LlmProvider, 'none'> }> {
  const cfg: LlmConfig = params.config ?? {
    provider: env.LLM_PROVIDER,
    apiKey: env.LLM_API_KEY,
    baseUrl: env.LLM_BASE_URL,
    model: env.LLM_MODEL,
    timeoutMs: env.LLM_TIMEOUT_MS,
  };

  if (cfg.provider === 'none' || !cfg.apiKey.trim()) {
    return { reply: params.fallbackReply, provider: 'local' };
  }

  const defaults = DEFAULTS[cfg.provider];
  const baseUrl = (cfg.baseUrl?.trim() || defaults.baseUrl).replace(/\/+$/, '');
  const model = cfg.model?.trim() || defaults.model;

  try {
    if (!isAllowedLlmBaseUrl(baseUrl, env.NODE_ENV)) {
      throw new Error('Disallowed LLM_BASE_URL scheme or host');
    }
    const signal = AbortSignal.timeout(cfg.timeoutMs);

    if (cfg.provider === 'gemini') {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();
      if (!text) throw new Error('Gemini returned empty response');
      return { reply: text, provider: 'gemini' };
    }

    // OpenAI-compatible chat completions (covers OpenAI, NVIDIA NIM, OpenRouter, Groq, Ollama, vLLM)
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`${cfg.provider} HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`${cfg.provider} returned empty response`);
    return { reply: text, provider: cfg.provider };
  } catch (err) {
    console.warn(`[LLM:${cfg.provider}] falling back to local reply:`, err instanceof Error ? err.message : err);
    return { reply: params.fallbackReply, provider: 'local' };
  }
}
