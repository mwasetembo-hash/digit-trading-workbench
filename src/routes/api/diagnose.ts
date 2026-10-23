import { createFileRoute } from "@tanstack/react-router";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";

const RUN = "X-Lovable-AIG-Run-ID";

const INSTRUCTIONS = `You are a support engineer for a browser-based Deriv trading bot that connects with a Personal Access Token (pat_) + App ID: it lists Options accounts (demo and real) via REST at api.derivws.com/trading/v1/options/accounts, requests a one-time OTP WebSocket URL for the chosen account, then trades over that authenticated WebSocket.
Given the trader's error and logs, explain the most likely causes ranked by likelihood, then give concrete, safe step-by-step fixes.
Known causes: unregistered or mistyped App ID (new developers.deriv.com App IDs are alphanumeric, e.g. "34ARk...", and are sent as the Deriv-App-ID header to api.derivws.com), ad-blockers/privacy extensions or corporate/ISP firewalls blocking WebSockets, VPN or region blocks, Deriv maintenance, token missing Read/Trade scopes, expired/revoked token, demo vs real token mismatch.
Safety rules: never ask the user to paste their API token, never suggest disabling antivirus entirely or installing unknown software, recommend revoking any token that was shared publicly. Keep it concise, use short headings and bullet lists in plain markdown.`;

export const Route = createFileRoute("/api/diagnose")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as { report?: string } | null;
        const report = (body?.report ?? "").slice(0, 12000).trim();
        if (!report) return new Response("Please describe the error.", { status: 400 });

        // Provider chain: Lovable AI Gateway → direct OpenAI → xAI (OpenAI-compatible).
        let runId: string | undefined;
        const chain: { id: string; provider: ReturnType<typeof createOpenAI>; model: string }[] =
          [];
        const gatewayKey = process.env["LOVABLE_API_KEY"];
        if (gatewayKey) {
          const provider = createOpenAI({
            baseURL: "https://ai.gateway.lovable.dev/v1",
            apiKey: gatewayKey,
            headers: { "Lovable-API-Key": gatewayKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
            fetch: async (input, init) => {
              const res = await fetch(input, init);
              runId ??= res.headers.get(RUN) ?? undefined;
              if (!res.ok) {
                const msg = await res
                  .clone()
                  .text()
                  .catch(() => "");
                throw Object.assign(new Error(msg || `AI error ${res.status}`), {
                  status: res.status,
                });
              }
              return res;
            },
          });
          chain.push({ id: "gateway", provider, model: "openai/gpt-6-astra" });
        }
        const openaiKey = process.env["OPENAI_API_KEY"];
        if (openaiKey) {
          chain.push({
            id: "openai",
            provider: createOpenAI({ apiKey: openaiKey }),
            model: "gpt-4.1-mini",
          });
        }
        const xaiKey = process.env["XAI_API_KEY"];
        if (xaiKey) {
          chain.push({
            id: "xai",
            provider: createOpenAI({ baseURL: "https://api.x.ai/v1", apiKey: xaiKey }),
            model: "grok-4-fast",
          });
        }
        if (chain.length === 0) return new Response("AI is not configured.", { status: 500 });

        for (const entry of chain) {
          try {
            if (entry.id === "gateway") {
              const result = streamText({
                model: entry.provider.responses(entry.model),
                system: INSTRUCTIONS,
                messages: [{ role: "user", content: report }],
                abortSignal: request.signal,
                maxRetries: 0,
                providerOptions: {
                  openai: {
                    forceReasoning: true,
                    reasoningEffort: "low",
                    reasoningSummary: "auto",
                    store: false,
                    include: ["reasoning.encrypted_content"],
                  },
                },
                onError: ({ error }) => console.error(`diagnose error [${entry.id}]`, error),
              });
              const res = result.toTextStreamResponse({
                headers: { "Cache-Control": "no-cache, no-transform" },
              });
              if (runId) res.headers.set(RUN, runId);
              return res;
            }
            // Direct OpenAI / xAI: plain chat-completions streaming, no gateway extras.
            const result = streamText({
              model: entry.provider(entry.model),
              system: INSTRUCTIONS,
              messages: [{ role: "user", content: report }],
              abortSignal: request.signal,
              maxRetries: 0,
              onError: ({ error }) => console.error(`diagnose error [${entry.id}]`, error),
            });
            return result.toTextStreamResponse({
              headers: { "Cache-Control": "no-cache, no-transform" },
            });
          } catch (err) {
            console.error(`provider [${entry.id}] unavailable, trying next`, err);
          }
        }
        return new Response("All AI providers are unreachable right now.", { status: 502 });
      },
    },
  },
});
