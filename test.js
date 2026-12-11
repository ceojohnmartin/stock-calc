const assert = require("assert");
const C = require("./calc.js");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("3.98 / 3.86 / $25 -> 208 shares, target 4.22", () => {
  const r = C.compute({ entry: 3.98, stop: 3.86, risk: 25, ratio: 2 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.shares, 208);
  assert.strictEqual(r.targetStr, "4.22");
  assert.strictEqual(r.atRisk, 24.96);
  assert.strictEqual(r.profit, 49.92);
  assert.strictEqual(r.half, 104);
  assert.strictEqual(r.rpsCents, 12);
  assert.strictEqual(C.spokenResult(r), "208 shares. Target 4.22. Risking 24.96 to make 49.92.");
});
t("2.33 / 2.32 -> 2500 shares, target 2.35", () => {
  const r = C.compute({ entry: 2.33, stop: 2.32, risk: 25, ratio: 2 });
  assert.strictEqual(r.shares, 2500);
  assert.strictEqual(r.targetStr, "2.35");
  assert.strictEqual(r.atRisk, 25);
  assert.strictEqual(r.profit, 50);
  assert.strictEqual(r.warnings.length, 0);
});
t("stop >= entry is an error", () => {
  assert.match(C.compute({ entry: 3, stop: 3, risk: 25 }).error, /below entry/);
  assert.match(C.compute({ entry: 3, stop: 3.1, risk: 25 }).error, /below entry/);
});
t("warnings: <1 cent, >10% stop, buying power, zero shares", () => {
  assert.ok(C.compute({ entry: 0.5, stop: 0.4995, risk: 25 }).warnings.some(w => /under 1/.test(w)));
  assert.ok(C.compute({ entry: 4, stop: 3.5, risk: 25 }).warnings.some(w => /10%/.test(w)));
  const bp = C.compute({ entry: 3.98, stop: 3.86, risk: 25, bp: 500 });
  assert.ok(bp.overBP); assert.strictEqual(bp.maxAffordable, 125);
  assert.strictEqual(C.compute({ entry: 10, stop: 8, risk: 1 }).shares, 0);
});
t("sub-$1 prices use 4 decimals", () => {
  const r = C.compute({ entry: 0.5, stop: 0.48, risk: 25, ratio: 2 });
  assert.strictEqual(r.shares, 1250); assert.strictEqual(r.targetStr, "0.5400");
});
t("ratio 1.5 and 3", () => {
  assert.strictEqual(C.compute({ entry: 3.98, stop: 3.86, risk: 25, ratio: 1.5 }).targetStr, "4.16");
  assert.strictEqual(C.compute({ entry: 3.98, stop: 3.86, risk: 25, ratio: 3 }).targetStr, "4.34");
});

// spoken numbers
const P = (s, m) => C.parseNumber(s, m);
t("spoken price forms", () => {
  assert.strictEqual(P("three ninety eight"), 3.98);
  assert.strictEqual(P("four oh five"), 4.05);
  assert.strictEqual(P("two thirty three"), 2.33);
  assert.strictEqual(P("three point nine eight"), 3.98);
  assert.strictEqual(P("fifty cents"), 0.5);
  assert.strictEqual(P("three eighty six"), 3.86);
  assert.strictEqual(P("twelve ninety nine"), 12.99);
  assert.strictEqual(P("three nine eight"), 3.98);
  assert.strictEqual(P("one dollar fifty"), 1.5);
  assert.strictEqual(P("three dollars and ninety eight cents"), 3.98);
  assert.strictEqual(P("$3.98"), 3.98);
  assert.strictEqual(P("3 98"), 3.98);
  assert.strictEqual(P("398"), 3.98);
  assert.strictEqual(P("three twenty"), 3.2);
  assert.strictEqual(P("twenty three fifty"), 23.5);
  assert.strictEqual(P("four-oh-five"), 4.05);
  assert.strictEqual(P("ninety eight cents"), 0.98);
});
t("spoken integers", () => {
  assert.strictEqual(P("fifty", "int"), 50);
  assert.strictEqual(P("twenty five", "int"), 25);
  assert.strictEqual(P("one hundred", "int"), 100);
  assert.strictEqual(P("two thousand five hundred", "int"), 2500);
  assert.strictEqual(P("1,000", "int"), 1000);
  assert.strictEqual(P("one point five", "int"), 1.5);
});
t("full phrases", () => {
  const eq = (s, o) => assert.deepStrictEqual(C.parseCommand(s), o, s);
  eq("entry 3.98 stop 3.86", { entry: 3.98, stop: 3.86 });
  eq("in at three ninety eight stop three eighty six", { entry: 3.98, stop: 3.86 });
  eq("buy 4.05 stop 3.95", { entry: 4.05, stop: 3.95 });
  eq("buy four oh five stop three ninety five", { entry: 4.05, stop: 3.95 });
  eq("risk 50", { risk: 50 });
  eq("risk fifty dollars", { risk: 50 });
  eq("pullback low 3.87", { pl: 3.87 });
  eq("pullback low three eighty seven", { pl: 3.87 });
  eq("entry two thirty three stop two thirty two", { entry: 2.33, stop: 2.32 });
  eq("entry three point nine eight stop three point eight six", { entry: 3.98, stop: 3.86 });
  eq("stop fifty cents", { stop: 0.5 });
  eq("entry $3.98 stop $3.86 risk $25", { entry: 3.98, stop: 3.86, risk: 25 });
  eq("buying power five thousand", { bp: 5000 });
  eq("ratio three", { ratio: 3 });
  eq("in at 398 stop 386", { entry: 3.98, stop: 3.86 });
  eq("3.98 3.86", { entry: 3.98, stop: 3.86 });
  eq("clear", { clear: true });
  eq("read it back", { repeat: true });
});
t("end to end from speech", () => {
  const p = C.parseCommand("in at three ninety eight stop three eighty six");
  const r = C.compute({ entry: p.entry, stop: p.stop, risk: 25, ratio: 2 });
  assert.strictEqual(r.shares, 208); assert.strictEqual(r.targetStr, "4.22");
  const pl = C.parseCommand("pullback low 3.87");
  assert.strictEqual(C.r4(pl.pl - 0.01), 3.86);
});
console.log("\nall " + n + " test groups passed");
