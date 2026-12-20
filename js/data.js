/* =====================================================================
   js/data.js  ·  All sample data for the Perkwise prototype
   ---------------------------------------------------------------------
   One place to edit every number the app shows. Everything here is
   made up (Jordan Reyes and Catawba Freight Co. are not real) and must
   match context/FACTS.md, the pitch deck and the video.

   Loaded first (classic <script>), it creates the global namespace
   window.PW and fills:
     PW.DATA  the raw sample numbers and lists
     PW.calc  small helpers that derive numbers from PW.DATA
              (take-home, money left, benefits score) for before and
              after the 401(k) fix, plus PW.calc.series: the chart
              series every screen draws (plain arithmetic, no forecasts)
     Blocks marked SAMPLE DATA were added for the charts (HSA history,
     December spending by day, PTO by day, employer monthly series and
     teams). They are made up but add up exactly to the numbers above.
     PW.fmt   money and text formatting helpers shared by every file

   If you change a number here, also search coach.js for the same
   number: a few coach answers say it in words (for example "$1,250").
   ===================================================================== */
window.PW = window.PW || {};

(function (PW) {
  'use strict';

  var DATA = {
    /* ---------- The sample employee ---------- */
    person: {
      first: 'Jordan',
      full: 'Jordan Reyes',          // they/them, 24, Charlotte NC
      company: 'Catawba Freight',     // short name used in sentences
      companyFull: 'Catawba Freight Co.',
      monthsAtCompany: 14
    },

    /* ---------- Pay (paid every two weeks) ---------- */
    pay: {
      salary: 52000,
      gross: 2000,                    // per paycheck, before taxes
      takeHome: 1562,                 // per paycheck at 3% into the 401(k)
      takeHomeFixed: 1528,            // per paycheck at 5% (about $34 less)
      paychecksPerYear: 26,
      nextPayday: 'Jan 8',
      firstPayday: [2027, 0, 8]       // Fri, Jan 8, 2027 (year, monthIndex, day)
    },

    /* ---------- 401(k) match: the hero moment ---------- */
    match: {
      putIn: 3,                       // % Jordan puts in today
      matchUpTo: 5,                   // % Catawba Freight matches up to
      perPaycheckNow: 60,             // employer match per paycheck at 3%
      perPaycheckFull: 100,           // employer match per paycheck at 5%
      missingPerPaycheck: 40,         // the money left on the table
      missingPerYear: 1040,           // $40 x 26 paychecks
      takeHomeDrop: 34,               // "About $34 less a paycheck"
      vestYears: 3
    },

    /* ---------- Benefits (score is "in use" out of 6) ---------- */
    scoreBefore: 3,
    scoreTotal: 6,
    hsa: {
      balance: 2850, invested: 0, employerAdds: 500, deductible: 2000,
      employerAddsOn: 'first paycheck of the year',   // SAMPLE: when the $500 lands
      perPaycheck: 75,                                 // SAMPLE: what Jordan puts in each paycheck
      /* SAMPLE DATA (made up, plausible, adds up to the $2,850 above).
         HSA history for the HSA detail chart. Jordan started Oct 2025:
         $75 a paycheck from the Oct 11, 2025 paycheck (6 paychecks in 2025,
         26 in 2026, Jan 3 to Dec 19), Catawba Freight adds $125 (prorated)
         on Oct 11, 2025 and $500 on Jan 3, 2026, one claim of -$175 in
         March 2026. $575 at the end of 2025, +$2,275 in 2026 = $2,850. */
      history: (function () {
        var out = [{ d: [2025, 9, 1], v: 0, note: 'Opened' }], bal = 0, t = new Date(2025, 9, 11);
        for (var n = 0; n < 32; n++) {
          var add = 75, emp = n === 0 ? 125 : (n === 6 ? 500 : 0);
          bal += add + emp;
          out.push({ d: [t.getFullYear(), t.getMonth(), t.getDate()], v: bal, you: add, emp: emp });
          if (n === 11) { bal -= 175; out.push({ d: [2026, 2, 20], v: bal, claim: 175 }); }   // after the Mar 14 paycheck
          t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 14);
        }
        return out;
      })()
    },
    pto: {
      total: 9.5, expiring: 4.5, carryOver: 5, expiresOn: 'Dec 31',
      /* Days left each day from Dec 20 to Jan 3 (15 points), for the Time off
         chart. From the plan rules above and the calendar in app.js:
         asIs   = nothing taken, 4.5 days drop off on Jan 1
         plan   = afternoon of Dec 23 (0.5) and Dec 28 to 31 (4), so the
                  balance lands on the 5 that carry over and nothing is lost */
      days: ['Dec 20', 'Dec 21', 'Dec 22', 'Dec 23', 'Dec 24', 'Dec 25', 'Dec 26', 'Dec 27', 'Dec 28', 'Dec 29', 'Dec 30', 'Dec 31', 'Jan 1', 'Jan 2', 'Jan 3'],
      asIs: [9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 5, 5, 5],
      plan: [9.5, 9.5, 9.5, 9, 9, 9, 9, 9, 8, 7, 6, 5, 5, 5, 5],
      kind: ['we', '', '', 'half', 'hol', 'hol', 'we', 'we', 'pto', 'pto', 'pto', 'pto', 'hol', 'we', 'we']
    },
    gymPerMonth: 50,                  // gym stipend, $50 a month with a receipt ($600 a year)
    gymSampleReceipt: { what: 'Gym membership', amount: 45, date: 'Dec 1' },   // SAMPLE: the receipt the prototype's picker uses
    commuterPerPaycheck: 20,          // commuter benefit, $20 a paycheck before taxes (also in coach.js)
    eapSessions: 6,                   // counseling (EAP): free sessions a year
    vestedShare: 33,                  // SAMPLE (v3): % of the match vested at 14 months (a third), for the 401(k) detail row

    /* Benefit rows on the Benefits tab. act/arg say what a tap does:
       'fix' opens the 401(k) fix sheet, 'goto' scrolls to a section,
       'ask' sends the question to the coach. */
    benefits: [
      { id: 'k401', icon: 'piggy', title: '401(k) match' },  // built in app.js (changes after fix)
      { id: 'hsa', icon: 'heart', title: 'Health savings (HSA)', sub: '$2,850, all in cash', status: 'use', act: 'goto', arg: 'hsa' },
      { id: 'health', icon: 'health', title: 'Health plan', sub: 'High-deductible plan with an HSA', status: 'use', act: 'ask', arg: 'How does my health plan work?' },
      { id: 'gym', icon: 'gym', title: 'Gym stipend', sub: '$50 a month back with a receipt', status: 'unused', act: 'ask', arg: 'How does my gym stipend work?' },
      { id: 'commuter', icon: 'bus', title: 'Commuter', sub: 'Transit and parking before taxes', status: 'use', act: 'ask', arg: 'How does my commuter benefit work?' },
      { id: 'eap', icon: 'talk', title: 'Counseling (EAP)', sub: '6 free, private sessions a year', status: 'unused', act: 'ask', arg: 'How does counseling (EAP) work?' }
    ],

    /* ---------- Linked accounts (Plaid, read-only) ---------- */
    accounts: { checking: 1850, savings: 2100, brokerage: 3400, card: 640 },
    rent: 1250,

    /* Spending this month: [name, dollars, isFlagged] */
    spending: [
      ['Rent', 1250],
      ['Groceries', 380],
      ['Dining out', 290],
      ['Gas and transport', 150],
      ['Subscriptions', 112, true],
      ['Everything else', 420]
    ],

    /* SAMPLE DATA: December spending day by day (Dec 1 to 20) for the Budget
       chart: [day, category index into spending above, dollars]. The
       category sums equal the spending totals exactly ($2,602). */
    spendDaily: [
      [1, 0, 1250],
      [2, 1, 95], [9, 1, 95], [16, 1, 95], [20, 1, 95],
      [4, 3, 50], [11, 3, 50], [18, 3, 50],
      [3, 4, 52], [9, 4, 28], [15, 4, 32],
      [5, 2, 38], [6, 2, 42], [7, 2, 35], [12, 2, 35], [13, 2, 48], [19, 2, 52], [20, 2, 40],
      [2, 5, 24], [5, 5, 60], [8, 5, 45], [10, 5, 70], [13, 5, 55], [14, 5, 38], [17, 5, 64], [19, 5, 64]
    ],
    today: 20,                        // Dec 20

    /* Two subscriptions Jordan doesn't use: [name, $/month, note, last used (v3 sheet)] */
    subs: [
      ['Live TV streaming', 52, 'Not opened since October', 'October'],
      ['Gaming pass', 28, 'Not played since September', 'September']
    ],
    daysLeftInMonth: 11,              // Dec 21 to Dec 31, for "about $71 a day" on Budget (v3)

    /* SAMPLE DATA (v3, needs a FACTS.md sign-off): November spending for the
       Budget chart's Nov chip, same categories as `spending` above, $3,050 in all
       (rent, then more dining and shopping around Thanksgiving). */
    spendingNov: [1250, 420, 360, 170, 112, 738],
    spendDailyNov: [
      [1, 0, 1250],
      [2, 1, 105], [9, 1, 105], [16, 1, 105], [23, 1, 105],
      [3, 3, 55], [12, 3, 55], [24, 3, 60],
      [3, 4, 52], [9, 4, 28], [15, 4, 32],
      [6, 2, 42], [8, 2, 48], [14, 2, 36], [15, 2, 52], [21, 2, 44], [26, 2, 70], [28, 2, 68],
      [4, 5, 60], [7, 5, 48], [11, 5, 55], [18, 5, 62], [22, 5, 90], [27, 5, 168], [28, 5, 140], [30, 5, 115]
    ],
    daysInNov: 30,
    subsPerMonth: 80,

    /* ---------- Coach: the four suggestion chips (always scripted) ---------- */
    chips: [
      'Why should I put in 5%?',
      'Can I afford a $25,000 car?',
      'Can I afford a 4-night trip to Denver in March?',
      'Can I afford to put 5% into my 401(k)?'
    ],
    /* v3 pass 2: after the fix the 5% questions are stale, so the list changes (car and Denver keep their words) */
    chipsAfter: [
      'Can I afford a $25,000 car?',
      'Can I afford a 4-night trip to Denver in March?',
      'What changed in my take-home?',
      'How should I use my PTO?'
    ],

    /* ---------- Employer view (sample company totals, groups of 10 or more) ---------- */
    employer: {
      name: 'Catawba Freight Co.',
      eligible: 212,
      fullMatchBefore: 48,            // % of employees getting the full match
      fullMatchAfter: 63,
      addedHSA: 90000,                // extra pre-tax HSA dollars
      ficaRate: 0.0765,               // employer payroll tax saved on added pre-tax HSA money
      optIn: 71,                      // % opt-in
      minGroup: 10,
      /* SAMPLE DATA (made up for the prototype, never labeled on screen).
         Launch April 2026, one point a month. All of it agrees with 212
         eligible, 48% -> 63%, 71% using Perkwise, $90,000 and $6,885. */
      months: ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      fullMatchCount: [102, 104, 108, 110, 114, 117, 121, 125, 134],  // of 212: 48, 49, 51, 52, 54, 55, 57, 59, 63%
      optInCount: [64, 97, 112, 121, 129, 136, 141, 145, 151],         // 151 of 212 = 71%
      participation: { before: 74, now: 81, count: 172 },              // % of 212 in the 401(k); 157 -> 172 people
      avgDeferral: { before: 4.8, now: 5.2 },                          // % of pay, among participants
      ptoExpiringDays: 340,                                            // across the company, Dec 31
      updated: 'Dec 19',                                               // last payroll sync, shown on the December header (v3)
      /* SAMPLE DATA (v3, needs a FACTS.md sign-off): other benefits in use, built only from what
         payroll and the plan already have (never coach questions, never counseling use).
         [label, count of 212 or null, percent, subline] */
      use: [
        ['Putting money in an HSA', 110, 52, 'was 38% in April'],
        ['Gym stipend claimed', 47, 22, 'at least once this year'],
        ['PTO used this year', null, 71, 'of days earned, company-wide']
      ],
      /* Teams, largest first. Sums to 212 people, 134 at the full match.
         Teams under 10 people (Dispatch 7, Yard 5) are combined into
         Other teams, so no small team can be worked out by subtracting. */
      teams: [
        { name: 'Drivers', people: 88, fullMatch: 54 },
        { name: 'Warehouse', people: 64, fullMatch: 33 },
        { name: 'Office', people: 29, fullMatch: 24 },
        { name: 'Maintenance', people: 19, fullMatch: 14 },
        { name: 'Other teams', people: 12, fullMatch: 9 }
      ]
    }
  };

  /* ---------- Derived numbers ---------- */
  var SPENT = DATA.spending.reduce(function (a, c) { return a + c[1]; }, 0);   // $2,602

  /** v3: every helper below takes either the old `fixed` boolean (false = 3%, true = 5%)
      or a 401(k) percent (0 to 15) from the "Change my contribution" sheet. */
  function pctOf(x) { return typeof x === 'number' ? x : (x ? DATA.match.matchUpTo : DATA.match.putIn); }
  var calc = {
    spent: SPENT,
    pctOf: pctOf,
    /** What Jordan puts in a paycheck at p% ($20 for each 1% of $2,000). */
    youPer: function (x) { return Math.round(DATA.pay.gross * pctOf(x) / 100); },
    /** Catawba Freight's match a paycheck: dollar for dollar up to 5%. */
    matchPer: function (x) { return Math.round(DATA.pay.gross * Math.min(pctOf(x), DATA.match.matchUpTo) / 100); },
    /** Match left on the table a paycheck ($40 at 3%, $0 at 5% or more). */
    missingPer: function (x) { return Math.round(DATA.pay.gross * Math.max(0, DATA.match.matchUpTo - pctOf(x)) / 100); },
    /** Take-home per paycheck. $1,562 at 3% and $1,528 at 5% (FACTS); other percents move
        about $17 for each 1% (the $34 for 2% above: pre-tax money costs less than it puts in). */
    takeHome: function (x) {
      var p = pctOf(x);
      if (p === 3) return DATA.pay.takeHome;
      if (p === 5) return DATA.pay.takeHomeFixed;
      return Math.round(DATA.pay.takeHome - (DATA.pay.takeHome - DATA.pay.takeHomeFixed) / 2 * (p - 3));
    },
    /** Take-home per month (26 paychecks / 12). $3,384 before, $3,311 after. */
    monthTakeHome: function (fixed) { return Math.round(calc.takeHome(fixed) * 26 / 12); },
    /** Money left a month after spending. $782 before, $709 after. */
    leftMonth: function (fixed) { return calc.monthTakeHome(fixed) - SPENT; },
    /** Money left a paycheck after spending (about $361 before). */
    leftPaycheck: function (fixed) { return Math.round(calc.leftMonth(fixed) * 12 / 26); },
    /** Benefits in use: 3 of 6 before, 4 of 6 after the match fix. */
    score: function (fixed) { return DATA.scoreBefore + (fixed ? 1 : 0); },
    /** Employer payroll tax saved on added HSA money ($6,885). */
    taxSaved: function () { return Math.round(DATA.employer.addedHSA * DATA.employer.ficaRate); },
    /** Date of paycheck n (1 = Jan 8, every 14 days after). */
    paycheckDate: function (n) {
      var f = DATA.pay.firstPayday;
      return new Date(f[0], f[1], f[2] + 14 * (n - 1));
    },
    /** Percent of eligible employees, rounded (Employer chart). */
    pct: function (count) { return Math.round(count / DATA.employer.eligible * 100); }
  };

  /* ---------- Chart series (plain arithmetic on the numbers above) ----------
     Point 0 is the start, point i is paycheck i (every two weeks from Jan 8,
     2027). Nothing is projected: these are plan rules times paychecks. */
  function cumulative(n, f) { var a = []; for (var i = 0; i <= n; i++) a.push(f(i)); return a; }
  var P = DATA.pay.paychecksPerYear;
  /** How many months have had their first paycheck by paycheck i (gym stipend: $50 each). */
  function monthsBy(i) {
    var seen = {}, c = 0;
    for (var k = 1; k <= i; k++) { var m = calc.paycheckDate(k).getMonth(); if (!seen[m]) { seen[m] = 1; c++; } }
    return c;
  }
  /** Running total of [day, category, dollars] entries: point 0 = before day 1, point d = end of day d. */
  function runningSpend(list, days) {
    var byDay = []; for (var d = 0; d <= days; d++) byDay.push(0);
    list.forEach(function (x) { byDay[x[0]] += x[2]; });
    var run = 0; return byDay.map(function (v) { run += v; return run; });
  }
  calc.spentNov = DATA.spendingNov.reduce(function (a, c) { return a + c; }, 0);   // $3,050
  calc.series = {
    /** Home: unclaimed match, $0 then +$40 each paycheck ($1,040 at 26). */
    missing: cumulative(P, function (i) { return i * DATA.match.missingPerPaycheck; }),
    /** 401(k) detail: Catawba Freight's match so far at 3% ($60) and at 5% ($100, the ceiling). */
    match: function (fixed) { return cumulative(P, function (i) { return i * calc.matchPer(fixed); }); },
    /** Home: match left on the table at any percent ($40 x paychecks at 3%). */
    missingAt: function (x) { return cumulative(P, function (i) { return i * calc.missingPer(x); }); },
    matchFull: cumulative(P, function (i) { return i * DATA.match.perPaycheckFull; }),
    /** Benefits: what Catawba Freight puts in for 2027 (HSA $500 on paycheck 1 + the match). */
    benefits: function (fixed) { return cumulative(P, function (i) { return i ? DATA.hsa.employerAdds + i * calc.matchPer(fixed) : 0; }); },
    /** Benefits ceiling: everything offered (HSA + full match + $50 gym stipend each month) = $3,700. */
    offered: cumulative(P, function (i) { return i ? DATA.hsa.employerAdds + i * DATA.match.perPaycheckFull + monthsBy(i) * DATA.gymPerMonth : 0; }),
    /** Budget: December spending so far, day by day (point 0 = before Dec 1, point d = end of Dec d). */
    spend: runningSpend(DATA.spendDaily, DATA.today),
    /** Budget (v3 Nov chip): November spending day by day, $3,050 by Nov 30 (SAMPLE DATA). */
    spendNov: runningSpend(DATA.spendDailyNov, DATA.daysInNov)
  };

  /* ---------- Formatting ---------- */
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var fmt = {
    /** "$1,040", "-$640". No cents on whole dollars. */
    money: function (n) {
      var a = Math.round(Math.abs(n));
      return (n < 0 ? '-' : '') + '$' + a.toLocaleString('en-US');
    },
    /** Escape text for safe insertion into HTML. */
    esc: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    monthName: function (i) { return MONTH_NAMES[i]; }
  };

  PW.DATA = DATA;
  PW.calc = calc;
  PW.fmt = fmt;
})(window.PW);
