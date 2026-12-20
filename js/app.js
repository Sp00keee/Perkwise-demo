/* =====================================================================
   js/app.js  ·  Screens, navigation, sheets, state and Start over
   ---------------------------------------------------------------------
   Loaded last. Uses PW.DATA / PW.calc / PW.fmt (data.js), PW.icon
   (icons.js), PW.Chart (chart.js) and PW.coach (coach.js).

   One screen template everywhere (like an investing app's asset page):
     small label · big number · ▲/▼ change line · full-width scrubbable
     chart · range chips · one primary action · hairline list sections.
   Home builds it by hand (it owns the coral to lavender flip). Every
   other chart screen is an entry in PAGES (Benefits, Budget, the 401(k),
   HSA and Time off details, Employer): a chart config, the hero text for
   each range, and the hero text for a scrubbed point. heroHTML(),
   chipsHTML(), mountPage() and setPageRange() do the rest, so every
   screen behaves the same way.

   How it works
     - One state object S (see fresh()). Every screen is a function
       that returns an HTML string from S and PW.DATA.
     - render() puts the current screen into #screen, redraws the tab
       bar and header, and mounts that screen's chart.
     - Every tappable element has data-act="..." (and maybe data-arg).
       One click listener at the bottom routes each act (see onAct()).
     - Detail screens are pushed on top of a tab (S.detail): HSA, 401(k)
       and Time off on Benefits, By team on Employer. They slide in from
       the right over the old screen (which slides 30% left and dims),
       hide the app header and pin their own nav bar (back chevron, title).
       Swipe from the left edge to go back. See navLayer().
     - Collapsing header: once a screen's big number scrolls away, it shows
       small in the header or nav bar (syncPeek). Each tab keeps its scroll
       position; tapping the current tab scrolls it to the top.
     - Benefits has no chart: an allocation bar shows where the $3,700
       offered goes (allocHTML). Time off has no chart: a 10-day bar and
       the calendar, both switched by As is · With plan (daysHTML).
       Charts draw in only on their first view (firstView).
     - Sheets (fix, success, HSA, notifications, account, report,
       reminder) open in #sheet.
     - Start over: the avatar's account sheet, or press and hold the
       logo (650 ms). window.perkwiseReset() does the same.

   The 30-second demo path:
     Home action card → Fix it in one tap → Yes, change it in payroll
     → success (+$1,040 a year) → Done → Home flips coral to lavender,
     3 of 6 → 4 of 6 → Coach → Employer view.
   ===================================================================== */
(function (PW) {
  'use strict';

  var D = PW.DATA, calc = PW.calc, money = PW.fmt.money, esc = PW.fmt.esc, I = PW.icon;
  var MATCH = D.match, SER = calc.series, E = D.employer;

  /* ---------- State ---------- */
  /** A brand-new session: what Start over and a reload give you. */
  function fresh() {
    return {
      tab: 'home',          // home | benefits | budget | coach
      view: 'me',           // me (Employee) | co (Employer)
      fixed: false,         // has Jordan raised the 401(k) to 5%?
      range: 'year',        // Home chart range: paycheck | half | year
      ranges: {},           // the chosen range chip on every other chart screen, by page key
      msgs: [],             // coach conversation
      busy: false,          // coach is answering
      unread: false,        // coach finished an answer on another tab
      flipPending: false,   // play the coral → lavender flip on next Home render
      detail: null,         // pushed screen: null | 'hsa' | 'k401' | 'timeoff' | 'gym' | 'eap' | 'health' | 'commuter' | 'team'
      scrolls: {},          // where each tab was scrolled, so switching tabs keeps your place
      notifSeen: false,     // the bell's dot goes away once the sheet was opened
      /* v3 */
      pct: 3,               // Jordan's 401(k) percent (3 at start, 5 after the fix, 0 to 15 from "Change my contribution")
      basePct: 3,           // the percent before the last fix (Home's "+$1,040" is the match gained from it)
      ptoRequested: false,  // Time off: Dec 23 and Dec 28 to 31 sent to the manager
      gymClaimed: false,    // Gym stipend: a receipt was sent
      subsDone: {},         // Budget: unused subscriptions marked kept or cancelled, by index
      bankLinked: true,     // Settings: the bank link (Budget shows an empty state without it)
      read: {},             // notifications opened, by id (their unread dot goes away)
      events: [],           // things Jordan did that show in notifications ("Time off request sent")
      prefs: { missing: true, payday: true, timeoff: true },   // notification settings
      draftPct: null,       // the contribution sheet's stepper value while it's open
      receipt: false,       // the receipt sheet has a receipt picked
      remindTopic: 'app'    // Employer reminder: 'app' (turn on Perkwise) | 'pto' (PTO expires Dec 31)
    };
  }
  var S = fresh();
  var gen = 0;              // bumps on Start over, so stale async work stops
  var seq = 0;              // message ids
  var chart = null;         // the live chart controller, if any (one screen at a time)

  /* ---------- Tiny helpers ---------- */
  function $(s) { return document.querySelector(s); }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function score() { return calc.score(S.fixed) + (S.gymClaimed ? 1 : 0); }
  /** Match left on the table each paycheck as Home counts it: at today's percent, or (after the
      fix) what the fix gained over the percent before it. $40 in the demo either way. */
  function homePer() { return calc.missingPer(S.fixed ? S.basePct : S.pct); }
  /** Unused subscriptions still flagged (Budget, Home, notifications). None without a bank link. */
  function subsLeft() { return S.bankLinked ? D.subs.filter(function (x, i) { return !S.subsDone[i]; }) : []; }
  function monthOf(n) { return PW.fmt.monthName(calc.paycheckDate(n).getMonth()); }
  function days(v) { return (v === 1 ? '1 day' : v + ' days'); }
  /** Android-only haptic, guarded (iOS Safari ignores vibrate). */
  function buzz(ms) {
    try { if ('vibrate' in navigator && !reduced() && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { /* ignore */ }
  }

  /* =================================================================
     THE TEMPLATE: hero, chips, rows, sections (shared by every screen)
     ================================================================= */
  /** ▲ or ▼ (or nothing) and the change text. */
  function changeInner(text, dir) {
    return (dir ? I(dir === 'up' ? 'triUp' : 'triDown') : '') + '<span>' + esc(text) + '</span>';
  }
  /** Label, big number and change line. pre = id prefix ('' on Home, 'ben-', 'co-' ...).
      h = {label, num (html), change, dir 'up'|'down'|'', tone 'loss'|'accent'|'' (change line), numTone, value} */
  function heroHTML(pre, h, extraCls) {
    return '<section class="hero' + (extraCls ? ' ' + extraCls : '') + '" aria-live="off">' +
      '<p class="hero-label" id="' + pre + 'hero-label">' + esc(h.label) + '</p>' +
      '<div class="hero-num hero-num--xl' + (h.numTone ? ' t-' + h.numTone : '') + '" id="' + pre + 'hero-num"' + (h.value != null ? ' data-value="' + h.value + '"' : '') + '>' + h.num + '</div>' +
      '<p class="hero-change' + (h.tone ? ' t-' + h.tone : '') + '" id="' + pre + 'hero-change">' + changeInner(h.change, h.dir) + '</p>' +
      '</section>';
  }
  /** Repaint a hero in place (scrub, range chips). ms > 0: the number counts to its new value
      (range chips, letting go of a scrub); 0: it's set at once (while the finger moves). */
  function paintHeroAt(pre, h, ms) {
    var l = document.getElementById(pre + 'hero-label'), n = document.getElementById(pre + 'hero-num'), c = document.getElementById(pre + 'hero-change');
    if (!n) return;
    l.textContent = h.label; tickTo(n, h.num, ms || 0);
    c.innerHTML = changeInner(h.change, h.dir);
    c.classList.remove('t-loss', 't-accent'); if (h.tone) c.classList.add('t-' + h.tone);
    if (peekOn) syncPeek(true);
  }
  /** "$2,060" → {pre:'$', n:2060, post:''}; null for anything that isn't one whole number. */
  function numParts(t) { var m = /^([^\d]*?)([\d,]+)([^\d]*)$/.exec(String(t).trim()); return m ? { pre: m[1], n: +m[2].replace(/,/g, ''), post: m[3] } : null; }
  /** Number ticker: count el from what it shows now to `html` (ease-out), then set html exactly. */
  function tickTo(el, html, ms) {
    cancelAnimationFrame(el._tick);
    var from = numParts(el.textContent), to = /</.test(html) ? null : numParts(html);
    if (!ms || reduced() || !from || !to || from.pre !== to.pre || from.post !== to.post || from.n === to.n) { el.innerHTML = html; return; }
    var t0 = performance.now();
    (function step(t) {
      var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      if (k < 1) { el.textContent = to.pre + Math.round(from.n + (to.n - from.n) * e).toLocaleString('en-US') + to.post; el._tick = requestAnimationFrame(step); }
      else { el.innerHTML = html; if (peekOn) syncPeek(true); }   // the header's small number follows (D2)
    })(t0);
  }
  /** Range chips. list = [[key, label]], act = 'range' (Home) or 'srange' (other screens). */
  function chipsHTML(list, active, act, tone) {
    return '<div class="chips chips--' + tone + '" role="group" aria-label="Chart range">' + list.map(function (c) {
      return '<button type="button" class="chip" data-act="' + act + '" data-arg="' + c[0] + '" aria-pressed="' + (active === c[0]) + '"' + (c[2] ? ' aria-label="' + c[2] + '"' : '') + '>' + c[1] + '</button>';
    }).join('') + '</div>';
  }
  /** A tappable list row: 36 px round icon, title + muted subtitle, right-aligned end, chevron.
      tone: 'loss' (coral icon), 'accent' (lavender icon) or ''. */
  function row(act, arg, icon, tone, title, sub, end, id) {
    return '<button type="button" class="row" data-act="' + act + '" data-arg="' + esc(arg || '') + '"' + (id ? ' id="' + id + '"' : '') + '>' +
      '<span class="tile ' + (tone || '') + '">' + I(icon) + '</span>' +
      '<span class="row-text"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
      '<span class="row-end">' + (end || '') + '<span class="chev">' + I('chev') + '</span></span></button>';
  }
  /** A row that isn't tappable: label left, value right (no chevron). */
  function srow(icon, tone, title, sub, v, vCls) {
    return '<div class="row row--static">' + (icon ? '<span class="tile ' + (tone || '') + '">' + I(icon) + '</span>' : '') +
      '<span class="row-text"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
      '<span class="amt' + (vCls ? ' ' + vCls : '') + '">' + v + '</span></div>';
  }
  /** A row with a thin length bar under the title (spending, teams). */
  function barRow(icon, tone, title, frac, v, vCls, sub) {
    return '<div class="row row--static row--bar"><span class="tile ' + (tone || '') + '">' + I(icon) + '</span>' +
      '<span class="row-text"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') +
      '<span class="lbar' + (tone === 'loss' ? ' lbar--loss' : '') + '"><i style="width:' + (Math.max(2, frac * 100)).toFixed(1) + '%"></i></span></span>' +
      '<span class="amt' + (vCls ? ' ' + vCls : '') + '">' + v + '</span></div>';
  }
  function val(t, cls) { return '<span class="amt' + (cls ? ' ' + cls : '') + '">' + t + '</span>'; }
  /** A titled list section (at most 5 rows). */
  function section(title, rows, id, aside) {
    var h = '<h3 class="section-title">' + title + '</h3>';
    if (aside) h = '<div class="section-head">' + h + '<span class="section-aside">' + aside + '</span></div>';   // v3: e.g. "Updated Dec 19"
    return '<section class="block"' + (id ? ' id="' + id + '"' : '') + '>' + h + '<div class="rows">' + rows + '</div></section>';
  }
  function primary(act, arg, text, id) {
    return '<div class="page-action"><button type="button" class="btn btn-primary" data-act="' + act + '"' + (arg ? ' data-arg="' + esc(arg) + '"' : '') + (id ? ' id="' + id + '"' : '') + '>' + text + '</button></div>';
  }
  function secondary(act, arg, text, id) {
    return '<div class="page-action"><button type="button" class="btn btn-secondary" data-act="' + act + '"' + (arg ? ' data-arg="' + esc(arg) + '"' : '') + (id ? ' id="' + id + '"' : '') + '>' + text + '</button></div>';
  }
  function unit(n, u) { return n + '<span class="unit"> ' + u + '</span>'; }

  /* =================================================================
     HOME: hero number, chart, range chips, action card, For you
     ================================================================= */
  /** $0 today, then the cumulative $40 for each of 26 paychecks (v3: follows the 401(k) percent). */
  function homeSeries() { return S.fixed ? SER.missingAt(S.basePct) : SER.missingAt(S.pct); }
  var RANGES = { paycheck: { n: 1, label: 'Paycheck', aria: 'Each paycheck' }, half: { n: 13, label: '6M', aria: '6 months' }, year: { n: 26, label: '1Y', aria: '1 year' } };

  /** Hero label, number and change line for the current range (no scrub). */
  function heroFor(rangeKey, fixed) {
    var n = RANGES[rangeKey].n, amt = homeSeries()[n], f = fixed == null ? S.fixed : fixed, per = money(homePer());
    // v3 pass 2 (P1): the label follows the range, so "$40" never sits under "You'll miss in 2027".
    var label, change;
    if (rangeKey === 'year') {
      label = f ? 'Full match unlocked' : 'You\'ll miss in 2027';
      change = f ? per + ' more a paycheck from Catawba Freight' : per + ' a paycheck unclaimed';
    } else if (rangeKey === 'half') {
      label = f ? 'Extra match by June' : 'You\'ll miss by June';
      change = per + ' \u00d7 13 paychecks';
    } else {
      label = f ? 'Extra match each paycheck' : 'You miss each paycheck';
      change = 'of Catawba Freight\'s match';
    }
    return { label: label, value: amt, change: change };
  }
  /** Hero text while scrubbing point i (0 = today, 1..26 = paycheck i). */
  function heroAt(i) {
    var f = S.fixed;
    if (i === 0) return { label: 'Today', value: 0, change: f ? 'Full match starts with the Jan 8 paycheck' : money(homePer()) + ' goes unclaimed each paycheck' };
    return { label: 'By paycheck ' + i + ' · ' + monthOf(i), value: homeSeries()[i], change: money(homePer()) + ' \u00d7 ' + i + ' paycheck' + (i > 1 ? 's' : '') };
  }
  function heroMoney(v, fixed) { return ((fixed == null ? S.fixed : fixed) ? '+' : '') + money(v); }
  function heroTone() { return S.fixed ? 'accent' : 'loss'; }
  function changeHTML(text, fixed) { return changeInner(text, (fixed == null ? S.fixed : fixed) ? 'up' : 'down'); }
  /** Color the hero number, change line and active chip coral or lavender. */
  function applyTone(tone) {
    ['#hero-num', '#hero-change'].forEach(function (sel) { var e = $(sel); if (e) { e.classList.remove('t-loss', 't-accent'); e.classList.add('t-' + tone); } });
    var c = $('.chips'); if (c) { c.classList.remove('chips--loss', 'chips--accent'); c.classList.add('chips--' + tone); }
  }
  /** Put hero text on screen (used by scrub and range chips). */
  function paintHero(h) {
    var l = $('#hero-label'), n = $('#hero-num'), c = $('#hero-change');
    if (!n) return;
    l.textContent = h.label;
    n.textContent = heroMoney(h.value);
    n.setAttribute('data-value', h.value);
    c.innerHTML = changeHTML(h.change);
  }

  var tickRaf = 0;
  /** Count the hero number from one value to another (ease-out). */
  function countHero(from, to, ms) {
    var n = $('#hero-num'); if (!n) return;
    cancelAnimationFrame(tickRaf);
    if (reduced() || ms <= 0 || from === to) { n.textContent = heroMoney(to); n.setAttribute('data-value', to); return; }
    var t0 = performance.now();
    (function step(t) {
      var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      n.textContent = heroMoney(Math.round(from + (to - from) * e));
      if (k < 1) tickRaf = requestAnimationFrame(step); else n.setAttribute('data-value', to);
    })(t0);
  }

  /** Called by the Home chart: i = scrubbed point, or null when released. */
  function onScrub(i) {
    if (i == null) {
      var h = heroFor(S.range), n = $('#hero-num');
      var from = n ? +(n.getAttribute('data-value') || 0) : h.value;
      paintHero({ label: h.label, value: from, change: h.change });
      countHero(from, h.value, 240);                 // ease back over 240 ms
    } else {
      cancelAnimationFrame(tickRaf);
      paintHero(heroAt(i));                           // instant while dragging
    }
  }

  /** The one card on Home: the missed match, then (after the fix) the PTO that expires next. */
  function actionCard() {
    if (S.fixed && S.ptoRequested) {
      // v3 pass 2 (P4): after the request, the card says so instead of asking again.
      return '<section class="action" aria-labelledby="act-h">' +
        '<p class="action-kicker"><span class="kdot kdot--accent"></span>Time off</p>' +
        '<h2 class="action-title" id="act-h">Dec 23 and Dec 28 to 31 requested</h2>' +
        '<p class="action-body">Waiting for your manager\'s OK. 11 days off in a row.</p>' +
        '<button type="button" class="btn btn-secondary btn--card" data-act="push" data-arg="timeoff" id="ptobtn">See time off</button></section>';
    }
    if (S.fixed) {
      return '<section class="action" aria-labelledby="act-h">' +
        '<p class="action-kicker"><span class="kdot"></span>Time off</p>' +
        '<h2 class="action-title" id="act-h">4.5 days of PTO expire Dec&nbsp;31</h2>' +
        '<p class="action-body">Take Dec 28 to 31 for 11 days off in a row.</p>' +
        '<button type="button" class="btn btn-primary btn--card" data-act="push" data-arg="timeoff" id="ptobtn">Plan my days off</button></section>';
    }
    return '<section class="action" aria-labelledby="act-h">' +
      '<p class="action-kicker"><span class="kdot"></span>401(k) match</p>' +
      '<h2 class="action-title" id="act-h">You\'re ' + money(homePer()) + ' a paycheck short of your full match</h2>' +
      '<p class="action-body">You put in ' + S.pct + '%. The full match takes ' + MATCH.matchUpTo + '%.</p>' +
      '<button type="button" class="btn btn-primary btn--card" data-act="fix" id="fixbtn">Fix it in one tap</button></section>';
  }

  function vHome() {
    // During the flip, Home first appears exactly as it was before the fix
    // (coral "$1,040"), then mountHomeChart() turns it lavender.
    var was = S.flipPending ? false : S.fixed;
    var h = heroFor(S.range, was), tone = was ? 'accent' : 'loss';
    return '' +
      heroHTML('', { label: h.label, num: heroMoney(h.value, was), value: h.value, change: h.change, dir: was ? 'up' : 'down', tone: tone, numTone: tone }, 'hero--home') +
      '<div class="chart-wrap" id="chart"></div>' +
      chipsHTML(Object.keys(RANGES).map(function (k) { return [k, RANGES[k].label, RANGES[k].aria]; }), S.range, 'range', tone) +
      actionCard() +
      section('For you',
        // v3 pass 2 (P3): after the fix, the 401(k) change stays visible and leads to "Change my contribution".
        (S.fixed ? row('goto', 'k401', 'check', 'accent', '401(k) at ' + S.pct + '%', S.pct >= MATCH.matchUpTo ? 'Full match from the Jan 8 paycheck' : 'Starts with the Jan 8 paycheck', '', 'k401row')
          : S.ptoRequested ? row('goto', 'timeoff', 'cal', '', 'Time off requested', 'Dec 23 and Dec 28 to 31 · pending')
                           : row('goto', 'timeoff', 'cal', 'loss', '4.5 days of PTO expire Dec&nbsp;31', '9.5 days left · 5 carry over')) +
        row('goto', 'hsa', 'heart', '', 'Your HSA is all in cash', money(D.hsa.balance) + ' · $0 invested') +   // X4: not investing isn't a loss
        subsHomeRow() +
        row('tab', 'benefits', 'gift', S.fixed ? 'accent' : '', 'Benefits in use', (D.scoreTotal - score()) + ' you haven\'t used', '<span class="amt' + (S.fixed ? ' t-accent' : '') + '" id="scoreval">' + score() + ' of ' + D.scoreTotal + '</span>'));
  }

  /** Home's subscriptions row: both still unused (the demo), one, or none (row hidden). */
  function subsHomeRow() {
    var left = subsLeft(); if (!left.length) return '';
    var tot = left.reduce(function (a, x) { return a + x[1]; }, 0);
    return left.length === D.subs.length
      ? row('goto', 'subs', 'repeat', 'loss', '2 unused subscriptions', 'Live TV and a gaming pass', val('$' + D.subsPerMonth + '/mo'))
      : row('goto', 'subs', 'repeat', 'loss', '1 unused subscription', esc(left[0][0]), val('$' + tot + '/mo'));
  }

  /** Mount the Home chart after vHome() is on screen. */
  function mountHomeChart(animate) {
    var box = $('#chart'); if (!box) return;
    fitChart();                                   // size the chart before drawing it
    var flip = S.flipPending, first = firstView('home');
    chart = PW.Chart.create(box, {
      values: homeSeries(),
      range: RANGES[S.range].n,
      base: 0,
      tone: flip ? 'loss' : heroTone(),
      shape: 'step',          // money lands on payday: flat between paydays, a step up on each
      markers: true,          // a faint dot on the baseline under each payday
      scrub: true,
      animate: !!animate && first && !flip && animate !== 'pop',
      label: (S.fixed ? 'Extra 401(k) match you get over the next year, ' : 'Unclaimed 401(k) match over the next year, ') +
        money(homePer()) + ' a paycheck, ' + money(homePer() * 26) + ' a year. Use arrow keys to read each paycheck.',
      valueText: function (i) { var h = heroAt(i); return h.label + ', ' + heroMoney(h.value); },
      onScrub: onScrub
    });
    if (flip) {
      // The hero moment: coral line turns lavender, number counts up with a plus sign.
      S.flipPending = false;
      var after = heroFor(S.range);
      var c = chart, g0 = gen;
      var flipNow = function () {
        if (c !== chart || g0 !== gen) return;           // Home was left or reset mid-flip
        if (reduced()) {
          chart.setTone('accent', false); applyTone('accent');
          paintHero({ label: after.label, value: after.value, change: after.change }); countHero(0, after.value, 0);
          return;
        }
        // The line: lavender wipes in over the coral, left to right (no pink in between).
        chart.setTone('accent', true);
        // The number and chips: dip out, switch color while hidden, come back lavender and count up.
        var hero = $('.hero'), chips = $('.chips');
        [hero, chips].forEach(function (e) { if (e) e.classList.add('is-swapping'); });
        setTimeout(function () {
          if (c !== chart || g0 !== gen) return;
          applyTone('accent');
          after = heroFor(S.range);                      // a range chip may have been tapped mid-flip
          paintHero({ label: after.label, value: 0, change: after.change });
          [hero, chips].forEach(function (e) { if (e) e.classList.remove('is-swapping'); });
          countHero(0, after.value, 400);
        }, 130);
      };
      if (reduced()) { flipNow(); return; }
      setTimeout(flipNow, 260);   // let the sheet finish closing, then flip
    }
  }

  /** Home range chips: Paycheck ($40) · 6M ($520) · 1Y ($1,040). */
  function setRange(key) {
    if (!RANGES[key] || S.range === key) return;
    var n = $('#hero-num'), from = n ? +(n.getAttribute('data-value') || 0) : 0;
    S.range = key;
    document.querySelectorAll('.chip[data-act="range"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-arg') === key)); });
    var h = heroFor(key);
    paintHero({ label: h.label, value: from, change: h.change });
    countHero(from, h.value, 400);
    if (chart) chart.setRange(RANGES[key].n, true);
  }

  /* =================================================================
     PAGES: every other chart screen, described as data.
     cfg(rk)   chart options for range key rk (values, ceiling, range...)
     hero(rk)  hero text for that range; at(i, rk) hero text for point i
     ================================================================= */
  var HSA_H = D.hsa.history, HSA_V = HSA_H.map(function (p) { return p.v; });
  var HSA_YTD = 6;                                   // index of the last 2025 paycheck (balance $575)
  function hsaDate(p) { var s = PW.fmt.monthName(p.d[1]).slice(0, 3) + ' ' + p.d[2]; return p.d[0] !== 2026 ? s + ', ' + p.d[0] : s; }
  var CO_PCT = E.fullMatchCount.map(calc.pct);
  var PTO = D.pto;

  var PAGES = {
    /* Benefits tab: what Catawba Freight puts in for 2027 out of everything it offers.
       No chart here: an allocation bar (allocHTML) shows where the $3,700 goes. */
    benefits: {
      pre: 'ben-', visual: 'alloc', chips: [],
      hero: function () {
        var v = SER.benefits(S.pct)[26] + (S.gymClaimed ? D.gymPerMonth * 12 : 0), gap = SER.offered[26] - v;
        if (gap <= 0) return { label: 'From Catawba Freight · 2027', num: money(v), change: 'You\'re using everything offered', dir: 'up', tone: 'accent' };
        return { label: 'From Catawba Freight · 2027', num: money(v), change: money(gap) + ' a year unclaimed', dir: 'down', tone: 'loss' };
      }
    },
    /* 401(k) detail: Catawba Freight's match, solid at 3%, dotted full match at 5%. */
    k401: {
      pre: 'k401-', box: 'k401-chart', def: 'k1y', chips: [['kpay', 'Paycheck'], ['k6m', '6M'], ['k1y', '1Y']],
      label: 'Catawba Freight match in 2027 against the full match. Use arrow keys to read each paycheck.',
      n: function (rk) { return rk === 'kpay' ? 1 : rk === 'k6m' ? 13 : 26; },
      cfg: function (rk) {
        return { values: SER.match(S.pct), ceiling: SER.matchFull, gap: 'loss', shape: 'step', min: 0, ceilLabel: 'Full match',
          tone: S.fixed ? 'accent' : 'neutral', range: this.n(rk) };
      },
      hero: function (rk) {
        var n = this.n(rk), v = SER.match(S.pct)[n], gap = SER.matchFull[n] - v;
        var when = n === 26 ? '2027' : n === 13 ? 'Jan to June' : 'each paycheck';
        return S.fixed
          ? { label: 'Catawba Freight match · ' + when, num: money(v), change: 'Full match from Jan 8', dir: 'up', tone: 'accent' }
          : { label: 'Catawba Freight match · ' + when, num: money(v), change: money(gap) + ' short of the full match', dir: 'down', tone: 'loss' };
      },
      at: function (i) {
        if (!i) return { label: 'Jan 1, 2027', num: '$0', change: 'The match starts with the Jan 8 paycheck', dir: '', tone: '' };
        var v = SER.match(S.pct)[i];
        return { label: 'By paycheck ' + i + ' · ' + monthOf(i), num: money(v), change: 'of ' + money(SER.matchFull[i]) + ' with the full match', dir: '', tone: '' };
      }
    },
    /* HSA detail: balance history since Oct 2025 (sample data in data.js). */
    hsa: {
      pre: 'hsa-', box: 'hsa-chart', def: 'hsaytd', chips: [['hsa6m', '6M'], ['hsaytd', 'YTD'], ['hsaall', 'All']],
      label: 'HSA balance since October 2025. Use arrow keys to read each deposit.',
      n: function (rk) { return rk === 'hsa6m' ? 13 : rk === 'hsaytd' ? HSA_V.length - 1 - HSA_YTD : HSA_V.length - 1; },
      cfg: function (rk) { return { values: HSA_V, shape: 'step', tone: 'accent', refAtStart: true, anchor: 'end', range: this.n(rk) }; },
      hero: function (rk) {
        var n = this.n(rk), start = HSA_V[HSA_V.length - 1 - n], add = D.hsa.balance - start;
        return { label: 'HSA balance', num: money(D.hsa.balance),
          change: money(add) + ' added ' + (rk === 'hsa6m' ? 'in 6 months' : rk === 'hsaytd' ? 'in 2026' : 'since Oct 2025'), dir: 'up', tone: 'accent' };
      },
      at: function (i) {
        var p = HSA_H[i];
        var ch = p.claim ? 'Paid a $' + p.claim + ' doctor bill' : p.emp ? '+$' + p.you + ' from you · +' + money(p.emp) + ' from Catawba Freight' : p.you ? '+$' + p.you + ' from your paycheck' : 'Account opened';
        return { label: hsaDate(p), num: money(p.v), change: ch, dir: p.claim ? 'down' : p.you ? 'up' : '', tone: p.you ? 'accent' : '' };
      }
    },
    /* Time off detail: no chart. A 10-day bar (5 carry over, 4.5 expire or planned) and the
       two-week calendar, both switched by As is · With plan (setPageRange calls apply). */
    timeoff: {
      pre: 'to-', visual: 'days', def: 'toasis', chips: [['toasis', 'As is'], ['toplan', 'With plan']],
      cfg: function (rk) { return { tone: rk === 'toplan' ? 'accent' : 'loss' }; },
      hero: function (rk) {
        return rk === 'toplan'
          ? { label: 'PTO balance', num: unit('9.5', 'days'), change: S.ptoRequested ? 'Requested · none expire' : '11 days off in a row · none expire', dir: 'up', tone: 'accent' }
          : { label: 'PTO balance', num: unit('9.5', 'days'), change: '4.5 expire Dec 31', dir: 'down', tone: 'loss' };
      },
      // The bar, calendar, the one action and the Balance rows all follow the chip (v3: D6).
      apply: function (rk) {
        swapIn(['#to-bar', '#to-cal', '#to-action', '#to-balance'], function () {
          var plan = rk === 'toplan'; setDaysPlan(plan);
          var a = $('#to-action'), b = $('#to-balance');
          if (a) a.innerHTML = toAction(plan); if (b) b.innerHTML = toBalance(plan);
        });
      }
    },
    /* Budget tab: spending against average monthly take-home. Dec = December so far,
       Nov = all of November (SAMPLE DATA), so the chips compare like with like (v3). */
    budget: {
      pre: 'bud-', box: 'bud-chart', def: 'buddec', chips: [['buddec', 'Dec'], ['budnov', 'Nov']],
      label: 'Spending so far against your take-home. Use arrow keys to read each day.',
      cfg: function (rk) {
        var nov = rk === 'budnov', sp = nov ? SER.spendNov : SER.spend, th = calc.monthTakeHome(nov ? D.match.putIn : S.pct);
        return { values: sp, ceiling: sp.map(function () { return th; }), shape: 'step', tone: 'neutral', min: 0, ceilLabel: 'Take-home',
          anchor: 'end', range: sp.length - 1 };
      },
      hero: function (rk) {
        if (rk === 'budnov') {
          var thN = calc.monthTakeHome(D.match.putIn);
          return { label: 'Left over in November', num: money(thN - calc.spentNov), change: money(calc.spentNov) + ' spent of ' + money(thN) + ' take-home', dir: '', tone: '' };
        }
        var th = calc.monthTakeHome(S.pct);
        return { label: 'Left in December', num: money(calc.leftMonth(S.pct)), change: money(calc.spent) + ' spent of ' + money(th) + ' take-home', dir: '', tone: '' };
      },
      at: function (i, rk) {
        var nov = rk === 'budnov', sp = nov ? SER.spendNov : SER.spend, th = calc.monthTakeHome(nov ? D.match.putIn : S.pct), mo = nov ? 'Nov' : 'Dec';
        if (!i) return { label: mo + ' 1', num: money(th), change: 'Nothing spent yet', dir: '', tone: '' };
        return { label: 'Left on ' + mo + ' ' + i, num: money(th - sp[i]), change: money(sp[i]) + ' spent so far', dir: '', tone: '' };
      },
      apply: function (rk) {
        if (chart) chart.update(this.cfg(rk), true);
        var el = $('#bud-spend .rows'); if (el) swapIn(['#bud-spend .rows'], function () { el.innerHTML = spendRows(rk); });
      }
    },
    /* Employer home: share of employees getting the full match, monthly since launch. */
    employer: {
      pre: 'co-', box: 'echart', def: 'coall', chips: [['co3', '3M'], ['co6', '6M'], ['coall', 'Since launch']],
      label: 'Share of employees getting the full match, monthly since April. Use arrow keys to read each month.',
      n: function (rk) { return rk === 'co3' ? 3 : rk === 'co6' ? 6 : CO_PCT.length - 1; },
      cfg: function (rk) {
        return { values: CO_PCT, shape: 'line', tone: 'accent', base: E.fullMatchBefore, ref: true, refLabel: E.fullMatchBefore + '% before Perkwise',
          min: 40, max: 66, anchor: 'end', range: this.n(rk) };
      },
      hero: function (rk) {
        var n = this.n(rk), a = CO_PCT.length - 1 - n, last = CO_PCT.length - 1;
        var pts = CO_PCT[last] - CO_PCT[a], ppl = E.fullMatchCount[last] - E.fullMatchCount[a];
        return { label: 'Getting the full 401(k) match', num: CO_PCT[last] + '%', numTone: 'accent',
          change: pts + ' points ' + (rk === 'coall' ? 'since April' : 'in ' + n + ' months') + ' · ' + ppl + ' more people', dir: 'up', tone: 'accent' };
      },
      at: function (i) {
        return { label: E.months[i], num: CO_PCT[i] + '%', numTone: 'accent', change: E.fullMatchCount[i] + ' of ' + E.eligible + ' people', dir: '', tone: '' };
      }
    }
  };
  function pageRange(key) { return S.ranges[key] || PAGES[key].def; }
  /** First time this session a screen's visual is shown? (charts draw in only then; Start over resets) */
  var drawn = {};
  function firstView(key) { var f = !drawn[key]; drawn[key] = true; return f; }
  /** The top of a template screen: hero, then its visual (chart, allocation bar or day bar), then chips. */
  function pageTop(key) {
    var P = PAGES[key], rk = pageRange(key);
    if (P.visual === 'alloc') return heroHTML(P.pre, P.hero(rk)) + allocHTML();
    if (P.visual === 'days') return heroHTML(P.pre, P.hero(rk)) + daysHTML(rk === 'toplan') + chipsHTML(P.chips, rk, 'srange', P.cfg(rk).tone);
    return heroHTML(P.pre, P.hero(rk)) + '<div class="chart-wrap" id="' + P.box + '"></div>' + chipsHTML(P.chips, rk, 'srange', P.cfg(rk).tone);
  }
  /** Mount the visual for page `key`. Charts draw in only on their first view, and never under a
      push (the slide is the motion; one thing moves at a time). Scrubbing rewrites that page's hero. */
  function mountPage(key, anim) {
    var P = PAGES[key], first = firstView(key), animate = !!anim && anim !== 'push' && anim !== 'pop' && first;
    if (P.visual === 'alloc') { mountAlloc(animate); return; }
    var box = document.getElementById(P.box); if (!box) return;
    var opts = P.cfg(pageRange(key));
    opts.scrub = true; opts.animate = animate; opts.label = P.label;
    opts.onScrub = function (i) { var rk = pageRange(key); paintHeroAt(P.pre, i == null ? P.hero(rk) : P.at(i, rk), i == null ? 200 : 0); };
    opts.valueText = function (i) { var h = P.at(i, pageRange(key)); return h.label + ', ' + h.num.replace(/<[^>]+>/g, ''); };
    chart = PW.Chart.create(box, opts);
  }
  /** A range chip on a template screen: new window (or series), same hero, same visual. */
  function setPageRange(rk) {
    var key = Object.keys(PAGES).filter(function (k) { return PAGES[k].chips.some(function (c) { return c[0] === rk; }); })[0];
    if (!key || pageRange(key) === rk) return;
    var P = PAGES[key]; S.ranges[key] = rk;
    var cfg = P.cfg(rk);
    document.querySelectorAll('.chip[data-act="srange"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-arg') === rk)); });
    var ch = $('#screen .chips'); if (ch) { ch.classList.remove('chips--loss', 'chips--accent', 'chips--neutral'); ch.classList.add('chips--' + cfg.tone); }
    paintHeroAt(P.pre, P.hero(rk), 400);                 // the number counts to its new value
    if (P.apply) P.apply(rk); else if (chart) chart.update(cfg, true);
  }

  /** Hide some elements for 120 ms, change them while hidden, fade them back. Used where a
      color would otherwise animate from coral to lavender (that passes through pink). */
  function swapIn(sels, fn) {
    var els = sels.map(function (q) { return $(q); }).filter(Boolean);
    if (reduced() || !els.length) { fn(); return; }
    els.forEach(function (e) { e.classList.add('is-swapping'); });
    setTimeout(function () { fn(); els.forEach(function (e) { e.classList.remove('is-swapping'); }); }, 130);
  }

  /* ---------- Benefits: the allocation bar (where everything offered for 2027 goes) ---------- */
  /** The parts of the $3,700 Catawba Freight offers for 2027, in bar order: in use first, then unclaimed. */
  function allocParts() {
    var f = S.fixed, m = calc.matchPer(S.pct) * 26, gap = SER.matchFull[26] - m;
    var gym = { name: 'Gym stipend', v: D.gymPerMonth * 12, use: S.gymClaimed, ch: S.gymClaimed ? 'Receipt sent · paid Jan 8' : '$50 a month with a receipt' };
    return [
      { name: 'Health savings (HSA)', v: D.hsa.employerAdds, use: true, ch: 'Catawba Freight adds it on Jan 8' },
      { name: '401(k) match', v: m, use: true, ch: f ? 'Full match from Jan 8' : money(calc.matchPer(S.pct)) + ' a paycheck at ' + S.pct + '%' }
    ].concat(S.gymClaimed ? [gym] : []).concat([
      { name: '401(k) match you\'re missing', v: gap, use: false, ch: 'Raise to 5% to get it' }
    ]).concat(S.gymClaimed ? [] : [gym]).filter(function (p) { return p.v > 0; });
  }
  function allocHTML() {
    var parts = allocParts(), tot = SER.offered[26];
    // A10: a short accessible name; how to use it goes in the description.
    return '<div class="alloc' + (S.fixed ? ' alloc--fixed' : '') + '" id="ben-bar" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="' + (parts.length - 1) + '"' +
      ' aria-label="Benefits from Catawba Freight, by benefit" aria-description="Where the ' + money(tot) + ' offered for 2027 goes. Use arrow keys to read each benefit.">' +
      '<div class="alloc-track">' + parts.map(function (p, i) {
        return '<i class="aseg aseg--' + (p.use ? 'use' : 'loss') + '" style="flex-grow:' + p.v + ';animation-delay:' + (i * 60) + 'ms"></i>';
      }).join('') + '</div></div>' +
      '<div class="legend legend--bar"><span><i class="sw sw--' + (S.fixed ? 'pto' : 'use') + '"></i>You get</span>' +
      (parts.some(function (p) { return !p.use; }) ? '<span><i class="sw sw--loss sw--hatch"></i>Unclaimed</span>' : '') +
      '<span class="legend-end">' + money(tot) + ' offered</span></div>';
  }
  /** Touch, drag, hover or arrow across the bar: the hero reads each benefit; release restores it. */
  function mountAlloc(animate) {
    var el = $('#ben-bar'); if (!el) return;
    var parts = allocParts(), segs = el.querySelectorAll('.aseg'), cur = null, drag = false;
    var tot = parts.reduce(function (a, p) { return a + p.v; }, 0);
    if (animate && !reduced()) el.classList.add('is-in');
    function at(x) {
      var r = el.querySelector('.alloc-track').getBoundingClientRect(), f = (x - r.left) / (r.width || 1), acc = 0;
      for (var i = 0; i < parts.length; i++) { acc += parts[i].v / tot; if (f <= acc) return i; }
      return parts.length - 1;
    }
    function set(i) {
      if (i === cur) return; cur = i;
      el.classList.toggle('is-scrubbing', i != null);
      segs.forEach(function (sg, k) { sg.classList.toggle('on', k === i); });
      if (i == null) { paintHeroAt('ben-', PAGES.benefits.hero(), 200); el.removeAttribute('aria-valuetext'); return; }
      var p = parts[i]; buzz(6);
      paintHeroAt('ben-', { label: p.name, num: money(p.v), change: p.ch, dir: p.use ? '' : 'down', tone: p.use ? '' : 'loss' });
      el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuetext', p.name + ', ' + money(p.v));
    }
    el.addEventListener('pointerdown', function (e) { if (e.button > 0) return; drag = true; try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } set(at(e.clientX)); });
    el.addEventListener('pointermove', function (e) { if (drag || e.pointerType === 'mouse') set(at(e.clientX)); });
    function up(e) { drag = false; if (e.pointerType !== 'mouse' || e.type !== 'pointerup') set(null); }
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { el.addEventListener(t, function (e) { if (t === 'pointerleave' && drag) return; up(e); }); });
    el.addEventListener('keydown', function (e) {
      var n = parts.length - 1, i = cur == null ? -1 : cur;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i = Math.min(n, i + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i = Math.max(0, i - 1);
      else if (e.key === 'Home') i = 0; else if (e.key === 'End') i = n;
      else if (e.key === 'Escape') { set(null); return; } else return;
      e.preventDefault(); set(i);
    });
    el.addEventListener('blur', function () { set(null); });
  }

  /* ---------- Time off: the day bar and the calendar, As is or With plan ---------- */
  /** 10 cells: 5 that carry over, then 4.5 that expire Dec 31 (coral) or are planned (lavender). */
  function daysHTML(plan) {
    var h = '<div class="days' + (plan ? ' days--plan' : '') + '" id="to-bar" role="img" aria-label="' + daysAria(plan) + '"><div class="days-track">';
    for (var i = 0; i < 10; i++) h += '<i class="dc ' + (i < 5 ? 'dc--carry' : 'dc--extra') + (i === 9 ? ' dc--half' : '') + '" style="animation-delay:' + (i * 30) + 'ms"></i>';
    return h + '</div><div class="legend legend--bar" id="to-bar-legend">' + daysLegend(plan) + '</div></div>';
  }
  function daysAria(plan) { return '9.5 days of PTO: 5 carry over, 4.5 ' + (plan ? 'planned for Dec 23 and Dec 28 to 31' : 'expire Dec 31'); }
  function daysLegend(plan) {
    return '<span><i class="sw sw--use"></i>5 carry over</span><span><i class="sw sw--' + (plan ? 'pto' : 'loss sw--hatch') + '"></i>4.5 ' + (plan ? 'planned' : 'expire Dec 31') + '</span>';
  }
  function calLegend(plan) {
    return (plan ? '<span><i class="sw sw--pto"></i>PTO</span>' : '<span><i class="sw sw--exp"></i>Days expire</span>') +
      '<span><i class="sw sw--hol"></i>Company holiday</span><span><i class="sw sw--we"></i>Weekend</span>';
  }
  /** Switch the bar, its legend and the calendar between As is and With plan. */
  function setDaysPlan(plan) {
    var bar = $('#to-bar'), cal = $('#to-cal'), lg = $('#to-bar-legend'), cl = $('#to-cal-legend');
    if (bar) { bar.classList.toggle('days--plan', plan); bar.setAttribute('aria-label', daysAria(plan)); }
    if (lg) lg.innerHTML = daysLegend(plan);
    if (cal) cal.classList.toggle('cal--plan', plan);
    if (cl) cl.innerHTML = calLegend(plan);
  }
  /** Which template page is on screen now (or null for Home and Coach). */
  function currentPage() {
    if (S.view === 'co') return S.detail ? null : 'employer';
    if (S.detail) return PAGES[S.detail] ? S.detail : null;
    return PAGES[S.tab] ? S.tab : null;
  }

  /* =================================================================
     BENEFITS (the "portfolio": everything Catawba Freight offers)
     ================================================================= */
  function vBenefits() {
    var f = S.fixed, gym = S.gymClaimed, yr = calc.missingPer(S.pct) * 26, k401 = f
      ? row('push', 'k401', 'piggy', 'accent', '401(k) match', 'Full match from Jan 8', val(money(calc.matchPer(S.pct) * 26) + '/yr'))
      : row('push', 'k401', 'piggy', 'loss', '401(k) match', S.pct + '% in · matched up to 5%', val(money(yr) + '/yr', 't-loss'));
    var gymRow = gym
      ? row('push', 'gym', 'gym', '', 'Gym stipend', 'Receipt sent · paid Jan 8', val('$50/mo'))
      : row('push', 'gym', 'gym', 'loss', 'Gym stipend', 'None claimed in 2026', val('$600/yr', 't-loss'));
    // The one action is the next thing unclaimed: the match, then the gym stipend.
    var act = !f ? primary('fix', '', 'Raise 401(k) to 5%', 'ben-fixbtn')
      : !gym ? primary('push', 'gym', 'Claim your gym stipend', 'ben-gymbtn') : '';
    return pageTop('benefits') + act +
      section('Not fully used',
        (f ? '' : k401) + (gym ? '' : gymRow) +
        row('push', 'eap', 'talk', '', 'Counseling (EAP)', '6 free sessions a year', val('6 left'))) +
      section('In use · ' + score() + ' of ' + D.scoreTotal,
        (f ? k401 : '') +
        row('push', 'hsa', 'heart', '', 'Health savings (HSA)', 'All in cash', val(money(D.hsa.balance))) +
        row('push', 'health', 'health', '', 'Health plan', 'Deductible · with an HSA', val('$2,000')) +
        row('push', 'commuter', 'bus', '', 'Commuter', 'Pre-tax transit and parking', val('$' + D.commuterPerPaycheck)) +
        (gym ? gymRow : '')) +
      section('Time off',
        row('push', 'timeoff', 'cal', S.ptoRequested ? 'accent' : 'loss', 'Paid time off',
          S.ptoRequested ? 'Requested · Dec 23 and Dec 28 to 31' : '<span class="t-loss">4.5 expire Dec 31</span>', val('9.5 days')));
  }

  /* =================================================================
     DETAIL screens (pushed on top of a tab, slide in from the right,
     back chevron top left). S.detail says which one is showing.
     ================================================================= */
  var DETAILS = {
    /** 401(k): the match so far vs the full match, each paycheck, plan rules, and the fix (or, after
        it, "Change my contribution"). */
    k401: function () {
      var f = S.fixed, p = S.pct;
      return '<section id="k401" aria-label="401(k) match">' + pageTop('k401') +
        (f ? secondary('contrib', '', 'Change my contribution', 'contribbtn') : primary('fix', '', 'Raise to 5%', 'k401-fixbtn')) +
        section('Each paycheck',
          srow('piggy', '', 'From you', p + '% of $2,000', money(calc.youPer(p))) +
          srow('building', f ? 'accent' : '', 'From Catawba Freight', 'Matches up to ' + MATCH.matchUpTo + '%', money(calc.matchPer(p)), f ? 't-accent' : '') +
          srow('bank', '', 'Take-home', 'Jan 8', money(calc.takeHome(p)))) +
        section('Plan',
          row('contrib', '', 'trend', '', 'Your contribution', 'Change it anytime', val(p + '%'), 'k401-pctrow') +
          srow('check', '', 'Match', 'Up to 5% of pay', MATCH.matchUpTo + '%') +
          row('explain', 'vesting', 'cal', '', 'Vesting', 'All yours after ' + MATCH.vestYears + ' years', val(D.vestedShare + '% vested')) +
          row('ask', 'Why should I put in 5%?', 'chat', '', 'Why 5%?', 'Ask the coach how the match works')) +
        '</section>';
    },
    /** Health savings account: balance history, cash vs invested, plan. Invested is plain white:
        not investing isn't money being lost, so no coral (T4). */
    hsa: function () {
      return '<section id="hsa" aria-label="Health savings">' + pageTop('hsa') +
        primary('hsainfo', '', 'How HSA investing works', 'hsa-infobtn') +
        section('Balance',
          srow('bank', '', 'Cash', '', money(D.hsa.balance)) +
          srow('trend', '', 'Invested', '', '$0')) +
        section('Plan',
          srow('building', '', 'Catawba Freight adds', 'Yours if you leave', money(D.hsa.employerAdds) + '/yr') +
          srow('health', '', 'Deductible', 'High-deductible plan', money(D.hsa.deductible)) +
          row('explain', 'hsa', 'info', '', 'What\'s an HSA?', 'How it works, in three lines')) +
        '</section>';
    },
    /** Time off: the balance as is or with the plan, the two-week calendar, the one action that
        finishes the job (request the days), and the plan. */
    timeoff: function () {
      var plan = pageRange('timeoff') === 'toplan', req = S.ptoRequested;
      return '<section id="timeoff" aria-label="Time off">' + pageTop('timeoff') +
        calHTML(plan) +
        '<div class="legend" id="to-cal-legend">' + calLegend(plan) + '</div>' +
        '<div id="to-action">' + toAction(plan) + '</div>' +
        '<div id="to-balance">' + toBalance(plan) + '</div>' +
        section('Plan',
          (req ? srow('check', 'accent', 'Request sent', 'Waiting on your manager', '<span class="pill pill--accent">Pending</span>') : '') +
          srow('sun', 'accent', 'Dec 23', 'Afternoon' + (req ? ' · requested' : ''), '0.5 day') +
          srow('sun', 'accent', 'Dec 28 to 31', 'Monday to Thursday' + (req ? ' · requested' : ''), '4 days') +
          srow('gift', '', 'Company holidays', 'Dec 24, 25 and Jan 1', '3') +
          row('ask', 'Can I afford a trip?', 'chat', '', 'Can I afford a trip?', 'Cost, PTO days and what to set aside'), 'to-plan') +
        '</section>';
    },
    /** Gym stipend: $600 a year with receipts, none claimed yet. Submit a receipt finishes the job. */
    gym: function () {
      var c = S.gymClaimed, r = D.gymSampleReceipt;
      return '<section id="gym" aria-label="Gym stipend">' +
        heroHTML('gym-', c
          ? { label: 'Gym stipend · 2027', num: '$600', change: 'In use · ' + money(r.amount) + ' comes with the Jan 8 paycheck', dir: 'up', tone: 'accent' }
          : { label: 'Gym stipend · 2027', num: '$600', change: 'Unclaimed · none claimed in 2026', dir: 'down', tone: 'loss' }) +
        (c ? secondary('receipt', '', 'Submit another receipt', 'gym-receiptbtn') : primary('receipt', '', 'Submit a receipt', 'gym-receiptbtn')) +
        section('How it works',
          srow('coin', '', 'Up to $50 a month', 'Paid back with your next paycheck', '$600/yr') +
          srow('doc', '', 'Send a receipt', 'A photo or a PDF, one a month', '') +
          srow('cal', '', 'Use it or lose it', 'Each month\'s $50 doesn\'t roll over', '')) +
        section('What counts',
          srow('gym', '', 'Gym or studio membership', '', '') +
          srow('users', '', 'Classes and coaching', 'Yoga, climbing, a running club', '') +
          srow('trend', '', 'Fitness apps', 'Paid subscriptions', '')) +
        (c ? section('Sent', srow('check', 'accent', r.what + ' · ' + r.date, 'Paid with your next paycheck', money(r.amount))) : '') +
        '</section>';
    },
    /** Counseling (EAP): 6 free sessions, private. Includes the 988 line for a crisis. */
    eap: function () {
      return '<section id="eap" aria-label="Counseling">' +
        heroHTML('eap-', { label: 'Counseling (EAP) · this year', num: unit(String(D.eapSessions), 'sessions'), change: 'Free · none used yet', dir: '', tone: '' }) +
        primary('eapbook', '', 'Call to book', 'eap-bookbtn') +
        section('How it works',
          srow('shield', '', 'Private', 'Catawba Freight isn\'t told who uses it', '') +
          srow('talk', '', 'A licensed counselor', 'By phone, video or in person', '') +
          srow('heart', '', 'For anything', 'Stress, money worries, grief, family', '')) +
        section('Right now',
          srow('talk', '', 'In crisis?', 'Call or text 988, any time', '988')) +
        secondary('ask', 'How does counseling (EAP) work?', 'Ask the coach') +
        '</section>';
    },
    /** Health plan: the deductible, what's covered, how the HSA fits. */
    health: function () {
      return '<section id="health" aria-label="Health plan">' +
        heroHTML('health-', { label: 'Deductible · 2027', num: money(D.hsa.deductible), change: 'High-deductible plan with an HSA', dir: '', tone: '' }) +
        section('Your plan',
          srow('health', '', 'Deductible', 'You pay this first for most care', money(D.hsa.deductible)) +
          srow('check', '', 'Preventive care', 'Yearly checkup and screenings', '$0') +
          srow('heart', '', 'Your HSA', 'Pays for care before taxes', money(D.hsa.balance)) +
          srow('cal', '', 'Switch plans', 'At open enrollment', '')) +
        section('Learn',
          row('explain', 'deductible', 'info', '', 'What\'s a deductible?', 'In three lines')) +
        secondary('ask', 'How does my health plan work?', 'Ask the coach') +
        '</section>';
    },
    /** Commuter benefit: pre-tax transit and parking. */
    commuter: function () {
      return '<section id="commuter" aria-label="Commuter">' +
        heroHTML('commuter-', { label: 'Commuter · each paycheck', num: money(D.commuterPerPaycheck), change: 'Set aside before taxes', dir: '', tone: '' }) +
        section('How it works',
          srow('bus', '', 'Covers', 'Transit passes and work parking', '') +
          srow('coin', '', 'Before taxes', 'Each dollar goes further', '') +
          srow('cal', '', 'Change it', 'Any month, if your commute changes', '')) +
        secondary('ask', 'How does my commuter benefit work?', 'Ask the coach') +
        '</section>';
    },
    /** Employer: full match by team, lowest first, each against the company's 63%. Small teams are combined. */
    team: function () {
      var co = CO_PCT[CO_PCT.length - 1], ts = teamStats();
      var lo = ts.real[0].pct, hi = ts.real.reduce(function (a, t) { return Math.max(a, t.pct); }, 0);
      return '<section id="team" aria-label="By team">' +
        heroHTML('team-', { label: 'Range across teams', num: lo + '% to ' + hi + '%', change: 'Company ' + co + '%', dir: '', tone: '' }) +
        section('Teams', ts.real.map(function (t) { return teamRow(t, co, true); }).join('') + (ts.other ? teamRow(ts.other, co, false) : '')) +
        '<p class="fine">Teams under ' + E.minGroup + ' people are combined into Other teams.</p>' +
        '<p class="fine">Notes go only to teams of ' + TEAM_NOTE_MIN + ' or more, so no one can be singled out.</p></section>';
    }
  };
  var TEAM_NOTE_MIN = 20;
  /** Teams with their full-match share, real teams lowest first, Other teams apart. */
  function teamStats() {
    var all = E.teams.map(function (t) { return { name: t.name, people: t.people, fullMatch: t.fullMatch, pct: Math.round(t.fullMatch / t.people * 100) }; });
    return { real: all.filter(function (t) { return t.name !== 'Other teams'; }).sort(function (a, b) { return a.pct - b.pct; }),
             other: all.filter(function (t) { return t.name === 'Other teams'; })[0] };
  }
  /** One team: a length bar out of 100% with a tick at the company's share, the gap in words. */
  function teamRow(t, co, tap) {
    var d = t.pct - co, sub = t.name === 'Other teams' ? '2 small teams, combined'
      : t.people + ' people · ' + (d < 0 ? (-d) + ' below company' : d > 0 ? d + ' above company' : 'same as company');
    var inner = '<span class="tile">' + I('users') + '</span>' +
      '<span class="row-text"><b>' + esc(t.name) + '</b><small>' + sub + '</small>' +
      '<span class="lbar lbar--tick" style="--tick:' + co + '%"><i style="width:' + t.pct + '%"></i></span></span>' +
      '<span class="row-end"><span class="amt">' + t.pct + '%</span>' + '<span class="chev' + (tap ? '' : ' chev--blank') + '">' + (tap ? I('chev') : '') + '</span></span>';
    return tap ? '<button type="button" class="row row--bar" data-act="team" data-arg="' + esc(t.name) + '">' + inner + '</button>'
      : '<div class="row row--static row--bar">' + inner + '</div>';
  }
  /** Time off's one action: See a plan (As is), Request the days (With plan), nothing once sent. */
  function toAction(plan) {
    if (S.ptoRequested) return '';
    return plan ? primary('ptoreq', '', 'Request Dec 23 and Dec 28 to 31', 'to-reqbtn') : primary('srange', 'toplan', 'See a plan', 'to-planbtn');
  }
  /** Time off's Balance rows, following the chip: 4.5 expire (coral) or 4.5 planned (lavender). */
  function toBalance(plan) {
    var p = plan || S.ptoRequested;
    return section('Balance',
      srow('cal', '', 'Days left', '', '9.5') +
      srow('repeat', '', 'Carry over', 'Up to 5 by policy', '5') +
      (p ? srow('cal', '', 'Expire Dec 31', '', '0') + srow('sun', 'accent', 'Planned', S.ptoRequested ? 'Requested · waiting on your manager' : 'Dec 23 and Dec 28 to 31', '4.5', 't-accent')
         : srow('cal', 'loss', 'Expire Dec 31', '', '4.5', 't-loss')));
  }
  var DETAIL_PARENT = { hsa: 'benefits', k401: 'benefits', timeoff: 'benefits', gym: 'benefits', eap: 'benefits', health: 'benefits', commuter: 'benefits', team: 'employer' };
  var DETAIL_TITLE = { hsa: 'Health savings', k401: '401(k) match', timeoff: 'Time off', gym: 'Gym stipend', eap: 'Counseling', health: 'Health plan', commuter: 'Commuter', team: 'By team' };
  /** A pushed screen: back chevron with the parent's name, the page title centered, then the detail. */
  function vDetail() {
    var parent = DETAIL_PARENT[S.detail];
    var label = { home: 'Home', benefits: 'Benefits', budget: 'Budget', employer: 'Overview' }[parent] || 'Back';
    // The nav bar stays pinned; once the hero number scrolls under it, it shows small under the title (syncPeek).
    return '<div class="navbar"><button type="button" class="back" data-act="back" id="backbtn" aria-label="Back to ' + label + '">' + I('back') + '<span>' + label + '</span></button>' +
      '<div class="nav-center"><h1 class="nav-title">' + DETAIL_TITLE[S.detail] + '</h1><span class="nav-peek" aria-hidden="true"></span></div></div>' +
      DETAILS[S.detail]();
  }

  /** Dec 21 to Jan 3 calendar: holidays outlined. With plan: PTO filled, the half day half-filled.
      As is: no PTO, and Dec 31 (when 4.5 days expire) ringed in coral. setDaysPlan() toggles .cal--plan. */
  function calHTML(plan) {
    var h = '<div class="cal' + (plan ? ' cal--plan' : '') + '" id="to-cal" role="img" aria-label="Dec 21 to Jan 3. Planned PTO: the afternoon of Dec 23 and Dec 28 to 31. Holidays Dec 24, Dec 25 and Jan 1. Unused days over 5 expire Dec 31.">';
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(function (d) { h += '<span class="cal-d">' + d + '</span>'; });
    [[21, ''], [22, ''], [23, 'half'], [24, 'hol'], [25, 'hol'], [26, 'we'], [27, 'we'], [28, 'pto'], [29, 'pto'], [30, 'pto'], [31, 'pto exp'], [1, 'hol'], [2, 'we'], [3, 'we']]
      .forEach(function (d) { h += '<span class="cal-c ' + d[1] + '"><span>' + d[0] + '</span></span>'; });
    return h + '</div>';
  }

  /* =================================================================
     BUDGET (spending vs take-home, unused subscriptions, accounts)
     ================================================================= */
  var SPEND_ICON = ['home', 'cart', 'dining', 'fuel', 'repeat', 'dots'];
  /** Spending by category for the chip's month (Dec so far, or all of Nov). Same bar scale for both. */
  function spendRows(rk) {
    var nov = rk === 'budnov', max = D.spending[0][1];
    return D.spending.map(function (c, i) {
      var v = nov ? D.spendingNov[i] : c[1];
      return barRow(SPEND_ICON[i], c[2] ? 'loss' : '', c[0], v / max, money(v), c[2] ? 't-loss' : '');
    }).join('');
  }
  function vBudget() {
    if (!S.bankLinked) return budgetEmpty();
    var a = D.accounts, rk = pageRange('budget'), left = calc.leftMonth(S.pct), perDay = Math.round(left / D.daysLeftInMonth);
    var accts = [['Checking', a.checking, 'bank'], ['Savings', a.savings, 'piggy'], ['Brokerage', a.brokerage, 'trend'], ['Credit card', -a.card, 'card'], ['HSA', D.hsa.balance, 'heart']];
    var subs = D.subs.map(function (x, i) {
      return S.subsDone[i] ? '' : row('sub', String(i), 'repeat', 'loss', esc(x[0]), esc(x[2]), val(money(x[1]) + '/mo', 't-loss'));
    }).join('');
    return pageTop('budget') +
      (S.fixed ? secondary('ask', 'What changed in my take-home?', 'What changed in my take-home?', 'bud-changebtn')
               : primary('ask', 'Can I afford to put 5% into my 401(k)?', 'Can I afford 5%?')) +
      section('Until payday',
        srow('bank', '', 'First 2027 paycheck', 'Fri, Jan 8 · take-home', money(calc.takeHome(S.pct))) +
        srow('cal', '', 'Room until Dec 31', money(left) + ' over ' + D.daysLeftInMonth + ' days', 'About ' + money(perDay) + '/day'), 'bud-payday') +
      section('Spending', spendRows(rk), 'bud-spend') +
      section('Subscriptions you don\'t use',
        subs || srow('check', '', 'Nothing unused right now', 'Perkwise flags a subscription you stop using', ''), 'subs') +
      section('Accounts',
        accts.map(function (x) { return srow(x[2], '', x[0], '', money(x[1])); }).join(''));
  }
  /** Budget with no bank linked (v3 empty state): what linking does, and the one way back. */
  function budgetEmpty() {
    return '<section class="hero" aria-live="off"><p class="hero-label">Budget</p><h1 class="empty-title">Link a bank to see spending</h1>' +
      '<p class="empty-body">Perkwise reads balances and spending, read-only, to answer "Can I afford it?" with your real numbers. It\'s optional, and you can unlink anytime.</p></section>' +
      primary('link', '', 'Link a bank', 'bud-linkbtn') +
      section('Accounts', srow('heart', '', 'HSA', 'From Catawba Freight\'s plan', money(D.hsa.balance)));
  }

  /* =================================================================
     COACH (chat). The composer lives outside #screen so it stays put.
     Each answer leads with its key figure in large type (fig).
     ================================================================= */
  /** v3 pass 2 (P10): the suggestions follow the state, so nothing offers "put in 5%" after the fix. */
  function coachChips() { return S.fixed ? D.chipsAfter : D.chips; }
  var CHIP_ICON = { 'Why should I put in 5%?': 'piggy', 'Can I afford a $25,000 car?': 'car', 'Can I afford a 4-night trip to Denver in March?': 'trip',
    'Can I afford to put 5% into my 401(k)?': 'bank', 'What changed in my take-home?': 'bank', 'How should I use my PTO?': 'cal' };
  function vCoach() {
    var h = '<section class="hero hero--coach"><p class="hero-label">Coach</p><h1 class="coach-title">Ask about your money</h1>' +
      (S.msgs.length ? '' : '<p class="coach-sub">Uses your pay, your plan and your accounts.</p>') + '</section>' +
      '<div class="chat" id="chat">';
    if (!S.msgs.length) {
      // P9: the suggestions look like every other list (icon tile, title, chevron).
      h += '<div class="starter"><h3 class="section-title">Try asking</h3><div class="starter-list">' +
        coachChips().map(function (q) { return '<button type="button" class="starter-chip" data-act="chip" data-arg="' + esc(q) + '"><span class="tile" aria-hidden="true">' + I(CHIP_ICON[q] || 'chat') + '</span><span class="starter-q">' + esc(q) + '</span><span class="chev">' + I('chev') + '</span></button>'; }).join('') +
        '</div></div>';
    }
    S.msgs.forEach(function (m) { h += msgHTML(m); });
    return h + '</div>';
  }
  function msgHTML(m) {
    if (m.role === 'me') return '<div class="msg me">' + esc(m.text) + '</div>';
    // A3: while an answer streams in it's aria-busy, so a screen reader reads it once, when done.
    return '<div class="msg ai" data-mid="' + m.id + '" aria-live="polite"' + (m.done ? '' : ' aria-busy="true"') + '>' + aiInner(m) + '</div>';
  }
  /** The answer's key figure: big number, unit, muted subline, a thin length bar. */
  function figHTML(f) {
    return '<div class="fig' + (f.tone ? ' fig--' + f.tone : '') + '"><div class="fig-num">' + esc(f.v) + (f.unit ? '<span class="unit"> ' + esc(f.unit) + '</span>' : '') + '</div>' +
      (f.sub ? '<div class="fig-sub">' + esc(f.sub) + '</div>' : '') +
      (f.bar ? '<span class="lbar' + (f.tone === 'loss' ? ' lbar--loss' : f.tone === 'accent' ? ' lbar--accent' : '') + '" aria-hidden="true"><i style="width:' + Math.max(2, Math.min(100, f.bar[0] / f.bar[1] * 100)).toFixed(1) + '%"></i></span>' : '') +
      '</div>';
  }
  /** The visible part of a coach answer: figure, the words streamed so far, then Based on / Assumes. */
  function aiInner(m) {
    if (m.typing) return '<span class="typing" role="status" aria-label="Coach is typing"><i></i><i></i><i></i></span>';
    var cur = -1, html = m.ans && m.ans.fig ? figHTML(m.ans.fig) : '';
    for (var i = 0; i < m.shown && i < m.tokens.length; i++) {
      var t = m.tokens[i];
      if (t.p !== cur) { if (cur !== -1) html += '</p>'; html += '<p>'; cur = t.p; } else html += ' ';
      html += (t.b ? '<strong>' + esc(t.w) + '</strong>' : esc(t.w)) + (t.t ? esc(t.t) : '');
    }
    if (cur !== -1) html += '</p>';
    if (m.done && m.ans) {
      var meta = '';
      if (m.ans.src) meta += '<div class="meta-row"><span>Based on</span><b>' + esc(m.ans.src) + '</b></div>';
      if (m.ans.assume && m.ans.assume.length) meta += '<div class="meta-row"><span>Assumes</span><b>' + esc(m.ans.assume.join('; ')) + '</b></div>';
      if (meta) html += '<div class="meta">' + meta + '</div>';
      // v3: a typed answer can end with one next step (open the contribution sheet, submit a receipt...).
      var c = m.ans.cta;
      if (c) html += '<div class="msg-cta"><button type="button" class="btn btn-secondary btn--sm" data-act="' + esc(c.act) + '"' + (c.arg ? ' data-arg="' + esc(c.arg) + '"' : '') + '>' + esc(c.label) + '</button></div>';
    }
    return html;
  }
  /** Follow-up chips above the composer: the starter questions not asked yet. */
  function drawQChips() {
    var el = $('#qchips'); if (!el) return;
    if (!S.msgs.length) { el.innerHTML = ''; return; }
    // After a crisis answer, no money suggestions under it: the moment isn't about money.
    var lastAi = S.msgs.filter(function (m) { return m.role === 'ai'; }).pop();
    if (lastAi && lastAi.ans && lastAi.ans.crisis) { el.innerHTML = ''; return; }
    var asked = S.msgs.filter(function (m) { return m.role === 'me'; }).map(function (m) { return m.text; });
    var list = coachChips(), left = list.filter(function (q) { return asked.indexOf(q) < 0; });
    if (!left.length) left = list.slice();
    el.innerHTML = left.map(function (q) { return '<button type="button" class="qchip" data-act="chip" data-arg="' + esc(q) + '">' + esc(q) + '</button>'; }).join('');
  }
  /** Repaint one streaming message in place, keeping the question in view. */
  function paint(m) {
    var el = document.querySelector('[data-mid="' + m.id + '"]'); if (!el) return;
    var scr = $('#screen'), near = scr.scrollHeight - scr.scrollTop - scr.clientHeight < 120;
    el.innerHTML = aiInner(m);
    if (m.done) el.removeAttribute('aria-busy'); else el.setAttribute('aria-busy', 'true');
    if (near) {
      var target = scr.scrollHeight, q = el.previousElementSibling;
      if (q && q.classList.contains('me')) {
        var qt = q.getBoundingClientRect().top - scr.getBoundingClientRect().top + scr.scrollTop - 8;
        target = qt > scr.scrollTop ? Math.min(target, qt) : scr.scrollTop;
      }
      scr.scrollTop = target;
    }
  }

  /**
   * Ask the coach. fromChip = true for the suggestion chips and
   * buttons (always scripted). Typed questions are scripted too.
   */
  async function ask(q, fromChip) {
    q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 280);
    if (!q || S.busy) return;
    var g = gen;
    var changed = S.tab !== 'coach' || S.view !== 'me' || !!S.detail;
    S.tab = 'coach'; S.view = 'me'; S.unread = false; S.detail = null;
    S.msgs.push({ role: 'me', text: q });
    var m = { role: 'ai', id: 'm' + (++seq), typing: true, tokens: [], shown: 0, done: false };
    S.msgs.push(m); S.busy = true; render(changed);
    var ans = PW.coach.answer(q, { fixed: S.fixed, pct: S.pct });

    // Crisis language never goes to the live model: the scripted, supportive answer (988, 911) runs.
    var usedLive = false;
    if (!fromChip && PW.coach.live.available() && !PW.coach.isCrisis(q)) {
      try {
        var hist = [];
        S.msgs.forEach(function (x) {
          if (x === m || x === S.msgs[S.msgs.length - 2]) return;
          if (x.role === 'me') hist.push({ role: 'user', content: x.text });
          else if (x.tokens && x.tokens.length) hist.push({ role: 'assistant', content: x.tokens.map(function (t) { return t.w + (t.t || ''); }).join(' ') });
        });
        var txt = await PW.coach.live.answer(q, hist, function (partial) {
          if (g !== gen) return;
          m.typing = false; m.tokens = PW.coach.tokenize(partial.split(/\n\s*\n/)); m.shown = m.tokens.length; paint(m);
        });
        if (g !== gen) return;
        m.typing = false; m.tokens = PW.coach.tokenize(txt.split(/\n\s*\n/)); m.shown = m.tokens.length;
        m.ans = { p: [], src: 'Your pay, plan and linked accounts' };
        usedLive = true;
      } catch (e) { usedLive = false; }
      if (g !== gen) return;
    }
    if (!usedLive) {
      await wait(reduced() ? 120 : 600);
      if (g !== gen) return;
      m.typing = false; m.ans = ans; m.tokens = PW.coach.tokenize(ans.p);
      if (reduced()) { m.shown = m.tokens.length; paint(m); }
      else {
        for (var i = 0; i < m.tokens.length; i++) {
          m.shown = i + 1; paint(m);
          var w = m.tokens[i].w + (m.tokens[i].t || '');
          await wait(/[.!?:]$/.test(w) ? 70 : 16);
          if (g !== gen) return;
        }
      }
    }
    m.done = true; S.busy = false; paint(m);
    var sb = $('#send'); if (sb) sb.disabled = false;
    if (S.tab === 'coach' && S.view === 'me' && !S.detail) drawQChips();
    else { S.unread = true; drawTabs(); }
  }

  /* =================================================================
     EMPLOYER home (company totals: percents, counts "of 212", dollars)
     ================================================================= */
  function vEmployer() {
    var last = E.optInCount.length - 1, opt = E.optInCount[last], fm = E.fullMatchCount, fl = fm.length - 1;
    var low = E.teams.slice().sort(function (a, b) { return a.fullMatch / a.people - b.fullMatch / b.people; })[0];
    return '<div class="co-top">' + pageTop('employer') + '<p class="sample-tag" id="co-sample">Sample data</p></div>' +
      section('This year',
        srow('users', '', 'Using Perkwise', opt + ' of ' + E.eligible + ' · ' + (opt - E.optInCount[last - 1]) + ' more this month', E.optIn + '%') +
        srow('piggy', '', '401(k) participation', E.participation.count + ' of ' + E.eligible + ' · was ' + E.participation.before + '% in April', E.participation.now + '%') +
        srow('trend', '', 'Average 401(k) contribution', 'Was ' + E.avgDeferral.before + '% in April', E.avgDeferral.now + '%') +
        srow('heart', 'accent', 'Added to HSAs', 'Pre-tax, this year', '+' + money(E.addedHSA), 't-accent') +
        srow('building', '', 'Est. payroll tax saved', '7.65% of the added HSA money', money(calc.taxSaved()))) +
      section('Teams',
        row('push', 'team', 'teams', '', 'By team', 'Lowest: ' + low.name + ' at ' + Math.round(low.fullMatch / low.people * 100) + '%', '', 'teamrow')) +
      section('December',
        srow('check', 'accent', (fm[fl] - fm[fl - 1]) + ' more reached the full match', fm[fl - 1] + ' \u2192 ' + fm[fl] + ' since November', '+' + (fm[fl] - fm[fl - 1]), 't-accent') +
        row('remind', 'app', 'send', '', (E.eligible - opt) + ' haven\'t turned on Perkwise', 'Send a reminder to the whole team', '', 'remindrow') +
        row('remind', 'pto', 'cal', '', 'PTO expiring Dec 31', 'Across the company', val(E.ptoExpiringDays + ' days'), 'ptoremindrow'), '', 'Updated ' + E.updated) +
      section('Benefits in use',
        E.use.map(function (u) {
          return barRow(u[0] === 'PTO used this year' ? 'cal' : u[0] === 'Gym stipend claimed' ? 'gym' : 'heart', '', u[0], u[2] / 100, u[2] + '%', '',
            (u[1] != null ? u[1] + ' of ' + E.eligible + ' · ' : '') + u[3]);
        }).join(''), 'co-use') +
      primary('report', '', 'Share report', 'sharebtn') +
      '<p class="fine">Payroll tax saved is estimated at 7.65% of added pre-tax HSA money. 401(k) money is still subject to FICA.</p>' +
      '<p class="fine">Benefits in use comes from payroll and the plan only, never from coach questions or counseling use.</p>';
  }

  /* =================================================================
     RENDER
     ================================================================= */
  var TABS = [['home', 'Home', 'home'], ['benefits', 'Benefits', 'gift'], ['budget', 'Budget', 'chart'], ['coach', 'Coach', 'chat']];
  function drawTabs() {
    $('#tabs').innerHTML = TABS.map(function (t) {
      var on = S.tab === t[0] && S.view === 'me';
      var dot = on || (t[0] === 'coach' && S.unread);
      return '<button type="button" role="tab" id="tab-' + t[0] + '" data-act="tab" data-arg="' + t[0] + '" aria-selected="' + on + '"' +
        (t[0] === 'coach' && S.unread ? ' aria-label="Coach, new answer"' : '') + '>' +
        '<span class="tab-dot' + (dot ? ' on' : '') + '"></span>' + I(t[2]) + '<span class="tab-label">' + t[1] + '</span></button>';
    }).join('');
  }

  /** Redraw the current screen. anim: true = fade-and-rise (tab switch),
      'push' = slide in from the right over the old screen (which slides 30% left and dims),
      'pop' = the reverse (see navLayer). */
  function render(anim) {
    if (chart) { chart.destroy(); chart = null; }
    var scr = $('#screen'), app = $('#app');
    var co = S.view === 'co';
    var det = S.detail && DETAILS[S.detail] && ((DETAIL_PARENT[S.detail] === 'employer') === co);
    if (S.detail && !det) S.detail = null;
    var nav = (anim === 'push' || anim === 'pop') && !reduced() ? navLayer(anim) : null;
    var html = det ? vDetail() : co ? vEmployer() : ({ home: vHome, benefits: vBenefits, budget: vBudget, coach: vCoach })[S.tab]();
    var cls = nav ? '' : anim ? ' anim' : '';
    scr.innerHTML = '<div class="view view--' + (det ? 'detail' : co ? 'employer' : S.tab) + cls + '">' + html + '</div>';
    // A pushed screen has its own pinned nav bar, so the app header steps aside (like a native push).
    app.classList.toggle('is-detail', !!det);
    drawTabs();
    $('#bell-dot').classList.toggle('on', !S.notifSeen);
    $('#tabs').hidden = co; $('#homebar').classList.toggle('no-tabs', co);
    $('#v-me').setAttribute('aria-pressed', String(!co));
    $('#v-co').setAttribute('aria-pressed', String(co));
    $('#more .me-avatar').textContent = co ? 'CF' : 'JR';
    app.classList.toggle('is-employer', co);
    var inCoach = !co && !det && S.tab === 'coach';
    $('#composer').hidden = !inCoach;
    if (inCoach) { drawQChips(); scr.scrollTop = scr.scrollHeight; syncSend(); }
    $('#send').disabled = S.busy;
    if (!co && !det && S.tab === 'home') mountHomeChart(anim);
    else { var pk = currentPage(); if (pk) mountPage(pk, anim); }
    if (nav) nav.play();
    syncPeek(true);
  }

  /* ---------- Push and pop (native-style) ----------
     Before the new screen is drawn, a copy of what's on screen now (the header too, if it's
     showing) goes into a layer on top of the app. Push: the copy slides 30% left and dims while
     the new screen slides in over it from the right. Pop: the copy slides off to the right while
     the screen underneath comes back from 30% left. The copy has no ids or taps, and goes away
     after 340 ms. Off with reduced motion. */
  var NAV_MS = 340, navT = 0, parentSnap = null;
  /** A lifeless copy of a node: no ids (except inside chart SVGs, which keep their own clip ids), no taps. */
  function deadCopy(node) {
    var c = node.cloneNode(true);
    [c].concat([].slice.call(c.querySelectorAll('*'))).forEach(function (e) {
      if (e.id && !(e.closest && e.closest('svg'))) e.removeAttribute('id');
      e.removeAttribute('data-act'); e.removeAttribute('tabindex'); if (e.tagName === 'BUTTON') e.disabled = true;
    });
    c.setAttribute('aria-hidden', 'true'); try { c.inert = true; } catch (x) { /* old browser */ }
    return c;
  }
  /** The copy of the current header + screen, placed exactly over them. */
  function snapLayer() {
    var scr = $('#screen'), app = $('#app'), top = $('.top'), v = scr.firstElementChild; if (!v) return null;
    var withTop = !app.classList.contains('is-detail');
    var y0 = withTop ? top.offsetTop : scr.offsetTop;
    var layer = document.createElement('div'); layer.className = 'nav-layer';
    layer.style.top = y0 + 'px'; layer.style.height = (scr.offsetTop + scr.clientHeight - y0) + 'px';
    layer.setAttribute('aria-hidden', 'true');
    if (withTop) layer.appendChild(deadCopy(top));
    var pane = document.createElement('div'); pane.className = 'nav-pane'; pane.style.height = scr.clientHeight + 'px';
    var vc = deadCopy(v); vc.classList.remove('anim', 'push', 'pop'); vc.style.transform = 'translateY(' + (-scr.scrollTop) + 'px)';
    pane.appendChild(vc); layer.appendChild(pane);
    return layer;
  }
  function navLayer(kind) {
    clearTimeout(navT); finishNav();
    var app = $('#app'), layer = snapLayer(); if (!layer) return null;
    if (kind === 'push') parentSnap = layer.cloneNode(true);      // what an edge swipe back reveals
    layer.classList.add('nav-layer--' + kind);
    app.insertBefore(layer, $('#composer'));
    return { play: function () {
      app.classList.add('nav-' + kind);
      navT = setTimeout(finishNav, NAV_MS + 20);
    } };
  }
  function finishNav() {
    var app = $('#app'); app.classList.remove('nav-push', 'nav-pop');
    document.querySelectorAll('.nav-layer').forEach(function (l) { l.remove(); });
  }

  /* ---------- Collapsing header ----------
     Once a screen's big number scrolls under the header, the header shows it small: in place
     of the logo on a tab, under the title in a pushed screen's nav bar. A hairline appears under
     the bar once anything has scrolled under it. */
  var peekOn = false;
  function syncPeek(force) {
    var scr = $('#screen'), app = $('#app'), det = app.classList.contains('is-detail');
    var num = scr.querySelector('.hero-num'), bar = det ? scr.querySelector('.navbar') : null;
    var edge = bar ? bar.getBoundingClientRect().bottom : scr.getBoundingClientRect().top;
    var on = !!num && !S.flipPending && num.getBoundingClientRect().bottom < edge + 2;
    $('.top').classList.toggle('is-scrolled', !det && scr.scrollTop > 2);
    if (bar) bar.classList.toggle('is-scrolled', scr.scrollTop > 2);
    if (on === peekOn && !force) return;
    peekOn = on;
    var peek = det ? scr.querySelector('.nav-peek') : $('#peek');
    if (!det) app.classList.toggle('is-peek', on);
    if (bar) bar.classList.toggle('is-peek', on);
    if (peek && num) {
      peek.textContent = num.textContent.replace(/\s+/g, ' ').trim();
      peek.classList.toggle('t-loss', num.classList.contains('t-loss'));
      peek.classList.toggle('t-accent', num.classList.contains('t-accent'));
    }
  }
  $('#screen').addEventListener('scroll', function () { syncPeek(false); }, { passive: true });
  /** Tapping the number in the header scrolls back to the top. */
  $('#peek').addEventListener('click', function () { var scr = $('#screen'); scr.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }); });

  function go(tab) {
    var scr = $('#screen');
    var changed = S.tab !== tab || S.view !== 'me' || !!S.detail;
    if (S.detail && S.tab === tab && S.view === 'me') { back(); return; }   // tapping the current tab pops to its root
    if (!changed) { if (tab !== 'coach') scr.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }); return; }   // and again scrolls to the top
    if (S.view === 'me' && !S.detail && S.tab !== 'coach') S.scrolls[S.tab] = scr.scrollTop;   // each tab keeps its place
    S.tab = tab; S.view = 'me'; S.detail = null;
    if (tab === 'coach') S.unread = false;
    render(true);
    if (tab !== 'coach') { scr.scrollTop = S.scrolls[tab] || 0; syncPeek(true); }
  }
  var rootScroll = 0;
  /** Push a detail screen on top of its parent, sliding in from the right. */
  function push(id) {
    if (!DETAILS[id]) return;
    var scr = $('#screen'), parent = DETAIL_PARENT[id];
    rootScroll = S.detail ? 0 : scr.scrollTop;
    var fromParent = !S.detail && ((parent === 'employer') ? S.view === 'co' : (S.view === 'me' && S.tab === parent));
    if (parent === 'employer') { if (S.view !== 'co') rootScroll = 0; S.view = 'co'; }
    else { if (S.tab !== parent || S.view !== 'me') rootScroll = 0; S.tab = parent; S.view = 'me'; }
    S.detail = id;
    render('push'); scr.scrollTop = 0; syncPeek(true);
    if (!fromParent) parentSnap = null;         // an edge swipe would reveal a screen that isn't the parent
  }
  /** Back chevron: return to the screen underneath, where it was scrolled. */
  function back(noAnim) {
    if (!S.detail) return;
    S.detail = null; render(noAnim ? false : 'pop');
    $('#screen').scrollTop = rootScroll; syncPeek(true);
  }

  /* ---------- Swipe back from the left edge (pushed screens, touch) ----------
     Start within 24 px of the left edge (not on a chart) and drag right: the screen follows the finger and the
     parent shows underneath (the copy taken at push). Let go past a third of the width, or with
     a quick flick, and it goes back; otherwise it settles where it was. */
  (function () {
    var st = null;
    function screenEl() { return $('#screen'); }
    function under() { return document.querySelector('.nav-under'); }
    document.addEventListener('touchstart', function (e) {
      if (!S.detail || reduced() || e.touches.length !== 1 || $('#sheet').classList.contains('on')) return;
      var scr = screenEl(), r = scr.getBoundingClientRect(), t = e.touches[0];
      if (t.clientX - r.left > 24 || t.clientY < r.top || t.clientY > r.bottom) return;
      if (e.target.closest && e.target.closest('.chart--scrub,.alloc')) return;   // a chart's own drag wins (it scrubs from its first point)
      st = { x: t.clientX, y: t.clientY, dx: 0, t: performance.now(), v: 0, on: false, w: r.width, z: r.width / (scr.offsetWidth || r.width) };
    }, { capture: true, passive: true });
    // An edge touch never starts a chart scrub underneath it.
    document.addEventListener('pointerdown', function (e) {
      if (!st || e.pointerType !== 'touch') return;
      e.stopPropagation();
    }, true);
    document.addEventListener('touchmove', function (e) {
      if (!st) return;
      var t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y, now = performance.now();
      if (!st.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = null; return; }   // it's a scroll
        if (dx < 8) return;
        st.on = true; startDrag();
      }
      e.preventDefault();
      st.v = (dx - st.dx) / Math.max(1, now - st.t); st.dx = Math.max(0, dx); st.t = now;
      drawDrag(st.dx / st.z);
    }, { capture: true, passive: false });
    function end() {
      if (!st) return;
      var s = st; st = null; if (!s.on) return;
      var go = s.dx > s.w / 3 || s.v > 0.5;
      var scr = screenEl(), u = under(), w = scr.offsetWidth;
      $('#app').classList.add('nav-settle');
      if (go) { scr.style.transform = 'translateX(' + w + 'px)'; if (u) { u.style.transform = 'none'; u.style.filter = 'none'; } }
      else { scr.style.transform = ''; if (u) { u.style.transform = 'translateX(-30%)'; u.style.filter = 'brightness(.55)'; } }
      setTimeout(function () {
        $('#app').classList.remove('nav-settle', 'nav-drag');
        scr.style.transform = ''; if (u) u.remove();
        if (go) back(true);
      }, 220);
    }
    document.addEventListener('touchend', end, true);
    document.addEventListener('touchcancel', end, true);
    function startDrag() {
      var app = $('#app'); finishNav();
      app.classList.add('nav-drag');
      if (parentSnap) { var u = parentSnap.cloneNode(true); u.className = 'nav-layer nav-under'; app.insertBefore(u, $('#screen')); }
    }
    function drawDrag(dx) {
      var scr = screenEl(), u = under(), k = Math.min(1, dx / (scr.offsetWidth || 1));
      scr.style.transform = 'translateX(' + dx + 'px)';
      if (u) { u.style.transform = 'translateX(' + (-30 + 30 * k) + '%)'; u.style.filter = 'brightness(' + (0.55 + 0.45 * k).toFixed(3) + ')'; }
    }
  })();
  /** Jump to a place: a detail screen (hsa, timeoff, k401) or a section (subs on Budget). */
  function gotoSection(id) {
    if (DETAILS[id]) { push(id); return; }
    if (id === 'report') { reportSheet(); return; }
    if (id === 'remindpto') { remindSheet('pto'); return; }
    go(id === 'subs' ? 'budget' : 'benefits');
    var el = document.getElementById(id), scr = $('#screen');
    if (el) {
      var top = el.getBoundingClientRect().top - scr.getBoundingClientRect().top + scr.scrollTop - 12;
      scr.scrollTo({ top: top, behavior: reduced() ? 'auto' : 'smooth' });
    }
  }

  /* =================================================================
     SHEETS
     ================================================================= */
  var lastFocus = null;
  /* A4: while a sheet is open, everything behind it is inert (no tabbing or reading behind the sheet). */
  var BEHIND = ['.top', '#screen', '#composer', '#tabs', '#homebar'];
  function setBehind(on) { BEHIND.forEach(function (q) { var e = $(q); if (e) { try { e.inert = on; } catch (x) { /* old browser */ } } }); }
  /** Open a sheet. If one is already open, the new content replaces it in place (a cross-fade, like a
      native sheet pushing a page). back = the act that returns to the page before it (shows a back chevron). */
  var sheetInPlace = false;   // true while a sheet redraws itself (stepper, picked receipt): no fade, no focus move
  function openSheet(html, back) {
    var sh = $('#sheet'), was = sh.classList.contains('on'), quiet = was && sheetInPlace;
    if (!was) lastFocus = document.activeElement;
    var panel = $('#panel'), y = panel.scrollTop;
    panel.innerHTML = '<div class="grab" aria-hidden="true"><i></i></div><div class="panel-body' + (was && !quiet ? ' xfade' : '') + '">' +
      (back ? '<button type="button" class="sheet-back" data-act="' + back + '" aria-label="Back">' + I('back') + '<span>Back</span></button>' : '') + html + '</div>';
    panel.style.transform = ''; panel.scrollTop = quiet ? y : 0;
    sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false');
    $('#app').classList.add('sheet-open'); setBehind(true);
    if (quiet) return;
    var b = panel.querySelector('.btn-primary:not(:disabled)') || panel.querySelector('.btn'); if (b) setTimeout(function () { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
  }
  /** Redraw the open sheet with fn() in place (no fade, focus and scroll stay). */
  function inPlace(fn) { sheetInPlace = true; try { fn(); } finally { sheetInPlace = false; } }
  function closeSheet() {
    var sh = $('#sheet'); if (!sh.classList.contains('on')) return;
    sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true');
    $('#app').classList.remove('sheet-open'); setBehind(false);
    $('#panel').style.transform = '';
    S.draftPct = null; S.receipt = false;
    if (S.pendingRender) {
      // The fix just finished: go Home and play the flip.
      S.pendingRender = false; S.flipPending = true;
      S.tab = 'home'; S.view = 'me'; S.detail = null;
      render(false); $('#screen').scrollTop = 0;
    }
    // Focus goes back to whatever opened the sheet (no ring after a tap; :focus-visible handles keyboards).
    if (lastFocus && document.body.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  /** Re-draw the current screen in place after a sheet changed something (keeps the scroll). */
  function refresh() { var scr = $('#screen'), y = scr.scrollTop; render(false); scr.scrollTop = y; syncPeek(true); }
  /** Something Jordan did, for the notifications list ("Time off request sent"). */
  function addEvent(id, icon, title, sub, arg) {
    S.events = S.events.filter(function (e) { return e.id !== id; });
    S.events.unshift({ id: id, icon: icon, tone: 'accent', title: title, sub: sub, when: 'Now', arg: arg });
  }
  /** A small "Sending..." spinner on a sheet's primary button, then fn. Stops if Start over happens. */
  function sending(btn, label, ms, fn) {
    if (!btn || btn.disabled) return;
    var g = gen; buzz(12);
    btn.disabled = true; btn.classList.add('busy'); btn.innerHTML = '<span class="spin" aria-hidden="true"></span>' + label;
    wait(reduced() ? 120 : ms).then(function () { if (g === gen) fn(); });
  }

  /** "Raise your 401(k) to 5%?" (the ad shows it). Numbers follow the percent, so at 3% it reads:
      $60 → $100 each paycheck, about $34 less, +$40 a paycheck, +$1,040 a year (in 2027). */
  function fixSheet() {
    var p = S.pct, full = MATCH.matchUpTo, per = calc.missingPer(p);
    openSheet('<h2 class="sheet-title" id="sheet-title">Raise your 401(k) to 5%?</h2><p class="lead">That\'s what it takes to get Catawba Freight\'s full match.</p>' +
      '<p class="cmp-cap">Each paycheck</p>' +
      '<div class="cmp"><div class="cmp-box"><span class="k">Now</span><span class="pct">' + p + '%</span><small>' + money(calc.youPer(p)) + ' from you<br>' + money(calc.matchPer(p)) + ' match</small></div>' +
      '<span class="cmp-arrow">' + I('arrow') + '</span>' +
      '<div class="cmp-box cmp-box--new"><span class="k">New</span><span class="pct">5%</span><small>' + money(calc.youPer(full)) + ' from you<br>' + money(calc.matchPer(full)) + ' match</small></div></div>' +
      '<div class="facts">' +
        '<div><span>Your take-home</span><b>About ' + money(calc.takeHome(p) - calc.takeHome(full)) + ' less a paycheck</b></div>' +
        '<div><span>From Catawba Freight</span><b class="t-accent">+' + money(per) + ' a paycheck</b></div>' +
        '<div><span>In 2027</span><b class="t-accent">+' + money(per * 26) + ' a year</b></div>' +
        '<div><span>Starts</span><b>Next payroll, Jan 8</b></div>' +
      '</div>' +
      '<div class="stack"><button type="button" class="btn btn-primary" data-act="confirm" id="confirmbtn">Yes, change it in payroll</button>' +
      '<p class="okline">You can change it back anytime.</p>' +
      '<button type="button" class="btn btn-quiet" data-act="close" id="fixcancel">Cancel</button>' +
      '<p class="sr-only" id="fixlive" role="status" aria-live="polite"></p></div>');
  }
  /** Success, in the same sheet: ring draws, +$1,040 counts up. No confetti, no glow. */
  function successSheet() {
    var body = $('#panel .panel-body'), gain = calc.missingPer(S.basePct) * 26;
    body.classList.add('xfade');
    body.innerHTML = '<div class="success">' +
      '<div class="ring"><svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="41"/><path d="M28 45l11 11 22-24"/></svg></div>' +
      '<h2 class="sheet-title" id="sheet-title">Full match unlocked</h2>' +
      '<div class="gain" id="gain" aria-label="+' + money(gain) + ' a year"><span id="gainnum">+' + money(gain) + '</span> a year</div>' +
      '<p class="lead">Catawba Freight\'s payroll has the change. Your 5% starts with the Jan 8 paycheck.</p>' +
      '<p class="sr-only" role="status">Full match unlocked. Plus ' + money(gain) + ' a year.</p>' +
      '<button type="button" class="btn btn-primary" data-act="close" id="donebtn">Done</button></div>';
    var b = $('#donebtn'); setTimeout(function () { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
    if (!reduced()) {
      // v3 pass 2 (P8): count from 80% while the ring draws, so "+$0" never sits under "Full match unlocked".
      var n = $('#gainnum'), g0 = gain * 0.8, t0 = performance.now();
      n.textContent = '+' + money(g0);
      (function step(t) {
        var k = Math.min(1, Math.max(0, (t - t0) / 560)), e = 1 - Math.pow(1 - k, 3);
        n.textContent = '+' + money(g0 + (gain - g0) * e);
        if (k < 1) requestAnimationFrame(step); else { buzz(20); }
      })(t0);
    }
  }
  async function confirmFix() {
    var b = $('#confirmbtn'); if (!b || b.disabled) return;
    buzz(12);
    b.disabled = true; b.classList.add('busy'); b.innerHTML = '<span class="spin" aria-hidden="true"></span>Sending to payroll';
    // X1: announce it, and don't offer Cancel while the change is in flight.
    var cx = $('#fixcancel'), lv = $('#fixlive'); if (cx) cx.disabled = true; if (lv) lv.textContent = 'Sending to payroll';
    var g = gen;
    await wait(reduced() ? 150 : 700);
    if (g !== gen) return;
    S.basePct = S.pct; S.pct = MATCH.matchUpTo; S.fixed = true;
    if (!$('#sheet').classList.contains('on')) {
      // Sheet was closed mid-send: still apply the fix and flip Home.
      S.flipPending = S.tab === 'home' && S.view === 'me' && !S.detail; render(false); return;
    }
    S.pendingRender = true;
    successSheet();
  }

  /* ---------- 401(k): change my contribution (v3) ---------- */
  /** A stepper from 0% to 15% with live numbers: from you, the match (capped at 5%), take-home. */
  function contribSheet() {
    if (S.draftPct == null) S.draftPct = S.pct;
    var p = S.draftPct, miss = calc.missingPer(p) * 26, changed = p !== S.pct;
    openSheet('<h2 class="sheet-title" id="sheet-title">Change your 401(k)</h2>' +
      '<p class="lead">Catawba Freight matches dollar for dollar, up to 5% of your pay.</p>' +
      '<div class="stepper" role="group" aria-label="Your 401(k) percent">' +
        '<button type="button" class="step-btn" data-act="contribstep" data-arg="-1" aria-label="Less"' + (p <= 0 ? ' disabled' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>' +
        '<div class="step-val" aria-live="polite"><span class="step-num' + (p >= MATCH.matchUpTo ? ' t-accent' : '') + '" id="contrib-val">' + p + '%</span><small>of each paycheck</small></div>' +
        '<button type="button" class="step-btn" data-act="contribstep" data-arg="1" aria-label="More"' + (p >= 15 ? ' disabled' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg></button>' +
      '</div>' +
      '<div class="facts" id="contrib-facts">' +
        '<div><span>From you</span><b>' + money(calc.youPer(p)) + ' a paycheck</b></div>' +
        '<div><span>From Catawba Freight</span><b' + (p >= MATCH.matchUpTo ? ' class="t-accent"' : '') + '>' + money(calc.matchPer(p)) + ' a paycheck</b></div>' +
        '<div><span>Take-home</span><b>' + money(calc.takeHome(p)) + ' a paycheck</b></div>' +
        (miss > 0 ? '<div><span>Match unclaimed</span><b class="t-loss">' + money(miss) + ' a year</b></div>'
                  : '<div><span>Match</span><b class="t-accent">Full match</b></div>') +
      '</div>' +
      (p > MATCH.matchUpTo ? '<p class="note">The match stops at 5%. What you put in above that is still yours, with no match on it.</p>' : '') +
      '<div class="stack"><button type="button" class="btn btn-primary" data-act="contribsave" id="contribsave">' + (changed ? 'Save ' + p + '%' : 'Keep ' + p + '%') + '</button>' +
      '<p class="okline">Starts with the next payroll, Jan 8.</p>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Cancel</button></div>');
  }
  function contribStep(d) {
    var p = Math.max(0, Math.min(15, (S.draftPct == null ? S.pct : S.draftPct) + d));
    if (p === S.draftPct) return;
    S.draftPct = p; buzz(6);
    var focusArg = document.activeElement && document.activeElement.getAttribute('data-arg');
    contribSheetInPlace();
    if (focusArg) { var b = document.querySelector('#panel .step-btn[data-arg="' + focusArg + '"]'); if (b && !b.disabled) try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  /** Redraw the contribution sheet's body without the open animation or a focus jump. */
  function contribSheetInPlace() { inPlace(contribSheet); }
  function contribSave() {
    var p = S.draftPct == null ? S.pct : S.draftPct;
    if (p === S.pct) { closeSheet(); return; }
    sending($('#contribsave'), 'Sending to payroll', 600, function () {
      var wasFixed = S.fixed, full = MATCH.matchUpTo;
      if (p >= full && !wasFixed) S.basePct = S.pct;
      S.pct = p; S.fixed = p >= full;
      addEvent('contrib', 'piggy', '401(k) set to ' + p + '%', 'Starts with the Jan 8 paycheck', 'k401');
      S.draftPct = null; closeSheet();
      // No color tween between coral and lavender: the screen is redrawn while it's faded out.
      var v = $('#screen .view'); if (v && !reduced()) v.classList.add('is-swapping');
      setTimeout(function () { refresh(); toast('Changed to ' + p + '% · starts Jan 8'); }, reduced() ? 0 : 130);
    });
  }

  /* ---------- Time off: request the days (v3) ---------- */
  function ptoRequestSheet() {
    openSheet('<h2 class="sheet-title" id="sheet-title">Request 4.5 days off?</h2><p class="lead">Goes to your manager for OK. Nothing changes until they approve it.</p>' +
      '<div class="facts">' +
        '<div><span>Dec 23 · Wednesday</span><b>Afternoon · 0.5 day</b></div>' +
        '<div><span>Dec 28 to 31 · Mon to Thu</span><b>4 days</b></div>' +
        '<div><span>Total</span><b class="t-accent">4.5 days</b></div>' +
        '<div><span>Left after</span><b>5 days, all carry over</b></div>' +
      '</div>' +
      '<div class="stack"><button type="button" class="btn btn-primary" data-act="ptosend" id="to-sendbtn">Send request</button>' +
      '<p class="okline">With the company holidays, that\'s 11 days off in a row.</p>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Cancel</button></div>');
  }
  function ptoSend() {
    sending($('#to-sendbtn'), 'Sending', 500, function () {
      S.ptoRequested = true; S.ranges.timeoff = 'toplan';
      addEvent('ptoreq', 'cal', 'Time off request sent', '4.5 days · waiting on your manager', 'timeoff');
      closeSheet(); refresh(); toast('Request sent');
    });
  }

  /* ---------- Gym stipend: submit a receipt (v3) ---------- */
  function receiptSheet() {
    var r = D.gymSampleReceipt, has = S.receipt;
    openSheet('<h2 class="sheet-title" id="sheet-title">Submit a gym receipt</h2><p class="lead">Up to $50 a month back for a gym, a class or a fitness app.</p>' +
      (has
        ? '<div class="rows rows--sheet">' + srow('doc', 'accent', esc(r.what), 'Receipt · ' + r.date, money(r.amount)) + '</div>' +
          '<div class="facts"><div><span>Paid back</span><b>' + money(r.amount) + '</b></div><div><span>Arrives</span><b>With your Jan 8 paycheck</b></div></div>'
        : '<label class="picker" for="receipt-file"><span class="tile">' + I('doc') + '</span><span class="row-text"><b>Add a photo or PDF</b><small>Camera or files</small></span>' +
            '<input type="file" id="receipt-file" accept="image/*,application/pdf" aria-label="Add a photo or PDF of the receipt"></label>' +
          '<button type="button" class="btn btn-quiet" data-act="receiptsample" id="receipt-sample">Use a sample receipt</button>') +
      '<div class="stack"><button type="button" class="btn btn-primary" data-act="receiptsend" id="receipt-send"' + (has ? '' : ' disabled') + '>Send receipt</button>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Cancel</button></div>');
    var f = $('#receipt-file');
    if (f) f.addEventListener('change', function () { if (f.files && f.files.length) { S.receipt = true; receiptSheetInPlace(); } });
  }
  function receiptSheetInPlace() {
    inPlace(receiptSheet);
    var b = $('#receipt-send'); if (b && !b.disabled) setTimeout(function () { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
  }
  function receiptSend() {
    var b = $('#receipt-send'); if (!b || b.disabled) return;
    sending(b, 'Sending', 500, function () {
      var first = !S.gymClaimed, r = D.gymSampleReceipt;
      S.gymClaimed = true; S.receipt = false;
      addEvent('gym', 'gym', 'Gym receipt sent', money(r.amount) + ' comes with the Jan 8 paycheck', 'gym');
      var body = $('#panel .panel-body'); body.classList.add('xfade');
      body.innerHTML = '<div class="success"><div class="ring"><svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="41"/><path d="M28 45l11 11 22-24"/></svg></div>' +
        '<h2 class="sheet-title" id="sheet-title">Receipt sent</h2>' +
        '<p class="lead">' + money(r.amount) + ' comes back with your Jan 8 paycheck.' + (first ? ' Your gym stipend now counts as in use.' : '') + '</p>' +
        '<button type="button" class="btn btn-primary" data-act="close" id="receipt-done">Done</button></div>';
      refresh();
      var d = $('#receipt-done'); setTimeout(function () { try { d.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
    });
  }

  /* ---------- Counseling: book (v3) ---------- */
  function eapBookSheet() {
    openSheet('<h2 class="sheet-title" id="sheet-title">Book a counseling session</h2><p class="lead">Free and private. Catawba Freight isn\'t told who uses it.</p>' +
      '<div class="rows rows--sheet">' +
        row('eapcall', 'call', 'talk', 'accent', 'Call the EAP line', 'Talk to someone now, any time') +
        row('eapcall', 'web', 'cal', '', 'Book online', 'Pick a time this week') +
      '</div>' +
      '<p class="note">In crisis? Call or text 988, any time. If you\'re in immediate danger, call 911.</p>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Close</button>');
  }

  /* ---------- Budget: an unused subscription (v3) ---------- */
  function subSheet(i) {
    var x = D.subs[+i]; if (!x) return;
    openSheet('<h2 class="sheet-title" id="sheet-title">' + esc(x[0]) + '</h2><p class="lead">' + esc(x[2]) + '.</p>' +
      '<div class="facts"><div><span>Costs</span><b class="t-loss">' + money(x[1]) + ' a month</b></div><div><span>Over a year</span><b>' + money(x[1] * 12) + '</b></div><div><span>Last used</span><b>' + esc(x[3]) + '</b></div></div>' +
      '<h3 class="sheet-sub">How to cancel</h3><p class="note">Cancel in the service\'s own account settings. It usually stops at the end of the billing period, so you keep it until then.</p>' +
      '<div class="stack"><button type="button" class="btn btn-secondary" data-act="subcancel" data-arg="' + i + '">I cancelled it</button>' +
      '<button type="button" class="btn btn-secondary" data-act="subkeep" data-arg="' + i + '">Keep it</button>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Close</button></div>');
  }
  function subDone(i, how) {
    var x = D.subs[+i]; S.subsDone[+i] = how; closeSheet(); refresh();
    toast(how === 'cancelled' ? money(x[1]) + ' a month freed up' : 'Okay, it stays. No more flags for it');
  }

  /** How HSA investing works: two compare boxes, then what people weigh (D9). */
  function hsaSheet() {
    openSheet('<h2 class="sheet-title" id="sheet-title">How HSA investing works</h2><p class="lead">You have <b>$2,850 in cash</b> and <b>$0 invested</b>. Here\'s how the two compare.</p>' +
      '<div class="cmp cmp--two"><div class="cmp-box"><span class="k">Cash</span><small>Steady, won\'t drop</small><small>Ready for doctor bills</small><small>Grows very little</small></div>' +
      '<div class="cmp-box"><span class="k">Invested</span><small>Can grow tax-free</small><small>Can drop, sometimes for a while</small><small>Funds charge fees</small></div></div>' +
      '<h3 class="sheet-sub">What people weigh</h3><div class="rows rows--sheet rows--plain">' +
        srow('', '', 'Care this year', 'Your deductible is $2,000', '') +
        srow('', '', 'How long it can sit', 'Years, or months', '') +
        srow('', '', 'A drop for a while', 'How it would feel', '') +
      '</div>' +
      '<p class="note">Money goes in before taxes, can grow tax-free, and comes out tax-free for qualified medical costs. Your HSA provider lists the investment choices. You decide.</p>' +
      '<div class="stack"><button type="button" class="btn btn-primary" data-act="ask" data-arg="Should I invest my HSA?">Ask the coach about my HSA</button><button type="button" class="btn btn-quiet" data-act="close">Close</button></div>');
  }
  /** Three-line explainers behind the "What's an HSA?" style rows (E6). */
  var EXPLAIN = {
    hsa: ['What\'s an HSA?', ['A health savings account. Money goes in before taxes and comes out tax-free for medical costs.', 'It\'s yours: it rolls over every year and goes with you if you leave. Catawba Freight adds $500 a year.', 'You can keep it in cash or invest some of it. Perkwise shows the tradeoffs and leaves the choice to you.']],
    deductible: ['What\'s a deductible?', ['What you pay for most care before the plan starts sharing costs. Yours is $2,000 a year.', 'Preventive care, like a yearly checkup, is covered before you reach it.', 'Your HSA can pay toward it with money that went in before taxes.']],
    vesting: ['What\'s vesting?', ['Your own 401(k) money is always 100% yours.', 'Catawba Freight\'s match becomes yours over 3 years: a third after each year.', 'You\'ve been there 14 months, so if you left today you\'d keep a third of the match. After 3 years it\'s all yours.']]
  };
  function explainSheet(k) {
    var x = EXPLAIN[k]; if (!x) return;
    openSheet('<h2 class="sheet-title" id="sheet-title">' + x[0] + '</h2><div class="explain">' + x[1].map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</div>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Close</button>');
  }

  /* ---------- Account sheet = settings (v3). Privacy lives behind a tap here. ---------- */
  function menuSheet() {
    var co = S.view === 'co';
    var rows = co
      ? srow('building', '', 'Company', E.name + ' · ' + E.eligible + ' eligible', 'HR admin') +
        row('copriv', '', 'shield', '', 'Privacy rules', 'Groups of 10 or more · no names')
      : row('linked', '', 'bank', '', 'Linked accounts', S.bankLinked ? 'Checking, savings, card · read-only' : 'No bank linked') +
        row('privacy', '', 'shield', '', 'Privacy', 'What Catawba Freight sees') +
        row('nprefs', '', 'bell', '', 'Notifications', 'What Perkwise tells you about') +
        row('help', '', 'info', '', 'Help', 'How Perkwise works, contact');
    openSheet('<div class="acct"><span class="me-avatar me-avatar--lg" aria-hidden="true">' + (co ? 'CF' : 'JR') + '</span>' +
      '<div><h2 class="sheet-title" id="sheet-title">' + (co ? D.person.companyFull : D.person.full) + '</h2><p class="acct-sub">' + (co ? 'HR admin · ' + E.eligible + ' eligible employees' : D.person.companyFull + ' · Employee') + '</p></div></div>' +
      '<div class="rows rows--sheet">' + rows + '</div>' +
      '<div class="sheet-foot"><p class="fine">Jordan Reyes and Catawba Freight Co. are made up. Coach answers are scripted so they\'re the same every time.</p>' +
      '<button type="button" class="btn btn-secondary" data-act="reset" id="resetbtn">' + I('reset') + 'Start over</button>' +
      '<p class="fine">Resets everything for the next person. You can also press and hold the logo.</p></div>' +
      '<button type="button" class="btn btn-quiet" data-act="close">Close</button>');
  }
  /** "What Catawba Freight sees": FACTS' approved line first, word for word (T5, T6). */
  function privacySheet(back) {
    openSheet('<h2 class="sheet-title" id="sheet-title">What Catawba Freight sees</h2>' +
      '<p class="lead lead--strong">The employer never sees your chats or your bank data, only what payroll already has.</p>' +
      '<div class="rows rows--sheet">' +
        srow('building', '', 'Payroll', 'What it already has, like your pay and 401(k) %', '') +
        srow('users', '', 'Perkwise totals', 'Company totals for groups of 10 or more, no names', '') +
        srow('eyeoff', '', 'Never', 'Your chats, bank data, balances or spending', '') +
      '</div>' +
      '<p class="note">Your bank link is optional and read-only through Plaid. Perkwise never sees your bank password, doesn\'t sell data and earns no commissions.</p>' +
      '<div class="stack">' + (S.bankLinked ? '<button type="button" class="btn btn-secondary" data-act="unlink">Unlink bank</button>' : '') +
      '<button type="button" class="btn btn-quiet" data-act="close">Close</button></div>', back);
  }
  function linkedSheet(back) {
    var a = D.accounts;
    openSheet('<h2 class="sheet-title" id="sheet-title">Linked accounts</h2>' +
      (S.bankLinked
        ? '<p class="lead">Read-only through Plaid. Perkwise can see balances and spending, never move money.</p><div class="rows rows--sheet">' +
            srow('bank', '', 'Checking', 'Read-only', money(a.checking)) + srow('piggy', '', 'Savings', 'Read-only', money(a.savings)) +
            srow('trend', '', 'Brokerage', 'Read-only', money(a.brokerage)) + srow('card', '', 'Credit card', 'Read-only', money(-a.card)) + '</div>' +
          '<div class="stack"><button type="button" class="btn btn-secondary" data-act="unlink">Unlink bank</button><button type="button" class="btn btn-quiet" data-act="close">Close</button></div>'
        : '<p class="lead">No bank is linked. Linking is optional and read-only, and makes "Can I afford it?" use your real numbers.</p>' +
          '<div class="stack"><button type="button" class="btn btn-primary" data-act="link">Link a bank</button><button type="button" class="btn btn-quiet" data-act="close">Close</button></div>'), back);
  }
  function nprefsSheet(back) {
    var P = S.prefs;
    function sw(k, t, sub) {
      return '<button type="button" class="row row--switch" role="switch" aria-checked="' + P[k] + '" data-act="ntoggle" data-arg="' + k + '">' +
        '<span class="row-text"><b>' + t + '</b><small>' + sub + '</small></span><span class="switch" aria-hidden="true"><i></i></span></button>';
    }
    openSheet('<h2 class="sheet-title" id="sheet-title">Notifications</h2><p class="lead">Perkwise only nudges you about your own money and time.</p>' +
      '<div class="rows rows--sheet">' +
        sw('missing', 'Money you\'re missing', 'Unclaimed match, expiring PTO, unused benefits') +
        sw('payday', 'Payday check-in', 'A quick look each payday') +
        sw('timeoff', 'Time off', 'Before days expire') +
      '</div><button type="button" class="btn btn-quiet" data-act="close">Close</button>', back);
  }
  function helpSheet(back) {
    openSheet('<h2 class="sheet-title" id="sheet-title">Help</h2><div class="rows rows--sheet">' +
      row('ask', 'Is this financial advice?', 'chat', '', 'Is this financial advice?', 'Ask the coach') +
      row('ask', 'Can my boss see what I ask you?', 'shield', '', 'Can my boss see this?', 'Ask the coach') +
      row('support', '', 'mail', '', 'Contact support', 'A person replies within a day') +
      '</div><button type="button" class="btn btn-quiet" data-act="close">Close</button>', back);
  }
  /** Employer: what HR sees and doesn't (FACTS trust plan, line 80). */
  function coPrivacySheet(back) {
    openSheet('<h2 class="sheet-title" id="sheet-title">Privacy rules</h2><p class="lead">You see what\'s working across the company, never anyone\'s money.</p>' +
      '<h3 class="sheet-sub">You see</h3><div class="rows rows--sheet">' +
        srow('users', '', 'Company totals', 'Only for groups of 10 or more', '') +
        srow('send', '', 'Who hasn\'t turned it on', 'A count, never names', '') +
      '</div><h3 class="sheet-sub">You never see</h3><div class="rows rows--sheet">' +
        srow('eyeoff', '', 'Chats and questions', 'Not even as totals', '') +
        srow('eyeoff', '', 'Bank data and balances', 'Or anyone\'s spending', '') +
        srow('eyeoff', '', 'Who opened the app', 'Or who uses counseling', '') +
      '</div><button type="button" class="btn btn-quiet" data-act="close">Close</button>', back);
  }

  /** Notifications (the bell): New and Earlier, a lavender dot until opened, the same words as Home's
      rows, coral only for the match and expiring PTO (D7, T4, A1). */
  function notifItems() {
    if (S.view === 'co') return [
      { id: 'co-report', icon: 'doc', tone: 'accent', title: 'Your December report is ready', sub: 'Full match 63% · up 15 points', when: 'Today', arg: 'report', g: 'new' },
      { id: 'co-sync', icon: 'repeat', tone: '', title: 'Updated from payroll', sub: 'Numbers as of ' + E.updated, when: E.updated, arg: '', g: 'new' },
      { id: 'co-match', icon: 'check', tone: '', title: '9 more reached the full match', sub: 'Since November', when: 'Dec 18', arg: 'team', g: 'earlier' },
      { id: 'co-pto', icon: 'cal', tone: '', title: 'PTO expires Dec 31', sub: E.ptoExpiringDays + ' days across the company', when: 'Dec 18', arg: 'remindpto', g: 'earlier' }];
    var out = S.events.map(function (e) { var c = {}; for (var k in e) c[k] = e[k]; c.g = 'new'; return c; });
    out.push(S.fixed ? { id: 'unlocked', icon: 'coin', tone: 'accent', title: 'Full match unlocked', sub: '5% from the Jan 8 paycheck', when: 'Now', arg: 'k401', g: 'new' }
                     : { id: 'match', icon: 'piggy', tone: 'loss', title: 'You\'re ' + money(homePer()) + ' a paycheck short of your full match', sub: 'Catawba Freight matches up to 5%', when: 'Today', arg: 'k401', g: 'new' });
    if (!S.ptoRequested) out.push({ id: 'pto', icon: 'cal', tone: 'loss', title: '4.5 days of PTO expire Dec 31', sub: '9.5 days left · 5 carry over', when: 'Today', arg: 'timeoff', g: 'new' });
    var left = subsLeft();
    if (left.length) out.push({ id: 'subs', icon: 'repeat', tone: '', title: left.length === 2 ? '2 unused subscriptions' : '1 unused subscription', sub: left.length === 2 ? 'Live TV and a gaming pass' : left[0][0], when: 'Dec 18', arg: 'subs', g: 'earlier' });
    out.push({ id: 'hsa', icon: 'heart', tone: '', title: 'Your HSA is all in cash', sub: money(D.hsa.balance) + ' · $0 invested', when: 'Dec 15', arg: 'hsa', g: 'earlier' });
    return out;
  }
  function notifSheet() {
    S.notifSeen = true; $('#bell-dot').classList.remove('on');
    var items = notifItems();
    function grp(g, title) {
      var list = items.filter(function (n) { return n.g === g; }); if (!list.length) return '';
      return '<h3 class="sheet-group">' + title + '</h3><div class="rows rows--sheet">' + list.map(function (n) {
        var unread = g === 'new' && !S.read[n.id];
        var inner = (unread ? '<span class="udot" aria-label="Unread"></span>' : '') + '<span class="tile ' + n.tone + '">' + I(n.icon) + '</span>' +
          '<span class="row-text"><b>' + esc(n.title) + '</b><small>' + esc(n.sub) + '</small></span><span class="row-end"><span class="when">' + n.when + '</span>' + (n.arg ? '<span class="chev">' + I('chev') + '</span>' : '') + '</span>';
        return n.arg ? '<button type="button" class="row' + (unread ? ' is-unread' : '') + '" data-act="notif" data-arg="' + n.arg + '" data-nid="' + n.id + '">' + inner + '</button>'
                     : '<div class="row row--static' + (unread ? ' is-unread' : '') + '">' + inner + '</div>';
      }).join('') + '</div>';
    }
    openSheet('<h2 class="sheet-title" id="sheet-title">Notifications</h2>' + grp('new', 'New') + grp('earlier', 'Earlier') +
      '<button type="button" class="btn btn-quiet" data-act="close">Close</button>');
    // Rows that don't open anything count as read once seen.
    items.forEach(function (n) { if (!n.arg) S.read[n.id] = true; });
  }
  /** Employer: Share report, with what's in it first (H6). */
  function reportSheet() {
    openSheet('<h2 class="sheet-title" id="sheet-title">December report</h2><p class="lead">Company totals only, for groups of 10 or more. No names.</p>' +
      '<h3 class="sheet-sub">In the report</h3><div class="rows rows--sheet">' +
        srow('trend', '', 'Full match by month', '48% in April to 63% now', '') +
        srow('users', '', '401(k) participation', 'And the average contribution', '') +
        srow('heart', '', 'HSA totals', 'Pre-tax money added this year', '') +
        srow('building', '', 'Payroll tax estimate', '7.65% of the added HSA money', '') +
      '</div><h3 class="sheet-sub">Share</h3><div class="rows rows--sheet">' +
      row('reportrow', 'pdf', 'doc', '', 'Download PDF', '2 pages') +
      row('reportrow', 'link', 'link', '', 'Copy link', 'For people at Catawba Freight') +
      row('reportrow', 'mail', 'mail', '', 'Email to finance', 'Sends the PDF') +
      '</div><button type="button" class="btn btn-quiet" data-act="close">Close</button>');
  }
  /** Employer: one reminder to the whole team (nobody is singled out), with the message shown first (H2). */
  var REMIND = {
    app: { chip: 'Turn on Perkwise', send: 'Next payday, Jan 8', toast: 'Reminder scheduled for Jan 8',
      text: 'Catawba Freight pays for Perkwise, so it\'s free for you. It checks your pay and benefits for money you might be missing, like the full 401(k) match. Catawba Freight never sees your chats or your bank data, only what payroll already has.',
      note: 'People already on Perkwise see it as a tip, not a sign-up.' },
    pto: { chip: 'PTO expires Dec 31', send: 'Tomorrow, Dec 21', toast: 'Reminder scheduled for Dec 21',
      text: 'A reminder from HR: up to 5 PTO days carry into 2027, and the rest expire Dec 31. If you have days left, now is a good time to plan them. Perkwise can show you yours.',
      note: 'Sends before the days expire. Nobody is singled out.' }
  };
  function remindSheet(topic) {
    S.remindTopic = REMIND[topic] ? topic : (S.remindTopic || 'app');
    var t = REMIND[S.remindTopic];
    openSheet('<h2 class="sheet-title" id="sheet-title">Remind the whole team?</h2><p class="lead">One note from Catawba Freight HR to everyone. You never see who opens it.</p>' +
      '<div class="chips chips--accent sheet-chips" role="group" aria-label="Topic">' + Object.keys(REMIND).map(function (k) {
        return '<button type="button" class="chip" data-act="remindtopic" data-arg="' + k + '" aria-pressed="' + (k === S.remindTopic) + '">' + REMIND[k].chip + '</button>';
      }).join('') + '</div>' +
      '<div class="preview" aria-label="Message preview"><span class="preview-from">From Catawba Freight HR</span><p>' + t.text + '</p></div>' +
      '<div class="facts"><div><span>Goes to</span><b>All ' + E.eligible + ' people</b></div><div><span>Sends</span><b>' + t.send + '</b></div></div>' +
      '<p class="note">' + t.note + '</p>' +
      '<div class="stack"><button type="button" class="btn btn-primary" data-act="remindsend" id="remindbtn">Send reminder</button><button type="button" class="btn btn-quiet" data-act="close">Cancel</button></div>');
  }
  /** Employer: one team, and a note to it only if it's 20 people or more (T7, H4). */
  function teamSheet(name) {
    var t = E.teams.filter(function (x) { return x.name === name; })[0]; if (!t) return;
    var pct = Math.round(t.fullMatch / t.people * 100), co = CO_PCT[CO_PCT.length - 1], d = co - pct, can = t.people >= TEAM_NOTE_MIN;
    openSheet('<h2 class="sheet-title" id="sheet-title">' + esc(t.name) + '</h2><p class="lead">' + t.people + ' people · ' + pct + '% getting the full match</p>' +
      '<div class="facts"><div><span>Full match</span><b>' + (t.fullMatch < 10 ? 'Fewer than 10' : t.fullMatch + ' of ' + t.people) + '</b></div><div><span>Company</span><b>' + co + '%</b></div>' +
      '<div><span>Compared with company</span><b' + (d > 0 ? ' class="t-loss"' : '') + '>' + (d > 0 ? d + ' points below' : d < 0 ? (-d) + ' points above' : 'Same') + '</b></div></div>' +
      (can
        ? '<div class="preview"><span class="preview-from">From Catawba Freight HR to ' + esc(t.name) + '</span><p>Catawba Freight matches your 401(k) up to 5% of pay. Perkwise shows in one tap whether you\'re getting all of it. Open it on payday to check yours.</p></div>' +
          '<div class="stack"><button type="button" class="btn btn-primary" data-act="teamnote" data-arg="' + esc(t.name) + '" id="teamnotebtn">Send a note to ' + esc(t.name) + '</button>' +
          '<p class="okline">Goes to all ' + t.people + ' people at once. You won\'t see who opens it.</p><button type="button" class="btn btn-quiet" data-act="close">Close</button></div>'
        : '<p class="note">Teams under ' + TEAM_NOTE_MIN + ' people can\'t get their own note, so no one can be singled out. A reminder to the whole company reaches them too.</p>' +
          '<div class="stack"><button type="button" class="btn btn-secondary" data-act="remind" data-arg="app">Remind the whole team</button><button type="button" class="btn btn-quiet" data-act="close">Close</button></div>'));
  }

  /* Swipe the sheet down to close: drag the grabber strip at the top. */
  (function () {
    var panel, startY = 0, lastY = 0, lastT = 0, vel = 0, dragging = false;
    document.addEventListener('pointerdown', function (e) {
      var g = e.target.closest && e.target.closest('#panel .grab'); if (!g) return;
      panel = $('#panel'); dragging = true; startY = lastY = e.clientY; lastT = performance.now(); vel = 0;
      panel.classList.add('dragging');
    });
    document.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dy = Math.max(0, e.clientY - startY), now = performance.now();
      vel = (e.clientY - lastY) / Math.max(1, now - lastT); lastY = e.clientY; lastT = now;
      panel.style.transform = 'translateY(' + dy + 'px)';
    });
    function end() {
      if (!dragging) return; dragging = false; panel.classList.remove('dragging');
      var dy = Math.max(0, lastY - startY);
      // Close past 30% of the sheet's height or on a fast flick; otherwise spring back.
      if (dy > panel.offsetHeight * 0.3 || vel > 0.6) setTimeout(closeSheet, 0); else panel.style.transform = '';
    }
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  })();
  /* ...or drag the sheet itself down when its content is scrolled to the top (touch), like a native sheet. */
  (function () {
    var panel = $('#panel'), st = null;
    panel.addEventListener('touchstart', function (e) {
      if (e.target.closest('.grab') || e.touches.length !== 1 || panel.scrollTop > 0) { st = null; return; }
      st = { y: e.touches[0].clientY, dy: 0, t: performance.now(), v: 0, on: false };
    }, { passive: true });
    panel.addEventListener('touchmove', function (e) {
      if (!st) return;
      var y = e.touches[0].clientY, dy = y - st.y, now = performance.now();
      if (!st.on) { if (dy < -4 || panel.scrollTop > 0) { st = null; return; } if (dy < 10) return; st.on = true; st.y = y; dy = 0; panel.classList.add('dragging'); }
      e.preventDefault();
      st.v = (dy - st.dy) / Math.max(1, now - st.t); st.dy = Math.max(0, dy); st.t = now;
      panel.style.transform = 'translateY(' + st.dy + 'px)';
    }, { passive: false });
    function end() {
      if (!st) return; var s = st; st = null; if (!s.on) return;
      panel.classList.remove('dragging');
      if (s.dy > panel.offsetHeight * 0.3 || s.v > 0.6) setTimeout(closeSheet, 0); else panel.style.transform = '';
    }
    panel.addEventListener('touchend', end); panel.addEventListener('touchcancel', end);
  })();

  /* =================================================================
     START OVER and toast
     ================================================================= */
  var toastT = null;
  function toast(t) {
    var el = $('#toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 1600);
  }
  /** Reset everything for the next person. */
  function resetAll() {
    gen++; S = fresh(); drawn = {}; parentSnap = null; clearTimeout(navT); finishNav();
    var sh = $('#sheet'); sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true');
    $('#app').classList.remove('sheet-open'); setBehind(false);
    var inp = $('#ask'); if (inp) { inp.value = ''; inp.blur(); }
    render(true); $('#screen').scrollTop = 0; toast('Started over');
  }

  /* =================================================================
     EVENTS
     ================================================================= */
  /** Route a tap on any [data-act] element. el = the element tapped. */
  function onAct(a, arg, el) {
    var inSheet = $('#sheet').classList.contains('on');
    switch (a) {
      case 'tab': closeSheet(); go(arg); break;
      case 'view': if (S.view !== arg || S.detail) { S.view = arg; S.detail = null; render(true); $('#screen').scrollTop = 0; } break;
      case 'range': setRange(arg); break;
      case 'srange': setPageRange(arg); break;
      case 'fix': closeSheet(); fixSheet(); break;
      case 'confirm': confirmFix(); break;
      case 'close': closeSheet(); break;
      case 'goto': gotoSection(arg); break;
      case 'push':
        closeSheet();
        // "Plan my days off" (Home, after the fix) opens Time off on the plan, ready to request.
        if (el && el.id === 'ptobtn' && !S.ranges.timeoff) S.ranges.timeoff = 'toplan';
        push(arg); break;
      case 'back': back(); break;
      case 'notifs': notifSheet(); break;
      case 'notif': if (el && el.getAttribute('data-nid')) S.read[el.getAttribute('data-nid')] = true; closeSheet(); gotoSection(arg); break;
      case 'hsainfo': hsaSheet(); break;
      case 'explain': explainSheet(arg); break;
      case 'menu': menuSheet(); break;
      case 'reset': resetAll(); break;
      case 'report': reportSheet(); break;
      case 'reportrow': closeSheet(); toast(arg === 'link' ? 'Link copied' : arg === 'mail' ? 'Sent to finance' : 'Report ready'); break;
      case 'remind': remindSheet(arg || 'app'); break;
      case 'remindtopic': remindSheet(arg); break;
      case 'remindsend': var rt = REMIND[S.remindTopic] || REMIND.app; closeSheet(); toast(rt.toast); break;
      case 'team': teamSheet(arg); break;
      case 'teamnote': closeSheet(); toast('Note to ' + arg + ' scheduled for Jan 8'); break;
      /* v3: 401(k) contribution */
      case 'contrib': S.draftPct = null; contribSheet(); break;
      case 'contribstep': contribStep(+arg); break;
      case 'contribsave': contribSave(); break;
      /* v3: time off request */
      case 'ptoreq': ptoRequestSheet(); break;
      case 'ptosend': ptoSend(); break;
      /* v3: gym receipt, counseling */
      case 'receipt': S.receipt = false; receiptSheet(); break;
      case 'receiptsample': S.receipt = true; receiptSheetInPlace(); break;
      case 'receiptsend': receiptSend(); break;
      case 'eapbook': eapBookSheet(); break;
      case 'eapcall': closeSheet(); toast(arg === 'web' ? 'Booking opens in the EAP\'s site' : 'Calling the EAP line'); break;
      /* v3: Budget subscriptions and the bank link */
      case 'sub': subSheet(arg); break;
      case 'subkeep': subDone(arg, 'kept'); break;
      case 'subcancel': subDone(arg, 'cancelled'); break;
      case 'unlink': S.bankLinked = false; closeSheet(); refresh(); toast('Bank unlinked'); break;
      case 'link': S.bankLinked = true; closeSheet(); refresh(); toast('Bank linked, read-only'); break;
      /* v3: settings */
      case 'linked': linkedSheet(inSheet ? 'menu' : null); break;
      case 'privacy': privacySheet(inSheet ? 'menu' : null); break;
      case 'nprefs': nprefsSheet('menu'); break;
      case 'ntoggle':
        S.prefs[arg] = !S.prefs[arg];
        if (el) el.setAttribute('aria-checked', String(S.prefs[arg]));
        break;
      case 'help': helpSheet('menu'); break;
      case 'support': closeSheet(); toast('Support isn\'t connected in this sample'); break;
      case 'copriv': coPrivacySheet('menu'); break;
      case 'chip': case 'ask': closeSheet(); ask(arg, true); break;
    }
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t) return;
    if (t.id === 'logo' || t.disabled) return;
    onAct(t.getAttribute('data-act'), t.getAttribute('data-arg'), t);
    // Scripted taps shouldn't leave a focus ring behind (keyboard users keep :focus-visible).
    if (e.detail > 0 && t.blur) { try { t.blur(); } catch (x) { /* ignore */ } }
  });
  $('#sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet' || e.target.classList.contains('scrim')) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  /* Composer: send on Enter or the arrow button. */
  function syncSend() { var i = $('#ask'); $('#composer').classList.toggle('is-empty', !(i && i.value.trim())); }
  $('#ask').addEventListener('input', syncSend);
  $('#askform').addEventListener('submit', function (e) {
    e.preventDefault();
    var i = $('#ask'), v = i.value; if (!v.trim() || S.busy) return;
    i.value = ''; syncSend(); ask(v, false);
  });

  /* Logo: tap goes Home, press and hold (650 ms) starts over. */
  (function () {
    var logo = $('#logo'), timer = null, held = false;
    function start() { held = false; clearTimeout(timer); timer = setTimeout(function () { held = true; buzz(15); resetAll(); }, 650); }
    function stop() { clearTimeout(timer); }
    logo.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { logo.addEventListener(ev, stop); });
    logo.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    logo.addEventListener('click', function (e) { e.preventDefault(); if (held) { held = false; return; } closeSheet(); if (S.view === 'co') { S.view = 'me'; S.detail = null; } go('home'); });
  })();

  /**
   * Chart height follows the screen so the whole action card (and its
   * Fix button) sits above the tab bar on first load: measure how far the
   * card's bottom is from the bottom of the screen and give the chart the
   * room that's left (176 px at most, the spec size). If even a 72 px
   * chart can't make it fit (landscape, very small phones), keep a
   * readable chart and let the page scroll. Every screen's chart uses the
   * same height (--chart-h), so the template looks the same everywhere.
   * Short screens (under 720 px) also get tighter spacing (.is-short in
   * app.css). Measured on Home, once per app height.
   */
  var fitted = { h: -1, px: 176 };
  /**
   * Desktop phone frame on a short laptop screen: instead of squashing the
   * phone below 800 px tall, lay it out at the full 866 px frame (a 390 x 844
   * phone) and zoom it down to fit, so a laptop shows exactly the phone layout. Phones and short
   * landscape screens (the full-bleed media query in app.css) are untouched.
   */
  function fitFrame() {
    var dev = document.querySelector('.device'); if (!dev) return;
    var bleed = false;
    try { bleed = matchMedia('(max-width:500px),(max-height:560px)').matches; } catch (e) { /* ignore */ }
    var avail = Math.min(866, window.innerHeight - 58);
    if (bleed || avail >= 800) { dev.style.height = ''; dev.style.zoom = ''; return; }
    dev.style.height = '866px';
    dev.style.zoom = String(Math.max(0.6, avail / 866));
  }
  function fitChart(force) {
    var app = $('#app'), h = app.clientHeight;
    app.classList.toggle('is-short', h < 720);
    var box = $('#chart'), card = $('#screen .action'), scr = $('#screen');
    if (box && card && (force || fitted.h !== h)) {
      // Card bottom in the screen's own px. Measured against .view because the
      // view may be mid fade-in (transformed), and divided by the zoom if any.
      var view = card.closest('.view'), vr = view.getBoundingClientRect(), z = (vr.height / view.offsetHeight) || 1;
      var bottom = (card.getBoundingClientRect().bottom - vr.top) / z + view.offsetTop;
      var room = scr.clientHeight - bottom - 16;
      var want = box.offsetHeight + room;
      fitted = { h: h, px: want >= 72 ? Math.min(176, Math.floor(want)) : (h < 500 ? 112 : 96) };
    } else if (fitted.h !== h && !box) {
      fitted = { h: -1, px: h >= 820 ? 176 : h >= 730 ? 150 : 120 };   // best guess until Home is shown
    }
    document.documentElement.style.setProperty('--chart-h', fitted.px + 'px');
  }
  window.addEventListener('resize', function () { fitFrame(); fitChart(); if (chart) chart.redraw(); });
  // Text heights change once DM Sans finishes loading, so measure again then.
  function refit() { fitChart(true); if (chart) chart.redraw(); }
  try {
    document.fonts.load('700 48px "DM Sans"').then(refit, function () { /* ignore */ });
    document.fonts.addEventListener('loadingdone', refit);
  } catch (e) { /* old browser: the first measure stands */ }

  window.perkwiseReset = resetAll;
  window.perkwiseState = function () { return JSON.parse(JSON.stringify({ tab: S.tab, view: S.view, fixed: S.fixed, range: S.range, ranges: S.ranges, detail: S.detail, busy: S.busy })); };
  fitFrame();
  fitChart();
  render(true);
})(window.PW);
