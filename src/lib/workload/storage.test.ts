import { describe, expect, it } from "vitest";
import { createDraft } from "./ops";
import {
  STORAGE_KEY,
  clearState,
  loadState,
  saveState,
  type KeyValueStore,
} from "./storage";

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

describe("form persistence", () => {
  it("restores exactly what was saved, including AI markers and description", () => {
    const store = memoryStore();
    const drafts = [
      createDraft({ monthlyRequests: "40000", origins: { inputTokens: "inferred" } }),
      createDraft({ provider: "anthropic", modelKey: "anthropic-small" }),
    ];
    expect(saveState(store, { workloads: drafts, description: "my text" })).toBe(true);

    const loaded = loadState(store);
    expect(loaded?.workloads).toEqual(drafts);
    expect(loaded?.description).toBe("my text");
  });

  it("returns null when nothing is saved", () => {
    expect(loadState(memoryStore())).toBeNull();
  });

  it("recovers from corrupt JSON and clears it", () => {
    const store = memoryStore({ [STORAGE_KEY]: "{not json" });
    expect(loadState(store)).toBeNull();
    expect(store.data[STORAGE_KEY]).toBeUndefined();
  });

  it("rejects outdated or malformed payloads", () => {
    const old = memoryStore({
      [STORAGE_KEY]: JSON.stringify({ version: 0, workloads: [], description: "" }),
    });
    expect(loadState(old)).toBeNull();

    const wrongShape = memoryStore({
      [STORAGE_KEY]: JSON.stringify({
        version: 1,
        workloads: [{ id: "x", provider: "not-a-provider" }],
      }),
    });
    expect(loadState(wrongShape)).toBeNull();
  });

  it("repairs a stale model key instead of failing", () => {
    const store = memoryStore();
    const d = createDraft({ provider: "openai", modelKey: "openai-flagship" });
    saveState(store, { workloads: [{ ...d, modelKey: "removed-model" }], description: "" });
    expect(loadState(store)?.workloads[0].modelKey).toBe("openai-flagship");
  });

  it("does not throw when storage is unavailable or full", () => {
    const throwing: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadState(throwing)).toBeNull();
    expect(saveState(throwing, { workloads: [createDraft()], description: "" })).toBe(false);
    expect(() => clearState(throwing)).not.toThrow();
    expect(loadState(null)).toBeNull();
    expect(saveState(null, { workloads: [createDraft()], description: "" })).toBe(false);
  });

  it("reset clears saved data", () => {
    const store = memoryStore();
    saveState(store, { workloads: [createDraft()], description: "" });
    clearState(store);
    expect(loadState(store)).toBeNull();
  });

  it("never stores anything resembling an API key", () => {
    const store = memoryStore();
    saveState(store, { workloads: [createDraft()], description: "" });
    expect(store.data[STORAGE_KEY]).not.toMatch(/api[_-]?key|sk-/i);
  });
});
