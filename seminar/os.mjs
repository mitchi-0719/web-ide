import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { VM } from "@nand2tetris/simulator/languages/vm.js";
import { Vm } from "@nand2tetris/simulator/vm/vm.js";

export const osClasses = ["Math", "String", "Array", "Output", "Screen", "Keyboard", "Memory", "Sys"];

const checks = {
  Math: `
    if (~(Math.abs(-7) = 7)) { return 1; }
    if (~(Math.multiply(-6, 7) = -42)) { return 2; }
    if (~(Math.divide(40, -5) = -8)) { return 3; }
    if (~(Math.sqrt(80) = 8)) { return 4; }
    if (~(Math.max(3, 9) = 9)) { return 5; }
    if (~(Math.min(3, 9) = 3)) { return 6; }
  `,
  String: `
    var String s;
    let s = String.new(8);
    do s.appendChar(49);
    do s.appendChar(50);
    if (~(s.length() = 2)) { return 1; }
    if (~(s.intValue() = 12)) { return 2; }
    do s.setInt(-123);
    if (~(s.intValue() = -123)) { return 3; }
    do s.dispose();
  `,
  Array: `
    var Array a;
    let a = Array.new(3);
    let a[0] = 11;
    let a[2] = 33;
    if (~(a[0] = 11)) { return 1; }
    if (~(a[2] = 33)) { return 2; }
    do a.dispose();
  `,
  Output: `
    do Output.moveCursor(0, 0);
    do Output.printChar(65);
    if (~(Memory.peek(16384) = 30)) { return 1; }
    do Output.println();
    do Output.printInt(42);
  `,
  Screen: `
    do Screen.clearScreen();
    do Screen.setColor(true);
    do Screen.drawLine(0, 0, 2, 0);
    if (~(Memory.peek(16384) = 7)) { return 1; }
    do Screen.setColor(false);
    do Screen.drawPixel(1, 0);
    if (~(Memory.peek(16384) = 5)) { return 2; }
  `,
  Keyboard: `
    do Memory.poke(24576, 65);
    if (~(Keyboard.keyPressed() = 65)) { return 1; }
    do Memory.poke(24576, 0);
    if (~(Keyboard.keyPressed() = 0)) { return 2; }
  `,
  Memory: `
    var Array a, b;
    let a = Memory.alloc(3);
    do Memory.poke(a, 123);
    if (~(Memory.peek(a) = 123)) { return 1; }
    do Memory.deAlloc(a);
    let b = Memory.alloc(3);
    if (~(a = b)) { return 2; }
    do Memory.deAlloc(b);
  `,
  Sys: `
    do Sys.wait(1);
    if (~(Memory.peek(16384) = 0)) { return 1; }
  `,
};

export async function testOs(name, scratch) {
  if (!Object.hasOwn(checks, name)) throw new Error(`Unknown OS class: ${name}`);
  const sourceDir = join(scratch, "source");
  const outputDir = join(scratch, "vm");
  await mkdir(sourceDir);
  await mkdir(outputDir);
  for (const className of osClasses) {
    const source = join("seminar", "lesson-12", className, `${className}.jack`);
    await writeFile(join(sourceDir, `${className}.jack`), await readFile(source, "utf8"));
  }
  await writeFile(join(sourceDir, "Check.jack"), `class Check {
    function int run() {
      ${checks[name]}
      return 0;
    }
  }\n`);
  await writeFile(join(sourceDir, "Main.jack"), `class Main {
    function void main() {
      do Memory.poke(8000, Check.run());
      return;
    }
  }\n`);
  const compiler = resolve("seminar/lesson-11/JackCompiler/JackCompiler.mjs");
  const result = spawnSync(process.execPath, [compiler, sourceDir, outputDir], { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`OS compilation: ${result.stderr || result.stdout}`);
  const files = [];
  for (const className of [...osClasses, "Check", "Main"]) {
    const vm = await readFile(join(outputDir, `${className}.vm`), "utf8");
    files.push({ name:className, instructions:unwrap(VM.parse(vm)).instructions });
  }
  const machine = unwrap(Vm.buildFromFiles(files));
  machine.RAM.set(8000, -1);
  for (let step = 0; step < 2_000_000; step++) {
    const status = machine.step();
    const answer = machine.RAM.get(8000);
    if (answer !== -1) {
      if (answer !== 0) throw new Error(`${name}: Check.run case ${answer} failed`);
      break;
    }
    if (status !== undefined) throw new Error(`${name}: VM exited before reporting a result (${status})`);
  }
  if (machine.RAM.get(8000) === -1) throw new Error(`${name}: no result within 2,000,000 VM steps`);

  const official = { Math:"MathTest", Array:"ArrayTest", Memory:"MemoryTest" }[name];
  if (!official) return;
  const fixtureDir = join("seminar", "lesson-12", name, "fixtures");
  const fixtureSourceDir = join(scratch, "official-source");
  const fixtureOutputDir = join(scratch, "official-vm");
  await mkdir(fixtureSourceDir);
  await mkdir(fixtureOutputDir);
  for (const className of osClasses) {
    await writeFile(join(fixtureSourceDir, `${className}.jack`),
      await readFile(join("seminar", "lesson-12", className, `${className}.jack`), "utf8"));
  }
  await writeFile(join(fixtureSourceDir, "Main.jack"), await readFile(join(fixtureDir, "Main.jack"), "utf8"));
  const officialCompile = spawnSync(process.execPath, [compiler, fixtureSourceDir, fixtureOutputDir], { encoding: "utf8" });
  if (officialCompile.error) throw officialCompile.error;
  if (officialCompile.status !== 0) throw new Error(`Official ${name} fixture compilation: ${officialCompile.stderr || officialCompile.stdout}`);
  const officialFiles = [];
  for (const className of [...osClasses, "Main"]) {
    const vm = await readFile(join(fixtureOutputDir, `${className}.vm`), "utf8");
    officialFiles.push({ name:className, instructions:unwrap(VM.parse(vm)).instructions });
  }
  const officialMachine = unwrap(Vm.buildFromFiles(officialFiles));
  for (let step = 0; step < 1_000_000; step++) officialMachine.step();
  const expected = (await readFile(join(fixtureDir, `${official}.cmp`), "utf8"))
    .trim().split(/\r?\n/).at(-1).split("|").slice(1, -1).map((value) => Number(value.trim()));
  for (let index = 0; index < expected.length; index++) {
    const actual = officialMachine.RAM.get(8000 + index);
    if (actual !== expected[index]) throw new Error(`${official}: RAM[${8000 + index}] expected ${expected[index]}, got ${actual}`);
  }
}
