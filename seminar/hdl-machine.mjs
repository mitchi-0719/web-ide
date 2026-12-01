import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { HDL } from "@nand2tetris/simulator/languages/hdl.js";

// Compile HDL wiring into a flat bit netlist. Only physical storage and NAND
// are primitives; CPU, ALU, PC and the student's other logic remain HDL.
export async function compileComputer(root, words, { framePc } = {}) {
  let cpuScope;
  const ids = new Map(),
    parent = [],
    nodes = [],
    definitions = new Map(),
    dependencies = new Map();
  const id = (name) => {
    if (!ids.has(name)) {
      ids.set(name, parent.length);
      parent.push(parent.length);
    }
    return ids.get(name);
  };
  const find = (n) => (parent[n] === n ? n : (parent[n] = find(parent[n])));
  const union = (a, b) => {
    parent[find(a)] = find(b);
  };
  const net = (scope, pin, bit = 0) => id(`${scope}:${pin}[${bit}]`);
  const signatures = {
    Nand: ["a,b", "out"],
    DFF: ["in", "out"],
    ARegister: ["in[16],load", "out[16]"],
    DRegister: ["in[16],load", "out[16]"],
    RAM16K: ["in[16],load,address[14]", "out[16]"],
    ROM32K: ["address[15]", "out[16]"],
    Screen: ["in[16],load,address[13]", "out[16]"],
    Keyboard: ["", "out[16]"],
  };
  async function definition(name) {
    if (definitions.has(name)) return definitions.get(name);
    let ast;
    if (signatures[name]) {
      const [ins, outs] = signatures[name];
      ast = unwrap(
        HDL.parse(
          `CHIP ${name} { ${ins ? `IN ${ins};` : ""} OUT ${outs}; PARTS: BUILTIN ${name}; }`,
        ),
      );
      dependencies.set(name, "BUILTIN (hardware primitive)");
    } else {
      for (const lesson of [5, 3, 2, 1]) {
        const file = join(
          root,
          "seminar",
          `lesson-${lesson}`,
          name,
          `${name}.hdl`,
        );
        try {
          ast = unwrap(HDL.parse(await readFile(file, "utf8")));
          dependencies.set(name, file);
          break;
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
      }
      if (!ast) throw new Error(`Missing HDL: ${name}`);
      if (
        ast.name.value !== name ||
        ast.parts === "BUILTIN" ||
        !ast.parts.length
      )
        throw new Error(`Student HDL required: ${name}`);
    }
    definitions.set(name, ast);
    return ast;
  }
  async function expand(name, scope, ancestors = []) {
    if (ancestors.includes(name)) throw new Error(`Recursive HDL: ${name}`);
    if (name === "CPU") cpuScope = scope;
    const ast = await definition(name);
    const portMap = new Map(
      [...ast.ins, ...ast.outs].map((p) => [p.pin, p.width]),
    );
    for (const p of [...ast.ins, ...ast.outs])
      for (let i = 0; i < p.width; i++) net(scope, p.pin, i);
    if (signatures[name]) {
      const pins = Object.fromEntries(
        [...ast.ins, ...ast.outs].map((p) => [
          p.pin,
          Array.from({ length: p.width }, (_, i) => net(scope, p.pin, i)),
        ]),
      );
      nodes.push({ name, scope, pins });
      return ast;
    }
    for (const [index, part] of ast.parts.entries()) {
      const child = await definition(part.name),
        childScope = `${scope}/${part.name}#${index}`;
      const ports = new Map(
        [...child.ins, ...child.outs].map((p) => [p.pin, p.width]),
      );
      for (const wire of part.wires) {
        const width = ports.get(wire.lhs.pin);
        if (!width) throw new Error(`Unknown pin ${part.name}.${wire.lhs.pin}`);
        const start = wire.lhs.start ?? 0,
          end = wire.lhs.end ?? width - 1;
        if (start < 0 || end >= width || start > end)
          throw new Error("Invalid pin slice");
        const rhsStart = wire.rhs.start ?? 0;
        if (
          wire.rhs.end !== undefined &&
          wire.rhs.end - rhsStart !== end - start
        )
          throw new Error("Pin width mismatch");
        if (
          portMap.has(wire.rhs.pin) &&
          rhsStart + end - start >= portMap.get(wire.rhs.pin)
        )
          throw new Error("Pin width mismatch");
        for (let i = start; i <= end; i++)
          union(
            net(childScope, wire.lhs.pin, i),
            ["true", "false"].includes(wire.rhs.pin)
              ? net("$", wire.rhs.pin)
              : net(scope, wire.rhs.pin, rhsStart + i - start),
          );
      }
      await expand(part.name, childScope, [...ancestors, name]);
    }
    return ast;
  }
  net("$", "true");
  net("$", "false");
  await expand("Computer", "Computer");
  const canonical = new Map();
  const idx = (n) => {
    const r = find(n);
    if (!canonical.has(r)) canonical.set(r, canonical.size);
    return canonical.get(r);
  };
  for (const node of nodes)
    for (const [pin, bits] of Object.entries(node.pins))
      node.pins[pin] = bits.map(idx);
  const constants = new Map([
    [idx(net("$", "false")), 0],
    [idx(net("$", "true")), 1],
    [idx(net("Computer", "reset")), 0],
  ]);
  const driver = new Map();
  for (const node of nodes)
    for (const out of node.pins.out) {
      if (driver.has(out) || constants.has(out))
        throw new Error(`Multiple drivers: ${node.scope}`);
      driver.set(out, node);
    }
  const order = [],
    seen = new Set(),
    visiting = new Set();
  const inputs = (node) =>
    node.name === "Nand"
      ? [...node.pins.a, ...node.pins.b]
      : ["RAM16K", "Screen", "ROM32K"].includes(node.name)
        ? node.pins.address
        : [];
  function visit(node) {
    if (seen.has(node)) return;
    if (visiting.has(node)) throw new Error("Combinational HDL cycle");
    visiting.add(node);
    for (const n of inputs(node)) {
      if (constants.has(n)) continue;
      const source = driver.get(n);
      if (!source) throw new Error(`Undriven pin: ${node.scope}`);
      visit(source);
    }
    visiting.delete(node);
    seen.add(node);
    order.push(node);
  }
  for (const node of nodes) visit(node);
  for (const node of nodes)
    for (const bits of Object.values(node.pins))
      for (const n of bits)
        if (!constants.has(n) && !driver.has(n))
          throw new Error(`Undriven HDL: ${node.scope}`);
  const v = new Uint8Array(canonical.size),
    memories = [],
    state = [];
  const read = (bits) =>
    bits.map((n, i) => `(v[${n}]${i ? `<<${i}` : ""})`).join("|");
  const assign = (bits, expr) =>
    `t=(${expr});` + bits.map((n, i) => `v[${n}]=(t>>>${i})&1;`).join("");
  const lines = [...constants].map(([n, value]) => `v[${n}]=${value};`);
  const commits = [];
  let keyboard, screen, ram;
  for (const node of order) {
    const p = node.pins;
    if (node.name === "Nand") {
      lines.push(`v[${p.out[0]}]=1^(v[${p.a[0]}]&v[${p.b[0]}]);`);
      continue;
    }
    if (node.name === "Keyboard") {
      keyboard = memories.length;
      memories.push(new Uint16Array(1));
      lines.push(assign(p.out, `mem[${keyboard}][0]`));
      continue;
    }
    if (["DFF", "ARegister", "DRegister"].includes(node.name)) {
      const s = state.length;
      state.push(0);
      lines.push(assign(p.out, `state[${s}]`));
      commits.push(
        `next[${s}]=${p.load ? `v[${p.load[0]}]?(${read(p.in)}):state[${s}]` : `(${read(p.in)})`};`,
      );
      continue;
    }
    const m = memories.length;
    memories.push(
      node.name === "ROM32K"
        ? Uint16Array.from(words)
        : new Uint16Array(node.name === "RAM16K" ? 16384 : 8192),
    );
    lines.push(assign(p.out, `mem[${m}][${read(p.address)}]??0`));
    if (node.name === "Screen") screen = m;
    if (node.name === "RAM16K") ram = m;
    if (p.load)
      commits.push(
        `if(v[${p.load[0]}])mem[${m}][${read(p.address)}]=${read(p.in)};`,
      );
  }
  if (screen === undefined || keyboard === undefined || ram === undefined)
    throw new Error("Computer must connect Screen, Keyboard and RAM16K");
  const evaluators = [];
  for (let i = 0; i < lines.length; i += 64)
    evaluators.push(
      new Function(
        "v",
        "mem",
        "state",
        `let t;${lines.slice(i, i + 64).join("\n")}`,
      ),
    );
  const evaluate = (v, mem, state) => {
    for (const evaluator of evaluators) evaluator(v, mem, state);
  };
  const commit = new Function("v", "mem", "state", "next", commits.join("\n"));
  const registers = Uint16Array.from(state),
    next = Uint16Array.from(state);
  let cycles = 0;
  const cpuAddress = cpuScope
    ? Array.from({ length: 15 }, (_, i) => idx(net(cpuScope, "addressM", i)))
    : undefined;
  const cpuInstruction = cpuScope
    ? Array.from({ length: 16 }, (_, i) => idx(net(cpuScope, "instruction", i)))
    : undefined;
  const cpuPc = cpuScope
    ? Array.from({ length: 15 }, (_, i) => idx(net(cpuScope, "pc", i)))
    : undefined;
  let sampled = false,
    released = false;
  const bus = (bits) => bits.reduce((word, n, i) => word | (v[n] << i), 0);
  let frames = 0;
  let displayedScreen = new Array(8192).fill(0);
  return {
    dependencies,
    step(count = 1) {
      for (let i = 0; i < count; i++) {
        evaluate(v, memories, registers);
        if (framePc !== undefined && cpuPc && bus(cpuPc) === framePc) {
          displayedScreen = Array.from(memories[screen]);
          frames++;
        }
        commit(v, memories, registers, next);
        registers.set(next);
        cycles++;
        if (
          cpuAddress &&
          bus(cpuAddress) === 24576 &&
          (bus(cpuInstruction) & 0x9000) === 0x9000
        ) {
          sampled = true;
          if (released) memories[keyboard][0] = 0;
        }
      }
    },
    key(value) {
      if (value) {
        memories[keyboard][0] = value;
        sampled = false;
        released = false;
      } else {
        released = true;
        if (sampled || !cpuAddress) memories[keyboard][0] = 0;
      }
    },
    snapshot() {
      return {
        cycles,
        pc: cpuPc ? bus(cpuPc) : 0,
        frames,
        screen:
          framePc === undefined
            ? Array.from(memories[screen])
            : displayedScreen,
      };
    },
    ram: memories[ram],
    close() {},
  };
}
