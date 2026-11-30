import { readFile } from "node:fs/promises";
import { buildGame } from "./game.mjs";
import { compileComputer } from "./hdl-machine.mjs";
try {
  const built = await buildGame(process.cwd(), undefined, { check: true });
  const words = (await readFile(built.hack, "utf8"))
    .trim()
    .split(/\s+/)
    .map((w) => parseInt(w, 2));
  const machine = await compileComputer(process.cwd(), words);
  for (const [name, source] of machine.dependencies)
    console.log(`DEP ${name}: ${source}`);
  console.log(
    `ROM: ${built.instructions} words; running Check.jack on student HDL`,
  );
  for (let cycles = 0; cycles < 20_000_000; cycles += 10000) {
    machine.step(10000);
    const result = machine.ram[8000];
    if (result) {
      if (result !== 1) throw new Error(`Check.jack case ${result - 1} failed`);
      console.log(
        `PASS Tetris on student Computer (${machine.snapshot().cycles} cycles)`,
      );
      process.exit(0);
    }
  }
  throw new Error("Check.jack did not complete within 20000000 HDL cycles");
} catch (error) {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
}
