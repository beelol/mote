import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { captureFixtures } from "./capture-gemini-fixtures.mjs";

const apiKey = "synthetic-test-key";

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "mote-gemini-capture-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return {
    root, directory: join(root, "capture"), historyDirectory: join(root, "history"),
    apiKey, freeTierConfirmed: true,
  };
}

function candidate(decision) {
  return Response.json({
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(decision) }] } }],
    usageMetadata: { promptTokenCount: 42, candidatesTokenCount: 18 },
  });
}

function sample(args, number) {
  const payload = JSON.parse(args.body);
  const input = JSON.parse(payload.contents[0].parts[0].text);
  return input.title === null ? { kind: "none" } : {
    kind: "matrix",
    source: `screen {${" ".repeat(number)}text "${input.title}" list from host.items { item { text .label } } }`,
  };
}

async function records(directory) {
  return (await readFile(join(directory, "model-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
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
  await assert.rejects(captureFixtures({ ...options, freeTierConfirmed: false, useCache: true, request }), /No fixture history/);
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

test("replays a random slot from the newest five responses for each exact request", async (t) => {
  const options = await setup(t);
  const firstPromptSamples = [];
  let networkCalls = 0;
  for (let run = 1; run <= 6; run += 1) {
    await captureFixtures({
      ...options,
      directory: join(options.root, `live-${run}`),
      request: async (_url, args) => {
        const decision = sample(args, run);
        if (networkCalls % 3 === 0) firstPromptSamples.push(decision);
        networkCalls += 1;
        return candidate(decision);
      },
    });
  }
  assert.equal(networkCalls, 18);

  const database = new DatabaseSync(join(options.historyDirectory, "responses.sqlite"), { readOnly: true });
  try {
    const counts = database.prepare("SELECT count(*) AS samples FROM responses GROUP BY request_key").all();
    assert.deepEqual(counts.map(({ samples }) => samples), [5, 5, 5]);
  } finally {
    database.close();
  }

  for (const slot of [0, 4, 0]) {
    const directory = await mkdtemp(join(options.root, "replay-"));
    const output = `${directory}/out`;
    const replayFile = await captureFixtures({
      ...options,
      directory: output,
      apiKey: undefined,
      freeTierConfirmed: false,
      useCache: true,
      loadApiKey: async () => assert.fail("cache-ready replay must not read credentials"),
      request: async () => assert.fail("cache-ready replay must not call Gemini"),
      selectIndex: (length) => {
        assert.equal(length, 5);
        return slot;
      },
    });
    const replay = JSON.parse(await readFile(replayFile, "utf8"));
    assert.deepEqual(replay[0].decisions, [firstPromptSamples[5 - slot]]);
    assert.match(replay[1].decisions[0].source, /Nonstop flights/);
    const ledger = await records(output);
    assert.deepEqual(ledger.map(({ status }) => status), ["replayed", "replayed", "replayed"]);
    assert.ok(ledger.every(({ sample: position, usage }) => position === slot + 1 && usage === undefined));
  }
});

test("warms only the requests below five responses and retains successes before a failure", async (t) => {
  const options = await setup(t);
  for (let run = 1; run <= 4; run += 1) {
    await captureFixtures({
      ...options,
      useCache: true,
      directory: join(options.root, `warm-${run}`),
      request: async (_url, args) => candidate(sample(args, run)),
    });
  }
  let incompleteCalls = 0;
  await assert.rejects(captureFixtures({
    ...options,
    useCache: true,
    directory: join(options.root, "interrupted"),
    request: async (_url, args) => {
      incompleteCalls += 1;
      return incompleteCalls === 1 ? candidate(sample(args, 5)) : new Response("retry later", { status: 429 });
    },
  }), /http_429/);
  assert.equal(incompleteCalls, 2);

  let keyLoads = 0;
  const requested = [];
  await captureFixtures({
    ...options,
    apiKey: undefined,
    loadApiKey: async () => {
      keyLoads += 1;
      return apiKey;
    },
    useCache: true,
    request: async (_url, args) => {
      requested.push(JSON.parse(JSON.parse(args.body).contents[0].parts[0].text).title);
      return candidate(sample(args, 5));
    },
  });
  assert.equal(keyLoads, 1);
  assert.deepEqual(requested, ["Nonstop flights", null]);
  assert.deepEqual((await records(options.directory)).map(({ status }) => status),
    ["replayed", "started", "captured", "started", "captured"]);
});
