// Project 11: compile every .jack file in a source directory to .vm files.
// Usage: node JackCompiler.mjs input-directory output-directory
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node JackCompiler.mjs input-directory output-directory");
console.error("TODO: implement the Jack compiler");
process.exitCode = 1;
