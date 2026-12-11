(function () {
  "use strict";
  var C = window.CalcCore;
  var $ = function (id) { return document.getElementById(id); };
  var LS = "stockcalc.";
  function lsGet(k, d) { try { var v = localStorage.getItem(LS + k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(LS + k, v); } catch (e) {} }

  var el = { entry: $("entry"), low: $("low"), risk: $("risk"), bp: $("bp"), acct: $("acct"), daily: $("daily") };
  var tiers = []; try { tiers = JSON.parse(lsGet("tiers", "[]")) || []; } catch (e) { tiers = []; }
  var state = { ratio: parseFloat(lsGet("ratio", "2")) || 2, auto: lsGet("auto", "1") === "1", last: null, useLow: false, manualStop: null };
  el.risk.value = lsGet("risk", "25");
  el.bp.value = lsGet("bp", "");
  el.acct.value = lsGet("acct", "700");
  el.daily.value = lsGet("daily", "75");
  state.mode = lsGet("mode", "allin") === "risk" ? "risk" : "allin";

  function num(s) { s = String(s).replace(/[$,\s]/g, ""); return s === "" || isNaN(+s) ? "" : +s; }
  function fmt(p) { p = +p; return p >= 1 ? C.r4(p).toFixed(2) : C.r4(p).toFixed(4); }
  function setT(id, t) { $(id).textContent = t; }

  /* ---------- settings: tiers ---------- */
  function buildTiers() {
    $("tierRows").innerHTML = C.DEFAULT_TIERS.map(function (t, i) {
      var isPct = !!t.pct && !(tiers[i] && tiers[i].dist);
      var val = tiers[i] && +tiers[i].dist > 0 ? +(tiers[i].dist * 100).toFixed(2) : (t.pct ? t.pct : +(t.dist * 100).toFixed(2));
      var unit = t.pct && isPct ? "% of entry" : "\u00A2";
      return '<tr><td>' + t.label + (t.pct ? ' <span style="color:var(--ink3);font-weight:500;font-size:12px">(default 1%)</span>' : '') + '</td><td><div class="tinput"><input data-t="' + i + '" data-pct="' + (t.pct && isPct ? 1 : 0) + '" inputmode="decimal" type="text" value="' + val + '" aria-label="Stop distance for ' + t.label + '"><span>' + unit + '</span></div></td></tr>';
    }).join("");
    $("tierRows").querySelectorAll("input").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var i = +inp.getAttribute("data-t"), v = num(inp.value);
        tiers[i] = v === "" || v <= 0 ? null : (inp.getAttribute("data-pct") === "1" ? { pct: v } : { dist: C.r4(v / 100) });
        lsSet("tiers", JSON.stringify(tiers)); render();
      });
      inp.addEventListener("focus", function () { setTimeout(function () { try { inp.select(); } catch (e) {} }, 0); });
    });
  }
  $("tierReset").addEventListener("click", function () { tiers = []; lsSet("tiers", "[]"); buildTiers(); render(); });

  /* ---------- render ---------- */
  function current() {
    var o = { entry: num(el.entry.value), risk: num(el.risk.value), ratio: state.ratio, bp: num(el.bp.value), tiers: tiers,
      mode: state.mode, account: num(el.acct.value), dailyLimit: num(el.daily.value) };
    if (state.useLow && num(el.low.value) !== "") o.pullbackLow = num(el.low.value);
    var r = C.autoCalc(o);
    if (r.ok && state.manualStop !== null && !(o.pullbackLow !== undefined)) {
      // spoken "stop X": explicit stop for this entry
      var mc = { entry: o.entry, stop: state.manualStop, risk: o.risk, ratio: o.ratio, bp: o.bp };
      if (o.mode === "allin" && o.account > 0 && o.entry > 0) mc.shares = Math.floor(o.account / o.entry + 1e-9);
      var m = C.compute(mc);
      if (m.ok) { C.addDayWarning(m, o.dailyLimit); m.mode = o.mode; }
      if (!m.ok) return m;
      r = m; r.source = "manual"; r.stopStr = (+state.manualStop).toFixed(o.entry >= 1 ? 2 : 4);
      r.stopNote = "Stop you said: " + r.stopStr + " (" + C.cents(r.rps) + " under entry). Clear to go back to auto.";
    }
    if (!r.ok && state.useLow && o.pullbackLow === undefined && num(el.entry.value) !== "") {
      var ra = C.autoCalc({ entry: o.entry, risk: o.risk, ratio: o.ratio, bp: o.bp, tiers: tiers, mode: o.mode, account: o.account, dailyLimit: o.dailyLimit });
      if (ra.ok) { ra.needLow = true; return ra; }
    }
    return r;
  }
  function fitNumbers() {
    document.querySelectorAll("#out .big .v").forEach(function (e) {
      e.style.fontSize = "";
      var base = parseFloat(getComputedStyle(e).fontSize), size = base, guard = 0;
      while (e.scrollWidth > e.clientWidth + 1 && size > 14 && guard++ < 40) { size -= 1; e.style.fontSize = size + "px"; }
    });
  }
  var fitT = null; window.addEventListener("resize", function () { clearTimeout(fitT); fitT = setTimeout(fitNumbers, 80); });
  function render() {
    var r = current(); state.last = r;
    var out = $("out"), msg = $("msg");
    $("tCost").classList.remove("bad"); $("fLow").classList.remove("bad");
    out.classList.toggle("err", !r.ok);
    $("plTag").textContent = state.useLow && num(el.low.value) !== "" && r.ok && r.source === "pullback" ? "low " + fmt(el.low.value) + " \u2192 stop " + r.stopStr : "";
    setT("setTag", (state.mode === "allin" ? "All in $" + (num(el.acct.value) || "?") : "$" + (num(el.risk.value) || "?") + " risk") + " \u00B7 " + state.ratio + ":1");
    $("modeAll").setAttribute("aria-pressed", state.mode === "allin"); $("modeRisk").setAttribute("aria-pressed", state.mode === "risk");
    if (!r.ok) {
      ["oStop", "oTarget", "oShares", "oLoss", "oGain", "oHalf", "oCost"].forEach(function (i) { setT(i, "\u2014"); });
      fitNumbers();
      ["oStopS", "oTpS", "oSharesS", "oHalfS", "oCostS"].forEach(function (i) { setT(i, "\u00a0"); });
      setT("stopNote", "");
      msg.innerHTML = r.neutral ? "" : '<span class="e">\u26d4 ' + r.error + "</span>";
      if (/Pullback/.test(r.error || "")) $("fLow").classList.add("bad");
      return;
    }
    var dec = r.entry >= 1 ? 2 : 4;
    setT("oStop", r.stopStr);
    fitNumbers();
    setT("oStopS", C.cents(r.rps) + " risk/share");
    setT("oTarget", r.targetStr);
    setT("oTpS", "+" + C.cents(C.r4(r.target - r.entry)) + " \u00B7 " + r.ratio + ":1");
    setT("oShares", String(r.shares));
    setT("oSharesS", state.mode === "allin" ? "all in $" + num(el.acct.value) : "$" + (num(el.risk.value)) + " max risk");
    setT("oLoss", "\u2212$" + C.money(r.atRisk));
    setT("oGain", "+$" + C.money(r.profit));
    setT("oHalf", String(r.half));
    setT("oHalfS", r.rest + " left");
    setT("oCost", "$" + Math.round(r.cost).toLocaleString("en-US"));
    if (r.overBP) { $("tCost").classList.add("bad"); setT("oCostS", "over by $" + Math.round(r.cost - r.bp).toLocaleString("en-US")); }
    else setT("oCostS", r.bp ? "within buying power" : "\u00a0");
    var note = r.stopNote || "";
    $("stopNote").innerHTML = note ? "<b>" + note.replace("(tier", "(tier").replace(/ \(/, "</b> (") + (r.source === "auto" ? " \u00B7 change in settings" : "") : "";
    if (r.needLow) $("stopNote").innerHTML = "<b>Type the pullback low</b> to use it; showing the auto stop for now";
    var w = r.dayWarn ? '<div class="daywarn">\u26d4 ' + r.dayWarnText + "</div>" : "";
    w += r.warnings.map(function (x) { return '<div class="w">\u26a0\ufe0f ' + x + "</div>"; }).join("");
    if (r.source === "pullback" && r.tier && r.dist > 3 * r.tier.dist) w += '<div class="w">\u26a0\ufe0f That stop is much wider than the usual ' + C.cents(r.tier.dist) + " for this price.</div>";
    msg.innerHTML = w;
    scheduleSave();
  }

  /* ---------- inputs ---------- */
  el.entry.addEventListener("input", function () { state.manualStop = null; render(); });
  el.low.addEventListener("input", function () { state.useLow = true; state.manualStop = null; render(); });
  el.risk.addEventListener("input", function () { lsSet("risk", el.risk.value); render(); });
  el.bp.addEventListener("input", function () { lsSet("bp", el.bp.value); render(); });
  el.acct.addEventListener("input", function () { lsSet("acct", el.acct.value); render(); });
  el.daily.addEventListener("input", function () { lsSet("daily", el.daily.value); render(); });
  function setSizeMode(m) { state.mode = m; lsSet("mode", m); render(); }
  $("modeAll").addEventListener("click", function () { setSizeMode("allin"); });
  $("modeRisk").addEventListener("click", function () { setSizeMode("risk"); });
  [el.entry, el.low, el.risk, el.bp, el.acct, el.daily].forEach(function (i) {
    i.addEventListener("keydown", function (e) { if (e.key === "Enter") i.blur(); });
    i.addEventListener("focus", function () { setTimeout(function () { try { i.select(); } catch (e) {} }, 0); });
  });
  document.querySelectorAll(".nudge button").forEach(function (b) {
    b.addEventListener("click", function () {
      var f = b.getAttribute("data-f"), d = +b.getAttribute("data-d"), inp = el[f];
      var v = num(inp.value);
      if (v === "") { if (f === "low") { var e0 = num(el.entry.value); if (e0 === "" || d > 0) return; v = e0; d = 0; } else return; }
      v = Math.max(0, C.r4(v + d * 0.01));
      inp.value = fmt(v);
      inp.dispatchEvent(new Event("input"));
    });
  });
  $("plBox").addEventListener("toggle", function () {
    if ($("plBox").open) { state.useLow = true; setTimeout(function () { if (!el.low.value) el.low.focus({ preventScroll: true }); }, 50); }
    else { state.useLow = false; }
    render();
  });
  $("plOff").addEventListener("click", function () { el.low.value = ""; state.useLow = false; $("plBox").open = false; render(); });

  function paintChips() {
    document.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", parseFloat(c.getAttribute("data-r")) === state.ratio); });
  }
  document.querySelectorAll(".chip").forEach(function (c) {
    c.addEventListener("click", function () { state.ratio = parseFloat(c.getAttribute("data-r")); lsSet("ratio", state.ratio); paintChips(); render(); });
  });
  function setHeard(t, dim) { var h = $("heard"); h.textContent = t || "Tap the mic and say your entry, like \u201c3.98\u201d"; h.classList.toggle("dim", !!dim || !t); }
  function clearAll() {
    el.entry.value = ""; el.low.value = ""; state.useLow = false; state.manualStop = null; $("plBox").open = false;
    setHeard("", true); $("voiceNote").textContent = ""; render();
  }
  $("clear").addEventListener("click", clearAll);

  /* ---------- history ---------- */
  var hist = []; try { hist = JSON.parse(lsGet("hist2", "[]")) || []; } catch (e) { hist = []; }
  var saveTimer = null, lastKey = "";
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(pushHist, 1600); }
  function pushHist() {
    var r = state.last; if (!r || !r.ok) return;
    var key = [r.entry, r.stop, r.shares, r.ratio, state.mode].join("|");
    if (key === lastKey) return; lastKey = key;
    var h = { e: el.entry.value, low: r.source === "pullback" ? el.low.value : "", ms: r.source === "manual" ? state.manualStop : null, r: el.risk.value, x: state.ratio, bp: el.bp.value, mode: state.mode, acct: el.acct.value,
      sum: { e: fmt(r.entry), s: r.stopStr, t: r.targetStr, sh: r.shares } };
    hist = hist.filter(function (x) { return !(x.sum.e === h.sum.e && x.sum.s === h.sum.s && x.r === h.r && x.x === h.x); });
    hist.unshift(h); hist = hist.slice(0, 10);
    lsSet("hist2", JSON.stringify(hist)); renderHist();
  }
  function renderHist() {
    var ol = $("hist");
    if (!hist.length) { ol.innerHTML = '<li class="none">Your last 10 calculations show up here. Tap one to load it.</li>'; return; }
    ol.innerHTML = hist.map(function (h, i) {
      return '<li><button type="button" data-i="' + i + '"><span>In <b>' + h.sum.e + '</b> &middot; <em>SL ' + h.sum.s + '</em> &middot; <i>TP ' + h.sum.t + '</i></span><span><i>' + h.sum.sh + " sh</i></span></button></li>";
    }).join("");
  }
  $("hist").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-i]"); if (!b) return;
    var h = hist[+b.getAttribute("data-i")]; if (!h) return;
    el.entry.value = h.e; el.risk.value = h.r; lsSet("risk", h.r);
    state.ratio = h.x; lsSet("ratio", h.x); el.bp.value = h.bp || ""; lsSet("bp", el.bp.value);
    el.low.value = h.low || ""; state.useLow = !!h.low; $("plBox").open = !!h.low;
    state.manualStop = h.ms || null;
    if (h.mode) { state.mode = h.mode; lsSet("mode", h.mode); }
    if (h.acct) { el.acct.value = h.acct; lsSet("acct", h.acct); }
    paintChips(); render(); window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("histClear").addEventListener("click", function () { hist = []; lsSet("hist2", "[]"); lastKey = ""; renderHist(); });

  /* ---------- speech out ---------- */
  var tts = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  var unlocked = false;
  function unlockTTS() {
    if (!tts || unlocked) return; unlocked = true;
    try { var u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis.speak(u); } catch (e) {}
  }
  function speak(text) {
    if (!tts) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; u.rate = 1.05; u.volume = 1;
      var vs = window.speechSynthesis.getVoices(), v = vs.filter(function (x) { return /en[-_]US/i.test(x.lang); })[0];
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }
  function spoken() { return C.speakAuto(state.last || C.autoCalc({})); }
  function paintAuto() { $("auto").setAttribute("aria-pressed", state.auto); $("autoTxt").textContent = state.auto ? "Auto" : "Off"; }
  $("auto").addEventListener("click", function () { unlockTTS(); state.auto = !state.auto; lsSet("auto", state.auto ? "1" : "0"); paintAuto(); if (state.auto) speak("Auto speak on."); });
  $("speak").addEventListener("click", function () { unlockTTS(); speak(spoken()); });
  if (!tts) { $("speak").classList.add("hidden"); $("auto").classList.add("hidden"); }

  /* ---------- speech in ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, listening = false, heardFinal = false;
  function applyParsed(p) {
    var did = false;
    if (p.clear) { clearAll(); return true; }
    if (p.entry !== undefined) { el.entry.value = fmt(p.entry); state.manualStop = null; did = true; }
    if (p.pl !== undefined) {
      el.low.value = fmt(p.pl); state.useLow = true; state.manualStop = null; did = true;
      if (!$("plBox").open) $("plBox").open = true;
    }
    if (p.stop !== undefined && p.pl === undefined) { state.manualStop = p.stop; did = true; }
    if (p.risk !== undefined) { el.risk.value = String(p.risk); lsSet("risk", el.risk.value); did = true; }
    if (p.ratio !== undefined) { state.ratio = p.ratio; lsSet("ratio", p.ratio); paintChips(); did = true; }
    if (p.bp !== undefined) { el.bp.value = String(p.bp); lsSet("bp", el.bp.value); did = true; }
    if (p.acct !== undefined) { el.acct.value = String(p.acct); lsSet("acct", el.acct.value); state.mode = "allin"; lsSet("mode", "allin"); did = true; }
    if (did) render();
    return did;
  }
  function score(p) { return Object.keys(p).length; }
  function handleSpeech(alts) {
    alts = (alts || []).filter(function (a) { return a && String(a).trim(); });
    if (!alts.length) { $("voiceNote").textContent = "Didn't hear anything. Tap the mic and try again."; return; }
    var best = null;
    alts.forEach(function (a) { var p = C.parseCommand(a); if (!best || score(p) > score(best.p)) best = { p: p, a: a }; });
    setHeard("\u201c" + alts[0] + "\u201d");
    if (!score(best.p)) { $("voiceNote").textContent = "Didn't catch a price. Try saying \u201c3.98\u201d or \u201centry three ninety eight\u201d."; speak("Didn't catch that."); return; }
    if (best.p.repeat && score(best.p) === 1) { speak(spoken()); $("voiceNote").textContent = ""; return; }
    applyParsed(best.p); pushHist();
    var note = [];
    ["entry", "stop", "pl", "risk", "ratio", "bp", "acct"].forEach(function (k) { if (best.p[k] !== undefined) note.push((k === "pl" ? "pullback low" : k) + " " + best.p[k]); });
    $("voiceNote").textContent = "Applied: " + note.join(", ");
    if (state.auto || best.p.repeat) speak(spoken());
  }
  function stopListening() { try { rec && rec.stop(); } catch (e) {} }
  function startListening() {
    unlockTTS();
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 5;
    heardFinal = false; var finals = [], lastInterim = "";
    rec.onstart = function () { listening = true; $("mic").classList.add("on"); $("voiceNote").textContent = "Listening\u2026"; setHeard("", true); };
    rec.onresult = function (e) {
      for (var i = e.resultIndex || 0; i < e.results.length; i++) {
        var res = e.results[i];
        if (res.isFinal) {
          heardFinal = true; var alts = []; for (var j = 0; j < res.length; j++) alts.push(res[j].transcript);
          finals.push(alts);
        } else { lastInterim = res[0].transcript; setHeard("\u201c" + lastInterim + "\u201d"); }
      }
    };
    rec.onerror = function (e) {
      var m = { "not-allowed": "Mic is blocked. In Safari tap aA \u2192 Website Settings \u2192 Microphone \u2192 Allow (Dictation must be on in Settings).",
        "service-not-allowed": "Speech recognition is off. Turn on Settings \u2192 General \u2192 Keyboard \u2192 Enable Dictation, and open this page in Safari.",
        "no-speech": "Didn't hear anything. Tap the mic and try again.", "audio-capture": "No microphone found.", "network": "Speech needs an internet connection.", "aborted": "" };
      var t = m[e.error]; $("voiceNote").textContent = t === undefined ? "Voice error: " + e.error : t;
    };
    rec.onend = function () {
      listening = false; $("mic").classList.remove("on");
      if (!finals.length && lastInterim) finals.push([lastInterim]);
      if (finals.length) {
        // combine pieces: first alternative of each segment, plus alternates of the last one
        var joined = finals.map(function (a) { return a[0]; }).join(" ");
        var alts = [joined].concat(finals.length === 1 ? finals[0].slice(1) : []);
        handleSpeech(alts);
      } else if ($("voiceNote").textContent === "Listening\u2026" || !$("voiceNote").textContent) {
        $("voiceNote").textContent = "Didn't hear anything. Tap the mic and try again.";
      }
    };
    try { rec.start(); } catch (e) { $("voiceNote").textContent = "Couldn't start the mic. Tap again."; }
  }
  if (!SR) {
    $("mic").classList.add("hidden");
    setHeard("Voice input isn't available in this browser.", true);
    $("voiceNote").textContent = "Use Safari on iPhone/iPad (iOS 14.5+) or Chrome to talk to STOCK CALC. Typing still works.";
  } else {
    $("mic").addEventListener("click", function () { if (listening) stopListening(); else startListening(); });
  }

  /* ---------- boot ---------- */
  buildTiers(); paintAuto(); paintChips(); renderHist(); render();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").then(function (reg) { reg.update && reg.update(); }).catch(function () {}); });
    var reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (!reloaded && sessionStorage.getItem("sc_r") !== "1") { reloaded = true; try { sessionStorage.setItem("sc_r", "1"); } catch (e) {} location.reload(); } });
  }
  window.__calc = { state: state, applyParsed: applyParsed, render: render, handleSpeech: handleSpeech };
})();
