import { describe, expect, it } from "vitest";
import { analyzeWorkloads } from "@/lib/engine";
import type { Workload } from "@/lib/workload/types";
import { getMeterlineContactUrl } from "../contact";
import { EmailConfigError, buildReportEmail, escapeHtml, resolveSiteUrl } from "./report-email";

const base: Workload = {
  id: "w1",
  provider: "anthropic",
  modelKey: "anthropic-flagship",
  monthlyRequests: 100_000,
  inputTokens: 1000,
  outputTokens: 500,
  taskType: "chat",
  quality: "good_enough",
  repeatedPrefixPct: 0,
  batchEligiblePct: 0,
};
const ID = "11111111-1111-4111-8111-111111111111";
const opts = { siteUrl: "https://tokenwise.example", contactUrl: null };

describe("escapeHtml", () => {
  it("escapes markup characters", () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;",
    );
  });
});

describe("buildReportEmail", () => {
  it("escapes the company name in the HTML and never emits it as markup", () => {
    const m = buildReportEmail(
      { to: "a@b.co", company: `<img src=x onerror=alert(1)>`, reportId: ID, report: analyzeWorkloads([base]) },
      opts,
    );
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain("&lt;img");
  });

  it("includes the four headline numbers, the public link and the disclaimer", () => {
    const m = buildReportEmail({ to: "a@b.co", company: null, reportId: ID, report: analyzeWorkloads([base]) }, opts);
    for (const label of ["Spend today", "Optimised spend", "Monthly savings", "Annual savings"]) {
      expect(m.html).toContain(label);
      expect(m.text).toContain(label);
    }
    expect(m.html).toContain(`https://tokenwise.example/r/${ID}`);
    expect(m.text).toMatch(/estimates/i);
  });

  it("shows the Meterline invitation only for high savings and only with a configured link", () => {
    const report = analyzeWorkloads([base]);
    expect(report.totals.band).toBe("high");
    const withLink = buildReportEmail(
      { to: "a@b.co", company: null, reportId: ID, report },
      { siteUrl: opts.siteUrl, contactUrl: "https://meterline.example/talk" },
    );
    expect(withLink.html).toContain("https://meterline.example/talk");
    expect(buildReportEmail({ to: "a@b.co", company: null, reportId: ID, report }, opts).html).not.toMatch(/Talk to Meterline/);

    const low = analyzeWorkloads([{ ...base, modelKey: "anthropic-small", quality: "cheapest", monthlyRequests: 100 }]);
    expect(low.totals.band).not.toBe("high");
    expect(
      buildReportEmail(
        { to: "a@b.co", company: null, reportId: ID, report: low },
        { siteUrl: opts.siteUrl, contactUrl: "https://meterline.example/talk" },
      ).html,
    ).not.toMatch(/Talk to Meterline/);
  });

  it("says so honestly when the setup is already efficient", () => {
    const report = analyzeWorkloads([{ ...base, quality: "frontier" }]);
    expect(report.totals.efficient).toBe(true);
    const m = buildReportEmail({ to: "a@b.co", company: null, reportId: ID, report }, opts);
    expect(m.text).toMatch(/already running efficiently/i);
  });
});

describe("resolveSiteUrl", () => {
  it("returns the origin and rejects bad values", () => {
    expect(resolveSiteUrl("https://tokenwise.example/anything", "production")).toBe("https://tokenwise.example");
    expect(() => resolveSiteUrl("javascript:alert(1)", "production")).toThrow(EmailConfigError);
    expect(() => resolveSiteUrl("not a url", "production")).toThrow(EmailConfigError);
  });
  it("falls back to localhost only outside production", () => {
    expect(resolveSiteUrl(undefined, "development")).toBe("http://localhost:3000");
    expect(() => resolveSiteUrl(undefined, "production")).toThrow(EmailConfigError);
  });
});

describe("getMeterlineContactUrl", () => {
  it("accepts https and mailto only, and returns null when unset", () => {
    expect(getMeterlineContactUrl("https://meterline.example/book")).toBe("https://meterline.example/book");
    expect(getMeterlineContactUrl("mailto:hello@meterline.example")).toBe("mailto:hello@meterline.example");
    for (const bad of [undefined, "", "  ", "javascript:alert(1)", "data:text/html,x", "http://insecure.example", "nonsense"]) {
      expect(getMeterlineContactUrl(bad), String(bad)).toBeNull();
    }
  });
});
