// Project 10: output Jack tokens or a parsed syntax tree as XML.
// Usage: node SyntaxAnalyzer.mjs tokens|parse input.jack output.xml
const [mode, input, output] = process.argv.slice(2);
if (!["tokens", "parse"].includes(mode) || !input || !output) {
  throw new Error("Usage: node SyntaxAnalyzer.mjs tokens|parse input.jack output.xml");
}
console.error("TODO: implement the Jack tokenizer and syntax analyzer");
process.exitCode = 1;
