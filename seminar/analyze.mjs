import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { HDL } from "@nand2tetris/simulator/languages/hdl.js";
import { exerciseDirectory, lessons } from "./lessons.mjs";
import { referenceHdl } from "./analyze-references.mjs";

class Nets {
  constructor() {
    this.ids = new Map();
    this.parent = [];
  }

  id(name) {
    if (!this.ids.has(name)) {
      this.ids.set(name, this.parent.length);
      this.parent.push(this.parent.length);
    }
    return this.ids.get(name);
  }

  find(id) {
    if (this.parent[id] !== id) this.parent[id] = this.find(this.parent[id]);
    return this.parent[id];
  }

  join(a, b) {
    const left = this.find(a);
    const right = this.find(b);
    if (left !== right) this.parent[right] = left;
  }
}

const pinLabel = (pin, bit, width) => width === 1 ? pin : `${pin}[${bit}]`;
const signal = (nets, scope, pin, bit) => nets.id(`${scope}:${pin}[${bit}]`);

function targetFile(root, target) {
  if (target.includes("/") || target.includes("\\") || target.endsWith(".hdl")) {
    return resolve(root, target.endsWith(".hdl") ? target : `${target}.hdl`);
  }
  const directory = exerciseDirectory("hdl", target);
  if (!directory) throw new Error(`Unknown HDL exercise: ${target}`);
  return resolve(root, directory, `${target}.hdl`);
}

function portBits(pin, width) {
  const start = pin.start ?? 0;
  const end = pin.end ?? (width - 1);
  if (start < 0 || end < start || end >= width) {
    throw new Error(`Invalid pin slice: ${pin.pin}[${start}..${end}]`);
  }
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

export async function analyze(target, { root = process.cwd(), mode = "isolated" } = {}) {
  if (!["isolated", "integrated"].includes(mode)) throw new Error(`Unknown mode: ${mode}`);
  const file = targetFile(root, target);
  const directory = dirname(file);
  const name = basename(file, ".hdl");
  const [lessonFolder, exercise, ...rest] = relative(resolve(root, "seminar"), directory).split(sep);
  const lesson = exercise && !rest.length ? /^lesson-(\d+)$/.exec(lessonFolder)?.[1] : undefined;
  const earlier = Object.keys(lessons).filter((number) => Number(number) <= Number(lesson)).reverse();
  const parsed = new Map();
  const dependencies = new Map();

  async function parseFile(path) {
    if (!parsed.has(path)) parsed.set(path, unwrap(HDL.parse(await readFile(path, "utf8"))));
    return parsed.get(path);
  }

  function reference(part) {
    const source = referenceHdl(part);
    if (!source) throw new Error(`${part}: NAND 参照回路がありません（順序回路は計測対象外）。`);
    const key = `reference:${part}`;
    if (!parsed.has(key)) parsed.set(key, unwrap(HDL.parse(source)));
    return parsed.get(key);
  }

  async function definition(part) {
    if (mode === "integrated") {
      const candidates = [...new Set([join(directory, `${part}.hdl`), ...earlier.map((number) =>
        resolve(root, "seminar", `lesson-${number}`, part, `${part}.hdl`))])];
      for (const candidate of candidates) {
        if (!existsSync(candidate)) continue;
        const parsedPart = await parseFile(candidate);
        if (parsedPart.name.value !== part) throw new Error(`${candidate}: CHIP 名が ${part} ではありません。`);
        const builtin = parsedPart.parts === "BUILTIN";
        dependencies.set(part, builtin ? `REFERENCE (${relative(root, candidate)} は BUILTIN)` : `LOCAL (${relative(root, candidate)})`);
        return builtin ? reference(part) : parsedPart;
      }
    }
    dependencies.set(part, "REFERENCE (組み込み相当)");
    return reference(part);
  }

  const top = await parseFile(file);
  if (top.name.value !== name) throw new Error(`${file}: CHIP 名が ${name} ではありません。`);
  if (top.parts === "BUILTIN" && name !== "Nand") {
    throw new Error(`${name}: 対象の HDL が BUILTIN です。自作回路を指定してください。`);
  }

  const nets = new Nets();
  const gates = [];
  const constants = ["false", "true"].map((value) => signal(nets, "$", value, 0));

  async function expand(scope, chipName, ast, ancestors) {
    if (ancestors.includes(chipName)) throw new Error(`Recursive HDL dependency: ${[...ancestors, chipName].join(" -> ")}`);
    if (ast.parts === "BUILTIN") {
      if (chipName !== "Nand") throw new Error(`${chipName}: NAND まで展開できません。`);
      gates.push({
        a: signal(nets, scope, "a", 0),
        b: signal(nets, scope, "b", 0),
        out: signal(nets, scope, "out", 0),
        label: scope,
      });
      if (gates.length > 100_000) throw new Error("NAND 数が上限を超えました。 100000");
      return;
    }
    const ports = new Map([...ast.ins, ...ast.outs].map((pin) => [pin.pin, pin]));
    for (const [index, part] of ast.parts.entries()) {
      const child = await definition(part.name);
      const childScope = `${scope}/${part.name}#${index + 1}`;
      const childPorts = new Map([...child.ins, ...child.outs].map((pin) => [pin.pin, pin]));
      for (const wire of part.wires) {
        const port = childPorts.get(wire.lhs.pin);
        if (!port) throw new Error(`${childScope}: Unknown pin ${wire.lhs.pin}`);
        const bits = portBits(wire.lhs, port.width);
        if (wire.rhs.end !== undefined && wire.rhs.end - (wire.rhs.start ?? 0) + 1 !== bits.length) {
          throw new Error(`${childScope}: Pin width mismatch at ${wire.rhs.pin}`);
        }
        const parentPort = ports.get(wire.rhs.pin);
        const start = wire.rhs.start ?? 0;
        if (parentPort && start + bits.length > parentPort.width) {
          throw new Error(`${scope}: Pin width mismatch at ${wire.rhs.pin}`);
        }
        for (const [offset, bit] of bits.entries()) {
          const childId = signal(nets, childScope, wire.lhs.pin, bit);
          const parentId = wire.rhs.pin === "true" || wire.rhs.pin === "false"
            ? signal(nets, "$", wire.rhs.pin, 0)
            : signal(nets, scope, wire.rhs.pin, start + offset);
          nets.join(childId, parentId);
        }
      }
      await expand(childScope, part.name, child, [...ancestors, chipName]);
    }
  }

  await expand(name, name, top, []);

  const sources = new Map(constants.map((id, index) => [nets.find(id), index === 0 ? "false" : "true"]));
  for (const input of top.ins) {
    for (let bit = 0; bit < input.width; bit++) {
      const id = nets.find(signal(nets, name, input.pin, bit));
      if (sources.has(id)) throw new Error(`${name}: 入力ピン ${input.pin} が別の入力に接続されています。`);
      sources.set(id, pinLabel(input.pin, bit, input.width));
    }
  }
  const drivers = new Map();
  for (const gate of gates) {
    const id = nets.find(gate.out);
    if (sources.has(id) || drivers.has(id)) throw new Error(`${gate.label}: 出力に複数のドライバがあります。`);
    drivers.set(id, gate);
  }

  const memo = new Map();
  const visiting = new Set();
  function depth(id) {
    id = nets.find(id);
    if (memo.has(id)) return memo.get(id);
    if (visiting.has(id)) throw new Error("組合せ回路にループがあります。");
    const gate = drivers.get(id);
    if (!gate) {
      const source = sources.get(id);
      if (!source) throw new Error("未接続の入力または内部配線があります。");
      return { levels: 0, path: [source] };
    }
    visiting.add(id);
    const left = depth(gate.a);
    const right = depth(gate.b);
    visiting.delete(id);
    const longest = left.levels >= right.levels ? left : right;
    const result = { levels: longest.levels + 1, path: [...longest.path, gate.label] };
    memo.set(id, result);
    return result;
  }

  let critical;
  for (const output of top.outs) {
    for (let bit = 0; bit < output.width; bit++) {
      const label = pinLabel(output.pin, bit, output.width);
      const result = depth(signal(nets, name, output.pin, bit));
      if (!critical || result.levels > critical.levels) {
        critical = { ...result, output: label };
      }
    }
  }
  if (!critical) throw new Error(`${name}: 出力ピンがありません。`);
  return { name, file, nandCount: gates.length, maxLevels: critical.levels,
    criticalPath: [...critical.path, critical.output], dependencies: Object.fromEntries(dependencies) };
}

export function formatAnalysis(result, showPath = false) {
  const lines = [
    `${result.name} 回路解析`,
    `NAND数: ${result.nandCount}`,
    `最大論理段数: ${result.maxLevels}`,
    `クリティカルパス: ${result.criticalPath[0]} -> ${result.criticalPath.at(-1)}`,
  ];
  if (showPath) lines.push("経路:", ...result.criticalPath.map((step) => `  ${step}`));
  for (const [part, source] of Object.entries(result.dependencies)) lines.push(`DEP ${part}: ${source}`);
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values, positionals } = parseArgs({
      args: process.argv.slice(2), allowPositionals: true,
      options: { isolated: { type: "boolean" }, integrated: { type: "boolean" }, path: { type: "boolean" } },
    });
    if (positionals.length !== 1 || (values.isolated && values.integrated)) {
      throw new Error("使い方: npm run analyze -- Xor [--isolated|--integrated] [--path]");
    }
    const mode = values.integrated ? "integrated" : "isolated";
    console.log(formatAnalysis(await analyze(positionals[0], { mode }), values.path));
  } catch (error) {
    console.error(`FAIL  ${error.message}`);
    process.exitCode = 1;
  }
}
