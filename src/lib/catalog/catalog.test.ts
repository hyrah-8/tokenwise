import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MODELS, PROVIDERS, PROVIDER_IDS, TIERS, modelsForProvider } from "./index";

describe("model catalogue", () => {
  it("covers all six providers with all three tiers", () => {
    expect(PROVIDERS).toHaveLength(6);
    for (const provider of PROVIDER_IDS) {
      const tiers = modelsForProvider(provider).map((m) => m.tier);
      expect(tiers).toEqual([...TIERS]);
    }
  });

  it("has unique keys", () => {
    expect(new Set(MODELS.map((m) => m.key)).size).toBe(MODELS.length);
  });

  it("gives every model an official https source and a checked date", () => {
    for (const m of MODELS) {
      expect(m.sourceUrl).toMatch(/^https:\/\//);
      expect(m.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("has sane prices wherever pricing exists", () => {
    for (const m of MODELS) {
      if (!m.pricing) continue;
      const p = m.pricing;
      expect(p.inputPerM).toBeGreaterThan(0);
      expect(p.outputPerM).toBeGreaterThan(0);
      for (const v of [p.cacheReadPerM, p.cacheWritePerM, p.batchInputPerM, p.batchOutputPerM, p.batchCacheReadPerM]) {
        if (v !== null) expect(v).toBeGreaterThanOrEqual(0);
      }
      if (p.cacheReadPerM !== null) expect(p.cacheReadPerM).toBeLessThan(p.inputPerM);
      if (p.batchInputPerM !== null) expect(p.batchInputPerM).toBeLessThanOrEqual(p.inputPerM);
    }
  });

  it("represents missing prices as unavailable (null), never zero", () => {
    const unpriced = MODELS.filter((m) => m.pricing === null).map((m) => m.key);
    expect(unpriced).toEqual(expect.arrayContaining(["groq-mid", "deepseek-mid"]));
    for (const m of MODELS) {
      if (m.pricing) expect(m.pricing.inputPerM).not.toBe(0);
    }
  });

  it("explains every unpriced model and every unverified model ID", () => {
    for (const m of MODELS) {
      if (m.pricing === null || m.apiModelId === null) expect(m.notes.length).toBeGreaterThan(0);
    }
  });

  it("lists every source URL in PRICING_SOURCES.md", () => {
    const doc = readFileSync(path.resolve(__dirname, "../../../PRICING_SOURCES.md"), "utf8");
    for (const url of new Set(MODELS.map((m) => m.sourceUrl))) {
      expect(doc).toContain(url);
    }
  });
});
