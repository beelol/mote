import { createHash, randomInt } from "node:crypto";
import { constants } from "node:fs";
import { appendFile, mkdir, open, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { historySize, isPrivate, openHistory } from "./gemini-fixture-history.mjs";

const model = "gemini-3.5-flash-lite";
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const baseline = new URL("../../moted/tests/fixtures/matrix-result-replay.json", import.meta.url);
const defaultHistory = join(homedir(), ".cache", "mote", "gemini-fixtures");
const keyPath = join(homedir(), ".config", "mote", "gemini.env");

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

export async function captureFixtures({
  apiKey, loadApiKey, freeTierConfirmed, directory, useCache = false,
  historyDirectory = defaultHistory, request = fetch, selectIndex = randomInt,
}) {
  const requireLiveKey = async () => {
    if (freeTierConfirmed !== true) {
      throw new Error("Set GEMINI_API_KEY from a Free project and pass --free-tier-confirmed.");
    }
    apiKey = apiKey?.trim() || (await loadApiKey?.())?.trim();
    if (!apiKey) throw new Error("Set GEMINI_API_KEY or save it in ~/.config/mote/gemini.env.");
    return apiKey;
  };

  if (!useCache) await requireLiveKey();
  const cases = JSON.parse(await readFile(baseline, "utf8"));
  const readOnly = useCache && freeTierConfirmed !== true;
  const history = await openHistory(historyDirectory, { readOnly }).catch((error) => {
    if (readOnly && error.code === "ENOENT") {
      throw new Error("No fixture history yet. Warm it with --cache --free-tier-confirmed.");
    }
    throw error;
  });
  try {
    const prepared = cases.filter((entry) => entry.decisions.length === 1).map((entry) => {
      const expected = entry.decisions[0];
      const body = JSON.stringify(fixturePayload(entry));
      const key = createHash("sha256").update(JSON.stringify([endpoint, body, expected])).digest("hex");
      return { entry, expected, body, key, samples: useCache ? history.recent(key) : [] };
    });
    if (prepared.some(({ samples }) => samples.length < historySize)) await requireLiveKey();

    await mkdir(directory, { mode: 0o700 });
    const ledger = join(directory, "model-calls.jsonl");
    for (const { entry, expected, body, key, samples } of prepared) {
      const started = Date.now();
      const common = {
        fixture: entry.name, provider: "gemini", model, started_at: new Date(started).toISOString(),
      };
      if (samples.length === historySize) {
        const index = selectIndex(samples.length);
        const decision = validateDecision(samples[index], expected);
        entry.decisions = [decision];
        await appendLedger(ledger, { ...common, status: "replayed", sample: index + 1 });
      } else {
        const decision = await captureDecision({ request, apiKey, body, expected, ledger, common, started });
        history.record(key, decision);
        entry.decisions = [decision];
      }
    }

    const replay = join(directory, "matrix-result-gemini.json");
    const pending = join(directory, ".matrix-result-gemini.json.tmp");
    await writeFile(pending, JSON.stringify(cases, null, 2) + "\n", { mode: 0o600, flag: "wx", flush: true });
    await rename(pending, replay);
    return replay;
  } finally {
    history.close();
  }
}

function fixturePayload(entry) {
  return {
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
}

async function captureDecision({ request, apiKey, body, expected, ledger, common, started }) {
  await appendLedger(ledger, { ...common, status: "started" });
  let status = "transport_error";
  let usage = null;
  try {
    const response = await request(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body,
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
    const decision = readDecision(result, expected);
    status = "captured";
    return decision;
  } catch {
    throw new Error(`Gemini fixture ${common.fixture} failed (${status}). See the metadata-only ledger.`);
  } finally {
    await appendLedger(ledger, { ...common, status, usage, latency_ms: Date.now() - started });
  }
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
  return validateDecision(decision, expected);
}

function validateDecision(decision, expected) {
  if (decision?.kind !== expected.kind) throw new Error("Unexpected decision");
  if (decision.kind === "none" && Object.keys(decision).length === 1) return { kind: "none" };
  if (decision.kind === "matrix" && Object.keys(decision).length === 2 &&
      typeof decision.source === "string" && normalizeSource(decision.source) === expected.source) {
    return { kind: "matrix", source: decision.source };
  }
  throw new Error("Unexpected fixture source");
}

async function configuredApiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY;
  const file = await open(keyPath, constants.O_RDONLY | constants.O_NOFOLLOW).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (!file) return undefined;
  try {
    const metadata = await file.stat();
    if (!metadata.isFile() || !isPrivate(metadata) || metadata.size > 8192) {
      throw new Error("Use an owner-only ~/.config/mote/gemini.env file.");
    }
    return parseEnv(await file.readFile("utf8")).GEMINI_API_KEY;
  } finally {
    await file.close();
  }
}

function normalizeSource(source) {
  // Preserve literals. Only spacing outside literals may vary from the synthetic reference.
  return source.split(/("(?:[^"\\\r\n]|\\.)*")/u)
    .map((part, index) => index % 2 ? part : part.replace(/[{}]/g, " $& ").replace(/[ \t\r\n]+/g, " "))
    .join("").trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        cache: { type: "boolean" },
        "free-tier-confirmed": { type: "boolean" },
        "history-dir": { type: "string" },
      },
    });
    const [directory] = positionals;
    if (positionals.length !== 1 || !directory || values["history-dir"] === "") {
      throw new Error("Usage: node matrix/tools/capture-gemini-fixtures.mjs [--cache] [--free-tier-confirmed] [--history-dir PATH] NEW_DIRECTORY");
    }
    const replay = await captureFixtures({
      loadApiKey: configuredApiKey,
      freeTierConfirmed: values["free-tier-confirmed"],
      useCache: values.cache,
      historyDirectory: values["history-dir"],
      directory,
    });
    console.log(replay);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
