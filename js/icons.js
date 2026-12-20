/* =====================================================================
   js/icons.js  ·  Perkwise's own line icons (24 x 24, one 1.75 px stroke, round caps)
   ---------------------------------------------------------------------
   PW.icon(name, extraAttrs) returns an inline <svg> string that takes
   its color from CSS (currentColor). Same drawings as v1, so the app,
   deck and video share one icon set. Add an icon by adding a path
   string to IC below.
   ===================================================================== */
(function (PW) {
  'use strict';

  var IC = {
  home:'<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  gift:'<rect x="3.5" y="8.5" width="17" height="12" rx="2"/><path d="M12 8.5v12M3.5 13h17M12 8.5C10.5 5 7 4.5 7 6.8 7 8 8.5 8.5 12 8.5zm0 0c1.5-3.5 5-4 5-1.7 0 1.2-1.5 1.7-5 1.7z"/>',
  chart:'<path d="M4 20V11M9.5 20V5M15 20v-7M20.5 20V9"/>',
  chat:'<path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.3-4.4A8 8 0 1 1 20.5 11.5z"/>',
  chev:'<path d="m9 6 6 6-6 6"/>',
  check:'<path d="M5 12.5 10 17l9-10"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  heart:'<path d="M12 20s-7-4.3-9-8.6C1.6 8.2 3.6 5 6.8 5c2 0 3.3 1.1 5.2 3 1.9-1.9 3.2-3 5.2-3 3.2 0 5.2 3.2 3.8 6.4C19 15.7 12 20 12 20z"/><path d="M7.5 12h2.5l1.5-2.5 2 4.5 1.5-2h1.5"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  repeat:'<path d="M4 11.5A7.5 7.5 0 0 1 17.3 7L20 9.5M20 4.5v5h-5M20 12.5A7.5 7.5 0 0 1 6.7 17L4 14.5M4 19.5v-5h5"/>',
  piggy:'<path d="M19 11.5c0-3.6-3.4-6-7.5-6S4 8 4 11.5c0 2 1 3.6 2.6 4.7L6 19h3l.6-1.5c.6.1 1.2.2 1.9.2s1.3-.1 1.9-.2L14 19h3l-.5-2.8c1-.7 1.7-1.6 2.1-2.7H21v-3h-2.1"/><circle cx="15.5" cy="10" r=".9" fill="currentColor" stroke="none"/>',
  shield:'<path d="M12 3 5 6v5.5c0 4.3 3 7.7 7 9.5 4-1.8 7-5.2 7-9.5V6z"/>',
  health:'<path d="M12 5v14M5 12h14"/><rect x="3.5" y="3.5" width="17" height="17" rx="4"/>',
  gym:'<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  bus:'<rect x="5" y="3.5" width="14" height="14" rx="3"/><path d="M5 11h14M8 20.5v-3M16 20.5v-3"/><circle cx="8.5" cy="14.3" r=".9" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14.3" r=".9" fill="currentColor" stroke="none"/>',
  talk:'<path d="M7 17.5 3.5 20V6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2.5z"/><path d="M8 9.5h8M8 13h5"/>',
  bank:'<path d="M3.5 9.5h17L12 4zM6 9.5v8M10 9.5v8M14 9.5v8M18 9.5v8M3.5 20h17"/>',
  card:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  trend:'<path d="M3.5 17 9 11.5l4 4 7.5-8"/><path d="M15 7.5h5.5V13"/>',
  eyeoff:'<path d="M3 3l18 18M10.6 6.1c.5-.1.9-.1 1.4-.1 5 0 8.5 4 9.5 6-.4.9-1.2 2.1-2.4 3.3M6.6 6.6C4.6 8 3.2 10 2.5 12c1 2 4.5 6 9.5 6 1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  building:'<path d="M4 20.5V5.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v15M15 9.5h4a1 1 0 0 1 1 1v10M2.5 20.5h19M8 8.5h3M8 12h3M8 15.5h3"/>',
  users:'<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.8c1.9.8 3.1 2.5 3.5 5.2"/>',
  reset:'<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 3.5v5h5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none"/>',
  bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  back:'<path d="m15 5-7 7 7 7"/>',
  car:'<path d="M4.5 16.5v-4l1.9-4.6A2 2 0 0 1 8.3 6.6h7.4a2 2 0 0 1 1.9 1.3l1.9 4.6v4M3.5 12.5h17v4h-17z"/><path d="M6 16.5v2.5M18 16.5v2.5"/><circle cx="7.5" cy="14.5" r=".9" fill="currentColor" stroke="none"/><circle cx="16.5" cy="14.5" r=".9" fill="currentColor" stroke="none"/>',
  trip:'<rect x="4" y="7.5" width="16" height="12" rx="2.5"/><path d="M9 7.5v-2A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2M4 12.5h16"/>',
  coin:'<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  up:'<path d="M12 19V5M6 11l6-6 6 6"/>'
    ,more:'<circle cx="5" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.9" fill="currentColor" stroke="none"/>'
    ,triUp:'<path d="M12 6 20 18H4z" fill="currentColor" stroke="none"/>'
    ,triDown:'<path d="M12 18 4 6h16z" fill="currentColor" stroke="none"/>'
    ,cart:'<path d="M3.5 4.5h2l2.2 10.5h10.6l2-7.5H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>'
    ,dining:'<path d="M7 3.5v17M4.5 3.5V8a2.5 2.5 0 0 0 5 0V3.5M16.5 20.5v-17c-2 1-3.5 3.6-3.5 7v3h3.5"/>'
    ,fuel:'<path d="M5 20.5V5.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M3.5 20.5h13M5 10h10M15 8.5l3 2.5v7a1.5 1.5 0 0 0 3 0V9l-2.5-3"/>'
    ,dots:'<circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="9"/>'
    ,doc:'<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9 12.5h6M9 16h6"/>'
    ,link:'<path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L11.6 6.7"/><path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.5-1.5"/>'
    ,mail:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>'
    ,send:'<path d="M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4z"/>'
    ,teams:'<rect x="3.5" y="13" width="4" height="7.5" rx="1"/><rect x="10" y="8.5" width="4" height="12" rx="1"/><rect x="16.5" y="4" width="4" height="16.5" rx="1"/>'
    ,sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'
  };

  /** Inline SVG for icon `name`. `extra` adds attributes, e.g. ' fill="currentColor" stroke="none"'. */
  PW.icon = function (name, extra) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + (IC[name] || '') + '</svg>';
  };
  PW.icons = IC;
})(window.PW);
