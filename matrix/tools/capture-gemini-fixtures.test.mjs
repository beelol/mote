import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { captureFixtures } from "./capture-gemini-fixtures.mjs";

const apiKey = "synthetic-test-key";

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "mote-gemini-capture-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, directory: join(root, "capture"), apiKey, freeTierConfirmed: true };
}

function candidate(decision) {
  return Response.json({
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(decision) }] } }],
    usageMetadata: { promptTokenCount: 42, candidatesTokenCount: 18 },
  });
}

test("captures three synthetic Gemini decisions and preserves the authored negative case", async (t) => {
  const options = await setup(t);
  const sent = [];
  const replayFile = await captureFixtures({
    ...options,
    request: async (url, args) => {
      assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
      assert.equal(args.headers["x-goog-api-key"], apiKey);
      assert.equal(args.redirect, "error");
      const payload = JSON.parse(args.body);
      const input = JSON.parse(payload.contents[0].parts[0].text);
      assert.equal(payload.tools, undefined);
      assert.equal(payload.generationConfig.responseMimeType, "application/json");
      assert.ok(payload.generationConfig.maxOutputTokens <= 512);
      assert.equal(input.rows, undefined);
      sent.push(input.request);
      return candidate(input.title === null ? { kind: "none" } : {
        kind: "matrix",
        source: `screen {\n  text "${input.title}"\n  list from host.items { item { text .label } }\n}`,
      });
    },
  });
  assert.equal(new Set(sent).size, 3);
  const replay = JSON.parse(await readFile(replayFile, "utf8"));
  assert.equal(replay.length, 4);
  assert.ok(replay[0].decisions[0].source.includes("\n  text"));
  assert.deepEqual(replay[2].decisions, [{ kind: "none" }]);
  assert.equal(replay[3].decisions.length, 2);
  const ledger = await readFile(join(options.directory, "model-calls.jsonl"), "utf8");
  assert.ok(!ledger.includes(apiKey));
  assert.ok(sent.every((request) => !ledger.includes(request)));
  const entries = ledger.trim().split("\n").map(JSON.parse);
  assert.deepEqual(entries.map(({ status }) => status),
    ["started", "captured", "started", "captured", "started", "captured"]);
  assert.equal(entries[1].usage.output_tokens, 18);
});

test("a missing key or an unconfirmed free tier leaves no files and makes no request", async (t) => {
  const options = await setup(t);
  const request = async () => assert.fail("must never contact the provider");
  await assert.rejects(captureFixtures({ ...options, apiKey: undefined, request }), /GEMINI_API_KEY/);
  await assert.rejects(captureFixtures({ ...options, freeTierConfirmed: false, request }), /Free project/);
  await assert.rejects(captureFixtures({ ...options, freeTierConfirmed: "no", request }), /Free project/);
  assert.deepEqual(await readdir(options.root), []);
});

test("failed requests and unexpected source leave a ledger without saving user-visible output", async (t) => {
  const secret = "private-model-output";
  const valid = {
    kind: "matrix",
    source: 'screen { text "Latest pull requests" list from host.items { item { text .label } } }',
  };
  const duplicate = `{"kind":"none",${JSON.stringify(valid).slice(1)}`;
  assert.deepEqual(JSON.parse(duplicate), valid);
  for (const [response, status] of [
    [() => new Response(secret, { status: 429 }), "http_429"],
    [() => candidate({ kind: "matrix", source: `screen { text "${secret}" }` }), "rejected"],
    [() => Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{
        text: duplicate,
      }] } }],
    }), "rejected"],
  ]) {
    const options = await setup(t);
    let calls = 0;
    await assert.rejects(captureFixtures({
      ...options,
      request: async () => {
        calls += 1;
        return response();
      },
    }), (error) => error.message.includes(status) && !error.message.includes(secret));
    assert.equal(calls, 1);
    assert.deepEqual(await readdir(options.directory), ["model-calls.jsonl"]);
    const ledger = await readFile(join(options.directory, "model-calls.jsonl"), "utf8");
    assert.ok(!ledger.includes(secret));
    assert.deepEqual(ledger.trim().split("\n").map((entry) => JSON.parse(entry).status), ["started", status]);
  }
});
