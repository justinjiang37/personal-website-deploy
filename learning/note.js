/* ============================================================================
   learning/note.js  —  runtime for every notes page in learning/papers/
   Vanilla JS, no dependencies. The only global it creates is window.Note.

   Load it in <head>, AFTER vault.js, with a plain (not async/defer) tag:

     <link rel="stylesheet" href="../note.css">
     <script src="../vault.js"></script>
     <script src="../note.js"></script>

   WHAT IT DOES
   ---------------------------------------------------------------------------
   1. Theme. Reads ?theme=minimal from the URL (falls back
      to sessionStorage, then 'minimal'), sets <html data-theme="...">, loads
      learning/themes/<theme>.css and that theme's web fonts, and remembers the
      choice so links between notes keep the theme. Because the tag is
      synchronous and in <head>, this happens before first paint (no flash).

   2. Header + footer. On DOMContentLoaded it looks up <body data-note-id="...">
      in window.VAULT and builds, inside <article class="note">:
        - a header: "← Vault" back link (returns to the theme's home page at
          #learning), status badge, title, authors · year, tags, summary,
          link to the original paper (node.url)
        - a footer: "Related in the vault", generated from VAULT.links
      Write your own <header class="note-head"> in the page to override it.

   3. Widgets (canvas, themed through the --n-* CSS variables, DPR + resize
      aware, driven by native <input type="range"> so they work by keyboard).

   WIDGET API
   ---------------------------------------------------------------------------
   Note.plot(el, {
     title:   'Optional title',
     caption: 'Optional caption under the widget',
     xLabel:  'x', yLabel: 'y',
     x: [0, 10],                       // x range
     y: [-1, 1],                       // y range, or 'auto'
     samples: 200,                     // points per function series
     height:  260,                     // optional fixed canvas height in px
     params: [                         // each one becomes a slider
       { name:'a', label:'frequency', min:0.5, max:5, step:0.1, value:1,
         format: function (v) { return v.toFixed(1) + ' Hz'; } }
     ],
     series: [                         // EITHER an array of functions of x...
       { label:'sin(a·x)', fn: function (x, p) { return Math.sin(p.a * x); } },
       { label:'envelope', fn: function (x, p) { return 1; }, dash: true }
     ],
     // ...OR one function returning explicit points:
     // series: function (p) { return [{ label:'data', points:[[0,0],[1,2]] }]; },
     marks:   function (p) { return [{ x: 2, y: Math.sin(p.a * 2), label: 'here' }]; },  // optional dots
     readout: function (p) { return 'period = ' + (6.283 / p.a).toFixed(2); }            // optional text line
   });

   Note.bars(el, {
     title, caption, yLabel,
     y: [0, 1],                        // or 'auto'
     params: [ ...same as plot... ],
     bars: function (p) { return [{ label:'cat', value:0.7 }, { label:'dog', value:0.3, muted:true }]; },
     format:  function (v) { return v.toFixed(2); },   // label above each bar
     readout: function (p) { return '...'; }
   });

   Note.stepper(el, {
     steps: [ { title:'Step one', html:'<p>Any HTML.</p>' }, ... ]
   });

   `el` is an element or a CSS selector. Each call returns { el, update(), params }.

   COPY-PASTE EXAMPLE
     <div id="demo"></div>
     <script>
       Note.plot('#demo', {
         x: [0, 10], y: [-1.2, 1.2], xLabel: 'x', yLabel: 'sin(a·x)',
         params: [{ name:'a', label:'a', min:0.5, max:5, step:0.1, value:1 }],
         series: [{ label:'sin(a·x)', fn: function (x, p) { return Math.sin(p.a * x); } }]
       });
     </script>

   DECLARATIVE SHORTHAND (no script needed)
     <div data-stepper>
       <section data-title="First">  <p>Any HTML.</p> </section>
       <section data-title="Second"> <p>More HTML.</p> </section>
     </div>

     <div data-plot='{"x":[0,10],"y":[-1.2,1.2],
          "params":[{"name":"a","label":"a","min":0.5,"max":5,"step":0.1,"value":1}],
          "series":[{"label":"sin(a·x)","expr":"sin(a*x)"}]}'></div>
     ("expr" is a JS expression; x, every param name, and Math.* are in scope.)

   OTHER
     Note.theme   current theme name        Note.home   URL of the theme's page
     Note.node    this note's VAULT entry   Note.refresh()  redraw all widgets
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. THEME BOOT (runs immediately, in <head>)
     ------------------------------------------------------------------------ */
  var GF = 'https://fonts.googleapis.com/css2?family=';
  var THEMES = {
    minimal: { home: 'index.html', fonts: null }
  };
  var KEY = 'vault-theme';
  var script = document.currentScript;
  var ROOT = script && script.src ? script.src.replace(/[^\/]*(\?.*)?$/, '') : '../';   // .../learning/
  var docEl = document.documentElement;

  function pickTheme() {
    var m = /[?&]theme=([a-z]+)/.exec(window.location.search), t = m && m[1];
    if (!THEMES[t]) { try { t = window.sessionStorage.getItem(KEY); } catch (e) { t = null; } }
    if (!THEMES[t]) t = 'minimal';
    try { window.sessionStorage.setItem(KEY, t); } catch (e) {}
    return t;
  }
  var theme = pickTheme();
  docEl.setAttribute('data-theme', theme);
  docEl.classList.add('note-js');

  (function loadSkin() {
    var T = THEMES[theme], html = '';
    if (T.fonts) {
      html += '<link rel="preconnect" href="https://fonts.googleapis.com">' +
              '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
              '<link rel="stylesheet" href="' + T.fonts + '">';
    }
    html += '<link rel="stylesheet" href="' + ROOT + 'themes/' + theme + '.css" data-note-skin="' + theme + '">';
    // document.write keeps the skin render-blocking, so there is no flash of
    // the wrong theme. Falls back to appending if the script was loaded late.
    if (document.readyState === 'loading' && script && !script.async && !script.defer) document.write(html);
    else (document.head || docEl).insertAdjacentHTML('beforeend', html);
  })();

  var HOME = ROOT + '../' + THEMES[theme].home + '#learning';

  /* ------------------------------------------------------------------------
     helpers
     ------------------------------------------------------------------------ */
  function $(x) { return typeof x === 'string' ? document.querySelector(x) : x; }
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function withTheme(href) { return href + (href.indexOf('?') < 0 ? '?' : '&') + 'theme=' + theme; }
  function authorsText(a) { return Array.isArray(a) ? a.join(', ') : (a || ''); }
  var uid = 0;

  var widgets = [];   // every live widget, for Note.refresh()

  /* ------------------------------------------------------------------------
     2. HEADER + FOOTER from window.VAULT
     ------------------------------------------------------------------------ */
  function vault() { return window.VAULT || { nodes: [], links: [] }; }
  function findNode(id) {
    var ns = vault().nodes || [];
    for (var i = 0; i < ns.length; i++) if (String(ns[i].id) === String(id)) return ns[i];
    return null;
  }

  function buildChrome() {
    var id = document.body.getAttribute('data-note-id');
    var node = id ? findNode(id) : null;
    Note.node = node;
    var art = document.querySelector('.note');
    if (!art) return;
    if (node) docEl.setAttribute('data-status', node.status === 'done' ? 'done' : 'draft');

    /* ---- header ---- */
    if (!art.querySelector('.note-head')) {
      var head = h('header', 'note-head');
      var bar = h('nav', 'note-bar');
      bar.setAttribute('aria-label', 'Vault');
      var back = h('a', 'note-back');
      back.href = HOME;
      back.innerHTML = '<span class="note-back-arrow" aria-hidden="true">←</span> <span>Vault</span>';
      bar.appendChild(back);
      var crumb = h('span', 'note-crumb', 'Self Learning');
      bar.appendChild(crumb);
      head.appendChild(bar);

      var kick = h('p', 'note-kicker');
      kick.appendChild(h('span', 'note-kicker-label', 'Paper notes'));
      if (node) {
        var badge = h('span', 'note-status', node.status === 'done' ? 'Written' : 'In progress');
        badge.setAttribute('data-status', node.status === 'done' ? 'done' : 'draft');
        kick.appendChild(badge);
      }
      head.appendChild(kick);

      head.appendChild(h('h1', 'note-title', node ? node.title : ((document.title || '').split(' · ')[0] || 'Untitled note')));
      if (node) {
        var meta = [authorsText(node.authors), node.year].filter(Boolean).join(' · ');
        if (meta) head.appendChild(h('p', 'note-meta', meta));
        if (node.summary) head.appendChild(h('p', 'note-summary', node.summary));
        var row = h('div', 'note-row');
        if (node.tags && node.tags.length) {
          var tags = h('ul', 'note-tags');
          tags.setAttribute('aria-label', 'Tags');
          node.tags.forEach(function (t) { tags.appendChild(h('li', 'note-tag', t)); });
          row.appendChild(tags);
        }
        if (node.url) {
          var src = h('a', 'note-source');
          src.href = node.url; src.target = '_blank'; src.rel = 'noopener';
          src.innerHTML = 'Original paper <span aria-hidden="true">↗</span>';
          row.appendChild(src);
        }
        if (row.childNodes.length) head.appendChild(row);
      } else if (id) {
        head.appendChild(h('p', 'note-meta', 'No entry with id "' + id + '" in vault.js yet.'));
      }
      art.insertBefore(head, art.firstChild);
    }

    /* ---- footer ---- */
    if (!art.querySelector('.note-foot')) {
      var foot = h('footer', 'note-foot');
      var rel = [];
      if (node) {
        (vault().links || []).forEach(function (l) {
          var other = null, out = false;
          if (String(l.source) === String(node.id)) { other = findNode(l.target); out = true; }
          else if (String(l.target) === String(node.id)) other = findNode(l.source);
          if (other) rel.push({ node: other, label: l.label || 'related', out: out });
        });
      }
      if (rel.length) {
        var sec = h('section', 'note-related');
        var hid = 'note-related-h';
        // a <p> with a heading role, not an <h2>, so a skin's ".note h2" styling
        // (rules, counters, big display type) never lands on this small label
        var hh = h('p', 'note-related-title', 'Related in the vault'); hh.id = hid;
        hh.setAttribute('role', 'heading'); hh.setAttribute('aria-level', '2');
        sec.setAttribute('aria-labelledby', hid);
        sec.appendChild(hh);
        var ul = h('ul', 'note-rel-list');
        rel.forEach(function (r) {
          var li = h('li'), a = h(r.node.href ? 'a' : 'div', 'note-rel');
          if (r.node.href) a.href = withTheme(ROOT + r.node.href);
          a.setAttribute('data-status', r.node.status === 'done' ? 'done' : 'draft');
          // outgoing: "this note —label→ other";  incoming: "other —label→ this note"
          var lab = h('span', 'note-rel-label', r.out ? r.label + ' →' : '← ' + r.label);
          lab.title = r.out ? 'This paper: ' + r.label + ' ' + (r.node.short || r.node.title)
                            : (r.node.short || r.node.title) + ': ' + r.label + ' this paper';
          a.appendChild(lab);
          a.appendChild(h('span', 'note-rel-title', r.node.title));
          a.appendChild(h('span', 'note-rel-meta',
            [authorsText(r.node.authors).split(',')[0] + (authorsText(r.node.authors).indexOf(',') > -1 ? ' et al.' : ''),
             r.node.year, r.node.status === 'done' ? null : 'in progress'].filter(Boolean).join(' · ')));
          li.appendChild(a); ul.appendChild(li);
        });
        sec.appendChild(ul);
        foot.appendChild(sec);
      }
      var end = h('p', 'note-end');
      var b2 = h('a', 'note-back');
      b2.href = HOME;
      b2.innerHTML = '<span class="note-back-arrow" aria-hidden="true">←</span> <span>Back to the vault</span>';
      end.appendChild(b2);
      foot.appendChild(end);
      art.appendChild(foot);
    }
  }

  /* ------------------------------------------------------------------------
     3. WIDGETS — shared pieces
     ------------------------------------------------------------------------ */
  function tokens(el) {
    var cs = getComputedStyle(el);
    function v(n, fb) { var s = cs.getPropertyValue(n).trim(); return s || fb; }
    var accent = v('--n-accent', '#2563eb');
    return {
      ink: v('--n-ink', '#18181b'), body: v('--n-body', '#3f3f46'), muted: v('--n-muted', '#71717a'),
      faint: v('--n-faint', '#a1a1aa'), line: v('--n-line', '#e4e4e7'), accent: accent,
      bg: v('--n-surface', 'transparent'),
      font: v('--n-font-plot', v('--n-font', 'system-ui, sans-serif')),
      series: [v('--n-plot-1', accent), v('--n-plot-2', '#f97316'), v('--n-plot-3', '#10b981'),
               v('--n-plot-4', '#a855f7'), v('--n-plot-5', '#71717a')]
    };
  }

  function decimals(step) {
    var s = String(step == null ? 1 : step), i = s.indexOf('.');
    return i < 0 ? 0 : s.length - i - 1;
  }

  // Sliders. Returns the live params object { name: value }.
  function buildControls(box, params, onChange) {
    var p = {};
    (params || []).forEach(function (q) {
      var id = 'nw-ctl-' + (++uid);
      var fmt = typeof q.format === 'function' ? q.format : function (v) { return v.toFixed(decimals(q.step)); };
      var row = h('div', 'nw-ctl');
      var lab = h('label', 'nw-ctl-label', q.label || q.name); lab.htmlFor = id;
      var inp = h('input', 'nw-range');
      inp.type = 'range'; inp.id = id;
      inp.min = q.min; inp.max = q.max; inp.step = q.step == null ? 'any' : q.step;
      inp.value = q.value == null ? q.min : q.value;
      var out = h('output', 'nw-ctl-val'); out.htmlFor = id;
      function sync() {
        p[q.name] = parseFloat(inp.value);
        out.textContent = fmt(p[q.name]);
        inp.setAttribute('aria-valuetext', out.textContent);
        var f = (p[q.name] - q.min) / ((q.max - q.min) || 1);
        inp.style.setProperty('--nw-fill', (clamp(f, 0, 1) * 100).toFixed(1) + '%');
      }
      inp.addEventListener('input', function () { sync(); onChange(); });
      sync();
      row.appendChild(lab); row.appendChild(inp); row.appendChild(out);
      box.appendChild(row);
    });
    return p;
  }

  // Shared widget frame: title, canvas, legend, readout, controls, caption.
  function frame(el, kind, opts) {
    el = $(el);
    if (!el) throw new Error('Note.' + kind + ': element not found');
    el.textContent = '';
    el.classList.add('nw', 'nw-' + kind);
    el.setAttribute('role', 'group');
    var f = { el: el };
    if (opts.title) { f.title = h('div', 'nw-title', opts.title); el.appendChild(f.title); el.setAttribute('aria-label', opts.title); }
    f.wrap = h('div', 'nw-canvas');
    f.canvas = h('canvas');
    f.canvas.setAttribute('role', 'img');
    f.canvas.setAttribute('aria-label', (opts.title || kind) + ' (interactive chart, use the sliders below)');
    f.wrap.appendChild(f.canvas); el.appendChild(f.wrap);
    f.legend = h('div', 'nw-legend'); el.appendChild(f.legend);
    f.readout = h('div', 'nw-readout'); f.readout.setAttribute('aria-live', 'polite'); el.appendChild(f.readout);
    f.controls = h('div', 'nw-controls'); el.appendChild(f.controls);
    if (opts.caption) el.appendChild(h('div', 'nw-caption', opts.caption));
    return f;
  }

  // DPR-aware canvas that redraws on resize. draw(ctx, w, h, tokens)
  function liveCanvas(f, opts, draw) {
    var ctx = f.canvas.getContext('2d'), raf = 0;
    function paint() {
      raf = 0;
      var w = f.wrap.clientWidth;
      if (!w) return;
      var hgt = opts.height || Math.round(clamp(w * 0.5, 200, 300));
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      if (f.canvas.width !== Math.round(w * dpr) || f.canvas.height !== Math.round(hgt * dpr)) {
        f.canvas.width = Math.round(w * dpr); f.canvas.height = Math.round(hgt * dpr);
        f.canvas.style.height = hgt + 'px';
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, hgt);
      draw(ctx, w, hgt, tokens(f.el));
    }
    function update() { if (!raf) raf = window.requestAnimationFrame(paint); }
    if (window.ResizeObserver) new ResizeObserver(update).observe(f.wrap);
    else window.addEventListener('resize', update);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
    return { update: update, paintNow: paint };
  }

  function niceStep(span, target) {
    var raw = span / Math.max(target, 1), mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function ticks(lo, hi, target) {
    var step = niceStep(hi - lo, target), out = [], t = Math.ceil(lo / step - 1e-9) * step;
    for (; t <= hi + step * 1e-6; t += step) out.push(Math.abs(t) < step * 1e-9 ? 0 : t);
    return { values: out, step: step };
  }
  function tickLabel(v, step) {
    var a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1e6) return (v / 1e6).toFixed(step >= 1e6 ? 0 : 1) + 'M';
    if (a >= 1e4) return (v / 1000).toFixed(step >= 1000 ? 0 : 1) + 'k';
    if (a < 1e-3) return v.toExponential(1).replace('.0e', 'e');
    var d = Math.max(0, Math.min(4, -Math.floor(Math.log(step) / Math.LN10 + 1e-9)));
    return v.toFixed(d);
  }

  function setLegend(box, items, tk) {
    box.textContent = '';
    if (!items.length || (items.length === 1 && !items[0].label)) { box.hidden = true; return; }
    box.hidden = false;
    items.forEach(function (it, i) {
      if (!it.label) return;
      var s = h('span', 'nw-key');
      var sw = h('span', 'nw-swatch' + (it.dash ? ' is-dash' : ''));
      sw.style.color = tk.series[(it.color != null ? it.color : i) % tk.series.length];
      s.appendChild(sw); s.appendChild(document.createTextNode(it.label));
      box.appendChild(s);
    });
  }
  function setReadout(f, opts, p) {
    if (typeof opts.readout !== 'function') { f.readout.hidden = true; return; }
    var r = opts.readout(p);
    f.readout.hidden = r == null || r === '';
    f.readout.innerHTML = r == null ? '' : r;
  }

  /* ------------------------------------------------------------------------
     Note.plot
     ------------------------------------------------------------------------ */
  function plot(el, opts) {
    opts = opts || {};
    var f = frame(el, 'plot', opts), lc;
    var p = buildControls(f.controls, opts.params, function () { lc.update(); });
    if (!opts.params || !opts.params.length) f.controls.hidden = true;
    var xr = opts.x || [0, 1], N = Math.max(2, opts.samples || 200), legendSig = '';

    function compute() {
      var out = [];
      if (typeof opts.series === 'function') {
        (opts.series(p) || []).forEach(function (s) { out.push({ label: s.label, dash: s.dash, color: s.color, dots: s.dots, pts: s.points || [] }); });
      } else {
        (opts.series || []).forEach(function (s) {
          var pts = [];
          if (s.points) pts = s.points;
          else for (var i = 0; i < N; i++) { var x = xr[0] + (xr[1] - xr[0]) * i / (N - 1); pts.push([x, s.fn(x, p)]); }
          out.push({ label: typeof s.label === 'function' ? s.label(p) : s.label, dash: s.dash, color: s.color, dots: s.dots, pts: pts });
        });
      }
      return out;
    }

    lc = liveCanvas(f, opts, function (ctx, w, hgt, tk) {
      var data = compute(), marks = typeof opts.marks === 'function' ? (opts.marks(p) || []) : [];
      var y0, y1, i, j;
      if (Array.isArray(opts.y)) { y0 = opts.y[0]; y1 = opts.y[1]; }
      else {
        y0 = Infinity; y1 = -Infinity;
        data.forEach(function (s) { s.pts.forEach(function (q) { if (isFinite(q[1])) { if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } }); });
        if (!isFinite(y0)) { y0 = 0; y1 = 1; }
        if (y0 === y1) { y0 -= 1; y1 += 1; }
        var pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad;
      }
      var x0 = xr[0], x1 = xr[1];
      var fs = w < 420 ? 10 : 11;
      ctx.font = fs + 'px ' + tk.font;
      var yt = ticks(y0, y1, hgt < 230 ? 4 : 5), xt = ticks(x0, x1, w < 420 ? 4 : 7);
      var maxLab = 0;
      yt.values.forEach(function (v) { maxLab = Math.max(maxLab, ctx.measureText(tickLabel(v, yt.step)).width); });
      var lastX = xt.values.length ? ctx.measureText(tickLabel(xt.values[xt.values.length - 1], xt.step)).width : 0;
      var L = Math.ceil(maxLab) + 12 + (opts.yLabel ? 16 : 0), R = Math.max(12, Math.ceil(lastX / 2) + 3), T = 10, B = 22 + (opts.xLabel ? 16 : 0);
      var pw = w - L - R, ph = hgt - T - B;
      function X(x) { return L + (x - x0) / (x1 - x0) * pw; }
      function Y(y) { return T + (1 - (y - y0) / (y1 - y0)) * ph; }

      // grid + ticks
      ctx.lineWidth = 1; ctx.strokeStyle = tk.line; ctx.fillStyle = tk.muted;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      yt.values.forEach(function (v) {
        var yy = Math.round(Y(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(L + pw, yy); ctx.stroke();
        ctx.fillText(tickLabel(v, yt.step), L - 7, yy);
      });
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      xt.values.forEach(function (v) {
        var xx = Math.round(X(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(xx, T + ph); ctx.lineTo(xx, T + ph + 4); ctx.stroke();
        ctx.fillText(tickLabel(v, xt.step), xx, T + ph + 7);
      });
      // zero line a touch stronger
      if (y0 < 0 && y1 > 0) {
        ctx.strokeStyle = tk.faint; var zy = Math.round(Y(0)) + 0.5;
        ctx.beginPath(); ctx.moveTo(L, zy); ctx.lineTo(L + pw, zy); ctx.stroke();
      }
      // axis labels
      ctx.fillStyle = tk.muted;
      if (opts.xLabel) { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(opts.xLabel, L + pw / 2, hgt - 2); }
      if (opts.yLabel) {
        ctx.save(); ctx.translate(11, T + ph / 2); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(opts.yLabel, 0, 0); ctx.restore();
      }

      // series
      ctx.save();
      ctx.beginPath(); ctx.rect(L, T - 1, pw, ph + 2); ctx.clip();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (i = 0; i < data.length; i++) {
        var s = data[i], colr = tk.series[(s.color != null ? s.color : i) % tk.series.length];
        ctx.strokeStyle = colr; ctx.fillStyle = colr; ctx.lineWidth = s.dash ? 1.5 : 2;
        ctx.setLineDash(s.dash ? [5, 4] : []);
        if (s.dots) {
          for (j = 0; j < s.pts.length; j++) {
            if (!isFinite(s.pts[j][1])) continue;
            ctx.beginPath(); ctx.arc(X(s.pts[j][0]), Y(s.pts[j][1]), s.dots === true ? 2.5 : s.dots, 0, 6.2832); ctx.fill();
          }
          continue;
        }
        var pen = false;
        ctx.beginPath();
        for (j = 0; j < s.pts.length; j++) {
          var q = s.pts[j];
          if (!isFinite(q[1])) { pen = false; continue; }
          if (pen) ctx.lineTo(X(q[0]), Y(q[1])); else { ctx.moveTo(X(q[0]), Y(q[1])); pen = true; }
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // marks
      marks.forEach(function (m, k) {
        if (!isFinite(m.x) || !isFinite(m.y)) return;
        var mx = X(m.x), my = Y(m.y), colr = tk.series[(m.color != null ? m.color : k) % tk.series.length];
        if (m.guide !== false) {
          ctx.strokeStyle = tk.faint; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
          ctx.beginPath(); ctx.moveTo(Math.round(mx) + 0.5, T); ctx.lineTo(Math.round(mx) + 0.5, T + ph); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, 6.2832); ctx.fillStyle = colr; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = isClearish(tk.bg) ? getComputedStyle(document.body).backgroundColor : tk.bg; ctx.stroke();
        if (m.label) {
          ctx.fillStyle = tk.ink; ctx.textBaseline = 'bottom';
          var right = mx + 8 + ctx.measureText(m.label).width < L + pw;
          ctx.textAlign = right ? 'left' : 'right';
          ctx.fillText(m.label, mx + (right ? 8 : -8), my - 5 < T + 12 ? my + 18 : my - 5);
        }
      });

      var sig = data.map(function (s) { return s.label + (s.dash ? '~' : ''); }).join('|');
      if (sig !== legendSig) { legendSig = sig; setLegend(f.legend, data, tk); }
      setReadout(f, opts, p);
    });
    lc.update();
    var w = { el: f.el, params: p, update: lc.update };
    widgets.push(w);
    return w;
  }
  function isClearish(c) { return !c || c === 'transparent' || /,\s*0\s*\)$/.test(c); }

  /* ------------------------------------------------------------------------
     Note.bars
     ------------------------------------------------------------------------ */
  function bars(el, opts) {
    opts = opts || {};
    var f = frame(el, 'bars', opts), lc;
    f.legend.hidden = true;
    var p = buildControls(f.controls, opts.params, function () { lc.update(); });
    if (!opts.params || !opts.params.length) f.controls.hidden = true;
    var fmt = typeof opts.format === 'function' ? opts.format : function (v) { return v.toFixed(2); };

    lc = liveCanvas(f, opts, function (ctx, w, hgt, tk) {
      var data = opts.bars(p) || [], n = data.length || 1, i;
      var y0 = 0, y1;
      if (Array.isArray(opts.y)) { y0 = opts.y[0]; y1 = opts.y[1]; }
      else {
        y1 = 0;
        data.forEach(function (b) { if (b.value > y1) y1 = b.value; if (b.value < y0) y0 = b.value; });
        if (y1 === y0) y1 = y0 + 1;
        y1 += (y1 - y0) * 0.12;
      }
      var fs = w < 420 ? 10 : 11;
      ctx.font = fs + 'px ' + tk.font;
      var yt = ticks(y0, y1, 4), maxLab = 0, maxCat = 0;
      yt.values.forEach(function (v) { maxLab = Math.max(maxLab, ctx.measureText(tickLabel(v, yt.step)).width); });
      data.forEach(function (b) { maxCat = Math.max(maxCat, ctx.measureText(b.label).width); });
      var L = Math.ceil(maxLab) + 12 + (opts.yLabel ? 16 : 0), R = 8, T = 18;
      var pw = w - L - R, band = pw / n, tilt = maxCat > band - 6;
      var B = tilt ? Math.min(64, Math.ceil(maxCat * 0.72) + 14) : 24;
      var ph = hgt - T - B;
      function Y(v) { return T + (1 - (v - y0) / (y1 - y0)) * ph; }

      ctx.lineWidth = 1; ctx.strokeStyle = tk.line; ctx.fillStyle = tk.muted;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      yt.values.forEach(function (v) {
        var yy = Math.round(Y(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(L + pw, yy); ctx.stroke();
        ctx.fillText(tickLabel(v, yt.step), L - 7, yy);
      });
      if (opts.yLabel) {
        ctx.save(); ctx.translate(11, T + ph / 2); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(opts.yLabel, 0, 0); ctx.restore();
      }
      var bw = Math.min(band * 0.68, 56), base = Y(Math.max(y0, 0));
      var showVals = band >= ctx.measureText(fmt(0.888)).width + 2;
      for (i = 0; i < data.length; i++) {
        var b = data[i], cx = L + band * (i + 0.5), top = Y(clamp(b.value, y0, y1));
        var colr = b.muted ? tk.faint : tk.series[(b.color || 0) % tk.series.length];
        var x = cx - bw / 2, yy = Math.min(top, base), hh = Math.max(Math.abs(base - top), 1), rr = Math.min(3, bw / 2, hh);
        ctx.fillStyle = colr;
        ctx.beginPath();
        ctx.moveTo(x, yy + hh); ctx.lineTo(x, yy + rr); ctx.quadraticCurveTo(x, yy, x + rr, yy);
        ctx.lineTo(x + bw - rr, yy); ctx.quadraticCurveTo(x + bw, yy, x + bw, yy + rr); ctx.lineTo(x + bw, yy + hh);
        ctx.closePath(); ctx.fill();
        if (showVals) {
          ctx.fillStyle = b.muted ? tk.muted : tk.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText(fmt(b.value), cx, yy - 3);
        }
        ctx.fillStyle = b.muted ? tk.muted : tk.body;
        if (tilt) {
          ctx.save(); ctx.translate(cx + 3, T + ph + 8); ctx.rotate(-Math.PI / 4);
          ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(b.label, 0, 0); ctx.restore();
        } else { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(b.label, cx, T + ph + 7); }
      }
      // baseline
      ctx.strokeStyle = tk.faint; ctx.beginPath();
      ctx.moveTo(L, Math.round(base) + 0.5); ctx.lineTo(L + pw, Math.round(base) + 0.5); ctx.stroke();
      setReadout(f, opts, p);
    });
    lc.update();
    var w = { el: f.el, params: p, update: lc.update };
    widgets.push(w);
    return w;
  }

  /* ------------------------------------------------------------------------
     Note.stepper
     ------------------------------------------------------------------------ */
  function stepper(el, opts) {
    el = $(el);
    if (!el) throw new Error('Note.stepper: element not found');
    var steps = (opts && opts.steps) || [], at = 0, n = steps.length;
    el.textContent = '';
    el.classList.add('nw', 'nw-stepper');
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', (opts && opts.title) || 'Step-by-step explanation');
    if (opts && opts.title) el.appendChild(h('div', 'nw-title', opts.title));

    var top = h('div', 'nw-step-top');
    var count = h('span', 'nw-step-count'); count.setAttribute('aria-live', 'polite');
    var dots = h('div', 'nw-step-dots');
    top.appendChild(count); top.appendChild(dots);
    var stack = h('div', 'nw-step-stack');
    var panes = steps.map(function (s, i) {
      var pane = h('div', 'nw-step');
      if (s.title) pane.appendChild(h('h4', 'nw-step-title', s.title));
      var body = h('div', 'nw-step-body');
      if (s.node) body.appendChild(s.node); else body.innerHTML = s.html || '';
      pane.appendChild(body);
      stack.appendChild(pane);
      var d = h('button', 'nw-dot'); d.type = 'button';
      d.setAttribute('aria-label', 'Step ' + (i + 1) + (s.title ? ': ' + s.title : ''));
      d.addEventListener('click', function () { go(i); });
      dots.appendChild(d);
      return pane;
    });
    var nav = h('div', 'nw-step-nav');
    var prev = h('button', 'nw-btn nw-prev', '← Back'); prev.type = 'button';
    var next = h('button', 'nw-btn nw-next', 'Next →'); next.type = 'button';
    prev.addEventListener('click', function () { go(at - 1); });
    next.addEventListener('click', function () { go(at + 1); });
    nav.appendChild(prev); nav.appendChild(next);
    el.appendChild(top); el.appendChild(stack); el.appendChild(nav);
    el.addEventListener('keydown', function (e) {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') { go(at + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { go(at - 1); e.preventDefault(); }
    });

    function go(i) {
      at = clamp(i, 0, n - 1);
      panes.forEach(function (pn, k) {
        pn.classList.toggle('is-on', k === at);
        pn.setAttribute('aria-hidden', k === at ? 'false' : 'true');
        dots.children[k].classList.toggle('is-on', k === at);
        dots.children[k].classList.toggle('is-done', k < at);
        if (k === at) dots.children[k].setAttribute('aria-current', 'step'); else dots.children[k].removeAttribute('aria-current');
      });
      count.textContent = 'Step ' + (at + 1) + ' of ' + n;
      prev.disabled = at === 0; next.disabled = at === n - 1;
    }
    go(0);
    return { el: el, go: go, update: function () {} };
  }

  /* ------------------------------------------------------------------------
     Declarative shorthand
     ------------------------------------------------------------------------ */
  function compileExpr(expr, names) {
    /* jshint evil:true */
    var fn = new Function('x', 'p', 'with (Math) { with (p) { return (' + expr + '); } }');
    return function (x, p) { return fn(x, p); };
  }
  function autoInit() {
    [].forEach.call(document.querySelectorAll('[data-stepper]'), function (el) {
      if (el.classList.contains('nw')) return;
      var steps = [].map.call(el.children, function (c) {
        var d = document.createElement('div');
        while (c.firstChild) d.appendChild(c.firstChild);
        return { title: c.getAttribute('data-title') || '', node: d };
      });
      stepper(el, { steps: steps, title: el.getAttribute('data-stepper') || '' });
    });
    [].forEach.call(document.querySelectorAll('[data-plot]'), function (el) {
      if (el.classList.contains('nw')) return;
      try {
        var o = JSON.parse(el.getAttribute('data-plot'));
        (o.series || []).forEach(function (s) { if (s.expr) s.fn = compileExpr(s.expr); });
        plot(el, o);
      } catch (e) {
        el.textContent = 'Plot config error: ' + e.message;
        el.classList.add('nw', 'nw-error');
      }
    });
  }

  /* ------------------------------------------------------------------------
     public API + boot
     ------------------------------------------------------------------------ */
  var Note = {
    theme: theme,
    home: HOME,
    root: ROOT,
    node: null,
    plot: plot,
    bars: bars,
    stepper: stepper,
    refresh: function () { widgets.forEach(function (w) { w.update(); }); }
  };
  window.Note = Note;

  function ready() { buildChrome(); autoInit(); Note.refresh(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
  window.addEventListener('load', function () { Note.refresh(); });
})();
