import { spawnSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "@nand2tetris/simulator/jack/compiler.js";

export async function buildGame(
  root = process.cwd(),
  output = join(root, ".seminar-game"),
  { check = false } = {},
) {
  await mkdir(output, { recursive: true });
  const vmDir = join(output, "vm");
  await rm(vmDir, { recursive: true, force: true });
  await mkdir(vmDir, { recursive: true });
  const sources = {};
  for (const dir of ["seminar/runtime/os", "seminar/lesson-9/Board"]) {
    for (const file of await readdir(join(root, dir))) {
      if (!file.endsWith(".jack") || (file === "Check.jack" && !check))
        continue;
      sources[file.slice(0, -5)] = await readFile(
        join(root, dir, file),
        "utf8",
      );
    }
  }
  if (check)
    sources.Main = `class Main { function void main() {
 var int result;
 let result = Check.run();
 if (result = 0) {
 do Screen.setColor(true); do Screen.drawRectangle(15, 0, 17, 1);
 if (~(Memory.peek(16384) = (~32767))) { let result = 21; }
 if (~(Memory.peek(16385) = 3)) { let result = 22; }
 do Screen.setColor(false); do Screen.drawRectangle(16, 0, 16, 0);
 if (~(Memory.peek(16385) = 2)) { let result = 23; }
 }
 do Memory.poke(8000, 1 + result); return; } }`;
  const compiled = compile(sources);
  const functions = new Map();
  for (const [name, value] of Object.entries(compiled)) {
    if (typeof value !== "string") throw new Error(`${name}: ${value.message}`);
    for (const block of value
      .split(/(?=^function )/m)
      .filter((part) => part.trim())) {
      const functionName = /^function (\S+)/.exec(block)?.[1];
      if (!functionName)
        throw new Error(`Missing function declaration: ${name}`);
      functions.set(functionName, {
        name,
        block:
          functionName === "Game.render" && !check
            ? block.replace(
                /\breturn\s*$/,
                "label SEMINAR_FRAME_READY\nreturn\n",
              )
            : block,
      });
    }
  }
  const reachable = new Set();
  function visit(name) {
    if (reachable.has(name)) return;
    const fn = functions.get(name);
    if (!fn) throw new Error(`Unresolved VM function: ${name}`);
    reachable.add(name);
    for (const call of fn.block.matchAll(/^\s*call (\S+)/gm)) visit(call[1]);
  }
  visit("Sys.init");
  for (const [name, value] of Object.entries(compiled)) {
    if (typeof value !== "string") throw new Error(`${name}: ${value.message}`);
    await writeFile(
      join(vmDir, `${name}.vm`),
      [...functions.entries()]
        .filter(([key, fn]) => fn.name === name && reachable.has(key))
        .map(([, fn]) => fn.block)
        .join("\n"),
    );
  }
  const run = (script, args) => {
    const result = spawnSync(process.execPath, [join(root, script), ...args], {
      encoding: "utf8",
      timeout: 60000,
    });
    if (result.error || result.status !== 0)
      throw new Error(
        `${script}: ${result.error?.message ?? result.stderr + result.stdout}`,
      );
  };
  const asm = join(output, "Tetris.asm");
  const hack = join(output, "Tetris.hack");
  run("seminar/lesson-8/VMTranslator/VMTranslator.mjs", [vmDir, asm]);
  run("seminar/lesson-6/Assembler/Assembler.mjs", [asm, hack]);
  const words = (await readFile(hack, "utf8")).trim().split(/\s+/);
  if (!words.length || words.some((word) => !/^[01]{16}$/.test(word)))
    throw new Error("Invalid Hack machine code");
  if (words.length > 32768)
    throw new Error(`ROM32K capacity exceeded: ${words.length} instructions`);
  let framePc;
  if (!check) {
    let pc = 0;
    for (const raw of (await readFile(asm, "utf8")).split(/\r?\n/)) {
      const line = raw.split("//")[0].trim();
      if (line === "(Game.render$SEMINAR_FRAME_READY)") framePc = pc;
      if (line && !line.startsWith("(")) pc++;
    }
    if (framePc === undefined)
      throw new Error(
        "VMTranslator must preserve function-scoped labels: Game.render$SEMINAR_FRAME_READY",
      );
  }
  return { hack, asm, instructions: words.length, framePc };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    console.log(await buildGame());
  } catch (error) {
    console.error(`FAIL ${error.message}`);
    process.exitCode = 1;
  }
}
