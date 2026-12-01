import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { buildGame } from "./game.mjs";
import { compileComputer } from "./hdl-machine.mjs";
const built = await buildGame();
const words = (await readFile(built.hack, "utf8"))
  .trim()
  .split(/\s+/)
  .map((word) => parseInt(word, 2));
const machine = await compileComputer(process.cwd(), words, {
  framePc: built.framePc,
});
for (const [name, source] of machine.dependencies)
  console.log(`DEP ${name}: ${source}`);
console.log("初回の盤面を自作CPUで描画しています。完了後にURLを表示します。");
for (let batch = 0; machine.snapshot().frames === 0; batch++) {
  if (batch >= 60000)
    throw new Error("初回描画が60000000クロック以内に完了しませんでした。");
  machine.step(1000);
  if (batch % 1000 === 0)
    console.log(`起動中: ${machine.snapshot().cycles} cycles`);
  await new Promise((resolve) => setImmediate(resolve));
}
console.log("初回描画完了。ブロックを表示した状態で起動します。");
const token = randomBytes(24).toString("hex");
let running = false;
const timer = setInterval(() => {
  if (running) machine.step(1000);
}, 1);
const server = createServer(async (req, res) => {
  const hostname = (req.headers.host ?? "").split(":")[0];
  if (
    !["localhost", "127.0.0.1"].includes(hostname) ||
    req.headers["sec-fetch-site"] === "cross-site" ||
    (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)
  ) {
    res.writeHead(403);
    res.end();
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.url === "/" && req.method === "GET") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(
      (await readFile(new URL("./game.html", import.meta.url), "utf8")).replace(
        "__TOKEN__",
        token,
      ),
    );
  } else if (req.url === "/state" && req.method === "GET") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ...machine.snapshot(), running }));
  } else if (req.method === "POST" && req.headers["x-game-token"] === token) {
    if (req.url === "/run") running = true;
    else if (req.url === "/pause") {
      running = false;
      machine.key(0);
    } else if (/^\/key\/\d{1,3}$/.test(req.url))
      machine.key(Number(req.url.split("/")[2]));
    else {
      res.writeHead(404);
    }
    res.end();
  } else {
    res.writeHead(404);
    res.end();
  }
});
server.on("error", (error) => {
  clearInterval(timer);
  machine.close();
  console.error(error.message);
  process.exitCode = 1;
});
const port = Number(process.env.SEMINAR_GAME_PORT ?? 5174);
server.listen(port, "127.0.0.1", () =>
  console.log(
    `自作HDL Computer: http://127.0.0.1:${port} (${built.instructions} ROM words)`,
  ),
);
const close = () => {
  clearInterval(timer);
  machine.close();
  server.close();
};
process.on("SIGINT", close);
process.on("SIGTERM", close);
