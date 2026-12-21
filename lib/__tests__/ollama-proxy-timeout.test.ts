import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("undici", () => ({
  Agent: vi.fn().mockImplementation((options: unknown) => ({ options })),
}));

import { Agent } from "undici";
import {
  DEFAULT_OLLAMA_PROXY_TIMEOUT_MS,
  fetchOllamaProxy,
  parseOllamaProxyTimeoutMs,
} from "@/lib/ollama-proxy-timeout";

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Ollama proxy timeout", () => {
  it("preserves the five-minute default", () => {
    expect(DEFAULT_OLLAMA_PROXY_TIMEOUT_MS).toBe(300_000);
    expect(parseOllamaProxyTimeoutMs(undefined)).toBe(300_000);
    expect(parseOllamaProxyTimeoutMs("")).toBe(300_000);
  });

  it("accepts 30 minutes as a positive millisecond value", () => {
    expect(parseOllamaProxyTimeoutMs(" 1800000 ")).toBe(1_800_000);
  });

  it.each(["0", "-1", "3.5", "1e6", "NaN", "Infinity", "invalid", "9007199254740992"])(
    "rejects invalid values: %s",
    (value) => expect(() => parseOllamaProxyTimeoutMs(value)).toThrow("OLLAMA_PROXY_TIMEOUT_MS")
  );

  it("keeps native fetch defaults without a custom timeout", async () => {
    vi.stubEnv("OLLAMA_PROXY_TIMEOUT_MS", "");
    const response = new Response("ok");
    const mockFetch = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", mockFetch);
    const init = { method: "POST", body: "payload" };
    await expect(fetchOllamaProxy("http://ollama:11434/api/generate", init)).resolves.toBe(response);
    expect(mockFetch).toHaveBeenCalledWith("http://ollama:11434/api/generate", init);
    expect(Agent).not.toHaveBeenCalled();
  });

  it("sets both headers and body timeout for the proxy", async () => {
    vi.stubEnv("OLLAMA_PROXY_TIMEOUT_MS", "1800000");
    const mockFetch = vi.fn().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", mockFetch);
    await fetchOllamaProxy("http://ollama:11434/api/generate", { method: "POST" });
    expect(Agent).toHaveBeenCalledWith({
      headersTimeout: 1_800_000,
      bodyTimeout: 1_800_000,
    });
    expect(mockFetch).toHaveBeenCalledWith(
      "http://ollama:11434/api/generate",
      expect.objectContaining({ method: "POST", dispatcher: expect.any(Object) })
    );
  });

  it("reuses its dispatcher for subsequent calls", async () => {
    vi.stubEnv("OLLAMA_PROXY_TIMEOUT_MS", "1800000");
    const mockFetch = vi.fn().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", mockFetch);
    await fetchOllamaProxy("http://ollama:11434/api/tags", {});
    await fetchOllamaProxy("http://ollama:11434/api/tags", {});
    const first = mockFetch.mock.calls[0][1].dispatcher;
    const second = mockFetch.mock.calls[1][1].dispatcher;
    expect(first).toBe(second);
  });

  it("rejects invalid settings before issuing any HTTP request", () => {
    vi.stubEnv("OLLAMA_PROXY_TIMEOUT_MS", "bad");
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    expect(() => fetchOllamaProxy("http://ollama:11434/api/tags", {})).toThrow("OLLAMA_PROXY_TIMEOUT_MS");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
