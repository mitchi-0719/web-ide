import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { analyze } from "./analyze.mjs";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "nand-analyze-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return {
    root,
    async write(project, name, source) {
      const dir = join(root, "seminar", `lesson-${project}`, name);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, `${name}.hdl`), source);
    },
  };
}

test("NAND instances and the longest input-to-output path are counted", async (t) => {
  const files = await fixture(t);
  await files.write(1, "Xor", `CHIP Xor { IN a, b; OUT out; PARTS:
    Nand(a=a, b=b, out=n);
    Nand(a=a, b=n, out=left);
    Nand(a=b, b=n, out=right);
    Nand(a=left, b=right, out=out);
  }`);
  const result = await analyze("Xor", files);
  assert.equal(result.nandCount, 4);
  assert.equal(result.maxLevels, 3);
  assert.equal(result.criticalPath.length, 5);
  assert.equal(result.criticalPath.at(-1), "out");
});

test("isolated uses a fixed reference; integrated follows the local dependency", async (t) => {
  const files = await fixture(t);
  await files.write(1, "Xor", "CHIP Xor { IN a, b; OUT out; PARTS: Not(in=a, out=out); }");
  await files.write(1, "Not", `CHIP Not { IN in; OUT out; PARTS:
    Nand(a=in, b=in, out=n);
    Nand(a=n, b=n, out=out);
  }`);
  assert.equal((await analyze("Xor", files)).nandCount, 1);
  const integrated = await analyze("Xor", { ...files, mode: "integrated" });
  assert.equal(integrated.nandCount, 2);
  assert.match(integrated.dependencies.Not, /^LOCAL/);
  await files.write(1, "Not", "CHIP Not { IN in; OUT out; PARTS: }");
  await assert.rejects(analyze("Xor", { ...files, mode: "integrated" }), /未接続/);
  assert.equal((await analyze("Xor", files)).nandCount, 1);
});

test("output aliases and sliced buses share the same NAND gate", async (t) => {
  const files = await fixture(t);
  await files.write(1, "Xor", `CHIP Xor { IN a[2], b[2]; OUT out[2], flag; PARTS:
    Nand(a=a[0], b=b[0], out=out[0]);
    Nand(a=a[1], b=b[1], out=out[1], out=flag);
  }`);
  const result = await analyze("Xor", files);
  assert.equal(result.nandCount, 2);
  assert.equal(result.maxLevels, 1);
});

test("undriven outputs, cycles, and sequential references fail clearly", async (t) => {
  const files = await fixture(t);
  await files.write(1, "Xor", "CHIP Xor { IN a, b; OUT out; PARTS: }");
  await assert.rejects(analyze("Xor", files), /未接続/);
  await files.write(1, "Xor", `CHIP Xor { IN a, b; OUT out; PARTS:
    Nand(a=loop, b=a, out=loop);
    Nand(a=loop, b=b, out=out);
  }`);
  await assert.rejects(analyze("Xor", files), /ループ/);
  await files.write(1, "Xor", "CHIP Xor { IN a, b; OUT out; PARTS: DFF(in=a, out=out); }");
  await assert.rejects(analyze("Xor", files), /順序回路は計測対象外/);
});
