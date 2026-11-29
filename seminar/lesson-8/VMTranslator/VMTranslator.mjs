import { readFile, writeFile, readdir, stat } from "node:fs/promises";
import { basename, join } from "node:path";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node VMTranslator.mjs input.vm output.asm");
const directory = (await stat(input)).isDirectory();
const files = directory ? (await readdir(input)).filter((name) => name.endsWith(".vm")).sort().map((name) => join(input, name)) : [input];
const asm = [];
let serial = 0;
let file = "";
let currentFunction = "";
const emit = (...lines) => asm.push(...lines);
const pushD = () => emit("@SP", "A=M", "M=D", "@SP", "M=M+1");
const popD = () => emit("@SP", "AM=M-1", "D=M");
const segment = { local:"LCL", argument:"ARG", this:"THIS", that:"THAT" };
function call(name, count) {
  const ret = `RETURN.${serial++}`;
  emit(`@${ret}`, "D=A"); pushD();
  for (const register of ["LCL", "ARG", "THIS", "THAT"]) { emit(`@${register}`, "D=M"); pushD(); }
  emit("@SP", "D=M", `@${count + 5}`, "D=D-A", "@ARG", "M=D",
    "@SP", "D=M", "@LCL", "M=D", `@${name}`, "0;JMP", `(${ret})`);
}
if (directory) { emit("@256", "D=A", "@SP", "M=D"); call("Sys.init", 0); }
for (const source of files) {
file = basename(source, ".vm");
currentFunction = "";
const lines = (await readFile(source, "utf8")).split(/\r?\n/)
  .map((line) => line.split("//", 1)[0].trim()).filter(Boolean);
for (const line of lines) {
  const [op, kind, indexText] = line.split(/\s+/);
  const index = Number(indexText);
  if (op === "push" || op === "pop") {
    if (!Number.isInteger(index) || index < 0) throw new Error(`Invalid index: ${line}`);
    if (kind === "constant" && op === "push") emit(`@${index}`, "D=A", ...[]);
    else if (segment[kind]) {
      emit(`@${index}`, "D=A", `@${segment[kind]}`, "A=D+M");
      if (op === "push") emit("D=M");
      else emit("D=A", "@R13", "M=D");
    } else if (kind === "temp" || kind === "pointer") {
      if (kind === "temp" && index > 7 || kind === "pointer" && index > 1) throw new Error(`Index out of range: ${line}`);
      emit(`@${(kind === "temp" ? 5 : 3) + index}`);
      if (op === "push") emit("D=M");
      else emit("D=A", "@R13", "M=D");
    } else if (kind === "static") {
      emit(`@${file}.${index}`);
      if (op === "push") emit("D=M");
      else emit("D=A", "@R13", "M=D");
    } else throw new Error(`Unknown segment: ${line}`);
    if (op === "push") pushD();
    else { popD(); emit("@R13", "A=M", "M=D"); }
    continue;
  }
  if (["add", "sub", "and", "or"].includes(op)) {
    popD(); emit("@SP", "A=M-1", `M=${{add:"D+M",sub:"M-D",and:"D&M",or:"D|M"}[op]}`);
  } else if (["neg", "not"].includes(op)) {
    emit("@SP", "A=M-1", `M=${op === "neg" ? "-M" : "!M"}`);
  } else if (["eq", "gt", "lt"].includes(op)) {
    const yes = `TRUE.${serial}`, done = `DONE.${serial}`;
    serial++;
    popD(); emit("@SP", "A=M-1", "D=M-D", `@${yes}`, `D;J${{eq:"EQ",gt:"GT",lt:"LT"}[op]}`,
      "@SP", "A=M-1", "M=0", `@${done}`, "0;JMP", `(${yes})`, "@SP", "A=M-1", "M=-1", `(${done})`);
  } else if (op === "label") {
    emit(`(${currentFunction ? currentFunction + "$" : ""}${kind})`);
  } else if (op === "goto" || op === "if-goto") {
    if (op === "if-goto") popD();
    emit(`@${currentFunction ? currentFunction + "$" : ""}${kind}`, op === "goto" ? "0;JMP" : "D;JNE");
  } else if (op === "function") {
    currentFunction = kind;
    emit(`(${kind})`);
    for (let i = 0; i < index; i++) { emit("D=0"); pushD(); }
  } else if (op === "call") {
    call(kind, index);
  } else if (op === "return") {
    emit("@LCL", "D=M", "@R13", "M=D", "@5", "A=D-A", "D=M", "@R14", "M=D");
    popD(); emit("@ARG", "A=M", "M=D", "@ARG", "D=M+1", "@SP", "M=D");
    for (const register of ["THAT", "THIS", "ARG", "LCL"]) {
      emit("@R13", "AM=M-1", "D=M", `@${register}`, "M=D");
    }
    emit("@R14", "A=M", "0;JMP");
  } else throw new Error(`Unknown VM command: ${line}`);
}
}
await writeFile(output, asm.join("\n") + "\n");
