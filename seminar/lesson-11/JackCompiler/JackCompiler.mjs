import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { unwrap } from "@davidsouther/jiffies/result.ts";
import { JACK } from "@nand2tetris/simulator/languages/jack.js";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node JackCompiler.mjs input-directory output-directory");
await mkdir(output, { recursive: true });
for (const file of (await readdir(input)).filter((name) => name.endsWith(".jack"))) {
  const cls = unwrap(JACK.parse(await readFile(join(input, file), "utf8")));
  const code = [];
  const emit = (line) => code.push(line);
  const classSymbols = new Map();
  const counts = { static:0, field:0 };
  for (const dec of cls.varDecs) for (const name of dec.names) {
    classSymbols.set(name, { type:dec.type.value, kind:dec.varType, index:counts[dec.varType]++ });
  }
  for (const sub of cls.subroutines) {
    const localSymbols = new Map();
    let argumentCount = sub.type === "method" ? 1 : 0;
    let localCount = 0;
    for (const parameter of sub.parameters) localSymbols.set(parameter.name, { type:parameter.type.value, kind:"argument", index:argumentCount++ });
    for (const dec of sub.body.varDecs) for (const name of dec.names) {
      localSymbols.set(name, { type:dec.type.value, kind:"local", index:localCount++ });
    }
    const lookup = (name) => localSymbols.get(name) ?? classSymbols.get(name);
    const segment = (symbol) => symbol.kind === "field" ? "this" : symbol.kind;
    const pushVar = (name) => {
      const symbol = lookup(name);
      if (!symbol) throw new Error(`Unknown variable: ${name}`);
      emit(`push ${segment(symbol)} ${symbol.index}`);
      return symbol;
    };
    const popVar = (name) => {
      const symbol = lookup(name);
      if (!symbol) throw new Error(`Unknown variable: ${name}`);
      emit(`pop ${segment(symbol)} ${symbol.index}`);
    };
    let labelId = 0;
    const label = (prefix) => `${cls.name.value}.${sub.name.value}$${prefix}${labelId++}`;
    function expression(expr) {
      term(expr.term);
      for (const { op, term:next } of expr.rest) {
        term(next);
        const operation = { "+":"add", "-":"sub", "&":"and", "|":"or", "<":"lt", ">":"gt", "=":"eq",
          "*":"call Math.multiply 2", "/":"call Math.divide 2" }[op];
        emit(operation);
      }
    }
    function call(node) {
      const full = node.name.value;
      const dot = full.indexOf(".");
      let target, args = 0;
      if (dot < 0) {
        emit("push pointer 0"); args++;
        target = `${cls.name.value}.${full}`;
      } else {
        const owner = full.slice(0, dot), method = full.slice(dot + 1);
        const symbol = lookup(owner);
        if (symbol) { pushVar(owner); args++; target = `${symbol.type}.${method}`; }
        else target = full;
      }
      for (const parameter of node.parameters) { expression(parameter); args++; }
      emit(`call ${target} ${args}`);
    }
    function term(node) {
      switch (node.termType) {
        case "numericLiteral": emit(`push constant ${node.value}`); break;
        case "stringLiteral":
          emit(`push constant ${node.value.length}`); emit("call String.new 1");
          for (const char of node.value) { emit(`push constant ${char.charCodeAt(0)}`); emit("call String.appendChar 2"); }
          break;
        case "keywordLiteral":
          if (node.value === "this") emit("push pointer 0");
          else { emit("push constant 0"); if (node.value === "true") emit("not"); }
          break;
        case "variable": pushVar(node.name); break;
        case "arrayAccess":
          pushVar(node.name.value); expression(node.index); emit("add");
          emit("pop pointer 1"); emit("push that 0"); break;
        case "groupedExpression": expression(node.expression); break;
        case "unaryExpression": term(node.term); emit(node.op === "-" ? "neg" : "not"); break;
        case "subroutineCall": call(node); break;
        default: throw new Error(`Unknown term: ${node.termType}`);
      }
    }
    function statements(items) {
      for (const item of items) switch (item.statementType) {
        case "letStatement":
          if (item.arrayIndex) {
            pushVar(item.name.value); expression(item.arrayIndex); emit("add");
            expression(item.value); emit("pop temp 0"); emit("pop pointer 1"); emit("push temp 0"); emit("pop that 0");
          } else { expression(item.value); popVar(item.name.value); }
          break;
        case "doStatement": call(item.call); emit("pop temp 0"); break;
        case "returnStatement":
          if (item.value) expression(item.value); else emit("push constant 0");
          emit("return"); break;
        case "ifStatement": {
          const alternative = label("IF_FALSE"), end = label("IF_END");
          expression(item.condition); emit("not"); emit(`if-goto ${alternative}`);
          statements(item.body);
          if (item.else.length) { emit(`goto ${end}`); emit(`label ${alternative}`); statements(item.else); emit(`label ${end}`); }
          else emit(`label ${alternative}`);
          break;
        }
        case "whileStatement": {
          const start = label("WHILE"), end = label("WHILE_END");
          emit(`label ${start}`); expression(item.condition); emit("not"); emit(`if-goto ${end}`);
          statements(item.body); emit(`goto ${start}`); emit(`label ${end}`);
          break;
        }
      }
    }
    emit(`function ${cls.name.value}.${sub.name.value} ${localCount}`);
    if (sub.type === "constructor") {
      emit(`push constant ${counts.field}`); emit("call Memory.alloc 1"); emit("pop pointer 0");
    } else if (sub.type === "method") { emit("push argument 0"); emit("pop pointer 0"); }
    statements(sub.body.statements);
  }
  await writeFile(join(output, `${basename(file, ".jack")}.vm`), code.join("\n") + "\n");
}
