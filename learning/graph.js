/* ============================================================================
   learning/graph.js  —  the Self Learning vault graph (Obsidian-style node map)
   Vanilla JS, no dependencies. The only global it creates is window.VaultGraph.

   USAGE (from a root page such as index.html)
   ---------------------------------------------------------------------------
     <div id="vault-graph"></div>
     <script src="learning/vault.js"></script>
     <script src="learning/graph.js"></script>
     <script>
       var graph = VaultGraph.mount(document.getElementById('vault-graph'), {
         data:  window.VAULT,     // { nodes:[...], links:[...] }  (see vault.js)
         theme: 'minimal',        // only 'minimal' exists today
         base:  'learning/'       // prefix for node.href
       });
     </script>

   Clicking a node goes to   base + node.href + '?theme=' + theme

   OPTIONS (all optional except data)
     data      vault object. Defaults to window.VAULT.
     theme     appended to note links as ?theme=. Default 'minimal'.
     base      path prefix for node.href. Default 'learning/'.
     cursor    false = never touch the canvas cursor (for pages that draw their
               own cursor). Default true (pointer over nodes, grabbing on drag).
     showList  true = leave the <ul class="vg-list"> visible so a theme can
               style it as a real index. Default false (visually hidden,
               still reachable by keyboard and crawlers).
     onOpen    function(node, url, event). Return false to cancel navigation.

   INSTANCE
     graph.refresh()        re-read CSS variables + size, redraw
     graph.highlight(id)    highlight a node from outside (null clears)
     graph.nodes()          snapshot [{ id, x, y, r }] in container pixels
     graph.destroy()        remove everything, stop the loop

   EVENTS (dispatched on the container, bubble)
     'vg:hover'  detail: { node }   node is null when the hover ends
     'vg:open'   detail: { node, url }   cancelable
   The container also gets the class "vg-over-node" while a node is hovered.

   SKINNING — every colour and font is a CSS custom property read off the
   container with getComputedStyle. Set them in the page's CSS:

     --vg-bg            canvas background + label halo (default transparent)
     --vg-node          fill of a finished ("done") node
     --vg-node-draft    outline of a draft node (drawn hollow)
     --vg-node-active   fill/outline of the hovered or focused node
     --vg-edge          link line
     --vg-edge-active   link line touching the hovered node
     --vg-label         label text when highlighted
     --vg-label-dim     label text at rest
     --vg-accent        relationship text on highlighted links
     --vg-ring          halo ring around the hovered / focused node
     --vg-font          font-family for canvas labels and the tooltip
   optional extras:
     --vg-font-size        label size in px            (default 11.5)
     --vg-font-weight      label weight                (default 500)
     --vg-label-transform  'uppercase' | 'none'        (default none)
     --vg-edge-width       link width in px            (default 1)
     --vg-node-scale       multiplier on node radius   (default 1)
     --vg-tip-bg / --vg-tip-ink / --vg-tip-border / --vg-tip-radius
                           default tooltip look (or just restyle .vg-tip)

   DOM IT INJECTS (all zero-specificity defaults, so any theme rule wins)
     .vg-host                 class added to your container
       canvas.vg-canvas
       div.vg-tip[.is-on][.is-draft][data-place="above|below|left|right"]
         div.vg-tip-title
         div.vg-tip-meta        "Authors · 2017"
         div.vg-tip-tags > span.vg-tag
         div.vg-tip-sum         one-line summary
         div.vg-tip-status      "Read my notes" / "Notes in progress"
       ul.vg-list[.vg-sr] > li > a.vg-link[data-id][data-status]
       span.vg-probe            (internal, invisible)
   ========================================================================== */
(function () {
  'use strict';

  var STYLE_ID = 'vg-structural-css';
  var CSS = [
    ':where(.vg-host){position:relative;display:block;height:clamp(360px,62vw,520px);-webkit-tap-highlight-color:transparent}',
    ':where(.vg-canvas){position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:pan-y pinch-zoom;-webkit-user-select:none;user-select:none;outline:none}',
    ':where(.vg-probe){position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none}',
    ':where(.vg-tip){position:absolute;left:0;top:0;z-index:2;box-sizing:border-box;width:max-content;max-width:min(280px,calc(100% - 16px));pointer-events:none;opacity:0;visibility:hidden;transition:opacity .14s ease,visibility 0s linear .14s;padding:10px 12px;border:1px solid var(--vg-tip-border,var(--vg-edge,rgba(0,0,0,.15)));border-radius:var(--vg-tip-radius,10px);background:var(--vg-tip-bg,#fff);color:var(--vg-tip-ink,var(--vg-label,#18181b));font-family:var(--vg-font,system-ui,sans-serif);font-size:12px;line-height:1.45;text-align:left}',
    ':where(.vg-narrow .vg-tip){max-width:min(232px,calc(100% - 16px))}',
    ':where(.vg-tip.is-on){opacity:1;visibility:visible;transition-delay:0s}',
    ':where(.vg-tip-title){font-size:13px;font-weight:650;line-height:1.3}',
    ':where(.vg-tip-meta){margin-top:2px;color:var(--vg-label-dim,#71717a)}',
    ':where(.vg-tip-tags){display:flex;flex-wrap:wrap;gap:4px;margin-top:7px}',
    ':where(.vg-tip-tags:empty){display:none}',
    ':where(.vg-tag){padding:0 7px;border:1px solid var(--vg-tip-border,var(--vg-edge,rgba(0,0,0,.15)));border-radius:999px;font-size:10.5px;line-height:1.6;color:var(--vg-label-dim,#71717a)}',
    ':where(.vg-tip-sum){margin-top:7px}',
    ':where(.vg-tip-sum:empty){display:none}',
    ':where(.vg-tip-status){margin-top:7px;font-size:11px;font-weight:600;color:var(--vg-accent,#2563eb)}',
    ':where(.vg-tip.is-draft .vg-tip-status){color:var(--vg-label-dim,#71717a)}',
    ':where(.vg-list.vg-sr){position:absolute;left:0;top:0;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;list-style:none}',
    ':where(.vg-empty){position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--vg-label-dim,#71717a);font-family:var(--vg-font,system-ui,sans-serif)}',
    '@media (prefers-reduced-motion:reduce){:where(.vg-tip){transition:none}}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    // first in <head>, so page/theme CSS always comes later and wins
    var head = document.head || document.documentElement;
    head.insertBefore(s, head.firstChild);
  }

  /* ---------- small helpers ---------- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function hashStr(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  // ASCII-only uppercase, so symbols like π keep their meaning
  function upper(t) { return t.replace(/[a-z]/g, function (c) { return c.toUpperCase(); }); }
  function isClear(c) {
    return !c || c === 'transparent' || /rgba\([^)]*,\s*0\s*\)$/.test(c) || /\/\s*0\s*\)$/.test(c);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function authorsShort(a) {
    if (!a) return '';
    if (Array.isArray(a)) return a.length > 2 ? a[0] + ' et al.' : a.join(' & ');
    return String(a);
  }

  /* ======================================================================== */
  function mount(host, opts) {
    if (typeof host === 'string') host = document.querySelector(host);
    if (!host) throw new Error('VaultGraph.mount: container not found');
    opts = opts || {};
    var data = opts.data || window.VAULT || { nodes: [], links: [] };
    var theme = opts.theme || 'minimal';
    var base = opts.base == null ? 'learning/' : opts.base;
    var useCursor = opts.cursor !== false;

    injectCSS();
    host.classList.add('vg-host');
    host.setAttribute('data-vg-theme', theme);

    /* ---------- DOM ---------- */
    var canvas = el('canvas', 'vg-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    var ctx = canvas.getContext('2d');
    var probe = el('span', 'vg-probe');
    // Colours are read back synchronously, so the probe must never animate
    // (host pages often set a transition on * in their reduced-motion reset).
    probe.style.setProperty('transition', 'none', 'important');
    probe.style.setProperty('animation', 'none', 'important');
    var tip = el('div', 'vg-tip');
    tip.setAttribute('role', 'tooltip');
    var tipTitle = el('div', 'vg-tip-title'), tipMeta = el('div', 'vg-tip-meta'),
        tipTags = el('div', 'vg-tip-tags'), tipSum = el('div', 'vg-tip-sum'),
        tipStatus = el('div', 'vg-tip-status');
    tip.appendChild(tipTitle); tip.appendChild(tipMeta); tip.appendChild(tipTags);
    tip.appendChild(tipSum); tip.appendChild(tipStatus);
    var list = el('ul', 'vg-list' + (opts.showList ? '' : ' vg-sr'));
    list.setAttribute('aria-label', 'Papers in the vault');
    host.appendChild(canvas); host.appendChild(probe); host.appendChild(tip); host.appendChild(list);

    /* ---------- model ---------- */
    var rawNodes = (data.nodes || []).filter(function (n) { return n && n.id != null; });
    var rand = mulberry32(hashStr(rawNodes.map(function (n) { return n.id; }).join('|')) || 1);
    var byId = {};
    var nodes = rawNodes.map(function (n, i) {
      var o = {
        d: n, id: String(n.id), i: i, x: 0, y: 0, vx: 0, vy: 0, deg: 0, r: 6,
        a: 1, hl: 0, label: String(n.short || n.title || n.id), lw: 0, showLabel: true,
        draft: n.status !== 'done', nbr: {},
        p1: rand() * 6.283, p2: rand() * 6.283, w1: 0.32 + rand() * 0.4, w2: 0.32 + rand() * 0.4,
        bw: 0, bh: 0
      };
      byId[o.id] = o;
      return o;
    });
    var links = [];
    (data.links || []).forEach(function (l) {
      var s = byId[l.source], t = byId[l.target];
      if (!s || !t || s === t) return;
      s.deg++; t.deg++; s.nbr[t.id] = true; t.nbr[s.id] = true;
      links.push({ s: s, t: t, label: l.label || '', a: 1, hl: 0, k: 1, bias: 0.5 });
    });
    links.forEach(function (l) {
      l.k = 1 / Math.min(l.s.deg, l.t.deg);
      l.bias = l.s.deg / (l.s.deg + l.t.deg);
    });
    var manyNodes = nodes.length > 28;
    var maxDeg = nodes.reduce(function (m, n) { return Math.max(m, n.deg); }, 0);

    function urlFor(n) {
      if (!n.d.href) return null;
      var u = base + n.d.href;
      return u + (u.indexOf('?') < 0 ? '?' : '&') + 'theme=' + encodeURIComponent(theme);
    }

    /* ---------- accessible list of real links ---------- */
    nodes.forEach(function (n) {
      var li = el('li'), a = el('a', 'vg-link');
      var u = urlFor(n);
      if (u) a.href = u;
      a.setAttribute('data-id', n.id);
      a.setAttribute('data-status', n.draft ? 'draft' : 'done');
      a.textContent = (n.d.title || n.label) +
        (n.d.authors || n.d.year ? ' (' + [authorsShort(n.d.authors), n.d.year].filter(Boolean).join(', ') + ')' : '') +
        (n.draft ? ', notes in progress' : '');
      a.addEventListener('focus', function () { setActive(n, 'focus'); });
      a.addEventListener('blur', function () { if (activeSrc === 'focus') setActive(null); });
      li.appendChild(a); list.appendChild(li);
      n.link = a;
    });
    if (!nodes.length) host.appendChild(el('div', 'vg-empty', 'No papers in the vault yet.'));

    /* ---------- state ---------- */
    var W = 0, H = 0, dpr = 1, laidOut = false, destroyed = false;
    var V = {};                       // resolved CSS variables
    var P = { link: 80, charge: 280, gx: 0.03, gy: 0.03 };
    var LABEL_H = 14, LABEL_GAP = 5;
    var active = null, activeSrc = null;   // highlighted node + what caused it
    var drag = null;
    var alpha = 0.05, ALPHA_REST = 0.05, alphaTarget = ALPHA_REST, DRIFT = 0.06;
    var inView = true, raf = 0, lastT = 0, simT = 0, dirty = true;
    var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = !!(mqReduce && mqReduce.matches);

    /* ---------- CSS variables ---------- */
    function readVars() {
      var cs = getComputedStyle(host);
      var ink = cs.color || '#18181b';
      function raw(name) { return cs.getPropertyValue(name).trim(); }
      function col(name, fallback) {
        probe.style.color = ink;
        probe.style.color = fallback;       // ignored if the browser can't parse it
        var v = raw(name);
        if (v) probe.style.color = v;
        return getComputedStyle(probe).color || ink;
      }
      function mix(pct) { return 'color-mix(in srgb, ' + ink + ' ' + pct + '%, transparent)'; }
      function num(name, fallback) { var v = parseFloat(raw(name)); return isFinite(v) ? v : fallback; }
      V.bg = col('--vg-bg', 'transparent');
      V.hasBg = !isClear(V.bg);
      V.node = col('--vg-node', ink);
      V.draft = col('--vg-node-draft', mix(55));
      V.nodeActive = col('--vg-node-active', '#2563eb');
      V.edge = col('--vg-edge', mix(20));
      V.edgeActive = col('--vg-edge-active', mix(70));
      V.label = col('--vg-label', ink);
      V.labelDim = col('--vg-label-dim', mix(60));
      V.accent = col('--vg-accent', '#2563eb');
      V.ring = col('--vg-ring', 'color-mix(in srgb, #2563eb 28%, transparent)');
      V.font = raw('--vg-font') || cs.fontFamily || 'system-ui, sans-serif';
      V.size = num('--vg-font-size', 11.5);
      V.weight = raw('--vg-font-weight') || '500';
      V.upper = /upper/i.test(raw('--vg-label-transform'));
      V.edgeW = num('--vg-edge-width', 1);
      V.scale = num('--vg-node-scale', 1);
      V.labelFont = V.weight + ' ' + V.size + 'px ' + V.font;
      V.edgeFont = '500 ' + Math.max(9, V.size - 1.5) + 'px ' + V.font;
      LABEL_H = Math.round(V.size * 1.25);
      measure();
    }

    function measure() {
      var small = W && W < 520 ? 0.88 : 1;
      ctx.font = V.labelFont;
      nodes.forEach(function (n) {
        n.text = V.upper ? upper(n.label) : n.label;
        n.lw = ctx.measureText(n.text).width;
        n.r = (4.5 + 2.6 * Math.sqrt(n.deg)) * V.scale * small;
        n.showLabel = !manyNodes || n.deg >= Math.max(2, Math.ceil(maxDeg * 0.45));
        n.bw = Math.max(n.r * 2, n.showLabel ? n.lw : 0) + 12;
        n.bh = n.r * 2 + (n.showLabel ? LABEL_GAP + LABEL_H : 0) + 10;
      });
    }

    /* ---------- physics ---------- */
    function setParams() {
      var k = Math.sqrt(W * H / Math.max(nodes.length, 1));
      P.link = clamp(k * 0.7, 40, 180);
      P.charge = P.link * 4.6;
      var g = 0.04;
      P.gx = g * Math.pow(Math.min(1, H / W), 1.4);
      P.gy = g * Math.pow(Math.min(1, W / H), 1.4);
    }

    function tick(al, driftAmt) {
      var n = nodes.length, i, j, a, b, dx, dy, d2, d, f, l;
      var cx = W / 2, cy = (H - LABEL_H) / 2;
      for (i = 0; i < n; i++) {
        a = nodes[i];
        a.vx += (cx - a.x) * P.gx * al;
        a.vy += (cy - a.y) * P.gy * al;
      }
      for (i = 0; i < n; i++) {
        a = nodes[i];
        for (j = i + 1; j < n; j++) {
          b = nodes[j];
          dx = b.x - a.x; dy = b.y - a.y;
          d2 = dx * dx + dy * dy;
          if (d2 < 1) { dx = (i % 2 ? 1 : -1) * 0.5; dy = (j % 2 ? 1 : -1) * 0.5; d2 = 1; }
          // charge: magnitude falls off as 1/d
          f = P.charge * al / d2;
          a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
          // box collision (node + its label), pushes along the shallower axis
          var ox = (a.bw + b.bw) / 2 - Math.abs(dx);
          if (ox > 0) {
            var ay = a.y + (a.bh - 2 * a.r - 10) / 2, by = b.y + (b.bh - 2 * b.r - 10) / 2;
            var ddy = by - ay;
            var oy = (a.bh + b.bh) / 2 - Math.abs(ddy);
            if (oy > 0) {
              if (ox < oy) { f = ox * 0.12 * (dx < 0 ? -1 : 1); a.vx -= f; b.vx += f; }
              else { f = oy * 0.12 * (ddy < 0 ? -1 : 1); a.vy -= f; b.vy += f; }
            }
          }
        }
      }
      for (i = 0; i < links.length; i++) {
        l = links[i]; a = l.s; b = l.t;
        dx = b.x + b.vx - a.x - a.vx; dy = b.y + b.vy - a.y - a.vy;
        d = Math.sqrt(dx * dx + dy * dy) || 1;
        f = (d - P.link) / d * al * l.k;
        dx *= f; dy *= f;
        b.vx -= dx * l.bias; b.vy -= dy * l.bias;
        a.vx += dx * (1 - l.bias); a.vy += dy * (1 - l.bias);
      }
      for (i = 0; i < n; i++) {
        a = nodes[i];
        if (drag && drag.node === a) { a.x = drag.x; a.y = drag.y; a.vx = a.vy = 0; bound(a); continue; }
        if (driftAmt) {
          a.vx += Math.cos(simT * a.w1 + a.p1) * driftAmt;
          a.vy += Math.sin(simT * a.w2 + a.p2) * driftAmt;
        }
        a.vx = clamp(a.vx * 0.6, -18, 18);
        a.vy = clamp(a.vy * 0.6, -18, 18);
        a.x += a.vx; a.y += a.vy;
        bound(a);
      }
      recentre(0.1);
    }

    // Keep the whole cluster (nodes + labels) centred in the box. Gravity alone
    // is weak along the long axis, so wide boxes would otherwise settle lopsided.
    function recentre(k) {
      var n = nodes.length, i, a, hw;
      if (drag || n < 2) return;
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (i = 0; i < n; i++) {
        a = nodes[i];
        hw = Math.max(a.r, a.showLabel ? Math.min(a.lw / 2, W * 0.3) : 0);
        if (a.x - hw < x0) x0 = a.x - hw;
        if (a.x + hw > x1) x1 = a.x + hw;
        if (a.y - a.r < y0) y0 = a.y - a.r;
        hw = a.y + a.r + (a.showLabel ? LABEL_GAP + LABEL_H : 0);
        if (hw > y1) y1 = hw;
      }
      var sx = (W - x0 - x1) / 2 * k, sy = (H - y0 - y1) / 2 * k;
      if (Math.abs(sx) < 0.02 && Math.abs(sy) < 0.02) return;
      for (i = 0; i < n; i++) { a = nodes[i]; a.x += sx; a.y += sy; bound(a); }
    }

    function bound(a) {
      var half = a.showLabel ? Math.min(a.lw / 2, W * 0.3) : 0;
      var px = Math.max(a.r + 6, half + 5);
      var top = a.r + 8, bot = H - a.r - LABEL_GAP - LABEL_H - 6;
      if (px > W / 2) px = W / 2;
      if (bot < top) bot = top = H / 2;
      if (a.x < px) { a.x = px; if (a.vx < 0) a.vx = 0; }
      else if (a.x > W - px) { a.x = W - px; if (a.vx > 0) a.vx = 0; }
      if (a.y < top) { a.y = top; if (a.vy < 0) a.vy = 0; }
      else if (a.y > bot) { a.y = bot; if (a.vy > 0) a.vy = 0; }
    }

    function settle(ticks, from) {
      var al = from;
      for (var i = 0; i < ticks; i++) { tick(al, 0); al = Math.max(0.01, al * 0.985); }
    }

    function initialLayout() {
      // deterministic: sunflower spiral, best-connected nodes nearest the centre
      var order = nodes.slice().sort(function (a, b) { return b.deg - a.deg || a.i - b.i; });
      var R = Math.min(W, H) * 0.36, n = order.length;
      order.forEach(function (nd, k) {
        var rr = n > 1 ? R * Math.sqrt((k + 0.5) / n) : 0, th = k * 2.399963;
        nd.x = W / 2 + Math.cos(th) * rr * (W / Math.min(W, H)) * 0.8;
        nd.y = H / 2 + Math.sin(th) * rr;
        nd.vx = nd.vy = 0;
      });
      settle(320, 1);
      laidOut = true;
    }

    /* ---------- highlight ---------- */
    function setActive(n, src) {
      if (active === n) { activeSrc = n ? src : null; return; }
      active = n; activeSrc = n ? src : null;
      host.classList.toggle('vg-over-node', !!n);
      if (n) fillTip(n); else tip.classList.remove('is-on');
      host.dispatchEvent(new CustomEvent('vg:hover', { bubbles: true, detail: { node: n ? n.d : null } }));
      kick();
    }
    function inSet(n) { return !active || n === active || active.nbr[n.id] === true; }

    var tipW = 0, tipH = 0;
    function fillTip(n) {
      var d = n.d;
      tipTitle.textContent = d.title || n.label;
      tipMeta.textContent = [authorsShort(d.authors), d.year].filter(Boolean).join(' · ');
      tipTags.textContent = '';
      (d.tags || []).forEach(function (t) { tipTags.appendChild(el('span', 'vg-tag', t)); });
      tipSum.textContent = d.summary || '';
      tipStatus.textContent = n.draft ? 'Notes in progress' : 'Read my notes →';
      tip.classList.toggle('is-draft', n.draft);
      tip.classList.add('is-on');
      tipW = tip.offsetWidth; tipH = tip.offsetHeight; tipPlace = '';
      placeTip();
    }
    var tipPlace = '', tipX = 0, tipY = 0;
    function placeTip() {
      if (!active) return;
      var n = active, gap = 12, lab = LABEL_GAP + LABEL_H;
      var maxX = Math.max(8, W - tipW - 8), maxY = Math.max(6, H - tipH - 6);
      var cx = clamp(n.x - tipW / 2, 8, maxX), cy = clamp(n.y - tipH / 2, 6, maxY);
      var ya = n.y - n.r - gap - tipH, yb = n.y + n.r + lab + gap - 2;
      var side = Math.max(n.r, n.lw / 2) + gap;
      var xr = clamp(n.x + gap, 8, maxX), xl = clamp(n.x - gap - tipW, 8, maxX);
      // [key, data-place, x, y]. The centred spots come first (they win ties),
      // the corner spots are there for when a neighbour is in the way.
      var cand = [
        ['above', 'above', cx, ya], ['below', 'below', cx, yb],
        ['right', 'right', n.x + side, cy], ['left', 'left', n.x - side - tipW, cy],
        ['above-r', 'above', xr, ya], ['above-l', 'above', xl, ya],
        ['below-r', 'below', xr, yb], ['below-l', 'below', xl, yb],
        ['right-u', 'right', n.x + side, clamp(n.y - tipH + n.r, 6, maxY)], ['right-d', 'right', n.x + side, clamp(n.y - n.r, 6, maxY)],
        ['left-u', 'left', n.x - side - tipW, clamp(n.y - tipH + n.r, 6, maxY)], ['left-d', 'left', n.x - side - tipW, clamp(n.y - n.r, 6, maxY)]
      ];
      // score each spot: covering the node itself is worst,
      // then covering its highlighted neighbours or the middle of their edges.
      var best = null, bestScore = Infinity, i, m;
      for (var k = 0; k < cand.length; k++) {
        // every spot is pulled back inside the box first; if that drags it
        // over the node itself, the overlap penalty below rules it out
        var x = clamp(cand[k][2], 8, maxX), y = clamp(cand[k][3], 6, maxY);
        var sc = k * 0.5 + (Math.abs(x - cand[k][2]) + Math.abs(y - cand[k][3])) * 1.5;
        for (i = 0; i < nodes.length; i++) {
          m = nodes[i];
          if (m !== n && n.nbr[m.id] !== true) continue;
          var ox = Math.min(x + tipW, m.x + m.bw / 2) - Math.max(x, m.x - m.bw / 2);
          var oy = Math.min(y + tipH, m.y + m.r + lab) - Math.max(y, m.y - m.r);
          if (ox > 0 && oy > 0) sc += (m === n ? 2000 : 40) + ox * oy * 0.02;
          if (m !== n) {
            var ex = (m.x + n.x) / 2, ey = (m.y + n.y) / 2;
            if (ex > x && ex < x + tipW && ey > y && ey < y + tipH) sc += 14;
          }
        }
        if (cand[k][0] === tipPlace) sc -= 25;     // stick with the current spot unless clearly worse
        if (sc < bestScore) { bestScore = sc; best = cand[k]; }
      }
      tipPlace = best[0];
      tipX = Math.round(clamp(best[2], 8, maxX)); tipY = Math.round(clamp(best[3], 6, maxY));
      tip.style.transform = 'translate(' + tipX + 'px,' + tipY + 'px)';
      tip.setAttribute('data-place', best[1]);
    }

    /* ---------- drawing ---------- */
    function ease(cur, target, snap) {
      if (snap) return target;
      var v = cur + (target - cur) * 0.16;
      return Math.abs(target - v) < 0.004 ? target : v;
    }

    function draw() {
      var i, l, n, moving = false, snap = reduced;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (V.hasBg) { ctx.fillStyle = V.bg; ctx.fillRect(0, 0, W, H); }

      // fades
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        var ta = inSet(n) ? 1 : 0.16, th = active && inSet(n) ? 1 : 0;
        if (n.a !== ta || n.hl !== th) { n.a = ease(n.a, ta, snap); n.hl = ease(n.hl, th, snap); moving = true; }
      }
      for (i = 0; i < links.length; i++) {
        l = links[i];
        var on = active && (l.s === active || l.t === active);
        var la = !active ? 1 : on ? 1 : 0.14, lh = on ? 1 : 0;
        if (l.a !== la || l.hl !== lh) { l.a = ease(l.a, la, snap); l.hl = ease(l.hl, lh, snap); moving = true; }
      }

      // edges (drawn rim to rim so hollow draft nodes stay hollow)
      ctx.lineCap = 'round';
      for (i = 0; i < links.length; i++) {
        l = links[i];
        var dx = l.t.x - l.s.x, dy = l.t.y - l.s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        var r1 = l.s.r + 2, r2 = l.t.r + 2;
        if (d <= r1 + r2) continue;
        var x1 = l.s.x + dx / d * r1, y1 = l.s.y + dy / d * r1,
            x2 = l.t.x - dx / d * r2, y2 = l.t.y - dy / d * r2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.lineWidth = V.edgeW;
        ctx.globalAlpha = l.a * (1 - l.hl); ctx.strokeStyle = V.edge;
        if (ctx.globalAlpha > 0.01) ctx.stroke();
        if (l.hl > 0.01) { ctx.globalAlpha = l.hl; ctx.strokeStyle = V.edgeActive; ctx.lineWidth = V.edgeW + 0.5; ctx.stroke(); }
      }

      // nodes
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        var isA = n === active, r = n.r * (isA ? 1 + 0.14 * n.hl : 1);
        ctx.globalAlpha = n.a;
        if (isA) {
          ctx.beginPath(); ctx.arc(n.x, n.y, r + 5, 0, 6.2832);
          ctx.globalAlpha = n.hl; ctx.fillStyle = V.ring; ctx.fill();
          ctx.globalAlpha = n.a;
        }
        ctx.beginPath(); ctx.arc(n.x, n.y, n.draft ? r - 0.75 : r, 0, 6.2832);
        if (n.draft) {
          if (V.hasBg) { ctx.fillStyle = V.bg; ctx.fill(); }
          ctx.lineWidth = 1.5; ctx.strokeStyle = isA ? V.nodeActive : V.draft; ctx.stroke();
        } else {
          ctx.fillStyle = isA ? V.nodeActive : V.node; ctx.fill();
        }
      }

      // labels
      ctx.font = V.labelFont; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        var vis = n.showLabel ? 1 : n.hl;
        if (vis < 0.02) continue;
        var ly = n.y + n.r + LABEL_GAP;
        if (V.hasBg) { ctx.globalAlpha = n.a * vis * 0.85; ctx.strokeStyle = V.bg; ctx.lineWidth = 3; ctx.strokeText(n.text, n.x, ly); }
        ctx.globalAlpha = n.a * vis * (1 - n.hl); ctx.fillStyle = V.labelDim;
        if (ctx.globalAlpha > 0.01) ctx.fillText(n.text, n.x, ly);
        if (n.hl > 0.01) { ctx.globalAlpha = n.hl; ctx.fillStyle = V.label; ctx.fillText(n.text, n.x, ly); }
      }

      // relationship text on highlighted edges. Each label sits on a small
      // plate so the edge never strikes through it, and slides along its edge
      // (or is dropped) rather than overlap the tooltip, a highlighted node,
      // or another label.
      if (active) {
        placeTip();
        var eSize = Math.max(9, V.size - 1.5), boxH = eSize + 6, taken = [];
        taken.push([tipX - 3, tipY - 3, tipX + tipW + 3, tipY + tipH + 3]);
        for (i = 0; i < nodes.length; i++) {
          n = nodes[i];
          if (!inSet(n)) continue;
          taken.push([n.x - n.r - 3, n.y - n.r - 3, n.x + n.r + 3, n.y + n.r + 3]);
          taken.push([n.x - n.lw / 2 - 2, n.y + n.r + LABEL_GAP - 1, n.x + n.lw / 2 + 2, n.y + n.r + LABEL_GAP + LABEL_H + 1]);
        }
        var SPOTS = [0.5, 0.4, 0.6, 0.31, 0.69];
        ctx.font = V.edgeFont; ctx.textBaseline = 'middle';
        for (i = 0; i < links.length; i++) {
          l = links[i];
          if (l.hl < 0.05 || !l.label) continue;
          var ex = l.t.x - l.s.x, ey = l.t.y - l.s.y;
          var txt = V.upper ? upper(l.label) : l.label;
          var tw = ctx.measureText(txt).width, boxW = tw + 10, spot = null;
          for (var q = 0; q < SPOTS.length && !spot; q++) {
            var mx = clamp(l.s.x + ex * SPOTS[q], boxW / 2 + 2, W - boxW / 2 - 2), my = clamp(l.s.y + ey * SPOTS[q], boxH / 2 + 2, H - boxH / 2 - 2);
            var b0 = mx - boxW / 2, b1 = my - boxH / 2, b2 = mx + boxW / 2, b3 = my + boxH / 2, clash = false;
            for (var z = 0; z < taken.length && !clash; z++) {
              clash = b0 < taken[z][2] && b2 > taken[z][0] && b1 < taken[z][3] && b3 > taken[z][1];
            }
            if (!clash) spot = [mx, my, b0, b1, b2, b3];
          }
          if (!spot) continue;
          taken.push([spot[2], spot[3], spot[4], spot[5]]);
          ctx.globalAlpha = l.hl;
          if (V.hasBg) { ctx.fillStyle = V.bg; ctx.fillRect(spot[2], spot[3], boxW, boxH); }
          else {
            ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
            ctx.fillRect(spot[2], spot[3], boxW, boxH); ctx.globalCompositeOperation = 'source-over';
          }
          ctx.fillStyle = V.accent; ctx.fillText(txt, spot[0], spot[1] + 0.5);
        }
      }
      ctx.globalAlpha = 1;
      return moving;
    }

    /* ---------- loop ---------- */
    function animating() { return !reduced && inView && !document.hidden; }
    function frame(t) {
      raf = 0;
      if (destroyed || !laidOut) return;
      var live = animating();
      if (live) {
        var dt = lastT ? Math.min(t - lastT, 64) : 16.7;
        lastT = t;
        var steps = clamp(Math.round(dt / 16.7), 1, 3);
        for (var s = 0; s < steps; s++) {
          simT += 1 / 60;
          alpha += (alphaTarget - alpha) * 0.08;
          tick(alpha, DRIFT);
        }
      } else { lastT = 0; }
      var fading = draw();
      dirty = false;
      if (live || fading) raf = requestAnimationFrame(frame);
    }
    function kick() {
      dirty = true;
      if (!raf && !destroyed) raf = requestAnimationFrame(frame);
    }

    /* ---------- sizing ---------- */
    function resize() {
      if (destroyed) return;
      var w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      var ow = W, oh = H;
      W = w; H = h;
      host.classList.toggle('vg-narrow', W < 420);
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      readVars();
      setParams();
      if (!laidOut) initialLayout();
      else if (ow !== W || oh !== H) {
        nodes.forEach(function (n) { n.x *= W / ow; n.y *= H / oh; n.vx = n.vy = 0; });
        settle(90, 0.4);
      }
      if (active) { tipW = tip.offsetWidth; tipH = tip.offsetHeight; }
      kick();
    }

    /* ---------- pointer ---------- */
    function local(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function hit(x, y, slop) {
      var best = null, bd = Infinity;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i], dx = x - n.x, dy = y - n.y, d = Math.sqrt(dx * dx + dy * dy);
        var inLabel = n.showLabel && Math.abs(dx) <= n.lw / 2 + 3 && dy > 0 && dy <= n.r + LABEL_GAP + LABEL_H + 3;
        if (d <= n.r + slop || inLabel) { if (d < bd) { bd = d; best = n; } }
      }
      return best;
    }
    function setCursor(c) { if (useCursor) canvas.style.cursor = c; }

    function onMove(e) {
      var p = local(e);
      if (drag && e.pointerId === drag.pid) {
        if (!drag.moved && Math.abs(p.x - drag.sx) + Math.abs(p.y - drag.sy) > 5) {
          drag.moved = true; alphaTarget = 0.3; setCursor('grabbing');
        }
        if (drag.moved) {
          drag.x = p.x - drag.ox; drag.y = p.y - drag.oy;
          if (e.cancelable) e.preventDefault();
          if (reduced) { drag.node.x = drag.x; drag.node.y = drag.y; bound(drag.node); }
          kick();
        }
        return;
      }
      if (e.pointerType === 'touch') return;
      var n = hit(p.x, p.y, 6);
      if (n) { setActive(n, 'pointer'); setCursor(n.d.href ? 'pointer' : 'default'); }
      else { if (activeSrc === 'pointer') setActive(null); setCursor(''); }
    }
    function onDown(e) {
      if (e.button != null && e.button > 0) return;
      var p = local(e), n = hit(p.x, p.y, e.pointerType === 'touch' ? 14 : 6);
      if (!n) return;
      drag = { node: n, pid: e.pointerId, sx: p.x, sy: p.y, ox: p.x - n.x, oy: p.y - n.y, x: n.x, y: n.y, moved: false };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.pointerType !== 'touch' && e.cancelable) e.preventDefault();   // no text selection while dragging
      setActive(n, 'pointer');
    }
    function endDrag(e, cancelled) {
      if (!drag || e.pointerId !== drag.pid) return;
      var d = drag; drag = null;
      alphaTarget = ALPHA_REST;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      var p = local(e), over = hit(p.x, p.y, e.pointerType === 'touch' ? 14 : 6);
      setCursor(over && e.pointerType !== 'touch' ? 'pointer' : '');
      if (e.pointerType === 'touch' || !over) { if (activeSrc === 'pointer') setActive(null); }
      if (!cancelled && !d.moved) open(d.node, e);
      kick();
    }
    function onUp(e) { endDrag(e, false); }
    function onCancel(e) { endDrag(e, true); }
    function onLeave(e) { if (!drag && activeSrc === 'pointer') { setActive(null); setCursor(''); } }
    // A touch that begins ON a node becomes a drag, so stop the page from
    // scrolling for that touch only. Touches on empty canvas scroll normally.
    function onTouchStart(e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (!t || e.touches.length > 1) return;
      var r = canvas.getBoundingClientRect();
      if (hit(t.clientX - r.left, t.clientY - r.top, 14) && e.cancelable) e.preventDefault();
    }

    function open(n, e) {
      var url = urlFor(n);
      if (!url) return;
      if (typeof opts.onOpen === 'function' && opts.onOpen(n.d, url, e) === false) return;
      var ev = new CustomEvent('vg:open', { bubbles: true, cancelable: true, detail: { node: n.d, url: url } });
      if (!host.dispatchEvent(ev)) return;
      if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) window.open(url, '_blank', 'noopener');
      else window.location.href = url;
    }

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });

    /* ---------- observers ---------- */
    var ro = null, io = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(function () { resize(); }); ro.observe(host); }
    else window.addEventListener('resize', resize);
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(function (en) {
        inView = en[en.length - 1].isIntersecting;
        if (inView) kick();
      }, { rootMargin: '80px' });
      io.observe(host);
    }
    function onVis() { if (!document.hidden) kick(); }
    document.addEventListener('visibilitychange', onVis);
    function onMotion() { reduced = mqReduce.matches; kick(); }
    if (mqReduce) {
      if (mqReduce.addEventListener) mqReduce.addEventListener('change', onMotion);
      else if (mqReduce.addListener) mqReduce.addListener(onMotion);
    }
    function onFonts() { if (!destroyed && laidOut) { readVars(); kick(); } }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(onFonts);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', onFonts);
    function onPageShow(e) { if (e && e.persisted) { setActive(null); drag = null; kick(); } }   // back/forward cache restore
    window.addEventListener('pageshow', onPageShow);

    resize();

    return {
      el: host,
      refresh: function () {
        if (destroyed) return;
        var w = host.clientWidth, h = host.clientHeight;
        if (w !== W || h !== H || !laidOut) resize();
        else { readVars(); kick(); }
      },
      nodes: function () { return nodes.map(function (n) { return { id: n.id, x: n.x, y: n.y, r: n.r }; }); },
      highlight: function (id) { setActive(id == null ? null : byId[id] || null, 'api'); },
      destroy: function () {
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); else window.removeEventListener('resize', resize);
        if (io) io.disconnect();
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('pageshow', onPageShow);
        if (mqReduce) {
          if (mqReduce.removeEventListener) mqReduce.removeEventListener('change', onMotion);
          else if (mqReduce.removeListener) mqReduce.removeListener(onMotion);
        }
        if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener('loadingdone', onFonts);
        [canvas, probe, tip, list].forEach(function (x) { if (x.parentNode === host) host.removeChild(x); });
        var em = host.querySelector('.vg-empty'); if (em) host.removeChild(em);
        host.classList.remove('vg-host', 'vg-over-node', 'vg-narrow');
        host.removeAttribute('data-vg-theme');
      }
    };
  }

  window.VaultGraph = { mount: mount };
})();
