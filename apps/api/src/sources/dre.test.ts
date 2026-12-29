import assert from "node:assert/strict";
import { test } from "node:test";
import { splitActNumber } from "./dre.js";

test("a letra separa leis com o mesmo número", () => {
  assert.deepEqual(splitActNumber("64/2026"), { number: "64", secondNumber: null, year: 2026 });
  assert.deepEqual(splitActNumber("64-B/2026"), { number: "64", secondNumber: "B", year: 2026 });
  assert.equal(splitActNumber(null), null);
});
