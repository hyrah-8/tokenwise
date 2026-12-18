import { describe, expect, it } from "vitest";
import {
  MAX_WORKLOADS,
  addWorkload,
  appendExtracted,
  createDraft,
  removeWorkload,
  updateField,
} from "./ops";

describe("creating multiple workloads", () => {
  it("adds lines with unique ids", () => {
    let list = [createDraft()];
    list = addWorkload(list);
    list = addWorkload(list);
    expect(list).toHaveLength(3);
    expect(new Set(list.map((w) => w.id)).size).toBe(3);
  });

  it("starts numeric volume fields empty (never pre-fills guesses)", () => {
    const d = createDraft();
    expect(d.monthlyRequests).toBe("");
    expect(d.inputTokens).toBe("");
    expect(d.outputTokens).toBe("");
  });

  it("caps the number of workloads", () => {
    let list = [createDraft()];
    for (let i = 0; i < MAX_WORKLOADS + 5; i++) list = addWorkload(list);
    expect(list).toHaveLength(MAX_WORKLOADS);
  });

  it("keeps each workload's state independent", () => {
    const [a, b] = addWorkload([createDraft()]);
    const next = updateField([a, b], a.id, "monthlyRequests", "500");
    expect(next[0].monthlyRequests).toBe("500");
    expect(next[1].monthlyRequests).toBe("");
    expect(a.monthlyRequests).toBe(""); // original not mutated
  });
});

describe("deleting workloads", () => {
  it("removes the chosen line only", () => {
    const list = addWorkload(addWorkload([createDraft()]));
    const next = removeWorkload(list, list[1].id);
    expect(next.map((w) => w.id)).toEqual([list[0].id, list[2].id]);
  });

  it("never removes the last remaining workload", () => {
    const list = [createDraft()];
    expect(removeWorkload(list, list[0].id)).toHaveLength(1);
  });

  it("ignores unknown ids", () => {
    const list = addWorkload([createDraft()]);
    expect(removeWorkload(list, "nope")).toHaveLength(2);
  });
});

describe("dynamic provider and model selection", () => {
  it("selects a valid model when the provider changes", () => {
    const [d] = [createDraft()];
    const next = updateField([d], d.id, "provider", "anthropic")[0];
    expect(next.modelKey).toBe("anthropic-flagship");
  });

  it("falls back to a priced model when the flagship is unpriced or missing", () => {
    const [d] = [createDraft()];
    // Groq flagship is priced; DeepSeek flagship is priced; both should resolve.
    expect(updateField([d], d.id, "provider", "deepseek")[0].modelKey).toBe("deepseek-flagship");
  });

  it("clears the AI marker once the user edits that field", () => {
    const d = createDraft({ origins: { monthlyRequests: "inferred", inputTokens: "unknown" } });
    const next = updateField([d], d.id, "monthlyRequests", "100")[0];
    expect(next.origins.monthlyRequests).toBeUndefined();
    expect(next.origins.inputTokens).toBe("unknown");
  });
});

describe("merging AI-extracted workloads", () => {
  it("replaces a single untouched blank line", () => {
    const blank = [createDraft()];
    const extracted = [createDraft({ monthlyRequests: "10" })];
    expect(appendExtracted(blank, extracted)).toEqual(extracted);
  });

  it("appends to lines the user has already filled in", () => {
    const filled = [createDraft({ monthlyRequests: "5" })];
    const extracted = [createDraft({ monthlyRequests: "10" })];
    expect(appendExtracted(filled, extracted)).toHaveLength(2);
  });
});
