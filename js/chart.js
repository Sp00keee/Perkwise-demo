/* =====================================================================
   js/chart.js  ·  The one chart component, used on every screen
   ---------------------------------------------------------------------
   Every screen in Perkwise uses the same template (label, big number,
   change line, this chart, range chips). This file is that chart. Each
   screen makes its own instance; only one screen is mounted at a time.

   PW.Chart.create(container, options) draws into `container` and
   returns a small controller.

   options
     values     array of numbers, one per point: the solid line (what
                you have or get). Home: 27 points, $0 then +$40 a payday.
     ceiling    optional array, same length: a dotted line for what's
                offered or possible (the full match, take-home). The
                space between the two can be filled (see gap).
     gap        'loss' to fill the space between values and ceiling with
                faint coral (money being missed). Default: no fill.
     range      how many steps to show (Home: 26 = 1Y, 13 = 6M, 1 =
                Paycheck). Default: all.
     anchor     'start' (default): show points 0..range. 'end': show the
                last range+1 points (for "last 7 days", "last 3 months").
     base       value of the dotted reference line (Home: $0). With a
                ceiling the reference line is off unless ref:true.
     ref        true/false to force the reference line on or off.
     refAtStart true: put the reference line at the first shown value,
                like a "previous close" line (HSA).
     refLabel   tiny grey text under the left end of the reference line.
     ceilLabel  tiny grey text above the right end of the ceiling line.
     min, max   fix the vertical scale (otherwise it fits the data).
     shape      'step' (money lands on a date: flat, then a step) or
                'line' (straight segments). Default 'line'.
     area       soft gradient under the solid line. Default: on unless
                there is a ceiling.
     markers    true to put a tiny dot on the baseline under each point
     tone       'loss' (coral), 'accent' (lavender) or 'neutral' (white)
     scrub      true to let people drag across the chart to read it
     label      accessible name
     valueText  function(index) → aria-valuetext while scrubbing
     onScrub    function(index | null). Called with the snapped point
                (an index into `values`, whatever the anchor) while
                scrubbing, and null on release. Each screen uses it to
                rewrite its own label, big number and change line.
     animate    false to skip the draw-in

   controller
     setRange(n, animate)   show n steps and redraw (wipes in)
     setTone(tone, animate) change color. Animated, it's a left-to-right
                            wipe: the new color is revealed over the old
                            one, so no in-between hue (pink) ever shows.
     update(opts, animate)  swap any of values / ceiling / range /
                            anchor / tone / min / max and redraw with the
                            draw-in wipe (Time off's As is · With plan)
     redraw()               re-measure and redraw (on resize)
     destroy()

   How it's built (every value is a real data point; nothing is smoothed
   or projected):
     - three color layers (coral, lavender, white), each = optional soft
       gradient area + 2.5 px line + end dot with a halo. Clip rects
       decide which layer shows where: that is how the draw-in and the
       flip wipe work. Layers that aren't in use are visibility:hidden.
     - a "static" group (reference line, ceiling, gap fill, markers)
       that draws in with the same wipe.
     - while scrubbing: a 1 px vertical hairline, an 8 px dot on the
       line, and everything right of the cursor dims.
   touch-action:none is set on the chart only, so the page still scrolls.
   ===================================================================== */
(function (PW) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var PAD = { top: 18, right: 22, bottom: 14, left: 0 };
  var BLEED = 16;          // clip rects reach past the edges so caps and halos aren't cut
  var TONES = ['loss', 'accent', 'neutral'];
  var uid = 0;

  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function el(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
  /** A 6 ms tick on Android when the scrub snaps to a new point (iOS ignores vibrate). */
  function tick() {
    try {
      if ('vibrate' in navigator && !reduced() && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(6);
    } catch (e) { /* ignore */ }
  }
  /** Vertices of a polyline through pts: steps go flat to the next x, then up or down. */
  function verts(pts, step) {
    var v = [];
    pts.forEach(function (p, i) {
      if (i && step) v.push([p[0], pts[i - 1][1]]);
      v.push(p);
    });
    return v;
  }
  function pathOf(v) {
    return v.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
  }

  function create(container, opts) {
    opts = Object.assign({}, opts || {});
    var tone = opts.tone || 'accent', prevTone = null;
    var scrubIndex = null, dragging = false, pts = [], off = 0, W = 390, H = 176;
    var raf = 0, edge = null;   // edge = x of the wipe front (null = finished)
    var id = 'pwc' + (++uid);

    function count() { return (opts.values || [0, 1]).length; }
    function rangeN() { var n = opts.range == null ? count() - 1 : opts.range; return Math.max(1, Math.min(count() - 1, n)); }

    container.classList.add('chart', 'chart--' + tone, 'chart--' + (opts.shape || 'line'));
    if (opts.scrub) {
      container.classList.add('chart--scrub');
      container.tabIndex = 0;
      container.setAttribute('role', 'slider');
      container.setAttribute('aria-valuemin', '0');
    } else {
      container.setAttribute('role', 'img');
    }
    if (opts.label) container.setAttribute('aria-label', opts.label);

    /* ---- Build the SVG once ---- */
    var svg = el('svg', { 'aria-hidden': 'true', focusable: 'false' });
    var defs = el('defs', {});
    var grads = {}, clips = {}, layers = {};
    TONES.concat(['static']).forEach(function (t) {
      var cp = el('clipPath', { id: id + '-c-' + t });
      var r = el('rect', { x: -BLEED, y: -BLEED, width: 0, height: 0 });
      cp.appendChild(r); defs.appendChild(cp); clips[t] = r;
      if (t === 'static') return;
      var g = el('linearGradient', { id: id + '-g-' + t, class: 'chart-grad chart-grad--' + t, x1: 0, y1: 0, x2: 0, y2: 1, gradientUnits: 'userSpaceOnUse' });
      g.appendChild(el('stop', { offset: '0', class: 'chart-stop chart-stop--top' }));
      g.appendChild(el('stop', { offset: '1', class: 'chart-stop chart-stop--bottom' }));
      defs.appendChild(g); grads[t] = g;
    });
    svg.appendChild(defs);
    var stat = el('g', { class: 'chart-static', 'clip-path': 'url(#' + id + '-c-static)' });
    var gapP = el('path', { class: 'chart-gap' });
    var ref = el('line', { class: 'chart-ref' });
    var ceilP = el('path', { class: 'chart-ceil' });
    var marks = el('g', { class: 'chart-marks' });
    var refT = el('text', { class: 'chart-tag', 'text-anchor': 'start' });
    var ceilT = el('text', { class: 'chart-tag', 'text-anchor': 'end' });
    [gapP, ref, ceilP, marks, refT, ceilT].forEach(function (n) { stat.appendChild(n); });
    svg.appendChild(stat);
    TONES.forEach(function (t) {
      var g = el('g', { class: 'chart-layer chart-layer--' + t, 'clip-path': 'url(#' + id + '-c-' + t + ')' });
      var area = el('path', { class: 'chart-area', fill: 'url(#' + id + '-g-' + t + ')' });
      var line = el('path', { class: 'chart-line' });
      var halo = el('circle', { class: 'chart-halo', r: 12 });
      var dot = el('circle', { class: 'chart-dot', r: 3 });
      [area, line, halo, dot].forEach(function (n) { g.appendChild(n); });
      svg.appendChild(g);
      layers[t] = { g: g, area: area, line: line, halo: halo, dot: dot };
    });
    var dim = el('rect', { class: 'chart-dim', y: -BLEED, x: 0, width: 0, height: 0 });
    var cursor = el('line', { class: 'chart-cursor' });
    var cdot = el('circle', { class: 'chart-cdot', r: 4 });
    [dim, cursor, cdot].forEach(function (n) { svg.appendChild(n); });
    container.appendChild(svg);

    /* ---- Clip rects: `tone` shows left of x, the previous tone right of it, the rest are hidden ---- */
    function setClip(r, x, w) { r.setAttribute('x', x); r.setAttribute('width', Math.max(0, w)); r.setAttribute('height', H + BLEED * 2); }
    function setEdge(x, staticToo) {
      setClip(clips[tone], -BLEED, x + BLEED);
      if (prevTone) setClip(clips[prevTone], x, W + BLEED - x);
      setClip(clips['static'], -BLEED, staticToo ? x + BLEED : W + BLEED * 2);
      TONES.forEach(function (t) { layers[t].g.style.visibility = (t === tone || t === prevTone) ? '' : 'hidden'; });
    }
    /** Move the wipe front from 0 to the right edge. fromNothing: a draw-in (old color and static parts hidden first). */
    function wipe(fromNothing, ms) {
      cancelAnimationFrame(raf);
      if (fromNothing) prevTone = null;
      if (reduced() || ms <= 0) { edge = null; prevTone = null; setEdge(W + BLEED, false); container.classList.add('is-drawn'); return; }
      container.classList.remove('is-drawn');
      var t0 = performance.now();
      edge = -BLEED; setEdge(edge, fromNothing);
      (function step(t) {
        var k = Math.min(1, (t - t0) / ms);
        edge = -BLEED + (W + BLEED * 2) * easeOut(k);
        setEdge(edge, fromNothing);
        if (k < 1) raf = requestAnimationFrame(step);
        else { edge = null; prevTone = null; setEdge(W + BLEED, false); container.classList.add('is-drawn'); }
      })(t0);
    }

    /** Measure the container and rebuild every path for the shown window. */
    function layout() {
      W = container.clientWidth || 390; H = container.clientHeight || 176;
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var values = opts.values || [0, 1], n = rangeN(), step = opts.shape === 'step';
      off = opts.anchor === 'end' ? values.length - 1 - n : 0;
      var shown = values.slice(off, off + n + 1);
      var ceil = opts.ceiling ? opts.ceiling.slice(off, off + n + 1) : null;
      var base = opts.refAtStart ? shown[0] : (opts.base || 0);
      var showRef = opts.ref != null ? opts.ref : !ceil;
      var all = shown.concat(ceil || []).concat(showRef ? [base] : []);
      var lo = opts.min != null ? opts.min : Math.min.apply(null, all);
      var hi = opts.max != null ? opts.max : Math.max.apply(null, all);
      var span = (hi - lo) || 1;
      var iw = W - PAD.left - PAD.right, ih = H - PAD.top - PAD.bottom;
      // Paycheck view (one step): put the payday in the middle and keep the
      // line flat after it, so it reads "you're $40 short until next payday"
      // instead of a wall at the right edge.
      var slots = step && n === 1 ? 2 : shown.length - 1;
      function X(i) { return PAD.left + (slots > 0 ? iw * i / slots : iw); }
      function Y(v) { return PAD.top + ih * (1 - (v - lo) / span); }
      pts = shown.map(function (v, i) { return [X(i), Y(v)]; });
      var Y0 = PAD.top + ih;
      var v = verts(pts, step), last = pts[pts.length - 1], endX = last[0];
      if (step && slots > shown.length - 1) { endX = PAD.left + iw; v.push([endX, last[1]]); }
      var d = pathOf(v), area = d + ' L' + endX.toFixed(1) + ' ' + Y0.toFixed(1) + ' L' + v[0][0].toFixed(1) + ' ' + Y0.toFixed(1) + ' Z';
      var showArea = opts.area != null ? opts.area : !ceil;
      TONES.forEach(function (t) {
        var L = layers[t];
        L.line.setAttribute('d', d); L.area.setAttribute('d', showArea ? area : '');
        L.dot.setAttribute('cx', endX); L.dot.setAttribute('cy', last[1]);
        L.halo.setAttribute('cx', endX); L.halo.setAttribute('cy', last[1]);
        grads[t].setAttribute('y1', PAD.top); grads[t].setAttribute('y2', Y0);
      });
      // Ceiling (dotted, what's possible) and the gap between it and the solid line.
      if (ceil) {
        var cp = ceil.map(function (c, i) { return [X(i), Y(c)]; }), cv = verts(cp, step);
        if (step && slots > shown.length - 1) cv.push([endX, cp[cp.length - 1][1]]);
        ceilP.setAttribute('d', pathOf(cv));
        gapP.setAttribute('d', opts.gap ? pathOf(v.concat(cv.slice().reverse())) + ' Z' : '');
        gapP.setAttribute('class', 'chart-gap chart-gap--' + (opts.gap || 'none'));
        var ce = cv[cv.length - 1];
        // v3 (D4): the label sits left of the end dot's halo (r 12) and above the dotted line, never at the frame's edge.
        ceilT.textContent = opts.ceilLabel || ''; ceilT.setAttribute('x', Math.min(W - 8, endX - 20)); ceilT.setAttribute('y', Math.max(11, ce[1] - 9));
      } else { ceilP.setAttribute('d', ''); gapP.setAttribute('d', ''); ceilT.textContent = ''; }
      // Dotted reference line (Home's $0, Employer's 48% before Perkwise, HSA's starting balance).
      var ry = Y(base);
      ref.style.display = showRef ? '' : 'none';
      ref.setAttribute('x1', 0); ref.setAttribute('x2', W); ref.setAttribute('y1', ry); ref.setAttribute('y2', ry);
      refT.textContent = showRef && opts.refLabel ? opts.refLabel : '';
      refT.setAttribute('x', 20); refT.setAttribute('y', Math.min(H - 1, ry + 14));
      // Payday markers: one faint dot on the baseline under each point.
      while (marks.firstChild) marks.removeChild(marks.firstChild);
      if (opts.markers) pts.forEach(function (p, i) { if (i) marks.appendChild(el('circle', { class: 'chart-mark', cx: p[0], cy: Y0, r: 1.5 })); });
      cursor.setAttribute('y1', PAD.top - 10); cursor.setAttribute('y2', Y0);
      dim.setAttribute('height', H + BLEED * 2);
      setEdge(edge == null ? W + BLEED : edge, false);
      if (opts.scrub) container.setAttribute('aria-valuemax', String(n));
      if (scrubIndex != null) placeCursor(scrubIndex);
    }

    function placeCursor(i) {
      var p = pts[i]; if (!p) return;
      cursor.setAttribute('x1', p[0]); cursor.setAttribute('x2', p[0]);
      cdot.setAttribute('cx', p[0]); cdot.setAttribute('cy', p[1]);
      dim.setAttribute('x', p[0] + 1); dim.setAttribute('width', Math.max(0, W + BLEED - p[0] - 1));
    }

    /** Move the scrub to shown point i (or null to release) and tell the screen. */
    function setScrub(i) {
      if (i === scrubIndex) return;
      if (i != null && scrubIndex != null) tick();
      scrubIndex = i;
      if (i == null) {
        container.classList.remove('is-scrubbing');
        container.removeAttribute('aria-valuenow');
      } else {
        placeCursor(i);
        container.classList.add('is-scrubbing');
        container.setAttribute('aria-valuenow', String(i));
      }
      if (opts.onScrub) opts.onScrub(i == null ? null : off + i);
      if (i != null && opts.valueText) container.setAttribute('aria-valuetext', opts.valueText(off + i));
    }

    /** Nearest shown point to a clientX. */
    function indexAt(clientX) {
      // Points are in the chart's own CSS px; scale in case the frame is zoomed (fitFrame in app.js).
      var r = container.getBoundingClientRect(), x = (clientX - r.left) * (container.clientWidth / (r.width || 1)), best = 0, bd = Infinity;
      for (var i = 0; i < pts.length; i++) { var d = Math.abs(pts[i][0] - x); if (d < bd) { bd = d; best = i; } }
      return best;
    }

    /* ---- Pointer scrubbing (touch, pen and mouse) ---- */
    function onDown(e) {
      if (e.button != null && e.button > 0) return;
      dragging = true;
      try { container.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      setScrub(indexAt(e.clientX));
    }
    function onMove(e) {
      // Mouse users scrub by hovering, like a desktop investing chart.
      if (dragging || e.pointerType === 'mouse') setScrub(indexAt(e.clientX));
    }
    function onUp(e) {
      dragging = false;
      try { container.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      if (e.pointerType !== 'mouse' || e.type === 'pointerleave' || e.type === 'pointercancel') setScrub(null);
    }
    function onLeave() { if (!dragging) setScrub(null); }
    function onKey(e) {
      var n = rangeN(), i = scrubIndex == null ? n : scrubIndex;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i = Math.max(0, i - 1);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i = Math.min(n, i + 1);
      else if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = n;
      else if (e.key === 'Escape') { setScrub(null); return; }
      else return;
      e.preventDefault();
      setScrub(i);
    }
    if (opts.scrub) {
      container.addEventListener('pointerdown', onDown);
      container.addEventListener('pointermove', onMove);
      container.addEventListener('pointerup', onUp);
      container.addEventListener('pointercancel', onUp);
      container.addEventListener('pointerleave', onLeave);
      container.addEventListener('keydown', onKey);
      container.addEventListener('blur', function () { setScrub(null); });
    }

    var onResize = function () { layout(); };
    window.addEventListener('resize', onResize);

    layout();
    wipe(true, opts.animate !== false ? 400 : 0);

    function setToneClass(t) {
      container.classList.remove('chart--' + tone);
      tone = t;
      container.classList.add('chart--' + tone);
    }

    return {
      setRange: function (n, animate) {
        opts.range = n;
        if (scrubIndex != null) setScrub(null);
        layout();
        wipe(true, animate === false ? 0 : 400);
      },
      setTone: function (t, animate) {
        if (t === tone) return;
        prevTone = tone;
        setToneClass(t);
        // The old color stays right of the wipe front; the new one is revealed behind it.
        wipe(false, animate === false ? 0 : 480);
      },
      update: function (o, animate) {
        if (o.tone && o.tone !== tone) setToneClass(o.tone);
        Object.keys(o).forEach(function (k) { if (k !== 'tone') opts[k] = o[k]; });
        if (scrubIndex != null) setScrub(null);
        layout();
        wipe(true, animate === false ? 0 : 400);
      },
      redraw: layout,
      destroy: function () { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); container.innerHTML = ''; }
    };
  }

  PW.Chart = { create: create };
})(window.PW);
