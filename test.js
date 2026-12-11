const assert = require("assert");
const C = require("./calc.js");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const ALL = (entry, extra) => C.autoCalc(Object.assign({ entry, mode: "allin", account: 700, ratio: 2, dailyLimit: 75 }, extra || {}));
const RISK = (entry, extra) => C.autoCalc(Object.assign({ entry, risk: 25, ratio: 2 }, extra || {}));

t("all-in $700: $2.00 -> stop 1.85, TP 2.30, 350 sh, -$52.50, +$105", () => {
  const r = ALL(2);
  assert.strictEqual(r.stopStr, "1.85"); assert.strictEqual(r.targetStr, "2.30"); assert.strictEqual(r.shares, 350);
  assert.strictEqual(r.atRisk, 52.5); assert.strictEqual(r.profit, 105);
  assert.ok(r.dayWarn); assert.match(r.dayWarnText, /most of your \u2212\$75 day/);
});
t("all-in $700: $3.00 -> 233 sh, -$34.95, +$69.90, no day warning", () => {
  const r = ALL(3);
  assert.strictEqual(r.stopStr, "2.85"); assert.strictEqual(r.targetStr, "3.30"); assert.strictEqual(r.shares, 233);
  assert.strictEqual(r.atRisk, 34.95); assert.strictEqual(r.profit, 69.9);
  assert.ok(!r.dayWarn);
});
t("all-in $700: $16 -> 20c stop, 43 sh", () => {
  const r = ALL(16);
  assert.strictEqual(r.stopStr, "15.80"); assert.strictEqual(C.cents(r.rps), "20\u00A2"); assert.strictEqual(r.shares, 43);
  assert.strictEqual(r.cost, 688);
});
t("tiers: $2-$5 is 15c, others unchanged", () => {
  assert.strictEqual(ALL(3.98).stopStr, "3.83"); assert.strictEqual(ALL(3.98).targetStr, "4.28");
  assert.strictEqual(ALL(4.99).stopStr, "4.84"); assert.strictEqual(ALL(2).stopStr, "1.85");
  assert.strictEqual(ALL(1.83).stopStr, "1.78");
  assert.strictEqual(ALL(0.85).stopStr, "0.8200");
  assert.strictEqual(ALL(5).stopStr, "4.85"); assert.strictEqual(ALL(7).stopStr, "6.85");
  assert.strictEqual(ALL(10).stopStr, "9.80");
  assert.strictEqual(ALL(20).stopStr, "19.80"); assert.strictEqual(ALL(25).stopStr, "24.75");
});
t("pullback low override still wins over auto stop", () => {
  const r = ALL(3.98, { pullbackLow: 3.87 });
  assert.strictEqual(r.stopStr, "3.86"); assert.strictEqual(r.source, "pullback"); assert.strictEqual(r.shares, 175);
  assert.strictEqual(r.atRisk, 21); assert.strictEqual(r.targetStr, "4.22");
});
t("max risk $ mode unchanged: 3.98 -> 166 sh at 15c", () => {
  const r = RISK(3.98); assert.strictEqual(r.shares, 166); assert.strictEqual(r.stopStr, "3.83");
  const r2 = C.compute({ entry: 3.98, stop: 3.86, risk: 25, ratio: 2 }); assert.strictEqual(r2.shares, 208);
});
t("voice read-back says shares, stop, target, $ loss and profit", () => {
  assert.strictEqual(C.speakAuto(ALL(2)), "350 shares. Stop 1.85. Take profit 2.30. Lose 52.50 dollars at the stop, make 105.00 dollars at the target. Warning, this one loss is most of your day.");
  assert.strictEqual(C.speakAuto(ALL(3)), "233 shares. Stop 2.85. Take profit 3.30. Lose 34.95 dollars at the stop, make 69.90 dollars at the target.");
});
t("daily limit setting changes wording; $50 threshold", () => {
  assert.match(ALL(2, { dailyLimit: 50 }).dayWarnText, /whole \u2212\$50 day/);
  assert.ok(!ALL(3).dayWarn);
});
t("voice: entry-only phrases still fill entry", () => {
  for (const s of ["entry 1.83", "1.83", "one eighty three", "entry one point eight three"]) assert.deepStrictEqual(C.parseCommand(s), { entry: 1.83 }, s);
  assert.deepStrictEqual(C.parseCommand("account seven hundred"), { acct: 700 });
  assert.deepStrictEqual(C.parseCommand("entry 3.98 stop 3.86"), { entry: 3.98, stop: 3.86 });
  assert.deepStrictEqual(C.parseCommand("pullback low 3.87"), { pl: 3.87 });
  assert.deepStrictEqual(C.parseCommand("risk 50"), { risk: 50 });
});
console.log("\nall " + n + " test groups passed");
