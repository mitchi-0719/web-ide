import { join } from "node:path";

const hdl = (...chips) => chips.map((chip) => ["hdl", chip]);

// Keys are the official Nand2Tetris Project numbers.
export const lessons = {
  1: {
    title: "Boolean Logic",
    checks: hdl("Not", "And", "Or", "Xor", "Mux", "DMux", "Not16", "And16", "Or16",
      "Mux16", "Or8Way", "Mux4Way16", "Mux8Way16", "DMux4Way", "DMux8Way"),
  },
  2: { title: "Boolean Arithmetic", checks: hdl("HalfAdder", "FullAdder", "Add16", "Inc16", "ALU") },
  3: { title: "Sequential Logic", checks: hdl("Bit", "Register", "PC", "RAM8", "RAM64", "RAM512", "RAM4K", "RAM16K") },
  4: { title: "Hack Assembly", checks: [["cpu", "Add"], ["cpu", "KeyPixel"], ["cpu", "Mult"], ["cpu", "Fill"]] },
  5: { title: "Computer Architecture", checks: [...hdl("CPU", "Memory"), ["computer", "Add"]] },
  6: { title: "Assembler", checks: ["Add", "MaxL", "Max", "RectL", "Rect", "PongL", "Pong"].map((name) => ["assembler", name]) },
  7: { title: "VM I: Stack Arithmetic", checks: ["SimpleAdd", "StackTest", "BasicTest", "PointerTest", "StaticTest"].map((name) => ["vm7", name]) },
  8: { title: "VM II: Program Control", checks: ["BasicLoop", "FibonacciSeries", "SimpleFunction", "NestedCall", "FibonacciElement", "StaticsTest"].map((name) => ["vm8", name]) },
  9: { title: "High-Level Programming", checks: [["jack", "Movement"], ["jack", "Board"]] },
  10: { title: "Compiler I: Syntax Analysis", checks: ["ArrayTest", "ExpressionLessSquare", "Square"].map((name) => ["syntax", name]) },
  11: { title: "Compiler II: Code Generation", checks: ["Seven", "ConvertToBin", "Square", "Average", "Pong", "ComplexArrays"].map((name) => ["pending", name, "自作Jackコンパイラの実行検証は未対応"]) },
  12: { title: "Operating System", checks: ["Math", "String", "Array", "Output", "Screen", "Keyboard", "Memory", "Sys"].map((name) => ["pending", name, "自作OSクラスの実行検証は未対応"]) },
};

export const lessonDirectory = (number) => join("seminar", `lesson-${number}`);
export const exerciseName = ([command, name]) => command === "computer" ? "Computer" : name;

export function exerciseDirectory(command, name) {
  const lesson = Object.keys(lessons).find((number) => lessons[number].checks.some(
    (check) => (check[0] === command || (command === "hdl" && check[0] === "computer")) && exerciseName(check) === name,
  ));
  return lesson === undefined ? undefined : join(lessonDirectory(lesson), name);
}
