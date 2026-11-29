import { readFile, writeFile } from "node:fs/promises";

const [mode, input, output] = process.argv.slice(2);
if (!["tokens", "parse"].includes(mode) || !input || !output) {
  throw new Error("Usage: node SyntaxAnalyzer.mjs tokens|parse input.jack output.xml");
}
const source = await readFile(input, "utf8");
const keywords = new Set("class constructor function method field static var int char boolean void true false null this let do if else while return".split(" "));
const symbols = new Set("{}()[].,;+-*/&|<>=~".split(""));
const tokens = [];
for (let i = 0; i < source.length;) {
  if (/\s/.test(source[i])) { i++; continue; }
  if (source.startsWith("//", i)) { i = source.indexOf("\n", i); if (i < 0) break; continue; }
  if (source.startsWith("/*", i)) { i = source.indexOf("*/", i + 2); if (i < 0) throw new Error("Unclosed comment"); i += 2; continue; }
  const start = i;
  if (source[i] === '"') {
    i = source.indexOf('"', i + 1);
    if (i < 0) throw new Error("Unclosed string");
    tokens.push({ kind:"stringConstant", value:source.slice(start + 1, i++) });
  } else if (symbols.has(source[i])) tokens.push({ kind:"symbol", value:source[i++] });
  else if (/\d/.test(source[i])) {
    while (i < source.length && /\d/.test(source[i])) i++;
    tokens.push({ kind:"integerConstant", value:source.slice(start, i) });
  } else if (/[A-Za-z_]/.test(source[i])) {
    while (i < source.length && /\w/.test(source[i])) i++;
    const value = source.slice(start, i);
    tokens.push({ kind:keywords.has(value) ? "keyword" : "identifier", value });
  } else throw new Error(`Unexpected character at ${i}: ${source[i]}`);
}
const xml = (token) => `<${token.kind}> ${token.value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")} </${token.kind}>`;
let lines = [];
if (mode === "tokens") lines = ["<tokens>", ...tokens.map(xml), "</tokens>"];
else {
  let pos = 0;
  const peek = () => tokens[pos]?.value;
  const take = (value) => {
    const token = tokens[pos++];
    if (!token || (value !== undefined && token.value !== value)) throw new Error(`Expected ${value ?? "token"} near ${token?.value ?? "EOF"}`);
    lines.push(xml(token));
    return token;
  };
  const block = (name, body) => { lines.push(`<${name}>`); body(); lines.push(`</${name}>`); };
  const type = () => take();
  const expression = () => block("expression", () => {
    term();
    while (new Set(["+", "-", "*", "/", "&", "|", "<", ">", "="]).has(peek())) { take(); term(); }
  });
  const expressionList = () => block("expressionList", () => {
    if (peek() !== ")") { expression(); while (peek() === ",") { take(","); expression(); } }
  });
  const call = () => {
    take();
    if (peek() === ".") { take("."); take(); }
    take("("); expressionList(); take(")");
  };
  const term = () => block("term", () => {
    const token = tokens[pos];
    if (!token) throw new Error("Missing term");
    if (token.kind === "integerConstant" || token.kind === "stringConstant" ||
        ["true", "false", "null", "this"].includes(peek())) take();
    else if (["-", "~"].includes(peek())) { take(); term(); }
    else if (peek() === "(") { take("("); expression(); take(")"); }
    else if (tokens[pos + 1]?.value === "[") { take(); take("["); expression(); take("]"); }
    else if (["(", "."].includes(tokens[pos + 1]?.value)) call();
    else take();
  });
  const statements = () => block("statements", () => {
    while (["let", "if", "while", "do", "return"].includes(peek())) {
      const command = peek();
      block(`${command}Statement`, () => {
        take(command);
        if (command === "let") {
          take();
          if (peek() === "[") { take("["); expression(); take("]"); }
          take("="); expression(); take(";");
        } else if (command === "if" || command === "while") {
          take("("); expression(); take(")"); take("{"); statements(); take("}");
          if (command === "if" && peek() === "else") { take("else"); take("{"); statements(); take("}"); }
        } else if (command === "do") { call(); take(";"); }
        else { if (peek() !== ";") expression(); take(";"); }
      });
    }
  });
  const varDec = () => block("varDec", () => {
    take("var"); type(); take(); while (peek() === ",") { take(","); take(); } take(";");
  });
  const parameterList = () => block("parameterList", () => {
    if (peek() !== ")") { type(); take(); while (peek() === ",") { take(","); type(); take(); } }
  });
  const subroutineDec = () => block("subroutineDec", () => {
    take(); type(); take(); take("("); parameterList(); take(")");
    block("subroutineBody", () => { take("{"); while (peek() === "var") varDec(); statements(); take("}"); });
  });
  block("class", () => {
    take("class"); take(); take("{");
    while (["static", "field"].includes(peek())) block("classVarDec", () => {
      take(); type(); take(); while (peek() === ",") { take(","); take(); } take(";");
    });
    while (["constructor", "function", "method"].includes(peek())) subroutineDec();
    take("}");
  });
  if (pos !== tokens.length) throw new Error(`Unexpected trailing token: ${peek()}`);
}
await writeFile(output, lines.join("\n") + "\n");
