import { describe, expect, it } from "vitest";
import { createDraft } from "./ops";
import { validateAll, validateDraft } from "./validate";
import type { WorkloadDraft } from "./types";

const valid = (over: Partial<WorkloadDraft> = {}): WorkloadDraft =>
  createDraft({
    id: "w1",
    monthlyRequests: "40000",
    inputTokens: "1500",
    outputTokens: "300",
    ...over,
  });

const errorsOf = (d: WorkloadDraft) => {
  const r = validateDraft(d);
  return r.ok ? {} : r.errors;
};

describe("workload validation", () => {
  it("accepts a complete, valid workload and returns numbers", () => {
    const r = validateDraft(valid({ repeatedPrefixPct: "60", batchEligiblePct: "25" }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.workload.monthlyRequests).toBe(40000);
      expect(r.workload.repeatedPrefixPct).toBe(60);
      expect(r.workload.provider).toBe("openai");
    }
  });

  it("requires every numeric field", () => {
    const e = errorsOf(valid({ monthlyRequests: "", inputTokens: " ", outputTokens: "" }));
    expect(e.monthlyRequests).toBe("This field is required.");
    expect(e.inputTokens).toBe("This field is required.");
    expect(e.outputTokens).toBe("This field is required.");
  });

  it("requires provider, task type and quality choices", () => {
    const e = errorsOf(valid({ provider: "", modelKey: "", taskType: "", quality: "" }));
    expect(e.provider).toBeDefined();
    expect(e.taskType).toBeDefined();
    expect(e.quality).toBeDefined();
  });
});

describe("invalid numerical values", () => {
  it.each([
    ["negative", "-5"],
    ["zero", "0"],
    ["non-numeric text", "abc"],
    ["decimal", "12.5"],
    ["infinity", "Infinity"],
    ["absurdly large", "99999999999999"],
  ])("rejects %s monthly requests", (_label, value) => {
    expect(errorsOf(valid({ monthlyRequests: value })).monthlyRequests).toBeDefined();
  });

  it("rejects negative and non-numeric token counts", () => {
    expect(errorsOf(valid({ inputTokens: "-1" })).inputTokens).toBeDefined();
    expect(errorsOf(valid({ outputTokens: "lots" })).outputTokens).toBeDefined();
  });

  it("gives a helpful message for negatives", () => {
    expect(errorsOf(valid({ monthlyRequests: "-5" })).monthlyRequests).toMatch(/at least 1/);
  });
});

describe("percentage boundaries", () => {
  it("accepts exactly 0 and exactly 100", () => {
    expect(validateDraft(valid({ repeatedPrefixPct: "0", batchEligiblePct: "100" })).ok).toBe(true);
    expect(validateDraft(valid({ repeatedPrefixPct: "100", batchEligiblePct: "0" })).ok).toBe(true);
  });

  it("accepts fractional percentages inside the range", () => {
    expect(validateDraft(valid({ repeatedPrefixPct: "33.5" })).ok).toBe(true);
  });

  it.each(["-0.1", "-1", "100.1", "101", "1000"])("rejects %s", (value) => {
    expect(errorsOf(valid({ repeatedPrefixPct: value })).repeatedPrefixPct).toBeDefined();
    expect(errorsOf(valid({ batchEligiblePct: value })).batchEligiblePct).toBeDefined();
  });
});

describe("model rules", () => {
  it("rejects a model that belongs to another provider", () => {
    expect(errorsOf(valid({ provider: "openai", modelKey: "anthropic-mid" })).modelKey).toMatch(
      /belongs to this provider/,
    );
  });

  it("rejects a model whose official pricing is unavailable", () => {
    expect(errorsOf(valid({ provider: "groq", modelKey: "groq-mid" })).modelKey).toMatch(
      /pricing .* unavailable/i,
    );
    expect(errorsOf(valid({ provider: "deepseek", modelKey: "deepseek-mid" })).modelKey).toBeDefined();
  });

  it("rejects an unknown model key", () => {
    expect(errorsOf(valid({ modelKey: "does-not-exist" })).modelKey).toBeDefined();
  });
});

describe("validating a list of workloads", () => {
  it("is valid only when every line is valid", () => {
    const ok = validateAll([valid({ id: "a" }), valid({ id: "b" })]);
    expect(ok.valid).toBe(true);
    expect(ok.workloads).toHaveLength(2);

    const bad = validateAll([valid({ id: "a" }), valid({ id: "b", monthlyRequests: "-1" })]);
    expect(bad.valid).toBe(false);
    expect(Object.keys(bad.errorsById)).toEqual(["b"]);
    expect(bad.workloads).toEqual([]);
  });

  it("is not valid for an empty list", () => {
    expect(validateAll([]).valid).toBe(false);
  });
});
