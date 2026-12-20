import { ImageResponse } from "next/og";
import { formatMoney, formatPct } from "@/lib/engine";
import { getReport, type StoredReport } from "@/lib/reports";

export const alt = "Tokenwise LLM cost savings report";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BG = "#060a13";
const FG = "#e6ebf5";
const MUTED = "#9aa8c0";
const ACCENT = "#34d399";
const LINE = "rgba(148, 163, 184, 0.25)";

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <div
        style={{
          display: "flex",
          width: 44,
          height: 44,
          borderRadius: 12,
          background: "linear-gradient(135deg, #34d399, #8b5cf6)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <path d="M4 17 9.5 11l4 4L20 7" stroke="#04120d" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div style={{ display: "flex", marginLeft: 14, fontSize: 34, fontWeight: 700, color: FG }}>Tokenwise</div>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: 64,
        background: BG,
        backgroundImage: "radial-gradient(circle at 85% 0%, rgba(52, 211, 153, 0.18), rgba(6, 10, 19, 0) 55%)",
        color: FG,
      }}
    >
      {children}
    </div>
  );
}

function Fallback(message: string) {
  return (
    <Frame>
      <Brand />
      <div style={{ display: "flex", flex: 1, alignItems: "center", fontSize: 56, fontWeight: 700 }}>{message}</div>
      <div style={{ display: "flex", fontSize: 26, color: MUTED }}>Find out how much you overspend on LLM APIs</div>
    </Frame>
  );
}

function Card({ stored }: { stored: StoredReport }) {
  const t = stored.report.totals;
  return (
    <Frame>
      <Brand />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: 30, color: MUTED }}>Potential savings on LLM spend</div>
        <div style={{ display: "flex", alignItems: "baseline", marginTop: 8 }}>
          <div style={{ display: "flex", fontSize: 150, fontWeight: 800, color: ACCENT, letterSpacing: -4 }}>
            {formatMoney(t.monthlySavings)}
          </div>
          <div style={{ display: "flex", fontSize: 40, color: MUTED, marginLeft: 16 }}>/ month</div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: FG, marginTop: 4 }}>
          {formatPct(t.savingsPct)} less than today · {formatMoney(t.annualSavings)} a year
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "stretch" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            padding: "18px 26px",
            border: `1px solid ${LINE}`,
            borderRadius: 16,
          }}
        >
          <div style={{ display: "flex", fontSize: 22, color: MUTED }}>Spend today</div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{formatMoney(t.currentMonthly)}</div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            marginLeft: 20,
            padding: "18px 26px",
            border: `1px solid ${ACCENT}`,
            borderRadius: 16,
          }}
        >
          <div style={{ display: "flex", fontSize: 22, color: MUTED }}>Optimised spend</div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: ACCENT }}>
            {formatMoney(t.optimizedMonthly)}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            marginLeft: 20,
            padding: "18px 26px",
            border: `1px solid ${LINE}`,
            borderRadius: 16,
          }}
        >
          <div style={{ display: "flex", fontSize: 22, color: MUTED }}>From changes you make</div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{formatMoney(t.optimizationSavings)}</div>
        </div>
      </div>
    </Frame>
  );
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let stored: StoredReport | null = null;
  try {
    stored = await getReport(id);
  } catch {
    // Do not let crawlers cache a generic card against a valid report.
    return new ImageResponse(Fallback("Report unavailable"), {
      ...size,
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!stored) {
    return new ImageResponse(Fallback("Report not found"), { ...size, status: 404 });
  }
  return new ImageResponse(<Card stored={stored} />, size);
}