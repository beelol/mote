import { constants } from "node:fs";
import { lstat, mkdir, open } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const historySize = 5;

export async function openHistory(directory, { readOnly }) {
  if (!readOnly) await mkdir(directory, { mode: 0o700, recursive: true });
  const folder = await lstat(directory);
  if (!folder.isDirectory() || !isPrivate(folder)) {
    throw new Error("Gemini history needs an owner-only directory.");
  }

  const path = join(directory, "responses.sqlite");
  const flags = readOnly ? constants.O_RDONLY : constants.O_CREAT | constants.O_RDWR;
  const file = await open(path, flags | constants.O_NOFOLLOW, 0o600);
  try {
    const metadata = await file.stat();
    if (!metadata.isFile() || !isPrivate(metadata)) {
      throw new Error("Gemini history needs an owner-only database file.");
    }
  } finally {
    await file.close();
  }

  const database = new DatabaseSync(path, { readOnly, timeout: 5000 });
  try {
    if (!readOnly) {
      database.exec(`
        CREATE TABLE IF NOT EXISTS responses (
          id INTEGER PRIMARY KEY,
          request_key TEXT NOT NULL,
          decision TEXT NOT NULL
        ) STRICT;
        CREATE INDEX IF NOT EXISTS responses_by_request ON responses(request_key, id);
      `);
    }
    const recent = database.prepare(`
      SELECT decision FROM responses WHERE request_key = ? ORDER BY id DESC LIMIT ?
    `);
    const insert = database.prepare("INSERT INTO responses (request_key, decision) VALUES (?, ?)");
    const prune = database.prepare(`
      DELETE FROM responses WHERE request_key = ? AND id NOT IN
        (SELECT id FROM responses WHERE request_key = ? ORDER BY id DESC LIMIT ?)
    `);

    return {
      recent(requestKey) {
        return recent.all(requestKey, historySize).map(({ decision }) => JSON.parse(decision));
      },
      record(requestKey, decision) {
        database.exec("BEGIN IMMEDIATE");
        try {
          insert.run(requestKey, JSON.stringify(decision));
          prune.run(requestKey, requestKey, historySize);
          database.exec("COMMIT");
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      },
      close: () => database.close(),
    };
  } catch (error) {
    database.close();
    throw error;
  }
}

export function isPrivate(metadata) {
  return metadata.uid === process.getuid() && (metadata.mode & 0o077) === 0;
}
