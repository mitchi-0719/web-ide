import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { lstat, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { exerciseName, lessons } from "./lessons.mjs";

const apiPrefix = "/web-ide/api/seminar";
const maxBodyBytes = 1024 * 1024;
const maxOutputBytes = 256 * 1024;

const revision = (content) => createHash("sha256").update(content).digest("hex");
const json = (res, status, data) => {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
};

function sourceFile(path) {
  const parts = path.split("/");
  if (parts.length !== 4 || parts[0] !== "seminar" || !/^lesson-(?:[1-9]|1[0-2])$/.test(parts[1])) return false;
  const [, lesson, exercise, file] = parts;
  if (!Object.hasOwn(lessons, lesson.slice(7)) || file === "Check.jack" || (exercise === "Computer" && file === "RAM16K.hdl")) return false;
  if (exercise === "official-examples" || exercise === "fixtures") return false;
  return [".hdl", ".asm", ".jack", ".mjs"].some((ext) => file.endsWith(ext));
}

async function sources(root) {
  const found = [];
  for (const number of Object.keys(lessons)) {
    const dir = join(root, "seminar", `lesson-${number}`);
    for (const exercise of await readdir(dir, { withFileTypes: true })) {
      if (!exercise.isDirectory()) continue;
      const exerciseDir = join(dir, exercise.name);
      for (const entry of await readdir(exerciseDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const path = `seminar/lesson-${number}/${exercise.name}/${entry.name}`;
        if (sourceFile(path)) found.push({ path, lesson: number, exercise: exercise.name, name: entry.name });
      }
    }
  }
  return found;
}

async function allowedPath(root, path) {
  if (typeof path !== "string" || !sourceFile(path) || path.includes("\\") || path.includes("..") || path.includes("\0")) {
    throw Object.assign(new Error("課題のソースファイルを指定してください。"), { status: 400 });
  }
  const absolute = resolve(root, path);
  const canonicalRoot = await realpath(root);
  const seminarRoot = await realpath(join(root, "seminar"));
  const actual = await realpath(absolute);
  if (!actual.startsWith(`${seminarRoot}${sep}`) || relative(canonicalRoot, actual).split(sep).join("/") !== path || !(await lstat(absolute)).isFile()) {
    throw Object.assign(new Error("課題フォルダ外のファイルは開けません。"), { status: 403 });
  }
  return absolute;
}

async function body(req) {
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw Object.assign(new Error("JSON を送信してください。"), { status: 415 });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > maxBodyBytes) throw Object.assign(new Error("ファイルが大きすぎます。"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("JSON を解析できません。"), { status: 400 }); }
}

function runCheck(root, project, exercise, mode) {
  return new Promise((finish) => {
    const args = [join(root, "seminar", "tool.mjs"), "lesson", String(project), String(exercise)];
    if (mode) args.push(`--${mode}`);
    const child = spawn(process.execPath, args, { cwd: root, shell: false });
    let output = "";
    let capped = false;
    const timer = setTimeout(() => child.kill(), 90_000);
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => {
      if (output.length + chunk.length > maxOutputBytes) {
        capped = true;
        child.kill();
      } else output += chunk.toString("utf8");
    });
    child.on("error", (error) => { clearTimeout(timer); finish({ exitCode: 1, output: error.message }); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      finish({ exitCode: code ?? 1, output: output + (capped ? "\n出力上限に達しました。" : signal ? `\n終了シグナル: ${signal}` : "") });
    });
  });
}

export function createSeminarApi(root) {
  const repoRoot = resolve(root);
  const token = randomBytes(32).toString("hex");
  const pendingWrites = new Map();
  const serializeWrite = async (file, write) => {
    const previous = pendingWrites.get(file) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(write);
    pendingWrites.set(file, next);
    try { return await next; }
    finally { if (pendingWrites.get(file) === next) pendingWrites.delete(file); }
  };
  return async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith(`${apiPrefix}/`)) return false;
    const host = req.headers.host ?? "";
    const hostname = host.startsWith("[") ? host.slice(1).split("]")[0] : host.split(":")[0];
    if (!["localhost", "127.0.0.1", "::1"].includes(hostname) || req.headers["sec-fetch-site"] === "cross-site" || (req.headers.origin && req.headers.origin !== `http://${host}`)) {
      json(res, 403, { error: "ローカルのWeb IDEからアクセスしてください。" });
      return true;
    }
    try {
      if (req.method === "GET" && url.pathname === `${apiPrefix}/session`) {
        json(res, 200, {
          root: repoRoot,
          token,
          files: await sources(repoRoot),
          checks: Object.fromEntries(Object.entries(lessons).map(([number, lesson]) =>
            [number, { title: lesson.title, exercises: lesson.checks.map(exerciseName) }],
          )),
        });
      } else if (req.method === "GET" && url.pathname === `${apiPrefix}/file`) {
        const path = url.searchParams.get("path");
        const file = await allowedPath(repoRoot, path);
        const content = await readFile(file, "utf8");
        json(res, 200, { path, content, revision: revision(content) });
      } else if (req.method === "PUT" && url.pathname === `${apiPrefix}/file`) {
        if (req.headers["x-seminar-token"] !== token) throw Object.assign(new Error("接続を更新してください。"), { status: 403 });
        const { path, content, revision: expected } = await body(req);
        if (typeof content !== "string" || typeof expected !== "string" || Buffer.byteLength(content) > maxBodyBytes) {
          throw Object.assign(new Error("保存データが不正です。"), { status: 400 });
        }
        const file = await allowedPath(repoRoot, path);
        await serializeWrite(file, async () => {
          const current = await readFile(file, "utf8");
          if (revision(current) !== expected) {
            json(res, 409, { error: "外部で変更されました。", content: current, revision: revision(current) });
            return;
          }
          const temp = join(dirname(file), `.${basename(file)}.${randomUUID()}.tmp`);
          try {
            await writeFile(temp, content, { flag: "wx", mode: (await stat(file)).mode });
            if (revision(await readFile(file, "utf8")) !== expected) {
              json(res, 409, { error: "外部で変更されました。保存前に再読み込みしてください。" });
            } else {
              await rename(temp, file);
              json(res, 200, { path, revision: revision(content) });
            }
          } finally { await rm(temp, { force: true }); }
        });
      } else if (req.method === "POST" && url.pathname === `${apiPrefix}/check`) {
        if (req.headers["x-seminar-token"] !== token) throw Object.assign(new Error("接続を更新してください。"), { status: 403 });
        const { project, exercise, mode } = await body(req);
        if (!Object.hasOwn(lessons, project) || !lessons[project].checks.some((check) => exerciseName(check) === exercise) || (mode && !["isolated", "integrated"].includes(mode))) {
          throw Object.assign(new Error("課題または検証モードが不正です。"), { status: 400 });
        }
        json(res, 200, await runCheck(repoRoot, project, exercise, mode));
      } else json(res, 404, { error: "API が見つかりません。" });
    } catch (error) {
      json(res, error.status ?? 500, { error: error.status ? error.message : "ローカルファイルの操作に失敗しました。" });
    }
    return true;
  };
}
