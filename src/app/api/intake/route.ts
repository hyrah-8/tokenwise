import { NextResponse } from "next/server";
import { z } from "zod";
import { getModel } from "@/lib/catalog/index";
import {
  INTAKE_MODEL_KEY,
  MAX_OUTPUT_TOKENS,
  checkAndReserve,
  costUsd,
  settle,
} from "@/lib/intake/guard";
import { parseIntakeText } from "@/lib/intake/parse";
import { INTAKE_SYSTEM_PROMPT, buildUserMessage } from "@/lib/intake/prompt";
import {
  MAX_DESCRIPTION_CHARS,
  MIN_DESCRIPTION_CHARS,
} from "@/lib/intake/schema";

const TIMEOUT_MS = 15_000;

const bodySchema = z.object({
  description: z
    .string()
    .trim()
    .min(MIN_DESCRIPTION_CHARS, "Please describe your workload in a bit more detail.")
    .max(MAX_DESCRIPTION_CHARS, `Please keep it under ${MAX_DESCRIPTION_CHARS} characters.`),
});

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return fail(
      503,
      "ai_unavailable",
      "AI intake is not available right now. Use the manual form below, it works the same.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "bad_request", "That request could not be read.");
  }
  const input = bodySchema.safeParse(body);
  if (!input.success) {
    return fail(400, "invalid_input", input.error.issues[0]?.message ?? "Invalid input.");
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const decision = checkAndReserve(ip);
  if (!decision.allowed) {
    return decision.reason === "rate_limited"
      ? fail(429, "rate_limited", "Too many requests. Please wait a few minutes or use the manual form.")
      : fail(
          503,
          "budget_exhausted",
          "AI intake has reached its daily limit. The manual form still works and gives identical results.",
        );
  }

  const model = getModel(INTAKE_MODEL_KEY)?.apiModelId;
  if (!model) {
    settle(decision.reserved, 0);
    return fail(503, "ai_unavailable", "AI intake is not configured. Use the manual form.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        temperature: 0,
        system: INTAKE_SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserMessage(input.data.description) }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      settle(decision.reserved, 0);
      return fail(502, "upstream_error", "The AI service returned an error. Use the manual form, or try again shortly.");
    }

    const data = (await res.json()) as {
      content?: { type: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const usage = data.usage;
    settle(
      decision.reserved,
      usage?.input_tokens !== undefined && usage?.output_tokens !== undefined
        ? costUsd(usage.input_tokens, usage.output_tokens)
        : null,
    );

    const text = data.content?.find((c) => c.type === "text")?.text ?? "";
    const parsed = parseIntakeText(text);
    if (!parsed.ok) {
      return fail(502, parsed.reason, parsed.message);
    }
    return NextResponse.json({ ok: true, workloads: parsed.workloads, labels: parsed.labels });
  } catch (err) {
    settle(decision.reserved, null); // keep the worst-case charge when unsure
    const timedOut = err instanceof Error && err.name === "AbortError";
    return timedOut
      ? fail(504, "timeout", "The AI took too long to respond. Your form is unchanged, so you can fill it in manually.")
      : fail(502, "upstream_error", "We couldn't reach the AI service. Use the manual form, or try again shortly.");
  } finally {
    clearTimeout(timer);
  }
}
