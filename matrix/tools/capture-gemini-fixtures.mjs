import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const model = "gemini-3.5-flash-lite";
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const baseline = new URL("../../moted/tests/fixtures/matrix-result-replay.json", import.meta.url);

const decisionSchema = {
  anyOf: [
    {
      type: "object",
      properties: { kind: { type: "string", enum: ["matrix"] }, source: { type: "string" } },
      required: ["kind", "source"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: { kind: { type: "string", enum: ["none"] } },
      required: ["kind"],
      additionalProperties: false,
    },
  ],
};

export async function captureFixtures({ apiKey, freeTierConfirmed, directory, request = fetch }) {
  if (!apiKey?.trim() || freeTierConfirmed !== true) {
    throw new Error("Set GEMINI_API_KEY from a Free project and pass --free-tier-confirmed.");
  }
  const cases = JSON.parse(await readFile(baseline, "utf8"));
  await mkdir(directory, { mode: 0o700 });
  const ledger = join(directory, "model-calls.jsonl");

  for (const entry of cases) {
    if (entry.decisions.length !== 1) continue;

    const fixture = entry.name;
    const started = Date.now();
    const payload = {
      systemInstruction: {
        parts: [{
          text: [
            "Choose whether a request needs a Matrix UI or only its completed prose.",
            "Use kind none for an explanation. For a result list, use kind matrix and source.",
            'List example: screen { text "Example" list from host.items { item { text .label } } }',
            "Use the supplied title for the heading. Rows are bound from host.items.",
            "Return the JSON object only.",
          ].join("\n"),
        }],
      },
      contents: [{
        role: "user",
        parts: [{ text: JSON.stringify({ request: entry.request, prose: entry.prose, title: entry.heading }) }],
      }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: decisionSchema,
        maxOutputTokens: 512,
        thinkingConfig: { thinkingLevel: "MINIMAL" },
      },
    };

    const common = { fixture, provider: "gemini", model, started_at: new Date(started).toISOString() };
    await appendLedger(ledger, { ...common, status: "started" });
    let status = "transport_error";
    let usage = null;
    try {
      const response = await request(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(payload),
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
      status = `http_${response.status}`;
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error();
      }
      status = "rejected";
      const result = await response.json();
      usage = readUsage(result.usageMetadata);
      entry.decisions = [readDecision(result, entry.decisions[0])];
      status = "captured";
    } catch {
      throw new Error(`Gemini fixture ${fixture} failed (${status}). See the metadata-only ledger.`);
    } finally {
      await appendLedger(ledger, { ...common, status, usage, latency_ms: Date.now() - started });
    }
  }

  const replay = join(directory, "matrix-result-gemini.json");
  await writeFile(replay, JSON.stringify(cases, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  return replay;
}

function appendLedger(path, record) {
  return appendFile(path, JSON.stringify(record) + "\n", { mode: 0o600, flush: true });
}

function readUsage(usage) {
  const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
  return {
    input_tokens: count(usage?.promptTokenCount),
    output_tokens: count(usage?.candidatesTokenCount),
    thinking_tokens: count(usage?.thoughtsTokenCount),
  };
}

function readDecision(result, expected) {
  const candidate = result.candidates?.[0];
  const parts = candidate?.content?.parts?.filter((part) => !part.thought);
  if (result.candidates?.length !== 1 || candidate?.finishReason !== "STOP" ||
      parts?.length !== 1 || typeof parts[0].text !== "string" || parts[0].text.length > 4096) {
    throw new Error("Incomplete decision");
  }
  const raw = parts[0].text;
  const decision = JSON.parse(raw);
  // A round trip catches duplicate keys that JSON.parse would otherwise discard.
  const compact = raw.split(/("(?:[^"\\\r\n]|\\.)*")/u)
    .map((part, index) => index % 2 ? part : part.replace(/[ \t\r\n]+/g, ""))
    .join("");
  if (compact !== JSON.stringify(decision)) throw new Error("Noncanonical decision");
  if (decision?.kind !== expected.kind) throw new Error("Unexpected decision");
  if (decision.kind === "none" && Object.keys(decision).length === 1) return { kind: "none" };
  if (decision.kind === "matrix" && Object.keys(decision).length === 2 &&
      typeof decision.source === "string" && normalizeSource(decision.source) === expected.source) {
    return { kind: "matrix", source: decision.source };
  }
  throw new Error("Unexpected fixture source");
}

function normalizeSource(source) {
  // Preserve literals. Only spacing outside literals may vary from the synthetic reference.
  return source.split(/("(?:[^"\\\r\n]|\\.)*")/u)
    .map((part, index) => index % 2 ? part : part.replace(/[{}]/g, " $& ").replace(/[ \t\r\n]+/g, " "))
    .join("").trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [confirmation, directory] = process.argv.slice(2);
  if (confirmation !== "--free-tier-confirmed" || !directory || process.argv.length !== 4) {
    console.error("Usage: node matrix/tools/capture-gemini-fixtures.mjs --free-tier-confirmed NEW_DIRECTORY");
    process.exitCode = 2;
  } else {
    try {
      const replay = await captureFixtures({
        apiKey: process.env.GEMINI_API_KEY,
        freeTierConfirmed: true,
        directory,
      });
      console.log(replay);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
