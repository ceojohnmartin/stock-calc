(function () {
  "use strict";
  var C = window.CalcCore;
  var $ = function (id) { return document.getElementById(id); };
  var LS = "stockcalc.";
  function lsGet(k, d) { try { var v = localStorage.getItem(LS + k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(LS + k, v); } catch (e) {} }

  var el = { entry: $("entry"), stop: $("stop"), risk: $("risk"), bp: $("bp") };
  var state = { mode: "stop", stopVal: "", lowVal: "", ratio: parseFloat(lsGet("ratio", "2")) || 2, auto: lsGet("auto", "1") === "1", last: null };
  el.risk.value = lsGet("risk", "25");
  el.bp.value = lsGet("bp", "");

  function num(s) { s = String(s).replace(/[$,\s]/g, ""); return s === "" || isNaN(+s) ? "" : +s; }
  function effStop() {
    if (state.mode === "pl") { var l = num(state.lowVal); return l === "" ? "" : C.r4(l - 0.01); }
    return num(state.stopVal);
  }
  function fmt(p, entry) { return entry >= 1 || p >= 1 ? C.r4(p).toFixed(2) : C.r4(p).toFixed(4); }

  /* ---------- render ---------- */
  function setT(id, t) { $(id).textContent = t; }
  function render() {
    var r = C.compute({ entry: num(el.entry.value), stop: effStop(), risk: num(el.risk.value), ratio: state.ratio, bp: num(el.bp.value) });
    state.last = r;
    var msg = $("msg"), out = $("out");
    $("fStop").classList.remove("bad"); $("tCost").classList.remove("bad");
    out.classList.toggle("err", !r.ok);
    var showStop = effStop();
    $("stopLbl").textContent = state.mode === "pl" ? "Pullback low" : "Stop";
    $("oStop").textContent = showStop === "" ? "\u2014" : fmt(showStop, num(el.entry.value) || showStop);
    if (!r.ok) {
      ["oShares", "oTarget", "oRps", "oRisk", "oProfit", "oHalf", "oCost"].forEach(function (i) { setT(i, "\u2014"); });
      setT("oHalfS", "\u00a0"); setT("oCostS", "\u00a0");
      msg.innerHTML = r.neutral ? '<span class="n">' + r.error + "</span>" : '<span class="e">\u26d4 ' + r.error + "</span>";
      if (!r.neutral && /Stop/.test(r.error)) $("fStop").classList.add("bad");
      return;
    }
    setT("oShares", String(r.shares));
    setT("oTarget", r.targetStr);
    setT("oRps", r.rpsCents + "\u00a2");
    setT("oRisk", "$" + C.money(r.atRisk));
    setT("oProfit", "$" + C.money(r.profit));
    setT("oHalf", String(r.half));
    setT("oHalfS", r.rest + " runner");
    setT("oCost", "$" + Math.round(r.cost).toLocaleString("en-US"));
    if (r.overBP) { $("tCost").classList.add("bad"); setT("oCostS", "over by $" + Math.round(r.cost - r.bp).toLocaleString("en-US")); }
    else setT("oCostS", r.bp ? "within buying power" : "\u00a0");
    msg.innerHTML = r.warnings.map(function (w) { return '<div class="w">\u26a0\ufe0f ' + w + "</div>"; }).join("") ||
      '<span class="n">' + (state.mode === "pl" ? "Stop auto-set to " + r.stopStr + " (1\u00a2 under the low). " : "") + "Long only, 1 stop per trade.</span>";
    scheduleSave();
  }

  /* ---------- inputs ---------- */
  function currentField() { return state.mode === "pl" ? "lowVal" : "stopVal"; }
  function syncStopInput() { el.stop.value = state[currentField()]; }
  el.entry.addEventListener("input", render);
  el.stop.addEventListener("input", function () { state[currentField()] = el.stop.value; render(); });
  el.risk.addEventListener("input", function () { lsSet("risk", el.risk.value); render(); });
  el.bp.addEventListener("input", function () { lsSet("bp", el.bp.value); render(); });
  [el.entry, el.stop, el.risk, el.bp].forEach(function (i) {
    i.addEventListener("keydown", function (e) { if (e.key === "Enter") i.blur(); });
    i.addEventListener("focus", function () { setTimeout(function () { try { i.select(); } catch (e) {} }, 0); });
  });

  document.querySelectorAll(".nudge button").forEach(function (b) {
    b.addEventListener("click", function () {
      var f = b.getAttribute("data-f"), d = +b.getAttribute("data-d"), inp = f === "entry" ? el.entry : el.stop;
      var v = num(inp.value);
      if (v === "") return;
      v = Math.max(0, C.r4(v + d * 0.01));
      inp.value = fmt(v, v);
      if (f === "stop") state[currentField()] = inp.value;
      render();
    });
  });

  function setMode(m) {
    state.mode = m;
    $("mStop").setAttribute("aria-pressed", m === "stop"); $("mPl").setAttribute("aria-pressed", m === "pl");
    syncStopInput(); render();
  }
  $("mStop").addEventListener("click", function () { setMode("stop"); });
  $("mPl").addEventListener("click", function () { setMode("pl"); });

  function paintChips() {
    document.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", parseFloat(c.getAttribute("data-r")) === state.ratio); });
  }
  document.querySelectorAll(".chip").forEach(function (c) {
    c.addEventListener("click", function () { state.ratio = parseFloat(c.getAttribute("data-r")); lsSet("ratio", state.ratio); paintChips(); render(); });
  });

  function clearAll() { el.entry.value = ""; state.stopVal = ""; state.lowVal = ""; el.stop.value = ""; setHeard("", true); render(); }
  $("clear").addEventListener("click", clearAll);

  /* ---------- history ---------- */
  var hist = []; try { hist = JSON.parse(lsGet("hist", "[]")) || []; } catch (e) { hist = []; }
  var saveTimer = null, lastKey = "";
  function snapshot() { return { e: el.entry.value, s: state.stopVal, l: state.lowVal, m: state.mode, r: el.risk.value, x: state.ratio, bp: el.bp.value }; }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { pushHist(); }, 1600); }
  function pushHist() {
    var r = state.last; if (!r || !r.ok) return;
    var s = snapshot(), key = [r.entry, r.stop, r.risk, r.ratio].join("|");
    if (key === lastKey) return; lastKey = key;
    s.sum = { e: fmt(r.entry, r.entry), s: r.stopStr, sh: r.shares, t: r.targetStr };
    hist = hist.filter(function (h) { return [h.sum.e, h.sum.s].join() !== [s.sum.e, s.sum.s].join() || h.r !== s.r || h.x !== s.x; });
    hist.unshift(s); hist = hist.slice(0, 10);
    lsSet("hist", JSON.stringify(hist)); renderHist();
  }
  function renderHist() {
    var ol = $("hist");
    if (!hist.length) { ol.innerHTML = '<li class="none">Your last 10 calculations show up here. Tap one to load it.</li>'; return; }
    ol.innerHTML = hist.map(function (h, i) {
      return '<li><button type="button" data-i="' + i + '"><span><b>' + h.sum.e + "</b> &rarr; " + h.sum.s + "</span><span><i>" + h.sum.sh + " sh</i> &middot; T " + h.sum.t + "</span></button></li>";
    }).join("");
  }
  $("hist").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-i]"); if (!b) return;
    var h = hist[+b.getAttribute("data-i")]; if (!h) return;
    el.entry.value = h.e; state.stopVal = h.s; state.lowVal = h.l; el.risk.value = h.r; lsSet("risk", h.r);
    state.ratio = h.x; lsSet("ratio", h.x); el.bp.value = h.bp || ""; lsSet("bp", el.bp.value);
    paintChips(); setMode(h.m || "stop"); window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("histClear").addEventListener("click", function () { hist = []; lsSet("hist", "[]"); lastKey = ""; renderHist(); });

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
  function paintAuto() { $("auto").setAttribute("aria-pressed", state.auto); $("autoTxt").textContent = state.auto ? "Auto" : "Off"; }
  $("auto").addEventListener("click", function () { unlockTTS(); state.auto = !state.auto; lsSet("auto", state.auto ? "1" : "0"); paintAuto(); if (state.auto) speak("Auto speak on."); });
  $("speak").addEventListener("click", function () { unlockTTS(); speak(C.spokenResult(state.last || C.compute({}))); });
  if (!tts) { $("speak").classList.add("hidden"); $("auto").classList.add("hidden"); }

  /* ---------- speech in ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, listening = false, heardFinal = false;
  function setHeard(t, dim) { var h = $("heard"); h.textContent = t || "Tap the mic and say \u201centry 3.98 stop 3.86\u201d"; h.classList.toggle("dim", !!dim || !t); }
  function applyParsed(p) {
    var did = false;
    if (p.clear) { clearAll(); return true; }
    if (p.entry !== undefined) { el.entry.value = fmt(p.entry, p.entry); did = true; }
    if (p.pl !== undefined) { state.lowVal = fmt(p.pl, p.pl); state.mode = "pl"; did = true; }
    if (p.stop !== undefined) { state.stopVal = fmt(p.stop, p.stop); if (p.pl === undefined) state.mode = "stop"; did = true; }
    if (p.risk !== undefined) { el.risk.value = String(p.risk); lsSet("risk", el.risk.value); did = true; }
    if (p.ratio !== undefined) { state.ratio = p.ratio; lsSet("ratio", p.ratio); paintChips(); did = true; }
    if (p.bp !== undefined) { el.bp.value = String(p.bp); lsSet("bp", el.bp.value); did = true; }
    if (did) { $("mStop").setAttribute("aria-pressed", state.mode === "stop"); $("mPl").setAttribute("aria-pressed", state.mode === "pl"); syncStopInput(); }
    return did;
  }
  function score(p) { return Object.keys(p).length; }
  function handleSpeech(alts) {
    var best = null;
    alts.forEach(function (a) { var p = C.parseCommand(a); if (!best || score(p) > score(best.p)) best = { p: p, a: a }; });
    setHeard("\u201c" + alts[0] + "\u201d");
    if (!best || !score(best.p)) { $("voiceNote").textContent = "Didn't catch a price. Try: entry 3.98 stop 3.86"; speak("Didn't catch that."); return; }
    if (best.p.repeat && score(best.p) === 1) { speak(C.spokenResult(state.last)); $("voiceNote").textContent = ""; return; }
    applyParsed(best.p); render(); pushHist();
    var note = [];
    ["entry", "stop", "pl", "risk", "ratio", "bp"].forEach(function (k) { if (best.p[k] !== undefined) note.push((k === "pl" ? "low" : k) + " " + best.p[k]); });
    $("voiceNote").textContent = "Heard: " + note.join(", ");
    if (state.auto || best.p.repeat) speak(C.spokenResult(state.last));
  }
  function stopListening() { try { rec && rec.stop(); } catch (e) {} }
  function startListening() {
    unlockTTS();
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 4;
    heardFinal = false;
    rec.onstart = function () { listening = true; $("mic").classList.add("on"); $("voiceNote").textContent = "Listening\u2026"; setHeard("", true); };
    rec.onresult = function (e) {
      var res = e.results[e.results.length - 1];
      if (res.isFinal) {
        heardFinal = true; var alts = []; for (var i = 0; i < res.length; i++) alts.push(res[i].transcript);
        handleSpeech(alts);
      } else setHeard("\u201c" + res[0].transcript + "\u201d");
    };
    rec.onerror = function (e) {
      var m = { "not-allowed": "Mic is blocked. In Safari tap aA \u2192 Website Settings \u2192 Microphone \u2192 Allow (and Settings \u2192 Siri & Search / Dictation must be on).",
        "service-not-allowed": "Speech recognition is off. Turn on Settings \u2192 General \u2192 Keyboard \u2192 Enable Dictation, and open this page in Safari.",
        "no-speech": "Didn't hear anything. Tap the mic and try again.", "audio-capture": "No microphone found.", "network": "Speech needs an internet connection.", "aborted": "" };
      var t = m[e.error]; $("voiceNote").textContent = t === undefined ? "Voice error: " + e.error : t;
    };
    rec.onend = function () { listening = false; $("mic").classList.remove("on"); if (!heardFinal && !$("voiceNote").textContent.replace("Listening\u2026", "")) $("voiceNote").textContent = "Didn't hear anything. Tap the mic and try again."; };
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
  paintAuto(); paintChips(); renderHist(); render();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  window.__calc = { state: state, applyParsed: applyParsed, render: render, handleSpeech: handleSpeech };
})();
