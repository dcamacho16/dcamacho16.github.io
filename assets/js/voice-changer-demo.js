// Voice changer demo: rational resampling (interpolate by I, low-pass, decimate by D)
// in polyphase form, plus optional WSOLA to keep the original length.
(function (root) {
  "use strict";
  var FS = 22050;

  // Original 5 s music box tune, synthesized here (no recordings or samples).
  // Each entry is [step, MIDI note]; three steps make one lilting beat.
  var STEP = 0.19,
    LENGTH = 5;
  var TUNE = [
    [0, 81],
    [2, 77],
    [3, 74],
    [4, 76],
    [5, 77],
    [6, 74],
    [8, 77],
    [9, 82],
    [11, 81],
    [12, 79],
    [14, 82],
    [15, 81],
    [16, 79],
    [17, 77],
    [18, 76],
    [19, 77],
    [20, 73],
    [21, 74],
  ];
  var BASS = [
    [0, 50],
    [6, 58],
    [12, 55],
    [18, 57],
    [21, 50],
  ];
  var CHORDS = [
    [1, 62],
    [1, 65],
    [4, 62],
    [4, 65],
    [7, 62],
    [7, 65],
    [10, 62],
    [10, 65],
    [13, 62],
    [13, 67],
    [16, 62],
    [16, 67],
    [19, 61],
    [19, 64],
  ];

  function melody(ratio) {
    var x = new Float32Array(Math.round(LENGTH * FS)),
      peak = 0;
    // partials: [frequency multiple, level, decay per second]
    function play(notes, level, attack, partials) {
      notes.forEach(function (note) {
        var f = 440 * Math.pow(2, (note[1] - 69) / 12) * (ratio || 1),
          start = Math.round(note[0] * STEP * FS);
        for (var t = 0; start + t < x.length; t++) {
          var s = t / FS,
            v = 0;
          for (var p = 0; p < partials.length; p++) {
            v += partials[p][1] * Math.exp(-partials[p][2] * s) * Math.sin(2 * Math.PI * f * partials[p][0] * s);
          }
          x[start + t] += level * Math.min(1, s / attack) * v;
        }
      });
    }
    play(TUNE, 1, 0.004, [
      [1, 1, 4],
      [2, 0.25, 7],
      [4, 0.12, 14],
    ]);
    play(BASS, 0.55, 0.012, [
      [1, 1, 3],
      [2, 0.3, 5],
    ]);
    play(CHORDS, 0.22, 0.008, [
      [1, 1, 7],
      [2, 0.2, 10],
    ]);
    var fade = Math.round(0.35 * FS);
    for (var i = 0; i < x.length; i++) {
      x[i] *= Math.min(1, (x.length - 1 - i) / fade);
      peak = Math.max(peak, Math.abs(x[i]));
    }
    for (var j = 0; j < x.length; j++) x[j] *= 0.5 / peak;
    return x;
  }

  // Windowed-sinc low-pass, Hamming window, cutoff pi/max(I,D), gain I, order N = 40*max(I,D).
  function design(I, D) {
    var M = Math.max(I, D),
      N = 40 * M,
      fc = 1 / M,
      h = new Float64Array(N + 1);
    for (var k = 0; k <= N; k++) {
      var n = k - N / 2,
        sinc = n === 0 ? 1 : Math.sin(Math.PI * fc * n) / (Math.PI * fc * n);
      var w = 0.54 - 0.46 * Math.cos((2 * Math.PI * k) / N);
      h[k] = I * fc * sinc * w;
    }
    return h;
  }

  // y[m] = sum_n h[nI + i] x[q - n], q = floor(mD/I), i = mD mod I. Filter delay removed.
  function resample(x, I, D) {
    if (I === D) return Float32Array.from(x);
    var h = design(I, D),
      N = h.length - 1,
      Lx = x.length;
    var Ly = Math.ceil((Lx * I) / D),
      delay = Math.round(N / 2 / D);
    var y = new Float32Array(Ly);
    for (var m = 0; m < Ly; m++) {
      var mm = m + delay,
        q = Math.floor((mm * D) / I),
        i = (mm * D) % I,
        acc = 0;
      for (var k = i, n = 0; k <= N; k += I, n++) {
        var j = q - n;
        if (j >= 0 && j < Lx) acc += h[k] * x[j];
      }
      y[m] = acc;
    }
    return y;
  }

  // WSOLA: 20 ms Hann frames, 50% overlap, search of +-Hs/2 samples (about +-5 ms).
  // r > 1 shortens, r < 1 lengthens. Output length = round(len / r).
  function wsola(x, r) {
    var L = Math.round(0.02 * FS),
      Hs = Math.floor(L / 2),
      M = Math.floor(Hs / 2),
      Ha = r * Hs;
    var Lout = Math.round(x.length / r),
      y = new Float32Array(Lout + L),
      wsum = new Float32Array(Lout + L);
    var win = new Float32Array(L);
    for (var t = 0; t < L; t++) win[t] = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / L);
    var xp = new Float32Array(x.length + 2 * L + 2 * M);
    xp.set(x, M); // padded copy
    var prev = 0;
    for (var k = 0; k * Hs < Lout; k++) {
      var nominal = Math.round(k * Ha),
        best = nominal;
      if (k > 0) {
        var tmpl = prev + Hs,
          bestC = -Infinity;
        for (var d = -M; d <= M; d++) {
          var a = nominal + d;
          if (a < 0) continue;
          var c = 0;
          for (var t2 = 0; t2 < L; t2++) c += xp[M + a + t2] * xp[M + tmpl + t2];
          if (c > bestC) {
            bestC = c;
            best = a;
          }
        }
      }
      if (best + L > x.length + L) break;
      for (var t3 = 0; t3 < L; t3++) {
        y[k * Hs + t3] += win[t3] * xp[M + best + t3];
        wsum[k * Hs + t3] += win[t3];
      }
      prev = best;
    }
    for (var t4 = 0; t4 < Lout; t4++) if (wsum[t4] > 1e-3) y[t4] /= wsum[t4];
    return y.subarray(0, Lout);
  }

  var api = { FS: FS, melody: melody, design: design, resample: resample, wsola: wsola };
  if (typeof module !== "undefined") module.exports = api;
  if (typeof document === "undefined") return;

  var VERSIONS = [
    { name: "Super slowed", I: 3, D: 2 },
    { name: "Slowed", I: 5, D: 4 },
    { name: "Original", I: 1, D: 1 },
    { name: "Sped up", I: 4, D: 5 },
    { name: "Super sped up", I: 2, D: 3 },
  ];
  var ctx = null,
    src = null,
    playing = null,
    x0 = null;

  function draw(cv, y, origLen) {
    // draw at the canvas's real size so text stays sharp and readable on phones
    var dpr = window.devicePixelRatio || 1,
      cssW = cv.clientWidth || 640,
      cssH = 140;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    var g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var W = cssW,
      H = cssH,
      tmax = (1.56 * origLen) / FS;
    var ink = getComputedStyle(document.documentElement).getPropertyValue("--global-text-color").trim() || "#888"; // follows the page's light or dark theme
    g.clearRect(0, 0, W, H);
    g.strokeStyle = "rgba(138,143,152,0.35)";
    g.lineWidth = 1;
    g.font = "11px sans-serif";
    g.fillStyle = "#8a8f98";
    for (var s = 0; s <= tmax; s += W < 420 ? 2 : 1) {
      var px = 30 + ((W - 40) * s) / tmax;
      g.beginPath();
      g.moveTo(px, 8);
      g.lineTo(px, H - 20);
      g.stroke();
      g.fillText(s.toFixed(1) + " s", px - 10, H - 6);
    }
    var xo = 30 + ((W - 40) * (origLen / FS)) / tmax;
    g.strokeStyle = ink;
    g.setLineDash([4, 3]);
    g.beginPath();
    g.moveTo(xo, 8);
    g.lineTo(xo, H - 20);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = ink;
    g.fillText("original length", xo + 4, 18);
    var mid = (H - 20 + 8) / 2,
      amp = (H - 32) / 2,
      step = Math.max(1, Math.floor(y.length / (W - 40)));
    g.strokeStyle = "#D95319";
    g.beginPath();
    for (var i = 0; i < y.length; i += step) {
      var mx = 0;
      for (var j = i; j < Math.min(y.length, i + step); j++) mx = Math.max(mx, Math.abs(y[j]));
      var px2 = 30 + ((W - 40) * (i / FS)) / tmax;
      g.moveTo(px2, mid - (mx * amp) / 0.6);
      g.lineTo(px2, mid + (mx * amp) / 0.6);
    }
    g.stroke();
  }

  // Grey out the button of the version that is playing.
  function setPlaying(button) {
    if (playing) {
      playing.style.opacity = "";
      playing.style.cursor = "pointer";
      playing.removeAttribute("aria-disabled");
    }
    playing = button;
    if (button) {
      button.style.opacity = "0.4";
      button.style.cursor = "default";
      button.setAttribute("aria-disabled", "true");
    }
  }

  function mount(el) {
    var keep = el.getAttribute("data-wsola") === "1";
    if (!x0) x0 = melody();
    el.innerHTML =
      '<div class="vcd-row"></div><canvas style="display:block;width:100%;max-width:640px;height:140px"></canvas>' +
      '<div class="vcd-info" style="font:13px sans-serif;margin:4px 0 1rem"></div>';
    var row = el.querySelector(".vcd-row"),
      cv = el.querySelector("canvas"),
      info = el.querySelector(".vcd-info");
    VERSIONS.forEach(function (v) {
      var b = document.createElement("button");
      b.textContent = v.name;
      b.style.cssText =
        "margin:0 6px 6px 0;padding:4px 10px;font:13px sans-serif;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;cursor:pointer";
      b.onclick = function () {
        if (playing === b) return;
        var y = resample(x0, v.I, v.D);
        if (keep && v.I !== v.D) y = wsola(y, v.I / v.D);
        last = y;
        draw(cv, y, x0.length);
        info.textContent =
          "I/D = " +
          v.I +
          "/" +
          v.D +
          ", pitch \u00d7" +
          (v.D / v.I).toFixed(2) +
          ", length " +
          (y.length / FS).toFixed(2) +
          " s (original " +
          (x0.length / FS).toFixed(2) +
          " s)";
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (src) {
          try {
            src.stop();
          } catch (e) {}
        }
        var buf = ctx.createBuffer(1, y.length, FS);
        buf.copyToChannel(y, 0);
        src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        var current = src;
        current.onended = function () {
          if (src === current) setPlaying(null);
        };
        src.start();
        setPlaying(b);
      };
      row.appendChild(b);
    });
    var last = x0;
    draw(cv, x0, x0.length);
    window.addEventListener("resize", function () {
      draw(cv, last, x0.length);
    });
    // redraw when the site switches between light and dark
    new MutationObserver(function () {
      draw(cv, last, x0.length);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    info.textContent = "Press a version to hear it and see its length.";
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll(".vc-demo"), mount);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(this);
