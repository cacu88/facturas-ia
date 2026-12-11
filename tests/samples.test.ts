import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SAMPLES } from "../src/app/_tool/samples.ts";
import { checkFile } from "../src/lib/file-check.ts";

test("cada botón de ejemplo apunta a un archivo que existe y pasa el control", () => {
  for (const { file } of SAMPLES) {
    const bytes = new Uint8Array(readFileSync(new URL(`../public/samples/${file}`, import.meta.url)));
    assert.equal(checkFile(bytes).ok, true, file);
  }
});
