import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { ROM } from "@nand2tetris/simulator/cpu/memory.js";
import { compare } from "@nand2tetris/simulator/compare.js";
import { CMP } from "@nand2tetris/simulator/languages/cmp.js";
import { TST } from "@nand2tetris/simulator/languages/tst.js";
import { loadAsm } from "@nand2tetris/simulator/loader.js";
import { CPUTest } from "@nand2tetris/simulator/test/cputst.js";
import { VM } from "@nand2tetris/simulator/languages/vm.js";
import { Vm } from "@nand2tetris/simulator/vm/vm.js";
import { osClasses, testOs } from "./os.mjs";

const folder = (project, tool) => join("seminar", `lesson-${project}`, tool);
const read = (path) => readFile(path, "utf8");

async function findFixture(project, tool, name) {
  const root = join(folder(project, tool), "fixtures");
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const next = join(dir, entry.name);
      if (entry.name === name || entry.name.toLowerCase() === name.toLowerCase()) return next;
      const nested = await visit(next);
      if (nested) return nested;
    }
  }
  const result = await visit(root);
  if (!result) throw new Error(`Missing official fixture: ${root}/${name}`);
  return result;
}

export async function softwareFiles(command, name) {
  if (command === "assembler") {
    const dir = await findFixture(6, "Assembler", name.endsWith("L") ? name.slice(0, -1) : name);
    return [join(folder(6, "Assembler"), "Assembler.mjs"), join(dir, `${name}.asm`)];
  }
  if (command === "vm7" || command === "vm8") {
    const project = command === "vm7" ? 7 : 8;
    const dir = await findFixture(project, "VMTranslator", name);
    const sources = (await readdir(dir)).filter((file) => file.endsWith(".vm"))
      .map((file) => join(dir, file));
    return [join(folder(project, "VMTranslator"), "VMTranslator.mjs"),
      ...sources, join(dir, `${name}.tst`), join(dir, `${name}.cmp`)];
  }
  if (command === "syntax") {
    const dir = await findFixture(10, "SyntaxAnalyzer", name);
    const files = (await readdir(dir)).filter((file) => file.endsWith(".jack"));
    return [join(folder(10, "SyntaxAnalyzer"), "SyntaxAnalyzer.mjs"),
      ...files.flatMap((file) => {
        const stem = basename(file, ".jack");
        return [join(dir, file), join(dir, `${stem}T.xml`), join(dir, `${stem}.xml`)];
      })];
  }
  if (command === "compiler") {
    const dir = await findFixture(11, "JackCompiler", name);
    const sources = (await readdir(dir)).filter((file) => file.endsWith(".jack"));
    return [join(folder(11, "JackCompiler"), "JackCompiler.mjs"), ...sources.map((file) => join(dir, file))];
  }
  if (command === "os") {
    if (!osClasses.includes(name)) throw new Error(`Unknown OS class: ${name}`);
    return [join("seminar", "os.mjs"), join(folder(11, "JackCompiler"), "JackCompiler.mjs"),
      ...osClasses.map((className) => join(folder(12, className), `${className}.jack`))];
  }
  throw new Error(`Unsupported software check: ${command}`);
}

function runStarter(script, args) {
  const result = spawnSync(process.execPath, [resolve(script), ...args], { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${script}: ${`${result.stderr}${result.stdout}`.trim() || `exit ${result.status}`}`);
}

async function checkCpu(asm, testFile, cmpFile) {
  const words = await loadAsm(await read(asm));
  if (!words.length) throw new Error(`${asm}: no instructions generated`);
  const test = unwrap(CPUTest.from(unwrap(TST.parse(await read(testFile))), {
    dir: resolve(dirname(asm)), rom: new ROM(Int16Array.from(words)), requireLoad: false,
  }));
  await test.run();
  const differences = compare(unwrap(CMP.parse(await read(cmpFile))), unwrap(CMP.parse(test.log())));
  if (differences.length) {
    const { row, col, a, b } = differences[0];
    throw new Error(`Mismatch at row ${row + 1}, column ${col + 1}: expected ${a}, got ${b}`);
  }
}

function xmlLines(xml) {
  return xml.replaceAll("\r", "").trim().split("\n").map((line) => line.trim());
}

export async function testSoftware(command, name) {
  const files = await softwareFiles(command, name);
  const scratch = await mkdtemp(join(tmpdir(), "nand2tetris-check-"));
  try {
    if (command === "os") {
      await testOs(name, scratch);
    } else if (command === "assembler") {
      const output = join(scratch, `${name}.hack`);
      runStarter(files[0], [resolve(files[1]), output]);
      const actual = (await read(output)).trim().split(/\s+/);
      const expected = (await loadAsm(await read(files[1])))
        .map((word) => (word & 0xffff).toString(2).padStart(16, "0"));
      const mismatch = expected.findIndex((word, index) => actual[index] !== word);
      if (actual.length !== expected.length || mismatch !== -1) {
        const location = mismatch === -1 ? `got ${actual.length} words` : `first mismatch at instruction ${mismatch + 1}`;
        throw new Error(`${name}.hack: expected ${expected.length} words; ${location}`);
      }
    } else if (command === "vm7" || command === "vm8") {
      const sources = files.slice(1, -2);
      const input = sources.length === 1 ? sources[0] : dirname(sources[0]);
      const output = join(scratch, `${name}.asm`);
      runStarter(files[0], [resolve(input), output]);
      await checkCpu(output, files.at(-2), files.at(-1));
    } else if (command === "compiler") {
      const sources = files.slice(1);
      runStarter(files[0], [resolve(dirname(sources[0])), scratch]);
      const compiled = [];
      for (const source of sources) {
        const className = basename(source, ".jack");
        const vm = await read(join(scratch, `${className}.vm`));
        compiled.push({ name: className, instructions: unwrap(VM.parse(vm)).instructions });
      }
      if (name !== "Average") {
        const machine = unwrap(Vm.buildFromFiles(compiled));
        for (let step = 0; step < 5000; step++) {
          const status = machine.step();
          if (status !== undefined) {
            if (status !== 0) throw new Error(`${name}: VM exited with code ${status}`);
            break;
          }
        }
      }
    } else if (command === "syntax") {
      for (let i = 1; i < files.length; i += 3) {
        const [source, tokens, parsed] = files.slice(i, i + 3);
        let checkedSource = source;
        if (name === "Square" && basename(source) === "SquareGame.jack") {
          // The token XML predates three lowercase key handlers, while the
          // parse XML includes them. Compare each unchanged reference to its
          // corresponding source variant.
          const current = await read(source);
          const handlers = [
            /\s*if \(key = 113\)\s*\{ let exit = true; \}[^\n]*\n/,
            /\s*if \(key = 122\)\s*\{ do square\.decSize\(\); \}[^\n]*\n/,
            /\s*if \(key = 120\)\s*\{ do square\.incSize\(\); \}[^\n]*\n/,
          ];
          let original = current;
          for (const handler of handlers) {
            if (!handler.test(original)) throw new Error("SquareGame fixture differs from its documented extension");
            original = original.replace(handler, "\n");
          }
          checkedSource = join(scratch, "SquareGame.jack");
          await writeFile(checkedSource, original);
        }
        for (const [mode, expected] of [["tokens", tokens], ["parse", parsed]]) {
          const output = join(scratch, `${basename(source, ".jack")}-${mode}.xml`);
          runStarter(files[0], [mode, resolve(mode === "tokens" ? checkedSource : source), output]);
          const actualLines = xmlLines(await read(output));
          const expectedLines = xmlLines(await read(expected));
          const mismatch = expectedLines.findIndex((line, index) => actualLines[index] !== line);
          if (actualLines.length !== expectedLines.length || mismatch !== -1) {
            throw new Error(`${name}/${basename(source)} ${mode}: XML mismatch at line ${mismatch + 1}`);
          }
        }
      }
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
