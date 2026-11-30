import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { NodeFileSystem } from "@davidsouther/jiffies/fs_node.ts";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { build } from "@nand2tetris/simulator/chip/builder.js";
import { hasBuiltinChip } from "@nand2tetris/simulator/chip/builtins/index.js";
import { ROM } from "@nand2tetris/simulator/cpu/memory.js";
import { compare } from "@nand2tetris/simulator/compare.js";
import { CMP } from "@nand2tetris/simulator/languages/cmp.js";
import { HDL } from "@nand2tetris/simulator/languages/hdl.js";
import { TST } from "@nand2tetris/simulator/languages/tst.js";
import { loadAsm } from "@nand2tetris/simulator/loader.js";
import { ChipTest } from "@nand2tetris/simulator/test/chiptst.js";
import { CPUTest } from "@nand2tetris/simulator/test/cputst.js";
import { testJack } from "./jack.mjs";
import { exerciseDirectory, exerciseName, lessonDirectory, lessons } from "./lessons.mjs";
import { softwareFiles, testSoftware } from "./software.mjs";

const read = (file) => readFile(file, "utf8");

async function compareOutput(expectedFile, output) {
  const differences = compare(
    unwrap(CMP.parse(await read(expectedFile))),
    unwrap(CMP.parse(output)),
  );
  if (differences.length) {
    const { row, col, a, b } = differences[0];
    throw new Error(`Mismatch at row ${row + 1}, column ${col + 1}: expected ${a}, got ${b}`);
  }
}

function sourcePath(input, command, extension) {
  if (!input) throw new Error(`Expected a ${extension} source file`);
  const file = input.endsWith(extension) ? input : input + extension;
  if (basename(input) !== input || input.endsWith(extension)) return file;
  const directory = exerciseDirectory(command, input);
  return directory ? join(directory, file) : file;
}

function hackText(words) {
  return words.map((word) => (word & 0xffff).toString(2).padStart(16, "0")).join("\n") + "\n";
}

function findKeyboard(chip) {
  if (chip.name === "Keyboard" && typeof chip.setKey === "function") return chip;
  for (const part of chip.parts) {
    const keyboard = findKeyboard(part);
    if (keyboard) return keyboard;
  }
}

function driveMemoryKeyboard(test, chip) {
  const tick = test.tick.bind(test);
  let key = "";
  let ticks = 0;
  test.echo = (message) => {
    const requestedKey = message.match(/hold down (?:the )?'([A-Z])'/i);
    if (!requestedKey) return;
    key = requestedKey[1];
    const keyboard = findKeyboard(chip);
    if (!keyboard) throw new Error(`Memory test needs a Keyboard chip for key ${key}`);
    keyboard.setKey(key.charCodeAt(0));
    ticks = 0;
  };
  test.clearEcho = () => { key = ""; };
  test.tick = () => {
    if (key && ++ticks > 16) throw new Error(`Memory did not report keyboard input ${key} after 16 cycles`);
    tick();
  };
}

async function testHdl(hdlFile, testFile, cmpFile, mode, rom) {
  const name = basename(hdlFile, ".hdl");
  const parts = unwrap(HDL.parse(await read(hdlFile)));
  const dir = await realpath(dirname(resolve(hdlFile)));
  const fs = new NodeFileSystem(dir);
  const dependencies = new Map();
  const [lessonFolder, exercise, ...subdirs] = relative(resolve("seminar"), dir).split(sep);
  const lesson = exercise && !subdirs.length ? /^lesson-(\d+)$/.exec(lessonFolder)?.[1] : undefined;
  const previousLessons = Object.keys(lessons).filter((number) => Number(number) <= Number(lesson)).reverse();
  let dependencyFs = fs;
  if (mode === "isolated") dependencyFs = undefined;
  else if (mode === "integrated" || previousLessons.length) {
    dependencyFs = {
      async readFile(path) {
        const part = basename(path, ".hdl");
        const candidates = [...new Set([join(dir, basename(path)), ...previousLessons.map(
          (number) => resolve(lessonDirectory(number), part, basename(path)),
        )])];
        for (const [index, candidate] of candidates.entries()) {
          try {
            const source = await fs.readFile(candidate);
            if (mode === "integrated" && !dependencies.has(part)) {
              const builtin = HDL.parse(source).ok?.parts === "BUILTIN";
              dependencies.set(part, builtin ? `BUILTIN (${candidate})` : `LOCAL (${candidate})`);
            }
            return source;
          } catch (error) {
            if (error.code === "ENOENT" && index < candidates.length - 1) continue;
            const status = error.code === "ENOENT"
              ? (hasBuiltinChip(part) ? "BUILTIN (fallback)" : "MISSING")
              : `ERROR (${candidate}: ${error.code ?? error.message})`;
            if (mode === "integrated") dependencies.set(part, status);
            throw error;
          }
        }
      },
    };
    if (mode === "integrated" && parts.parts === "BUILTIN") dependencies.set(name, `BUILTIN (${resolve(hdlFile)})`);
  }

  let chip;
  try {
    chip = unwrap(await build({ parts, name, dir, fs: dependencyFs, localAncestors: new Set() }));
  } finally {
    for (const [part, source] of dependencies) console.log(`DEP ${part}: ${source}`);
  }

  try {
    const test = unwrap(ChipTest.from(unwrap(TST.parse(await read(testFile))), { dir }));
    if (name === "Memory" && basename(testFile) === "Memory.tst") driveMemoryKeyboard(test, chip);
    if (rom) {
      const loadROM = test.loadROM.bind(test);
      test.loadROM = async (filename) => {
        if (filename !== rom.filename) return loadROM(filename);
        rom.loaded = true;
        await chip.load({ readFile: async () => rom.contents }, filename);
      };
    }
    // The official Computer tests inspect the built-in PC state as PC[].
    // A student HDL PC exposes the same value through CPU.pc instead.
    if (name === "Computer") {
      const getVar = test.getVar.bind(test);
      test.getVar = (variable, offset) => variable === "PC"
        ? chip.parts.find((part) => part.name === "CPU")?.get("pc")?.busVoltage ?? 0
        : getVar(variable, offset);
    }
    test.with(chip).setFileSystem(fs);
    await test.run();
    if (rom && !rom.loaded) throw new Error(`Test must load ${rom.filename} in ROM32K`);
    await compareOutput(cmpFile, test.log());
  } finally {
    chip.remove();
  }
}

function verificationFiles(command, args) {
  if (command === "computer" && [0, 1, 4].includes(args.length)) {
    const [source = "Add", target = "Computer"] = args;
    const asm = sourcePath(source, "cpu", ".asm");
    const hdl = sourcePath(target, "hdl", ".hdl");
    const stem = basename(asm, ".asm");
    const [test = join(dirname(hdl), `Computer${stem}.tst`), cmp = test.replace(/\.tst$/, ".cmp")] = args.slice(2);
    return [asm, hdl, test, cmp];
  }
  if (command === "cpu" && [1, 3].includes(args.length)) {
    const asm = sourcePath(args[0], "cpu", ".asm");
    const fill = sourcePath("Fill", "cpu", ".asm");
    const defaultTest = resolve(asm) === resolve(fill)
      ? join(dirname(fill), "FillAutomatic.tst") : asm.replace(/\.asm$/, ".tst");
    const [testFile = defaultTest, cmpFile = testFile.replace(/\.tst$/, ".cmp")] = args.slice(1);
    if (!asm.endsWith(".asm") || !testFile.endsWith(".tst") || !cmpFile.endsWith(".cmp")) {
      throw new Error("Expected .asm, .tst and .cmp files");
    }
    return [asm, testFile, cmpFile];
  }
  if (command === "hdl" && (args.length === 1 || args.length === 3)) {
    const hdl = sourcePath(args[0], "hdl", ".hdl");
    const [test = hdl.replace(/\.hdl$/, ".tst"), cmp = test.replace(/\.tst$/, ".cmp")] = args.slice(1);
    if (!hdl.endsWith(".hdl") || !test.endsWith(".tst") || !cmp.endsWith(".cmp")) {
      throw new Error("Expected .hdl, .tst and .cmp files");
    }
    return [hdl, test, cmp];
  }
  if (command === "jack" && args.length === 1) {
    const [name] = args;
    const directory = exerciseDirectory("jack", name);
    if (!directory) throw new Error(`Unknown Jack exercise: ${name}`);
    const hasTetris = name === "Board" && ["Game", "Piece"].some((part) =>
      existsSync(join(directory, `${part}.jack`)));
    const classes = name === "Board"
      ? ["Board", ...(hasTetris ? ["Game", "Piece"] : []), "Main", "Check"]
      : [name, "Main", "Check"];
    const files = classes.map((className) => join(directory, `${className}.jack`));
    if (name === "Board") files.push(join(exerciseDirectory("jack", "Movement"), "Movement.jack"));
    return files;
  }
  throw new Error("使い方は README.md の npm コマンド一覧を参照してください。");
}

async function missingFiles(files) {
  const missing = [];
  for (const file of files) {
    try {
      if (!(await stat(file)).isFile()) missing.push(file);
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      missing.push(file);
    }
  }
  return missing;
}

async function runLesson(number, mode, exercise) {
  if (!Object.hasOwn(lessons, number)) {
    throw new Error(`対応する公式 Project 番号を指定してください（${Object.keys(lessons).join("、")}）。`);
  }
  const { title } = lessons[number];
  const checks = lessons[number].checks.filter((check) => !exercise || exerciseName(check) === exercise);
  if (!checks.length) throw new Error(`Lesson ${number} に課題 ${exercise} はありません。`);
  console.log(`Lesson ${number}: ${title}`);
  const counts = { PASS: 0, FAIL: 0, SKIP: 0 };
  for (const [command, ...args] of checks) {
    const label = command === "computer" ? `Computer (${args[0]})` : args[0];
    let status = "FAIL";
    let details;
    try {
      if (command === "pending") {
        status = "SKIP";
        details = [args[1]];
      } else if (["assembler", "vm7", "vm8", "syntax", "compiler", "os"].includes(command)) {
        const missing = await missingFiles(await softwareFiles(command, args[0]));
        if (missing.length) {
          status = "SKIP";
          details = missing.map((file) => `Missing file: ${file}`);
        } else {
          await testSoftware(command, args[0]);
          status = "PASS";
          details = [];
        }
      } else {
        const missing = await missingFiles(verificationFiles(command, args));
        if (missing.length) {
          status = "SKIP";
          details = missing.map((file) => `Missing file: ${file}`);
        } else {
          const dependencyMode = mode ?? (command === "computer" ? "integrated" : "isolated");
          const flags = ["hdl", "computer"].includes(command) ? [`--${dependencyMode}`, "--"] : [];
          // Each test gets its own simulator state, even after a failed chip build.
          const result = spawnSync(process.execPath, [import.meta.filename, command, ...flags, ...args], { encoding: "utf8" });
          if (result.error) throw result.error;
          status = result.status === 0 ? "PASS" : "FAIL";
          details = `${result.stdout}${result.stderr}`.trim().split("\n")
            .filter((line) => line && !line.startsWith("PASS "));
          if (result.signal) details.push(`Test process terminated by ${result.signal}`);
        }
      }
    } catch (error) {
      details = [error.message];
    }
    counts[status]++;
    console.log(`${status}  ${label}`);
    for (const detail of details) console.log(`  ${detail}`);
  }
  const passed = checks.length > 0 && counts.PASS === checks.length;
  console.log(`\nPassed: ${counts.PASS}\nFailed: ${counts.FAIL}\nSkipped: ${counts.SKIP}\n\nResult: ${passed ? "PASS" : "FAIL"}`);
  return passed ? 0 : 1;
}

function dependencyOptions(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { isolated: { type: "boolean" }, integrated: { type: "boolean" } },
  });
  if (values.isolated && values.integrated) {
    throw new Error("--isolated と --integrated はどちらか一方を指定してください。");
  }
  const mode = values.isolated ? "isolated" : values.integrated ? "integrated" : undefined;
  return { mode, positionals };
}

async function main([command, ...args]) {
  let mode;
  if (["hdl", "computer", "lesson"].includes(command)) {
    ({ mode, positionals: args } = dependencyOptions(args));
  }
  if (command === "lesson" && [1, 2].includes(args.length)) return runLesson(args[0], mode, args[1]);
  if (command === "assemble" && [1, 2].includes(args.length)) {
    const source = sourcePath(args[0], "cpu", ".asm");
    const output = args[1] ?? source.replace(/\.asm$/, ".hack");
    if (!source.endsWith(".asm") || !output.endsWith(".hack")) {
      throw new Error("Expected an .asm input and a .hack output");
    }
    const words = await loadAsm(await read(source));
    await writeFile(output, hackText(words));
    console.log(`Assembled ${words.length} instructions into ${output}`);
    return;
  }

  const files = verificationFiles(command, args);
  if (command === "jack") {
    await testJack(files);
    console.log(`PASS ${args[0]} (Jack VM)`);
  } else if (command === "computer") {
    const [asm, hdl, test, cmp] = files;
    await testHdl(hdl, test, cmp, mode, {
      filename: `${basename(asm, ".asm")}.hack`,
      contents: hackText(await loadAsm(await read(asm))),
    });
    console.log(`PASS ${test}`);
  } else if (command === "cpu") {
    const [asm, testFile, cmpFile] = files;
    const words = await loadAsm(await read(asm));
    if (!words.length) throw new Error(`No instructions in ${asm}`);
    const test = unwrap(CPUTest.from(unwrap(TST.parse(await read(testFile))), {
      dir: resolve(asm),
      rom: new ROM(Int16Array.from(words)),
      requireLoad: false,
    }));
    await test.run();
    await compareOutput(cmpFile, test.log());
    console.log(`PASS ${testFile}`);
  } else {
    const [hdl, test, cmp] = files;
    await testHdl(hdl, test, cmp, mode);
    console.log(`PASS ${test}`);
  }
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
