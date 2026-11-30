// Fixed structural references for BUILTIN dependencies. These define the
// measurement convention; they are not substituted into student HDL files.
const chip = (name, inputs, outputs, parts) =>
  `CHIP ${name} { IN ${inputs}; OUT ${outputs}; PARTS: ${parts.join(" ")} }`;
const bits = (count, make) => Array.from({ length: count }, (_, index) => make(index));

const references = {
  Nand: chip("Nand", "a, b", "out", ["BUILTIN Nand;"]),
  Not: chip("Not", "in", "out", ["Nand(a=in, b=in, out=out);"]),
  And: chip("And", "a, b", "out", [
    "Nand(a=a, b=b, out=n);", "Nand(a=n, b=n, out=out);",
  ]),
  Or: chip("Or", "a, b", "out", [
    "Nand(a=a, b=a, out=na);", "Nand(a=b, b=b, out=nb);",
    "Nand(a=na, b=nb, out=out);",
  ]),
  Xor: chip("Xor", "a, b", "out", [
    "Nand(a=a, b=b, out=n);", "Nand(a=a, b=n, out=left);",
    "Nand(a=b, b=n, out=right);", "Nand(a=left, b=right, out=out);",
  ]),
  Mux: chip("Mux", "a, b, sel", "out", [
    "Nand(a=sel, b=sel, out=notSel);",
    "Nand(a=a, b=notSel, out=left);",
    "Nand(a=b, b=sel, out=right);",
    "Nand(a=left, b=right, out=out);",
  ]),
  DMux: chip("DMux", "in, sel", "a, b", [
    "Not(in=sel, out=notSel);",
    "And(a=in, b=notSel, out=a);",
    "And(a=in, b=sel, out=b);",
  ]),
  HalfAdder: chip("HalfAdder", "a, b", "sum, carry", [
    "Xor(a=a, b=b, out=sum);", "And(a=a, b=b, out=carry);",
  ]),
  FullAdder: chip("FullAdder", "a, b, c", "sum, carry", [
    "HalfAdder(a=a, b=b, sum=first, carry=carry1);",
    "HalfAdder(a=first, b=c, sum=sum, carry=carry2);",
    "Or(a=carry1, b=carry2, out=carry);",
  ]),
};

for (const [name, part, inputs] of [
  ["Not16", "Not", "in[16]"],
  ["And16", "And", "a[16], b[16]"],
  ["Or16", "Or", "a[16], b[16]"],
  ["Xor16", "Xor", "a[16], b[16]"],
  ["Mux16", "Mux", "a[16], b[16], sel"],
]) {
  references[name] = chip(name, inputs, "out[16]", bits(16, (i) => {
    if (part === "Not") return `Not(in=in[${i}], out=out[${i}]);`;
    const select = part === "Mux" ? ", sel=sel" : "";
    return `${part}(a=a[${i}], b=b[${i}]${select}, out=out[${i}]);`;
  }));
}

references.Or8Way = chip("Or8Way", "in[8]", "out", [
  ...bits(4, (i) => `Or(a=in[${i * 2}], b=in[${i * 2 + 1}], out=p${i});`),
  "Or(a=p0, b=p1, out=left);", "Or(a=p2, b=p3, out=right);",
  "Or(a=left, b=right, out=out);",
]);
references.Mux4Way16 = chip("Mux4Way16", "a[16], b[16], c[16], d[16], sel[2]", "out[16]", [
  "Mux16(a=a, b=b, sel=sel[0], out=left);",
  "Mux16(a=c, b=d, sel=sel[0], out=right);",
  "Mux16(a=left, b=right, sel=sel[1], out=out);",
]);
references.Mux8Way16 = chip("Mux8Way16", "a[16], b[16], c[16], d[16], e[16], f[16], g[16], h[16], sel[3]", "out[16]", [
  "Mux4Way16(a=a, b=b, c=c, d=d, sel=sel[0..1], out=left);",
  "Mux4Way16(a=e, b=f, c=g, d=h, sel=sel[0..1], out=right);",
  "Mux16(a=left, b=right, sel=sel[2], out=out);",
]);
references.DMux4Way = chip("DMux4Way", "in, sel[2]", "a, b, c, d", [
  "DMux(in=in, sel=sel[1], a=left, b=right);",
  "DMux(in=left, sel=sel[0], a=a, b=b);",
  "DMux(in=right, sel=sel[0], a=c, b=d);",
]);
references.DMux8Way = chip("DMux8Way", "in, sel[3]", "a, b, c, d, e, f, g, h", [
  "DMux(in=in, sel=sel[2], a=left, b=right);",
  "DMux4Way(in=left, sel=sel[0..1], a=a, b=b, c=c, d=d);",
  "DMux4Way(in=right, sel=sel[0..1], a=e, b=f, c=g, d=h);",
]);
references.Add16 = chip("Add16", "a[16], b[16]", "out[16]", [
  "HalfAdder(a=a[0], b=b[0], sum=out[0], carry=c1);",
  ...bits(15, (index) => {
    const i = index + 1;
    return `FullAdder(a=a[${i}], b=b[${i}], c=c${i}, sum=out[${i}], carry=c${i + 1});`;
  }),
]);
references.Inc16 = chip("Inc16", "in[16]", "out[16]", [
  "HalfAdder(a=in[0], b=true, sum=out[0], carry=c1);",
  ...bits(15, (index) => {
    const i = index + 1;
    return `HalfAdder(a=in[${i}], b=c${i}, sum=out[${i}], carry=c${i + 1});`;
  }),
]);
references.ALU = chip("ALU", "x[16], y[16], zx, nx, zy, ny, f, no", "out[16], zr, ng", [
  "Mux16(a=x, b=false, sel=zx, out=xZero);",
  "Not16(in=xZero, out=xNeg);",
  "Mux16(a=xZero, b=xNeg, sel=nx, out=xProcessed);",
  "Mux16(a=y, b=false, sel=zy, out=yZero);",
  "Not16(in=yZero, out=yNeg);",
  "Mux16(a=yZero, b=yNeg, sel=ny, out=yProcessed);",
  "And16(a=xProcessed, b=yProcessed, out=andResult);",
  "Add16(a=xProcessed, b=yProcessed, out=addResult);",
  "Mux16(a=andResult, b=addResult, sel=f, out=raw);",
  "Not16(in=raw, out=rawNeg);",
  "Mux16(a=raw, b=rawNeg, sel=no, out=out, out[0..7]=low, out[8..15]=high, out[15]=ng);",
  "Or8Way(in=low, out=lowAny);", "Or8Way(in=high, out=highAny);",
  "Or(a=lowAny, b=highAny, out=any);", "Not(in=any, out=zr);",
]);

export function referenceHdl(name) {
  return references[name];
}
