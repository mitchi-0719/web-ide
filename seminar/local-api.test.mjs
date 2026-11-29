import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { createSeminarApi } from "./local-api.mjs";

const path = "seminar/lesson-1/And/And.hdl";
const revision = (value) => createHash("sha256").update(value).digest("hex");

async function request(api, method, url, data, token, headers = {}) {
  const req = Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []);
  req.method = method;
  req.url = `/web-ide/api/seminar${url}`;
  req.headers = {
    host: "localhost:5173",
    ...(data ? { "content-type": "application/json" } : {}),
    ...(token ? { "x-seminar-token": token } : {}),
    ...headers,
  };
  const res = {
    writeHead(status) { this.status = status; },
    end(value) { this.data = JSON.parse(value); },
  };
  assert.equal(await api(req, res), true);
  return { status: res.status, data: res.data };
}

test("local editor saves allowed sources and rejects stale or unsafe writes", async () => {
  const root = await mkdtemp(join(tmpdir(), "seminar-api-"));
  try {
    for (let number = 1; number <= 12; number++) await mkdir(join(root, "seminar", `lesson-${number}`), { recursive: true });
    const directory = join(root, "seminar", "lesson-1", "And");
    await mkdir(directory);
    await writeFile(join(directory, "And.hdl"), "original");
    await writeFile(join(directory, "And.cmp"), "official fixture");
    await writeFile(join(root, "secret.hdl"), "outside");
    if (process.platform !== "win32") await symlink(join(root, "secret.hdl"), join(directory, "Escape.hdl"));
    const api = createSeminarApi(root);

    const session = await request(api, "GET", "/session");
    assert.equal(session.status, 200);
    assert.deepEqual(session.data.files.map((file) => file.path), [path]);
    const token = session.data.token;

    const first = await request(api, "GET", `/file?path=${encodeURIComponent(path)}`);
    assert.equal(first.data.content, "original");
    const saves = await Promise.all([
      request(api, "PUT", "/file", { path, content: "first", revision: first.data.revision }, token),
      request(api, "PUT", "/file", { path, content: "second", revision: first.data.revision }, token),
    ]);
    assert.deepEqual(saves.map((save) => save.status).sort(), [200, 409]);
    assert.equal(revision(await readFile(join(directory, "And.hdl"), "utf8")), saves.find((save) => save.status === 200).data.revision);

    assert.equal((await request(api, "PUT", "/file", { path: "seminar/lesson-1/And/And.cmp", content: "changed", revision: "x" }, token)).status, 400);
    assert.equal(await readFile(join(directory, "And.cmp"), "utf8"), "official fixture");
    if (process.platform !== "win32") assert.equal((await request(api, "GET", "/file?path=seminar/lesson-1/And/Escape.hdl")).status, 403);
    assert.equal((await request(api, "GET", "/file?path=seminar/lesson-1/And/../And.hdl")).status, 400);
    assert.equal((await request(api, "PUT", "/file", { path, content: "bad", revision: "x" }, "wrong")).status, 403);
    assert.equal((await request(api, "GET", "/session", undefined, undefined, { origin: "https://outside.example" })).status, 403);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
