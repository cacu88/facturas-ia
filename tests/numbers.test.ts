import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAmount } from "../src/lib/numbers.ts";

test("entiende montos escritos como en Uruguay/Argentina y en inglés", () => {
  const cases: [string, number | null | undefined][] = [
    ["1220", 1220],
    ["1220,50", 1220.5],
    ["1.220,50", 1220.5],
    ["1220.5", 1220.5],
    ["1,220.50", 1220.5],
    ["1.500", 1500],
    ["1.234.567,8", 1234567.8],
    ["-50", -50],
    [" 12 345,6 ", 12345.6],
    ["", null],
    ["   ", null],
    ["abc", undefined],
    ["12,3,4", undefined],
    ["=1+1", undefined],
    ["1e5", undefined],
    ["-", undefined],
    ["-1.500", -1500],
    ["1,500", 1.5], // coma decimal, como en Uruguay
    ["9".repeat(400), undefined], // sería Infinity
    ["1000000000000", undefined], // pasa el tope
    ["999999999999,99", 999999999999.99],
  ];
  for (const [input, expected] of cases) assert.equal(parseAmount(input), expected, JSON.stringify(input));
});
