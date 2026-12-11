const assert = require("assert");
const C = require("./calc.js");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const A = (entry, extra) => C.autoCalc(Object.assign({ entry, risk: 25, ratio: 2 }, extra || {}));

t("auto stop tiers", () => {
  let r = A(3.98); assert.strictEqual(r.stopStr, "3.88"); assert.strictEqual(r.targetStr, "4.18"); assert.strictEqual(r.shares, 250);
  r = A(1.83); assert.strictEqual(r.stopStr, "1.78"); assert.strictEqual(r.targetStr, "1.93"); assert.strictEqual(r.shares, 500);
  r = A(12.5); assert.strictEqual(r.stopStr, "12.30"); assert.strictEqual(r.targetStr, "12.90"); assert.strictEqual(r.shares, 125);
  r = A(0.85); assert.strictEqual(r.stopStr, "0.8200"); assert.strictEqual(r.targetStr, "0.9100"); assert.strictEqual(r.shares, 833);
  r = A(7); assert.strictEqual(r.stopStr, "6.85"); // 15c tier
  r = A(2); assert.strictEqual(r.stopStr, "1.90"); r = A(1); assert.strictEqual(r.stopStr, "0.95");
  r = A(25); assert.strictEqual(r.stopStr, "24.75"); assert.strictEqual(r.shares, 100); // 1% = 25c
  r = A(50.4); assert.strictEqual(r.stopStr, "49.90"); // 0.504 -> 50c
});
t("read-back sentence", () => {
  assert.strictEqual(C.speakAuto(A(3.98)), "Stop 3.88. Take profit 4.18. 250 shares.");
  assert.strictEqual(C.speakAuto(A("")), "Enter or say your entry price.");
});
t("details: risk $, profit, half, cost", () => {
  const r = A(3.98);
  assert.strictEqual(r.atRisk, 25); assert.strictEqual(r.profit, 50); assert.strictEqual(r.half, 125); assert.strictEqual(r.cost, 995);
  assert.strictEqual(r.stopNote, "Auto stop: 10\u00A2 under entry (tier $2\u2013$5)");
});
t("ratio chips and custom risk", () => {
  assert.strictEqual(A(3.98, { ratio: 3 }).targetStr, "4.28");
  assert.strictEqual(A(3.98, { ratio: 1.5 }).targetStr, "4.13");
  assert.strictEqual(A(3.98, { risk: 50 }).shares, 500);
});
t("tier overrides from settings", () => {
  const tiers = [null, null, { dist: 0.12 }];
  const r = A(3.98, { tiers }); assert.strictEqual(r.stopStr, "3.86"); assert.strictEqual(r.shares, 208);
  const r2 = A(30, { tiers: [null, null, null, null, null, { pct: 2 }] }); assert.strictEqual(r2.stopStr, "29.40");
});
t("pullback low override: stop = low - 1c", () => {
  const r = A(3.98, { pullbackLow: 3.87 });
  assert.strictEqual(r.stopStr, "3.86"); assert.strictEqual(r.targetStr, "4.22"); assert.strictEqual(r.shares, 208);
  assert.strictEqual(r.source, "pullback");
  assert.match(A(3.98, { pullbackLow: 4 }).error, /below your entry/);
});
t("buying power warning", () => {
  const r = A(3.98, { bp: 500 }); assert.ok(r.overBP);
});
t("voice: entry only fills entry (bug fix)", () => {
  for (const s of ["entry 1.83", "1.83", "one eighty three", "entry one point eight three", "3.98", "three ninety eight", "entry three ninety eight", "buy 3.98"]) {
    const p = C.parseCommand(s); assert.strictEqual(p.entry, /1\.83|eighty three|eight three/.test(s) ? 1.83 : 3.98, s);
  }
  assert.deepStrictEqual(C.parseCommand("entry 1.83"), { entry: 1.83 });
  assert.deepStrictEqual(C.parseCommand("1.83"), { entry: 1.83 });
  const r = A(C.parseCommand("entry one point eight three").entry);
  assert.strictEqual(r.stopStr, "1.78"); assert.strictEqual(r.shares, 500);
  assert.strictEqual(C.speakAuto(r), "Stop 1.78. Take profit 1.93. 500 shares.");
});
t("voice: spoken price forms and phrases still work", () => {
  const eq = (s, o) => assert.deepStrictEqual(C.parseCommand(s), o, s);
  eq("entry 3.98 stop 3.86", { entry: 3.98, stop: 3.86 });
  eq("in at three ninety eight stop three eighty six", { entry: 3.98, stop: 3.86 });
  eq("buy four oh five stop three ninety five", { entry: 4.05, stop: 3.95 });
  eq("two thirty three", { entry: 2.33 });
  eq("fifty cents", { entry: 0.5 });
  eq("pullback low 3.87", { pl: 3.87 });
  eq("pullback low three eighty seven", { pl: 3.87 });
  eq("risk 50", { risk: 50 });
  eq("ratio three", { ratio: 3 });
  eq("clear", { clear: true });
  eq("read it back", { repeat: true });
});
t("legacy compute still right", () => {
  const r = C.compute({ entry: 3.98, stop: 3.86, risk: 25, ratio: 2 });
  assert.strictEqual(r.shares, 208); assert.strictEqual(r.targetStr, "4.22");
});
console.log("\nall " + n + " test groups passed");
