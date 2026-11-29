import { readFile, writeFile } from "node:fs/promises";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node Assembler.mjs input.asm output.hack");

const comp = {
  "0":"0101010", "1":"0111111", "-1":"0111010", D:"0001100", A:"0110000",
  "!D":"0001101", "!A":"0110001", "-D":"0001111", "-A":"0110011",
  "D+1":"0011111", "A+1":"0110111", "D-1":"0001110", "A-1":"0110010",
  "D+A":"0000010", "D-A":"0010011", "A-D":"0000111", "D&A":"0000000", "D|A":"0010101",
  M:"1110000", "!M":"1110001", "-M":"1110011", "M+1":"1110111", "M-1":"1110010",
  "D+M":"1000010", "D-M":"1010011", "M-D":"1000111", "D&M":"1000000", "D|M":"1010101",
};
const jump = { "":0, JGT:1, JEQ:2, JGE:3, JLT:4, JNE:5, JLE:6, JMP:7 };
const symbols = new Map([["SP",0],["LCL",1],["ARG",2],["THIS",3],["THAT",4],["SCREEN",16384],["KBD",24576]]);
for (let i = 0; i < 16; i++) symbols.set(`R${i}`, i);
const lines = (await readFile(input, "utf8")).split(/\r?\n/)
  .map((line) => line.split("//", 1)[0].replace(/\s/g, "")).filter(Boolean);
let address = 0;
for (const line of lines) {
  if (line.startsWith("(") && line.endsWith(")")) {
    const label = line.slice(1, -1);
    if (symbols.has(label)) throw new Error(`Duplicate symbol: ${label}`);
    symbols.set(label, address);
  } else address++;
}
let nextVariable = 16;
const words = [];
for (const line of lines) {
  if (line.startsWith("(")) continue;
  if (line.startsWith("@")) {
    const symbol = line.slice(1);
    let value;
    if (/^\d+$/.test(symbol)) value = Number(symbol);
    else {
      if (!/^[A-Za-z_.$:][\w.$:]*$/.test(symbol)) throw new Error(`Invalid symbol: ${symbol}`);
      if (!symbols.has(symbol)) symbols.set(symbol, nextVariable++);
      value = symbols.get(symbol);
    }
    if (value < 0 || value > 32767) throw new Error(`A-instruction out of range: ${line}`);
    words.push(value.toString(2).padStart(16, "0"));
    continue;
  }
  const [destination, calculationAndJump] = line.includes("=") ? line.split("=") : ["", line];
  const [calculation, branch = ""] = calculationAndJump.split(";");
  const bits = comp[calculation];
  if (!bits || jump[branch] === undefined || /[^ADM]/.test(destination)) throw new Error(`Invalid instruction: ${line}`);
  const dest = (destination.includes("A") ? 4 : 0) + (destination.includes("D") ? 2 : 0) + (destination.includes("M") ? 1 : 0);
  words.push(`111${bits}${dest.toString(2).padStart(3,"0")}${jump[branch].toString(2).padStart(3,"0")}`);
}
await writeFile(output, words.join("\n") + "\n");
