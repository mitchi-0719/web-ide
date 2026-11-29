import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { compile } from "@nand2tetris/simulator/jack/compiler.js";
import { VM } from "@nand2tetris/simulator/languages/vm.js";
import { Vm } from "@nand2tetris/simulator/vm/vm.js";

const resultAddress = 8000;
const stepLimit = 200_000;

function compileJack(sources) {
  return Object.entries(compile(sources)).map(([name, vm]) => {
    if (typeof vm !== "string") throw new Error(`${name}.jack: ${vm.message}`);
    return { name, instructions: unwrap(VM.parse(vm)).instructions };
  });
}

export async function testJack(paths) {
  const sources = Object.fromEntries(await Promise.all(paths.map(async (path) =>
    [basename(path, ".jack"), await readFile(path, "utf8")],
  )));

  // Compile the interactive entry point, then run the finite checks in its place.
  compileJack(sources);
  const vm = unwrap(Vm.buildFromFiles(compileJack({
    ...sources,
    Main: `class Main {
      function void main() {
        do Memory.poke(${resultAddress}, Check.run());
        return;
      }
    }`,
  })));
  vm.RAM.set(resultAddress, -1);
  for (let steps = 0; steps < stepLimit; steps++) {
    const exit = vm.step();
    if (exit === undefined) continue;
    if (exit !== 0) throw new Error(`Jack VM exited with code ${exit}`);
    const result = vm.RAM.get(resultAddress);
    if (result !== 0) throw new Error(`Check.jack のケース ${result} が失敗しました。`);
    return;
  }
  throw new Error(`Jack VM did not finish within ${stepLimit} steps`);
}
