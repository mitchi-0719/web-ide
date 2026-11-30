import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileComputer } from "./hdl-machine.mjs";

test("HDL netlist executes clocked state and routes screen and keyboard", async () => {
  const root = await mkdtemp(join(tmpdir(), "hdl-game-"));
  try {
    const dir = join(root, "seminar/lesson-5/Computer");
    await mkdir(dir, { recursive: true });
    // An intentionally tiny HDL computer copies Keyboard into Screen on each edge.
    // Its gate must execute; using a built-in CPU would not perform this operation.
    await writeFile(
      join(dir, "Computer.hdl"),
      `CHIP Computer { IN reset; PARTS:
 Keyboard(out=k); Not(in=reset,out=enabled);
 Screen(in=k,load=enabled,address=false,out=unused);
 RAM16K(in=false,load=false,address=false,out=ram);
 }`,
    );
    const gateDir = join(root, "seminar/lesson-1/Not");
    await mkdir(gateDir, { recursive: true });
    await writeFile(
      join(gateDir, "Not.hdl"),
      "CHIP Not { IN in; OUT out; PARTS: Nand(a=in,b=in,out=out); }",
    );
    const m = await compileComputer(root, [0]);
    m.key(132);
    m.step();
    assert.equal(m.snapshot().screen[0], 132);
    m.key(130);
    m.step();
    assert.equal(m.snapshot().screen[0], 130);
    await writeFile(
      join(gateDir, "Not.hdl"),
      "CHIP Not { IN in; OUT out; PARTS: Nand(a=true,b=true,out=out); }",
    );
    const broken = await compileComputer(root, [0]);
    broken.key(132);
    broken.step();
    assert.equal(broken.snapshot().screen[0], 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
