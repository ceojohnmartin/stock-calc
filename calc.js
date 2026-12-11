/* STOCK CALC core: position-size math + spoken-number parser. Original code. Pure functions, no DOM. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CalcCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var r4 = function (x) { return Math.round(x * 10000) / 10000; };
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  function money(x) { return r2(x).toFixed(2); }
  function priceStr(p, entry) { return (entry >= 1 ? r4(p).toFixed(2) : r4(p).toFixed(4)); }

  /* ---------- math ---------- */
  // o: {entry, stop, risk, ratio, bp}  -> result
  function compute(o) {
    var res = { ok: false, error: null, warnings: [], neutral: false };
    var entry = +o.entry, stop = +o.stop, risk = +o.risk, ratio = +o.ratio;
    var has = function (v) { return v !== "" && v !== null && v !== undefined && isFinite(+v); };
    if (!has(o.entry) || !has(o.stop)) { res.neutral = true; res.error = "Enter your entry and stop"; return res; }
    if (!(entry > 0) || !(stop > 0)) { res.error = "Prices must be above zero"; return res; }
    if (stop >= entry) { res.error = "Stop must be below entry (long trades only)"; return res; }
    var fixedShares = has(o.shares) ? Math.max(0, Math.floor(+o.shares)) : null;
    if (fixedShares === null && (!has(o.risk) || !(risk > 0))) { res.error = "Set your max risk $"; return res; }
    if (!has(o.ratio) || !(ratio > 0)) ratio = 2;
    var rps = r4(entry - stop);
    var shares = fixedShares !== null ? fixedShares : Math.floor(risk / rps + 1e-9);
    var dec = entry >= 1 ? 2 : 4;
    var target = r4(entry + ratio * rps);
    var atRisk = r2(shares * rps);
    var profit = r2(shares * ratio * rps);
    var half = Math.floor(shares / 2);
    var cost = r2(shares * entry);
    res.ok = true;
    res.entry = entry; res.stop = stop; res.risk = risk; res.ratio = ratio;
    res.rps = rps; res.rpsCents = Number((rps * 100).toFixed(2));
    res.shares = shares; res.target = target; res.targetStr = target.toFixed(dec);
    res.atRisk = atRisk; res.profit = profit; res.half = half; res.rest = shares - half;
    res.cost = cost; res.dec = dec;
    res.stopStr = priceStr(stop, entry);
    if (rps < 0.01 - 1e-9) res.warnings.push("Risk per share is under 1\u00A2. Check your stop; slippage could wipe out the target.");
    if (rps / entry > 0.10 + 1e-9) res.warnings.push("Stop is more than 10% below entry. That's a wide stop for a day trade.");
    if (shares === 0) res.warnings.push(fixedShares !== null ? "Account size can't buy even 1 share at this entry." : "Max risk $" + money(risk) + " can't buy even 1 share at this stop (1 share risks $" + money(rps) + ").");
    var bp = o.bp;
    if (has(bp) && +bp > 0) {
      res.bp = +bp; res.maxAffordable = Math.floor(+bp / entry + 1e-9);
      if (cost > +bp + 1e-9) { res.overBP = true; res.warnings.push("Cost $" + money(cost) + " is over your buying power $" + money(+bp) + ". Most you can buy is " + res.maxAffordable + " shares."); }
    }
    return res;
  }

  function spokenResult(r) {
    if (!r.ok) return r.error + ".";
    var s = r.shares + (r.shares === 1 ? " share. " : " shares. ");
    s += "Target " + r.targetStr + ". Risking " + money(r.atRisk) + " to make " + money(r.profit) + ".";
    if (r.overBP) s += " Warning, over buying power.";
    else if (r.warnings.length) s += " Warning, check your stop.";
    return s;
  }

  /* ---------- number-word parsing ---------- */
  var ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  var HOMO = { "for": 4, won: 1, ate: 8, to: 2, too: 2 };

  function classify(t) {
    if (/^\d+(\.\d+)?$/.test(t)) return { k: "d", s: t, v: parseFloat(t) };
    if (t === "oh" || t === "o" || t === "owe") return { k: "oh" };
    if (t === "point" || t === "dot") return { k: "pt" };
    if (t === "dollar" || t === "dollars" || t === "buck" || t === "bucks") return { k: "dol" };
    if (t === "cent" || t === "cents" || t === "penny" || t === "pennies") return { k: "cent" };
    if (t === "and") return { k: "and" };
    if (t === "hundred") return { k: "m", v: 100 };
    if (t === "thousand" || t === "grand" || t === "k") return { k: "m", v: 1000 };
    if (Object.prototype.hasOwnProperty.call(ONES, t)) return { k: "w", v: ONES[t] };
    if (Object.prototype.hasOwnProperty.call(TENS, t)) return { k: "w", v: TENS[t], tens: true };
    if (Object.prototype.hasOwnProperty.call(HOMO, t)) return { k: "h", v: HOMO[t] };
    return null;
  }

  function tokenize(s) {
    s = String(s).toLowerCase();
    s = s.replace(/(\d),(\d{3})/g, "$1$2").replace(/\$/g, " ").replace(/[,;:!?%()"]/g, " ").replace(/-/g, " ");
    s = s.replace(/(^|[^\d])\.(\d)/g, function (m, a, b) { return a + "0." + b; }).replace(/\.(?!\d)/g, " ");
    s = s.replace(/\ba (dollar|hundred|thousand)/g, "one $1");
    return s.split(/\s+/).filter(Boolean);
  }

  function digitsString(items) {
    var out = "", i = 0;
    while (i < items.length) {
      var it = items[i];
      if (it.k === "d") { if (/\./.test(it.s)) return null; out += it.s; i++; }
      else if (it.k === "oh") { out += "0"; i++; }
      else if (it.k === "w" || it.k === "h") {
        var nx = items[i + 1];
        if (it.tens && nx && nx.k === "w" && !nx.tens && nx.v >= 1 && nx.v <= 9) { out += String(it.v + nx.v); i += 2; }
        else { out += String(it.v); i++; }
      } else i++;
    }
    return out;
  }

  function buildGroups(items) {
    var g = [], i = 0;
    while (i < items.length) {
      var it = items[i], nx = items[i + 1];
      if (it.k === "and" || it.k === "dol" || it.k === "cent") { i++; continue; }
      if (it.k === "d") { g.push({ v: it.v, s: it.s, dig: true }); i++; continue; }
      if (it.k === "oh") {
        if (nx && (nx.k === "w" || nx.k === "h") && !nx.tens && nx.v >= 0 && nx.v < 10) { g.push({ v: nx.v, s: "0" + nx.v, oh: true }); i += 2; }
        else { g.push({ v: 0, s: "0", oh: true }); i++; }
        continue;
      }
      if (it.k === "w" || it.k === "h") {
        if (it.tens && nx && nx.k === "w" && !nx.tens && nx.v >= 1 && nx.v <= 9) { g.push({ v: it.v + nx.v, s: String(it.v + nx.v) }); i += 2; }
        else { g.push({ v: it.v, s: String(it.v) }); i++; }
        continue;
      }
      i++;
    }
    return g;
  }

  function parseWhole(items, mode) {
    var hasM = items.some(function (x) { return x.k === "m"; });
    if (hasM) {
      var total = 0, cur = 0;
      items.forEach(function (x) {
        if (x.k === "w" || x.k === "h" || x.k === "d") cur += x.v;
        else if (x.k === "m") { if (x.v === 100) cur = (cur || 1) * 100; else { total += (cur || 1) * 1000; cur = 0; } }
      });
      return total + cur;
    }
    var g = buildGroups(items);
    if (!g.length) return null;
    if (g.length === 1) {
      var g0 = g[0];
      if (mode === "price" && g0.dig && /^\d{3,4}$/.test(g0.s)) return g0.v / 100; // "398" -> 3.98
      return g0.v;
    }
    if (mode === "price") {
      if (g.length === 2) {
        if (g[1].v >= 100) return null;
        return g[0].v + g[1].v / 100;
      }
      var cs = g.slice(1).map(function (x) { return x.s; }).join("");
      return parseFloat(g[0].v + "." + cs);
    }
    // integer-ish mode (risk, buying power)
    if (g.length === 2 && g[0].v < 10 && g[1].v >= 10) return g[0].v * 100 + g[1].v; // "two fifty" -> 250
    return parseFloat(g.map(function (x) { return x.s; }).join(""));
  }

  function parseRun(items, mode) {
    var pt = -1, dol = -1, i;
    for (i = 0; i < items.length; i++) { if (items[i].k === "pt" && pt < 0) pt = i; if (items[i].k === "dol" && dol < 0) dol = i; }
    if (pt >= 0) {
      var left = items.slice(0, pt), right = items.slice(pt + 1);
      var L = left.length ? parseWhole(left, "int") : 0;
      var R = digitsString(right);
      if (L === null || !R) return null;
      return parseFloat(L + "." + R);
    }
    if (dol >= 0) {
      var d = items.slice(0, dol), after = items.slice(dol + 1).filter(function (x) { return x.k !== "and" && x.k !== "cent" && x.k !== "dol"; });
      var dv = d.length ? parseWhole(d, "int") : 0;
      if (dv === null) return null;
      if (!after.length) return dv;
      var cv = parseWhole(after, "int");
      if (cv === null || cv >= 100) return null;
      return dv + cv / 100;
    }
    if (items.length && items[items.length - 1].k === "cent") {
      var cv2 = parseWhole(items.slice(0, -1), "int");
      return cv2 === null ? null : cv2 / 100;
    }
    return parseWhole(items, mode);
  }

  // tokens (strings) -> number | null. mode: "price" | "int"
  function parseNumberTokens(tokens, mode) {
    mode = mode || "price";
    var cls = tokens.map(classify), start = -1, i;
    for (i = 0; i < cls.length; i++) { if (cls[i] && (cls[i].k === "d" || cls[i].k === "w" || cls[i].k === "pt" || cls[i].k === "oh")) { start = i; break; } }
    if (start < 0) return null;
    var end = start;
    while (end < cls.length && cls[end]) end++;
    var run = cls.slice(start, end);
    while (run.length && (run[run.length - 1].k === "h" || run[run.length - 1].k === "and")) run.pop();
    if (!run.length) return null;
    var v = parseRun(run, mode);
    return (v === null || !isFinite(v)) ? null : r4(v);
  }
  function parseNumber(text, mode) { return parseNumberTokens(tokenize(text), mode); }

  /* ---------- phrase parser ---------- */
  var KEYS = [
    [["stop", "loss"], "stop"], [["stops"], "stop"], [["stop"], "stop"],
    [["low", "of", "the", "pullback"], "pl"], [["pullback", "low"], "pl"], [["pull", "back", "low"], "pl"], [["pull", "back"], "pl"], [["pullback"], "pl"], [["low"], "pl"],
    [["account", "size"], "acct"], [["account"], "acct"], [["all", "in"], "acct"],
    [["buying", "power"], "bp"], [["power"], "bp"], [["bp"], "bp"],
    [["max", "risk"], "risk"], [["risking"], "risk"], [["risk"], "risk"],
    [["target", "ratio"], "ratio"], [["reward", "ratio"], "ratio"], [["ratio"], "ratio"], [["reward"], "ratio"],
    [["entry", "price"], "entry"], [["entry"], "entry"], [["entered"], "entry"], [["entering"], "entry"], [["enter"], "entry"],
    [["in", "at"], "entry"], [["buy"], "entry"], [["bought"], "entry"], [["buying"], "entry"], [["long"], "entry"], [["price"], "entry"], [["in"], "entry"],
    [["start", "over"], "clear"], [["clear"], "clear"], [["reset"], "clear"],
    [["say", "again"], "repeat"], [["repeat"], "repeat"], [["read"], "repeat"]
  ];
  KEYS.sort(function (a, b) { return b[0].length - a[0].length; });

  // text -> {entry, stop, pl, risk, ratio, bp, clear, repeat}
  function parseCommand(text) {
    var toks = tokenize(text), out = {}, segs = [], cur = null, i = 0, hit = false;
    while (i < toks.length) {
      var matched = null;
      for (var k = 0; k < KEYS.length; k++) {
        var ph = KEYS[k][0], ok = i + ph.length <= toks.length;
        for (var j = 0; ok && j < ph.length; j++) if (toks[i + j] !== ph[j]) ok = false;
        if (ok) { matched = KEYS[k]; break; }
      }
      if (matched) { cur = { key: matched[1], toks: [] }; segs.push(cur); i += matched[0].length; hit = true; }
      else { if (cur) cur.toks.push(toks[i]); i++; }
    }
    segs.forEach(function (s) {
      if (s.key === "clear") { out.clear = true; return; }
      if (s.key === "repeat") { out.repeat = true; return; }
      var mode = (s.key === "risk" || s.key === "bp" || s.key === "ratio" || s.key === "acct") ? "int" : "price";
      var v = parseNumberTokens(s.toks, mode);
      if (v !== null) out[s.key] = v;
    });
    if (!hit) { // bare "3.98 3.86": first = entry, second = stop
      var nums = toks.filter(function (t) { return /^\d+(\.\d+)?$/.test(t); }).map(parseFloat);
      if (nums.length === 2) { out.entry = nums[0]; out.stop = nums[1]; }
      else if (toks.length) { var b = parseNumberTokens(toks, "price"); if (b !== null && b > 0) out.entry = b; }
    }
    return out;
  }


  /* ---------- auto stop tiers ---------- */
  var DEFAULT_TIERS = [
    { key: "u1", label: "Under $1", dist: 0.03 },
    { key: "1_2", label: "$1\u2013$2", dist: 0.05 },
    { key: "2_5", label: "$2\u2013$5", dist: 0.15 },
    { key: "5_10", label: "$5\u2013$10", dist: 0.15 },
    { key: "10_20", label: "$10\u2013$20", dist: 0.20 },
    { key: "20p", label: "$20+", pct: 1 }
  ];
  function tierIndex(entry) {
    if (entry < 1) return 0; if (entry < 2) return 1; if (entry < 5) return 2;
    if (entry < 10) return 3; if (entry < 20) return 4; return 5;
  }
  // tiers: optional array of {dist (dollars)} or {pct} overriding defaults
  function autoDistance(entry, tiers) {
    var i = tierIndex(entry), t = DEFAULT_TIERS[i], o = tiers && tiers[i];
    var d;
    if (o && isFinite(+o.dist) && +o.dist > 0) d = +o.dist;
    else if (t.pct) d = Math.round(entry * (o && +o.pct > 0 ? +o.pct : t.pct)) / 100; // 1% rounded to a cent
    else d = t.dist;
    return { dist: r4(d), label: t.label, index: i };
  }
  function cents(d) { var c = d * 100; return (Math.abs(c - Math.round(c)) < 1e-6 ? Math.round(c) : +c.toFixed(2)) + "\u00A2"; }

  // o: {entry, risk, ratio, bp, tiers, pullbackLow}
  function autoCalc(o) {
    var res = { ok: false, error: null, warnings: [], neutral: false, auto: true };
    var entry = +o.entry, risk = +o.risk, ratio = +o.ratio;
    var has = function (v) { return v !== "" && v !== null && v !== undefined && isFinite(+v); };
    if (!has(o.entry)) { res.neutral = true; res.error = "Enter or say your entry price"; return res; }
    if (!(entry > 0)) { res.error = "Entry must be above zero"; return res; }
    var allin = o.mode === "allin";
    if (allin) { if (!has(o.account) || !(+o.account > 0)) { res.error = "Set your account size in settings"; return res; } }
    else if (!has(o.risk) || !(risk > 0)) { res.error = "Set your max risk $ in settings"; return res; }
    if (!has(o.ratio) || !(ratio > 0)) ratio = 2;
    var stop, source;
    var tier = autoDistance(entry, o.tiers);
    if (has(o.pullbackLow) && +o.pullbackLow > 0) {
      stop = r4(+o.pullbackLow - 0.01); source = "pullback";
      res.pullbackLow = +o.pullbackLow;
      if (stop >= entry) { res.error = "Pullback low must be below your entry"; return res; }
    } else {
      stop = r4(entry - tier.dist); source = "auto";
      if (stop <= 0) { res.error = "Entry is too low for a " + cents(tier.dist) + " stop"; return res; }
    }
    var co = { entry: entry, stop: stop, risk: risk, ratio: ratio, bp: o.bp };
    if (allin) co.shares = Math.floor(+o.account / entry + 1e-9);
    var r = compute(co);
    if (!r.ok) { res.error = r.error; return res; }
    res.mode = allin ? "allin" : "risk";
    if (allin) res.account = +o.account;
    for (var k in r) res[k] = r[k];
    res.dist = r.rps; res.source = source; res.tier = tier;
    res.stopStr = stop.toFixed(entry >= 1 ? 2 : 4);
    if (source === "auto") res.stopNote = "Auto stop: " + cents(tier.dist) + " under entry (tier " + tier.label + ")";
    else res.stopNote = "Stop: 1\u00A2 under pullback low " + res.pullbackLow.toFixed(entry >= 1 ? 2 : 4) + " (" + cents(res.dist) + ")";
    addDayWarning(res, o.dailyLimit);
    return res;
  }
  // red warning when the loss at the stop is $50 or more
  function addDayWarning(r, dailyLimit) {
    var lim = +dailyLimit > 0 ? +dailyLimit : 75;
    if (r.ok && r.atRisk >= 50 - 1e-9) {
      r.dayWarn = true;
      r.dayWarnText = "This one loss (\u2212$" + money(r.atRisk) + ") is " + (r.atRisk >= lim ? "your whole" : "most of your") + " \u2212$" + (Math.round(lim * 100) / 100) + " day. Warning only.";
    }
    return r;
  }
  function speakAuto(r) {
    if (!r.ok) return r.error + ".";
    var s = r.shares + (r.shares === 1 ? " share. " : " shares. ") + "Stop " + r.stopStr + ". Take profit " + r.targetStr + ". ";
    s += "Lose " + money(r.atRisk) + " dollars at the stop, make " + money(r.profit) + " dollars at the target.";
    if (r.dayWarn) s += " Warning, this one loss is " + (r.atRisk >= (r.dailyLimit || 75) ? "your whole" : "most of your") + " day.";
    if (r.overBP) s += " Warning, over buying power.";
    else if (r.warnings.length) s += " Warning, check your stop.";
    return s;
  }
  return { DEFAULT_TIERS: DEFAULT_TIERS, autoDistance: autoDistance, autoCalc: autoCalc, speakAuto: speakAuto, addDayWarning: addDayWarning, cents: cents, compute: compute, spokenResult: spokenResult, parseCommand: parseCommand, parseNumber: parseNumber, tokenize: tokenize, money: money, r2: r2, r4: r4 };
});
