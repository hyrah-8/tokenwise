import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DAILY_BUDGET_USD, defaultStore, utcDay } from "@/lib/intake/guard";
import { POST } from "./route";

const DESCRIPTION =
  "We run a customer support chatbot using an expensive AI model, approximately 40,000 requests per month.";

const goodModelText = JSON.stringify({
  workloads: [
    {
      label: "Support chatbot",
      provider: { value: null, source: "unknown" },
      tier: { value: "flagship", source: "inferred" },
      monthlyRequests: { value: 40000, source: "stated" },
      inputTokens: { value: null, source: "unknown" },
      outputTokens: { value: null, source: "unknown" },
      taskType: { value: "chat", source: "stated" },
      quality: { value: null, source: "unknown" },
      repeatedPrefixPct: { value: null, source: "unknown" },
      batchEligiblePct: { value: null, source: "unknown" },
    },
  ],
});

let ipCounter = 0;
const req = (body: unknown, ip?: string) =>
  new Request("http://localhost/api/intake", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip ?? `10.0.0.${++ipCounter}` },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const upstream = (text: string, usage = { input_tokens: 900, output_tokens: 200 }) =>
  vi.fn(async () =>
    new Response(JSON.stringify({ content: [{ type: "text", text }], usage }), { status: 200 }),
  );

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key-not-real");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/intake", () => {
  it("returns 503 with a manual-form message when no API key is configured", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const res = await POST(req({ description: DESCRIPTION }));
    expect(res.status).toBe(503);
    expect((await res.json()).message).toMatch(/manual form/i);
  });

  it("extracts workloads from a valid model reply", async () => {
    vi.stubGlobal("fetch", upstream(goodModelText));
    const res = await POST(req({ description: DESCRIPTION }));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.workloads[0].monthlyRequests).toBe("40000");
    expect(json.workloads[0].inputTokens).toBe(""); // not invented
  });

  it("sends the key only in a server-side header and caps output tokens", async () => {
    const fetchMock = upstream(goodModelText);
    vi.stubGlobal("fetch", fetchMock);
    await POST(req({ description: DESCRIPTION }));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test-key-not-real");
    const body = JSON.parse(init.body as string);
    expect(body.max_tokens).toBeLessThanOrEqual(1000);
    expect(body.model).toBe("claude-haiku-5-5");
    expect(JSON.stringify(body)).not.toContain("test-key-not-real");
  });

  it("returns 502 with a friendly message when the model returns invalid JSON", async () => {
    vi.stubGlobal("fetch", upstream("I'm sorry, I can't do that."));
    const res = await POST(req({ description: DESCRIPTION }));
    expect(res.status).toBe(502);
    expect((await res.json()).message).toMatch(/manual form/i);
  });

  it("returns 502 when the model reply fails schema validation", async () => {
    vi.stubGlobal("fetch", upstream('{"workloads":[{"label":"x"}]}'));
    expect((await POST(req({ description: DESCRIPTION }))).status).toBe(502);
  });

  it("returns 502 when the upstream API errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    expect((await POST(req({ description: DESCRIPTION }))).status).toBe(502);
  });

  it("returns 504 on timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const e = new Error("aborted");
        e.name = "AbortError";
        throw e;
      }),
    );
    const res = await POST(req({ description: DESCRIPTION }));
    expect(res.status).toBe(504);
    expect((await res.json()).message).toMatch(/manual/i);
  });

  it("rejects too-short, too-long and malformed input without calling the AI", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await POST(req({ description: "hi" }))).status).toBe(400);
    expect((await POST(req({ description: "x".repeat(1001) }))).status).toBe(400);
    expect((await POST(req("not json"))).status).toBe(400);
    expect((await POST(req({}))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rate-limits repeated calls from one IP", async () => {
    vi.stubGlobal("fetch", upstream(goodModelText));
    const ip = "203.0.113.9";
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await POST(req({ description: DESCRIPTION }, ip))).status);
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });

  it("refuses to call the AI once the daily budget is exhausted", async () => {
    const fetchMock = upstream(goodModelText);
    vi.stubGlobal("fetch", fetchMock);
    const day = utcDay(Date.now());
    defaultStore.addSpend(day, DAILY_BUDGET_USD); // pretend the cap is already spent
    const res = await POST(req({ description: DESCRIPTION }));
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("budget_exhausted");
    expect(fetchMock).not.toHaveBeenCalled();
    defaultStore.addSpend(day, -DAILY_BUDGET_USD); // restore for other tests
  });
});
