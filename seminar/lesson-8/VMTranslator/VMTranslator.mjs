// Project 8: add program flow, functions, calls, returns, and bootstrap code.
// Input can be one .vm file or a directory containing several .vm files.
// Usage: node VMTranslator.mjs input.vm|directory output.asm
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node VMTranslator.mjs input.vm|directory output.asm");
console.error("TODO: implement the full VM translator");
process.exitCode = 1;
