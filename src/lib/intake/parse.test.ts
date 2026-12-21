import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractWorkloads, interpretResponse } from "./client";
import { parseIntakeText } from "./parse";
import { INTAKE_SYSTEM_PROMPT } from "./prompt";
import { validateDraft } from "@/lib/workload/validate";

const f = (value: unknown, source: "stated" | "inferred" | "unknown" = "stated") => ({
  value,
  source,
});

const item = (over: Record<string, unknown> = {}) => ({
  label: "Support chatbot",
  provider: f(null, "unknown"),
  tier: f("flagship", "inferred"),
  monthlyRequests: f(40000),
  inputTokens: f(null, "unknown"),
  outputTokens: f(null, "unknown"),
  taskType: f("chat", "inferred"),
  quality: f(null, "unknown"),
  repeatedPrefixPct: f(null, "unknown"),
  batchEligiblePct: f(0, "inferred"),
  ...over,
});

const json = (...items: unknown[]) => JSON.stringify({ workloads: items });

describe("AI JSON validation", () => {
  it("accepts well-formed output and builds form drafts", () => {
    const r = parseIntakeText(json(item()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.workloads).toHaveLength(1);
    expect(r.workloads[0].monthlyRequests).toBe("40000");
  });

  it("tolerates code fences and surrounding chatter", () => {
    const r = parseIntakeText("Here you go:\n```json\n" + json(item()) + "\n```\nDone.");
    expect(r.ok).toBe(true);
  });

  it("extracts several workloads", () => {
    const r = parseIntakeText(json(item(), item({ monthlyRequests: f(6000000, "inferred") })));
    expect(r.ok && r.workloads).toHaveLength(2);
  });

  it.each([
    ["negative request count", item({ monthlyRequests: f(-5) })],
    ["percentage above 100", item({ repeatedPrefixPct: f(150) })],
    ["unknown provider", item({ provider: f("skynet") })],
    ["unknown task type", item({ taskType: f("poetry") })],
    ["fractional tokens", item({ inputTokens: f(10.5) })],
    ["missing field", (() => { const x = item(); delete (x as Record<string, unknown>).quality; return x; })()],
    ["bad source value", item({ monthlyRequests: { value: 1, source: "guessed" } })],
  ])("rejects %s", (_label, bad) => {
    const r = parseIntakeText(json(bad));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("invalid_shape");
  });
});

describe("never silently inventing values", () => {
  it("leaves unknown numbers blank and marks them", () => {
    const r = parseIntakeText(json(item()));
    if (!r.ok) throw new Error("expected ok");
    const d = r.workloads[0];
    expect(d.inputTokens).toBe("");
    expect(d.outputTokens).toBe("");
    expect(d.origins.inputTokens).toBe("unknown");
    expect(d.origins.outputTokens).toBe("unknown");
    // ...so the form cannot be analysed until the user supplies them.
    const v = validateDraft(d);
    expect(v.ok).toBe(false);
  });

  it("marks inferred values for review and leaves stated ones unmarked", () => {
    const r = parseIntakeText(json(item({ monthlyRequests: f(6000000, "inferred") })));
    if (!r.ok) throw new Error("expected ok");
    expect(r.workloads[0].origins.monthlyRequests).toBe("inferred");
    const r2 = parseIntakeText(json(item()));
    if (!r2.ok) throw new Error("expected ok");
    expect(r2.workloads[0].origins.monthlyRequests).toBeUndefined();
  });

  it("defaults unknown percentages to a conservative 0 and flags them", () => {
    const r = parseIntakeText(json(item()));
    if (!r.ok) throw new Error("expected ok");
    expect(r.workloads[0].repeatedPrefixPct).toBe("0");
    expect(r.workloads[0].origins.repeatedPrefixPct).toBe("unknown");
  });

  it("does not pick a model when no provider was named", () => {
    const r = parseIntakeText(json(item()));
    if (!r.ok) throw new Error("expected ok");
    expect(r.workloads[0].provider).toBe("");
    expect(r.workloads[0].modelKey).toBe("");
    expect(r.workloads[0].origins.provider).toBe("unknown");
  });

  it("maps a named provider plus tier onto the catalogue", () => {
    const r = parseIntakeText(
      json(item({ provider: f("anthropic"), tier: f("small", "stated") })),
    );
    if (!r.ok) throw new Error("expected ok");
    expect(r.workloads[0].modelKey).toBe("anthropic-small");
  });

  it("falls back to a priced model when the requested tier is unpriced", () => {
    const r = parseIntakeText(json(item({ provider: f("groq"), tier: f("mid", "stated") })));
    if (!r.ok) throw new Error("expected ok");
    expect(r.workloads[0].modelKey).toBe("groq-flagship");
    expect(r.workloads[0].origins.modelKey).toBe("inferred");
  });
});

describe("invalid AI response fallback", () => {
  it("reports invalid JSON with a friendly message", () => {
    const r = parseIntakeText("sorry, I cannot help with that");
    expect(r).toMatchObject({ ok: false, reason: "invalid_json" });
    if (!r.ok) expect(r.message).toMatch(/manual form/i);
  });

  it("reports truncated JSON", () => {
    expect(parseIntakeText('{"workloads":[{"label":"x"')).toMatchObject({ ok: false });
  });

  it("reports an empty workload list", () => {
    expect(parseIntakeText('{"workloads":[]}')).toMatchObject({ ok: false, reason: "empty" });
  });

  it("turns server errors into a message and keeps the form untouched", () => {
    const r = interpretResponse(503, { ok: false, code: "budget_exhausted", message: "Daily limit reached." });
    expect(r).toEqual({ ok: false, message: "Daily limit reached." });
  });

  it("uses a generic message for unexpected server output", () => {
    expect(interpretResponse(500, "<html>oops</html>")).toMatchObject({ ok: false });
    expect(interpretResponse(200, { ok: true, workloads: "nope" })).toMatchObject({ ok: false });
  });

  it("never throws when the network fails or the body is not JSON", async () => {
    const down = (() => Promise.reject(new Error("offline"))) as unknown as typeof fetch;
    expect(await extractWorkloads("some long enough description text", down)).toMatchObject({ ok: false });

    const html = (async () => new Response("<html>", { status: 502 })) as unknown as typeof fetch;
    expect(await extractWorkloads("some long enough description text", html)).toMatchObject({ ok: false });
  });

  it("accepts a good server response", async () => {
    const parsed = parseIntakeText(json(item()));
    if (!parsed.ok) throw new Error("expected ok");
    const good = (async () =>
      new Response(JSON.stringify({ ok: true, workloads: parsed.workloads, labels: ["x"] }), {
        status: 200,
      })) as unknown as typeof fetch;
    const r = await extractWorkloads("some long enough description text", good);
    expect(r.ok && r.workloads).toHaveLength(1);
  });
});

describe("PROMPTS.md", () => {
  it("contains the exact system prompt used in code", () => {
    const doc = readFileSync(
      path.resolve(__dirname, "../../../PROMPTS.md"),
      "utf8"
    )
      .replace(/\r\n/g, "\n")
      .replace(/^ /gm, "");

   const normalize = (text: string) =>
  text.replace(/\r\n/g, "\n").replace(/^[ \t]+/gm, "");

expect(normalize(doc)).toContain(normalize(INTAKE_SYSTEM_PROMPT));
  });
});
