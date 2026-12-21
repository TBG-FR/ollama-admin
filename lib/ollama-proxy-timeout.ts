import { Agent } from "undici";

export const DEFAULT_OLLAMA_PROXY_TIMEOUT_MS = 300_000;

let cachedDispatcher: Agent | undefined;
let cachedTimeoutMs: number | undefined;

export function parseOllamaProxyTimeoutMs(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_OLLAMA_PROXY_TIMEOUT_MS;
  const trimmed = value.trim();
  const timeoutMs = Number(trimmed);
  if (!/^[1-9]\d*$/.test(trimmed) || !Number.isSafeInteger(timeoutMs)) {
    throw new Error("OLLAMA_PROXY_TIMEOUT_MS must be a positive, safe integer in milliseconds");
  }
  return timeoutMs;
}

function getOllamaProxyDispatcher(): Agent | undefined {
  const timeoutMs = parseOllamaProxyTimeoutMs(process.env.OLLAMA_PROXY_TIMEOUT_MS);
  if (timeoutMs === DEFAULT_OLLAMA_PROXY_TIMEOUT_MS) return undefined;
  if (!cachedDispatcher || cachedTimeoutMs !== timeoutMs) {
    cachedDispatcher = new Agent({ headersTimeout: timeoutMs, bodyTimeout: timeoutMs });
    cachedTimeoutMs = timeoutMs;
  }
  return cachedDispatcher;
}

export function fetchOllamaProxy(url: string, init: RequestInit): Promise<Response> {
  const dispatcher = getOllamaProxyDispatcher();
  return fetch(url, { ...init, ...(dispatcher ? { dispatcher } : {}) });
}
