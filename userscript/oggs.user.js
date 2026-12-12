// ==UserScript==
// @name         OGGS - Orlando's GeoGuessr Scripts
// @namespace    https://github.com/Orlando-PB/OGGS
// @version      2.2.0
// @description  A collection of fun GeoGuessr extension scripts. Made by Orlando with love.
// @author       Orlando
// @homepageURL  https://github.com/Orlando-PB/OGGS
// @icon         https://oggs.orlandopb.com/icon-128.png
// @match        https://www.geoguessr.com/*
// @run-at       document-start
// @grant        none
// @noframes
// @updateURL    https://raw.githubusercontent.com/Orlando-PB/OGGS/main/userscript/oggs.user.js
// @downloadURL  https://raw.githubusercontent.com/Orlando-PB/OGGS/main/userscript/oggs.user.js
// ==/UserScript==

// Developed by Orlando. AI-generated code assisted with this script.
//
// Built by tools/build.mjs from extension/ in https://github.com/Orlando-PB/OGGS: don't edit
// this file, edit those. Each section below is one file from there, unchanged, except
// userscript/bridge.js, which stands in for the extension's bridge.js.
//
// What talks to the network, and with what:
//   core/game.js          geoguessr.com's own game API (your session), to read the game's mode
//                         and map, and the round's location (drawing board boost, map aids)
//   core/aid.js           country outlines (draw-guess's geo.json) from https://oggs.orlandopb.com/
//   userscript/bridge.js  loads the drawing and flag boards, the panel icon and the sign-text
//                         detector from https://oggs.orlandopb.com/
//   scripts/radio         radio-browser.info (station search) and the station streams
//   core/redraw.js        https://oggs.orlandopb.com/minecraft.php (Minecraft world): a Street View panorama
//                         id, its size, the style, a random per-install id and the optional code;
//                         gets the redrawn picture back
// Nothing else leaves the page. Settings stay in geoguessr.com's localStorage ("ggs-settings").

// ==================== userscript/bridge.js ========================================
// Userscript only. Stands in for the extension's bridge.js. Settings live in this site's
// localStorage ("ggs-settings") and travel by the same postMessage the extension uses.
// src/panel.js sends saves back the same way. The boards and the text detector load from BASE.
(() => {
  globalThis.__ggs ??= {};
  const ggs = globalThis.__ggs;
  const BASE = 'https://oggs.orlandopb.com/';
  const KEY = 'ggs-settings';
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch {
      return {};
    }
  };
  let settings = read();
  // 1.4.1 kept hide-tab under its own key.
  try {
    if (localStorage.getItem('ggs-hide-tab') === '1' && !settings.panel) settings.panel = { hideTab: true };
  } catch {}
  const send = () => window.postMessage({ ggs: 'settings', settings, base: BASE }, location.origin);
  window.addEventListener('message', e => {
    if (e.source !== window) return;
    if (e.data?.ggs === 'hello') send();
    if (e.data?.ggs === 'save') {
      settings = e.data.settings ?? {};
      try {
        localStorage.setItem(KEY, JSON.stringify(settings));
      } catch {}
      send();
    }
  });
  ggs.panelCss = `/* Same look as the store images: cream paper, dark ink, one flat accent per script, no
   shadows or glows. The three colours match ggs.INK, ggs.PAPER and ggs.YELLOW in core/base.js.
   :host is for the userscript's settings panel, which uses this file in a shadow root. */
:root, :host { --ink: #1c1a2e; --paper: #f5f1e8; --yellow: #fecd19; }
body { width: 320px; margin: 0; padding: 14px;
       font: 13px/1.4 "Avenir Next", Avenir, -apple-system, system-ui, "Segoe UI", sans-serif;
       color: var(--ink); background: var(--paper); }
main { display: flex; flex-direction: column; gap: 14px; }

/* the same type as the OGGS tab on the page */
h1 { margin: 2px 2px 14px; font: 800 14px/1 system-ui, sans-serif; letter-spacing: .04em; text-align: center; }

/* search box over the sections */
.search input { box-sizing: border-box; width: 100%; padding: 8px 12px; font: inherit; font-size: 13px;
  color: var(--ink); background: #fff; border: 2px solid var(--ink); border-radius: 10px; outline: none; }
.search input:focus { outline: 2px solid var(--yellow); outline-offset: 1px; }
/* hides the suggestions' dropdown arrow; they still show as you type */
.search input::-webkit-calendar-picker-indicator { display: none !important; }
.sec[hidden], .cards > section[hidden] { display: none; }

/* one card per script, its accent its section's colour (below) */
section { --accent: var(--yellow); border-radius: 10px; background: #fff; border: 2px solid var(--ink); }
section.off { background: var(--paper); border-color: rgba(28, 26, 46, .3); }
section.off .name { color: rgba(28, 26, 46, .7); }

.row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; cursor: pointer; }
.text { flex: 1; min-width: 0; }
.name { display: block; font-weight: 700; font-size: 13px; }
.desc { display: block; margin-top: 2px; font-size: 12px; color: rgba(28, 26, 46, .6); }
.desc:empty { display: none; }

/* options sit under a rule */
.opts { margin: 0 12px 6px; padding-top: 4px; border-top: 1px dashed rgba(28, 26, 46, .2); }
/* no options and no status yet: no rule either */
.opts:empty, .opts:has(> .status:only-child:empty) { display: none; }
.opts .row { padding: 5px 4px; font-size: 12px; color: rgba(28, 26, 46, .85); }
section.off .opts { display: none; }
/* sections: a coloured bar that folds its cards away and counts the ones that are on.
   The cards inside take the section's colour for their sliders and switches. */
.sec { --sec: #e9e4d8; }
.sec[data-section="guessing"] { --sec: #8ec5ff; }
.sec[data-section="controls"] { --sec: #ff9f7a; }
.sec[data-section="streetview"] { --sec: #c4b0ff; }
.sec[data-section="misc"] { --sec: #ffd966; }
/* Chaos mode: its card alone, no fold, on a rainbow */
.sec.lone .cards { margin-top: 0; }
.sec[data-section="chaos"] section, .sec[data-section="chaos"] section.off {
  --accent: #8a5cff; border-color: var(--ink);
  background: linear-gradient(120deg, #ff4d4d, #ff9a1f, #ffd51f, #3ecf6a, #2fa8ff, #8a5cff, #ff4fd1); }
/* its name like the section bars, its settings on a light panel so they read on the strong colours */
.sec[data-section="chaos"] .name { font-size: 14px; font-weight: 800; letter-spacing: .06em;
  text-transform: uppercase; color: var(--ink); }
.sec[data-section="chaos"] .opts { margin: 0 10px 10px; padding: 6px 4px 2px; border: 0; border-radius: 8px;
  background: rgba(255, 255, 255, .85); }
/* the microphone warning: a click asks again */
.micnote { display: block; width: calc(100% - 8px); margin: 2px 4px 6px; padding: 6px 8px; font: inherit;
  font-size: 11px; font-weight: 700; color: var(--ink); text-align: left; background: #ffe3e3;
  border: 1.5px solid #e03131; border-radius: 6px; cursor: pointer; }
.micnote[hidden] { display: none; }
/* Chaos mode off */
.sec[data-section="chaos"] section.off .name { color: var(--ink); }
/* Chaos mode on: it runs the other scripts itself, so their sections are out of reach */
.chaos-on .sec:not([data-section="chaos"]):not([data-section="controls"]):not([data-section="ui"]) {
  opacity: .4; pointer-events: none; }
.chaos-on .sec:not([data-section="chaos"]):not([data-section="controls"]):not([data-section="ui"])
  > summary .count { display: none; }
/* a competitive game: every script is off, so everything is out of reach */
.blocked-note { display: none; margin: 0; padding: 8px 12px; font-weight: 700; background: #ffe3e3;
  border: 2px solid var(--ink); border-radius: 10px; }
.blocked .blocked-note { display: block; }
.blocked .search input { display: none; }
.blocked > :not(.search) { opacity: .4; pointer-events: none; }
.blocked .sec > summary .count { display: none; }
/* in Controls, but chaos runs it */
.chaos-on section[data-id="reverse"] { opacity: .4; pointer-events: none; }
.sec > summary { display: flex; align-items: center; gap: 10px; padding: 10px 12px; cursor: pointer;
                 list-style: none; background: var(--sec); border: 2px solid var(--ink); border-radius: 10px;
                 font-size: 14px; font-weight: 800; letter-spacing: .06em;
                 text-transform: uppercase; color: var(--ink); }
.sec > summary::-webkit-details-marker { display: none; }
.sec > summary::before { content: '▸'; width: 10px; font-size: 12px; }
.sec[open] > summary::before { content: '▾'; }
.sec > summary .count { margin-left: auto; padding: 2px 8px; border: 1.5px solid var(--ink); border-radius: 999px;
                        background: #fff; font-size: 11px; font-weight: 800; letter-spacing: 0;
                        text-transform: none; }
.sec > summary .count:empty { display: none; }
.sec .cards { display: flex; flex-direction: column; gap: 14px; margin-top: 12px; }
.sec section { --accent: var(--sec); }
/* the box strips (Controls, UI): no card, never faded, since the boxes show what's on */
section[data-id="controls"], section[data-id="controls"].off, section[data-id="ui"], section[data-id="ui"].off {
  --accent: var(--ink); background: none; border: 0; border-radius: 0; box-shadow: none; }
section[data-id="controls"] .status:empty, section[data-id="ui"] .status:empty { display: none; }
section[data-id="controls"] .status, section[data-id="ui"] .status { padding: 0 0 4px; font-size: 11px;
  color: rgba(28, 26, 46, .5); }
section[data-id="ui"] .part + .part .boxes { padding-top: 0; }
.boxes { gap: 6px; padding: 0 0 6px; cursor: default; flex-wrap: wrap; }
.boxes .tog { flex: 1 1 auto; white-space: nowrap; }
section.flat .row { gap: 6px; cursor: default; }
section.flat .status:empty { display: none; }
.tog { flex: none; padding: 4px 7px; border-radius: 5px; border: 1.5px solid rgba(28, 26, 46, .55);
       background: #ebe5d6; color: var(--ink); font: inherit; font-size: 11px; font-weight: 700; line-height: 1.2;
       cursor: pointer; }
.tog[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--paper); }
.tog:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* option buttons inside a card: wrap long labels, a lone one is a full-width bar */
.opts .boxes { cursor: default; padding-left: 0; }
.opts .boxes .tog { white-space: normal; text-align: center; }
/* off option buttons look inactive */
.opts .tog[aria-pressed="false"] { background: transparent; border: 1.5px dashed rgba(28, 26, 46, .3);
  color: rgba(28, 26, 46, .55); }
.opts .tog[aria-pressed="false"]:hover { border-color: rgba(28, 26, 46, .6); color: var(--ink); }
.opts .more summary { padding: 4px 10px; font-size: 11px; color: rgba(28, 26, 46, .45); cursor: pointer;
  list-style: none; }
.opts .more summary::before { content: '▸ '; }
.opts .more[open] summary::before { content: '▾ '; }

/* sliders. Dragging one selects no text. */
.opts .slider { flex-wrap: wrap; row-gap: 4px; cursor: default; user-select: none; }
.slider .text { flex-basis: 100%; }
/* a slider whose marks say it all (Scream to look, Lag) */
.slider .text:empty { display: none; }
.slider input[type=range] { flex-basis: 100%; height: 16px; margin: 0; appearance: none; background: none;
                            cursor: pointer; }
/* drawn like the stops slider below, so it keeps its colours on hover and drag */
.slider input::-webkit-slider-runnable-track { height: 6px; border-radius: 3px;
  background: linear-gradient(to right, var(--accent) var(--x, 0), #45434f 0); }
.slider input::-moz-range-track { height: 6px; border-radius: 3px; background: #45434f; }
.slider input::-moz-range-progress { height: 6px; border-radius: 3px; background: var(--accent); }
/* one rule each: a browser drops a whole rule over a pseudo-element it doesn't know */
.slider input::-webkit-slider-thumb { appearance: none; margin-top: -5px; width: 16px; height: 16px;
  border-radius: 50%; background: var(--accent); border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(28, 26, 46, .25);
  box-sizing: border-box; }
.slider input::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: var(--accent);
  border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(28, 26, 46, .25); box-sizing: border-box; }
.slider .marks { flex-basis: 100%; display: flex; justify-content: space-between; font-size: 11px;
                 color: rgba(28, 26, 46, .5); }
.slider .marks .on { color: var(--ink); font-weight: 800; }
.slider .stops { flex-basis: 100%; position: relative; padding-top: 14px; cursor: pointer; outline: none;
                 touch-action: none; }
.stops .track { position: absolute; left: 0; right: 0; top: 3px; height: 6px; border-radius: 3px;
                background: #45434f; }
.stops .track i { position: absolute; left: 0; top: 0; bottom: 0; width: var(--x, 0); border-radius: 3px;
                  background: var(--accent); }
.stops .track b { position: absolute; left: var(--x, 0); top: 50%; width: 16px; height: 16px; border-radius: 50%;
                  transform: translate(-50%, -50%); background: var(--accent); border: 2px solid #fff;
                  box-shadow: 0 0 0 1px rgba(28, 26, 46, .25); box-sizing: border-box; }
.stops:focus-visible .track b { outline: 2px solid var(--ink); outline-offset: 1px; }
.stops .marks span { white-space: nowrap; }
/* each label is as wide as its bold version, so picking one doesn't shift the others */
.stops .marks span { display: inline-flex; flex-direction: column; align-items: center; }
.stops .marks span::after { content: attr(data-t); font-weight: 800; height: 0; overflow: hidden;
                             visibility: hidden; }

/* switches */
.switch { appearance: none; flex: none; position: relative; width: 34px; height: 20px; margin: 0;
          border-radius: 999px; background: rgba(28, 26, 46, .2); cursor: pointer; transition: background .15s; }
.switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
                 border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, .35); transition: transform .15s; }
.switch:checked { background: var(--ink); }
.switch:checked::after { transform: translateX(14px); }
.opts .switch { width: 28px; height: 16px; }
.opts .switch::after { width: 12px; height: 12px; }
.opts .switch:checked { background: var(--accent); }
.opts .switch:checked::after { transform: translateX(12px); }
.switch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* dropdowns */
.opts select { flex: none; max-width: 150px; font: inherit; font-size: 12px; color: var(--ink); background: #fff;
  border: 1.5px solid var(--ink); border-radius: 6px; padding: 3px 6px; cursor: pointer; }

/* text fields and status lines */
.opts .field { flex: none; width: 110px; font: inherit; font-size: 12px; color: var(--ink); background: #fff;
  border: 1.5px solid var(--ink); border-radius: 6px; padding: 3px 6px; }
.opts .field:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.opts .status { padding: 2px 4px 6px 10px; font-size: 11px; color: rgba(28, 26, 46, .5); }
.opts .status:empty { display: none; }
`;
})();

// ==================== src/registry.js =============================================
// Catalogue of scripts, shared by the settings UI and the in-page loader. Each
// src/scripts/<id>/meta.js pushes its entry onto ggs.registry.
(() => {
  globalThis.__ggs ??= {};
  const ggs = globalThis.__ggs;
  ggs.registry ??= [];

  // Puts our own markup into el as nodes, in place of innerHTML (the form, panels and boards
  // build it from fixed strings, with outside text escaped by ggs.esc). DOMParser's nodes are
  // inert only until they're moved into el: <script>s stay dead, but on* attributes (an <img
  // onerror>, say) then run. So the safety rests on every outside string going through ggs.esc.
  // Under an SVG element the markup is read as SVG.
  ggs.html = (el, markup) => {
    const svg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    const body = new DOMParser().parseFromString(
      `<body>${svg ? `<svg>${markup}</svg>` : markup}`,
      'text/html',
    ).body;
    el.replaceChildren(...(svg ? body.firstChild : body).childNodes);
  };

  // Stored settings are { "<id>": { enabled, <option>: value } }; gaps get the defaults.
  ggs.config = (meta, all) => ({
    enabled: meta.defaultEnabled,
    ...Object.fromEntries(meta.options.map(o => [o.key, o.default])),
    ...(all?.[meta.id] ?? {}),
  });
})();

// ==================== src/core/base.js ============================================
// Shared namespace (globalThis.__ggs): settings, status lines, hotkeys and small helpers.
// Runs in the page's own JS world, like every file after it.
(() => {
  globalThis.__ggs ??= {};
  const ggs = globalThis.__ggs;
  ggs.scripts ??= {};
  ggs.log = (...args) => console.log('%c[OGGS]', 'color:#40c057;font-weight:bold', ...args);
  ggs.debug = () => {};

  // JSON in this site's localStorage. Fails quietly (private mode, full quota).
  ggs.store = {
    get(key, fallback = null) {
      try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {}
    },
  };
  // Set localStorage.ggsDebug = 1 for debug logging.
  if (ggs.store.get('ggsDebug')) ggs.debug = ggs.log;
  // The OGGS look: dark ink, cream paper and one yellow. popup.css has the same three as variables.
  ggs.INK = '#1c1a2e';
  ggs.PAPER = '#f5f1e8';
  ggs.YELLOW = '#fecd19';
  // What shows where Street View is hidden: Blank screen, Radio, Minecraft while it loads.
  ggs.BLANK = ggs.INK;
  // An outlined bar, styled inline so it works on the page and in a shadow root. Its <i> is the
  // fill: set that's width (a %) to fill it.
  ggs.bar = (width = 'auto') =>
    `<b style="display:block;width:${width};height:8px;border:1.5px solid ${ggs.INK};border-radius:6px;overflow:hidden">` +
    `<i style="display:block;height:100%;width:0;background:${ggs.YELLOW};transition:width .1s"></i></b>`;
  ggs.esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

  // Street View tile URLs, and the pano/x/y/zoom in them.
  ggs.TILE = /streetviewpixels-pa\.googleapis\.com\/v1\/tile|cbk\d*\.google\.com\/cbk\?/;
  ggs.tileKey = url => {
    const m = /panoid=([^&]+).*?[&?]x=(\d+)&y=(\d+)&zoom=(\d+)/.exec(url);
    return m && { pano: m[1], x: +m[2], y: +m[3], z: +m[4] };
  };
  // [bind target, binding parameter] for a texImage2D target.
  ggs.glBinding = (gl, target) =>
    target === gl.TEXTURE_2D
      ? [gl.TEXTURE_2D, gl.TEXTURE_BINDING_2D]
      : [gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BINDING_CUBE_MAP];

  // ---- settings, relayed from bridge.js ----
  const listeners = [];
  ggs.settings = null;
  ggs.onSettings = fn => {
    listeners.push(fn);
    if (ggs.settings) fn(ggs.settings);
  };
  window.addEventListener('message', e => {
    if (e.source !== window || e.data?.ggs !== 'settings') return;
    ggs.extBase = e.data.base;
    ggs.settings = e.data.settings ?? {};
    for (const fn of listeners) fn(ggs.settings);
  });
  window.postMessage({ ggs: 'hello' }, location.origin);

  // ---- status lines: one line per script, shown under its options in the settings UI ----
  const status = {};
  const statusFns = [];
  ggs.status = (id, text) => {
    status[id] = text;
    for (const fn of statusFns) fn(id, text);
    window.postMessage({ ggs: 'status', id, text }, location.origin);
  };
  ggs.onStatus = fn => {
    statusFns.push(fn);
    for (const [id, text] of Object.entries(status)) fn(id, text);
  };
  // Lets a script change one of its stored settings. Saved like the in-page panel's changes.
  ggs.saveSetting = (id, changes) => {
    const settings = { ...ggs.settings, [id]: { ...ggs.settings?.[id], ...changes } };
    window.postMessage({ ggs: 'save', settings }, location.origin);
  };

  // ---- microphone permission, for the scripts that listen (Scream to look, Speech jammer) ----
  // ggs.mic.state is 'granted', 'denied', 'prompt' or '' (not known yet). It goes out as the
  // '_mic' status line so the settings form can warn. ggs.mic.ask() asks for it and resolves
  // to true or false. The stream is closed at once. The popup asks by saving settings._mic.ask.
  ggs.mic = { state: '' };
  const setMic = s => {
    if (s === ggs.mic.state) return;
    ggs.mic.state = s;
    ggs.status('_mic', s);
  };
  try {
    navigator.permissions.query({ name: 'microphone' }).then(
      p => {
        setMic(p.state);
        p.onchange = () => setMic(p.state);
      },
      () => {},
    );
  } catch {}
  ggs.mic.ask = () =>
    navigator.mediaDevices.getUserMedia({ audio: true }).then(
      s => {
        for (const t of s.getTracks()) t.stop();
        setMic('granted');
        return true;
      },
      err => {
        if (err?.name === 'NotAllowedError') setMic('denied');
        return false;
      },
    );
  // The first settings only set the baseline, so a reload doesn't ask again.
  let askSeen;
  ggs.onSettings(all => {
    const at = all._mic?.ask ?? null;
    if (askSeen !== undefined && at !== askSeen) ggs.mic.ask();
    askSeen = at;
  });

  // ---- keys ----
  // Key events inside our panels (data-ggs-ui) stop here, so GeoGuessr's hotkeys don't fire.
  for (const type of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(
      type,
      e => {
        const host = e.composedPath().find(n => n instanceof Element && n.hasAttribute('data-ggs-ui'));
        if (!host) return;
        e.stopImmediatePropagation();
      },
      true,
    );
  }
  ggs.isTyping = e => {
    const t = e.composedPath()[0];
    return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  };
  // ggs.hotkey(match, fn) returns an unregister function. Runs before GeoGuessr's own handlers.
  const hotkeys = new Set();
  ggs.hotkey = (match, fn) => {
    const h = { match, fn };
    hotkeys.add(h);
    return () => hotkeys.delete(h);
  };
  window.addEventListener(
    'keydown',
    e => {
      if (ggs.isTyping(e)) return;
      for (const h of hotkeys) {
        if (!h.match(e)) continue;
        e.preventDefault();
        e.stopImmediatePropagation();
        h.fn(e);
        return;
      }
    },
    true,
  );
})();

// ==================== src/core/maps.js ============================================
// Finds GeoGuessr's guess map (a Google Maps instance) and puts guesses on it. A guess is
// a synthetic 'click' on the map, so GeoGuessr's own click handler places it.
(() => {
  const ggs = globalThis.__ggs;

  const isGoogleMap = o =>
    o != null && typeof o === 'object' && typeof o.getDiv === 'function' && typeof o.panTo === 'function';

  // Class names are CSS-module hashed (guess-map_canvas__cvpqv), so match on the prefix. World
  // mode's hashes carry no names (_canvas_1ck0r_34), so its data-qa names come first. The map
  // element is the one whose React props hold the Google Map, so the canvas, not its container.
  const GUESS_MAP_SELECTORS = [
    '[data-qa="guess-map-canvas"]',
    '[class*="guess-map_canvas"]',
    '[data-qa="guess-map"]',
    '[class*="guess-map_"]',
  ];
  const GUESS_BUTTON_SELECTORS = ['[data-qa="perform-guess"]', 'button[class*="guess-map_guessButton"]'];
  const first = sels => sels.map(s => document.querySelector(s)).find(Boolean) ?? null;
  const guessMapElement = () => first(GUESS_MAP_SELECTORS);
  // Fallback for layouts whose button lost those markers: a button labelled Guess near the map.
  const GUESS_AREA =
    '[data-qa="guess-map"], [class*="guess-map_guessMap"], [class*="guess-map_container"],' +
    ' [class*="guess-map_root"]';
  const labelledGuess = () => {
    const area = guessMapElement()?.closest(GUESS_AREA) ?? document;
    return [...area.querySelectorAll('button')].find(b => /^\s*guess\s*$/i.test(b.textContent)) ?? null;
  };
  const guessButton = () => first(GUESS_BUTTON_SELECTORS) ?? labelledGuess();

  // ---- constructor hooks: see every Map / StreetViewPanorama GeoGuessr makes ----
  // hook('StreetViewPanorama', (instance, args) => ...). Wrapped once google.maps exists.
  // Callbacks also get the instances made before they registered.
  // name -> { fns, made: [[instance, args]] }. An instance whose element has left the page is
  // dropped from `made` when the next one is made, apart from the newest few (an element can
  // be put on the page after its map is made).
  const hooks = {};
  const KEEP = 5;
  const onPage = ([, args]) => !(args[0] instanceof Element) || args[0].isConnected;
  const tidy = made => made.filter((e, i) => i >= made.length - KEEP || onPage(e));
  const made = name => (hooks[name]?.made ?? []).map(([inst]) => inst);
  function hook(name, fn) {
    hooks[name] ??= { fns: [], made: [] };
    const h = hooks[name];
    h.fns.push(fn);
    for (const [inst, args] of h.made) fn(inst, args);
  }
  const hookTimer = setInterval(() => {
    const gm = window.google?.maps;
    if (!gm?.Map || !gm.StreetViewPanorama) return;
    clearInterval(hookTimer);
    for (const name of ['Map', 'StreetViewPanorama']) {
      hooks[name] ??= { fns: [], made: [] };
      const h = hooks[name];
      try {
        const Orig = gm[name];
        gm[name] = class extends Orig {
          constructor(...args) {
            super(...args);
            h.made = tidy(h.made);
            h.made.push([this, args]);
            for (const fn of h.fns) {
              try {
                fn(this, args);
              } catch (err) {
                ggs.log(`${name} hook failed`, err);
              }
            }
          }
        };
      } catch (err) {
        ggs.log(`could not hook google.maps.${name}`, err);
      }
    }
  }, 10);
  // GeoGuessr's StreetViewPanoramas, oldest first. An old one can live on after a remount and
  // still answer, so the one on screen is the newest that has a panorama.
  const panoramas = () => made('StreetViewPanorama');
  // [panorama, its container element] (StreetViewPanorama has no getDiv()).
  const panoramaEls = () => (hooks.StreetViewPanorama?.made ?? []).map(([p, args]) => [p, args[0]]);
  // The panorama shown in element el (its container, or inside or around it), newest first.
  const panoramaAt = el =>
    el
      ? (panoramaEls()
          .reverse()
          .find(([, e]) => e === el || e?.contains?.(el) || el.contains(e))?.[0] ?? null)
      : null;

  // StreetViewService data for a panorama id, shared by the scripts and kept for the last
  // PANO_KEEP panoramas. A failed lookup isn't kept, so the next one tries again.
  const PANO_KEEP = 100;
  const panoCache = new Map();
  function panoData(id) {
    if (!panoCache.has(id)) {
      const p = new window.google.maps.StreetViewService().getPanorama({ pano: id }).then(r => r.data);
      p.catch(() => panoCache.delete(id));
      panoCache.set(id, p);
      if (panoCache.size > PANO_KEEP) panoCache.delete(panoCache.keys().next().value);
    }
    return panoCache.get(id);
  }
  function panorama() {
    for (const p of panoramas().reverse()) {
      try {
        if (p.getPano()) return p;
      } catch {}
    }
    return null;
  }
  // The last spot clicked on any map this round, by the player or placeGuess, so a script
  // switched on mid-round knows where the pin already is. A shift-click takes it off.
  let last = null;
  hook('Map', m => {
    window.google.maps.event.addListener(m, 'click', e => {
      if (!e?.latLng) return;
      last = e.domEvent?.shiftKey
        ? null
        : { lat: e.latLng.lat(), lng: e.latLng.lng(), round: ggs.game?.roundKey() };
    });
  });
  const lastGuess = () =>
    last && last.round === ggs.game?.roundKey() ? { lat: last.lat, lng: last.lng } : null;

  // Walk up from the guess-map node through GeoGuessr's React fibers to a prop or hook
  // state holding the map.
  function fiberOf(el) {
    for (let node = el; node; node = node.parentElement) {
      const key = Object.keys(node).find(k => k.startsWith('__reactFiber$'));
      if (key) return node[key];
    }
    return null;
  }
  function mapInProps(props) {
    if (!props || typeof props !== 'object') return null;
    return Object.values(props).find(v => isGoogleMap(v)) ?? null;
  }
  function mapInHooks(fiber) {
    for (let h = fiber.memoizedState, i = 0; h && typeof h === 'object' && i < 40; h = h.next, i++) {
      const s = h.memoizedState;
      if (isGoogleMap(s)) return s;
      if (isGoogleMap(s?.current)) return s.current;
    }
    return null;
  }
  function mapFromFiber(el) {
    for (let f = fiberOf(el), depth = 0; f && depth < 40; f = f.return, depth++) {
      const map = mapInProps(f.memoizedProps) ?? mapInHooks(f);
      if (map) return map;
    }
    return null;
  }

  function findGuessMap() {
    const el = guessMapElement();
    if (!el) return null;
    return (
      mapFromFiber(el) ?? made('Map').find(m => el.contains(m.getDiv()) || m.getDiv().contains(el)) ?? null
    );
  }

  // placing() is true during our own click, so map-click listeners (core/aid.js) can tell
  // it from the player's.
  let placingNow = false;
  const placing = () => placingNow;
  function placeGuess(lat, lng, { pan = true } = {}) {
    const map = findGuessMap();
    if (!map) {
      throw new Error(
        guessMapElement() ? 'Found the guess map but not its Google Map' : 'No guess map on screen',
      );
    }
    const gm = window.google.maps;
    const latLng = new gm.LatLng(lat, lng);
    placingNow = true;
    try {
      gm.event.trigger(map, 'click', { latLng, domEvent: new MouseEvent('click'), stop() {} });
    } finally {
      placingNow = false;
    }
    if (pan) map.panTo(latLng);
  }

  // GeoGuessr takes a shift-click on the guess map as "remove the pin".
  function clearGuess() {
    const map = findGuessMap();
    if (!map) return;
    const gm = window.google.maps;
    placingNow = true;
    try {
      const domEvent = new MouseEvent('click', { shiftKey: true });
      gm.event.trigger(map, 'click', { latLng: map.getCenter(), domEvent, stop() {} });
    } finally {
      placingNow = false;
    }
  }

  function submitGuess() {
    const btn = guessButton();
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  }

  // Space is GeoGuessr's own "guess" key. Used when the button can't be found.
  function pressSpace() {
    for (const type of ['keydown', 'keyup']) {
      const init = { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true };
      document.body.dispatchEvent(new KeyboardEvent(type, init));
    }
  }

  // __ggs.maps.debug() in the console shows what was found.
  function debug() {
    const el = guessMapElement();
    const info = {
      googleMapsLoaded: !!window.google?.maps?.Map,
      guessMapElement: el,
      mapViaFiber: el && mapFromFiber(el),
      mapsSeenByHook: made('Map').length,
      guessButton: guessButton(),
      buttonsNearMap:
        [...(guessMapElement()?.closest(GUESS_AREA)?.querySelectorAll('button') ?? [])]
          .map(
            b =>
              `${b.dataset.qa ?? ''} "${b.textContent.trim().slice(0, 30)}"${b.disabled ? ' disabled' : ''}`,
          )
          .join(' | ') || null,
      path: location.pathname,
    };
    const shown = v => (v ? (v instanceof Element ? v.className || v.tagName : String(v)) : v);
    console.table(Object.fromEntries(Object.entries(info).map(([k, v]) => [k, shown(v)])));
    return info;
  }

  ggs.maps = {
    guessMapElement,
    findGuessMap,
    lastGuess,
    placeGuess,
    clearGuess,
    placing,
    submitGuess,
    pressSpace,
    guessButton,
    GUESS_AREA,
    panorama,
    panoramas,
    panoramaEls,
    panoramaAt,
    panoData,
    hook,
    debug,
  };
})();

// ==================== src/core/lock.js ============================================
// Locks on the Street View panorama, shared by the scripts: ggs.lock.zoom / pan / move /
// clickToGo (owner, on). clickToGo only turns Google's click-to-move off (mirror.js walks the
// other way itself). held(kind) says whether one holds. A lock holds while any owner asks for it,
// on every panorama, including ones made later. Each lock blocks the input (wheel, drag,
// keys, arrows) before the Maps API or GeoGuessr see it, and puts the view back if a change
// still gets through. setOptions is wrapped so GeoGuessr can't switch the controls back on.
(() => {
  const ggs = globalThis.__ggs;
  const KEYS = {
    zoom: ['+', '-', '=', '_', 'z', 'x', 'Z', 'X'],
    pan: ['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D'],
    move: ['ArrowUp', 'ArrowDown', 'w', 's', 'W', 'S', 'Backspace'],
  };
  const OPTS = {
    zoom: { scrollwheel: false, zoomControl: false, disableDoubleClickZoom: true },
    move: { clickToGo: false, linksControl: false },
    clickToGo: { clickToGo: false },
  };
  const owners = { zoom: new Set(), pan: new Set(), move: new Set(), clickToGo: new Set() };
  const on = kind => owners[kind].size > 0;
  // panorama -> { el, wanted: options GeoGuessr last asked for, held: { kind: undo }, raw }.
  // Weak, and walked through maps.js's list, which drops panoramas that left the page, so old
  // ones aren't kept alive here.
  const state = new WeakMap();
  const panos = () =>
    ggs.maps
      .panoramas()
      .filter(p => state.has(p))
      .map(p => [p, state.get(p)]);

  ggs.maps.hook('StreetViewPanorama', (p, args) => {
    const st = { el: args[0], wanted: { ...(args[1] ?? {}) }, held: {}, raw: p.setOptions.bind(p) };
    state.set(p, st);
    // Remembers what GeoGuessr wants so a lock can be undone, and keeps the locked values on top.
    const setOptions = st.raw;
    p.setOptions = o => {
      Object.assign(st.wanted, o);
      const forced = {};
      for (const kind of Object.keys(OPTS)) if (on(kind)) Object.assign(forced, OPTS[kind]);
      const kept = Object.keys(o)
        .filter(k => k in forced)
        .map(k => [k, forced[k]]);
      return setOptions({ ...o, ...Object.fromEntries(kept) });
    };
    apply(p);
  });

  const ev = () => window.google?.maps?.event;
  const locks = {
    zoom(p, st) {
      // Held at the zoom the panorama opened with, or at ggs.lock.zoomTo's level
      // (as far as the API allows).
      const hold = () => {
        if (zoomAt != null) {
          // st.before is put back when zoomTo lets go.
          st.before ??= p.getZoom();
          p.setZoom(zoomAt);
        }
        return p.getZoom();
      };
      let zoom = hold();
      const a = ev().addListener(p, 'pano_changed', () => {
        zoom = hold();
      });
      const b = ev().addListener(p, 'zoom_changed', () => {
        if (p.getZoom() !== zoom) p.setZoom(zoom);
      });
      st.raw(OPTS.zoom);
      return () => {
        a.remove();
        b.remove();
        restore(st, OPTS.zoom);
      };
    },
    pan(p) {
      // Held at the view the panorama opened with, or level at ggs.lock.face's heading.
      // tiles.js's redraw nudge is put back like anything else.
      const opened = () => (facing == null ? p.getPov() : { heading: facing, pitch: 0 });
      let pov = opened();
      if (facing != null) p.setPov(pov);
      const a = ev().addListener(p, 'pano_changed', () => {
        pov = opened();
        if (facing != null) p.setPov(pov);
      });
      const b = ev().addListener(p, 'pov_changed', () => {
        const now = p.getPov();
        // Only heading and pitch go back. getPov() has no zoom here, and setPov rejects zoom: NaN.
        if (now.heading !== pov.heading || now.pitch !== pov.pitch) {
          p.setPov({ heading: pov.heading, pitch: pov.pitch });
        }
      });
      return () => {
        a.remove();
        b.remove();
      };
    },
    move(_p, st) {
      st.raw(OPTS.move);
      return () => restore(st, OPTS.move);
    },
    clickToGo(_p, st) {
      st.raw(OPTS.clickToGo);
      return () => restore(st, OPTS.clickToGo);
    },
  };
  // Whether GeoGuessr itself allows an option on a panorama (one it never set counts as
  // allowed), for core/mirror.js.
  const gameAllows = (p, key) => state.get(p)?.wanted[key] !== false;

  // A released lock puts its options back to what GeoGuessr asked for, except ones another
  // lock still holds.
  function restore(st, keys) {
    const held = {};
    for (const kind of Object.keys(OPTS)) if (on(kind)) Object.assign(held, OPTS[kind]);
    const back = {};
    for (const k of Object.keys(keys)) {
      if (!(k in held)) back[k] = st.wanted[k] ?? k !== 'disableDoubleClickZoom';
    }
    st.raw(back);
  }
  function hold(p, st, kind) {
    try {
      st.held[kind] = locks[kind](p, st);
    } catch (err) {
      ggs.log(`lock ${kind} failed`, err);
    }
  }
  function release(st, kind) {
    try {
      st.held[kind]();
    } catch {}
    delete st.held[kind];
  }
  function apply(p) {
    const st = state.get(p);
    for (const kind of Object.keys(locks)) {
      if (on(kind) && !st.held[kind]) hold(p, st, kind);
      else if (!on(kind) && st.held[kind]) release(st, kind);
    }
  }

  // ---- input, swallowed at the window in the capture phase ----
  // Registered at document_start, so these run before GeoGuessr's and the Maps API's handlers.
  // Our own sheets over the panorama (core/view.js, scratch's foil) keep their input.
  const inPano = t => !t?.closest?.('[data-ggs-view]') && panos().some(([, st]) => st.el?.contains?.(t));
  const stop = e => {
    e.stopImmediatePropagation();
    e.preventDefault();
  };
  window.addEventListener(
    'keydown',
    e => {
      if (ggs.isTyping(e)) return;
      for (const kind of Object.keys(KEYS)) if (on(kind) && KEYS[kind].includes(e.key)) return stop(e);
    },
    true,
  );
  // Zoom: the wheel and pinches over the panorama.
  const stopZoom = e => {
    if (on('zoom') && inPano(e.target)) stop(e);
  };
  window.addEventListener('wheel', stopZoom, { capture: true, passive: false });
  window.addEventListener('dblclick', stopZoom, true);
  for (const t of ['gesturestart', 'gesturechange']) window.addEventListener(t, stopZoom, true);
  // Pan: dragging on the panorama. The press and release still go through, so the arrows
  // (and clicking to move) work when moving is allowed.
  let dragging = false;
  for (const t of ['pointerdown', 'mousedown', 'touchstart']) {
    window.addEventListener(
      t,
      e => {
        if (inPano(e.target)) dragging = true;
      },
      true,
    );
  }
  for (const t of ['pointerup', 'mouseup', 'touchend', 'touchcancel', 'pointercancel']) {
    window.addEventListener(
      t,
      () => {
        dragging = false;
      },
      true,
    );
  }
  for (const t of ['pointermove', 'mousemove', 'touchmove']) {
    window.addEventListener(
      t,
      e => {
        if (dragging && (on('pan') || (t === 'touchmove' && on('zoom') && e.touches?.length > 1))) stop(e);
      },
      { capture: true, passive: false },
    );
  }

  const set = kind => (owner, want) => {
    if (want) owners[kind].add(owner);
    else owners[kind].delete(owner);
    for (const [p] of panos()) apply(p);
  };
  // face(owner, heading | null): a pan lock that also turns every panorama to that heading.
  let facing = null;
  function face(owner, heading) {
    facing = heading;
    // Let go of each pan lock so it's held again below at the new heading.
    for (const [, st] of panos()) {
      if (st.held.pan) {
        st.held.pan();
        delete st.held.pan;
      }
    }
    set('pan')(owner, heading != null);
    for (const [p] of panos()) apply(p);
  }
  // zoomTo(owner, level | null): a zoom lock that also sets every panorama to that zoom.
  // null puts each back to the zoom it had, so No zoom doesn't keep it there.
  let zoomAt = null;
  function zoomTo(owner, level) {
    zoomAt = level;
    for (const [p, st] of panos()) {
      // Let go so it's held again below at the new level.
      if (st.held.zoom) {
        st.held.zoom();
        delete st.held.zoom;
      }
      if (level == null && st.before != null) {
        try {
          p.setZoom(st.before);
        } catch {}
        delete st.before;
      }
    }
    set('zoom')(owner, level != null);
  }
  ggs.lock = {
    zoom: set('zoom'),
    pan: set('pan'),
    move: set('move'),
    clickToGo: set('clickToGo'),
    face,
    zoomTo,
    held: on,
    gameAllows,
  };
})();

// ==================== src/core/game.js ============================================
// Which game is open, on which map, and whether it's competitive. Reads geoguessr.com's
// own game API with the player's session. Nothing is sent anywhere else.
(() => {
  const ggs = globalThis.__ggs;

  const ROUTES = [
    [/\/game\/([^/?#]+)/, 'standard', t => `/api/v3/games/${t}`],
    [/\/challenge\/([^/?#]+)/, 'challenge', t => `/api/v3/challenges/${t}`],
    [/\/(?:team-)?duels\/([^/?#]+)/, 'duels', t => `https://game-server.geoguessr.com/api/duels/${t}`],
    [
      /\/battle-royale\/([^/?#]+)/,
      'battle-royale',
      t => `https://game-server.geoguessr.com/api/battle-royale/${t}`,
    ],
  ];

  // Party games play under /party/... without the game id in the address. The id is taken
  // from the page's last request to /api/v4/parties/v2/<party>/game/<id> or the duels API.
  // This only reads the browser's own list of requests the page made.
  const DUEL_REQUEST = /geoguessr\.com\/api\/(?:v4\/parties\/v2\/[^/]+\/game|(?:team-)?duels)\/([^/?#]+)/;
  let partyDuel = null;
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        const m = e.name.match(DUEL_REQUEST);
        if (m) partyDuel = m[1];
      }
    }).observe({ type: 'resource', buffered: true });
  } catch {}

  function context() {
    for (const [re, mode, api] of ROUTES) {
      const m = location.pathname.match(re);
      if (m) return { mode, token: m[1], api: api(m[1]) };
    }
    if (partyDuel && /^\/party(\/|$)/.test(location.pathname)) {
      const api = `https://game-server.geoguessr.com/api/duels/${partyDuel}`;
      return { mode: 'duels', token: partyDuel, api };
    }
    return null;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // A network or server failure is marked `transient`: worth trying again, not a sign that
  // GeoGuessr's game data has changed.
  const fetchGame = async ctx => {
    const r = await fetch(ctx.api, { credentials: 'include' }).catch(err => {
      throw Object.assign(err, { transient: true });
    });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { transient: true });
    return r.json();
  };

  // Standard games have { map: "<id>", mapName }, challenges { map: { name } },
  // duels { options: { map } }.
  function pickMap(j) {
    const m = j?.options?.map ?? j?.map;
    if (typeof m === 'string') return { id: m, name: j.mapName ?? m };
    if (m && typeof m === 'object') {
      return { id: m.slug ?? m.id ?? m.mapId ?? null, name: m.name ?? j.mapName ?? null };
    }
    return j?.mapName ? { id: null, name: j.mapName } : null;
  }
  // token -> Promise<{ id, name } | null>
  const mapCache = new Map();
  function mapInfo() {
    const ctx = context();
    if (!ctx) return Promise.resolve(null);
    if (!mapCache.has(ctx.token)) {
      const p = fetchGame(ctx).then(pickMap);
      // a failed lookup isn't kept, so the next one tries again
      p.catch(() => mapCache.delete(ctx.token));
      mapCache.set(ctx.token, p);
    }
    return mapCache.get(ctx.token);
  }

  // The current round is the game token plus how many times the guess map has appeared.
  // GeoGuessr's round counter markup keeps changing, so it isn't read. The map can blink out
  // for a moment mid-round, so it only counts as gone after GONE_MS.
  // The map is checked on every roundKey() call as well as on the timer, so a new round's key
  // is there the moment its map is. A key read from the timer alone lagged up to 200 ms, and
  // scripts briefly treated the new round as the old one (scratch showed it through old holes).
  const GONE_MS = 1000;
  let entries = 0;
  let entryToken = null;
  let hadMap = false;
  let goneSince = 0;
  function watchMap() {
    const token = context()?.token ?? null;
    const hasMap = !!ggs.maps.guessMapElement();
    if (token !== entryToken) {
      entryToken = token;
      entries = 0;
      hadMap = false;
      holding = false;
      forgetOtherGames(token);
      ggs.debug(`round key reset: token ${token}`);
    }
    if (hasMap) {
      onMap();
      hadMap = true;
      goneSince = 0;
    } else if (hadMap) {
      goneSince ||= Date.now();
      if (Date.now() - goneSince > GONE_MS) hadMap = false;
    }
  }
  setInterval(watchMap, 200);
  const currentKey = () => `${context()?.token}|${entries}`;
  const roundKey = () => {
    watchMap();
    return currentKey();
  };

  // The guess map coming back is a new round, except in a duel the player has already guessed
  // in. There it's back from spectating the other player, so the round only moves on once the
  // Street View is at a different round of the game. While the Street View has no position
  // (it's being remade) that can't be told, so it waits, up to UNSURE_MS.
  const UNSURE_MS = 5000;
  let holding = false;
  let backAt = 0;
  function onMap() {
    if (hadMap && !holding) return;
    if (!hadMap) backAt = Date.now();
    const held = sameGuessedRound();
    if (!hadMap) holding = held;
    if (held) return;
    holding = false;
    entries++;
    ggs.debug(`round key ${currentKey()}`);
  }

  // The round the player guessed in: { key, n, looking } (n is the duel round, when known;
  // looking while it's being fetched).
  let guessedIn = null;
  // watchMap() (through onMap) uses isGuessed, which reads the key without checking the map again.
  const isGuessed = () => guessedIn?.key === currentKey();
  const guessed = () => guessedIn?.key === roundKey();
  function sameGuessedRound() {
    if (!isGuessed()) return false;
    // Back from spectating before the round list came: the first round of a game, when no
    // script asked for the location. It's the same round until the list says otherwise.
    if (guessedIn.n == null) return guessedIn.looking;
    if (!streetViewSpot()) return Date.now() - backAt < UNSURE_MS;
    return spotRound() === guessedIn.n;
  }

  // A guess: GeoGuessr's Guess button clicked (by the player or a board), or Space with a
  // pin down. Disabled buttons get no clicks. Heard as the event bubbles out, so a press that
  // core/aid.js held back (a beforeGuess hook: Ocean only, Lag's slow guess) doesn't count.
  // Whether it hit the button is noted on the way in: World mode takes the button off the page
  // while the click is still on its way out.
  const onButton = new WeakSet();
  addEventListener(
    'click',
    e => {
      if (ggs.maps.guessButton()?.contains(e.target)) onButton.add(e);
    },
    true,
  );
  addEventListener('click', e => {
    if (onButton.has(e)) noteGuess();
  });
  addEventListener('keydown', e => {
    if (e.code === 'Space' && !ggs.isTyping(e) && ggs.maps.lastGuess()) noteGuess();
  });
  // In a duel the round guessed in has to be known, or coming back from spectating would look
  // like a new round. With no round list yet (no script has asked for the location) it's
  // fetched, a few times if need be. A failed fetch leaves the last list alone.
  const GUESS_TRIES = 3;
  async function noteGuess() {
    const g = { key: roundKey(), n: spotRound(), looking: false };
    guessedIn = g;
    const ctx = context();
    if (ctx?.mode !== 'duels') return;
    g.looking = true;
    for (let tries = 0; tries < GUESS_TRIES && guessedIn === g && g.n == null; tries++) {
      if (tries) await sleep(1000);
      const j = await fetchGame(ctx).catch(() => null);
      if (j?.rounds) duelList = { token: ctx.token, rounds: j.rounds };
      g.n = spotRound();
    }
    g.looking = false;
  }

  // { n, total, lat, lng } in standard games and friendly party duels. total is null in duels,
  // which run until someone's out. Scripts may use the location for gameplay (draw-guess's
  // boost, radio's station pick, core/aid.js) but never show it before the guess. Duels only
  // answer once competitive() has confirmed a friendly game, so ranked duels never get one.
  // One lookup per round, shared by every script so they all agree. A failed lookup isn't
  // kept, so the next call tries again. whyNoRound() says why it failed, in words for the
  // player. Nothing is guessed: a location that can't be confirmed is no location, since a
  // wrong one would quietly spoil the round.
  // roundKey -> Promise<round | null>
  const roundCache = new Map();
  let noRoundWhy = '';
  function round() {
    const key = roundKey();
    if (!roundCache.has(key)) {
      roundCache.set(
        key,
        lookupRound(key).then(
          r => {
            if (!r) roundCache.delete(key);
            return r;
          },
          err => {
            roundCache.delete(key);
            if (err.transient) return noRound("Couldn't reach GeoGuessr, trying again");
            return broken(`game data: ${err.message}`);
          },
        ),
      );
    }
    return roundCache.get(key);
  }
  const whyNoRound = () => noRoundWhy;
  const noRound = why => {
    noRoundWhy = why;
    ggs.log(`no round location: ${why}`);
    return null;
  };
  // Not one of the expected cases (not in a game, competitive...): GeoGuessr has most likely
  // changed its game data, which needs a fix.
  const broken = why => {
    noRound("Couldn't read this round's location. GeoGuessr may have changed something, please tell Orlando");
    ggs.log(`round location broken: ${why}`);
    return null;
  };

  // Lookups that wait on the Street View try once a second this many times.
  const TRIES = 20;
  // token -> Map(round number -> the roundKey it was handed out for), so a round already
  // handed out to an earlier roundKey is never handed out again as a new one.
  const handedOut = new Map();
  const handedTo = (token, n) => handedOut.get(token)?.get(n);
  function handOutTo(token, n, key) {
    if (!handedOut.has(token)) handedOut.set(token, new Map());
    handedOut.get(token).set(n, key);
  }
  // How far the Street View can be from a round's location and still be that round
  // (the player may have moved a little before the lookup).
  const SAME_SPOT_KM = 50;
  // { token, rounds }: the last duel round list fetched.
  let duelList = null;

  async function lookupRound(key) {
    const ctx = context();
    if (!ctx) return noRound('Not in a game');
    if (ctx.mode === 'standard') return standardRound(ctx, key);
    if (ctx.mode !== 'duels') return noRound(`Not available in ${ctx.mode} games`);
    const c = await competitive();
    if (c.competitive)
      return noRound(c.retry ? "Couldn't check this game yet, trying again" : 'Off in competitive games');
    return duelRound(ctx, key);
  }

  // The game data names the round, and its location must be where the Street View is. At a
  // round's start either can still be on the last round for a moment (and agree on it), so
  // both are read again until they agree on a round not handed out before. A round already
  // handed out is taken again only after STALE_TRIES with the game data and a known Street
  // View position both still on it: then it is this round, and the round key moved on
  // without a new round (the guess map was remade).
  const STALE_TRIES = 8;
  async function standardRound(ctx, key) {
    let r = null;
    for (let tries = 0; tries < TRIES; tries++) {
      if (tries) await sleep(1000);
      if (roundKey() !== key) return noRound('Moved on while waiting');
      r = currentRound(await fetchGame(ctx));
      if (!r) return broken('standard game data has no current round');
      if (usable(r, ctx.token, key, tries)) {
        handOutTo(ctx.token, r.n, key);
        return r;
      }
    }
    return broken(`round ${r.n} is not where the Street View is`);
  }
  function usable(r, token, key, tries) {
    const fresh = [undefined, key].includes(handedTo(token, r.n));
    const settled = tries >= STALE_TRIES && !!streetViewSpot();
    return agrees(r) && (fresh || settled);
  }
  // No Street View position to check against: the game data's own round number stands.
  function agrees(r) {
    const spot = streetViewSpot();
    return !spot || ggs.geo.distance(spot, r) <= SAME_SPOT_KM;
  }
  function currentRound(j) {
    const n = j?.round;
    const cur = j?.rounds?.[n - 1];
    if (!(n > 0) || typeof cur?.lat !== 'number' || typeof cur?.lng !== 'number') return null;
    return { n, total: j.roundCount, lat: cur.lat, lng: cur.lng };
  }

  // Duel rounds are found by place, not by currentRoundNumber. In party duels the game data
  // is a snapshot from when the game was made: status "Created" and currentRoundNumber 1 all
  // game, with every round's location listed up front. So the round is the listed one nearest
  // the Street View on screen. At a round's start the panorama can still be the last round's
  // for a moment, so a round already handed out for an earlier roundKey is waited on, up to
  // TRIES times. If the Street View is still at that round's place after all that, it is this
  // round (the round key moved on without a new round), so it's handed out again.
  async function duelRound(ctx, key) {
    let found = { why: 'no duel data' };
    let j;
    for (let tries = 0; tries < TRIES; tries++) {
      if (roundKey() !== key) return noRound('Moved on while waiting');
      // The round list only needs fetching again if no round matched (a live duel lists
      // each round as it starts). Waiting on the Street View is then just a position check.
      if (!found.round) {
        j = await fetchGame(ctx);
        duelList = { token: ctx.token, rounds: j?.rounds ?? [] };
      }
      found = duelRoundAt(streetViewSpot(), j, ctx.token, key);
      if (found.round && !found.stale) break;
      await sleep(1000);
    }
    ggs.debug(`duel lookup for ${key}: round ${found.round?.n} stale=${!!found.stale}`);
    return handOut(found, ctx.token, key);
  }

  function handOut({ round, why, stale }, token, key) {
    if (!round) return broken(why);
    if (stale) ggs.log(`duel round ${round.n}: the Street View stayed on it, so it's this round`);
    handOutTo(token, round.n, key);
    return round;
  }

  // The duel round the Street View is at, from the round list, or null.
  function spotRound() {
    const spot = streetViewSpot();
    if (!spot || duelList?.token !== context()?.token) return null;
    const best = nearestRound(spot, duelList.rounds);
    return best && best.km <= SAME_SPOT_KM ? best.n : null;
  }

  // Where the Street View on screen is.
  function streetViewSpot() {
    const p = ggs.maps.panorama()?.getPosition();
    return p ? { lat: p.lat(), lng: p.lng() } : null;
  }

  // The listed duel round nearest the Street View: { round, stale } or { why }. stale means
  // it was handed out for an earlier roundKey.
  function duelRoundAt(spot, j, token, key) {
    if (!spot) return { why: 'no Street View position yet' };
    const best = nearestRound(spot, j?.rounds ?? []);
    if (!best || best.km > SAME_SPOT_KM) return { why: 'no duel round near the Street View' };
    const was = handedTo(token, best.n);
    const stale = was !== undefined && was !== key;
    return { round: { n: best.n, total: null, lat: best.lat, lng: best.lng }, stale };
  }

  // { n, lat, lng, km } of the round whose location is nearest spot, or null.
  function nearestRound(spot, rounds) {
    let best = null;
    for (const r of rounds) {
      const p = r.panorama ?? r;
      if (typeof p?.lat !== 'number') continue;
      const km = ggs.geo.distance(spot, p);
      if (!best || km < best.km) best = { n: r.roundNumber, lat: p.lat, lng: p.lng, km };
    }
    return best;
  }

  const roundLocation = () =>
    round().then(r => (typeof r?.lat === 'number' ? { lat: r.lat, lng: r.lng } : null));

  // ---- competitive guard ----
  // Party and ranked duels share /duels/<id> URLs, so two signals decide. One is the lobby you
  // came through (/party or /join vs matchmaking pages), the other is party/rated fields in the
  // game data. Anything not clearly friendly counts as competitive. The lobby only counts for
  // games reached straight from it: any other page (home, profile...) on the way forgets it, so
  // a ranked duel opened later from a link isn't taken for the party's.
  const COMPETITIVE_PAGES = /^\/(multiplayer|competitive|ranked|quick-play|matchmaking)(\/|$)/;
  const PARTY_PAGES = /^\/(party|join)(\/|$)/;
  // World mode has public leaderboards, so it counts as competitive too.
  const LEADERBOARD_PAGES = /^\/world(\/|$)/;
  const LOBBY_KEY = 'ggs-lobby';

  function noteLobby(path = location.pathname) {
    const lobby = PARTY_PAGES.test(path) ? 'party' : COMPETITIVE_PAGES.test(path) ? 'competitive' : null;
    // a game page keeps the lobby it came from
    if (!lobby && ROUTES.some(([re]) => re.test(path))) return;
    try {
      if (lobby) sessionStorage.setItem(LOBBY_KEY, lobby);
      else sessionStorage.removeItem(LOBBY_KEY);
    } catch {}
  }

  function readLobby() {
    try {
      return sessionStorage.getItem(LOBBY_KEY);
    } catch {
      return null;
    }
  }

  // The rated and party signs in the game data, wherever GeoGuessr has put them.
  function gameSigns(j) {
    const o = j?.options ?? {};
    const types = [j?.gameContext?.type, o.gameContext?.type];
    const flags = [j?.isRated, o.isRated, j?.competitive, o.competitive, j?.isRanked, o.isRanked];
    const ids = [j?.partyId, o.partyId, j?.party, j?.lobbyId, o.lobbyId, j?.gameContext?.partyId];
    return {
      rated: flags.some(v => v === true) || types.some(t => /rank|competitive|matchmak/i.test(t ?? '')),
      party: ids.some(Boolean) || types.some(t => /party|private|friend/i.test(t ?? '')),
    };
  }

  // Without game data nothing is confirmed, so it counts as competitive (and isn't kept, so
  // the next check tries again).
  async function checkGame(ctx) {
    const lobby = readLobby();
    const j = await fetchGame(ctx).catch(() => null);
    if (!j) return { competitive: true, why: `${ctx.mode}: no game data`, retry: true };
    const { rated, party } = gameSigns(j);
    const why = `${ctx.mode}: lobby=${lobby ?? '?'} party-field=${party} rated-field=${rated}`;
    if (rated) return { competitive: true, why };
    return { competitive: !(party || lobby === 'party'), why };
  }

  // token -> Promise<{ competitive, why }>
  const guardCache = new Map();
  function competitive() {
    const path = location.pathname;
    if (COMPETITIVE_PAGES.test(path)) {
      return Promise.resolve({ competitive: true, why: 'matchmaking page' });
    }
    if (LEADERBOARD_PAGES.test(path)) {
      return Promise.resolve({ competitive: true, why: 'World mode (leaderboards)' });
    }
    const ctx = context();
    if (!ctx || ctx.mode === 'standard' || ctx.mode === 'challenge') {
      return Promise.resolve({ competitive: false, why: ctx ? `${ctx.mode} game` : 'not in a game' });
    }
    if (!guardCache.has(ctx.token)) {
      const check = checkGame(ctx);
      guardCache.set(ctx.token, check);
      check.then(c => c.retry && guardCache.delete(ctx.token));
    }
    return guardCache.get(ctx.token);
  }

  // A new game: what was kept about earlier ones goes, so a long session doesn't pile it up.
  function forgetOtherGames(token) {
    roundCache.clear();
    for (const cache of [mapCache, handedOut, guardCache]) {
      for (const t of [...cache.keys()]) if (t !== token) cache.delete(t);
    }
  }

  ggs.game = { context, roundKey, guessed, whyNoRound, mapInfo, roundLocation, competitive, noteLobby };
})();

// ==================== src/core/ui.js ==============================================
// Floating, draggable panel in a shadow root, so GeoGuessr's CSS can't reach it.
// Its position is remembered per panel id.
(() => {
  const ggs = globalThis.__ggs;

  const BASE_CSS = `
    :host { all: initial; position: fixed; left: 16px; top: 120px; z-index: 2147483000; }
    :host([hidden]) { display: none !important; }
    .panel { width: 260px; font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #fff;
             background: rgba(20, 16, 48, .9); border: 1px solid rgba(255, 255, 255, .14);
             border-radius: 12px; box-shadow: 0 12px 30px -10px rgba(0, 0, 0, .6);
             backdrop-filter: blur(8px); overflow: hidden; }
    .head { padding: 7px 12px; font-size: 11px; font-weight: 700; letter-spacing: .08em;
            text-transform: uppercase; color: rgba(255, 255, 255, .6); background: rgba(255, 255, 255, .05);
            cursor: grab; user-select: none; }
    .head:active { cursor: grabbing; }
    .body { padding: 10px 12px 12px; }
  `;

  // The last-used panel sits on top.
  let zTop = 2147483000;

  function panel({ id, title, html = '', css = '', pos = { x: 16, y: 120 } }) {
    const host = document.createElement('div');
    host.setAttribute('data-ggs-ui', id);
    const front = () => {
      host.style.zIndex = String(++zTop);
    };
    host.addEventListener('pointerdown', front, true);
    const root = host.attachShadow({ mode: 'open' });
    ggs.html(
      root,
      `<style>${BASE_CSS}${css}</style>
      <div class="panel"><div class="head">${title}</div><div class="body">${html}</div></div>`,
    );
    document.body.append(host);

    const posKey = `ggs-pos-${id}`;
    const place = (x, y) => {
      host.style.left = `${Math.max(0, Math.min(x, innerWidth - host.offsetWidth))}px`;
      host.style.top = `${Math.max(0, Math.min(y, innerHeight - 30))}px`;
    };
    const saved = ggs.store.get(posKey, pos);
    place(saved.x, saved.y);

    const head = root.querySelector('.head');
    head.addEventListener('pointerdown', e => {
      // A button in the header (close) gets the click, not a drag.
      if (e.target.closest('button')) return;
      const r = host.getBoundingClientRect();
      const dx = e.clientX - r.left;
      const dy = e.clientY - r.top;
      head.setPointerCapture(e.pointerId);
      const move = ev => place(ev.clientX - dx, ev.clientY - dy);
      const up = () => {
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', up);
        const b = host.getBoundingClientRect();
        ggs.store.set(posKey, { x: b.left, y: b.top });
      };
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
    });

    return {
      host,
      root,
      $: sel => root.querySelector(sel),
      show(visible) {
        host.hidden = !visible;
      },
      front,
      // Pulls the panel back on screen, e.g. after it grew.
      clamp() {
        const r = host.getBoundingClientRect();
        place(r.left, Math.min(r.top, innerHeight - host.offsetHeight - 8));
      },
      get visible() {
        return !host.hidden;
      },
      destroy() {
        host.remove();
      },
    };
  }

  ggs.ui = { panel };
})();

// ==================== src/core/tiles.js ===========================================
// The one WebGL hook. The Maps API uploads every Street View tile from an <img> with
// texImage2D or texSubImage2D, and this wraps both. It also wraps generateMipmap, to know
// which textures need it again after a re-upload, and deleteTexture, to know which are gone.
//
// Each tile upload gets a record ({ gl, name, args, url, key, img, tex, ... }). The registered
// filters (redraw, lying-signs, gradient) then get a turn, in order, to swap the source for a
// canvas. A filter that needs time can keep the record and push a new source into the same
// texture later with reupload(rec, source, order): the filters after its own order get their
// turn on it first, so a late tile still gets every later effect. Other uploads pass straight
// through.
// The API never re-uploads a tile already on screen. So replay() loads every remembered tile
// again (from the browser cache) and runs it through the same path. That's how switching a
// script on or off mid-round takes effect.
//
// Chaos mode makes that instant by preparing a little before it switches something.
// preload() fetches and decodes every remembered tile, so the next replay doesn't wait.
// prerender(fn) runs the panorama on screen through fn ahead of time, one tile per idle
// slice, for a filter to hand out during its first replay.
(() => {
  const ggs = globalThis.__ggs;
  // Records kept. Zoom 4 is 512 tiles per panorama.
  const MAX = 1200;
  const records = [];
  const mipTex = new WeakSet();
  // [{ fn, order }], lowest order first.
  const filters = [];
  // prototype -> the unwrapped { texImage2D, texSubImage2D }.
  const orig = new Map();

  // filter((rec, source) => source, order). source is the <img> or an earlier filter's result.
  function filter(fn, order = 0) {
    filters.push({ fn, order });
    filters.sort((a, b) => a.order - b.order);
  }
  // A record is live while its texture exists and nothing newer has gone into the same slot.
  // A record replaced by a later upload is marked stale, so a filter finishing late can't
  // write an old tile over the one now on screen. Deleted textures are noted as the game
  // deletes them. gl.isTexture would wait on the GPU process, hundreds of times a replay.
  const deleted = new WeakSet();
  const live = rec => !rec.stale && !deleted.has(rec.tex) && !rec.gl.isContextLost();

  function makeRecord(gl, name, args, img) {
    const url = img.currentSrc || img.src;
    if (!ggs.TILE.test(url)) return null;
    const [target, param] = ggs.glBinding(gl, args[0]);
    const tex = gl.getParameter(param);
    if (!tex) return null;
    return {
      gl,
      name,
      args,
      url,
      img,
      tex,
      target,
      key: ggs.tileKey(url),
      crossOrigin: img.crossOrigin,
      referrerPolicy: img.referrerPolicy,
      flip: gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),
      premul: gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),
    };
  }
  function remember(rec) {
    // One record per (texture, face, level, offset). A re-upload replaces the older one.
    const same = r =>
      r.gl === rec.gl &&
      r.tex === rec.tex &&
      r.name === rec.name &&
      r.args[0] === rec.args[0] &&
      r.args[1] === rec.args[1] &&
      (rec.name !== 'texSubImage2D' || (r.args[2] === rec.args[2] && r.args[3] === rec.args[3]));
    const i = records.findIndex(same);
    if (i >= 0) records.splice(i, 1)[0].stale = true;
    records.push(rec);
    if (records.length > MAX) records.splice(0, records.length - MAX);
  }
  // What goes into WebGL right now for this upload.
  function handle(rec) {
    remember(rec);
    return runFilters(rec, rec.img);
  }
  // The filters after order `after` on this source, in order.
  function runFilters(rec, source, after = -Infinity) {
    for (const f of filters) {
      if (f.order <= after) continue;
      try {
        source = f.fn(rec, source) ?? source;
      } catch (err) {
        ggs.log('tiles: filter failed', err);
      }
    }
    return source;
  }

  // Later upload of `source` into the texture a record went to, with the same arguments.
  function upload(rec, source) {
    const { gl } = rec;
    if (!live(rec)) return false;
    const [, param] = ggs.glBinding(gl, rec.target);
    const prevTex = gl.getParameter(param);
    const prevFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    const prevPremul = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
    gl.bindTexture(rec.target, rec.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, rec.flip);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, rec.premul);
    try {
      const proto =
        gl instanceof WebGL2RenderingContext
          ? WebGL2RenderingContext.prototype
          : WebGLRenderingContext.prototype;
      orig.get(proto)[rec.name].call(gl, ...rec.args, source);
      if (mipTex.has(rec.tex)) gl.generateMipmap(rec.target);
    } finally {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, prevFlip);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, prevPremul);
      gl.bindTexture(rec.target, prevTex);
    }
    return true;
  }
  // A filter's late result for a record: the filters after `fromOrder` run on it, then it goes
  // up. Those filters see the same record again, as on a replay, and may keep it to send their
  // own late result the same way.
  function reupload(rec, source, fromOrder) {
    if (!live(rec)) return false;
    return upload(rec, runFilters(rec, source, fromOrder));
  }

  function wrapUpload(P, name) {
    const fn = P[name];
    if (!orig.has(P)) orig.set(P, {});
    orig.get(P)[name] ??= fn;
    P[name] = function (...a) {
      const i = a.length - 1;
      if (a[i] instanceof HTMLImageElement) {
        try {
          const rec = makeRecord(this, name, a.slice(0, i), a[i]);
          if (rec) a[i] = handle(rec);
        } catch (err) {
          ggs.log('tiles: hook failed', err);
        }
      }
      return fn.apply(this, a);
    };
  }
  function install() {
    for (const P of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      for (const name of ['texImage2D', 'texSubImage2D']) wrapUpload(P, name);
      const del = P.deleteTexture;
      P.deleteTexture = function (tex) {
        if (tex) deleted.add(tex);
        return del.call(this, tex);
      };
      const gen = P.generateMipmap;
      P.generateMipmap = function (target) {
        try {
          mipTex.add(this.getParameter(ggs.glBinding(this, target)[1]));
        } catch {}
        return gen.call(this, target);
      };
    }
  }
  try {
    install();
  } catch (err) {
    ggs.log('tiles: hook failed', err);
  }

  // The renderer only redraws on a view change, so nudge it after an upload. It gets a heading
  // change held for a frame and a mouse move over the canvas, since either alone can be swallowed.
  async function repaint(panoId) {
    const nudged = nudge(panoId);
    await new Promise(r => requestAnimationFrame(r));
    for (const [p, pov] of nudged) {
      try {
        p.setPov(pov);
      } catch {}
    }
    moveMouse();
  }
  // Turns each panorama (or only panoId) a touch. Returns [panorama, its pov before].
  function nudge(panoId) {
    const nudged = [];
    for (const p of ggs.maps.panoramas()) {
      try {
        if (panoId && p.getPano() !== panoId) continue;
        const pov = p.getPov();
        p.setPov({ ...pov, heading: pov.heading + 0.05 });
        nudged.push([p, pov]);
      } catch {}
    }
    return nudged;
  }
  function moveMouse() {
    for (const c of document.querySelectorAll('canvas')) {
      const r = c.getBoundingClientRect();
      // The guess map and our own canvases are small or hidden.
      if (r.width < 200 || r.height < 200) continue;
      const init = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      c.dispatchEvent(new MouseEvent('mousemove', init));
      c.dispatchEvent(new PointerEvent('pointermove', init));
    }
  }

  // A fresh, decoded copy of a remembered tile from the browser cache.
  // Kept until the next replay uses it.
  // url -> Promise<img | null>
  const loaded = new Map();
  function load(r) {
    if (!loaded.has(r.url)) {
      const img = new Image();
      if (r.crossOrigin != null) img.crossOrigin = r.crossOrigin;
      if (r.referrerPolicy) img.referrerPolicy = r.referrerPolicy;
      img.src = r.url;
      loaded.set(
        r.url,
        img.decode().then(
          () => img,
          () => null,
        ),
      );
      if (loaded.size > MAX) loaded.delete(loaded.keys().next().value);
    }
    return loaded.get(r.url);
  }
  function preload() {
    records.filter(live).forEach(load);
  }

  // The live tiles of the newest panorama, the ones on screen first (closest zoom, newest).
  function onScreen() {
    const all = records.filter(r => r.key && live(r));
    const pano = all.at(-1)?.key.pano;
    return all
      .filter(r => r.key.pano === pano)
      .reverse()
      .sort((a, b) => b.key.z - a.key.z);
  }
  // The game's spare time between frames, or short timer slices without idle callbacks.
  const idle = () =>
    new Promise(res =>
      window.requestIdleCallback
        ? requestIdleCallback(res, { timeout: 100 })
        : setTimeout(() => res({ timeRemaining: () => 8 })),
    );
  // prerender(fn(img, key) -> source) -> { ready(), get(url), cancel() }
  function prerender(fn) {
    const out = new Map();
    const run = { stopped: false, done: false };
    renderAll(fn, out, run);
    return {
      ready: () => run.done,
      get: url => out.get(url),
      cancel() {
        run.stopped = true;
        out.clear();
      },
    };
  }
  async function renderAll(fn, out, run) {
    const list = onScreen();
    // Fetched together, drawn one by one.
    const imgs = list.map(load);
    let slice = await idle();
    for (let i = 0; i < list.length; i++) {
      const img = await imgs[i];
      if (run.stopped) return;
      if (img) renderOne(fn, out, list[i], img);
      // Keeps the game smooth.
      if (slice.timeRemaining() < 3) slice = await idle();
    }
    run.done = true;
  }
  function renderOne(fn, out, r, img) {
    try {
      out.set(r.url, fn(img, r.key));
    } catch (err) {
      ggs.log('tiles: prerender failed', err);
    }
  }

  // Calls made in the same tick are merged into one replay. Tiles already loaded go up first,
  // then the rest as they arrive, newest first (the likeliest to be on screen).
  // Each frame does at most SLICE ms of work or PIXELS of texture. The GPU process does the
  // uploads after the calls return, so a time limit alone lets too many through. This way a
  // replay of hundreds of tiles never holds up the game's frames or a click. A repaint now and
  // then shows the ones done. A newer replay stops the running one. Records it hadn't reached
  // are still live, so the new one picks them up.
  const SLICE = 8;
  const PIXELS = 8 * 512 * 512;
  const nextFrame = () =>
    new Promise(r => (document.hidden ? setTimeout(r) : requestAnimationFrame(() => setTimeout(r))));
  let scheduled = null;
  let current = null;
  let painting = null;
  const showSoFar = () => {
    painting ??= repaint().finally(() => {
      painting = null;
    });
  };
  function replay() {
    scheduled ??= new Promise(r => setTimeout(r, 0)).then(runReplay);
    return scheduled;
  }
  async function runReplay() {
    scheduled = null;
    if (current) current.stopped = true;
    const run = { stopped: false };
    current = run;
    const old = records.filter(live).reverse();
    const pace = { n: 0, spent: 0, pixels: 0, shown: performance.now() };
    if (!(await putAllBack(old, run, pace))) return pace.n;
    current = null;
    loaded.clear();
    if (pace.n) ggs.debug(`tiles: replayed ${pace.n} of ${old.length}`);
    await painting;
    await repaint();
    return pace.n;
  }
  // Tiles already loaded first. The rest are fetched together, and put up one by one.
  function replayOrder(old) {
    const ready = new Set(loaded.keys());
    const first = old.filter(r => ready.has(r.url));
    const rest = old.filter(r => !ready.has(r.url));
    rest.forEach(load);
    return { list: [...first, ...rest], loadedCount: first.length };
  }
  // False when a newer replay stopped it partway.
  async function putAllBack(old, run, pace) {
    const { list, loadedCount } = replayOrder(old);
    for (const [i, r] of list.entries()) {
      // The loaded ones are up. The rest may take a while.
      if (i === loadedCount && pace.n) showSoFar();
      const img = await load(r);
      if (run.stopped) return false;
      putBack(r, img, pace);
      await breathe(pace);
      if (run.stopped) return false;
    }
    return true;
  }
  // One remembered tile through the filters and up again, counted in pace.
  function putBack(r, img, pace) {
    // Gone, or the game put something newer there.
    if (!img || !live(r)) return;
    const t = performance.now();
    try {
      // handle() calls remember(), which marks r stale.
      const rec = { ...r, img, stale: false };
      const source = handle(rec);
      if (upload(rec, source)) {
        pace.n++;
        // Tiny tiles cost something too.
        pace.pixels += Math.max(PIXELS / 64, (source.width || 512) * (source.height || 512));
      }
    } catch (err) {
      ggs.log('tiles: replay failed', err);
    }
    pace.spent += performance.now() - t;
  }
  // Once this frame's budget is spent, waits for the next frame, showing what's done every
  // 150 ms or so.
  async function breathe(pace) {
    if (pace.spent < SLICE && pace.pixels < PIXELS) return;
    if (performance.now() - pace.shown > 150) {
      pace.shown = performance.now();
      showSoFar();
    }
    await nextFrame();
    pace.spent = pace.pixels = 0;
  }

  ggs.tiles = {
    filter,
    reupload,
    live,
    replay,
    repaint,
    preload,
    prerender,
  };
})();

// ==================== src/core/redraw-bar.js ======================================
// The loading bar for the redrawn world (core/redraw.js), in the middle of the screen. It eases
// towards 90% over the last rounds' time and fills when the tiles are swapped.
//   ggs.redrawBar.show() puts it on the page (hidden until a start or notice), remove() takes it off.
//   start(seconds, key, t0): a generation started. Already showing this key does nothing.
//   done(failed, key, message): that generation finished (message: why it failed). Another
//     key's bar is left alone.
//   hide(), notice(message) (a message with no bar for a few seconds), owner() -> key | null.
(() => {
  const ggs = globalThis.__ggs;
  const CSS = `
    :host { all: initial; position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
            z-index: 2147483000; pointer-events: none; opacity: 0; transition: opacity .25s; }
    :host([data-on]) { opacity: 1; }
    .box { width: 300px; padding: 16px 20px; border-radius: 16px; background: rgba(20, 16, 48, .85);
           backdrop-filter: blur(8px); box-shadow: 0 12px 30px -10px rgba(0, 0, 0, .6);
           font: 700 15px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #fff;
           text-align: center; letter-spacing: .02em; }
    .bar[hidden] { display: none; }
    .bar { height: 10px; margin-top: 12px; border-radius: 5px; background: rgba(255, 255, 255, .12);
           overflow: hidden; }
    .fill { height: 100%; width: 0; border-radius: 5px; background: #fecd19;
            transition: width .1s linear, background .3s; }
  `;
  let overlay = null;
  // The bar belongs to the latest generation started (`owner`). An older one finishing or
  // failing later leaves it alone. hideTimer is the fade-out after one finished, cancelled
  // when the next one starts.
  let progressTimer = null;
  let owner = null;
  let hideTimer = null;

  function show() {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    ggs.html(
      root,
      `<style>${CSS}</style><div class="box"><div class="text">Loading round…</div>` +
        '<div class="bar"><div class="fill"></div></div></div>',
    );
    document.body.append(host);
    overlay = {
      host,
      text: root.querySelector('.text'),
      bar: root.querySelector('.bar'),
      fill: root.querySelector('.fill'),
    };
  }
  function remove() {
    clearInterval(progressTimer);
    clearTimeout(hideTimer);
    owner = null;
    overlay?.host.remove();
    overlay = null;
  }
  function start(seconds, key, t0 = Date.now()) {
    // Already showing this one.
    if (!overlay || key === owner) return;
    owner = key;
    clearInterval(progressTimer);
    clearTimeout(hideTimer);
    const fill = overlay.fill;
    overlay.text.textContent = 'Loading round…';
    overlay.bar.hidden = false;
    fill.style.width = '0%';
    fill.style.background = '';
    overlay.host.dataset.on = '';
    progressTimer = setInterval(() => {
      const x = (Date.now() - t0) / 1000 / seconds;
      fill.style.width = `${Math.min(90, 100 * (1 - Math.exp(-2.3 * x)))}%`;
    }, 100);
  }
  function done(failed, key, message = 'Could not redraw this round') {
    if (!overlay || (key && key !== owner)) return;
    owner = null;
    clearInterval(progressTimer);
    overlay.fill.style.width = '100%';
    if (failed) {
      overlay.fill.style.background = '#e03131';
      overlay.text.textContent = message;
    }
    clearTimeout(hideTimer);
    hideTimer = setTimeout(
      () => {
        if (overlay) delete overlay.host.dataset.on;
      },
      failed ? 4000 : 400,
    );
  }
  function hide() {
    owner = null;
    clearInterval(progressTimer);
    clearTimeout(hideTimer);
    if (overlay) delete overlay.host.dataset.on;
  }
  function notice(message) {
    if (!overlay) return;
    owner = null;
    clearInterval(progressTimer);
    clearTimeout(hideTimer);
    overlay.text.textContent = message;
    overlay.bar.hidden = true;
    overlay.host.dataset.on = '';
    hideTimer = setTimeout(() => {
      if (!overlay) return;
      delete overlay.host.dataset.on;
      hideTimer = setTimeout(() => {
        if (overlay) overlay.bar.hidden = false;
      }, 300);
    }, 4000);
  }

  ggs.redrawBar = { show, remove, start, done, hide, notice, owner: () => owner };
})();

// ==================== src/core/redraw.js ==========================================
// Redrawn world (Minecraft world). Each panorama is redrawn once by the server (server/minecraft.py)
// and wrapped back over the Street View sphere. ggs.redraw.script(id, style, label) makes
// the { start, prepare } for the script.
//
// Street View tiles arrive through ggs.tiles (core/tiles.js). The first tile of a new
// panorama starts one generation. The panorama id and size go to SERVER, which fetches the
// tiles from Google, stitches them and calls the image API with the key it holds.
// Nothing but that id, the size, a random per-install client id and the optional code
// leaves the page. Tiles go up blue until the picture is back. Then every tile is swapped
// for the matching crop, so looking around and zooming never generate again.
// Generation waits until the panorama has stayed still for a moment. Walking through several
// positions only redraws the one you stop at, and the others get their real tiles back.
// prepare(cfg) (Chaos mode) quietly generates the panorama on screen before the script is
// switched on, so its tiles can go straight up when it is.
// The loading bar is core/redraw-bar.js.
(() => {
  const ggs = globalThis.__ggs;
  // Holds the prompts, models and daily limits.
  const SERVER = 'https://oggs.orlandopb.com/minecraft.php';

  function clientId() {
    let id = ggs.store.get('ggs-client');
    if (!id) {
      id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
      ggs.store.set('ggs-client', id);
    }
    return id;
  }
  const code = () => active?.cfg.code || ggs.settings?.minecraft?.code || '';
  // Its errors have `shown` (a message fit for the player) and the server's code ('credit').
  async function server(fields, post = false, signal) {
    const body = new URLSearchParams({ ...fields, client: clientId(), code: code() });
    const req = post ? fetch(SERVER, { method: 'POST', body, signal }) : fetch(`${SERVER}?caps=1&${body}`);
    const r = await req.catch(err => {
      throw err.name === 'AbortError'
        ? err
        : Object.assign(new Error('Server not reachable'), { shown: true });
    });
    // a page that isn't ours (a host error page, a PHP warning) counts as a server error
    const j = await r.json().catch(() => ({ error: `Server error (HTTP ${r.status})` }));
    if (!r.ok || j.error) {
      const msg = j.error || `Server error (HTTP ${r.status})`;
      throw Object.assign(new Error(msg), { code: j.code, until: j.until, shown: true });
    }
    return j;
  }

  // Typical seconds per generation, from the last rounds. Drives the loading bar.
  const ETA_DEFAULT = { normal: 15, hq: 25 };
  const eta = ggs.store.get('ggs-minecraft-eta', {});
  const etaKey = (style, mode) => (style === 'minecraft' ? mode : `${style}/${mode}`);
  const etaOf = (style, mode) => eta[etaKey(style, mode)] ?? ETA_DEFAULT[mode];
  const keyOf = id => `${id}/${active.style}/${modeOf(active.cfg)}`;

  // panoId -> { worldWidth, tileWidth, zmax } once known, for the last META_KEEP panoramas.
  // The lookup itself is maps.js's shared panoData.
  const META_KEEP = 100;
  const metaSync = new Map();
  async function panoMeta(id) {
    const data = await ggs.maps.panoData(id);
    const worldWidth = data.tiles.worldSize.width;
    const tileWidth = data.tiles.tileSize.width;
    const m = { worldWidth, tileWidth, zmax: Math.ceil(Math.log2(worldWidth / tileWidth)) };
    metaSync.delete(id);
    metaSync.set(id, m);
    if (metaSync.size > META_KEEP) metaSync.delete(metaSync.keys().next().value);
    return m;
  }
  const widthAt = (m, zoom) => Math.ceil(m.worldWidth / 2 ** (m.zmax - zoom));

  // `${panoId}/${style}/${mode}` -> { image, pending: [uploads waiting], error, ctrl, mode, t0 }
  const gens = new Map();
  // active is { id, style, label, cfg } while a script is on.
  let active = null;
  const bar = ggs.redrawBar;
  const shownPano = () => ggs.maps.panorama()?.getPano() ?? null;

  // Tiles of a panorama with no generation yet wait here, blue on screen, until the view has
  // stayed on one panorama for SETTLE ms. Then that panorama is generated and the others get
  // their real tiles back.
  const SETTLE = 800;
  // panoId -> [{ rec, img, tw, th }]
  const waitingPanos = new Map();
  let settleTimer = null;
  let latestPano = null;
  function waitFor(id, entry) {
    if (!waitingPanos.has(id)) waitingPanos.set(id, []);
    // The bar shows from the first blue tile.
    bar.start(etaOf(active.style, modeOf(active.cfg)), keyOf(id));
    waitingPanos.get(id).push(entry);
    if (id !== latestPano || !settleTimer) {
      latestPano = id;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settled, SETTLE);
    }
  }
  function settled() {
    settleTimer = null;
    const id = shownPano() ?? latestPano;
    cancelAwayFrom(id);
    for (const [pid, entries] of [...waitingPanos]) {
      waitingPanos.delete(pid);
      if (pid === id && active) queueFor(pid, entries);
      else passThrough(pid, entries);
    }
  }
  // Cancel generations still in flight for panoramas you've moved away from.
  function cancelAwayFrom(id) {
    for (const [key, g] of gens) {
      if (g.ctrl && !g.image && !g.error && !key.startsWith(`${id}/`)) cancel(key, g);
    }
  }
  function queueFor(id, entries) {
    const g = generation(id);
    g.pending.push(...entries);
    if (g.image || g.error) flush(g);
  }
  // Passed through, so never generated.
  function passThrough(id, entries) {
    for (const { rec, img } of entries) {
      try {
        ggs.tiles.reupload(rec, img, 0);
      } catch {}
    }
    if (active && bar.owner() === keyOf(id)) bar.hide();
  }

  // ---- daily limits ----
  // The server counts per client id, and its log ({ normal: [ms], hq: [ms] }, rolling 24 h)
  // is the truth. A copy is kept here so a round isn't started once today's limit is used up.
  // Generations in flight are added on top until the server's answer, which includes them,
  // replaces the copy. So nothing is counted twice.
  const DAY = 24 * 3600 * 1000;
  const QKEY = 'ggs-minecraft-quota';
  const Q = {
    tidy(log, other) {
      const now = Date.now();
      const out = {};
      for (const k of ['normal', 'hq']) {
        const all = new Set([...(log?.[k] ?? []), ...(other?.[k] ?? [])].filter(t => now - t < DAY));
        out[k] = [...all].sort((a, b) => a - b);
      }
      return out;
    },
    left(log, mode, cap) {
      const l = Q.tidy(log)[mode];
      return { left: Math.max(0, cap - l.length), resetAt: l.length ? l[0] + DAY : null };
    },
    until(at) {
      const m = Math.max(1, Math.ceil((at - Date.now()) / 60000));
      return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
    },
  };
  let serverLog = {};
  let log = {};
  let caps = { normal: 100, hq: 10 };
  let limitShownFor = null;
  // t0 of generations the server hasn't answered yet.
  const inFlight = { normal: [], hq: [] };
  const landed = (mode, t0) => {
    inFlight[mode] = inFlight[mode].filter(t => t !== t0);
  };
  function saveLog(fromServer) {
    if (fromServer) serverLog = Q.tidy(fromServer);
    log = Q.tidy(serverLog, inFlight);
    ggs.store.set(QKEY, serverLog);
    const part = (label, x) =>
      x.left > 0 ? `${x.left} ${label}` : `${label}: back in ${Q.until(x.resetAt)}`;
    if (!active) return;
    const normal = part('rounds', Q.left(log, 'normal', caps.normal));
    const hq = part('high quality', Q.left(log, 'hq', caps.hq));
    ggs.status(active.id, `Today: ${normal} · ${hq}${caps.codeOk ? ' · code accepted' : ''}`);
  }
  // Only the newest ask counts, so a slow answer for a half-typed code can't win.
  let quotaAsk = 0;
  async function loadQuota() {
    const ask = ++quotaAsk;
    serverLog = ggs.store.get(QKEY, {});
    saveLog();
    try {
      const got = await server({});
      if (ask !== quotaAsk) return;
      caps = got;
      notePauses(caps.paused);
      saveLog(caps.log);
    } catch (err) {
      if (ask !== quotaAsk) return;
      if (active) ggs.status(active.id, err.shown ? err.message : 'Server not reachable');
      ggs.debug('redraw: caps', err);
    }
  }
  // The server says until when each mode is paused (0 when it isn't).
  function notePauses(until = {}) {
    for (const m of ['normal', 'hq']) pausedUntil[m] = until[m] ?? 0;
  }
  const modeOf = cfg => (cfg.hq ? 'hq' : 'normal');
  // A mode whose AI account is out of credit (or rate limited) is left alone until the server's
  // pause is over, so the player gets the real Street View instead of a blue wait and an error
  // each round. PAUSE_MS is only for a server that doesn't say until when.
  const PAUSE_MS = 15 * 60 * 1000;
  const pausedUntil = { normal: 0, hq: 0 };
  const paused = mode => pausedUntil[mode] > Date.now();
  const allowed = mode => !paused(mode) && Q.left(log, mode, caps[mode]).left > 0;

  // Aborts the request. The server may still finish and count it if it had already reached
  // the image API. The tiles get their real pictures back, and coming back to that panorama
  // generates it again.
  function cancel(key, g) {
    gens.delete(key);
    g.ctrl.abort();
    g.error = new Error('cancelled');
    landed(g.mode, g.t0);
    saveLog();
    bar.done(false, key);
    flush(g).then(() => ggs.tiles.repaint(key.split('/')[0]));
    ggs.debug(`${active?.style}: cancelled ${key}`);
  }
  // Each picture is a 2048x1024 or 3072x1536 bitmap (8-18 MB), so only the last few are kept.
  // One still on its way is never dropped: it would finish with nothing to close its bitmap.
  const GENS_KEEP = 6;
  function forgetOldGens() {
    for (const [k, old] of gens) {
      if (gens.size <= GENS_KEEP) return;
      if (!old.image && !old.error) continue;
      old.image?.close();
      gens.delete(k);
    }
  }
  function generation(id, style = active.style, mode = modeOf(active.cfg)) {
    const key = `${id}/${style}/${mode}`;
    if (gens.has(key)) return gens.get(key);
    const g = { image: null, pending: [], error: null, ctrl: new AbortController(), mode, t0: Date.now() };
    gens.set(key, g);
    forgetOldGens();
    const t0 = g.t0;
    // Counted from the start. The server's log takes over once it answers.
    inFlight[mode].push(t0);
    saveLog();
    (async () => {
      const ek = etaKey(style, mode);
      bar.start(etaOf(style, mode), key, t0);
      const m = await panoMeta(id);
      const fields = { pano: id, worldWidth: m.worldWidth, tileWidth: m.tileWidth, mode, style };
      const r = await server(fields, true, g.ctrl.signal);
      // Cancelled while the server was working.
      if (g.error) return;
      landed(mode, t0);
      saveLog(r.log);
      const img = new Image();
      img.src = r.image;
      await img.decode();
      const bitmap = await createImageBitmap(img);
      // cancelled while it decoded: dropped, so it can't touch a newer generation's bar
      if (g.error) return bitmap.close();
      g.image = bitmap;
      ggs.debug(`${style}: generated ${id} (${mode}) in ${(r.ms / 1000).toFixed(1)} s`);
      await flush(g);
      await ggs.tiles.repaint(id);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const took = (Date.now() - t0) / 1000;
      eta[ek] = Math.round(took * 0.7 + (eta[ek] ?? took) * 0.3);
      ggs.store.set('ggs-minecraft-eta', eta);
      bar.done(false, key);
    })().catch(err => {
      // Cancelled, and already tidied up.
      if (g.error) return;
      g.error = err;
      landed(mode, t0);
      saveLog();
      ggs.log(`${style}: generation failed`, err);
      if (err.code === 'credit') pausedUntil[mode] = err.until ?? Date.now() + PAUSE_MS;
      bar.done(true, key, err.shown ? err.message : 'Could not redraw this round');
      // Puts the real tiles back.
      flush(g).then(() => ggs.tiles.repaint(id));
    });
    return g;
  }

  // Crop of the generated picture for tile x,y at this zoom.
  function crop(g, m, x, y, zoom, tw, th) {
    const W = widthAt(m, zoom);
    const H = Math.ceil(W / 2);
    const img = g.image;
    const sx = ((x * tw) / W) * img.width;
    const sy = ((y * th) / H) * img.height;
    const sw = Math.min(img.width - sx, (tw / W) * img.width);
    const sh = Math.min(img.height - sy, (th / H) * img.height);
    const c = new OffscreenCanvas(tw, th);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    if (sw > 0 && sh > 0) {
      const dw = (tw * sw) / ((tw / W) * img.width);
      const dh = (th * sh) / ((th / H) * img.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
    }
    return c;
  }

  // ---- tile filter: what goes into WebGL for each tile ----
  // One filter for every style, at order 0. lying-signs runs after it, sees a canvas and
  // leaves it alone.
  ggs.tiles.filter((rec, source) => {
    if (!active || !rec.key || !(source instanceof HTMLImageElement)) return source;
    const id = rec.key.pano;
    const mode = modeOf(active.cfg);
    const g = gens.get(`${id}/${active.style}/${mode}`);
    if (!g && !allowed(mode)) {
      showLimit(id, mode);
      return source;
    }
    const entry = { rec, img: source, tw: source.naturalWidth || 512, th: source.naturalHeight || 512 };
    if (!g) {
      waitFor(id, entry);
      return blank(entry.tw, entry.th);
    }
    return tileFrom(g, entry);
  }, 0);

  // Today's limit is used up, or the AI account is out of credit: says so once per panorama,
  // and the real tiles go up.
  function showLimit(id, mode) {
    if (limitShownFor === id) return;
    limitShownFor = id;
    const what = active.cfg.hq ? 'High quality' : active.label;
    if (paused(mode))
      return bar.notice(`${what} can't be used right now · try again in ${Q.until(pausedUntil[mode])}`);
    const { resetAt } = Q.left(log, mode, caps[mode]);
    bar.notice(`${what} limit reached for today · back in ${Q.until(resetAt)}`);
  }

  // A tile of a panorama with a generation: its crop, the real tile if it failed, or blue
  // while it's on its way.
  function tileFrom(g, entry) {
    const { rec, img, tw, th } = entry;
    const m = metaSync.get(rec.key.pano);
    if (g.image && m) return crop(g, m, rec.key.x, rec.key.y, rec.key.z, tw, th);
    if (g.error) return img;
    g.pending.push(entry);
    return blank(tw, th);
  }

  // The picture is in, or failed. Pushes the crops, or the real tiles, into the textures.
  async function flush(g) {
    const recs = g.pending.splice(0);
    if (!recs.length) return;
    const id = recs[0].rec.key.pano;
    const m = g.image ? await panoMeta(id).catch(() => null) : null;
    for (const entry of recs) reupload(g, m, entry);
  }
  function reupload(g, m, { rec, img, tw, th }) {
    try {
      const k = rec.key;
      ggs.tiles.reupload(rec, m ? crop(g, m, k.x, k.y, k.z, tw, th) : img, 0);
    } catch (err) {
      ggs.log('redraw: re-upload failed', err);
    }
  }

  let blankTile = null;
  function blank(w, h) {
    if (!blankTile || blankTile.width !== w || blankTile.height !== h) {
      blankTile = new OffscreenCanvas(w, h);
      const ctx = blankTile.getContext('2d');
      // Plain ggs.BLANK while the picture is on its way, as Blank screen and Radio show.
      ctx.fillStyle = ggs.BLANK;
      ctx.fillRect(0, 0, w, h);
    }
    return blankTile;
  }

  function teardown() {
    active = null;
    clearTimeout(settleTimer);
    settleTimer = null;
    waitingPanos.clear();
    bar.remove();
    ggs.tiles.replay();
  }
  // Starts a generation ahead for the panorama on screen. Returns { ready(), failed(), cancel() },
  // or null when there's nothing to start (no panorama, today's limit used).
  function prepare(style, cfg) {
    const id = shownPano();
    const mode = modeOf(cfg);
    const key = `${id}/${style}/${mode}`;
    if (active || !id || !allowed(mode)) return null;
    const g = generation(id, style, mode);
    return {
      // Moved on: it starts the usual way.
      ready: () => !!(g.image || g.error) || shownPano() !== id,
      // e.g. the server's limit.
      failed: () => !!g.error,
      cancel: () => {
        if (!active && !g.image && !g.error && gens.get(key) === g) cancel(key, g);
      },
    };
  }
  function start(id, style, label, cfg) {
    // Only one redraw script at a time.
    if (active) teardown();
    active = { id, style, label, cfg };
    bar.show();
    // A picture made ahead (prepare) goes up at once. One still on its way (made ahead, or
    // left running by switching off and on) gets the bar from when it started. The tiles go
    // through at once on the local copy of today's limits. The server checks them anyway,
    // and its answer comes in behind.
    const key = keyOf(shownPano());
    const g = gens.get(key);
    if (g && !g.image && !g.error) bar.start(etaOf(style, g.mode), key, g.t0);
    loadQuota();
    ggs.tiles.replay();
    return {
      stop() {
        if (active?.id === id) teardown();
      },
      update(c) {
        if (active?.id !== id) return;
        const codeChanged = c.code !== active.cfg.code;
        const hqChanged = !!c.hq !== !!active.cfg.hq;
        active.cfg = c;
        if (codeChanged) loadQuota();
        if (hqChanged) ggs.tiles.replay();
      },
    };
  }
  ggs.redraw = {
    script: (id, style, label) => ({
      start: cfg => start(id, style, label, cfg),
      prepare: cfg => prepare(style, cfg),
    }),
  };
})();

// ==================== src/core/board.js ===========================================
// Drawing boards over GeoGuessr's guess map (draw-guess, flag-guess, jack-guess). An app page in an
// iframe sits where the guess map was. The real map stays in the page, invisible, and the
// guess goes through it. This handles the hidden map, the frame and its messages, the
// hover-to-expand size, a blank board each round, placing the pin and pressing Guess.
//   ggs.board({ id, app, size(roomW, roomH, boardH) -> { w, h }, guessDelay, answer,
//               onMessage(d), onTick(inRound) })
//     -> { post(msg), place(guess) -> ok, press(guess, waitMs), showMap(), status(text), created,
//          stop() }
//   showMap() puts GeoGuessr's own map back and hides the board for the rest of the round.
// Messages up from the app:
//   'ready', 'height' { h }
//   'guess' { guess: { lat, lng } } when its Guess is pressed. The pin goes down at once.
//   'done' once its animation is over. GeoGuessr's Guess is pressed guessDelay ms later.
//   'retry' to press GeoGuessr's Guess again after 'failed', with the same pin.
//   anything else goes to onMessage.
// Messages down to the app:
//   'reset' each round
//   'answer' { lat, lng } each round when `answer` is set (lat null until it's known)
//   'placed' { ok } after each 'guess': whether the pin went down. Show the answer only when ok.
//   'failed' { why } when GeoGuessr's Guess couldn't be pressed
//   'pin' { src, w, h } GeoGuessr's pin picture (core/pins.js): once ready, and again after each
//     placed pin, in case it changed
//   plus whatever the script posts.
(() => {
  const ggs = globalThis.__ggs;

  // The real map and its Guess button stay in the page, only invisible.
  // The data-qa names are World mode's, whose class names carry no names.
  const HIDE_MAP_CSS = `
    [class*="guess-map_canvas"], [data-qa="guess-map-canvas"]
      { opacity: 0 !important; pointer-events: none !important; }
    [class*="guess-map_guessMap"] > :not(:has([data-qa="perform-guess"])):not([data-qa="perform-guess"]),
    [data-qa="guess-map"] > :not(:has([data-qa="perform-guess"])):not([data-qa="perform-guess"]),
    [class*="guess-map_controls"], [class*="guess-map_zoom"], [data-qa^="guess-map__control"],
    [data-qa="perform-guess"] { visibility: hidden !important; pointer-events: none !important; }`;
  const CSS = `
    :host { all: initial; position: fixed; z-index: 2147483000; transform-origin: bottom right;
            transition: transform .18s ease-out, opacity .18s ease-out; }
    :host(.collapsed) { opacity: .6; }
    :host([hidden]) { display: none !important; }
    iframe { display: block; width: 100%; height: 100%; border: 0; border-radius: 12px;
             background: #f4efe6; box-shadow: 0 16px 40px -12px rgba(0, 0, 0, .6); }
    .status { position: absolute; left: 0; bottom: 100%; margin-bottom: 6px; padding: 4px 10px;
              border-radius: 999px; font: 600 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
              color: #fff; background: #c92a2a; }
    .status:empty { display: none; }`;
  const MARGIN = 16;
  // Small until hovered, like GeoGuessr's map.
  const COLLAPSED_W = 320;
  const COLLAPSE_DELAY = 600;
  const RETRY_MS = 500;
  const TRIES = 10;
  // The guess map gone this long means a result screen, so the board clears.
  const AWAY_MS = 1500;
  // Lookups of the round's location for the board, ANSWER_RETRY_MS apart.
  const ANSWER_TRIES = 3;
  const ANSWER_RETRY_MS = 5000;

  ggs.board = ({ id, app, size, guessDelay, answer, onMessage, onTick }) => {
    const origin = new URL(ggs.extBase).origin;
    let host = null;
    let frame;
    let statusEl;
    let ready = false;
    const queued = [];
    let expanded = false;
    let collapseTimer = 0;
    let pressTimer = 0;
    let boardH = 0;
    let wasInRound = false;
    let awaySince = 0;
    let placed = false;
    let mapShown = false;
    let answerRound;
    // The app's guess ('guess'), on the map but maybe not sent in yet. The app may be
    // showing the answer by then, so stop() sends it in before the real map comes back.
    let boardGuess = null;
    let answerTimer = 0;
    // Where the board sits. Measured once per round and window size.
    let spot = null;
    let spotKey = '';

    const hideMap = document.createElement('style');
    hideMap.textContent = HIDE_MAP_CSS;
    (document.head ?? document.documentElement).append(hideMap);

    // contentWindow is null once the frame is gone (after stop)
    const post = msg => (ready ? frame.contentWindow?.postMessage(msg, origin) : queued.push(msg));
    const status = text => {
      if (statusEl) statusEl.textContent = text ?? '';
    };

    function create() {
      host = document.createElement('div');
      host.setAttribute('data-ggs-ui', id);
      const root = host.attachShadow({ mode: 'open' });
      ggs.html(root, `<style>${CSS}</style><div class="status"></div><iframe></iframe>`);
      frame = root.querySelector('iframe');
      statusEl = root.querySelector('.status');
      frame.src = ggs.extBase + app;
      host.addEventListener('mouseenter', () => {
        clearTimeout(collapseTimer);
        setExpanded(true);
      });
      host.addEventListener('mouseleave', () => {
        clearTimeout(collapseTimer);
        collapseTimer = setTimeout(() => setExpanded(false), COLLAPSE_DELAY);
      });
      setExpanded(false);
      document.body.append(host);
    }

    function setExpanded(on) {
      expanded = on;
      host.classList.toggle('collapsed', !on);
      if (host.style.width) layout();
    }

    // Right-aligned with the guess map, down to the bottom of its hidden Guess button.
    function layout() {
      const key = `${innerWidth}x${innerHeight}|${ggs.game.roundKey()}`;
      const el = (!spot || key !== spotKey) && (ggs.maps.guessButton() ?? ggs.maps.guessMapElement());
      // With no map on screen (between rounds) the last spot stays.
      if (el) {
        const anchor = el.getBoundingClientRect();
        const right = Math.max(MARGIN, innerWidth - anchor.right);
        const bottom = Math.max(MARGIN, innerHeight - anchor.bottom);
        spot = { right, bottom, roomW: innerWidth - right - MARGIN, roomH: innerHeight - bottom - MARGIN };
        spotKey = key;
      }
      if (!spot) return;
      const { w, h } = size(spot.roomW, spot.roomH, boardH);
      const scale = expanded ? 1 : Math.min(1, COLLAPSED_W / w);
      Object.assign(host.style, {
        right: `${spot.right}px`,
        bottom: `${spot.bottom}px`,
        width: `${w}px`,
        height: `${h}px`,
        transform: `scale(${scale})`,
      });
    }

    // Messages up from the app, by their ggs name. Anything else goes to onMessage.
    const handlers = {
      ready() {
        ready = true;
        queued.splice(0).forEach(post);
        post({ ggs: 'pin', ...ggs.pins.look() });
      },
      height(d) {
        boardH = d.h;
        if (host.style.width) layout();
      },
      guess(d) {
        const ok = place(d.guess);
        boardGuess = ok ? d.guess : null;
        post({ ggs: 'placed', ok });
      },
      done() {
        if (boardGuess) press(boardGuess, guessDelay);
      },
      retry() {
        if (boardGuess) press(boardGuess, 0);
      },
    };
    const onFrameMessage = e => {
      if (!frame || e.origin !== origin || e.source !== frame.contentWindow) return;
      const d = e.data ?? {};
      if (Object.hasOwn(handlers, d.ggs)) handlers[d.ggs](d);
      else onMessage?.(d);
    };
    window.addEventListener('message', onFrameMessage);

    // A guess is a click on the invisible map (maps.js), so GeoGuessr places its own pin.
    function place(guess) {
      try {
        ggs.maps.placeGuess(guess.lat, guess.lng);
      } catch (err) {
        status(err.message);
        ggs.maps.debug();
        return false;
      }
      placed = true;
      status('');
      ggs.pins.grab().then(l => l && post({ ggs: 'pin', ...l }));
      return true;
    }

    // GeoGuessr's Guess button can take a moment to appear or enable after the pin goes down.
    // So keep trying for a few seconds, and put the pin down again once in case it was missed.
    // With no button on the page at all (some layouts only show it on hover), press Space.
    // A new round clears pressTimer (tick below), so this never presses into the next round.
    // then() runs once it's over, pressed or not.
    function press(guess, wait, n = 1, then) {
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        if (tryPress(guess, n)) return then?.();
        if (n < TRIES) return press(guess, RETRY_MS, n + 1, then);
        const why = ggs.maps.guessButton() ? 'button stayed disabled' : 'no Guess button found';
        status(`Guess placed, but couldn't press Guess (${why})`);
        post({ ggs: 'failed', why });
        ggs.maps.debug();
        then?.();
      }, wait);
    }

    // Try n at pressing Guess. True once there's nothing left to do: guessed or moved on.
    // A press can be held back (core/aid.js beforeGuess hooks), so pressing alone isn't done.
    // A script holding the press back (Ocean only on land) says why itself, so the board stops.
    function tryPress(guess, n) {
      if (!ggs.maps.guessMapElement() || ggs.game.guessed()) return true;
      const t = performance.now();
      if (!ggs.maps.submitGuess()) pressAnotherWay(guess, n);
      return ggs.aid.heldSince(t);
    }

    // The button wasn't there or was disabled: put the pin down again once, then try Space.
    function pressAnotherWay(guess, n) {
      if (n === 2) {
        try {
          ggs.maps.placeGuess(guess.lat, guess.lng, { pan: false });
        } catch {}
      }
      if (n >= 3 && !ggs.maps.guessButton()) ggs.maps.pressSpace();
    }

    // The round's real location, for boards that show it once the guess is in. A failed
    // lookup is tried again a few times, then the reason shows on the board.
    function sendAnswer(round) {
      if (round === answerRound) return;
      answerRound = round;
      post({ ggs: 'answer', lat: null });
      findAnswer(round);
    }
    function findAnswer(round, tries = 1) {
      ggs.game.roundLocation().then(loc => {
        if (ggs.game.roundKey() !== round || answerRound !== round) return;
        if (loc) return post({ ggs: 'answer', lat: loc.lat, lng: loc.lng });
        if (tries < ANSWER_TRIES)
          answerTimer = setTimeout(() => findAnswer(round, tries + 1), ANSWER_RETRY_MS);
        else status(ggs.game.whyNoRound());
      });
    }

    // Guessing goes on with GeoGuessr's own map: its pin, its Guess button and its timer.
    function showMap() {
      mapShown = true;
      // so the next round always gets a blank board
      placed = true;
      hideMap.remove();
      if (host) host.hidden = true;
    }

    function clearBoard() {
      post({ ggs: 'reset' });
      if (mapShown) (document.head ?? document.documentElement).append(hideMap);
      mapShown = false;
      clearTimeout(pressTimer);
      placed = false;
      boardGuess = null;
      status('');
    }

    // A new round gets a blank board. The guess map can blink out for a moment mid-round,
    // so the board only clears after a guess or once the map was gone for a while.
    function noteRound(inRound) {
      if (!inRound && wasInRound) awaySince = Date.now();
      if (inRound && !wasInRound && (placed || Date.now() - awaySince > AWAY_MS)) clearBoard();
      wasInRound = inRound;
    }

    function follow(inRound) {
      noteRound(inRound);
      host.hidden = !inRound || mapShown;
      if (!inRound || mapShown) return;
      layout();
      if (answer) sendAnswer(ggs.game.roundKey());
    }

    // After a guess the round is over for the board, even when the guess map comes back
    // (back from spectating the other player in a duel).
    const tick = setInterval(() => {
      const inRound = !!ggs.maps.guessMapElement() && !ggs.game.guessed();
      if (inRound && !host) create();
      if (host) follow(inRound);
      onTick?.(inRound);
    }, 500);

    return {
      post,
      place,
      press,
      showMap,
      status,
      get created() {
        return !!host;
      },
      stop() {
        clearInterval(tick);
        clearTimeout(collapseTimer);
        clearTimeout(pressTimer);
        clearTimeout(answerTimer);
        window.removeEventListener('message', onFrameMessage);
        host?.remove();
        // Switching off mid-reveal would bring the map back with the pin still movable and the
        // answer just seen, so the guess goes in first.
        if (boardGuess && !ggs.game.guessed()) press(boardGuess, 0, 1, () => hideMap.remove());
        else hideMap.remove();
      },
    };
  };
})();

// ==================== src/core/geo.js =============================================
// Geometry for map aids: seeded random streams, nested bands and circles, lat/lng boxes and
// lines, distances, country outlines and lookups. aid.js puts all of these on ggs.aid, which is
// where scripts use them (ggs.aid.distance and so on):
//   seeded(str) -> rand(): a random stream seeded by a string.
//   band(x, rand, index, half) -> [lo, hi]: a band holding x, nested in the bigger ones.
//   circle(loc, rand, index) -> { center, km }: a circle holding loc, nested the same way.
//   box(s, n, w, e), latLine(lat), lngLine(lng) -> shape specs.
//   destination(spot, km, bearing), distance(a, b) km, on a sphere.
//   loadGeo() -> Promise of country outlines. countryAt(geo, spot, { near }) -> code | null.
//   covers(specs, spot): whether any drawn shape holds the spot.
//   inCountry(polys, spot): whether a country's outlines (geo[code]) hold the spot.
//   countryMask(polys, centreLng) -> GeoJSON features: 'mask' greys the world but the country,
//     'outline' traces it. centreLng is the country's middle, for the mask's far side.
(() => {
  const ggs = globalThis.__ggs;
  const KM_PER_DEG = 111.32;
  const EARTH_KM = 6371;
  // km. The band sliders' marks, then the hemisphere.
  const BANDS = [0, 5, 25, 50, 100, 500, 1000, 2500];
  // km. The radius slider's first marks.
  const RADII = [5, 25, 50, 100, 500, 1000, 2500];

  // A seeded random stream (FNV-1a into mulberry32). Seeded by the game, the round's location
  // and the script, so a reload draws the same shapes and can't be used to average them out.
  function seeded(str) {
    let a = 2166136261;
    for (let i = 0; i < str.length; i++) a = Math.imul(a ^ str.charCodeAt(i), 16777619);
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Every size's band is placed biggest first, each inside the one before and all holding x.
  // So moving the slider mid-round tells you no more than the thinnest band you looked at.
  // The biggest is the hemisphere, 0 to ±half. x, half and the result are in degrees.
  // Widths are km along the axis. For longitude that's at the equator, so a band's width
  // can't give the latitude away.
  function band(x, rand, index, half) {
    let lo = x < 0 ? -half : 0;
    let hi = lo + half;
    for (let i = BANDS.length - 1; i >= index; i--) {
      const w = BANDS[i] / KM_PER_DEG;
      const min = Math.max(lo, x - w);
      const max = Math.min(hi - w, x);
      lo = min + rand() * (max - min);
      hi = lo + w;
    }
    return [lo, hi];
  }

  // The same nesting for circles. Each centre is within 95% of its radius of the location, and
  // close enough to the bigger circle's centre to sit inside it. Offsets are km east and north.
  // If 50 tries miss, the point on the line from the bigger centre towards the location fits.
  function circle(loc, rand, index) {
    let c = [0, 0];
    let room = Infinity;
    for (let i = RADII.length - 1; i >= index; i--) {
      const r = 0.95 * RADII[i];
      let p = null;
      for (let t = 0; t < 50 && !p; t++) {
        const d = r * Math.sqrt(rand());
        const a = 2 * Math.PI * rand();
        const q = [d * Math.sin(a), d * Math.cos(a)];
        if (Math.hypot(q[0] - c[0], q[1] - c[1]) <= room) p = q;
      }
      if (!p) {
        const d = Math.hypot(...c);
        const k = Math.max(0, 1 - room / d);
        p = [c[0] * k, c[1] * k];
      }
      c = p;
      room = RADII[i] - (RADII[i - 1] ?? 0);
    }
    return { center: destination(loc, Math.hypot(...c), Math.atan2(c[0], c[1])), km: RADII[index] };
  }

  // A lat/lng box as unstroked pieces at most 90 degrees wide, since Google Maps takes the
  // short way between two points. latLine and lngLine draw edges over the joins.
  function box(s, n, w, e) {
    const out = [];
    for (let x = w; x < e; x += 90) {
      const x2 = Math.min(e, x + 90);
      const paths = [
        { lat: s, lng: x },
        { lat: n, lng: x },
        { lat: n, lng: x2 },
        { lat: s, lng: x2 },
      ];
      out.push({ type: 'Polygon', strokeWeight: 0, paths });
    }
    return out;
  }
  const latLine = lat => ({ type: 'Polyline', path: [-180, -90, 0, 90, 180].map(lng => ({ lat, lng })) });
  const lngLine = lng => ({
    type: 'Polyline',
    path: [
      { lat: -85, lng },
      { lat: 85, lng },
    ],
  });

  // The point km away from a spot along a bearing (radians from north), on a sphere.
  function destination({ lat, lng }, km, bearing) {
    const rad = Math.PI / 180;
    const d = km / EARTH_KM;
    const p1 = lat * rad;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(bearing));
    const l2 =
      lng * rad +
      Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return { lat: p2 / rad, lng: ((l2 / rad + 540) % 360) - 180 };
  }

  // Great-circle distance in km.
  function distance(a, b) {
    const rad = Math.PI / 180;
    const h =
      Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Country outlines from draw-guess's geo.json (code -> [[outer ring, ...holes], ...] in
  // [lng, lat]). Fetched once, the first time a script asks.
  let geo = null;
  const loadGeo = () =>
    (geo ??= fetch(`${ggs.extBase}src/scripts/draw-guess/app/data/geo.json`)
      .then(r => r.json())
      .catch(err => {
        geo = null;
        throw err;
      }));

  function inside([x, y], ring) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }
  const holds = ([outer, ...holes], pt) => inside(pt, outer) && !holes.some(h => inside(pt, h));
  function boxArea(ring) {
    const xs = ring.map(p => p[0]);
    const ys = ring.map(p => p[1]);
    return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  }

  // The country with the smallest outline (by its bounding box) holding the spot.
  function smallestHolding(geo, { lat, lng }) {
    let best = null;
    let bestArea = Infinity;
    for (const [code, polys] of Object.entries(geo)) {
      for (const poly of polys) {
        const area = holds(poly, [lng, lat]) ? boxArea(poly[0]) : Infinity;
        if (area < bestArea) {
          bestArea = area;
          best = code;
        }
      }
    }
    return best;
  }

  // The country with an outline vertex nearest the spot, within ~1.5 degrees.
  function nearest(geo, { lat, lng }) {
    let near = null;
    let nearD = 1.5 ** 2;
    const k = Math.cos((lat * Math.PI) / 180);
    for (const [code, polys] of Object.entries(geo)) {
      for (const [outer] of polys) {
        for (const [x, y] of outer) {
          const d = ((x - lng) * k) ** 2 + (y - lat) ** 2;
          if (d < nearD) {
            nearD = d;
            near = code;
          }
        }
      }
    }
    return near;
  }

  // Which country a spot is in: the smallest outline holding it. Failing that, with `near`,
  // the nearest vertex within ~1.5 degrees. That catches coastal roads outside the simplified
  // coastlines.
  function countryAt(geo, spot, { near: useNear = true } = {}) {
    return smallestHolding(geo, spot) ?? (useNear ? nearest(geo, spot) : null);
  }

  // Whether any drawn shape holds a spot. Polygons by even-odd, also one turn of the globe
  // either way for pieces drawn past ±180. Circles by distance.
  function covers(specs, p) {
    return specs.some(s => {
      if (s.type === 'Circle') return distance(s.center, p) <= s.radius / 1000;
      if (s.type !== 'Polygon') return false;
      const rings = (s.paths[0]?.lat === undefined ? s.paths : [s.paths]).map(r =>
        r.map(q => [q.lng, q.lat]),
      );
      return [p.lng, p.lng - 360, p.lng + 360].some(
        x => rings.filter(r => inside([x, p.lat], r)).length % 2 === 1,
      );
    });
  }

  const inCountry = (polys, { lat, lng }) =>
    [lng, lng - 360, lng + 360].some(x => polys.some(p => holds(p, [x, lat])));

  const wrapLng = lng => ((lng + 540) % 360) - 180;
  // GeoJSON rings end on their first point.
  const closed = r => [...r, r[0]];
  function countryMask(polys, centreLng) {
    // The grey goes right round the world from the country's far side, in steps under 180
    // degrees since Google Maps joins two points the short way. A hair at the far side is left.
    const sea = [-179.9, -90, 0, 90, 179.9]
      .map(d => [wrapLng(centreLng + d), 85])
      .concat([179.9, 90, 0, -90, -179.9].map(d => [wrapLng(centreLng + d), -85]));
    sea.push(sea[0]);
    const feature = (kind, geometry) => ({ type: 'Feature', properties: { kind }, geometry });
    return [
      feature('mask', { type: 'Polygon', coordinates: [sea, ...polys.map(([outer]) => closed(outer))] }),
      // the country's own holes (lakes, Lesotho) stay grey
      ...polys.flatMap(([, ...holes]) =>
        holes.map(h => feature('mask', { type: 'Polygon', coordinates: [closed(h)] })),
      ),
      feature('outline', { type: 'MultiLineString', coordinates: polys.flat().map(closed) }),
    ];
  }

  ggs.geo = {
    seeded,
    band,
    circle,
    box,
    latLine,
    lngLine,
    destination,
    distance,
    loadGeo,
    countryAt,
    covers,
    inCountry,
    countryMask,
  };
})();

// ==================== src/core/aid.js =============================================
// Map aids: scripts that work on the guess map during a round. One loop per script tracks
// the guess map, the round and its real location, and calls the script's hooks.
//   ggs.aid(id, hooks) -> { start(cfg) } for ggs.scripts. All hooks are optional.
//     shapes(ctx) -> [{ type: 'Polygon' | 'Polyline' | 'Circle' | 'Marker', ...options }], or a
//       Promise of that. Drawn once the location is known, redrawn when the round or settings change.
//     round(ctx): a new round started. Shapes and ctx.add() overlays are already cleared.
//     attach(ctx) -> cleanup?: a guess map was found. GeoGuessr can make a new one mid-game.
//     tick(ctx): every 300 ms while there's a guess map.
//     click(latLng, ctx): the player clicked the guess map (not our own placeGuess).
//     unpin(ctx): the player shift-clicked the guess map, which GeoGuessr takes as "remove the pin".
//     beforeGuess(ctx) -> { lat, lng } | false | null: Guess was pressed. A point moves the guess
//       there first, false stops it. ctx.loc may still be null.
//     usesLocation: false when the script doesn't need the round's location, so it isn't fetched.
//     css: a stylesheet added while the script runs.
//     colour: the shapes' colour, or (ctx) -> colour. The note then shows the script's name on
//       it, so hints drawn together can be told apart. A lie looks just like the truth.
//     name(ctx): the name on that note, when it isn't the script's own.
//     lies: true for a 50% chance each round that ctx.loc is a made-up spot (Lying hints).
//       Settings with `lies` (as Chaos mode's have) do the same.
//     away(ctx): the guess map left the screen (the round is over, or it blinked) or the player
//       has guessed. attach()'s cleanup has run; attach() runs again when it's back. Anything
//       that should only show while guessing (a mask over the map) goes in attach(), since
//       shapes and ctx.add() overlays stay on for the results.
//     stop(ctx): the script is about to stop. Its overlays are still on the map.
// ctx: { cfg, map, loc (null until known), gm, rand(), pick(), add(spec), remove(overlay),
//   note(text, { pics, extra }), status(text) }. rand() is a stream seeded by loc. pick() is
//   seeded by the real round, so it's the same whether lying or not. note() puts a badge on the
//   map ('' hides it); pics (image URLs) before the text and extra words after it show only
//   while the map is big enough.
// ggs.aid.hints[id] = { shapes(ctx), random(rand) -> cfg } lists the hint scripts for Lying
// hints to pick from. ggs.aid also carries geo.js's geometry helpers (ggs.aid.distance etc).
// The location is only used to draw an area it's inside, a distance, or to pick between the
// player's own pins. It's never drawn itself.
(() => {
  const ggs = globalThis.__ggs;
  const { seeded, covers, loadGeo } = ggs.geo;
  const RING_PX = 9;
  // Not clickable, so clicks still reach the map to place the guess.
  const STYLE = {
    strokeColor: '#2b8a3e',
    strokeOpacity: 0.9,
    strokeWeight: 2,
    fillColor: '#40c057',
    fillOpacity: 0.3,
    clickable: false,
    zIndex: 1,
  };
  // Notes from every script stack at the top middle of the map, clear of GeoGuessr's zoom
  // buttons. A note's `more` part (pictures before the text, words after it) folds away while
  // the map is small, and opens smoothly as it grows on hover.
  const NOTES_CSS = `
    [data-ggs-notes] { position: absolute; top: 8px; left: 0; right: 0; z-index: 10; display: flex;
      flex-direction: column; align-items: center; gap: 6px; pointer-events: none;
      container-type: inline-size; }
    [data-ggs-note] { display: flex; align-items: center; padding: 4px 9px; border-radius: 6px;
      background: #fff; color: ${ggs.INK};
      font: 800 13px/1.2 system-ui, sans-serif; white-space: nowrap; }
    [data-ggs-note][hidden] { display: none; }
    [data-ggs-note] .ggs-more { display: inline-flex; align-items: center; gap: 6px; overflow: hidden;
      max-width: 240px; opacity: 1; transition: max-width .25s ease, opacity .25s ease, margin .25s ease; }
    [data-ggs-note] .ggs-more.pics { margin-right: 6px; }
    [data-ggs-note] img { width: 30px; height: 20px; outline: 1px solid ${ggs.INK}; }
    @container (max-width: 380px) {
      [data-ggs-note] .ggs-more { max-width: 0; opacity: 0; margin: 0; }
    }`;
  let notesStyle = null;
  // The note's badge (made the first time): its text, with { pics, extra } folding away on a
  // small map.
  function fillNote(el, text, { pics = [], extra = '' } = {}) {
    if (!el) {
      el = document.createElement('div');
      el.dataset.ggsNote = '';
    }
    el.textContent = text;
    const part = cls => Object.assign(document.createElement('span'), { className: `ggs-more ${cls}` });
    if (pics.length) {
      const box = part('pics');
      for (const src of pics) box.append(Object.assign(document.createElement('img'), { src, alt: '' }));
      el.prepend(box);
    }
    if (extra) el.append(Object.assign(part('extra'), { textContent: extra }));
    el.hidden = !text;
    return el;
  }
  function notesIn(div) {
    if (!notesStyle?.isConnected) {
      notesStyle = Object.assign(document.createElement('style'), { textContent: NOTES_CSS });
      document.head.append(notesStyle);
    }
    let box = div.querySelector(':scope > [data-ggs-notes]');
    if (!box) {
      box = document.createElement('div');
      box.dataset.ggsNotes = '';
      div.append(box);
    }
    return box;
  }

  // Guess presses (the button's click or Space), caught before GeoGuessr sees them, for the
  // scripts with a beforeGuess hook. `passing` lets our own press afterwards through.
  // beforeGuess hook -> its script's id
  const guessHooks = new Map();
  let passing = false;
  let swallowUp = false;
  function isGuessPress(e) {
    if (e.type === 'keydown') return e.code === 'Space' && !ggs.isTyping(e) && !!ggs.maps.guessMapElement();
    return !!ggs.maps.guessButton()?.contains(e.target);
  }
  // A hook that threw answers this: the press is held back once (see guessHook below).
  const ERRORED = Symbol('errored');
  // Any hook returning false blocks the guess. Otherwise the last point given wins, and `by`
  // is the script that gave it. errored: a hook threw.
  function askGuessHooks() {
    let point = null;
    let by = null;
    let block = false;
    let errored = false;
    for (const [fn, id] of guessHooks) {
      const r = fn();
      if (r === false || r === ERRORED) block = true;
      else if (r) [point, by] = [r, id];
      errored ||= r === ERRORED;
    }
    return { point, by, block, errored };
  }
  // The press was already held back, so a pin that can't be moved is said out loud, and for
  // the rest of the round presses go through as they are, so the player can still guess.
  let guessFailedIn = null;
  function guessAt(p, by) {
    try {
      ggs.maps.placeGuess(p.lat, p.lng, { pan: false });
    } catch (err) {
      ggs.log('could not move the guess', err);
      guessFailedIn = ggs.game.roundKey();
      ggs.status(by, "Couldn't move the guess, press Guess again to guess as it is. Please tell Orlando");
      return;
    }
    passing = true;
    // Waits so GeoGuessr takes the new pin first.
    setTimeout(() => {
      if (!ggs.maps.submitGuess()) ggs.maps.pressSpace();
      passing = false;
    }, 150);
  }
  // The keyup after a swallowed Space press goes too (the player's, not our own pressSpace's).
  // Leaving the window while it's held loses that keyup, so the wait is dropped then.
  addEventListener('blur', () => {
    swallowUp = false;
  });
  function onKeyUp(e) {
    if (!swallowUp || e.code !== 'Space' || !e.isTrusted || ggs.isTyping(e)) return;
    swallowUp = false;
    e.stopImmediatePropagation();
  }
  // When a hook last held a press back on purpose (performance.now()), for boards pressing
  // Guess. A hook that threw doesn't count: the board's next press goes past it.
  let heldAt = -1;
  // Space held down repeats; only the first press counts, so repeats can't slip past a hook.
  function swallowRepeat(e) {
    if (!(e.type === 'keydown' && e.repeat && isGuessPress(e))) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  }
  // Our own press going through, or the pin couldn't be moved this round.
  const standingAside = () => passing || guessFailedIn === ggs.game.roundKey();
  function onPress(e) {
    if (e.type === 'keyup') return onKeyUp(e);
    if (!guessHooks.size || swallowRepeat(e) || standingAside() || !isGuessPress(e)) return;
    const asked = askGuessHooks();
    if (asked.point || asked.block) holdBack(e, asked);
  }
  // The press is swallowed, then moved to the hooks' point or stopped.
  function holdBack(e, { point, by, block, errored }) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keydown') swallowUp = true;
    if (block && !errored) heldAt = performance.now();
    if (!block) guessAt(point, by);
  }
  for (const type of ['click', 'keydown', 'keyup']) window.addEventListener(type, onPress, true);

  // A hint that lied says so in its own note ("Area was a lie") once the player has guessed or
  // the round is over. A guess is Guess clicked or Space with a pin down (board guesses press
  // the same button). Over is the guess map gone OVER_MS, and the note stays on the results map.
  const OVER_MS = 1500;
  // Lookups of the round's location, RETRY_MS apart.
  const LOCATION_TRIES = 3;
  const RETRY_MS = 5000;
  // Each running aid's own-up, called on a guess.
  const owners = new Set();
  const onGuessed = e => {
    if (isGuessPress(e) && ggs.maps.lastGuess()) for (const fn of owners) fn();
  };
  for (const type of ['click', 'keydown']) window.addEventListener(type, onGuessed, true);

  // Lying (an aid with `lies`): each round there's a 50% chance it works from a made-up spot
  // instead of the real one. The coin and the spots are seeded like the shapes, so a reload
  // doesn't flip them. Made-up spots are points on random countries' outlines. For aids that
  // draw shapes, the first spot whose shapes leave the real location out is used.
  async function fakes(rand) {
    const geo = await loadGeo();
    const codes = Object.keys(geo).sort();
    const pick = list => list[Math.floor(rand() * list.length)];
    return Array.from({ length: 20 }, () => {
      const [lng, lat] = pick(pick(pick(geo[pick(codes)])));
      return { lat, lng };
    });
  }

  // A circle's ring: a marker RING_PX in radius on its centre, so it can be found zoomed out.
  const ringIcon = look => ({
    path: 0,
    scale: RING_PX,
    strokeColor: look.strokeColor,
    strokeWeight: 3,
    fillColor: look.fillColor,
    fillOpacity: 0.3,
  });

  ggs.aid = (id, hooks) => ({
    start(cfg) {
      let map = null;
      let round = null;
      let real = null;
      let loc = null;
      let lying = null;
      let lies = null;
      let stopped = false;
      const shapes = [];
      let shapesKey = '';
      let extras = [];
      let listener = null;
      let zoomListener = null;
      let note = null;
      let noteText = '';
      let noteMore;
      let detach = null;
      // the map the guess map left, until it's back
      let left = null;
      const gm = () => window.google.maps;
      const colour = () => (typeof hooks.colour === 'function' ? hooks.colour(ctx) : hooks.colour);
      const look = () => {
        const c = colour();
        return c ? { ...STYLE, strokeColor: c, fillColor: c } : STYLE;
      };
      const make = ({ type, ...o }) => new (gm()[type])({ ...look(), ...o, map });
      const clear = list => {
        for (const o of list) o.setMap(null);
        list.length = 0;
      };
      const seed = (what, p) => seeded(`${id}|${what}|${ggs.game.context()?.token}|${p?.lat}|${p?.lng}`);
      const ctx = {
        get cfg() {
          return cfg;
        },
        get map() {
          return map;
        },
        get loc() {
          return loc;
        },
        get gm() {
          return gm();
        },
        rand: () => seed('shape', loc),
        pick: () => seed('pick', real),
        // Takes a spec or a ready-made overlay.
        add(spec) {
          const o = spec.setMap ? spec : make(spec);
          if (o === spec) o.setMap(map);
          extras.push(o);
          return o;
        },
        remove(o) {
          o.setMap(null);
          extras = extras.filter(x => x !== o);
        },
        note(text, more) {
          if (stopped) return;
          note = fillNote(note, text, more);
          noteText = text;
          noteMore = more;
          if (text && map && note.parentNode?.parentNode !== map.getDiv()) notesIn(map.getDiv()).append(note);
        },
        status: text => ggs.status(id, text),
      };
      // A hook that throws holds that press back and says so; on the next press of the round it
      // stands aside, so the player is never stuck unable to guess.
      let hookFailedIn = null;
      const guessHook =
        hooks.beforeGuess &&
        (() => {
          if (hookFailedIn === ggs.game.roundKey()) return null;
          try {
            return hooks.beforeGuess(ctx);
          } catch (err) {
            hookFailedIn = ggs.game.roundKey();
            ggs.log(`${id} beforeGuess failed`, err);
            const msg = `Something went wrong, press Guess again to guess without ${name()}`;
            ctx.status(msg);
            ctx.note(msg);
            return ERRORED;
          }
        });
      if (guessHook) guessHooks.set(guessHook, id);
      const css = hooks.css && Object.assign(document.createElement('style'), { textContent: hooks.css });
      if (css) document.head.append(css);

      // The key for a coloured hint: its name on its colour.
      const name = () => hooks.name?.(ctx) ?? ggs.registry.find(m => m.id === id)?.name ?? id;
      // owned is the round whose lie was owned up to.
      let goneSince = 0;
      let owned = null;
      function ownUp() {
        if (!lying || !loc || loc === real || !note?.textContent) return;
        owned = round;
        ctx.note(`${name()} was a lie`);
      }
      owners.add(ownUp);
      function label() {
        ctx.note(name());
        if (note) Object.assign(note.style, { background: colour(), color: '#fff' });
      }

      // A circle under RING_PX in radius on screen is swapped for its ring, so the two never
      // show at once. Metres per pixel come from the zoom.
      function rings() {
        const z = map?.getZoom();
        for (const o of shapes) {
          if (!o.ring || z == null) continue;
          const px = o.getRadius() / ((156543 * Math.cos((o.getCenter().lat() * Math.PI) / 180)) / 2 ** z);
          o.ring.setVisible(px < RING_PX);
          o.setVisible(px >= RING_PX);
        }
      }

      // GeoGuessr made a new map, so move everything onto it.
      function moveTo(now) {
        map = now;
        listener?.remove();
        zoomListener?.remove();
        listener = gm().event.addListener(map, 'click', e => {
          if (ggs.maps.placing() || !e?.latLng) return;
          if (e.domEvent?.shiftKey) hooks.unpin?.(ctx);
          else hooks.click?.(e.latLng, ctx);
        });
        // At once, not on the next tick, so the swap doesn't trail the zoom.
        zoomListener = gm().event.addListener(map, 'zoom_changed', rings);
        for (const o of extras) o.setMap(map);
        shapesKey = '';
        if (noteText) ctx.note(noteText, noteMore);
        detach?.();
        detach = hooks.attach?.(ctx) ?? null;
      }

      function newRound(key) {
        round = key;
        real = loc = lying = lies = null;
        clear(shapes);
        clear(extras);
        shapesKey = '';
        ctx.note('');
        hooks.round?.(ctx);
        if (hooks.usesLocation !== false) findLocation(key);
      }

      // A failed lookup (a network blip) is tried again a few times before giving up.
      function findLocation(key, tries = 1) {
        ggs.game.roundLocation().then(l => gotLocation(key, l, tries));
      }
      function gotLocation(key, l, tries) {
        // Moved on, or stopped.
        if (round !== key) return;
        real = l;
        ctx.status(l ? '' : ggs.game.whyNoRound());
        if (!l && tries < LOCATION_TRIES) setTimeout(() => findLocation(key, tries + 1), RETRY_MS);
      }

      // Tosses this round's coin, the first time the real location is known. With lies on, the
      // made-up spots are waited for even when telling the truth, so a lie isn't drawn any later.
      function tossCoin(key) {
        const canLie = !!(hooks.lies || cfg.lies);
        const lie = canLie && seed('lie', real)() < 0.5;
        if (lie === lying) return;
        lying = lie;
        lies = null;
        loc = canLie ? null : real;
        shapesKey = '';
        if (!canLie) return;
        const current = () => round === key && lying === lie;
        fakes(seed('fake', real)).then(
          list => {
            if (!current()) return;
            lies = lie ? list : null;
            loc = lie ? list[0] : real;
          },
          () => {
            // No outlines to lie with, so tell the truth.
            if (current()) loc = real;
          },
        );
      }

      // The shapes for the current spot. When lying, made-up spots are tried until the shapes
      // miss the real one. loc stays on the one it settled on, for the other hooks too. If none
      // misses it (a huge area), the truth is told, so a "lie" is never secretly the truth.
      // loc is only moved while this draw is still the current one.
      async function draw(want) {
        const current = () => shapesKey === want;
        const specs = await hooks.shapes(ctx);
        const lie = lies ? await nextLie(specs, current) : specs;
        if (!current()) return null;
        if (!lies || !covers(lie, real)) return lie;
        loc = real;
        return hooks.shapes(ctx);
      }
      async function nextLie(specs, current) {
        for (let i = 1; i < lies.length && covers(specs, real) && current(); i++) {
          loc = lies[i];
          specs = await hooks.shapes(ctx);
        }
        return specs;
      }

      // rings() shows a circle's ring in its place while the circle is smaller than it.
      function show(specs) {
        clear(shapes);
        shapes.push(...specs.map(make));
        for (const o of [...shapes]) {
          if (!(o instanceof gm().Circle)) continue;
          o.ring = make({ type: 'Marker', position: o.getCenter(), visible: false, icon: ringIcon(look()) });
          shapes.push(o.ring);
        }
        rings();
        if (hooks.colour) label();
      }

      function redraw(want) {
        shapesKey = want;
        if (lies) loc = lies[0];
        draw(want).then(
          specs => {
            // The settings or round moved on (or it stopped) while it loaded.
            if (specs && shapesKey === want) show(specs);
          },
          err => {
            if (shapesKey === want) ctx.status(`Couldn't draw it (${err.message})`);
          },
        );
      }

      // Follows GeoGuessr onto a new guess map or into a new round, or back onto the same one.
      function catchUp(now, key) {
        if (now !== map || left) moveTo(now);
        left = null;
        if (key !== round) newRound(key);
      }

      function withLocation(key) {
        tossCoin(key);
        // A redraw after the guess put the plain name back.
        if (owned === key) ownUp();
        const want = `${round}|${lying}|${JSON.stringify(cfg)}`;
        if (loc && hooks.shapes && want !== shapesKey) redraw(want);
      }

      // GeoGuessr can move the guess map's Google Map into the results (World mode does), so
      // everything that's only for guessing comes off it: clicks, the script's attach() and
      // its away(). Shapes, overlays and notes stay. Back on the map, attach() runs again.
      function mapGone() {
        if (!goneSince) leaveMap();
        goneSince ||= Date.now();
        if (Date.now() - goneSince > OVER_MS) ownUp();
      }
      function leaveMap() {
        if (!map) return;
        listener?.remove();
        listener = null;
        detach?.();
        detach = null;
        hooks.away?.(ctx);
        left = map;
      }

      const tick = setInterval(() => {
        const now = ggs.maps.findGuessMap();
        const key = ggs.game.roundKey();
        // Guessed counts as gone: the results can show on this same map (and a duel's
        // spectating brings it back), so attach()'s changes come off until the next round.
        if (!now || ggs.game.guessed()) return mapGone();
        goneSince = 0;
        catchUp(now, key);
        hooks.tick?.(ctx);
        rings();
        if (real) withLocation(key);
      }, 300);

      return {
        update(next) {
          cfg = next;
        },
        stop() {
          try {
            hooks.stop?.(ctx);
          } catch (err) {
            ggs.log(`${id} stop failed`, err);
          }
          stopped = true;
          owners.delete(ownUp);
          // Late promises see this and drop their results.
          round = shapesKey = null;
          clearInterval(tick);
          guessHooks.delete(guessHook);
          listener?.remove();
          zoomListener?.remove();
          detach?.();
          clear(shapes);
          clear(extras);
          const box = note?.parentNode;
          note?.remove();
          // The last script's note takes the corner box with it.
          if (box && !box.children.length) box.remove();
          css?.remove();
          ctx.status('');
        },
      };
    },
  });
  // Scripts use the geometry helpers from here. heldSince(t): a hook held a press back since t.
  Object.assign(ggs.aid, ggs.geo, { hints: {}, heldSince: t => heldAt >= t });
})();

// ==================== src/core/pins.js ============================================
// GeoGuessr's guess pin as a picture. GeoGuessr draws its pins with three.js on a see-through
// canvas over the map, so grab() copies that canvas's pixels, trimmed to the pin, and keeps them
// in localStorage. Every grab replaces it, so it follows GeoGuessr's design.
//   look() -> { src, w, h } in CSS px, tip at bottom centre (a plain pin until the first grab)
//   grab() -> Promise of the new look, or null.  HIDE_CSS hides GeoGuessr's pins.
//   make(ctx, latLng, { onClick, onCopied, copy }) -> map overlay for ctx.add(). GeoGuessr's own
//     pin must stay on latLng until onCopied, as that's the pin being grabbed.
(() => {
  const ggs = globalThis.__ggs;
  const KEY = 'ggs-pin';
  const CANVAS = '[data-qa="guess-map"] canvas:not(.gm-style *)';
  const HIDE_CSS = `${CANVAS} { opacity: 0 !important; }`;
  const TRIES = 90; // frames to wait for GeoGuessr to draw its pin
  // GeoGuessr's pin animates in, starting as a sliver, so a grab is kept only once it's at least
  // this big (CSS px) and the same size two frames running. A smaller saved one is from before
  // that check and is dropped.
  const MIN_PX = 12;
  const full = l => l && l.w >= MIN_PX && l.h >= MIN_PX;
  const PLAIN = {
    src: `data:image/svg+xml,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="46" viewBox="-17 -47 34 48">' +
        '<path d="M0,0 C-5,-12 -16,-19 -16,-30 A16,16 0 1 1 16,-30 C16,-19 5,-12 0,0Z" fill="#7950f2" stroke="#fff" stroke-width="2"/></svg>',
    )}`,
    w: 32,
    h: 46,
  };
  let saved = full(ggs.store.get(KEY)) ? ggs.store.get(KEY) : null;
  const look = () => saved ?? PLAIN;

  // This frame's pixels of GeoGuessr's pin canvas, trimmed to what's drawn. Null if it's empty.
  function snap() {
    const c = document.querySelector(CANVAS);
    if (!c?.width) return null;
    const g = Object.assign(document.createElement('canvas'), {
      width: c.width,
      height: c.height,
    }).getContext('2d', { willReadFrequently: true });
    g.drawImage(c, 0, 0);
    const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
    let [x0, y0, x1, y1] = [width, height, -1, -1];
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 8) continue;
      const x = ((i - 3) / 4) % width;
      const y = Math.floor((i - 3) / 4 / width);
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    if (x1 < 0) return null;
    const out = Object.assign(document.createElement('canvas'), { width: x1 - x0 + 1, height: y1 - y0 + 1 });
    out.getContext('2d').drawImage(g.canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    const k = c.width / c.clientWidth || 1;
    return { src: out.toDataURL(), w: out.width / k, h: out.height / k };
  }

  // Read inside an animation frame: outside one the canvas has already been cleared.
  const settled = (l, last) => full(l) && last && l.w === last.w && l.h === last.h;
  const grab = () =>
    new Promise(done => {
      const tryFrame = (n, last) =>
        requestAnimationFrame(() => {
          const l = snap();
          if (settled(l, last)) {
            saved = l;
            ggs.store.set(KEY, l);
            done(l);
          } else if (n >= TRIES) done(null);
          else tryFrame(n + 1, l);
        });
      tryFrame(0, null);
    });

  function make(ctx, latLng, { onClick, onCopied, copy = true } = {}) {
    const { gm } = ctx;
    const pin = new gm.OverlayView();
    const img = document.createElement('img');
    img.style.cssText = `position:absolute;${onClick ? 'cursor:pointer;' : 'pointer-events:none;'}`;
    if (onClick) {
      gm.OverlayView.preventMapHitsAndGesturesFrom(img);
      img.addEventListener('click', e => {
        e.stopPropagation();
        onClick();
      });
    }
    let l = look();
    pin.onAdd = () => pin.getPanes().overlayMouseTarget.append(img);
    pin.draw = () => {
      const p = pin.getProjection()?.fromLatLngToDivPixel(latLng);
      img.src = l.src;
      if (p)
        Object.assign(img.style, { left: `${p.x - l.w / 2}px`, top: `${p.y - l.h}px`, width: `${l.w}px` });
    };
    pin.onRemove = () => img.remove();
    pin.getPosition = () => latLng;
    if (copy) {
      grab().then(got => {
        l = got ?? l;
        pin.draw();
        onCopied?.();
      });
    }
    return pin;
  }

  ggs.pins = { look, grab, make, HIDE_CSS };
})();

// ==================== src/core/mirror.js ==========================================
// Mirrored Street View input for core/view.js, which puts these on ggs.view:
//   mirror(owner, { move, turn, zoom, dragX, dragY, flipX, flipY } | null): Street View input
//     sent the other way (see below). Owners cancel out, so two owners flipping the same thing
//     leave it as normal.
//   copyEvent(e, change) -> an untrusted copy of an input event. scripts/lag uses it too.
// The panorama comes from ggs.view.panoElement(), only ever read once view.js has loaded.
(() => {
  const ggs = globalThis.__ggs;
  // view.js's sheets over the panorama carry this.
  const HOST = 'data-ggs-view';
  const panoElement = () => ggs.view.panoElement();
  const panoAt = el => ggs.maps.panoramaAt(el);

  // ---- mirrored input ----
  // Street View input is caught at the window in the capture phase and swallowed. A changed copy
  // goes to the same target, so the Maps API sees it the other way round:
  //   move/turn/zoom swap their keys (and zoom the wheel).
  //   dragX/Y mirror drags around where the press was.
  //   flipX/Y mirror every mouse position around the panorama's centre. A flipped picture then
  //   follows the cursor, and click-to-move goes where you clicked.
  // Copies are marked and pass untouched. These listeners are added after core/lock.js's, so a
  // No move/pan/zoom lock still swallows the original.
  const key = (k, code, keyCode) => ({ key: k, code, keyCode });
  const SWAP = {
    move: {
      ArrowUp: key('ArrowDown', 'ArrowDown', 40),
      ArrowDown: key('ArrowUp', 'ArrowUp', 38),
      w: key('s', 'KeyS', 83),
      s: key('w', 'KeyW', 87),
      W: key('S', 'KeyS', 83),
      S: key('W', 'KeyW', 87),
    },
    turn: {
      ArrowLeft: key('ArrowRight', 'ArrowRight', 39),
      ArrowRight: key('ArrowLeft', 'ArrowLeft', 37),
      a: key('d', 'KeyD', 68),
      d: key('a', 'KeyA', 65),
      A: key('D', 'KeyD', 68),
      D: key('A', 'KeyA', 65),
    },
    zoom: {
      '+': key('-', 'Minus', 189),
      '=': key('-', 'Minus', 189),
      '-': key('=', 'Equal', 187),
      _: key('=', 'Equal', 187),
    },
  };
  // Every event field the copies need. The constructor ignores the ones its type lacks.
  const FIELDS = [
    'bubbles',
    'cancelable',
    'composed',
    'view',
    'detail',
    'ctrlKey',
    'shiftKey',
    'altKey',
    'metaKey',
    'key',
    'code',
    'location',
    'repeat',
    'keyCode',
    'which',
    'charCode',
    'screenX',
    'screenY',
    'clientX',
    'clientY',
    'movementX',
    'movementY',
    'button',
    'buttons',
    'relatedTarget',
    'pointerId',
    'pointerType',
    'isPrimary',
    'width',
    'height',
    'pressure',
    'tiltX',
    'tiltY',
    'twist',
    'deltaX',
    'deltaY',
    'deltaZ',
    'deltaMode',
  ];
  const POINTER = [
    'pointerdown',
    'mousedown',
    'pointermove',
    'mousemove',
    'pointerup',
    'mouseup',
    'pointercancel',
    'click',
    'dblclick',
  ];
  // owner -> wanted flips
  const mirrors = new Map();
  const want = k => [...mirrors.values()].filter(m => m[k]).length % 2 === 1;
  const ours = new WeakSet();
  // The panorama's picture, not our own sheets over it (scratch card, masks).
  const onPano = t => !!panoElement()?.contains(t) && !t.closest?.(`[${HOST}]`);

  // An untrusted copy of an input event, with `change` applied. scripts/lag uses it too.
  function copyEvent(e, change = {}) {
    const init = {};
    for (const f of FIELDS) if (f in e) init[f] = e[f];
    Object.assign(init, change);
    const copy = new e.constructor(e.type, init);
    // Some engines ignore keyCode/which in the init, so pin them on the copy.
    for (const f of ['keyCode', 'which']) {
      if (f in init && copy[f] !== init[f]) Object.defineProperty(copy, f, { value: init[f] });
    }
    return copy;
  }
  function resend(e, change) {
    const copy = copyEvent(e, change);
    ours.add(copy);
    e.stopImmediatePropagation();
    e.target.dispatchEvent(copy);
    if (copy.defaultPrevented || e.type.endsWith('move')) e.preventDefault();
  }

  // e.code held down -> the swap sent for it, so its keyup matches.
  const sent = new Map();
  function onKey(e) {
    if (!mirrors.size || ours.has(e) || ggs.isTyping(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || ggs.maps.guessMapElement()?.contains(e.target)) return;
    const to = swapFor(e);
    if (to) resend(e, { ...to, which: to.keyCode });
  }
  // The key to send instead, if any. A keyup sends whatever its keydown did.
  function swapFor(e) {
    const id = e.code || e.key;
    if (e.type !== 'keydown') {
      const to = sent.get(id);
      sent.delete(id);
      return to;
    }
    const to = ['move', 'turn', 'zoom'].map(kind => want(kind) && SWAP[kind][e.key]).find(Boolean);
    if (to) sent.set(id, to);
    return to;
  }
  function onWheel(e) {
    if (mirrors.size && !ours.has(e) && want('zoom') && onPano(e.target)) {
      resend(e, { deltaX: -e.deltaX, deltaY: -e.deltaY, deltaZ: -e.deltaZ });
    }
  }
  // Click-to-move with `move` flipped. Google's own is off (clickToGo), and a click that wasn't
  // a drag walks to the link pointing furthest from where you clicked.
  // pressAt is where the press was. Google's clickToGo is held off through ggs.lock, which keeps
  // it off on new panoramas and puts GeoGuessr's own setting (off in No Move games) back after.
  let pressAt = null;
  const clickToGo = () => ggs.lock.clickToGo('mirror', want('move'));
  function walkBack(x) {
    const el = panoElement();
    const p = panoAt(el);
    const links = p?.getLinks?.();
    // never in a game that doesn't let you move
    if (!links?.length || !ggs.lock.gameAllows(p, 'clickToGo')) return;
    const r = el.getBoundingClientRect();
    const pov = p.getPov();
    const fov = 180 / 2 ** (p.getZoom?.() ?? 1);
    const away = pov.heading + ((x - r.left) / r.width - 0.5) * fov + 180;
    const off = l => Math.abs(((((l.heading - away) % 360) + 540) % 360) - 180);
    p.setPano(links.reduce((a, b) => (off(b) < off(a) ? b : a)).pano);
  }

  let from = null;
  const isPress = e => e.type === 'pointerdown' || e.type === 'mousedown';
  const flip = (v, c, on) => (on ? 2 * c - v : v);

  function onPointer(e) {
    if (ours.has(e) || !mirrors.size) return;
    if (isPress(e)) pressAt = { x: e.clientX, y: e.clientY };
    if (e.type === 'click' && want('move') && onPano(e.target)) {
      clickBack(e);
      return;
    }
    const r = panoElement()?.getBoundingClientRect();
    trackDrag(e);
    if (!r || !(onPano(e.target) || from)) return;
    const { x, y } = mirrored(e, r);
    // Cleared a tick later, so the click after a release still mirrors.
    if (/up|cancel/.test(e.type)) {
      setTimeout(() => {
        from = null;
      });
    }
    resendAt(e, x, y);
  }
  // A click that wasn't a drag walks back, from where it would land in the flipped picture.
  function clickBack(e) {
    const still = pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) < 5;
    e.stopImmediatePropagation();
    const r = panoElement()?.getBoundingClientRect();
    if (still && r && !ggs.lock.held('move')) {
      walkBack(want('flipX') ? 2 * (r.left + r.width / 2) - e.clientX : e.clientX);
    }
  }
  // from is where a left-button drag on the panorama started.
  function trackDrag(e) {
    if (isPress(e)) from = e.button === 0 && onPano(e.target) ? { x: e.clientX, y: e.clientY } : null;
    // A move with no button held means the press ended out of sight.
    if (e.type.endsWith('move') && e.buttons === 0) from = null;
  }
  // A mouse position is first mirrored round the centre (flip), then round the press (drag).
  function mirrored(e, r) {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let x = flip(e.clientX, cx, want('flipX'));
    let y = flip(e.clientY, cy, want('flipY'));
    if (from && !isPress(e)) {
      x = flip(x, flip(from.x, cx, want('flipX')), want('dragX'));
      y = flip(y, flip(from.y, cy, want('flipY')), want('dragY'));
    }
    return { x, y };
  }
  function resendAt(e, x, y) {
    const dx = x - e.clientX;
    const dy = y - e.clientY;
    if (!dx && !dy) return;
    const sx = want('flipX') !== (!!from && want('dragX')) ? -1 : 1;
    const sy = want('flipY') !== (!!from && want('dragY')) ? -1 : 1;
    resend(e, {
      clientX: x,
      clientY: y,
      screenX: e.screenX + dx,
      screenY: e.screenY + dy,
      movementX: sx * e.movementX,
      movementY: sy * e.movementY,
    });
  }
  const onBlur = e => {
    if (e.target !== window) return;
    from = null;
    sent.clear();
  };
  const LISTENERS = [
    ['keydown', onKey],
    ['keyup', onKey],
    ['wheel', onWheel],
    ['blur', onBlur],
    ...POINTER.map(t => [t, onPointer]),
  ];
  // Added once, at document_start, so they run before GeoGuessr's and the Maps API's own
  // window listeners. They do nothing while no owner wants anything.
  for (const [t, fn] of LISTENERS) addEventListener(t, fn, { capture: true, passive: false });
  function mirror(owner, m) {
    if (m) mirrors.set(owner, m);
    else mirrors.delete(owner);
    if (!mirrors.size) {
      from = null;
      sent.clear();
    }
    clickToGo();
  }

  ggs.viewMirror = { mirror, copyEvent };
})();

// ==================== src/core/view.js ============================================
// View modes, shared by the scripts that change how Street View looks. One animation-frame
// loop, running only while something uses it, keeps effects and sheets on the current panorama
// (GeoGuessr swaps it) and the guess map (it grows on hover).
//   ggs.view.effect(owner, { filter, transform } | null): CSS on the panorama's picture
//     (Google's .gm-style layer), so the HUD and guess map are never touched. transform may be
//     a function (time ms, w, h) -> string. Owners' effects are combined. null removes one.
//   ggs.view.script(id, cfg => effect): a whole script that only sets one effect.
//   ggs.view.mask({ over: 'pano' | 'screen', look: 'paper' | 'blank', cut(w, h) }) -> { stop() }:
//     a sheet over the panorama (inside its element, so the HUD stays on top) or the whole
//     window. It has holes where cut() returns SVG path data, and null hides it. The painted
//     part swallows clicks, wheel and drags. The holes let them through.
//   ggs.view.mirror(owner, flips | null) and ggs.view.copyEvent(e, change): see core/mirror.js.
//   ggs.view.shape.rect / circle / poly build that path data.
//   ggs.view.place(host, { screen, draw(moved) }) -> { stop() }: keeps an element of your own
//     in the panorama on screen (or on the page) every frame, as masks are. scratch uses it.
//   ggs.view.swallow(host, extraTypes) stops clicks, wheel and touches on host, as on a mask.
//   guessArea() is the guess map's rect with its Guess button (null outside a round).
//   lastTile() is when the last Street View tile reached the screen (performance.now()).
(() => {
  const ggs = globalThis.__ggs;
  const HOST = 'data-ggs-view';
  // Fallbacks for a panorama made before the hook was in place. radio uses the same pair.
  const PANO_SELECTORS = ['[data-qa="panorama"]', '[class*="game_panorama"]'];

  // ---- finding the panorama ----
  // Container elements of the last few StreetViewPanoramas, newest last.
  let hooked = [];
  ggs.maps.hook('StreetViewPanorama', (_p, args) => {
    if (!(args[0] instanceof Element)) return;
    hooked = [...hooked.filter(e => e.isConnected), args[0]].slice(-5);
  });

  // The Street View element on screen. Never one holding the guess map, so nothing done to
  // it can reach the map.
  function panoElement() {
    const map = ggs.maps.guessMapElement();
    const ok = el => el?.isConnected && el.offsetWidth > 0 && !(map && el.contains(map));
    return (
      [...hooked].reverse().find(ok) ?? PANO_SELECTORS.map(s => document.querySelector(s)).find(ok) ?? null
    );
  }
  // The picture inside it: Google's .gm-style layer, or its first child that isn't ours.
  const sceneOf = pano =>
    [...pano.children].find(c => c.classList.contains('gm-style')) ??
    [...pano.children].find(c => !c.hasAttribute(HOST)) ??
    null;

  // The guess map's area: the smallest element holding both the map and its Guess button,
  // so the map's own size buttons are in it too. If that is most of the window, the two
  // rects together instead.
  function guessArea() {
    const map = ggs.maps.guessMapElement();
    if (!map) return null;
    const btn = ggs.maps.guessButton();
    let box = map.closest(ggs.maps.GUESS_AREA) ?? (btn ? map.parentElement : null);
    while (box && btn && !box.contains(btn)) box = box.parentElement;
    const r = box?.getBoundingClientRect();
    if (r && r.width * r.height < innerWidth * innerHeight * 0.6) return r;
    const rects = [map, btn].filter(Boolean).map(e => e.getBoundingClientRect());
    const left = Math.min(...rects.map(q => q.left));
    const top = Math.min(...rects.map(q => q.top));
    const right = Math.max(...rects.map(q => q.right));
    const bottom = Math.max(...rects.map(q => q.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  // A filter that changes nothing, last in line: it only notes when tiles arrive.
  let tileAt = 0;
  ggs.tiles.filter((_rec, source) => {
    tileAt = performance.now();
    return source;
  }, 99);
  const lastTile = () => tileAt;

  // ---- path data ----
  const n = v => Math.round(v * 10) / 10;
  const shape = {
    poly: pts => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`,
    circle: (cx, cy, r) =>
      `M${n(cx - r)} ${n(cy)}` + `a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`,
    rect(x, y, w, h, r = 0) {
      r = Math.min(r, w / 2, h / 2);
      if (!r)
        return shape.poly([
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ]);
      const arc = (dx, dy) => `a${n(r)} ${n(r)} 0 0 1 ${n(dx)} ${n(dy)}`;
      return (
        `M${n(x + r)} ${n(y)}H${n(x + w - r)}${arc(r, r)}V${n(y + h - r)}` +
        `${arc(-r, r)}H${n(x + r)}${arc(-r, -r)}V${n(y + r)}${arc(r, -r)}Z`
      );
    },
  };

  // ---- effects on the picture ----
  // owner -> { filter, transform }
  const effects = new Map();
  // { scene, pano, saved inline styles, last transform }
  let applied = null;
  const PROPS = { scene: ['filter', 'transform', 'willChange'], pano: ['overflow'] };

  function release() {
    if (!applied) return;
    for (const k of PROPS.scene) applied.scene.style[k] = applied.saved.scene[k];
    for (const k of PROPS.pano) applied.pano.style[k] = applied.saved.pano[k];
    applied = null;
  }

  function paint(now) {
    const pano = effects.size ? panoElement() : null;
    const scene = pano && sceneOf(pano);
    if (applied && applied.scene !== scene) release();
    if (!scene) return;
    applied ??= { scene, pano, saved: { scene: keep(scene, PROPS.scene), pano: keep(pano, PROPS.pano) } };
    const { width: w, height: h } = pano.getBoundingClientRect();
    const { filter, transform } = combined(now, w, h);
    if (scene.style.filter !== filter) scene.style.filter = filter || applied.saved.scene.filter;
    if (applied.transform !== transform) setTransform(transform);
  }
  const keep = (el, keys) => Object.fromEntries(keys.map(k => [k, el.style[k]]));

  // Every owner's effect together, as one filter and one transform.
  function combined(now, w, h) {
    const all = [...effects.values()];
    const filter = all
      .map(e => e.filter)
      .filter(Boolean)
      .join(' ');
    const transform = all
      .map(e => (typeof e.transform === 'function' ? e.transform(now, w, h) : e.transform))
      .filter(Boolean)
      .join(' ');
    return { filter, transform };
  }

  function setTransform(transform) {
    const { scene, pano, saved } = applied;
    applied.transform = transform;
    scene.style.transform = transform || saved.scene.transform;
    scene.style.willChange = transform ? 'transform' : saved.scene.willChange;
    // A transformed picture is clipped to the panorama's box, so a scaled-up one can't spill out.
    pano.style.overflow = transform ? 'hidden' : saved.pano.overflow;
  }

  function effect(owner, e) {
    if (e) effects.set(owner, e);
    else effects.delete(owner);
    run();
  }
  const script = (id, make) => ({
    start(cfg) {
      const update = c => effect(id, make(c));
      update(cfg);
      return { update, stop: () => effect(id, null) };
    },
  });

  // ---- masks ----
  const LOOKS = {
    // Cream paper and an ink edge with a hard shadow, like the popup.
    paper: {
      paper: ggs.PAPER,
      edge: ggs.INK,
      width: 3,
      shadow: 'rgba(28,26,46,.3)',
    },
    // ggs.BLANK with a thin cream edge round the holes.
    blank: {
      paper: ggs.BLANK,
      edge: 'rgba(245,241,232,.8)',
      width: 2,
      shadow: null,
    },
  };
  const BLOCKED = [
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'click',
    'dblclick',
    'contextmenu',
    'wheel',
    'touchstart',
    'touchmove',
  ];
  // Stops input on host (plus any extra event types) from reaching Street View or GeoGuessr.
  const swallow = (host, extra = []) => {
    for (const type of [...BLOCKED, ...extra]) host.addEventListener(type, e => e.stopPropagation());
  };

  function mask({ over, look: lookName, cut }) {
    const look = LOOKS[lookName] ?? LOOKS.paper;
    const screen = over === 'screen';
    const host = document.createElement('div');
    host.setAttribute(HOST, '');
    host.style.cssText =
      `all: initial; position: ${screen ? 'fixed' : 'absolute'}; inset: 0; display: block;` +
      ` z-index: ${screen ? 2147482000 : 2147483000}; pointer-events: none;`;
    swallow(host);
    const root = host.attachShadow({ mode: 'open' });
    const shadow = look.shadow
      ? `<path class="shadow" fill-rule="evenodd" fill="${look.shadow}" transform="translate(5 5)"/>`
      : '';
    ggs.html(
      root,
      `<style>
        svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden;
              pointer-events: none; }
        .sheet { pointer-events: visiblePainted; cursor: default; }
      </style>
      <svg xmlns="http://www.w3.org/2000/svg">
        ${shadow}
        <path class="sheet" fill-rule="evenodd" fill="${look.paper}" stroke="${look.edge}"
              stroke-width="${look.width}" stroke-linejoin="round"/>
      </svg>`,
    );
    let last = null;
    function drawHoles(moved) {
      const w = host.clientWidth;
      const h = host.clientHeight;
      const holes = cut(w, h);
      host.hidden = holes === null;
      // The outer edge is 20px past the box so its stroke is off screen. Only the holes' edges show.
      const d = holes === null ? '' : `M-20 -20H${w + 20}V${h + 20}H-20Z${holes}`;
      if (d === last && !moved) return;
      last = d;
      for (const p of root.querySelectorAll('path')) p.setAttribute('d', d);
    }
    return place(host, { screen, draw: drawHoles });
  }

  // ---- placing a sheet ----
  // Keeps host in the panorama on screen (or on the page, for a screen sheet), checked every
  // animation frame. A new panorama gets its sheet in the frame it first paints, so a new
  // round or a swapped panorama never shows uncovered. draw(moved) then runs every frame the
  // sheet is on the page; moved is true when it has just been put somewhere new.
  // place(host, { screen, draw }) -> { stop() }
  const sheets = new Set();
  function place(host, { screen = false, draw }) {
    const s = { pano: null };
    function unpin() {
      if (s.pano) unpinPano(s.pano);
      s.pano = null;
    }
    s.frame = () => {
      const parent = screen ? document.body : panoElement();
      if (!parent) {
        host.remove();
        unpin();
        return;
      }
      const moved = host.parentElement !== parent;
      if (moved) {
        unpin();
        parent.append(host);
        if (!screen) {
          s.pano = parent;
          pinPano(parent);
        }
      }
      draw?.(moved);
    };
    sheets.add(s);
    run();
    return {
      stop() {
        sheets.delete(s);
        host.remove();
        unpin();
      },
    };
  }

  // A panorama with sheets in it becomes its own stacking layer, so their z-index stays
  // inside it and GeoGuessr's HUD keeps drawing above them. Sheets share it: its own
  // isolation and position come back when the last one leaves.
  // panorama element -> { count, saved }
  const pinned = new Map();
  function pinPano(pano) {
    const p = pinned.get(pano);
    if (p) return p.count++;
    pinned.set(pano, { count: 1, saved: { isolation: pano.style.isolation, position: pano.style.position } });
    pano.style.isolation = 'isolate';
    if (getComputedStyle(pano).position === 'static') pano.style.position = 'relative';
  }
  function unpinPano(pano) {
    const p = pinned.get(pano);
    if (!p || --p.count > 0) return;
    pinned.delete(pano);
    Object.assign(pano.style, p.saved);
  }

  // ---- the loop ----
  let raf = 0;
  function run() {
    if (raf) return;
    const frame = now => {
      raf = 0;
      try {
        paint(now);
        for (const s of sheets) s.frame();
      } catch (err) {
        ggs.log('view update failed', err);
      }
      if (effects.size || sheets.size) raf = requestAnimationFrame(frame);
      else release();
    };
    raf = requestAnimationFrame(frame);
  }

  ggs.view = {
    panoElement,
    guessArea,
    lastTile,
    effect,
    script,
    mask,
    swallow,
    shape,
    place,
    ...ggs.viewMirror,
  };
})();

// ==================== src/form-parts.js ===========================================
// Pieces of the settings form (src/form.js), loaded just before it wherever it is (popup,
// in-page panel, userscript). Plain HTML and two widgets, with no settings of their own.
//   ggs.formParts.flatHtml(meta): a flat script's card part, a button per option.
//   ggs.formParts.scriptHtml(meta): a script's card part: switch, options, a "More" fold.
//   ggs.formParts.stops(el, opt, value, pick(v)) -> { show(v) }: a slider with a label per
//     stop. pick gets each value the user chooses, show() shows one set elsewhere.
//   ggs.formParts.searchBox(container, registry, text(card)): the search box over the cards.
//   ggs.formParts.searchText(meta): what the search looks in for one script.
//   ggs.formParts.matches(q, text): whether text has a word starting with the query.
(() => {
  globalThis.__ggs ??= {};
  const ggs = globalThis.__ggs;

  const field = o => {
    const type = o.secret ? 'password' : 'text';
    return (
      `<label class="row"><span class="text">${o.label}</span>
         <input type="${type}" class="field" data-key="${o.key}" placeholder="${o.placeholder ?? ''}"` +
      ' autocomplete="off"></label>'
    );
  };
  const select = o => {
    const choices = o.choices.map(c => `<option value="${c.value}">${c.label}</option>`).join('');
    return `<label class="row"><span class="text">${o.label}</span>
         <select data-key="${o.key}">${choices}</select></label>`;
  };
  // A label per stop: the stops sit under their labels.
  const stopsSlider = o => {
    const marks = o.marks.map(m => `<span data-t="${m}">${m}</span>`).join('');
    return (
      `<div class="row slider"><span class="text">${o.label}</span>
         <span class="stops" data-key="${o.key}" tabindex="0" role="slider" aria-label="${o.label}">` +
      `<span class="track"><i></i><b></b></span>
         <span class="marks">${marks}</span></span></div>`
    );
  };
  const rangeSlider = o =>
    `<label class="row slider"><span class="text">${o.label}${o.steps ? ': <b class="val"></b>' : ''}</span>
         <input type="range" data-key="${o.key}" min="${o.min}" max="${o.max}" step="1">
         ${marksHtml(o)}</label>`;
  // A plain slider's labels, spread out. With `steps` (a name per stop) only the ends are
  // marked, and the label says the stop it's on.
  function marksHtml(o) {
    const ends = o.steps ? [o.steps[0], o.steps.at(-1)] : o.marks;
    return `<span class="marks">${ends.map(m => `<span>${m}</span>`).join('')}</span>`;
  }
  // One of a few, as a row of buttons.
  const buttons = o => {
    const list = o.choices.map(
      c =>
        `<button type="button" class="tog opt" data-key="${o.key}" data-value="${c.value}">${c.label}</button>`,
    );
    return `<div class="row boxes">${list.join('')}</div>`;
  };
  const OPTION = {
    mic: o => `<button type="button" class="micnote" hidden>${o.label}</button>`,
    text: field,
    select,
    slider: o => (o.marks?.length === o.max - o.min + 1 ? stopsSlider(o) : rangeSlider(o)),
    buttons,
  };
  const option = o =>
    OPTION[o.type]?.(o) ?? `<button type="button" class="tog opt" data-key="${o.key}">${o.label}</button>`;

  // Checkboxes are buttons that light up. Side-by-side ones share a row.
  const options = list =>
    list
      .map(option)
      .join('')
      .replace(
        /(<button type="button" class="tog opt" data-key="[^"]*">[^<]*<\/button>)+/g,
        row => `<div class="row boxes">${row}</div>`,
      );

  // Flat: a button per option, and "enabled" is any option on. No name when grouped.
  function flatHtml(meta) {
    const list = meta.options
      .map(o => `<button type="button" class="tog" data-key="${o.key}">${o.label}</button>`)
      .join('');
    return `
        <div class="row boxes">
          ${meta.group ? '' : `<span class="text"><span class="name">${meta.name}</span></span>`}
          ${list}
        </div><div class="status"></div>`;
  }

  function scriptHtml(meta) {
    const more = meta.options.some(o => o.hidden)
      ? `<details class="more"><summary>${meta.moreLabel ?? 'More'}</summary>` +
        `${options(meta.options.filter(o => o.hidden))}</details>`
      : '';
    return `
        <label class="row">
          <span class="text"><span class="name">${meta.name}</span><span class="desc">${meta.description}</span></span>
          <input type="checkbox" class="switch" data-key="enabled">
        </label>
        <div class="opts">${options(meta.options.filter(o => !o.hidden))}${more}<div class="status"></div></div>`;
  }

  // A slider with a label per stop. The labels are spread to fit and each stop sits at its
  // label's centre, so the stops aren't evenly spaced. The end ones sit at the track's ends,
  // thumb flush with the edge like a native range. Click, drag or arrow keys pick one.
  function stops(el, opt, value, pick) {
    const labels = [...el.querySelectorAll('.marks span')];
    // Half the thumb's width.
    const THUMB = 8;
    const centres = () => {
      const r = el.getBoundingClientRect();
      const c = labels.map(l => {
        const b = l.getBoundingClientRect();
        return b.left + b.width / 2 - r.left;
      });
      return c.map((x, i) => (i === 0 ? THUMB : i === c.length - 1 ? r.width - THUMB : x));
    };
    const draw = () => {
      labels.forEach((l, i) => {
        l.classList.toggle('on', i === value - opt.min);
      });
      el.style.setProperty('--x', `${centres()[value - opt.min] ?? 0}px`);
      el.setAttribute('aria-valuenow', value);
    };
    const set = v => {
      v = Math.max(opt.min, Math.min(opt.max, v));
      if (v === value) return;
      value = v;
      draw();
      pick(v);
    };
    const at = e => {
      const x = e.clientX - el.getBoundingClientRect().left;
      const c = centres();
      const nearest = c.reduce((best, cx, i) => (Math.abs(cx - x) < Math.abs(c[best] - x) ? i : best), 0);
      set(opt.min + nearest);
    };
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      at(e);
    });
    el.addEventListener('pointermove', e => {
      if (e.buttons & 1) at(e);
    });
    el.addEventListener('keydown', e => {
      const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      set(value + step);
    });
    // Also redraws when its section opens.
    new ResizeObserver(draw).observe(el);
    draw();
    return {
      show(v) {
        value = v;
        draw();
      },
    };
  }

  // A script's name, description and keywords, plus a flat script's option labels (its
  // buttons are all it shows). Chaos's effect labels stay out, or every search would find it.
  const searchText = m =>
    [m.name, m.description, ...(m.keywords ?? []), ...(m.flat ? m.options.map(o => o.label) : [])].join(' ');
  // Matched from the start of a word, so "pang" finds Pangea but "lag" doesn't find Draw the flag.
  const matches = (q, text) =>
    new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text);

  // A search box at the top of the form. It hides the cards whose text(card) doesn't match,
  // and opens the sections that still have some. The suggestions are the scripts' names.
  function searchBox(container, registry, text) {
    const search = document.createElement('div');
    search.className = 'search';
    const names = registry
      .filter(m => !m.flat)
      .map(m => `<option value="${m.name}">`)
      .join('');
    ggs.html(
      search,
      '<input type="search" placeholder="Search modifiers" aria-label="Search modifiers"' +
        ` list="ggs-names" autocomplete="off">
      <datalist id="ggs-names">${names}</datalist>`,
    );
    // In its place while the page is competitive (form.js's '_blocked')
    const note = document.createElement('p');
    note.className = 'blocked-note';
    note.textContent = 'Modifiers are off in World and competitive modes.';
    search.append(note);
    container.append(search);
    const box = search.querySelector('input');
    // The sections' open state before the search, put back when it's cleared.
    let openBefore = null;
    function showSections(secs, q) {
      secs.forEach((s, i) => {
        const any = [...s.querySelectorAll('.cards > section')].some(c => !c.hidden);
        s.hidden = !any;
        if (q) s.open = any;
        else if (openBefore) s.open = openBefore[i];
      });
    }
    box.addEventListener('input', () => {
      const q = box.value.trim().toLowerCase();
      const secs = [...container.querySelectorAll(':scope > .sec')];
      if (q && !openBefore) openBefore = secs.map(s => s.open);
      for (const card of container.querySelectorAll('.cards > section')) {
        card.hidden = !!q && !matches(q, text(card));
      }
      showSections(secs, q);
      if (!q) openBefore = null;
      // A suggestion picked whole: bring its card into view.
      const exact = registry.find(m => m.name.toLowerCase() === q);
      if (exact)
        container.querySelector(`.cards [data-id="${exact.id}"]`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  ggs.formParts = { flatHtml, scriptHtml, stops, searchBox, searchText, matches };
})();

// ==================== src/form.js =================================================
// Settings form: one card per script in ggs.registry, under a search box. Cards sit in a
// collapsible section per `section` (SECTIONS below, in that order), A to Z by name.
// Used by the popup and by the in-page panel (src/panel.js). update(settings) shows
// settings changed elsewhere without firing save. The HTML, the stops slider and the search
// box are in src/form-parts.js, loaded just before this.
//   ggs.settingsForm(container, { settings, save(id, key, value) })
//     -> { setStatus(id, text), update(settings) }
(() => {
  globalThis.__ggs ??= {};
  const ggs = globalThis.__ggs;

  const SECTIONS = {
    chaos: 'Chaos mode',
    guessing: 'Guessing',
    streetview: 'Street View',
    misc: 'Misc',
    controls: 'Controls',
    ui: 'UI',
  };
  // Sections shown as their card alone, without a fold.
  const LONE = ['chaos'];
  // Sections the viewer opened or closed, in localStorage (popup and page each keep their own).
  // A section they haven't touched is open while any of its scripts is on.
  const OPEN = 'ggs-sections';
  const opened = () => {
    try {
      return JSON.parse(localStorage.getItem(OPEN)) ?? {};
    } catch {
      return {};
    }
  };

  ggs.settingsForm = (container, { settings: initial, save }) => {
    let settings = initial;
    const { registry, config } = ggs;
    const { flatHtml, scriptHtml, stops, searchBox, searchText } = ggs.formParts;
    // hideable: options with a hideIn, hidden by game mode.
    const statusEls = {};
    const refreshers = [];
    const hideable = [];
    const refresh = () => {
      for (const fn of refreshers) fn();
    };
    const store = (id, key, value) => {
      settings[id] = { ...settings[id], [key]: value };
      save(id, key, value);
    };
    // The page's microphone permission (its '_mic' status line).
    let micState = '';
    const micNotes = [];
    // Asked in the page itself (in-page panel), or from the popup through the settings.
    const askMic = () => {
      if (ggs.mic?.ask) return ggs.mic.ask();
      settings._mic = { ask: Date.now() };
      save('_mic', 'ask', settings._mic.ask);
    };

    // Metas sharing a `group` render inside one card, each as a .part. The card is off when
    // none of its parts is enabled.
    const groups = {};
    const parts = {};
    const reflect = (card, metas) =>
      card.classList.toggle('off', !metas.some(m => config(m, settings).enabled));
    // A flat script is on while any of its options is.
    const setFlat = (meta, key, value) => {
      const cfg = config(meta, settings);
      const enabled = meta.options.some(o => (o.key === key ? value : cfg[o.key]) === true);
      const changes = { [key]: value, enabled };
      settings[meta.id] = { ...settings[meta.id], ...changes };
      for (const [k, v] of Object.entries(changes)) save(meta.id, k, v);
      refresh();
    };
    const byId = Object.fromEntries(registry.map(m => [m.id, m]));

    // Search hides a card when none of its scripts match.
    const cardText = card => parts[card.dataset.id].map(searchText).join(' ');
    searchBox(container, registry, cardText);

    // One <details> per section that has scripts. Its summary counts the scripts that are on.
    // No fold for a LONE section: the card sits straight in the list.
    const sections = {};
    function addLoneSection(key) {
      const el = document.createElement('div');
      el.className = 'sec lone';
      el.dataset.section = key;
      el.innerHTML = '<div class="cards"></div>';
      sections[key] = el.firstChild;
      container.append(el);
    }
    // A flat script (Controls, UI) counts each option that's on.
    const countOn = metas =>
      metas.reduce((n, m) => {
        const cfg = config(m, settings);
        if (m.flat) return n + m.options.filter(o => cfg[o.key] === true).length;
        return n + (cfg.enabled ? 1 : 0);
      }, 0);
    function addSection(key, title, metas) {
      const el = document.createElement('details');
      el.className = 'sec';
      el.dataset.section = key;
      el.open = opened()[key] ?? metas.some(m => config(m, initial).enabled);
      ggs.html(
        el,
        `<summary><span class="title">${title}</span><span class="count"></span></summary>` +
          '<div class="cards"></div>',
      );
      // A click, not 'toggle', which also fires for the default set just above.
      el.querySelector('summary').addEventListener('click', () => {
        try {
          localStorage.setItem(OPEN, JSON.stringify({ ...opened(), [key]: !el.open }));
        } catch {}
      });
      const count = el.querySelector('.count');
      refreshers.push(() => {
        const on = countOn(metas);
        count.textContent = on ? `${on} on` : '';
      });
      sections[key] = el.querySelector('.cards');
      container.append(el);
    }
    for (const [key, title] of Object.entries(SECTIONS)) {
      const metas = registry.filter(m => (m.section ?? 'misc') === key);
      if (!metas.length) continue;
      if (LONE.includes(key)) addLoneSection(key);
      else addSection(key, title, metas);
    }

    // A script's `turnsOn` options go on with it, and off with it unless the user has touched
    // them since. `auto_<key>` on the option's script remembers which script switched it on.
    const mark = (id, k, by) => store(id, `auto_${k}`, by);
    const autoOn = meta => {
      for (const { id, key: k } of meta.turnsOn ?? []) {
        if (config(byId[id], settings)[k]) continue;
        setFlat(byId[id], k, true);
        mark(id, k, meta.id);
      }
    };
    const autoOff = meta => {
      for (const { id, key: k } of meta.turnsOn ?? []) {
        if (config(byId[id], settings)[`auto_${k}`] !== meta.id) continue;
        mark(id, k, null);
        setFlat(byId[id], k, false);
      }
    };
    // The user setting an option themselves makes it theirs.
    const setByUser = (meta, key, value) => {
      if (config(meta, settings)[`auto_${key}`]) mark(meta.id, key, null);
      setFlat(meta, key, value);
    };
    // --x is how far along the slider is, for its filled track. With `steps`, the label shows
    // the name of the stop it's on.
    function marks(box, opt) {
      box.style.setProperty('--x', `${((box.value - box.min) / (box.max - box.min)) * 100}%`);
      if (!opt?.steps) return;
      box.closest('.slider').querySelector('.val').textContent = opt.steps[box.value - opt.min] ?? '';
    }

    // The card a script goes in: its own, or its group's.
    function cardFor(meta) {
      let card = meta.group && groups[meta.group];
      if (!card) {
        card = document.createElement('section');
        card.dataset.id = meta.group ?? meta.id;
        if (meta.group) groups[meta.group] = card;
        sections[meta.section ?? 'misc'].append(card);
      }
      parts[card.dataset.id] ??= [];
      parts[card.dataset.id].push(meta);
      return card;
    }

    function addCard(meta) {
      const card = cardFor(meta);
      const metasHere = parts[card.dataset.id];
      const part = meta.group ? document.createElement('div') : card;
      part.className = meta.group ? 'part' : '';
      part.dataset.id = meta.id;
      const setOff = () => reflect(card, metasHere);
      setOff();
      card.classList.toggle('flat', !!meta.flat && !meta.group);
      ggs.html(part, meta.flat ? flatHtml(meta) : scriptHtml(meta));
      if (meta.group) card.append(part);
      wire(part, meta, setOff);
    }

    // The part's controls, each kept in step with the settings by a refresher.
    function wire(part, meta, setOff) {
      for (const btn of part.querySelectorAll('button.tog:not(.opt)')) flatButton(btn, meta, setOff);
      for (const btn of part.querySelectorAll('button.opt')) optionButton(btn, meta);
      statusEls[meta.id] = part.querySelector('.status');
      for (const note of part.querySelectorAll('.micnote')) {
        micNotes.push(note);
        note.addEventListener('click', askMic);
      }
      for (const o of meta.options) hideIn(part, o);
      for (const el of part.querySelectorAll('.stops[data-key]')) stopsFor(el, meta);
      for (const box of part.querySelectorAll('input[data-key], select[data-key]')) input(box, meta, setOff);
    }

    function hideIn(part, o) {
      const el = o.hideIn && part.querySelector(`[data-key="${o.key}"]`)?.closest('button, label');
      if (el) hideable.push({ el, hideIn: o.hideIn });
    }

    function flatButton(btn, meta, setOff) {
      const key = btn.dataset.key;
      const show = () => {
        const cfg = config(meta, settings);
        btn.setAttribute('aria-pressed', !!cfg[key]);
        setOff();
      };
      show();
      refreshers.push(show);
      btn.addEventListener('click', () => setByUser(meta, key, !config(meta, settings)[key]));
    }

    // Option buttons: a checkbox flips, or one of a 'buttons' choice is picked.
    function optionButton(btn, meta) {
      const key = btn.dataset.key;
      const pick = btn.dataset.value;
      const value = () => config(meta, settings)[key];
      const show = () =>
        btn.setAttribute('aria-pressed', pick == null ? !!value() : String(value()) === pick);
      show();
      refreshers.push(show);
      btn.addEventListener('click', () => {
        store(meta.id, key, pick ?? !value());
        refresh();
      });
    }

    function stopsFor(el, meta) {
      const key = el.dataset.key;
      const opt = meta.options.find(o => o.key === key);
      const slider = stops(el, opt, config(meta, settings)[key], v => {
        store(meta.id, key, v);
        refresh();
      });
      refreshers.push(() => slider.show(config(meta, settings)[key]));
    }

    // Inputs, selects, range sliders and the script's own switch ('enabled').
    function input(box, meta, setOff) {
      const key = box.dataset.key;
      const range = box.type === 'range';
      const valued = range || box.tagName === 'SELECT' || box.type === 'text' || box.type === 'password';
      const opt = meta.options.find(o => o.key === key);
      const show = () => {
        const v = config(meta, settings)[key];
        if (valued) box.value = v;
        else box.checked = !!v;
        if (range) marks(box, opt);
        if (key === 'enabled') setOff();
      };
      show();
      refreshers.push(show);
      if (range) box.addEventListener('input', () => marks(box, opt));
      box.addEventListener('change', () => {
        const value = range ? Number(box.value) : valued ? box.value : box.checked;
        if (key === 'enabled' && value && micBlocked(box, meta)) return;
        store(meta.id, key, value);
        if (key === 'enabled') switched(meta, value);
        refresh();
      });
    }

    // Microphone blocked, so it stays off.
    function micBlocked(box, meta) {
      if (!meta.mic || micState !== 'denied') return false;
      box.checked = false;
      statusEls[meta.id].textContent = 'Microphone blocked: allow it for geoguessr.com from the address bar';
      return true;
    }

    function switched(meta, on) {
      if (on) switchOn(meta);
      else autoOff(meta);
    }

    // Switching a script on switches off the scripts it can't run beside, and switches on
    // the (flat) options it wants, which can be switched off again.
    function switchOn(meta) {
      const clashes = registry.filter(m => meta.excludes?.includes(m.id) || m.excludes?.includes(meta.id));
      for (const ex of clashes) {
        if (!config(ex, settings).enabled) continue;
        store(ex.id, 'enabled', false);
        autoOff(ex);
      }
      autoOn(meta);
    }

    for (const meta of [...registry].sort((a, b) => a.name.localeCompare(b.name))) addCard(meta);

    // While Chaos mode is on it picks the other scripts itself, so their sections are greyed out.
    const chaos = byId.chaos;
    if (chaos)
      refreshers.push(() => container.classList.toggle('chaos-on', !!config(chaos, settings).enabled));

    // Fills in the section counts.
    refresh();

    // Status lines that belong to no script but set the state of the whole form.
    const formStatus = {
      // competitive game: every script is off, so the whole form is greyed out
      _blocked: text => container.classList.toggle('blocked', !!text),
      _mode: text => {
        for (const h of hideable) h.el.hidden = h.hideIn.includes(text);
      },
      _mic: text => {
        micState = text ?? '';
        for (const n of micNotes) n.hidden = !['denied', 'prompt'].includes(micState);
      },
    };

    return {
      setStatus(id, text) {
        if (formStatus[id]) formStatus[id](text);
        else if (statusEls[id]) statusEls[id].textContent = text ?? '';
      },
      update(next) {
        settings = next;
        refresh();
      },
    };
  };
})();

// ==================== src/panel.js ================================================
// In-page settings. The OGGS tab (bottom left) or Alt+O opens the popup's form in a panel.
// Saves go to the bridge as a "save" message. It stores them and sends them back as the
// usual "settings" message. settings.panel.hideTab hides the tab for recording.
(() => {
  const ggs = globalThis.__ggs;
  let panel = null;
  let form = null;
  let tab = null;
  let settings = null;

  const save = () => window.postMessage({ ggs: 'save', settings }, location.origin);
  // Uses display, not the hidden attribute, which the tab's inline `all: initial` would beat.
  const showTab = () => {
    if (tab) tab.style.display = settings?.panel?.hideTab ? 'none' : '';
  };

  async function open() {
    if (panel) {
      panel.show(!panel.visible);
      return;
    }
    if (!settings) return;
    // The popup's stylesheet, inlined by the userscript build or fetched from the extension.
    const css =
      ggs.panelCss ??
      (await fetch(`${ggs.extBase}popup/popup.css`)
        .then(r => r.text())
        .catch(() => ''));
    // Opened twice while the fetch was out.
    if (panel) {
      panel.show(true);
      return;
    }
    // Same look as the popup, with its header (logo and title) as the drag bar.
    const paper = 'color: var(--ink); background: var(--paper);';
    panel = ggs.ui.panel({
      id: 'settings',
      title: "<h1>Orlando's GeoGuessr Scripts</h1>",
      css: `
      ${css.replace(/\bbody\b/g, '.body').replace(/\bmain\b/g, '.scroll')}
      .panel { width: 348px; background: none; border: 0; box-shadow: none; backdrop-filter: none;
               overflow: visible; }
      .head { display: flex; align-items: center; gap: 10px; padding: 14px 10px 0 14px; font: inherit;
              letter-spacing: 0; text-transform: none;
              ${paper} border: 2px solid var(--ink); border-bottom: 0; border-radius: 10px 10px 0 0; }
      .head h1 { flex: 1; margin: 0; padding-left: 24px; } /* centred: 14 + 24 = 10 + the close button's 28 */
      .body { width: auto; padding: 0; border: 2px solid var(--ink); border-top: 0;
              border-radius: 0 0 10px 10px; }
      .scroll { display: flex; flex-direction: column; gap: 14px; padding: 14px; max-height: 75vh;
                overflow: auto; }
      .close { flex: none; width: 28px; height: 28px; font: 700 16px/1 inherit; color: inherit;
               background: none; border: 0; border-radius: 6px; cursor: pointer; }
      .close:hover { background: rgba(28, 26, 46, .15); }`,
      html: '<div class="scroll"></div>',
    });
    panel
      .$('.head')
      .insertAdjacentHTML('beforeend', '<button class="close" title="Close (Alt+O)">✕</button>');
    panel.$('.close').addEventListener('click', () => panel.show(false));
    form = ggs.settingsForm(panel.$('.scroll'), { settings, save });
    ggs.onStatus((id, text) => form.setStatus(id, text));
    // Keeps the panel on screen as sections open.
    new ResizeObserver(() => panel.visible && panel.clamp()).observe(panel.$('.panel'));
  }

  ggs.onSettings(all => {
    settings = all;
    showTab();
    if (!form) return;
    form.update(settings);
  });

  const ready = () => {
    ggs.hotkey(e => e.altKey && e.code === 'KeyO', open);
    tab = document.createElement('button');
    tab.setAttribute('data-ggs-ui', 'tab');
    tab.textContent = 'OGGS';
    tab.title = 'OGGS settings (Alt+O, Option+O on a Mac)';
    // Bottom-left corner, over the Street View "Google" mark.
    tab.style.cssText =
      'all: initial; position: fixed; left: 0; bottom: 6px; z-index: 2147483000;' +
      ` padding: 6px 10px 6px 8px; border-radius: 0 8px 8px 0; background: ${ggs.YELLOW}; color: ${ggs.INK};` +
      ' font: 800 11px/1 system-ui, sans-serif; letter-spacing: .04em;' +
      ` cursor: pointer; opacity: .85;`;
    tab.addEventListener('click', open);
    showTab();
    document.body.append(tab);
  };
  if (document.body) queueMicrotask(ready);
  else document.addEventListener('DOMContentLoaded', ready);
})();

// ==================== src/scripts/nmpz/meta.js ====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'nmpz',
    name: 'Controls',
    description: 'No move, pan or zoom.',
    keywords: ['nmpz', 'nm', 'nmz', 'locked', 'frozen'],
    defaultEnabled: false,
    section: 'controls',
    // the popup shows one unnamed card with a box per option; on when any is ticked
    group: 'controls',
    flat: true,
    options: [
      { key: 'noMove', label: 'No move', type: 'checkbox', default: true },
      { key: 'noPan', label: 'No pan', type: 'checkbox', default: true },
      { key: 'noZoom', label: 'No zoom', type: 'checkbox', default: true },
    ],
  });
})();

// ==================== src/scripts/clean/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'clean',
    name: 'Clean map',
    description: 'Hides map clutter and the logo.',
    keywords: ['declutter', 'tidy', 'minimal', 'google'],
    defaultEnabled: false,
    section: 'ui',
    // the popup shows these boxes in one card with the OGGS tab's; on when any is ticked
    group: 'ui',
    flat: true,
    options: [
      { key: 'google', label: 'Clean map', type: 'checkbox', default: false },
      // duels have no logo
      { key: 'logo', label: 'Remove logo', type: 'checkbox', default: false, hideIn: ['duels'] },
    ],
  });
})();

// ==================== src/scripts/panel/meta.js ===================================
// Not a script: the OGGS tab's own setting (settings.panel.hideTab, read by src/panel.js).
// `ui` keeps boot.js from looking for an implementation.
(() => {
  globalThis.__ggs.registry.push({
    id: 'panel',
    name: 'OGGS tab',
    description: 'Hide the OGGS tab bottom left; Alt+O (Option+O on a Mac) still opens the panel.',
    keywords: ['shortcut', 'hotkey', 'panel', 'settings'],
    defaultEnabled: false,
    section: 'ui',
    group: 'ui',
    flat: true,
    ui: true,
    options: [
      {
        key: 'hideTab',
        label: 'Hide OGGS tab · Alt+O / Option+O reopens',
        type: 'checkbox',
        default: false,
      },
    ],
  });
})();

// ==================== src/scripts/nmpz/main.js ====================================
// NMPZ: the three locks in core/lock.js, each switched by its own option.
(() => {
  const ggs = globalThis.__ggs;
  function apply(cfg) {
    ggs.lock.move('nmpz', !!cfg?.noMove);
    ggs.lock.pan('nmpz', !!cfg?.noPan);
    ggs.lock.zoom('nmpz', !!cfg?.noZoom);
  }
  ggs.scripts.nmpz = {
    start(cfg) {
      apply(cfg);
      return { stop: () => apply(null), update: apply };
    },
  };
})();

// ==================== src/scripts/draw-guess/meta.js ==============================
(() => {
  globalThis.__ggs.registry.push({
    id: 'draw-guess',
    name: 'Draw the country',
    description: 'Draw the country instead of using the map.',
    keywords: ['sketch', 'outline', 'shape', 'doodle', 'pencil'],
    section: 'guessing',
    defaultEnabled: false,
    // one board over the guess map at a time
    excludes: ['flag-guess', 'jack-guess'],
    // the guess map is hidden, so its leftover Google bits go too
    turnsOn: [{ id: 'clean', key: 'google' }],
    options: [
      {
        key: 'hardMode',
        label: 'Hard mode: all 199 countries and territories',
        type: 'checkbox',
        default: false,
      },
      {
        key: 'forceInside',
        label: 'Guess must go inside the matched country',
        type: 'checkbox',
        default: true,
      },
    ],
  });
})();

// ==================== src/scripts/draw-guess/main.js ==============================
// Draw the country: a drawing board (app/) over GeoGuessr's guess map, through core/board.js.
// Sketch the country and pin your spot, and the board snaps the drawing onto the closest real
// country. The pin becomes the guess, and a few seconds after the animation GeoGuessr's own Guess
// button is pressed.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_H = 640;
  const AUTO_GUESS_MS = 6000;
  const MAP_RETRY_MS = 5000;

  function start(cfg) {
    let lastToken;

    const board = ggs.board({
      id: 'draw-guess',
      // for the boost (the round's country gets a little extra leeway)
      answer: true,
      app: 'src/scripts/draw-guess/app/index.html',
      size: (roomW, roomH, boardH) => {
        // the board is 52px taller than it is wide
        const h = Math.min(MAX_H, roomH);
        const w = Math.min(h - 52, roomW);
        return { w, h: boardH ? Math.min(boardH, roomH) : h };
      },
      guessDelay: AUTO_GUESS_MS,
      onMessage(d) {
        if (d.ggs !== 'pool') return;
        ggs.debug(`draw-guess: map "${d.map}" -> ${d.pool} (${d.how}): ${d.count} countries possible`);
      },
      onTick(inRound) {
        if (!inRound || !board.created) return;
        const token = ggs.game.context()?.token;
        if (token === lastToken) return;
        // new game: pick the country pool from the map name
        lastToken = token;
        ggs.game
          .mapInfo()
          .then(m => {
            if (!m?.name) ggs.debug('draw-guess: no map name, using world coverage');
            board.post({ ggs: 'map', name: m?.name ?? null });
          })
          .catch(err => {
            ggs.log('draw-guess: could not read the map, using world coverage for now', err);
            board.post({ ggs: 'map', name: null });
            // tried again shortly
            setTimeout(() => {
              if (lastToken === token) lastToken = undefined;
            }, MAP_RETRY_MS);
          });
      },
    });
    board.post({ ggs: 'hard', on: !!cfg.hardMode });
    board.post({ ggs: 'strict', on: !!cfg.forceInside });

    return {
      update(next) {
        if (!!next.hardMode !== !!cfg.hardMode) board.post({ ggs: 'hard', on: !!next.hardMode });
        if (!!next.forceInside !== !!cfg.forceInside) board.post({ ggs: 'strict', on: !!next.forceInside });
        cfg = next;
      },
      stop: board.stop,
    };
  }

  ggs.scripts['draw-guess'] = { start };
})();

// ==================== src/scripts/flag-guess/meta.js ==============================
(() => {
  globalThis.__ggs.registry.push({
    id: 'flag-guess',
    name: 'Draw the flag',
    description: 'Paint the flag, then guess inside the country it matches.',
    keywords: ['stripes', 'banner', 'vexillology', 'national flag', 'palette'],
    section: 'guessing',
    defaultEnabled: false,
    // one board over the guess map at a time, and one script greying out the map
    excludes: ['draw-guess', 'jack-guess', 'in-country'],
    // the guess map is hidden while painting, so its leftover Google bits go too
    turnsOn: [{ id: 'clean', key: 'google' }],
    options: [
      {
        key: 'forceInside',
        label: 'Guess must go inside the matched country',
        type: 'checkbox',
        default: true,
      },
      {
        key: 'ai',
        label: 'AI',
        type: 'checkbox',
        default: true,
      },
    ],
  });
})();

// ==================== src/scripts/flag-guess/main.js ==============================
// Draw the flag: a paint board (app/) over GeoGuessr's guess map, through core/board.js. Paint
// the flag and the board finds the country with the closest flag. Then the board goes and
// GeoGuessr's own map comes back with the rest of the world greyed out, so the guess is made
// as normal: GeoGuessr's pin (put down in the country at once, so the timer always guesses),
// its Guess button, and the round timer guessing a pin left down.
// With "guess must go inside" on, a pin outside the country comes off again and Guess is held.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_W = 620;
  // Pieces under this share of the biggest are left out of the first view, so France opens on
  // France, not on the ocean between Guiana and Réunion. They're still in play.
  const VIEW_PIECE = 0.25;
  const STYLES = {
    mask: { fillColor: '#dee2e6', fillOpacity: 0.94, strokeWeight: 0, zIndex: 2, clickable: false },
    outline: { strokeColor: '#1c1a2e', strokeWeight: 2, strokeOpacity: 0.9, zIndex: 3, clickable: false },
  };

  function start(cfg) {
    // the matched country, for this round: { code, name, round }
    let country = null;
    let polys = null;
    let mapCtx = null;
    // The grey over the rest of the world. Only on the map while guessing (between attach()
    // and its cleanup), so the results map is left plain.
    let mask = null;
    let attachedTo = null;

    function showCountry(ctx, geo) {
      // in-country/rows.js loads after this file, so it's read here, not at load
      const { shapeOf, area, wrap } = ggs.countryRows;
      polys = geo[country.code];
      if (!polys || !ctx.map) return;
      const all = shapeOf(polys).bounds;
      mask = new ctx.gm.Data();
      mask.addGeoJson({
        type: 'FeatureCollection',
        features: ggs.aid.countryMask(polys, (all.west + all.east) / 2),
      });
      mask.setStyle(f => STYLES[f.getProperty('kind')]);
      mask.setMap(attachedTo);
      const biggest = Math.max(...polys.map(([outer]) => area(outer)));
      const main = shapeOf(polys.filter(([outer]) => area(outer) >= VIEW_PIECE * biggest));
      const b = main.bounds;
      ctx.map.fitBounds({ south: b.south, north: b.north, west: wrap(b.west), east: wrap(b.east) }, 10);
      showMatch(ctx);
      pinInside(main);
    }
    // GeoGuessr's pin goes down in the country at once (the middle of its middle row of land), so
    // the round timer running out still guesses there. A click moves it as normal.
    function pinInside(main) {
      const pin = ggs.maps.lastGuess();
      if (pin && !outside(pin)) return;
      const { rowAt, alongRow } = ggs.countryRows;
      const spot = alongRow(rowAt(main, 0.5), 0.5);
      try {
        ggs.maps.placeGuess(spot.lat, spot.lng, { pan: false });
      } catch (err) {
        ggs.log('flag-guess: could not place the pin', err);
      }
    }
    // The painting, the matched flag and the match on the map. A small map shows only the name.
    const showMatch = ctx =>
      ctx.note(country.name, { pics: country.pics, extra: `, ${country.score}% match` });

    function matched(d) {
      country = {
        code: d.code,
        name: d.name,
        score: d.score,
        // only PNG data URLs go into the page as pictures
        pics: [d.painting, d.flag].filter(src => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src)),
        round: ggs.game.roundKey(),
      };
      board.showMap();
      const ctx = mapCtx;
      ggs.aid.loadGeo().then(
        geo => {
          if (ctx && attachedTo && country?.round === ggs.game.roundKey()) showCountry(ctx, geo);
        },
        () => ctx?.status("Couldn't load the country outlines"),
      );
    }

    const outside = latLng => polys && !ggs.aid.inCountry(polys, latLng);
    const warn = ctx => ctx.note(`Guess inside ${country.name}!`);

    const map = ggs
      .aid('flag-guess', {
        usesLocation: false,
        attach(ctx) {
          mapCtx = ctx;
          attachedTo = ctx.map;
          mask?.setMap(attachedTo);
          return () => {
            attachedTo = null;
            mask?.setMap(null);
          };
        },
        round() {
          mask?.setMap(null);
          country = polys = mask = null;
        },
        // after the guess the match note goes too
        away(ctx) {
          if (ggs.game.guessed()) ctx.note('');
        },
        click(latLng, ctx) {
          if (!country || !polys) return;
          if (!ctx.cfg.forceInside || !outside({ lat: latLng.lat(), lng: latLng.lng() })) {
            showMatch(ctx);
            return;
          }
          // wait until GeoGuessr has placed the pin
          setTimeout(() => ggs.maps.clearGuess());
          warn(ctx);
        },
        beforeGuess(ctx) {
          if (!country || !ctx.cfg.forceInside) return null;
          const pin = ggs.maps.lastGuess();
          if (pin && !outside(pin)) return null;
          warn(ctx);
          return false;
        },
      })
      .start(cfg);

    const board = ggs.board({
      id: 'flag-guess',
      // the round's spot, for the AI setting's round lift (match.js)
      answer: true,
      app: 'src/scripts/flag-guess/app/index.html',
      size: (roomW, roomH, boardH) => {
        const w = Math.min(MAX_W, roomW);
        return { w, h: Math.min(boardH || w * 0.9, roomH) };
      },
      onMessage(d) {
        if (d.ggs === 'country' && typeof d.code === 'string') matched(d);
      },
    });
    board.post({ ggs: 'ai', on: cfg.ai !== false });

    return {
      update(next) {
        if ((next.ai !== false) !== (cfg.ai !== false)) board.post({ ggs: 'ai', on: next.ai !== false });
        cfg = next;
        map.update(next);
      },
      stop() {
        map.stop();
        board.stop();
      },
    };
  }

  ggs.scripts['flag-guess'] = { start };
})();

// ==================== src/scripts/jack-guess/meta.js ==============================
(() => {
  globalThis.__ggs.registry.push({
    id: 'jack-guess',
    name: 'Guess on Jack',
    description: "The world is Jack's face. Click the country you think you're in.",
    keywords: ['jacksucksatgeography', 'youtuber', 'face map', 'portrait'],
    section: 'guessing',
    defaultEnabled: false,
    // one board over the guess map at a time
    excludes: ['draw-guess', 'flag-guess'],
    // the guess map is hidden, so its leftover Google bits go too
    turnsOn: [{ id: 'clean', key: 'google' }],
    options: [],
  });
})();

// ==================== src/scripts/jack-guess/main.js ==============================
// Guess on Jack: a picture of JackSucksAtGeography (app/) over GeoGuessr's guess map, through
// core/board.js. Every part of his face is a country (each tooth, the eyes, the ears...) and the
// background is the sea. Each click on him puts GeoGuessr's pin on the matching spot of the
// hidden map, and the board's Guess presses GeoGuessr's. The result is GeoGuessr's own.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_W = 520;
  // the board's header, buttons and padding round the 1840x2000 photo
  const CHROME_H = 100;

  function start() {
    let guess = null;
    const board = ggs.board({
      id: 'jack-guess',
      app: 'src/scripts/jack-guess/app/index.html',
      size: (roomW, roomH, boardH) => {
        const w = Math.min(MAX_W, roomW, ((roomH - CHROME_H) * 1840) / 2000);
        return { w, h: Math.min(boardH || w * 1.09 + CHROME_H, roomH) };
      },
      guessDelay: 0,
      onMessage(d) {
        if (d.ggs === 'pick') {
          guess = board.place(d.guess) ? d.guess : null;
          board.post({ ggs: 'placed', ok: !!guess });
        }
        if (d.ggs === 'go' && guess) board.press(guess, 0);
      },
    });

    return { update() {}, stop: board.stop };
  }

  ggs.scripts['jack-guess'] = { start };
})();

// ==================== src/scripts/different-map/meta.js ===========================
(() => {
  globalThis.__ggs.registry.push({
    id: 'different-map',
    name: 'Different map',
    description: 'Guess on prehistoric Earth.',
    keywords: ['pangea', 'dinosaurs', 'ancient', 'continents', 'tectonic plates', 'supercontinent'],
    section: 'guessing',
    defaultEnabled: false,
    // one board over the guess map at a time; the others move, add or score pins on the real
    // world map, which this one hides
    excludes: [
      'draw-guess',
      'flag-guess',
      'jack-guess',
      'in-country',
      'ocean',
      'guesses',
      'wobble',
      'drift',
      'distance',
      'lat-band',
      'lng-band',
      'radius',
      'liar',
      'blind',
    ],
    // the guess map is hidden, so its leftover Google bits go too
    turnsOn: [{ id: 'clean', key: 'google' }],
    options: [
      // one stop per era in app/maps/eras.json (dev/tools/pangea/build.mjs's ERAS), same labels
      {
        key: 'era',
        label: 'When',
        type: 'slider',
        min: 0,
        max: 10,
        default: 5,
        steps: [
          'Rodinia',
          '750M years ago',
          'Gondwana',
          '400M years ago',
          '300M years ago',
          'Pangea',
          '150M years ago',
          '100M years ago',
          'Dinosaurs',
          'Today',
          'In 50M years',
        ],
      },
      { key: 'borders', label: 'Country outlines', type: 'checkbox', default: false },
    ],
  });
})();

// ==================== src/scripts/different-map/main.js ===========================
// Different map: the world at another era (Pangea by default, from a plate model) over
// GeoGuessr's guess map, through core/board.js. Each click puts GeoGuessr's pin where that bit
// of crust is today, worked out in the board (app/), and the board's Guess presses GeoGuessr's. The result is GeoGuessr's own.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_W = 620;
  // the board's header, buttons and padding round the map
  const CHROME_H = 92;

  function start(cfg) {
    let guess = null;
    // the map's width over height, from the board once it's drawn
    let aspect = 1.6;
    const setup = c => ({ ggs: 'setup', era: Number(c.era), borders: !!c.borders });
    const board = ggs.board({
      id: 'different-map',
      app: 'src/scripts/different-map/app/index.html',
      size: (roomW, roomH, boardH) => {
        const w = Math.min(MAX_W, roomW, (roomH - CHROME_H) * aspect);
        return { w, h: Math.min(boardH || w / aspect + CHROME_H, roomH) };
      },
      guessDelay: 0,
      onMessage(d) {
        if (d.ggs === 'shape') aspect = d.aspect;
        if (d.ggs === 'pick') {
          guess = board.place(d.guess) ? d.guess : null;
          board.post({ ggs: 'placed', ok: !!guess });
        }
        if (d.ggs === 'go' && guess) board.press(guess, 0);
      },
    });
    board.post(setup(cfg));

    return { update: c => board.post(setup(c)), stop: board.stop };
  }

  ggs.scripts['different-map'] = { start };
})();

// ==================== src/scripts/lat-band/meta.js ================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'lat-band',
    name: 'Show latitude',
    description: 'Shows a band of latitude the round is in.',
    keywords: ['equator', 'hemisphere', 'north south', 'tropics'],
    section: 'guessing',
    defaultEnabled: false,
    options: [
      // index into BANDS in core/aid.js
      {
        key: 'size',
        label: 'Width (km)',
        type: 'slider',
        min: 0,
        max: 8,
        default: 5,
        marks: ['Exact', '5', '25', '50', '100', '500', '1000', '2500', 'Hemi'],
      },
    ],
  });
})();

// ==================== src/scripts/lat-band/main.js ================================
// Latitude band: a strip right round the world between two latitudes (core/aid.js).
(() => {
  const ggs = globalThis.__ggs;
  const { aid } = ggs;
  // the map's Mercator edge
  const clamp = lat => Math.max(-85, Math.min(85, lat));

  const hint = {
    // its own colour, so it's told apart from other hints (Terrible hints uses it too)
    colour: '#1c7ed6',
    shapes({ loc, rand, cfg }) {
      const [a, b] = aid.band(loc.lat, rand(), cfg.size, 90).map(clamp);
      return [...aid.box(a, b, -180, 180), aid.latLine(a), aid.latLine(b)];
    },
    // for Terrible hints: any size from 5 km to the hemisphere
    random: r => ({ size: 1 + Math.floor(r() * 8) }),
  };
  aid.hints['lat-band'] = hint;
  ggs.scripts['lat-band'] = aid('lat-band', hint);
})();

// ==================== src/scripts/lng-band/meta.js ================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'lng-band',
    name: 'Show longitude',
    description: 'Shows a band of longitude the round is in.',
    keywords: ['east west', 'meridian', 'time zone', 'greenwich'],
    section: 'guessing',
    defaultEnabled: false,
    options: [
      // index into BANDS in core/aid.js
      {
        key: 'size',
        label: 'Width (km)',
        type: 'slider',
        min: 0,
        max: 8,
        default: 5,
        marks: ['Exact', '5', '25', '50', '100', '500', '1000', '2500', 'Hemi'],
      },
    ],
  });
})();

// ==================== src/scripts/lng-band/main.js ================================
// Longitude band: a strip from pole to pole between two longitudes (core/aid.js).
(() => {
  const ggs = globalThis.__ggs;
  const { aid } = ggs;

  const hint = {
    // its own colour, so it's told apart from other hints (Terrible hints uses it too)
    colour: '#ae3ec9',
    shapes({ loc, rand, cfg }) {
      const [a, b] = aid.band(loc.lng, rand(), cfg.size, 180);
      return [...aid.box(-85, 85, a, b), aid.lngLine(a), aid.lngLine(b)];
    },
    // for Terrible hints: any size from 5 km to the hemisphere
    random: r => ({ size: 1 + Math.floor(r() * 8) }),
  };
  aid.hints['lng-band'] = hint;
  ggs.scripts['lng-band'] = aid('lng-band', hint);
})();

// ==================== src/scripts/radius/meta.js ==================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'radius',
    name: 'Show area',
    description: 'Shows an area the round is in.',
    keywords: ['circle', 'ring', 'region', 'zone', 'nearby'],
    section: 'guessing',
    defaultEnabled: false,
    options: [
      // biggest to smallest; main.js turns the stop into continent / countries / RADII in core/aid.js
      {
        key: 'area',
        label: 'Area',
        type: 'slider',
        min: 0,
        max: 13,
        default: 8,
        steps: [
          'continent',
          '5 countries',
          '4 countries',
          '3 countries',
          '2 countries',
          'the country',
          '2500 km',
          '1000 km',
          '500 km',
          '100 km',
          '50 km',
          '25 km',
          '5 km',
          'exact',
        ],
      },
    ],
  });
})();

// ==================== src/scripts/radius/continents.js ============================
// Which continent each country in draw-guess's geo.json is in, for the radius script's
// Continent setting. Russia and Turkey count as Europe, Greenland as North America, the
// Caribbean and Central America as North America.
(() => {
  const ggs = globalThis.__ggs;
  const LIST = {
    Europe:
      'ALB AND AUT BEL BGR BIH BLR CHE CYP CZE DEU DNK ESP EST FIN FRA FRO GBR GRC HRV HUN IMN IRL ISL ITA JEY LIE LTU LUX LVA MCO MDA MKD MLT MNE NLD NOR POL PRT ROU RUS SMR SRB SVK SVN SWE TUR UKR VAT',
    Asia: 'AFG ARE ARM AZE BGD BHR BRN BTN CHN CXR GEO HKG IDN IND IRN IRQ ISR JOR JPN KAZ KGZ KHM KOR KWT LAO LBN LKA MAC MDV MMR MNG MYS NPL OMN PAK PHL PRK PSE QAT SAU SGP SYR THA TJK TKM TLS TWN UZB VNM YEM',
    Africa:
      'AGO BDI BEN BFA BWA CAF CIV CMR COD COG COM CPV DJI DZA EGY ERI ETH GAB GHA GIN GMB GNB GNQ KEN LBR LBY LSO MAR MDG MLI MOZ MRT MUS MWI NAM NER NGA RWA SDN SEN SLE SOM SSD STP SWZ SYC TCD TGO TUN TZA UGA ZAF ZMB ZWE',
    'North America':
      'ATG BHS BLZ BMU BRB CAN CRI CUB CUW DMA DOM GRD GRL GTM HND HTI JAM KNA LCA MEX NIC PAN PRI SLV SPM TTO USA VCT VIR',
    'South America': 'ARG BOL BRA CHL COL ECU FLK GUY PER PRY SGS SUR URY VEN',
    Oceania: 'ASM AUS FJI FSM GUM KIR MHL MNP NRU NZL PCN PLW PNG SLB TON TUV VUT WSM',
  };
  ggs.CONTINENTS = {};
  for (const [name, codes] of Object.entries(LIST))
    for (const c of codes.split(' ')) ggs.CONTINENTS[c] = name;
})();

// ==================== src/scripts/radius/main.js ==================================
// Area: a circle the round's location is somewhere inside (core/aid.js), or the whole country or
// continent it's in (draw-guess's geo.json). The country steps can add decoys from the same
// continent, picked with the seeded stream so a reload shows the same ones.
(() => {
  const ggs = globalThis.__ggs;
  const ring = r => r.map(([lng, lat]) => ({ lat, lng }));
  const EXACT = 13;

  function decoys(pool, real, n, rand) {
    const rest = pool.filter(c => c !== real).sort();
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return rest.slice(0, Math.max(0, n));
  }

  const hint = {
    // its own colour, so it's told apart from other hints (Terrible hints uses it too)
    colour: '#2b8a3e',
    async shapes({ loc, rand, cfg, status }) {
      // slider stops: 0 continent, 1-5 five down to one country, 6-12 circles from 2500 down to
      // 5 km, 13 the exact spot
      const area = cfg.area ?? 8;
      const continentOnly = area === 0;
      // a 50 m circle on the spot, ringed when zoomed out (core/aid.js)
      if (area === EXACT) return [{ type: 'Circle', center: loc, radius: 50 }];
      if (area >= 6) {
        const { center, km } = ggs.aid.circle(loc, rand(), 12 - area);
        // core/aid.js adds a ring round it when it's tiny on screen
        return [{ type: 'Circle', center, radius: km * 1000 }];
      }
      const geo = await ggs.aid.loadGeo();
      const code = ggs.aid.countryAt(geo, loc);
      // Far from any outline: the widest circle instead. Nothing drawn would give a lie away,
      // since made-up spots are always on an outline.
      if (!code) return hint.shapes({ loc, rand, cfg: { ...cfg, area: 6 }, status });
      const continent = Object.keys(geo).filter(c => ggs.CONTINENTS[c] === ggs.CONTINENTS[code]);
      const codes = continentOnly ? continent : [code, ...decoys(continent, code, 5 - area, rand())];
      // a continent is many countries: fill only, so its inner borders don't show
      return codes.map(c => ({
        type: 'Polygon',
        paths: geo[c].flat().map(ring),
        ...(continentOnly && { strokeWeight: 0 }),
      }));
    },
    // for Terrible hints: any stop, from continent to a 5 km circle
    random: r => ({ area: Math.floor(r() * 13) }),
  };
  ggs.aid.hints.radius = hint;
  ggs.scripts.radius = ggs.aid('radius', hint);
})();

// ==================== src/scripts/guesses/meta.js =================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'guesses',
    name: 'Extra guesses',
    description: 'Drop several pins; the closest one counts.',
    keywords: ['multiple pins', 'many pins', 'second chance', 'retry'],
    section: 'guessing',
    defaultEnabled: false,
    // the boards hide the map, and wobble moves the pin after each click
    excludes: ['draw-guess', 'flag-guess', 'jack-guess', 'wobble'],
    options: [
      // index into COUNTS in main.js
      {
        key: 'pins',
        label: 'Pins',
        type: 'slider',
        min: 0,
        max: 7,
        default: 1,
        steps: ['2', '3', '4', '5', '6', '8', '10', 'unlimited'],
      },
    ],
  });
})();

// ==================== src/scripts/guesses/main.js =================================
// Extra guesses: every click on the guess map leaves a pin that looks just like GeoGuessr's own
// (core/pins.js, with the original hidden), so you can't tell which is the guess. GeoGuessr's
// hidden pin sits on the newest pin until the round's location is known, then on the pin closest
// to it, so the round timer running out guesses the same pin as Guess. Stopping mid-round (Chaos
// mode) puts it back on the newest pin, so toggling can't show which pin is closest. Click a pin
// to take it back, or shift-click the map to take back the newest. With all pins down, a click
// moves the oldest.
(() => {
  const ggs = globalThis.__ggs;
  const COUNTS = [2, 3, 4, 5, 6, 8, 10, Infinity]; // by the Pins slider
  const most = cfg => COUNTS[cfg.pins] ?? 3;
  const show = ctx => {
    const max = most(ctx.cfg);
    const n = ctx.pins.length;
    ctx.note(!n ? '' : max < Infinity ? `${n} of ${max} pins` : `${n} pin${n > 1 ? 's' : ''}`);
  };

  const spot = pin => ({ lat: pin.getPosition().lat(), lng: pin.getPosition().lng() });

  function closest({ loc, pins }) {
    if (!loc || !pins) return null;
    return pins.map(spot).sort((a, b) => ggs.aid.distance(a, loc) - ggs.aid.distance(b, loc))[0] ?? null;
  }

  // Where GeoGuessr's hidden pin belongs: the closest pin once the round's location is known,
  // the newest before that. So the round timer running out guesses the same pin as Guess does.
  const target = ctx => closest(ctx) ?? (ctx.pins.length ? spot(ctx.pins.at(-1)) : null);
  const same = (a, b) => a?.lat === b?.lat && a?.lng === b?.lng;

  // Puts GeoGuessr's hidden pin on `to`, or takes it off with none, so a pin taken back is never
  // still the guess. ctx.at is where it is now.
  function moveReal(ctx, to) {
    if (same(to, ctx.at)) return;
    try {
      if (to) ggs.maps.placeGuess(to.lat, to.lng, { pan: false });
      else ggs.maps.clearGuess();
      ctx.at = to;
    } catch (err) {
      ggs.log('could not move the guess', err);
      ctx.note("Couldn't move the guess. Please tell Orlando");
    }
  }

  // Not while a new pin is still being copied: the copy is measured from GeoGuessr's pin.
  function follow(ctx) {
    if (!ctx.copying) moveReal(ctx, target(ctx));
  }

  function removePin(ctx, pin) {
    ctx.remove(pin);
    ctx.pins = ctx.pins.filter(p => p !== pin);
    show(ctx);
  }

  function addPin(ctx, latLng) {
    ctx.copying++;
    const pin = ctx.add(
      ggs.pins.make(ctx, latLng, {
        onClick() {
          removePin(ctx, pin);
          follow(ctx);
        },
        onCopied() {
          ctx.copying--;
          follow(ctx);
        },
      }),
    );
    ctx.pins.push(pin);
  }

  ggs.scripts.guesses = ggs.aid('guesses', {
    css: ggs.pins.HIDE_CSS,
    round(ctx) {
      ctx.pins = [];
      ctx.copying = 0;
      ctx.at = ggs.maps.lastGuess();
      if (ctx.at) addPin(ctx, new ctx.gm.LatLng(ctx.at.lat, ctx.at.lng));
      show(ctx);
    },
    // The Pins slider turned down: the newest pins go until there are few enough. The round's
    // location can turn up after the pins went down, so the hidden pin is checked every tick.
    tick(ctx) {
      if (ctx.pins.length > most(ctx.cfg)) {
        while (ctx.pins.length > most(ctx.cfg)) ctx.remove(ctx.pins.pop());
        show(ctx);
      }
      follow(ctx);
    },
    click(latLng, ctx) {
      // GeoGuessr puts its pin on every click
      ctx.at = { lat: latLng.lat(), lng: latLng.lng() };
      // full: the oldest pin makes way
      if (ctx.pins.length >= most(ctx.cfg)) ctx.remove(ctx.pins.shift());
      addPin(ctx, latLng);
      show(ctx);
    },
    // GeoGuessr has taken its pin off, so the newest of ours goes with it. The best pin left
    // becomes the guess once GeoGuessr is done with the click.
    unpin(ctx) {
      ctx.at = null;
      const pin = ctx.pins.at(-1);
      if (!pin) return;
      removePin(ctx, pin);
      if (ctx.pins.length) setTimeout(() => follow(ctx));
    },
    // Without the location yet, the first press is held so the player knows the guess would be
    // their last pin, not the closest. The next press goes through as it is.
    beforeGuess(ctx) {
      if (ctx.loc || ctx.pins.length < 2) return closest(ctx);
      const round = ggs.game.roundKey();
      if (ctx.heldIn === round) return null;
      ctx.heldIn = round;
      ctx.note('Still finding the round, press Guess again to use your last pin');
      return false;
    },
    // Switched off mid-round (Chaos mode): back on the newest pin, so toggling can't show which
    // pin is closest.
    stop(ctx) {
      const newest = ctx.pins?.at(-1);
      if (newest && ggs.maps.findGuessMap() && !ggs.game.guessed()) moveReal(ctx, spot(newest));
    },
  });
})();

// ==================== src/scripts/distance/meta.js ================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'distance',
    name: 'Show distance',
    description: 'Shows how far each pin is from the spot.',
    keywords: ['km', 'miles', 'how far', 'measure', 'ruler'],
    section: 'guessing',
    defaultEnabled: false,
    options: [
      {
        key: 'units',
        label: 'Units',
        type: 'buttons',
        default: 'km',
        choices: [
          { value: 'km', label: 'Kilometres' },
          { value: 'mi', label: 'Miles' },
        ],
      },
    ],
  });
})();

// ==================== src/scripts/distance/main.js ================================
// Distance: after each click on the guess map, a note says how far that spot is from the round's
// location (core/aid.js). Switched on mid-round, it measures the pin already down.
(() => {
  const ggs = globalThis.__ggs;
  const KM_PER_MILE = 1.609344;

  function format(km, units) {
    const [n, big, small, per] =
      units === 'mi' ? [km / KM_PER_MILE, 'mi', 'yd', 1760] : [km, 'km', 'm', 1000];
    if (n < 1) return `${Math.round(n * per).toLocaleString('en')} ${small}`;
    return `${n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString('en')} ${big}`;
  }

  // the last distance is kept, so switching units rewrites the note straight away
  const show = ctx => {
    ctx.shownIn = ctx.cfg.units;
    ctx.note(format(ctx.km, ctx.shownIn));
  };

  // the clicked spot is kept and measured once the round's location is known
  ggs.scripts.distance = ggs.aid('distance', {
    round(ctx) {
      ctx.km = null;
      ctx.at = ggs.maps.lastGuess();
      ctx.measured = null;
    },
    click(latLng, ctx) {
      ctx.at = { lat: latLng.lat(), lng: latLng.lng() };
      if (!ctx.loc) ctx.note('Distance not known yet');
    },
    unpin(ctx) {
      ctx.at = ctx.km = ctx.measured = ctx.shownKm = null;
      ctx.note('');
    },
    tick(ctx) {
      if (ctx.at && ctx.loc && (ctx.measured !== ctx.at || ctx.measuredFrom !== ctx.loc)) {
        ctx.measured = ctx.at;
        ctx.measuredFrom = ctx.loc;
        ctx.km = ggs.aid.distance(ctx.at, ctx.loc);
      }
      if (ctx.km != null && (ctx.shownIn !== ctx.cfg.units || ctx.shownKm !== ctx.km)) {
        ctx.shownKm = ctx.km;
        show(ctx);
      }
    },
  });
})();

// ==================== src/scripts/wobble/meta.js ==================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'wobble',
    name: 'Wobbly pin',
    description: 'Your pin lands somewhere near where you click.',
    keywords: ['shaky', 'jitter', 'drunk', 'imprecise', 'off target'],
    section: 'guessing',
    defaultEnabled: false,
    options: [
      // index into KM in main.js
      {
        key: 'size',
        label: 'How far (km)',
        type: 'slider',
        min: 0,
        max: 6,
        default: 4,
        marks: ['10', '50', '100', '250', '500', '1000', '2500'],
      },
    ],
  });
})();

// ==================== src/scripts/wobble/main.js ==================================
// Wobbly pin: after each click, once GeoGuessr has placed its pin, the pin moves to a random spot
// within the chosen distance. Plain Math.random: nothing to do with the round's location.
(() => {
  const ggs = globalThis.__ggs;
  const KM = [10, 50, 100, 250, 500, 1000, 2500];

  ggs.scripts.wobble = ggs.aid('wobble', {
    usesLocation: false,
    click(latLng, ctx) {
      const { cfg } = ctx;
      // the square root spreads spots evenly over the disc
      const km = KM[cfg.size] * Math.sqrt(Math.random());
      const p = ggs.aid.destination(
        { lat: latLng.lat(), lng: latLng.lng() },
        km,
        2 * Math.PI * Math.random(),
      );
      setTimeout(() => {
        try {
          ggs.maps.placeGuess(p.lat, p.lng, { pan: false });
        } catch (err) {
          ggs.log('could not wobble the pin', err);
          ctx.note("Couldn't wobble the pin. Please tell Orlando");
          ctx.status("Couldn't wobble the pin. Please tell Orlando");
        }
      });
    },
  });
})();

// ==================== src/scripts/liar/meta.js ====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'liar',
    name: 'Terrible hints',
    description: 'A random hint each round that has a 50% chance to lie.',
    keywords: ['lies', 'clues', 'bluff', 'misleading', 'trick'],
    section: 'guessing',
    defaultEnabled: false,
    options: [],
  });
})();

// ==================== src/scripts/liar/main.js ====================================
// Terrible hints: each round, one of the hint scripts (ggs.aid.hints: latitude band, longitude
// band, area) at a random size, drawn with that hint's colour and name. The pick is seeded by the
// round, so a reload shows the same one. core/aid.js makes it lie half the time, by working it
// out from a made-up spot the real one is outside of.
(() => {
  const ggs = globalThis.__ggs;
  ggs.scripts.liar = ggs.aid('liar', {
    lies: true,
    colour: ctx => ggs.aid.hints[ctx.hint]?.colour,
    name: ctx => ggs.registry.find(m => m.id === ctx.hint)?.name,
    shapes(ctx) {
      const r = ctx.pick();
      const ids = Object.keys(ggs.aid.hints).sort();
      ctx.hint = ids[Math.floor(r() * ids.length)];
      const hint = ggs.aid.hints[ctx.hint];
      return hint.shapes({ loc: ctx.loc, rand: ctx.rand, status: ctx.status, cfg: hint.random(r) });
    },
  });
})();

// ==================== src/scripts/ocean/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'ocean',
    name: 'Ocean only',
    description: 'You can only guess in the ocean.',
    keywords: ['sea', 'water', 'boat', 'ship', 'coast'],
    section: 'guessing',
    defaultEnabled: false,
    // the boards guess through the button; extra pins and wobble put the guess back on land
    excludes: ['draw-guess', 'flag-guess', 'jack-guess', 'guesses', 'wobble'],
    options: [],
  });
})();

// ==================== src/scripts/ocean/main.js ===================================
// Ocean only: a click inside any country's outline (draw-guess's geo.json, simplified coastlines)
// takes the pin straight off again, as does switching it on. With no sea pin down, pressing Guess
// does nothing (core/aid.js). The round timer can still guess. If the outlines don't load, it's
// off for the round and says so, rather than block every guess.
(() => {
  const ggs = globalThis.__ggs;

  function off(ctx) {
    ctx.off = true;
    ctx.note("Couldn't load the country outlines, Ocean only is off this round");
    ctx.status("Couldn't load the country outlines");
  }

  ggs.scripts.ocean = ggs.aid('ocean', {
    usesLocation: false,
    round(ctx) {
      ctx.sea = false;
      ctx.off = false;
      // fetch the outlines before the first click
      ggs.aid.loadGeo().then(
        () => ctx.status(''),
        () => off(ctx),
      );
      // switched on mid-round: a pin already down may be on land, so it comes off
      if (!ctx.cleared) {
        ctx.cleared = true;
        ggs.maps.clearGuess();
      }
    },
    click(latLng, ctx) {
      if (ctx.off) return;
      const p = { lat: latLng.lat(), lng: latLng.lng() };
      ggs.aid.loadGeo().then(
        geo => {
          ctx.sea = !ggs.aid.countryAt(geo, p, { near: false });
          if (ctx.sea) return ctx.note('');
          // wait until GeoGuessr has placed the pin
          setTimeout(() => ggs.maps.clearGuess());
          ctx.note('Ocean only!');
          clearTimeout(ctx.noteTimer);
          ctx.noteTimer = setTimeout(() => ctx.note(''), 2000);
        },
        () => off(ctx),
      );
    },
    unpin(ctx) {
      ctx.sea = false;
    },
    beforeGuess(ctx) {
      if (ctx.sea || ctx.off) return null;
      ctx.note('Ocean only! Put a pin in the sea');
      return false;
    },
  });
})();

// ==================== src/scripts/in-country/meta.js ==============================
(() => {
  // Every country in draw-guess's geo.json, by its code there.
  // biome-ignore format: generated list
  const COUNTRIES = [
    ['AFG', 'Afghanistan'], ['ALB', 'Albania'], ['DZA', 'Algeria'], ['ASM', 'American Samoa'],
    ['AND', 'Andorra'], ['AGO', 'Angola'], ['ATG', 'Antigua and Barbuda'], ['ARG', 'Argentina'],
    ['ARM', 'Armenia'], ['AUS', 'Australia'], ['AUT', 'Austria'], ['AZE', 'Azerbaijan'],
    ['BHR', 'Bahrain'], ['BGD', 'Bangladesh'], ['BRB', 'Barbados'], ['BLR', 'Belarus'],
    ['BEL', 'Belgium'], ['BLZ', 'Belize'], ['BEN', 'Benin'], ['BMU', 'Bermuda'],
    ['BTN', 'Bhutan'], ['BOL', 'Bolivia'], ['BIH', 'Bosnia and Herzegovina'], ['BWA', 'Botswana'],
    ['BRA', 'Brazil'], ['BRN', 'Brunei'], ['BGR', 'Bulgaria'], ['BFA', 'Burkina Faso'],
    ['BDI', 'Burundi'], ['KHM', 'Cambodia'], ['CMR', 'Cameroon'], ['CAN', 'Canada'],
    ['CPV', 'Cape Verde'], ['CAF', 'Central African Republic'], ['TCD', 'Chad'], ['CHL', 'Chile'],
    ['CXR', 'Christmas Island'], ['COL', 'Colombia'], ['COM', 'Comoros'], ['CRI', 'Costa Rica'],
    ['HRV', 'Croatia'], ['CUB', 'Cuba'], ['CUW', 'Curaçao'], ['CYP', 'Cyprus'],
    ['CZE', 'Czech Republic'], ['COD', 'Democratic Republic of the Congo'], ['DNK', 'Denmark'],
    ['DJI', 'Djibouti'], ['DMA', 'Dominica'], ['DOM', 'Dominican Republic'],
    ['TLS', 'East Timor'], ['ECU', 'Ecuador'], ['EGY', 'Egypt'], ['SLV', 'El Salvador'],
    ['GNQ', 'Equatorial Guinea'], ['ERI', 'Eritrea'], ['EST', 'Estonia'], ['SWZ', 'Eswatini'],
    ['ETH', 'Ethiopia'], ['FLK', 'Falkland Islands'], ['FRO', 'Faroe Islands'],
    ['FSM', 'Federated States of Micronesia'], ['FJI', 'Fiji'], ['FIN', 'Finland'],
    ['FRA', 'France'], ['GAB', 'Gabon'], ['GEO', 'Georgia'], ['DEU', 'Germany'], ['GHA', 'Ghana'],
    ['GRC', 'Greece'], ['GRL', 'Greenland'], ['GRD', 'Grenada'], ['GUM', 'Guam'],
    ['GTM', 'Guatemala'], ['GIN', 'Guinea'], ['GNB', 'Guinea-Bissau'], ['GUY', 'Guyana'],
    ['HTI', 'Haiti'], ['HND', 'Honduras'], ['HKG', 'Hong Kong'], ['HUN', 'Hungary'],
    ['ISL', 'Iceland'], ['IND', 'India'], ['IDN', 'Indonesia'], ['IRN', 'Iran'], ['IRQ', 'Iraq'],
    ['IRL', 'Ireland'], ['IMN', 'Isle of Man'], ['ISR', 'Israel'], ['ITA', 'Italy'],
    ['CIV', 'Ivory Coast'], ['JAM', 'Jamaica'], ['JPN', 'Japan'], ['JEY', 'Jersey'],
    ['JOR', 'Jordan'], ['KAZ', 'Kazakhstan'], ['KEN', 'Kenya'], ['KIR', 'Kiribati'],
    ['KWT', 'Kuwait'], ['KGZ', 'Kyrgyzstan'], ['LAO', 'Laos'], ['LVA', 'Latvia'],
    ['LBN', 'Lebanon'], ['LSO', 'Lesotho'], ['LBR', 'Liberia'], ['LBY', 'Libya'],
    ['LIE', 'Liechtenstein'], ['LTU', 'Lithuania'], ['LUX', 'Luxembourg'], ['MAC', 'Macau'],
    ['MDG', 'Madagascar'], ['MWI', 'Malawi'], ['MYS', 'Malaysia'], ['MDV', 'Maldives'],
    ['MLI', 'Mali'], ['MLT', 'Malta'], ['MHL', 'Marshall Islands'], ['MRT', 'Mauritania'],
    ['MUS', 'Mauritius'], ['MEX', 'Mexico'], ['MDA', 'Moldova'], ['MCO', 'Monaco'],
    ['MNG', 'Mongolia'], ['MNE', 'Montenegro'], ['MAR', 'Morocco'], ['MOZ', 'Mozambique'],
    ['MMR', 'Myanmar'], ['NAM', 'Namibia'], ['NRU', 'Nauru'], ['NPL', 'Nepal'],
    ['NLD', 'Netherlands'], ['NZL', 'New Zealand'], ['NIC', 'Nicaragua'], ['NER', 'Niger'],
    ['NGA', 'Nigeria'], ['PRK', 'North Korea'], ['MKD', 'North Macedonia'],
    ['MNP', 'Northern Mariana Islands'], ['NOR', 'Norway'], ['OMN', 'Oman'], ['PAK', 'Pakistan'],
    ['PLW', 'Palau'], ['PSE', 'Palestine'], ['PAN', 'Panama'], ['PNG', 'Papua New Guinea'],
    ['PRY', 'Paraguay'], ['CHN', "People's Republic of China"], ['PER', 'Peru'],
    ['PHL', 'Philippines'], ['PCN', 'Pitcairn Islands'], ['POL', 'Poland'], ['PRT', 'Portugal'],
    ['PRI', 'Puerto Rico'], ['QAT', 'Qatar'], ['COG', 'Republic of the Congo'],
    ['ROU', 'Romania'], ['RUS', 'Russia'], ['RWA', 'Rwanda'], ['KNA', 'Saint Kitts and Nevis'],
    ['LCA', 'Saint Lucia'], ['SPM', 'Saint Pierre and Miquelon'],
    ['VCT', 'Saint Vincent and the Grenadines'], ['WSM', 'Samoa'], ['SMR', 'San Marino'],
    ['SAU', 'Saudi Arabia'], ['SEN', 'Senegal'], ['SRB', 'Serbia'], ['SYC', 'Seychelles'],
    ['SLE', 'Sierra Leone'], ['SGP', 'Singapore'], ['SVK', 'Slovakia'], ['SVN', 'Slovenia'],
    ['SLB', 'Solomon Islands'], ['SOM', 'Somalia'], ['ZAF', 'South Africa'],
    ['SGS', 'South Georgia and the South Sandwich Islands'], ['KOR', 'South Korea'],
    ['SSD', 'South Sudan'], ['ESP', 'Spain'], ['LKA', 'Sri Lanka'], ['SDN', 'Sudan'],
    ['SUR', 'Suriname'], ['SWE', 'Sweden'], ['CHE', 'Switzerland'], ['SYR', 'Syria'],
    ['STP', 'São Tomé and Príncipe'], ['TWN', 'Taiwan'], ['TJK', 'Tajikistan'],
    ['TZA', 'Tanzania'], ['THA', 'Thailand'], ['BHS', 'The Bahamas'], ['GMB', 'The Gambia'],
    ['TGO', 'Togo'], ['TON', 'Tonga'], ['TTO', 'Trinidad and Tobago'], ['TUN', 'Tunisia'],
    ['TUR', 'Turkey'], ['TKM', 'Turkmenistan'], ['TUV', 'Tuvalu'], ['UGA', 'Uganda'],
    ['UKR', 'Ukraine'], ['ARE', 'United Arab Emirates'], ['GBR', 'United Kingdom'],
    ['VIR', 'United States Virgin Islands'], ['USA', 'United States of America'],
    ['URY', 'Uruguay'], ['UZB', 'Uzbekistan'], ['VUT', 'Vanuatu'], ['VAT', 'Vatican City'],
    ['VEN', 'Venezuela'], ['VNM', 'Vietnam'], ['YEM', 'Yemen'], ['ZMB', 'Zambia'],
    ['ZWE', 'Zimbabwe'],
  ];
  globalThis.__ggs.registry.push({
    id: 'in-country',
    name: 'Guess in a country',
    description: 'The whole world is squashed into one country. Guess inside it.',
    keywords: ['shrink', 'compressed', 'tiny world', 'mini world'],
    section: 'guessing',
    defaultEnabled: false,
    // the boards hide the map; the others move, add or score pins on the real world map, and
    // Blind map keeps snapping the view back to the whole world
    excludes: [
      'draw-guess',
      'flag-guess',
      'jack-guess',
      'ocean',
      'guesses',
      'wobble',
      'drift',
      'distance',
      'lat-band',
      'lng-band',
      'radius',
      'liar',
      'blind',
    ],
    options: [
      {
        key: 'country',
        label: 'Country',
        type: 'select',
        default: 'AUS',
        choices: [
          { value: 'random', label: 'Random each round' },
          ...COUNTRIES.map(([value, label]) => ({ value, label })),
        ],
      },
      { key: 'world', label: 'Show the squashed world', type: 'checkbox', default: false },
      { key: 'continents', label: 'Show the squashed continents', type: 'checkbox', default: false },
    ],
  });
})();

// ==================== src/scripts/in-country/rows.js ==============================
// A country's rows, shared by Guess in a country (page) and the Guess on Jack board, whose
// iframe loads this file by relative path. A country's main pieces (draw-guess's geo.json) in
// [lng, mercator y], read row by row; both squash something onto the land along a row, the
// gaps between pieces skipped. Maths only: nothing here reads or sends anything.
(() => {
  // rows cached per country, south to north
  const ROWS = 2048;
  const rad = Math.PI / 180;
  const mercY = lat => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));
  const fromMercY = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / rad;

  // Land pieces under this share of the country's biggest are left out: Australia's Macquarie and Heard Islands would otherwise stretch its rows to
  // -54 degrees and hold the whole southern world.
  const MIN_PIECE = 0.005;
  const area = ring => {
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
    }
    return Math.abs(a / 2) * Math.cos(ring[0][1] * rad);
  };

  // A country's shape for squashing: its main pieces (polys, as in geo.json) and their rings in
  // [lng, mercator y], with pieces on the far side of ±180 shifted by 360 so the country is one
  // piece (Russia, Fiji, the Aleutians...).
  function shapeOf(all) {
    const biggest = Math.max(...all.map(([outer]) => area(outer)));
    const polys = all.filter(([outer]) => area(outer) >= MIN_PIECE * biggest);
    const rings = polys.flat();
    const span = list => {
      const xs = list.flat().map(p => p[0]);
      return Math.max(...xs) - Math.min(...xs);
    };
    const mean = r => r.reduce((s, p) => s + p[0], 0) / r.length;
    const shift = by =>
      rings.map(r => (Math.sign(mean(r)) === -Math.sign(by) ? r.map(([x, y]) => [x + by, y]) : r));
    let best = rings;
    if (span(rings) > 180) best = [shift(360), shift(-360)].sort((a, b) => span(a) - span(b))[0];
    const merc = best.map(r => r.map(([x, y]) => [x, mercY(y)]));
    const ys = merc.flat().map(p => p[1]);
    const xs = best.flat().map(p => p[0]);
    return {
      polys,
      rings: merc,
      y0: Math.min(...ys),
      y1: Math.max(...ys),
      bounds: {
        south: Math.min(...best.flat().map(p => p[1])),
        north: Math.max(...best.flat().map(p => p[1])),
        west: Math.min(...xs),
        east: Math.max(...xs),
      },
      rowCache: new Map(),
    };
  }

  // Where the row at mercator y crosses the country: [[west, east], ...] (even-odd), and their length.
  function row(shape, y) {
    const xs = [];
    for (const r of shape.rings) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xa, ya] = r[i];
        const [xb, yb] = r[j];
        if (ya > y !== yb > y) xs.push(xa + ((y - ya) / (yb - ya)) * (xb - xa));
      }
    }
    xs.sort((a, b) => a - b);
    const segs = [];
    let length = 0;
    for (let i = 0; i + 1 < xs.length; i += 2) {
      segs.push([xs[i], xs[i + 1]]);
      length += xs[i + 1] - xs[i];
    }
    return { segs, length };
  }

  // The nearest row with some land, a little inside the country's top and bottom.
  function rowAt(shape, t) {
    const i = Math.round(Math.min(1, Math.max(0, t)) * (ROWS - 1));
    if (!shape.rowCache.has(i)) shape.rowCache.set(i, nearestRow(shape, i));
    return shape.rowCache.get(i);
  }
  function nearestRow(shape, i) {
    let r = null;
    for (let d = 0; d < ROWS && !r?.length; d++) {
      for (const k of [i - d, i + d]) {
        if (k < 0 || k >= ROWS || r?.length) continue;
        const y = shape.y0 + ((k + 0.5) / ROWS) * (shape.y1 - shape.y0);
        r = row(shape, y);
        r.y = y;
      }
    }
    return r;
  }

  const wrap = lng => ((lng + 540) % 360) - 180;

  // The spot f (0..1) of the way along a row's land, west to east, gaps skipped.
  function alongRow(r, f) {
    let left = f * r.length;
    for (const [a, b] of r.segs) {
      if (left <= b - a) return { lat: fromMercY(r.y), lng: wrap(a + left) };
      left -= b - a;
    }
    const last = r.segs[r.segs.length - 1];
    return { lat: fromMercY(r.y), lng: wrap(last[1]) };
  }

  // In the page it joins the other ggs helpers; the board's iframe has no __ggs.
  (globalThis.__ggs ?? globalThis).countryRows = {
    mercY,
    fromMercY,
    wrap,
    area,
    shapeOf,
    row,
    rowAt,
    alongRow,
  };
})();

// ==================== src/scripts/in-country/main.js ==============================
// Guess in a country: the guess map shows one country (draw-guess's geo.json outlines) with the
// rest of the world greyed out, and the whole world squashed into it. Rows of the country map to
// rows of the world (north to south), and along each row the country's land, gaps skipped, maps
// to -180..180. So a pin in the west of Australia is a guess in the Americas. Clicks outside the
// country take the pin off again. The player sees a lookalike pin where they clicked (core/pins.js)
// while GeoGuessr's own pin, hidden, sits on the world spot it stands for, so the round timer
// running out guesses that spot too. Once the guess has gone the country view comes off and
// GeoGuessr's pin shows again. Options draw the squashed world's countries, its continents
// (coloured, no borders), or both. If the outlines don't load, it's off for the round.
(() => {
  const ggs = globalThis.__ggs;
  // The world's latitudes that are squashed in: Tierra del Fuego to Greenland.
  const WORLD_S = -56;
  const WORLD_N = 84;
  const MAX_STEP = 1; // degrees: world edges are split this fine before squashing, so they bend
  const GREY = '#dee2e6';
  // country rows, shared with Guess on Jack (rows.js)
  const { mercY, area, shapeOf, row, rowAt, alongRow, wrap } = ggs.countryRows;
  const names = () =>
    Object.fromEntries(
      ggs.registry.find(m => m.id === 'in-country').options[0].choices.map(c => [c.value, c.label]),
    );

  // Square degrees: smaller islands of the squashed world are left out, as clutter.
  const MIN_WORLD_PIECE = 1;

  // A world spot to its place in the country.
  function squash(shape, lat, lng) {
    const t = (Math.min(WORLD_N, Math.max(WORLD_S, lat)) - WORLD_S) / (WORLD_N - WORLD_S);
    return alongRow(rowAt(shape, t), (lng + 180) / 360);
  }

  // A pin in the country to the world spot it stands for. null outside the country.
  function unsquash(shape, lat, lng) {
    const y = mercY(lat);
    const t = (y - shape.y0) / (shape.y1 - shape.y0);
    if (t < 0 || t > 1) return null;
    const { segs, length } = row(shape, y);
    let before = 0;
    for (const x of [lng, lng + 360, lng - 360]) {
      before = 0;
      for (const [a, b] of segs) {
        if (x >= a && x <= b) {
          return { lat: WORLD_S + t * (WORLD_N - WORLD_S), lng: -180 + ((before + x - a) / length) * 360 };
        }
        before += b - a;
      }
    }
    return null;
  }

  // Split long edges so a squashed edge bends with the rows it crosses.
  function densify(ring) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / MAX_STEP));
      for (let k = 0; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    return out;
  }

  // GeoJSON rings end on their first point.
  const ring = r => [...r, r[0]];

  // The squashed outlines of these land rings, small islands left out.
  function squashedLand(shape, rings) {
    return rings
      .filter(r => area(r) >= MIN_WORLD_PIECE && r.some(([, lat]) => lat > WORLD_S && lat < WORLD_N))
      .map(r =>
        ring(
          densify(r).map(([lng, lat]) => {
            const p = squash(shape, lat, lng);
            return [p.lng, p.lat];
          }),
        ),
      );
  }
  const outers = (geo, code) => geo[code].map(([outer]) => outer);

  // The part of a ring west (or east) of a meridian, with the cut along it. A ring the cut goes
  // in and out of more than once keeps zero-width joins along it, which fill as nothing.
  function cutAt(r, lng, west) {
    const keep = ([x]) => (west ? x <= lng : x >= lng);
    const out = [];
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      if (keep(a)) out.push(a);
      if (keep(a) !== keep(b)) out.push([lng, a[1] + ((b[1] - a[1]) * (lng - a[0])) / (b[0] - a[0])]);
    });
    return out;
  }

  // Russia and Turkey are split at the Urals and the Bosphorus here, so Siberia isn't coloured as
  // Europe (radius/continents.js puts them in Europe whole).
  const SPLIT = { RUS: 60, TUR: 29 };

  // Russia's pieces past 180 (Chukotka's tip) are wholly at negative longitudes: Asia.
  function splitRings(rings, lng, add) {
    const far = rings.filter(r => r.every(([x]) => x < 0));
    const near = rings.filter(r => !far.includes(r));
    const cut = west => near.map(r => cutAt(r, lng, west)).filter(r => r.length > 2);
    add('Europe', cut(true));
    add('Asia', [...cut(false), ...far]);
  }

  // One shape per continent (radius/continents.js), so the borders inside it don't show.
  function continents(geo, shape) {
    const by = {};
    const add = (name, rings) => {
      by[name] ??= [];
      by[name].push(...rings);
    };
    for (const code of Object.keys(geo)) {
      const name = ggs.CONTINENTS[code];
      if (SPLIT[code]) splitRings(outers(geo, code), SPLIT[code], add);
      else if (name) add(name, outers(geo, code));
    }
    return Object.entries(by).map(([name, rings]) => ({
      type: 'Feature',
      properties: { kind: 'continent', name },
      geometry: { type: 'MultiPolygon', coordinates: squashedLand(shape, rings).map(r => [r]) },
    }));
  }

  // GeoJSON for the map: grey over everything but the country, its outline, and the squashed
  // world (its countries, its continents or both).
  function features(geo, shape, { world, continents: showContinents }) {
    const b = shape.bounds;
    const out = ggs.aid.countryMask(shape.polys, (b.west + b.east) / 2);
    if (showContinents) out.push(...continents(geo, shape));
    if (world) {
      const land = squashedLand(
        shape,
        Object.keys(geo).flatMap(code => outers(geo, code)),
      );
      out.push({
        type: 'Feature',
        properties: { kind: 'world' },
        geometry: { type: 'MultiPolygon', coordinates: land.map(r => [r]) },
      });
    }
    return { type: 'FeatureCollection', features: out };
  }

  // The grey goes over the squashed world, which hides where a squashed shape jumps a gap
  // between two parts of the country (a bay, the strait to Tasmania).
  const STYLES = {
    world: {
      fillColor: '#ffffff',
      fillOpacity: 0.45,
      strokeColor: '#1c1a2e',
      strokeWeight: 1,
      strokeOpacity: 0.55,
      zIndex: 1,
    },
    continent: { fillOpacity: 0.5, strokeWeight: 0, zIndex: 0 },
    mask: { fillColor: GREY, fillOpacity: 0.94, strokeWeight: 0, zIndex: 2 },
    outline: { strokeColor: '#1c1a2e', strokeWeight: 2, strokeOpacity: 0.9, zIndex: 3 },
  };

  const CONTINENT_COLOURS = {
    Europe: '#4c6ef5',
    Asia: '#f59f00',
    Africa: '#e8590c',
    'North America': '#2f9e44',
    'South America': '#ae3ec9',
    Oceania: '#1098ad',
  };
  function style(f, cfg) {
    const kind = f.getProperty('kind');
    const own = { ...STYLES[kind], clickable: false };
    if (kind === 'continent') own.fillColor = CONTINENT_COLOURS[f.getProperty('name')];
    // the countries' white would wash out the continents' colours under it
    if (kind === 'world' && cfg.continents) own.fillOpacity = 0;
    return own;
  }

  const shapes = new Map(); // code -> shape
  const shape = (geo, code) => shapes.get(code) ?? shapes.set(code, shapeOf(geo[code])).get(code);

  // Random each round: a country at least this many square degrees (no Vatican), the same one
  // for everyone in the round and after a reload.
  const MIN_RANDOM_AREA = 20;
  let big = null;
  function countryFor(geo, cfg) {
    if (cfg.country !== 'random') return geo[cfg.country] ? cfg.country : 'AUS';
    big ??= Object.keys(geo)
      .sort()
      .filter(c => {
        const b = shape(geo, c).bounds;
        return (b.east - b.west) * (b.north - b.south) >= MIN_RANDOM_AREA;
      });
    const r = ggs.aid.seeded(`in-country|${ggs.game.context()?.token}|${ggs.game.roundKey()}`)();
    return big[Math.floor(r * big.length)];
  }

  function drawCountry(ctx, geo, want) {
    const code = countryFor(geo, ctx.cfg);
    const s = shape(geo, code);
    ctx.layer?.setMap(null);
    ctx.layer = new ctx.gm.Data({ map: ctx.map });
    ctx.layer.addGeoJson(features(geo, s, ctx.cfg));
    ctx.layer.setStyle(f => style(f, ctx.cfg));
    const b = s.bounds;
    const padLat = (b.north - b.south) * 0.6;
    const padLng = (b.east - b.west) * 0.6;
    ctx.map.setOptions({
      restriction: {
        strictBounds: false,
        latLngBounds: {
          south: Math.max(-85, b.south - padLat),
          north: Math.min(85, b.north + padLat),
          west: wrap(b.west - padLng),
          east: wrap(b.east + padLng),
        },
      },
    });
    ctx.map.fitBounds({ south: b.south, north: b.north, west: wrap(b.west), east: wrap(b.east) }, 10);
    ctx.code = code;
    ctx.shape = s;
    ctx.drawn = want;
  }

  // The lookalike pin, with GeoGuessr's own hidden while it's up.
  function dropPin(ctx) {
    if (ctx.shown) ctx.remove(ctx.shown);
    ctx.shown = null;
    ctx.hide?.remove();
  }

  // GeoGuessr's pin is on the click for now. It moves to the world spot once it's been copied,
  // unless another click came first. Shown again (copy false) when the guess map is back
  // after a blink, with GeoGuessr's pin already on the world spot.
  function showPin(ctx, latLng, p, copy = true) {
    dropPin(ctx);
    document.head.append(ctx.hide);
    ctx.clicked = latLng;
    const shown = ctx.add(
      ggs.pins.make(ctx, latLng, {
        copy,
        onCopied() {
          if (ctx.shown === shown && ctx.pin === p) moveReal(p);
        },
      }),
    );
    ctx.shown = shown;
  }

  function moveReal(p) {
    try {
      ggs.maps.placeGuess(p.lat, p.lng, { pan: false });
    } catch (err) {
      // Guess still moves it (beforeGuess), only the timer would guess the country spot.
      ggs.log('could not move the guess', err);
    }
  }

  // Tried once a round, so a failed load isn't fetched again every tick.
  function loadFailed(ctx) {
    ctx.failedIn = ggs.game.roundKey();
    ctx.note("Couldn't load the country outlines, Guess in a country is off this round");
    ctx.status("Couldn't load the country outlines");
  }

  ggs.scripts['in-country'] = ggs.aid('in-country', {
    usesLocation: false,
    attach(ctx) {
      const map = ctx.map;
      const before = { restriction: map.get('restriction') ?? null };
      ctx.drawn = '';
      ctx.hide ??= Object.assign(document.createElement('style'), { textContent: ggs.pins.HIDE_CSS });
      if (ctx.pin && !ctx.guessed) showPin(ctx, ctx.clicked, ctx.pin, false);
      return () => {
        ctx.layer?.setMap(null);
        ctx.layer = null;
        map.setOptions(before);
      };
    },
    round(ctx) {
      // the lookalike went with the round's other overlays
      ctx.shown = null;
      ctx.hide?.remove();
      ctx.pin = null;
      ctx.drawn = '';
      ctx.guessed = false;
      // switched on mid-round: a pin already down may be anywhere, so it comes off
      if (!ctx.cleared) {
        ctx.cleared = true;
        ggs.maps.clearGuess();
      }
    },
    tick(ctx) {
      const want = `${ggs.game.roundKey()}|${ctx.cfg.country}|${ctx.cfg.world}|${ctx.cfg.continents}`;
      if (ctx.guessed || ctx.drawn === want || ctx.loading || ctx.failedIn === ggs.game.roundKey()) return;
      ctx.loading = true;
      ggs.aid.loadGeo().then(
        geo => {
          ctx.loading = false;
          if (!ctx.guessed && ctx.map) drawCountry(ctx, geo, want);
        },
        () => {
          ctx.loading = false;
          loadFailed(ctx);
        },
      );
    },
    click(latLng, ctx) {
      if (!ctx.shape || ctx.guessed) return;
      const lat = latLng.lat();
      const lng = latLng.lng();
      const p = unsquash(ctx.shape, lat, lng);
      ctx.pin = p;
      if (p) {
        showPin(ctx, latLng, p);
        return ctx.note('');
      }
      dropPin(ctx);
      // wait until GeoGuessr has placed the pin
      setTimeout(() => ggs.maps.clearGuess());
      ctx.note(`Guess inside ${names()[ctx.code] ?? ctx.code}!`);
      clearTimeout(ctx.noteTimer);
      ctx.noteTimer = setTimeout(() => ctx.note(''), 2000);
    },
    // The guess went in, or the guess map left the screen (the round is over, or it blinked):
    // its Google Map may be showing the results now, so the country view (attach's cleanup)
    // and the lookalike go. After a guess nothing is drawn again until the next round.
    away(ctx) {
      if (ggs.game.guessed()) ctx.guessed = true;
      dropPin(ctx);
    },
    unpin(ctx) {
      ctx.pin = null;
      dropPin(ctx);
    },
    beforeGuess(ctx) {
      if (!ctx.shape) return null;
      if (!ctx.pin) {
        ctx.note(`Put a pin inside ${names()[ctx.code] ?? ctx.code}`);
        return false;
      }
      // Moved here too, in case Guess beats the copy. The view stays until the guess has really
      // gone (another script can hold it back).
      return ctx.pin;
    },
    stop(ctx) {
      clearTimeout(ctx.noteTimer);
      // the country view goes, so a pin it placed would make no sense on the world map
      if (ctx.pin && !ctx.guessed) ggs.maps.clearGuess();
      ctx.hide?.remove();
    },
  });
})();

// ==================== src/scripts/blind/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'blind',
    name: 'Blind map',
    description: 'The guess map goes blank.',
    keywords: ['empty map', 'no labels', 'no borders', 'memory'],
    section: 'guessing',
    defaultEnabled: false,
    excludes: ['draw-guess', 'flag-guess', 'jack-guess', 'drift', 'in-country'],
    options: [{ key: 'grid', label: 'Grid lines', type: 'checkbox', default: true }],
  });
})();

// ==================== src/scripts/blind/main.js ===================================
// Blind map: plain tiles as the guess map's base map and again as an overlay, the whole world in
// view, and dragging, zooming and the controls off. The overlay covers any map style the base
// can't replace, and pins and lines still draw on top. The map's own background is the same
// colour, so ground the tiles haven't reached yet is blank too. The view is reset the moment the
// map resizes (it grows on hover), and on the next tick if GeoGuessr resets its options.
(() => {
  const ggs = globalThis.__ggs;
  const BLANK = '#e9e4d8';
  const TYPE = 'ggs-blind';
  const WORLD = { north: 72, south: -58, west: -180, east: 180 };
  const LOCKED = {
    gestureHandling: 'none',
    disableDefaultUI: true,
    keyboardShortcuts: false,
    disableDoubleClickZoom: true,
    scrollwheel: false,
    draggable: false,
  };

  let tile = null;
  function blankTile() {
    if (!tile) {
      const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
      const g = c.getContext('2d');
      g.fillStyle = BLANK;
      g.fillRect(0, 0, 256, 256);
      tile = c.toDataURL();
    }
    return tile;
  }

  // Only between attach() and its cleanup, so a map that's been given back is left alone.
  function lockView(ctx) {
    const { map } = ctx;
    if (!ctx.attached) return;
    const div = map.getDiv();
    const size = `${div.offsetWidth}x${div.offsetHeight}`;
    if (map.getMapTypeId() !== TYPE) map.setMapTypeId(TYPE);
    if (size !== ctx.size || map.get('draggable') !== false) {
      ctx.size = size;
      map.setOptions(LOCKED);
      map.fitBounds(WORLD, 0);
    }
  }

  ggs.scripts.blind = ggs.aid('blind', {
    usesLocation: false,
    attach(ctx) {
      const { map, gm } = ctx;
      const div = map.getDiv();
      // GeoGuessr's own values, put back on stop
      const saved = Object.fromEntries(Object.keys(LOCKED).map(k => [k, map.get(k)]));
      const savedType = map.getMapTypeId();
      const savedBackground = div.style.backgroundColor;
      const blank = () =>
        // mapTypes.set() refuses a type without maxZoom
        new gm.ImageMapType({
          getTileUrl: blankTile,
          tileSize: new gm.Size(256, 256),
          maxZoom: 22,
          name: 'blind',
        });
      const layer = blank();
      map.mapTypes.set(TYPE, blank());
      map.overlayMapTypes.push(layer);
      div.style.backgroundColor = BLANK;
      const resized = new ResizeObserver(() => lockView(ctx));
      resized.observe(div);
      ctx.attached = true;
      lockView(ctx);
      return () => {
        ctx.attached = false;
        resized.disconnect();
        const i = map.overlayMapTypes.getArray().indexOf(layer);
        if (i >= 0) map.overlayMapTypes.removeAt(i);
        map.setMapTypeId(savedType);
        div.style.backgroundColor = savedBackground;
        ctx.size = null;
        map.setOptions(saved);
      };
    },
    // a new round has cleared the lines
    round(ctx) {
      ctx.grid = null;
    },
    tick(ctx) {
      lockView(ctx);
      // grid lines follow the option live
      if (!!ctx.cfg.grid === !!ctx.grid) return;
      if (ctx.grid) {
        ctx.grid.forEach(ctx.remove);
        ctx.grid = null;
        return;
      }
      const faint = { strokeOpacity: 0.18, strokeWeight: 1 };
      const line = shape => ctx.grid.push(ctx.add({ ...shape, ...faint }));
      ctx.grid = [];
      for (let lat = -60; lat <= 60; lat += 30) line(ggs.aid.latLine(lat));
      for (let lng = -150; lng <= 180; lng += 30) line(ggs.aid.lngLine(lng));
    },
  });
})();

// ==================== src/scripts/drift/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'drift',
    name: 'Drifting map',
    description: 'The guess map keeps sliding about.',
    keywords: ['sliding', 'slippery', 'floating', 'moving map', 'ice'],
    section: 'guessing',
    defaultEnabled: false,
    excludes: ['draw-guess', 'flag-guess', 'jack-guess'],
    options: [
      // index into SPEED in main.js
      {
        key: 'speed',
        label: 'Speed',
        type: 'slider',
        min: 0,
        max: 4,
        default: 1,
        marks: ['Slower', 'Faster'],
      },
    ],
  });
})();

// ==================== src/scripts/drift/main.js ===================================
// Drifting map: the guess map keeps sliding round in a slow loop. The centre goes round a circle
// about the spot the player is looking at, so the same few map tiles stay on screen and nothing
// new has to load while it drifts. Dragging the map still works: the loop follows to the new
// spot. Zoom is locked where it was (GeoGuessr's values put back after), which makes it harder
// and stops the moving centre fighting Google's zoom animation.
(() => {
  const ggs = globalThis.__ggs;
  // the loop's radius as a share of the map's smaller side, and seconds per lap, by the slider
  const RADIUS = 0.3;
  const LAP_S = [24, 14, 8, 5, 3];
  // a centre further than this (px) from where it was put was moved by the player
  const DRAGGED_PX = 2;
  const LOCK = ['minZoom', 'maxZoom', 'scrollwheel', 'disableDoubleClickZoom', 'zoomControl'];

  ggs.scripts.drift = ggs.aid('drift', {
    usesLocation: false,
    attach(ctx) {
      // This map, not ctx.map: by the time cleanup runs, ctx.map may already be the next one.
      const map = ctx.map;
      const saved = Object.fromEntries(LOCK.map(k => [k, map.get(k)]));
      const z0 = map.getZoom();
      map.setOptions({
        minZoom: z0,
        maxZoom: z0,
        scrollwheel: false,
        disableDoubleClickZoom: true,
        zoomControl: false,
      });
      const loop = makeLoop(map, () => LAP_S[ctx.cfg.speed] ?? LAP_S[1]);
      let frame = requestAnimationFrame(function step(now) {
        frame = requestAnimationFrame(step);
        loop(now);
      });
      return () => {
        cancelAnimationFrame(frame);
        map.setOptions(saved);
      };
    },
  });

  // Moves the map's centre round a circle about `home`, in screen pixels at the locked zoom.
  // home starts at the centre the map had, and moves with the player's drags.
  function makeLoop(map, lapSeconds) {
    let home = null;
    let put = null;
    let angle = Math.random() * 2 * Math.PI;
    let last = 0;
    return now => {
      const c = map.getCenter();
      const z = map.getZoom();
      const div = map.getDiv();
      if (!c || z == null || !div) return;
      const px = 256 * 2 ** z; // world width in pixels
      const at = { x: ((c.lng() + 180) / 360) * px, y: mercY(c.lat()) * px };
      home = follow(home, put, at, px);
      angle += ((now - (last || now)) / 1000 / lapSeconds()) * 2 * Math.PI;
      last = now;
      const r = RADIUS * Math.min(div.clientWidth, div.clientHeight);
      put = { x: home.x + r * Math.cos(angle), y: home.y + r * Math.sin(angle) };
      map.setCenter({ lat: fromMercY(put.y / px), lng: (put.x / px) * 360 - 180 });
    };
  }
  // The loop's centre: where it was, moved by however far the player dragged the map since.
  // Across ±180 Google wraps the centre round, which isn't a drag.
  function follow(home, put, at, px) {
    if (!home) return at;
    const dx = ((((at.x - put.x) % px) + 1.5 * px) % px) - px / 2;
    const dy = at.y - put.y;
    if (Math.hypot(dx, dy) <= DRAGGED_PX) return home;
    return { x: home.x + dx, y: home.y + dy };
  }

  // Web Mercator y in 0..1 (top to bottom) and back, so circles stay round on screen.
  const mercY = lat => {
    const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
    return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  };
  const fromMercY = y => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
})();

// ==================== src/scripts/radio/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'radio',
    name: 'Radio mode',
    description: 'Hear a local radio station instead of Street View.',
    keywords: ['audio', 'music', 'listen', 'songs', 'fm', 'broadcast'],
    section: 'misc',
    defaultEnabled: false,
    options: [
      { key: 'showStreetView', label: 'Show Street View', type: 'checkbox', default: false },
      {
        key: 'streamerMode',
        label: 'Streamer / YouTube mode: talk & news stations only',
        type: 'checkbox',
        default: false,
      },
    ],
  });
})();

// ==================== src/scripts/radio/shapes.js =================================
// Generated by dev/tools/radio_shapes.py: country outlines for radio mode, each 64 points as flat [x, y, ...] in -100..100.
(() => { globalThis.__ggs.radioShapes = [[-2,-46,8,-44,8,-37,9,-36,19,-35,32,-35,36,-29,47,-32,56,-32,62,-30,75,-23,88,-25,100,-20,94,-13,95,-6,82,-1,78,9,72,20,68,8,79,-5,74,-5,63,3,52,1,43,14,49,18,45,36,35,46,40,31,30,23,21,22,7,27,-7,21,-18,25,-30,23,-39,17,-50,14,-56,22,-68,21,-74,31,-74,44,-83,43,-86,33,-90,25,-96,14,-100,1,-97,-9,-99,-24,-87,-23,-93,-18,-87,-12,-79,-16,-75,-18,-66,-22,-54,-25,-49,-28,-41,-27,-44,-17,-34,-20,-39,-31,-36,-31,-28,-27,-26,-36,-23,-38,-11,-42],[6,-63,15,-56,20,-49,28,-45,36,-55,40,-46,34,-40,22,-38,26,-34,14,-30,15,-25,9,-15,14,-3,27,4,38,13,45,26,46,13,51,-2,49,-16,56,-22,68,-17,68,-8,75,-7,80,-14,84,-6,86,2,91,8,90,15,100,17,91,28,74,31,66,40,54,53,41,63,38,52,26,39,10,35,-6,34,-26,34,-46,34,-59,32,-65,28,-69,21,-70,19,-73,15,-74,5,-85,-9,-96,-15,-100,-30,-100,-50,-87,-51,-78,-55,-81,-51,-69,-57,-60,-55,-45,-52,-36,-46,-23,-42,-18,-50,-15,-49,1,-47,6,-48,7,-47,10,-54],[58,-68,72,-67,78,-55,88,-49,98,-46,100,-39,90,-32,88,-24,79,-18,69,-13,57,-7,60,-16,49,-9,50,-1,62,-1,55,4,55,14,57,22,58,27,59,32,56,38,51,46,47,52,41,59,32,60,25,65,19,68,14,65,5,58,-4,60,-9,64,-16,58,-21,51,-18,39,-25,34,-34,35,-45,38,-53,38,-64,36,-74,28,-84,23,-84,13,-91,5,-96,-1,-100,-11,-90,-16,-79,-21,-79,-32,-72,-36,-62,-41,-54,-50,-45,-44,-40,-33,-28,-29,-17,-23,-3,-21,9,-22,23,-25,29,-33,41,-37,53,-40,42,-45,44,-53,53,-59],[-29,-100,-28,-87,-17,-85,-8,-89,5,-88,14,-99,19,-86,16,-76,11,-68,20,-66,26,-66,35,-72,46,-68,49,-61,56,-64,71,-62,83,-54,96,-49,99,-34,91,-22,84,-12,78,-4,78,10,74,24,67,36,58,44,49,45,37,51,29,57,29,70,21,82,11,91,18,82,12,89,4,100,-1,89,-12,83,-11,76,0,67,-1,58,-5,49,-12,40,-19,32,-17,20,-22,9,-31,3,-38,-5,-51,-11,-56,-23,-67,-21,-81,-19,-86,-24,-95,-29,-99,-41,-91,-52,-79,-56,-77,-71,-76,-80,-72,-85,-64,-83,-53,-83,-50,-91,-48,-97,-36,-100],[-91,-51,-77,-51,-62,-51,-48,-51,-33,-51,-19,-51,-4,-51,7,-49,20,-47,33,-44,43,-37,47,-25,51,-21,61,-27,73,-33,87,-35,95,-43,100,-34,93,-29,87,-22,87,-19,77,-15,75,-9,71,-8,70,-2,69,-9,67,-4,68,-3,67,1,70,6,67,6,67,9,62,15,55,21,50,29,53,41,55,47,50,51,47,42,42,33,32,31,27,30,21,32,20,35,12,34,4,34,-2,39,-6,47,-13,45,-20,33,-31,33,-41,25,-53,27,-67,21,-77,17,-87,10,-94,-1,-94,-2,-100,-13,-100,-26,-98,-39,-100,-44,-95,-45,-94,-43],[-8,-76,3,-72,12,-71,15,-66,9,-56,20,-49,31,-41,39,-50,40,-64,42,-75,48,-72,51,-59,59,-52,62,-39,70,-30,78,-21,84,-14,91,-5,98,6,100,20,97,33,90,44,85,55,82,68,69,73,62,76,57,71,47,75,34,71,28,60,24,56,18,56,22,47,17,48,8,53,3,44,-7,38,-20,36,-33,40,-47,44,-58,49,-71,51,-84,55,-93,47,-90,37,-94,23,-99,11,-100,6,-97,4,-100,-9,-97,-14,-86,-23,-73,-27,-61,-32,-56,-44,-50,-44,-45,-48,-43,-53,-40,-59,-34,-62,-27,-54,-19,-56,-17,-66,-9,-71],[-40,-99,-30,-97,-24,-85,-26,-77,-17,-68,-16,-58,-8,-48,7,-43,21,-39,36,-35,41,-47,48,-38,64,-38,68,-46,81,-55,95,-58,99,-50,100,-41,87,-34,82,-20,76,-11,70,-4,64,-12,64,-19,63,-26,51,-31,41,-36,43,-26,43,-16,45,-2,40,0,35,1,26,12,19,16,7,28,-4,40,-16,46,-16,61,-19,74,-23,86,-28,94,-39,99,-43,90,-49,75,-55,59,-61,45,-66,30,-67,18,-69,3,-68,-4,-74,5,-89,2,-88,-6,-93,-9,-100,-16,-87,-19,-83,-28,-91,-39,-80,-46,-67,-55,-58,-68,-50,-79,-58,-89,-56,-98],[3,-100,10,-92,19,-87,28,-81,30,-73,28,-65,38,-63,46,-68,50,-76,52,-67,45,-61,38,-54,32,-46,30,-36,28,-26,28,-16,33,-9,36,0,30,9,19,12,9,12,8,18,4,27,-6,25,-7,34,-1,34,-5,36,-7,41,-11,50,-18,55,-19,64,-12,70,-16,75,-22,84,-28,86,-30,92,-28,97,-31,100,-42,99,-46,92,-52,87,-49,79,-46,70,-43,61,-42,53,-41,49,-43,41,-43,33,-44,23,-41,14,-40,5,-38,-4,-36,-14,-33,-23,-36,-32,-35,-41,-34,-50,-30,-60,-25,-68,-26,-78,-21,-86,-19,-95,-12,-100,-4,-95],[10,-53,20,-52,26,-45,34,-44,38,-40,48,-46,53,-40,60,-30,66,-19,73,-21,83,-21,91,-13,100,-11,100,-3,94,5,86,9,79,15,77,23,66,25,69,34,67,43,60,41,48,40,37,38,30,42,21,45,11,52,6,53,-2,48,-5,40,-14,35,-26,34,-34,26,-44,21,-55,26,-55,38,-55,50,-62,46,-72,48,-76,39,-81,30,-78,27,-72,21,-69,14,-76,9,-87,13,-91,10,-99,3,-100,-7,-96,-16,-91,-18,-82,-25,-72,-25,-63,-19,-56,-18,-46,-21,-37,-17,-27,-21,-34,-28,-28,-36,-27,-40,-23,-44,-12,-46,-1,-49],[-86,-65,-75,-60,-62,-56,-48,-55,-38,-58,-25,-54,-17,-44,-6,-39,4,-43,12,-32,19,-21,31,-15,29,-5,28,9,30,15,32,23,40,34,48,38,60,38,71,37,76,28,82,18,95,16,100,21,96,31,92,38,85,42,73,44,75,52,67,57,63,65,53,55,48,54,39,58,26,55,14,50,2,43,-10,38,-21,30,-22,20,-25,8,-34,-2,-41,-8,-45,-14,-50,-21,-57,-30,-67,-38,-73,-50,-81,-56,-84,-51,-77,-40,-71,-30,-65,-22,-59,-12,-54,-4,-52,6,-61,-3,-67,-14,-75,-22,-85,-28,-80,-32,-88,-42,-95,-52,-100,-63],[58,-99,69,-98,66,-90,67,-79,62,-70,59,-61,66,-53,73,-45,76,-35,78,-24,80,-15,81,-4,81,7,81,17,80,25,84,35,92,40,100,46,97,54,88,60,79,66,69,72,60,78,52,85,44,93,34,97,23,99,16,97,11,89,2,85,-4,77,-13,71,-22,64,-30,57,-39,51,-48,44,-57,38,-66,31,-75,25,-84,19,-93,13,-100,6,-100,-5,-92,-13,-83,-17,-74,-20,-65,-25,-56,-30,-52,-37,-45,-42,-36,-45,-27,-47,-30,-55,-32,-65,-34,-75,-31,-80,-21,-85,-12,-90,-2,-94,9,-95,19,-97,30,-98,40,-96,49,-99],[47,-100,60,-99,69,-91,81,-93,90,-87,96,-79,100,-69,95,-59,87,-50,84,-38,79,-26,77,-15,79,-3,81,9,82,22,90,32,96,44,83,46,74,52,73,63,71,76,76,87,86,87,85,100,75,96,66,88,57,80,47,84,37,77,27,77,18,74,6,76,4,65,0,53,0,40,-8,34,-17,30,-26,37,-35,41,-47,41,-53,29,-59,19,-72,19,-85,18,-98,19,-100,13,-93,5,-84,3,-77,8,-67,-1,-60,-11,-58,-23,-50,-33,-44,-43,-42,-56,-39,-69,-34,-81,-33,-93,-23,-99,-12,-92,1,-90,10,-95,23,-97,36,-98],[44,-100,49,-92,56,-99,63,-99,67,-97,72,-99,87,-92,75,-87,87,-82,76,-73,70,-83,54,-81,47,-64,30,-67,18,-71,11,-61,-1,-55,-11,-44,-18,-27,-24,-12,-26,5,-38,16,-38,35,-35,52,-37,69,-43,87,-49,76,-56,86,-68,100,-81,94,-80,85,-84,83,-81,73,-75,63,-84,74,-86,63,-84,53,-69,51,-79,52,-87,42,-80,40,-78,33,-69,30,-74,24,-65,21,-58,14,-45,11,-52,15,-49,1,-40,-10,-38,-16,-28,-27,-28,-36,-17,-43,-16,-46,-17,-54,-10,-56,-8,-62,1,-75,9,-82,16,-84,18,-83,24,-88,36,-86],[-28,-47,-19,-45,-11,-42,-8,-34,0,-30,8,-33,17,-32,25,-29,30,-23,39,-22,48,-23,56,-25,63,-30,72,-30,80,-29,80,-22,76,-13,78,-9,86,-8,94,-10,100,-4,99,2,91,2,84,5,79,10,71,14,64,18,56,17,50,21,52,28,45,34,39,39,30,41,21,42,12,46,5,47,-2,46,-11,43,-18,39,-27,39,-36,38,-45,38,-50,31,-53,24,-61,20,-69,17,-78,16,-81,9,-80,1,-84,-7,-90,-11,-97,-15,-100,-21,-93,-25,-87,-29,-80,-33,-72,-36,-66,-35,-59,-32,-52,-28,-44,-28,-36,-29,-36,-36,-34,-44],[-59,-83,-49,-82,-40,-78,-32,-73,-24,-67,-16,-61,-8,-55,1,-52,10,-51,20,-50,27,-45,34,-41,39,-34,45,-28,49,-22,49,-14,54,-6,59,-1,65,6,71,13,80,15,90,17,98,19,100,28,97,37,93,46,84,49,75,52,66,56,56,57,46,59,37,60,28,65,23,74,16,75,7,74,-3,72,-12,73,-19,74,-22,83,-26,76,-32,68,-37,60,-41,51,-47,44,-54,38,-58,30,-59,20,-62,12,-66,4,-74,-1,-77,-10,-82,-18,-87,-26,-93,-34,-99,-41,-100,-47,-96,-53,-87,-53,-80,-60,-72,-64,-74,-71,-77,-77,-68,-80],[10,-100,12,-90,14,-81,17,-73,15,-65,13,-56,11,-47,6,-37,4,-28,4,-19,6,-9,4,0,0,9,-1,19,-3,28,-4,38,-2,47,-4,51,-2,59,-5,68,-9,76,-9,85,-4,91,6,93,9,94,1,100,-5,99,-2,97,-8,97,-5,96,-9,96,-13,93,-6,94,-7,91,-12,89,-16,83,-12,86,-13,81,-13,77,-15,72,-11,69,-14,67,-17,61,-17,59,-12,57,-12,59,-10,55,-7,50,-8,42,-6,36,-9,34,-12,27,-10,16,-9,7,-5,-3,-2,-13,-2,-24,0,-34,1,-44,3,-55,3,-66,5,-76,5,-87,4,-98],[-96,-91,-88,-83,-76,-80,-66,-87,-57,-86,-58,-79,-50,-72,-44,-63,-34,-57,-22,-52,-10,-54,2,-56,2,-61,12,-66,23,-70,35,-72,45,-67,56,-64,65,-57,76,-52,79,-43,77,-31,73,-23,74,-14,73,-4,74,8,83,13,81,24,76,34,82,44,92,51,96,61,100,68,91,73,84,82,79,91,69,88,57,87,45,84,37,78,33,67,21,68,11,74,-1,70,-11,63,-21,57,-28,48,-32,38,-39,28,-49,26,-50,29,-59,25,-63,16,-64,5,-72,-3,-80,-10,-87,-19,-84,-29,-81,-38,-85,-43,-91,-52,-96,-63,-98,-72,-100,-83],[-27,-95,-15,-95,-4,-91,6,-84,16,-77,26,-70,36,-63,46,-56,56,-50,63,-41,72,-34,83,-30,87,-22,95,-19,100,-13,100,-1,99,11,96,22,87,28,76,29,64,30,54,33,43,32,32,37,23,43,13,47,8,55,-2,55,-6,63,-12,71,-16,81,-19,91,-27,92,-33,89,-39,94,-48,95,-53,85,-54,79,-60,70,-66,68,-76,69,-85,69,-90,66,-92,55,-97,48,-100,37,-96,30,-88,28,-79,27,-67,27,-59,27,-47,27,-35,27,-23,27,-17,19,-21,8,-22,-4,-23,-16,-25,-28,-26,-40,-27,-52,-28,-64,-30,-76,-31,-88],[-3,-100,6,-95,14,-88,20,-80,26,-75,36,-77,47,-75,53,-69,47,-59,55,-54,46,-55,35,-51,26,-45,21,-37,17,-28,13,-20,15,-12,21,-3,24,3,31,9,42,8,48,5,48,16,54,20,62,25,68,35,66,44,67,55,62,63,62,73,66,80,59,88,57,96,49,100,40,93,32,86,22,81,12,76,2,71,-6,63,-13,55,-14,46,-19,36,-24,27,-30,18,-35,8,-40,-2,-45,-12,-51,-22,-59,-29,-67,-36,-67,-44,-68,-54,-60,-62,-58,-57,-57,-53,-48,-49,-41,-50,-37,-60,-32,-67,-22,-71,-12,-77,-6,-86,-3,-94],[41,-100,47,-96,56,-91,66,-92,74,-93,83,-90,88,-82,89,-72,91,-62,97,-54,92,-48,82,-49,73,-45,63,-42,66,-33,57,-29,48,-23,40,-17,31,-16,22,-13,13,-8,5,-2,4,9,3,17,-4,21,-13,24,-23,22,-28,28,-34,36,-39,44,-42,54,-50,60,-57,67,-62,76,-63,87,-68,95,-76,100,-86,99,-97,100,-95,91,-89,83,-86,73,-84,69,-78,61,-71,54,-70,44,-66,34,-58,28,-53,19,-48,10,-38,8,-29,3,-21,-4,-14,-11,-8,-20,-10,-29,-9,-40,-4,-49,0,-58,8,-65,17,-69,26,-74,32,-83,36,-93],[16,-84,25,-83,37,-83,50,-83,62,-83,74,-83,82,-77,85,-69,86,-57,88,-45,96,-37,100,-30,90,-24,83,-17,80,-6,76,6,76,18,73,29,66,37,59,47,57,59,50,64,47,76,45,67,36,59,36,47,31,41,24,45,26,56,19,65,9,72,-1,67,-9,72,-19,78,-29,74,-41,75,-50,69,-59,65,-66,73,-70,84,-81,84,-80,73,-85,63,-89,52,-94,43,-100,35,-97,27,-94,17,-92,8,-87,-3,-76,-4,-76,-17,-76,-29,-76,-41,-76,-53,-68,-57,-64,-66,-64,-78,-56,-83,-44,-83,-32,-83,-19,-83,-7,-83,5,-83],[-72,-96,-60,-92,-49,-93,-37,-89,-26,-85,-22,-74,-11,-69,1,-67,12,-63,22,-56,33,-59,37,-70,36,-81,44,-89,56,-93,67,-92,76,-86,86,-82,98,-80,99,-72,99,-60,98,-49,100,-37,100,-25,100,-13,100,-1,100,11,100,23,100,36,100,48,100,60,100,72,100,84,97,93,87,95,81,96,70,91,59,85,49,79,38,73,27,67,17,61,6,56,-4,50,-15,44,-26,48,-36,54,-46,49,-57,45,-69,42,-74,31,-85,27,-93,21,-98,10,-98,0,-97,-10,-95,-22,-96,-34,-98,-46,-100,-55,-91,-63,-92,-74,-83,-82,-74,-89],[74,-98,85,-94,90,-83,100,-78,100,-66,88,-61,75,-63,63,-61,68,-52,64,-42,73,-34,81,-27,71,-19,70,-7,63,3,55,13,46,23,38,33,27,39,16,37,8,48,13,57,16,69,23,77,26,89,15,90,3,91,-5,96,-16,98,-22,88,-29,79,-36,73,-42,75,-55,77,-67,75,-79,77,-91,78,-92,68,-85,58,-74,53,-79,47,-79,33,-91,27,-98,16,-100,10,-87,14,-73,14,-60,14,-47,12,-34,7,-33,-6,-23,-12,-15,-17,-3,-19,4,-27,8,-39,15,-46,17,-53,27,-58,32,-68,31,-80,35,-89,47,-95,61,-96],[58,-88,70,-87,82,-86,85,-74,89,-63,91,-51,90,-39,83,-38,76,-28,80,-18,90,-17,97,-22,100,-15,97,-3,90,6,82,14,76,25,70,35,61,44,53,53,44,61,35,69,24,74,12,76,3,79,-8,79,-20,80,-31,80,-42,84,-54,86,-64,88,-73,84,-78,83,-79,72,-85,62,-79,54,-83,43,-89,33,-94,22,-98,10,-100,1,-93,-3,-87,5,-75,6,-65,4,-59,-4,-59,-16,-59,-28,-59,-40,-58,-51,-51,-42,-49,-30,-46,-23,-35,-25,-26,-33,-21,-44,-11,-41,0,-37,11,-41,15,-52,25,-58,30,-69,39,-76,48,-83],[15,-100,19,-93,9,-87,1,-78,-2,-66,-1,-60,6,-51,6,-39,16,-35,28,-35,38,-29,47,-25,60,-25,64,-19,61,-7,64,4,63,14,67,20,72,31,70,31,62,28,56,30,43,30,37,36,45,41,36,43,36,54,42,63,40,76,38,88,36,100,28,97,32,87,28,80,17,78,6,80,-3,75,-9,66,-18,59,-27,51,-37,47,-47,48,-57,42,-67,36,-72,28,-68,21,-58,16,-52,6,-55,1,-54,-9,-53,-19,-54,-29,-60,-39,-54,-44,-54,-54,-48,-45,-46,-55,-37,-63,-33,-72,-29,-79,-19,-83,-16,-85,-5,-86,6,-93],[49,-79,59,-78,69,-76,77,-69,86,-71,90,-66,91,-56,96,-47,100,-39,99,-30,98,-20,97,-10,96,0,94,10,88,18,81,25,75,34,70,43,71,52,62,56,54,61,44,57,34,57,24,60,16,64,6,62,-3,57,-12,61,-19,56,-28,52,-37,52,-47,53,-51,62,-57,70,-57,79,-65,72,-73,73,-76,72,-79,66,-87,64,-90,57,-95,53,-100,44,-100,35,-90,34,-81,31,-71,31,-62,30,-54,25,-50,16,-49,6,-49,-4,-49,-15,-45,-22,-35,-24,-26,-28,-19,-34,-11,-41,-3,-47,6,-53,15,-58,23,-63,32,-69,41,-74],[17,-100,24,-98,32,-92,39,-87,40,-79,41,-72,41,-63,44,-55,37,-52,32,-51,26,-47,25,-41,26,-32,21,-25,14,-19,8,-16,5,-11,2,-7,-2,-2,-2,6,-3,13,-3,22,3,26,9,33,4,41,5,43,-1,49,-9,52,-7,56,-8,65,-8,74,-10,83,-15,89,-22,91,-24,100,-33,100,-34,91,-34,85,-36,78,-39,70,-42,62,-44,54,-43,46,-41,42,-38,34,-35,25,-36,17,-35,10,-37,2,-38,-8,-39,-17,-35,-25,-26,-27,-26,-34,-24,-42,-21,-51,-19,-58,-14,-65,-9,-73,-8,-80,-2,-87,3,-90,9,-93,17,-93],[58,-100,57,-90,58,-79,59,-70,59,-58,62,-52,59,-42,52,-32,44,-25,34,-21,24,-16,15,-8,8,-1,0,6,-9,13,-11,20,-6,30,-3,42,-1,44,-1,55,-1,64,-8,73,-19,77,-29,82,-34,91,-32,97,-40,100,-42,90,-42,79,-44,67,-48,56,-51,45,-42,37,-37,28,-32,18,-33,7,-31,-3,-31,-14,-31,-26,-42,-29,-52,-34,-61,-37,-62,-48,-50,-51,-39,-55,-28,-59,-20,-53,-12,-49,-15,-38,-11,-29,-5,-21,-4,-31,3,-38,3,-50,-3,-59,-12,-67,-14,-78,-11,-89,0,-89,10,-88,21,-88,30,-93,41,-95,51,-99],[-34,-78,-26,-72,-17,-75,-9,-73,0,-71,8,-66,14,-59,21,-52,27,-45,21,-37,19,-28,25,-25,34,-25,32,-17,38,-10,43,-2,51,3,60,6,69,9,78,12,87,15,97,16,100,19,93,25,86,32,79,39,73,46,66,53,59,58,50,58,41,60,33,66,24,68,16,71,7,69,-1,70,-9,75,-17,78,-27,76,-35,73,-43,68,-52,65,-61,62,-62,54,-69,50,-74,42,-78,34,-85,27,-91,21,-100,18,-95,10,-86,9,-85,0,-84,-10,-83,-19,-76,-22,-73,-30,-69,-39,-64,-47,-58,-51,-55,-60,-52,-70,-44,-72,-38,-70],[-32,-100,-23,-96,-14,-91,-6,-87,3,-82,12,-78,20,-73,29,-69,38,-64,46,-60,55,-56,64,-51,64,-41,64,-32,64,-22,64,-12,62,-3,53,-3,49,5,45,12,42,19,41,28,40,35,45,40,47,49,50,56,42,58,36,64,29,70,23,77,14,80,4,81,3,87,-4,93,-14,94,-22,98,-28,97,-37,100,-41,93,-46,85,-53,79,-57,71,-48,69,-38,69,-43,62,-45,52,-45,43,-49,35,-56,30,-62,22,-64,13,-59,4,-53,-4,-47,-11,-40,-18,-39,-27,-38,-37,-37,-47,-36,-57,-36,-65,-40,-73,-43,-81,-45,-91,-41,-97],[9,-100,15,-92,20,-86,20,-75,15,-68,9,-60,9,-50,20,-52,22,-45,28,-39,28,-31,35,-24,45,-27,39,-19,35,-11,27,-9,18,-5,11,0,7,8,11,17,18,26,22,33,18,42,18,51,25,60,26,71,30,81,24,91,19,100,20,90,20,82,20,72,17,61,14,58,12,49,10,39,9,30,3,22,0,28,-4,30,-12,37,-16,37,-21,35,-24,35,-24,26,-23,15,-25,6,-29,4,-29,0,-32,-7,-37,-10,-40,-13,-45,-16,-42,-22,-40,-30,-37,-37,-34,-47,-29,-50,-23,-58,-21,-67,-17,-77,-9,-84,1,-87,3,-91],[-81,-98,-71,-95,-60,-92,-49,-92,-37,-92,-25,-92,-13,-91,-2,-91,8,-85,19,-84,31,-83,42,-82,53,-83,65,-85,76,-87,88,-90,100,-89,100,-84,90,-81,81,-74,73,-81,62,-79,50,-77,40,-75,40,-63,40,-51,40,-39,40,-28,40,-16,28,-16,25,-8,25,4,25,16,25,28,25,39,25,51,25,63,25,75,25,86,18,93,9,98,-2,97,-13,94,-17,85,-24,91,-33,89,-41,80,-46,70,-48,58,-52,48,-53,36,-56,25,-58,14,-59,2,-58,-8,-64,-17,-70,-28,-76,-38,-80,-49,-85,-59,-91,-69,-98,-79,-100,-90,-92,-94],[-29,-100,-27,-91,-26,-80,-24,-69,-16,-63,-6,-58,5,-55,14,-50,23,-44,34,-43,45,-38,47,-27,45,-18,49,-10,52,0,64,0,76,0,75,10,82,19,87,28,85,38,82,48,83,57,77,53,67,46,55,46,43,48,32,50,24,57,19,67,17,79,13,90,3,87,-7,90,-12,99,-18,90,-30,89,-40,85,-47,92,-55,100,-63,96,-67,85,-70,74,-74,65,-74,57,-72,47,-80,39,-82,27,-87,18,-85,10,-78,1,-85,-7,-83,-17,-82,-27,-80,-36,-80,-48,-75,-58,-81,-68,-87,-79,-80,-81,-70,-82,-60,-87,-51,-93,-40,-99],[-57,-85,-49,-81,-35,-77,-27,-66,-14,-64,1,-65,14,-59,29,-58,43,-63,40,-65,55,-66,71,-67,58,-64,60,-58,67,-55,76,-54,88,-45,80,-34,85,-33,100,-33,95,-22,91,-11,87,-6,81,5,87,17,85,29,72,34,58,38,49,39,36,35,29,38,36,50,42,62,43,68,32,77,19,85,10,85,-3,82,-9,69,-16,57,-13,48,-19,35,-20,20,-14,7,-26,4,-41,5,-52,-5,-65,-10,-81,-9,-91,-18,-92,-32,-100,-44,-100,-51,-96,-66,-86,-77,-74,-84,-82,-75,-79,-63,-84,-50,-75,-41,-70,-54,-77,-67,-65,-74,-51,-78],[37,-100,48,-93,58,-87,68,-80,79,-74,89,-67,88,-64,75,-64,68,-59,69,-47,71,-35,72,-22,73,-10,75,2,76,15,77,27,79,39,80,51,81,64,85,75,84,87,74,89,61,89,49,89,37,89,26,86,17,91,5,91,-3,89,-11,93,-18,100,-26,92,-33,83,-42,78,-51,70,-62,71,-74,73,-81,81,-81,74,-77,62,-74,51,-75,38,-81,28,-78,21,-79,9,-85,2,-89,1,-82,-5,-69,-5,-57,-5,-45,-5,-32,-5,-29,-14,-30,-26,-24,-35,-14,-40,-14,-53,-14,-65,-14,-77,-4,-80,9,-80,21,-80,33,-80,36,-89],[-76,-100,-63,-100,-49,-100,-36,-100,-23,-99,-18,-87,-13,-75,-6,-64,6,-65,19,-65,26,-74,34,-82,43,-79,54,-76,64,-72,65,-59,64,-46,68,-34,71,-21,73,-13,86,-15,98,-17,98,-4,98,9,94,18,81,18,67,18,66,30,66,43,66,56,67,70,73,80,83,89,83,95,70,98,56,100,43,100,31,98,17,97,7,90,-7,90,-20,90,-33,90,-47,90,-60,90,-71,84,-84,86,-96,87,-98,77,-98,64,-93,52,-89,39,-86,27,-79,15,-70,7,-66,-6,-66,-19,-72,-30,-76,-42,-76,-50,-74,-62,-80,-74,-85,-86,-88,-96],[-73,-64,-62,-60,-52,-54,-42,-47,-35,-38,-25,-33,-13,-35,-1,-34,8,-32,15,-24,18,-16,23,-10,25,2,36,3,42,10,48,7,56,-2,66,-8,75,-14,72,-8,69,-1,78,4,83,-2,89,5,100,8,92,13,84,19,73,18,72,12,67,8,57,9,55,18,52,20,47,28,36,28,37,36,41,44,43,54,38,64,29,63,23,56,17,49,7,45,-3,37,-12,31,-22,24,-27,14,-32,3,-43,2,-52,-2,-53,-11,-62,-16,-70,-20,-71,-14,-79,-13,-88,-7,-90,2,-100,-1,-100,-13,-100,-25,-100,-37,-100,-49,-96,-58,-84,-61],[71,-100,74,-95,73,-86,72,-78,76,-78,70,-74,69,-65,65,-58,61,-50,56,-43,52,-35,47,-28,44,-20,41,-12,36,-4,31,2,26,10,20,17,14,23,8,29,2,35,-4,41,-12,45,-20,50,-27,55,-33,61,-40,67,-46,73,-52,79,-57,86,-63,93,-67,100,-72,93,-75,85,-75,77,-75,68,-76,59,-76,50,-76,42,-75,33,-69,27,-64,19,-58,14,-49,12,-43,7,-35,3,-27,3,-18,3,-12,-3,-6,-10,0,-16,6,-22,12,-28,19,-34,25,-40,30,-47,35,-55,40,-62,41,-70,41,-79,41,-88,47,-91,56,-94,64,-97],[42,-75,51,-75,56,-68,54,-57,58,-48,68,-53,77,-59,85,-58,94,-60,100,-58,95,-53,84,-51,73,-50,63,-47,54,-41,54,-32,56,-22,49,-13,48,-3,37,-2,34,2,35,11,26,17,23,27,19,37,9,35,0,40,-5,45,-14,48,-19,58,-20,68,-31,71,-42,73,-52,75,-64,75,-75,75,-86,71,-94,67,-87,58,-81,48,-89,41,-96,36,-96,24,-99,13,-96,5,-100,-3,-96,-10,-91,-19,-89,-29,-80,-27,-71,-23,-63,-30,-56,-35,-46,-40,-41,-50,-34,-57,-26,-63,-15,-59,-5,-57,4,-53,14,-56,23,-55,28,-63,37,-66],[25,-59,34,-52,34,-44,43,-40,48,-31,55,-26,65,-25,74,-20,84,-19,94,-14,100,-7,98,1,97,9,93,17,83,20,79,30,68,33,58,37,47,42,46,42,42,50,37,48,27,47,16,46,9,42,10,39,11,38,7,28,6,37,-3,39,-9,49,-17,55,-22,58,-32,59,-27,51,-24,40,-16,41,-13,36,-19,26,-22,16,-31,12,-40,6,-50,10,-60,15,-71,18,-82,15,-92,15,-100,7,-96,-3,-94,-10,-88,-20,-79,-28,-81,-38,-81,-47,-71,-51,-59,-52,-47,-49,-38,-45,-28,-45,-20,-43,-9,-42,-6,-49,4,-55,14,-58],[-19,-100,-14,-94,-8,-90,-3,-81,-5,-70,-5,-61,4,-69,14,-67,23,-72,33,-72,40,-63,43,-52,49,-42,55,-34,54,-22,46,-18,34,-18,22,-17,14,-8,13,1,16,12,17,16,9,10,-1,6,-8,2,-13,-6,-20,0,-21,12,-26,23,-30,34,-32,46,-26,53,-21,61,-16,70,-14,81,-18,76,-10,84,1,87,7,96,-2,100,-6,97,-14,91,-21,89,-26,80,-33,73,-41,67,-44,58,-40,47,-37,35,-30,25,-27,14,-32,4,-32,-8,-40,-18,-45,-28,-40,-37,-37,-45,-42,-54,-50,-64,-55,-73,-52,-81,-47,-92,-36,-92,-27,-98],[-73,-99,-62,-99,-51,-99,-40,-99,-28,-99,-17,-99,-7,-94,3,-89,12,-83,22,-78,32,-72,42,-66,52,-61,53,-52,61,-44,71,-38,80,-31,78,-21,74,-10,75,0,82,9,84,16,82,26,83,35,85,46,88,55,91,66,98,71,100,78,91,84,80,88,70,92,60,91,52,97,41,97,31,99,21,95,11,96,2,94,-4,85,-5,74,-8,64,-16,59,-25,60,-35,56,-45,51,-54,47,-63,42,-72,38,-77,28,-82,18,-88,9,-96,1,-96,-9,-98,-20,-100,-31,-93,-36,-85,-43,-79,-53,-74,-61,-80,-67,-74,-73,-73,-84,-78,-93],[-80,-89,-66,-87,-53,-82,-40,-79,-27,-75,-15,-83,-3,-87,-2,-86,9,-88,21,-85,20,-82,27,-81,40,-80,53,-83,59,-74,64,-61,66,-48,62,-35,58,-21,48,-24,39,-35,33,-47,28,-59,29,-48,33,-35,42,-24,47,-12,51,1,57,13,64,26,70,38,77,50,77,57,80,71,91,79,100,89,86,89,72,89,58,89,44,89,30,89,16,89,8,87,-5,89,-19,89,-33,89,-47,89,-61,89,-74,89,-88,89,-98,84,-98,71,-98,57,-98,43,-98,29,-98,15,-98,1,-98,-13,-98,-27,-98,-41,-100,-55,-100,-68,-99,-81,-93,-88],[-19,-42,-8,-42,-1,-38,8,-36,16,-33,26,-29,36,-28,46,-28,57,-30,66,-35,76,-34,83,-32,89,-25,90,-16,100,-12,97,-7,94,0,97,9,98,17,100,25,94,23,84,22,75,25,66,26,55,26,46,31,35,31,25,30,15,30,13,38,6,42,7,33,3,31,-6,30,-15,36,-24,39,-34,37,-42,31,-52,30,-56,37,-66,37,-73,31,-80,31,-82,30,-83,27,-85,24,-89,17,-94,11,-97,5,-91,8,-91,2,-93,-6,-100,-7,-97,-16,-88,-21,-82,-22,-74,-20,-70,-23,-61,-25,-68,-30,-58,-31,-48,-30,-39,-35,-29,-40],[46,-86,55,-81,66,-76,76,-71,88,-66,95,-59,100,-48,95,-39,94,-28,96,-15,92,-9,90,2,86,12,92,17,80,21,68,25,55,29,43,33,45,45,32,45,21,51,16,61,4,67,-4,76,-13,86,-25,86,-37,84,-48,79,-61,78,-74,80,-84,73,-94,64,-99,54,-100,41,-100,28,-100,15,-100,2,-91,-2,-78,-2,-66,-3,-65,-15,-65,-28,-65,-39,-59,-30,-47,-33,-41,-26,-30,-21,-17,-20,-9,-25,-2,-15,10,-11,18,-1,27,4,35,4,35,-9,30,-15,21,-15,12,-24,12,-36,15,-49,14,-61,15,-72,20,-82,33,-84],[-50,-81,-39,-78,-31,-69,-21,-69,-11,-72,-1,-67,10,-64,20,-68,30,-73,42,-73,53,-71,64,-69,72,-76,83,-79,90,-70,92,-59,100,-52,98,-41,88,-36,82,-27,77,-16,73,-7,69,3,61,10,57,21,52,31,48,40,40,42,33,34,24,35,16,43,8,50,3,61,-1,71,-6,72,-14,77,-23,76,-27,79,-31,76,-35,79,-42,81,-51,75,-54,66,-55,62,-56,57,-63,52,-72,46,-83,45,-84,42,-94,45,-99,40,-99,29,-100,18,-99,6,-94,-1,-89,-11,-85,-20,-82,-28,-86,-39,-85,-48,-84,-60,-77,-68,-72,-78,-61,-80],[22,-66,31,-65,38,-58,43,-50,43,-40,42,-32,51,-30,55,-24,64,-20,67,-13,75,-7,82,-1,86,6,92,12,99,18,100,25,91,26,82,24,72,22,65,28,56,27,47,30,38,32,29,33,24,41,15,39,5,38,-4,36,-11,29,-19,25,-28,28,-33,36,-35,44,-37,49,-45,50,-54,48,-64,50,-68,57,-71,66,-74,65,-78,57,-85,51,-91,43,-92,36,-96,28,-97,19,-100,11,-94,5,-90,-4,-85,-11,-76,-13,-68,-17,-62,-14,-54,-18,-44,-20,-35,-21,-29,-28,-30,-35,-20,-36,-11,-38,-3,-41,4,-48,10,-54,14,-62],[13,-100,23,-93,31,-83,39,-76,50,-79,56,-68,69,-63,80,-56,92,-55,100,-48,94,-34,94,-20,82,-15,75,-5,70,8,72,8,81,13,82,24,82,36,84,45,85,57,93,63,84,73,73,82,59,80,48,77,35,72,24,82,23,97,13,100,1,96,-11,90,-22,92,-36,90,-48,84,-55,76,-48,64,-46,49,-46,40,-42,28,-36,38,-43,25,-44,16,-52,6,-59,-6,-55,-12,-65,-17,-75,-21,-88,-26,-100,-31,-95,-36,-100,-43,-86,-46,-72,-46,-60,-44,-48,-45,-52,-58,-52,-68,-42,-62,-27,-60,-25,-66,-13,-73,-2,-82,0,-96],[11,-100,19,-97,26,-91,23,-82,22,-77,20,-68,27,-61,32,-53,27,-44,26,-35,30,-26,33,-16,30,-9,29,-1,33,7,37,15,33,24,39,32,45,40,43,49,37,58,31,66,25,74,19,82,12,89,3,91,1,91,-4,93,-13,97,-21,100,-25,100,-29,98,-30,92,-37,88,-40,80,-39,70,-40,62,-41,52,-41,43,-38,35,-32,31,-27,24,-21,16,-15,8,-8,2,-7,-5,-11,-14,-17,-16,-21,-26,-19,-35,-21,-45,-22,-52,-23,-61,-29,-68,-38,-73,-45,-80,-42,-85,-35,-81,-29,-74,-20,-76,-11,-72,-4,-78,-2,-88,2,-97],[-9,-100,-2,-92,11,-89,15,-84,16,-76,20,-67,11,-71,0,-65,-5,-60,-4,-51,-3,-38,7,-29,18,-21,22,-8,29,3,40,12,53,14,56,20,63,28,76,34,87,41,96,51,92,59,84,50,72,46,66,58,72,68,75,80,66,87,60,98,51,100,55,88,58,78,54,65,47,56,40,47,30,44,24,37,15,29,4,25,-6,16,-15,6,-23,0,-32,-9,-36,-21,-42,-33,-53,-39,-66,-39,-75,-29,-81,-32,-89,-37,-91,-47,-96,-57,-90,-65,-91,-75,-78,-75,-70,-85,-63,-79,-58,-77,-52,-87,-42,-84,-39,-90,-33,-96,-22,-98],[-9,-100,0,-95,11,-94,11,-85,18,-79,28,-76,19,-70,11,-67,6,-58,-1,-49,-1,-38,7,-30,9,-23,17,-14,26,-6,33,1,40,10,43,21,45,30,47,41,45,48,43,55,39,63,29,69,19,75,13,75,8,77,8,82,8,82,3,84,4,86,-4,93,-13,100,-14,91,-10,81,-18,75,-11,68,0,68,2,65,4,57,12,53,22,49,22,37,20,26,22,15,20,6,19,-2,10,-8,5,-18,-3,-26,-10,-35,-18,-41,-24,-48,-16,-51,-15,-59,-18,-65,-28,-65,-38,-70,-40,-80,-47,-85,-43,-92,-34,-92,-26,-91,-18,-94],[-15,-69,-5,-63,5,-59,7,-51,11,-41,22,-40,32,-38,37,-28,42,-17,51,-10,60,-2,70,3,80,10,90,14,100,20,98,30,87,27,78,32,72,41,67,51,57,56,50,62,41,69,32,65,23,61,22,49,16,43,7,38,-3,31,-11,24,-22,22,-32,18,-42,14,-52,17,-63,19,-70,28,-81,30,-82,18,-82,6,-85,-4,-92,-9,-88,-12,-94,-18,-97,-21,-96,-32,-90,-33,-80,-31,-72,-33,-74,-42,-80,-52,-89,-57,-97,-50,-97,-42,-100,-52,-90,-59,-79,-61,-68,-55,-62,-45,-52,-42,-40,-42,-37,-49,-31,-58,-23,-64,-18,-63],[33,-100,38,-96,42,-88,45,-80,47,-72,48,-63,51,-55,50,-47,45,-46,40,-50,41,-41,42,-33,38,-26,37,-18,36,-9,33,-1,30,7,28,15,25,23,23,32,20,40,17,48,15,56,13,65,10,73,7,81,4,89,-2,94,-11,96,-18,100,-26,99,-34,96,-40,90,-44,83,-45,74,-45,66,-49,59,-51,50,-48,42,-44,35,-40,28,-36,20,-34,12,-37,4,-38,-4,-40,-13,-41,-21,-36,-28,-34,-36,-28,-40,-21,-42,-14,-45,-7,-44,-5,-50,2,-54,3,-55,8,-62,11,-60,14,-64,16,-71,17,-78,23,-80,28,-86,28,-94],[57,-79,61,-73,61,-62,61,-52,70,-46,76,-37,77,-28,79,-19,76,-10,65,-10,59,-1,68,4,77,9,84,18,91,25,95,35,100,45,92,52,84,60,77,68,69,76,59,74,48,77,39,79,31,77,21,79,14,77,6,70,-1,62,-10,65,-20,63,-30,64,-37,57,-45,49,-48,39,-58,34,-62,25,-68,17,-78,12,-82,3,-90,-4,-100,-8,-99,-16,-93,-23,-90,-34,-85,-43,-75,-45,-68,-40,-60,-32,-51,-30,-40,-31,-32,-27,-21,-26,-14,-31,-4,-35,3,-42,12,-38,21,-34,30,-38,38,-46,45,-54,47,-63,44,-73,51,-75],[-82,-80,-71,-79,-61,-78,-49,-78,-38,-77,-26,-74,-15,-76,-4,-74,7,-73,18,-74,23,-67,33,-64,43,-61,54,-59,63,-61,70,-54,80,-52,90,-53,100,-51,98,-42,89,-36,79,-29,68,-26,59,-20,55,-13,49,-4,42,6,44,17,48,25,39,32,35,43,29,48,20,54,14,64,4,65,-7,66,-19,66,-28,71,-38,75,-46,80,-53,72,-54,62,-61,59,-69,56,-74,48,-68,39,-70,32,-68,22,-70,13,-72,4,-64,-2,-63,-11,-64,-22,-57,-31,-57,-37,-64,-43,-74,-41,-85,-41,-89,-46,-96,-47,-95,-55,-97,-61,-100,-70,-89,-73],[87,-91,90,-82,95,-69,100,-56,99,-43,93,-31,87,-21,81,-10,83,4,77,17,75,31,77,41,70,53,61,57,65,44,58,47,53,50,47,61,42,58,36,58,27,65,13,66,10,62,7,56,2,66,1,74,-7,84,-17,91,-25,80,-20,68,-31,63,-44,65,-56,70,-69,74,-79,78,-87,79,-100,79,-100,71,-88,65,-77,56,-68,46,-55,45,-41,44,-28,40,-18,45,-8,38,-4,26,4,14,7,1,13,3,9,14,20,11,33,5,42,-6,52,-15,57,-28,62,-40,65,-54,63,-62,64,-75,70,-86,77,-79,87,-83,79,-87],[32,-100,39,-94,44,-85,47,-75,47,-64,50,-54,57,-46,46,-45,36,-46,28,-40,35,-31,44,-25,50,-16,55,-7,50,2,45,11,40,20,39,27,39,38,41,48,47,57,50,65,57,73,65,80,66,91,65,100,55,95,45,94,36,92,25,92,15,90,4,90,-6,90,-17,89,-26,92,-37,92,-45,87,-42,76,-47,67,-46,62,-50,60,-59,57,-63,49,-66,46,-62,36,-59,26,-51,18,-44,10,-35,9,-27,8,-21,17,-14,10,-10,2,-5,-7,-1,-18,6,-24,9,-34,15,-42,19,-52,23,-62,32,-68,38,-75,38,-86,31,-92],[56,-85,68,-84,74,-77,74,-72,65,-70,71,-61,76,-54,84,-45,81,-36,90,-28,100,-20,96,-14,84,-17,79,-12,73,-1,73,12,69,21,59,27,55,32,51,39,53,47,49,55,46,62,43,72,33,79,22,85,15,81,11,73,5,70,-5,70,-13,66,-20,68,-32,70,-41,72,-44,62,-56,64,-64,64,-73,61,-76,48,-78,37,-81,25,-92,20,-96,12,-95,1,-100,-10,-97,-22,-95,-30,-86,-38,-83,-28,-74,-19,-63,-16,-50,-18,-39,-20,-31,-28,-18,-28,-8,-23,3,-26,15,-28,18,-39,26,-48,28,-58,34,-66,35,-78,44,-84],[13,-100,17,-90,23,-82,27,-72,32,-62,40,-55,50,-50,55,-41,63,-38,63,-27,69,-18,79,-15,89,-12,95,-5,90,-1,82,5,72,10,65,18,57,24,49,30,46,41,38,49,29,53,24,62,20,72,10,76,0,77,-10,73,-20,69,-30,66,-37,73,-41,83,-49,90,-57,97,-66,100,-77,100,-82,92,-78,83,-81,72,-86,62,-94,55,-95,44,-95,33,-95,23,-95,12,-95,1,-91,-7,-80,-7,-74,-12,-74,-23,-74,-34,-74,-45,-74,-56,-74,-67,-74,-78,-74,-88,-63,-90,-52,-91,-41,-93,-31,-95,-23,-89,-16,-89,-7,-95,3,-98],[-53,-100,-45,-100,-41,-92,-38,-83,-29,-81,-19,-80,-10,-74,-1,-69,8,-64,18,-63,28,-62,37,-65,44,-72,54,-76,62,-73,72,-71,78,-70,72,-61,66,-53,61,-45,62,-35,62,-24,62,-14,62,-4,62,7,62,17,63,27,70,35,71,43,62,47,59,54,50,58,46,66,41,75,38,85,33,94,27,100,18,94,10,88,2,82,-5,75,-6,66,-15,61,-24,56,-33,51,-42,46,-51,41,-60,36,-69,31,-78,27,-78,17,-78,7,-74,-3,-68,-11,-61,-17,-57,-26,-58,-36,-61,-46,-66,-54,-68,-63,-74,-70,-75,-78,-68,-86,-60,-93]]; })();

// ==================== src/scripts/radio/audio.js ==================================
// Radio's sound plumbing: silences GeoGuessr's own music and sounds while radio mode is on,
// routes a station through an analyser so its loudness and bass can be read, and keeps the
// recent readings that tell music from talk in streamer mode.
(() => {
  const ggs = globalThis.__ggs;

  // ---- silence GeoGuessr's own music and sounds while radio mode is on ----
  // Wrapped at document_start so every AudioContext and media element the page makes is
  // seen. While `muting`, contexts are suspended and other <audio>/<video> elements muted.
  // Only what radio itself suspended or muted is restored afterwards, and everything is held
  // weakly so the page's contexts and elements can still be garbage collected.
  const RealAudioContext = window.AudioContext;
  const contexts = weakList();
  const ours = new WeakSet(); // radio's own, and other OGGS scripts' (see exempt)
  const suspendedByUs = new WeakSet(); // contexts to resume when radio stops
  let mutedByUs = weakList(); // media elements to unmute when radio stops
  let howlerByUs = false;
  let muting = false;
  const realSuspend = (RealAudioContext ?? window.webkitAudioContext)?.prototype.suspend;
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const Orig = window[name];
    if (!Orig) continue;
    window[name] = class extends Orig {
      constructor(...args) {
        super(...args);
        contexts.add(this);
        if (muting) hush(this);
      }
    };
    const { resume, suspend } = Orig.prototype;
    // While muting, the page's resume is held back and done when radio stops instead.
    Orig.prototype.resume = function (...args) {
      if (!muting || ours.has(this)) return resume.apply(this, args);
      suspendedByUs.add(this);
      return Promise.resolve();
    };
    // A suspend the page asks for itself stays suspended after radio stops.
    Orig.prototype.suspend = function (...args) {
      suspendedByUs.delete(this);
      return suspend.apply(this, args);
    };
  }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (muting && !ours.has(this)) muteElement(this);
    return play.apply(this, args);
  };

  function hush(ctx) {
    if (ours.has(ctx) || ctx.state === 'closed') return;
    suspendedByUs.add(ctx);
    realSuspend.call(ctx).catch(() => {});
  }
  function muteElement(m) {
    if (m.muted) return;
    m.muted = true;
    mutedByUs.add(m);
  }
  function muteGame(on) {
    muting = on;
    if (on) muteAll();
    else unmuteAll();
  }
  function muteAll() {
    for (const c of contexts) if (c.state === 'running') hush(c);
    for (const m of document.querySelectorAll('audio, video')) if (!ours.has(m)) muteElement(m);
    howlerByUs = !!window.Howler && !window.Howler._muted;
    if (howlerByUs) window.Howler.mute?.(true);
  }
  function unmuteAll() {
    for (const c of contexts) if (suspendedByUs.has(c)) restore(c);
    for (const m of mutedByUs) m.muted = false;
    mutedByUs = weakList();
    if (howlerByUs) window.Howler?.mute?.(false);
    howlerByUs = false;
  }
  function restore(ctx) {
    suspendedByUs.delete(ctx);
    if (ctx.state !== 'closed') ctx.resume().catch(() => {});
  }
  // Another OGGS script's context (Speech jammer, Scream to look): never silenced by radio.
  function exempt(ctx) {
    ours.add(ctx);
    if (suspendedByUs.has(ctx)) restore(ctx);
  }

  // A set that doesn't keep its members alive; iterating skips (and forgets) collected ones.
  function weakList() {
    const refs = new Set();
    return {
      add: o => refs.add(new WeakRef(o)),
      *[Symbol.iterator]() {
        for (const r of refs) {
          const o = r.deref();
          if (o) yield o;
          else refs.delete(r);
        }
      },
    };
  }

  // ---- our own output: the station's <audio>, through an analyser and a gain ----
  // The AudioContext is the real constructor, so muteGame leaves it alone, and is made only
  // after a click or key press (Chrome's rule).
  function output() {
    let ctx = null;
    let analyser = null;
    let gain = null;
    let td = null;
    let fd = null;
    function ensure() {
      if (ctx || !RealAudioContext || navigator.userActivation?.hasBeenActive === false) return;
      ctx = new RealAudioContext();
      ours.add(ctx);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      td = new Uint8Array(analyser.fftSize);
      fd = new Float32Array(analyser.frequencyBinCount);
      gain = ctx.createGain();
      analyser.connect(gain);
      gain.connect(ctx.destination);
    }
    return {
      // An <audio> element of ours, marked so muteGame leaves it alone.
      element(volume) {
        const a = new Audio();
        ours.add(a);
        a.volume = volume;
        return a;
      },
      // Routes `a` through the analyser so its sound can be read (needs CORS). Null when
      // there's no context yet.
      connect(a) {
        ensure();
        if (!ctx) return null;
        a.crossOrigin = 'anonymous';
        const node = ctx.createMediaElementSource(a);
        node.connect(analyser);
        return node;
      },
      silent(on) {
        if (!gain) return;
        gain.gain.cancelScheduledValues(0);
        gain.gain.value = on ? 0 : 1;
      },
      fadeIn() {
        gain?.gain.setTargetAtTime(1, ctx.currentTime, 0.08);
      },
      resume: () => ctx?.resume(),
      close: () => ctx?.close().catch(() => {}),
      // loudness, 0..1-ish
      rms() {
        analyser.getByteTimeDomainData(td);
        let sum = 0;
        for (const v of td) sum += (v - 128) ** 2;
        return Math.sqrt(sum / td.length) / 128;
      },
      // [energy below 90 Hz, energy up to 10 kHz]
      bass() {
        analyser.getFloatFrequencyData(fd);
        const hz = ctx.sampleRate / analyser.fftSize;
        let low = 0;
        let all = 0;
        for (let i = 1; i * hz < 10000; i++) {
          const p = 10 ** (fd[i] / 10);
          all += p;
          if (i * hz < 90) low += p;
        }
        return [low, all];
      },
    };
  }

  // ---- streamer mode: skip music ----
  // Music puts far more of its energy below 90 Hz than speech does. A new station is
  // listened to silently for PRE_MS first, then the last BASS_MS are checked every 250 ms.
  const PRE_MS = 3000;
  const BASS_MS = 7000;
  const BASS_EVERY_MS = 250;
  const BASS_SHARE = 0.2;
  function musicCheck() {
    let recent = [];
    let lastCheck = 0;
    return {
      reset() {
        recent = [];
        lastCheck = 0;
      },
      span(now) {
        return recent.length ? now - recent[0][0] : 0;
      },
      // per frame: loudness, energy below 90 Hz, energy up to 10 kHz
      push(rms, low, all, now) {
        recent.push([now, rms, low, all]);
        while (now - recent[0][0] > BASS_MS) recent.shift();
      },
      music(now, ms) {
        if (this.span(now) < ms * 0.95) return false;
        let r = 0;
        let l = 0;
        let a = 0;
        let k = 0;
        for (const f of recent) {
          if (now - f[0] > ms) continue;
          r += f[1];
          l += f[2];
          a += f[3];
          k++;
        }
        return k > 0 && r / k >= 0.005 && a > 0 && l / a > BASS_SHARE;
      },
      // One frame's reading. 'music' if it's music; 'talk' once the silent pre-listen found
      // none; otherwise null (not sure yet, or not time to check again).
      hear(rms, [low, all], now, preListen) {
        this.push(rms, low, all, now);
        return preListen ? this.afterPreListen(now) : this.whilePlaying(now);
      },
      afterPreListen(now) {
        if (this.span(now) < PRE_MS * 0.95) return null;
        return this.music(now, PRE_MS) ? 'music' : 'talk';
      },
      whilePlaying(now) {
        if (now - lastCheck < BASS_EVERY_MS) return null;
        lastCheck = now;
        return this.music(now, BASS_MS) ? 'music' : null;
      },
    };
  }

  ggs.radio ??= {};
  Object.assign(ggs.radio, { muteGame, output, musicCheck, exempt });
})();

// ==================== src/scripts/radio/stations.js ===============================
// Radio's station search: live stations near the round's location from Radio Browser
// (radio-browser.info), which is sent the round's coordinates. In streamer mode only talk
// stations, by Radio Browser's tags. Also the line naming a station once the guess is in.
(() => {
  const ggs = globalThis.__ggs;

  const API = 'https://de1.api.radio-browser.info/json/stations/search';
  const RADII_KM = [50, 250, 1000, 3000]; // widen until there are a few stations

  // Stream networks that insert ads into the audio itself; tried last.
  const AD_STREAMS = /zeno\.fm|zenomedia|adswizz|streamtheworld\.com|tritondigital|[?&]aw_0_/i;

  const TALK_TAGS = new RegExp(
    '\\b(news|talk|sports?|speech|information|info|noticias|nachrichten|actualit|' +
      'informa|notizie|public radio|comedy|debate|politics)',
    'i',
  );
  const MUSIC_TAGS = new RegExp(
    '\\b(music|musica|música|musik|musique|hits?|pop|rock|dance|jazz|classical|' +
      'country|oldies|top ?40|chart|r&b|hip ?hop|electronic|house|latin|reggae|metal|disco|[5-9]0s|schlager|' +
      'soul|funk|blues|folk|indie|christian|gospel)\\b',
    'i',
  );
  const isTalk = s => TALK_TAGS.test(s.tags) && !MUSIC_TAGS.test(s.tags);

  async function search(params) {
    const q = new URLSearchParams({
      is_https: 'true',
      hidebroken: 'true',
      order: 'clickcount',
      reverse: 'true',
      ...params,
    });
    const r = await fetch(`${API}?${q}`);
    if (!r.ok) throw new Error(`Radio Browser: HTTP ${r.status}`);
    // http streams are blocked on an https page; HLS needs a library
    return (await r.json()).filter(s => s.url_resolved?.startsWith('https://') && !s.hls);
  }
  const near = (lat, lng, dist, limit) =>
    search({ geo_lat: lat, geo_long: lng, geo_distance: dist * 1000, limit });

  async function anyNear(lat, lng) {
    let list = [];
    for (const d of RADII_KM) {
      list = await near(lat, lng, d, 30);
      if (list.length >= 3) break;
    }
    return list;
  }

  // Talk stations are sparser: the round's country first, then nearby, then wider.
  async function talkNear(lat, lng) {
    const close = await near(lat, lng, 250, 300);
    const pool = close.length ? close : await near(lat, lng, 1000, 300);
    const dist = s => km({ lat, lng }, { lat: s.geo_lat, lng: s.geo_long });
    const cc = pool.filter(s => s.geo_lat != null).sort((a, b) => dist(a) - dist(b))[0]?.countrycode;
    const talkClose = close.filter(isTalk);
    const list = talkClose.filter(s => s.countrycode === cc);
    if (cc) list.push(...(await search({ countrycode: cc, limit: 300 })).filter(isTalk));
    list.push(...talkClose.filter(s => s.countrycode !== cc));
    for (const d of RADII_KM.slice(2)) {
      if (list.length >= 3) break;
      list.push(...(await near(lat, lng, d, 300)).filter(isTalk));
    }
    return list;
  }

  // one entry per station (many are listed once per bitrate)
  function onePerStation(list) {
    const seen = new Set();
    return list.filter(s => {
      const k = s.name
        .split(/\s[|–-]\s|\(/)[0]
        .trim()
        .toLowerCase();
      return !seen.has(k) && seen.add(k);
    });
  }

  async function findStations(lat, lng, talkOnly) {
    const list = onePerStation(talkOnly ? await talkNear(lat, lng) : await anyNear(lat, lng));
    const ads = s => AD_STREAMS.test(s.url_resolved) || AD_STREAMS.test(s.url);
    // ad-free first, each half still in popularity order
    return [...list.filter(s => !ads(s)), ...list.filter(ads)];
  }

  const km = (a, b) => {
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLng = (b.lng - a.lng) * rad;
    const h =
      Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(h)));
  };
  const describe = (s, loc) => {
    const where = [s.state, s.country].filter(Boolean).join(', ');
    const dist =
      s.geo_lat != null && loc ? ` · ${km(loc, { lat: s.geo_lat, lng: s.geo_long })} km from the spot` : '';
    return where + dist;
  };

  ggs.radio ??= {};
  Object.assign(ggs.radio, { findStations, describe });
})();

// ==================== src/scripts/radio/visual.js =================================
// Radio's visual: a shape blending between random country outlines, rippling with the volume.
// The outlines (shapes.js) are chosen without the round's location, so they give nothing away.
// A circle while loading, an icon on play, pause or skip.
(() => {
  const ggs = globalThis.__ggs;

  const MORPH_MS = 3000;
  const SPIN_STEP = (Math.PI * 3) / 8; // turn per blend
  const ICON_POLYS = {
    play: [
      [
        [-0.4, -0.55],
        [0.55, 0],
        [-0.4, 0.55],
      ],
    ],
    pause: [
      [
        [-0.45, -0.55],
        [-0.13, -0.55],
        [-0.13, 0.55],
        [-0.45, 0.55],
      ],
      [
        [0.13, -0.55],
        [0.45, -0.55],
        [0.45, 0.55],
        [0.13, 0.55],
      ],
    ],
    skip: [
      [
        [-0.55, -0.5],
        [0.2, 0],
        [-0.55, 0.5],
      ],
      [
        [0.25, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [0.25, 0.5],
      ],
    ],
    back: [
      [
        [-0.5, -0.5],
        [-0.25, -0.5],
        [-0.25, 0.5],
        [-0.5, 0.5],
      ],
      [
        [0.55, -0.5],
        [0.55, 0.5],
        [-0.2, 0],
      ],
    ],
  };
  // echo rings round the shape: [how far out, opacity]
  const ECHOES = [
    [1, 0.14],
    [2, 0.07],
  ];

  // rounds a polygon's corners
  function soften(poly, r = 0.06) {
    const out = [];
    poly.forEach((p, i) => {
      const a = poly[(i + poly.length - 1) % poly.length];
      const b = poly[(i + 1) % poly.length];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
      const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const d = Math.min(r, la / 2.2, lb / 2.2);
      const st = [p[0] + ((a[0] - p[0]) * d) / la, p[1] + ((a[1] - p[1]) * d) / la];
      const en = [p[0] + ((b[0] - p[0]) * d) / lb, p[1] + ((b[1] - p[1]) * d) / lb];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const u = 1 - t;
        out.push([
          u * u * st[0] + 2 * u * t * p[0] + t * t * en[0],
          u * u * st[1] + 2 * u * t * p[1] + t * t * en[1],
        ]);
      }
    });
    return out;
  }
  // m points evenly spaced round a closed polygon
  function loop(poly, m) {
    const seg = poly.map((p, i) => {
      const q = poly[(i + 1) % poly.length];
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    const total = seg.reduce((a, v) => a + v, 0);
    const out = [];
    for (let j = 0, i = 0, acc = 0; j < m; j++) {
      const d = (j / m) * total;
      while (acc + seg[i] < d) acc += seg[i++];
      const t = (d - acc) / seg[i];
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      out.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    }
    return out;
  }
  // K points round a circle, with the same start (top) and winding as the outlines
  function circle(K) {
    const out = new Float32Array(2 * K);
    for (let i = 0; i < K; i++) {
      const a = -Math.PI / 2 + (i / K) * Math.PI * 2;
      out[2 * i] = Math.cos(a) * 0.8;
      out[2 * i + 1] = Math.sin(a) * 0.8;
    }
    return out;
  }
  function iconShapes(K) {
    const icons = {};
    for (const [name, polys] of Object.entries(ICON_POLYS)) {
      const pts = Float32Array.from(polys.flatMap(p => loop(soften(p), K / polys.length)));
      icons[name] = { parts: polys.length, pts };
    }
    return icons;
  }
  const wave = (i, K, t, ph) => {
    const th = (i / K) * Math.PI * 2;
    return (
      Math.sin(3 * th + t * 1.3 + ph) * 0.5 +
      Math.sin(7 * th - t * 2.1 + ph) * 0.3 +
      Math.sin(13 * th + t * 3.4 + ph * 2) * 0.2
    );
  };

  function blob(canvas) {
    const g = canvas.getContext('2d');
    const all = (ggs.radioShapes ?? []).map(a => Float32Array.from(a, v => v / 100));
    const n = all[0]?.length ?? 0;
    const K = n / 2;
    const round = circle(K);
    const base = new Float32Array(n);
    const shape = new Float32Array(n);
    const ring = new Float32Array(n);
    const icons = iconShapes(K);
    let flashName = null;
    let flashUntil = 0;
    let iconMix = 0;
    let iconTarget = null;
    let parts = 1;
    let partsAt = 0;
    const iconCur = new Float32Array(n); // the icon on show, easing from one icon to the next
    const pick = prev => {
      let s;
      do s = all[Math.floor(Math.random() * all.length)];
      while (all.length > 1 && s === prev);
      return s;
    };
    let from = pick();
    let to = pick(from);
    let since = performance.now();
    let load = 1;
    let level = 0;

    function trace(p, c, s, parts = 1) {
      g.beginPath();
      const per = K / parts;
      for (let q = 0; q < parts; q++) {
        const o = q * per;
        for (let i = 0; i <= per; i++) {
          const j = (o + (i % per)) * 2;
          const k = (o + ((i + 1) % per)) * 2;
          const mx = c + ((p[j] + p[k]) / 2) * s;
          const my = c + ((p[j + 1] + p[k + 1]) / 2) * s;
          if (i === 0) g.moveTo(mx, my);
          else g.quadraticCurveTo(c + p[j] * s, c + p[j + 1] * s, mx, my);
        }
        g.closePath();
      }
    }
    // outward normal at point i
    let nx = 0;
    let ny = 0;
    function normal(p, i) {
      const a = ((i + K - 2) % K) * 2;
      const b = ((i + 2) % K) * 2;
      const tx = p[b] - p[a];
      const ty = p[b + 1] - p[a + 1];
      const len = Math.hypot(tx, ty) || 1;
      nx = ty / len;
      ny = -tx / len;
    }
    // `out` is `p` pushed out along its normals by d(i)
    function push(out, p, d) {
      for (let i = 0; i < K; i++) {
        normal(p, i);
        const di = d(i);
        out[2 * i] = p[2 * i] + nx * di;
        out[2 * i + 1] = p[2 * i + 1] + ny * di;
      }
    }

    // keeps the canvas at its on-screen size in device pixels; returns that size
    function fit() {
      const dpr = devicePixelRatio || 1;
      const cw = canvas.clientWidth || 1;
      const W = Math.round(cw * dpr);
      if (canvas.width !== W || canvas.height !== W) canvas.width = canvas.height = W;
      return W;
    }
    // how far through the current blend, 0..1, moving on to a new outline at the end
    function progress(now) {
      const p = (now - since) / MORPH_MS;
      if (p < 1) return p;
      from = to;
      to = pick(from);
      since = now;
      return 0;
    }
    // base = the blend at p, slowly spinning, timed so each outline is north up when the blend
    // reaches it, then pulled towards the circle while loading
    function blend(p) {
      const m = p * p * (3 - 2 * p);
      const a0 = SPIN_STEP * p;
      const a1 = SPIN_STEP * (p - 1);
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      for (let i = 0; i < n; i += 2) {
        const x0 = from[i] * c0 - from[i + 1] * s0;
        const y0 = from[i] * s0 + from[i + 1] * c0;
        const x1 = to[i] * c1 - to[i + 1] * s1;
        const y1 = to[i] * s1 + to[i + 1] * c1;
        const x = x0 + (x1 - x0) * m;
        const y = y0 + (y1 - y0) * m;
        base[i] = x + (round[i] - x) * load;
        base[i + 1] = y + (round[i + 1] - y) * load;
      }
    }
    // icons ease in and out; returns how much of an icon is showing, 0..1
    function easeIcon(now, hold) {
      const want = hold ?? (now < flashUntil ? flashName : null);
      const target = icons[want];
      if (target) towards(target, want, now);
      else iconTarget = null;
      iconMix += ((target ? 1 : 0) - iconMix) * 0.18;
      if (iconMix > 0.001) for (let i = 0; i < n; i++) base[i] += (iconCur[i] - base[i]) * iconMix;
      parts = partsNow(target, now);
      return iconMix;
    }
    // an icon in two parts splits once it's mostly showing
    function partsNow(target, now) {
      if (iconMix <= 0.5) return 1;
      return target && now >= partsAt ? target.parts : parts;
    }
    function towards(target, want, now) {
      if (iconMix < 0.01) iconCur.set(base); // start from the shape as it is
      for (let i = 0; i < n; i++) iconCur[i] += (target.pts[i] - iconCur[i]) * 0.18;
      // split or join once it's partway there
      if (iconTarget !== want) {
        iconTarget = want;
        partsAt = now + 150;
      }
    }

    // echoes, pushed outward
    function echoes(c, s, t, amp, px, plain) {
      g.lineJoin = 'round';
      for (const [k, alpha] of ECHOES) {
        push(ring, shape, i => 0.06 * k + amp * k * (0.5 + 0.5 * wave(i, K, t, k * 2.3)));
        trace(ring, c, s, parts);
        g.strokeStyle = `rgba(255, 255, 255, ${alpha * (0.6 + level) * plain})`;
        g.lineWidth = 1.2 * px;
        g.stroke();
      }
    }
    function body(c, s, px) {
      trace(shape, c, s, parts);
      const fill = g.createRadialGradient(c, c - s * 0.3, s * 0.1, c, c, s * 1.1);
      fill.addColorStop(0, `rgba(254, 205, 25, ${0.1 + level * 0.25})`);
      fill.addColorStop(1, `rgba(120, 90, 230, ${0.08 + level * 0.15})`);
      g.fillStyle = fill;
      g.fill();
      g.shadowColor = 'rgba(254, 205, 25, .5)';
      g.shadowBlur = (4 + level * 18) * px;
      g.lineWidth = 2 * px;
      g.strokeStyle = 'rgba(255, 255, 255, .92)';
      g.stroke();
      g.shadowBlur = 0;
    }
    // three dots circling the shape while loading
    function loadingDots(c, s, t, px, plain) {
      for (let i = 0; i < 3; i++) {
        const a = t * 2.4 + (i * Math.PI * 2) / 3;
        g.fillStyle = `rgba(254, 205, 25, ${load * plain * (0.9 - i * 0.2)})`;
        g.beginPath();
        g.arc(c + Math.cos(a) * s * 1.02, c + Math.sin(a) * s * 1.02, (4 - i) * px, 0, Math.PI * 2);
        g.fill();
      }
    }

    // vol: 0..1 loudness; loading: finding/connecting; hold: an icon to keep showing
    function draw(now, { vol, loading, hold }) {
      const W = fit();
      const px = W / 300;
      const t = now / 1000;
      const c = W / 2;
      g.clearRect(0, 0, W, W);
      if (!n) return;

      const p = progress(now);
      load += ((loading ? 1 : 0) - load) * 0.05;
      level += (vol - level) * (vol > level ? 0.35 : 0.07);
      blend(p);
      const plain = 1 - easeIcon(now, hold); // icons stay crisp: no ripples or echoes

      const breathe = Math.sin(t * 3.1);
      const s = W * 0.34 * (1 + (level * 0.07 + load * 0.035 * breathe) * plain);
      const amp = (0.015 + level * 0.14 + load * 0.035 * (0.7 + 0.3 * breathe)) * plain;
      push(shape, base, i => amp * wave(i, K, t, 0));

      echoes(c, s, t, amp, px, plain);
      body(c, s, px);
      if (load * plain > 0.02) loadingDots(c, s, t, px, plain);
    }
    draw.flash = (name, ms) => {
      flashName = name;
      flashUntil = performance.now() + ms;
    };
    return draw;
  }

  ggs.radio ??= {};
  ggs.radio.blob = blob;
})();

// ==================== src/scripts/radio/ui.js =====================================
// Radio's player on the page: "stage" in Street View's place, or a "mini" bar top-left. Hides
// Street View, builds the player in a shadow root, wires its buttons and runs its animation.
(() => {
  const ggs = globalThis.__ggs;

  const PANO_SELECTORS = ['[class*="game_panorama"]', '[data-qa="panorama"]'];
  const hidePano = document.createElement('style');
  hidePano.textContent = `
    ${PANO_SELECTORS.join(', ')}, .widget-scene-canvas { visibility: hidden !important; }
    body { background: ${ggs.BLANK} !important; }`;
  function showPano(show) {
    if (show) hidePano.remove();
    else (document.head ?? document.documentElement).append(hidePano);
  }

  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M6 5l9 7-9 7zM16 5h2v14h-2z"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M18 5l-9 7 9 7zM6 5h2v14H6z"/></svg>',
    vol:
      '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/>' +
      '<path d="M16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  };
  const YELLOW = '#fecd19';
  const GREEN = '#6cb928';
  const CSS = `
    :host { all: initial; visibility: visible !important; color: #fff;
            font: 14px/1.3 neo-sans, var(--default-font, system-ui), system-ui, -apple-system, sans-serif; }
    :host([hidden]) { display: none !important; }
    * { box-sizing: border-box; }
    .label { font-size: 11px; font-weight: 700; font-style: italic; letter-spacing: .08em;
             text-transform: uppercase; color: rgba(255, 255, 255, .55); }
    .status { font-size: 13px; color: rgba(255, 255, 255, .85); font-variant-numeric: tabular-nums;
              min-height: 17px; }
    .controls { display: flex; align-items: center; gap: 6px; }
    button { all: unset; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%;
             cursor: pointer; color: #fff; }
    button:hover { background: rgba(255, 255, 255, .12); }
    button.play { background: ${GREEN}; box-shadow: inset 0 -3px 0 rgba(0, 0, 0, .2); }
    button.play:hover { background: #7fd13a; }
    svg { width: 18px; height: 18px; fill: currentColor; }
    .vol { display: flex; align-items: center; gap: 6px; margin-left: 4px; color: rgba(255, 255, 255, .6); }
    input[type=range] { width: 90px; accent-color: ${YELLOW}; }
    canvas { display: block; aspect-ratio: 1; cursor: pointer; }

    /* stage: fills the panorama's space, outline in the middle */
    :host(.stage) { position: absolute; inset: 0; background: ${ggs.BLANK}; }
    :host(.stage) .wrap { position: absolute; inset: 0; display: flex; flex-direction: column;
                          align-items: center; justify-content: center; gap: 10px; }
    :host(.stage) canvas { width: min(56vh, 48vw, 560px); }
    :host(.stage) .side { display: flex; flex-direction: column; align-items: center; gap: 10px; }
    :host(.stage) .info { text-align: center; }
    :host(.stage) .controls { padding: 6px 12px 6px 6px; border-radius: 999px;
                              background: rgba(16, 12, 48, .7); border: 1px solid rgba(255, 255, 255, .12); }
    :host(.stage) .extra { display: none; }

    /* mini: compact bar top-left */
    /* below GeoGuessr's logo */
    :host(.mini) { position: fixed; left: 16px; top: 84px; z-index: 2147483000; }
    :host(.mini) .wrap { display: grid; grid-template-columns: 64px 1fr; gap: 4px 10px; align-items: center;
                         width: 330px; padding: 8px 12px 8px 8px; border-radius: 14px;
                         background: linear-gradient(180deg, rgba(60, 48, 140, .85), rgba(22, 17, 62, .9));
                         border: 1px solid rgba(255, 255, 255, .14);
                         box-shadow: 0 10px 28px -12px rgba(0, 0, 0, .7); }
    :host(.mini) canvas { width: 64px; }
    :host(.mini) .side { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    :host(.mini) .status { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    :host(.mini) button { width: 28px; height: 28px; }
    :host(.mini) svg { width: 15px; height: 15px; }
    :host(.mini) input[type=range] { width: 70px; }
    :host(.mini) .extra { grid-column: 1 / -1; }
    .reveal:empty { display: none; }
    .reveal { padding: 8px 4px 2px; border-top: 1px solid rgba(255, 255, 255, .12); margin-top: 4px; }
    .reveal b { display: block; font-size: 15px; font-style: italic; }
    .reveal span { font-size: 12px; color: rgba(255, 255, 255, .65); }`;

  const label = streamerMode => (streamerMode ? 'Talk radio' : 'Live radio');

  // the player's shadow root contents
  const playerHtml = (streamerMode, volume) => `<style>${CSS}</style>
        <div class="wrap">
          <canvas></canvas>
          <div class="side">
            <div class="info">
              <div class="label">${label(streamerMode)}</div>
              <div class="status"></div>
            </div>
            <div class="controls">
              <button class="prev" title="Previous station">${ICON.prev}</button>
              <button class="play">${ICON.pause}</button>
              <button class="next" title="Next station">${ICON.next}</button>
              <label class="vol">${ICON.vol}<input type="range" min="0" max="1" step="0.02" value="${volume}"></label>
            </div>
          </div>
          <div class="extra"><div class="reveal"></div></div>
        </div>`;

  // The player, its buttons calling on.toggle, on.prev, on.next and on.volume(v). Each animation
  // frame on.frame(now) gives { playing, vol, loading, hold } (see visual.js for the last three).
  function player(streamerMode, volume, on) {
    const host = document.createElement('div');
    host.setAttribute('data-ggs-ui', 'radio');
    const root = host.attachShadow({ mode: 'open' });
    ggs.html(root, playerHtml(streamerMode, volume));
    const $ = sel => root.querySelector(sel);
    $('.play').onclick = on.toggle;
    $('canvas').onclick = on.toggle;
    $('.wrap').onclick = e => {
      if (e.target === e.currentTarget) on.toggle();
    };
    $('.prev').onclick = () => {
      draw.flash('back', 600);
      on.prev();
    };
    $('.next').onclick = () => {
      draw.flash('skip', 600);
      on.next();
    };
    $('input').oninput = e => on.volume(+e.target.value);
    const draw = ggs.radio.blob($('canvas'));

    let playing = null;
    let raf = 0;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      if (host.hidden) return;
      const look = on.frame(now);
      if (look.playing !== playing) {
        playing = look.playing;
        ggs.html($('.play'), playing ? ICON.pause : ICON.play);
      }
      draw(now, look);
    };
    raf = requestAnimationFrame(frame);

    return {
      flash: draw.flash,
      hide(hidden) {
        host.hidden = hidden;
      },
      status: () => $('.status').textContent,
      setStatus(text) {
        $('.status').textContent = text;
      },
      setLabel(streamerMode) {
        $('.label').textContent = label(streamerMode);
      },
      revealed: () => !!$('.reveal').innerHTML,
      reveal(html) {
        ggs.html($('.reveal'), html);
      },
      // on the panorama's spot during a round with Street View hidden, otherwise top-left
      place(inRound, showStreetView) {
        const pano =
          !showStreetView && inRound && PANO_SELECTORS.map(s => document.querySelector(s)).find(Boolean);
        if (pano?.parentElement) {
          if (host.previousElementSibling !== pano) pano.after(host);
          host.className = 'stage';
        } else {
          if (host.parentElement !== document.body) document.body.append(host);
          host.className = 'mini';
        }
      },
      remove() {
        cancelAnimationFrame(raf);
        host.remove();
      },
    };
  }

  ggs.radio ??= {};
  Object.assign(ggs.radio, { showPano, player });
})();

// ==================== src/scripts/radio/main.js ===================================
// Radio mode: Street View is hidden and a live station near the round's location plays
// instead (stations.js finds them). The audio streams from each station's own server. Nothing
// about the station shows until the guess is in. This file tunes, skips and drives the player.
(() => {
  const ggs = globalThis.__ggs;
  const R = ggs.radio;

  const START_MS = 8000; // a stream that hasn't started playing by now is skipped
  const STALL_MS = 8000; // so is one that has been buffering this long
  const CLICK_TO_START = 'Click anywhere to start the radio';
  const notActivated = () => navigator.userActivation?.hasBeenActive === false;

  function start(cfg) {
    R.showPano(cfg.showStreetView);
    R.muteGame(true);
    const out = R.output();
    let audio = null;
    let node = null;
    let tuning = false;
    let preListen = false;
    let allowMusic = false;
    const music = R.musicCheck();
    let volume = 0.6;
    let watchdog = 0;
    let stallTimer = 0;
    let waitingSince = 0;
    let blocked = false;
    let userPaused = false;
    let skipping = 0;
    let ui = null;
    let lastT = 0;
    let lastMove = 0;
    let live = false;
    let round = null;
    let loc = null;
    let stations = [];
    let idx = 0;
    let stopped = false;

    const setStatus = t => ui.setStatus(t);
    const stationLine = () => `Station ${idx + 1} of ${stations.length}`;
    const stopTimers = () => {
      clearTimeout(watchdog);
      clearTimeout(stallTimer);
    };

    // ---- the player ----
    function create() {
      ui = R.player(cfg.streamerMode, volume, {
        toggle: togglePlay,
        prev: () => tune(idx - 1),
        next: () => tune(idx + 1),
        volume(v) {
          volume = v;
          if (audio) audio.volume = volume;
        },
        frame,
      });
    }

    function togglePlay() {
      if (!audio) return;
      if (audio.paused) {
        userPaused = false;
        out.resume();
        audio.play().catch(() => {});
        ui.flash('play', 700);
      } else {
        userPaused = true;
        audio.pause();
      }
    }

    function frame(now) {
      const t = audio?.currentTime ?? 0;
      if (t !== lastT) {
        lastT = t;
        lastMove = now;
      }
      live = !!audio && !audio.paused && now - lastMove < 400; // sound is arriving
      const playing = !!audio && !audio.paused;
      const vol = loudness(now, t);
      showWaiting();
      return {
        playing,
        vol,
        loading: tuning || (!!waitingSince && !blocked) || preListen,
        hold: userPaused && audio?.paused ? 'pause' : null,
      };
    }

    // loudness: measured when the stream allows it (CORS), otherwise a made-up wobble
    function loudness(now, t) {
      if (node && live) {
        const rms = out.rms();
        if (cfg.streamerMode && !allowMusic && !skipping) listenForMusic(rms, now);
        return Math.min(1, rms * 4);
      }
      if (live) return 0.3 + 0.25 * Math.abs(Math.sin(t * 5.3) * Math.sin(t * 1.7 + 1));
      return 0;
    }

    function listenForMusic(rms, now) {
      const heard = music.hear(rms, out.bass(), now, preListen);
      if (heard === 'music') musicSkip();
      else if (heard === 'talk') unmute();
    }

    function showWaiting() {
      const wait = waitingSince && !blocked ? (Date.now() - waitingSince) / START_MS : 0;
      if (wait) {
        const left = Math.max(0, Math.ceil((START_MS / 1000) * (1 - wait)));
        setStatus(`${stationLine()} · waiting for audio ${left}s`);
      } else if (live && cfg.streamerMode && !skipping) {
        const text = stationLine() + musicNote();
        if (ui.status() !== text) setStatus(text);
      }
    }

    function musicNote() {
      if (allowMusic) return '';
      if (!node) return " · can't check this one for music";
      return preListen ? ' · checking for music…' : '';
    }

    // ---- the stream ----
    function drop() {
      if (!audio) return;
      const a = audio;
      audio = null;
      a.onerror = a.onplaying = a.onwaiting = a.onstalled = null;
      a.pause();
      a.removeAttribute('src');
      a.load();
      node?.disconnect();
      node = null;
    }

    // With CORS first (so the sound can be read); if the stream refuses, again without.
    function load(url, cors, startPaused = false) {
      drop();
      if (stopped) return;
      const a = out.element(volume);
      audio = a;
      node = cors ? out.connect(a) : null;
      const readable = !!node;
      preListen = readable && !!cfg.streamerMode && !allowMusic;
      out.silent(preListen);
      let failed = false;
      const fail = () => {
        if (failed || a !== audio) return;
        failed = true;
        // without CORS streamer mode can't check it, so prefer stations it can
        if (readable && cfg.streamerMode && !allowMusic && !startPaused && tryCheckable()) return;
        if (readable) load(url, false, startPaused);
        else skip('stream failed');
      };
      a.onerror = fail;
      a.onplaying = () => {
        stopTimers();
        waitingSince = 0;
        setStatus(stationLine());
      };
      a.onwaiting = a.onstalled = () => {
        clearTimeout(stallTimer);
        if (!a.paused && !waitingSince) waitingSince = Date.now();
        stallTimer = setTimeout(() => a === audio && !a.paused && skip('stopped'), STALL_MS);
      };
      a.src = url;
      if (startPaused) return;
      out.resume()?.catch(() => {});
      a.play().catch(err => {
        if (a !== audio) return;
        if (err.name !== 'NotAllowedError') return fail();
        // no click on the page yet: start on the first one
        blocked = true;
        clearTimeout(watchdog);
        setStatus(CLICK_TO_START);
      });
    }

    function tune(i, { paused = false } = {}) {
      if (stopped || !stations.length) return;
      idx = ((i % stations.length) + stations.length) % stations.length;
      resetStation(paused);
      if (cfg.streamerMode && !paused && notActivated()) {
        // the music check needs a click first, so wait rather than play unchecked
        blocked = true;
        waitingSince = 0;
        return setStatus(CLICK_TO_START);
      }
      const url = stations[idx].url_resolved;
      const cors = !setFor(uncheckableFor).has(stations[idx]);
      if (paused) {
        waitingSince = 0;
        load(url, cors, true);
        return setStatus('Only music stations nearby · press play to hear it anyway');
      }
      waitingSince = Date.now();
      watchdog = setTimeout(() => {
        if (!blocked && (!audio || audio.currentTime < 0.5)) skip('no audio');
      }, START_MS);
      load(url, cors);
    }
    function resetStation(paused) {
      music.reset();
      userPaused = paused;
      allowMusic = paused;
      clearTimeout(skipping);
      skipping = 0;
      ui.reveal('');
      stopTimers();
      blocked = false;
    }
    function unmute() {
      preListen = false;
      out.fadeIn();
    }

    // Music in streamer mode: skip to the next station not yet caught playing music. If all
    // have been, go back to the first one, paused.
    const flaggedFor = new WeakMap(); // station list -> stations caught playing music
    const uncheckableFor = new WeakMap(); // station list -> stations whose sound can't be read
    const setFor = map => {
      const set = map.get(stations) ?? new Set();
      map.set(stations, set);
      return set;
    };
    // Moves an uncheckable station to the back. False if no checkable one is left after it.
    function tryCheckable() {
      const st = stations[idx];
      const bad = setFor(uncheckableFor);
      const music = setFor(flaggedFor);
      bad.add(st);
      if (!stations.slice(idx + 1).some(s => !bad.has(s) && !music.has(s))) return false;
      stations.splice(idx, 1);
      stations.push(st);
      let j = idx;
      while (bad.has(stations[j]) || music.has(stations[j])) j++;
      tune(j);
      return true;
    }
    function musicSkip() {
      const flagged = setFor(flaggedFor);
      flagged.add(stations[idx]);
      audio?.pause();
      ui?.flash('skip', 900);
      setStatus('Music detected, skipping…');
      const next = nextUnflagged(flagged);
      skipping = setTimeout(() => {
        skipping = 0;
        if (next != null) return tune(next);
        tune(
          stations.findIndex(s => flagged.has(s)),
          { paused: true },
        );
      }, 600);
    }
    // the next station after this one not caught playing music, or null
    function nextUnflagged(flagged) {
      for (let k = 1; k < stations.length; k++) {
        const j = (idx + k) % stations.length;
        if (!flagged.has(stations[j])) return j;
      }
      return null;
    }
    function skip(why) {
      if (stations.length < 2) {
        waitingSince = 0;
        return setStatus(`Station ${why}`);
      }
      tune(idx + 1);
    }
    const unblock = () => {
      if (!blocked) return;
      out.resume()?.catch(() => {});
      tune(idx);
    };
    window.addEventListener('pointerdown', unblock, true);
    window.addEventListener('keydown', unblock, true);

    // ---- rounds ----
    async function newRound(key) {
      round = key;
      clearRound();
      const found = await ggs.game.roundLocation().catch(() => null);
      // A newer round took over during the wait (or radio was switched off), so this one's
      // results are dropped.
      if (stopped || round !== key) return;
      loc = found;
      if (!loc) {
        tuning = false;
        return setStatus(ggs.game.whyNoRound() || 'No location for this round');
      }
      const { list, failed } = await searchStations();
      if (stopped || round !== key) return;
      stations = list;
      tuning = false;
      playFound(failed);
    }
    function playFound(failed) {
      if (failed) {
        ggs.log('radio: station search failed', failed);
        return setStatus(`Station search failed (${failed.message})`);
      }
      if (!stations.length) return setStatus(noStations());
      tune(0);
    }
    function clearRound() {
      stations = [];
      loc = null;
      drop();
      stopTimers();
      waitingSince = 0;
      blocked = false;
      ui.reveal('');
      setStatus('Tuning…');
      tuning = true;
    }
    const searchStations = () =>
      R.findStations(loc.lat, loc.lng, !!cfg.streamerMode).then(
        list => ({ list }),
        failed => ({ list: [], failed }),
      );
    const noStations = () => (cfg.streamerMode ? 'No talk station found nearby' : 'No station found nearby');

    // Result screens: the guess is in, so name the station.
    function reveal() {
      const s = stations[idx];
      if (s && !ui.revealed()) {
        ui.reveal(`<b>${ggs.esc(s.name.trim())}</b><span>${ggs.esc(R.describe(s, loc))}</span>`);
      }
    }

    function leaveGame() {
      drop();
      stopTimers();
      clearTimeout(skipping);
      skipping = 0;
      stations = [];
      ui?.hide(true);
      round = null;
    }
    function showRound(inRound) {
      ui.hide(false);
      ui.place(inRound, cfg.showStreetView);
      const key = ggs.game.roundKey();
      if (inRound && key !== round) newRound(key);
      if (!inRound) reveal();
    }
    const tick = setInterval(() => {
      const inGame = !!ggs.game.context();
      const inRound = !!ggs.maps.guessMapElement();
      if (!inGame) return leaveGame();
      if (inRound && !ui) create();
      if (ui) showRound(inRound);
    }, 500);

    return {
      update(next) {
        if (!!next.showStreetView !== !!cfg.showStreetView) R.showPano(next.showStreetView);
        const retune = !!next.streamerMode !== !!cfg.streamerMode;
        cfg = next;
        ui?.setLabel(cfg.streamerMode);
        if (retune) round = null; // retune this round
      },
      stop() {
        stopped = true;
        round = null;
        clearInterval(tick);
        clearTimeout(skipping);
        window.removeEventListener('pointerdown', unblock, true);
        window.removeEventListener('keydown', unblock, true);
        stopTimers();
        drop();
        out.close();
        R.muteGame(false);
        ui?.remove();
        R.showPano(true);
      },
    };
  }

  ggs.scripts.radio = { start };
})();

// ==================== src/scripts/ghana-tape/meta.js ==============================
(() => {
  globalThis.__ggs.registry.push({
    id: 'ghana-tape',
    name: 'Ghana black tape',
    description: "Adds Ghana's black tape to new coverage.",
    keywords: ['snorkel', 'car tape', 'meta', 'africa'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // not just Gen 4 Ghana
      { key: 'everywhere', label: 'Add to all rounds', type: 'checkbox', default: false },
    ],
  });
})();

// ==================== src/scripts/ghana-tape/ghana.js =============================
// Ghana's outline (lng, lat), thinned from draw-guess's country data.
(() => {
  globalThis.__ggs.GHANA = [[-0.07,11.12],[0.01,11.02],[-0.06,10.8],[-0.09,10.67],[0.04,10.56],[0.15,10.46],[0.33,10.31],[0.38,10.27],[0.35,9.93],[0.34,9.8],[0.31,9.67],[0.27,9.67],[0.27,9.62],[0.33,9.59],[0.25,9.54],[0.23,9.46],[0.26,9.43],[0.37,9.49],[0.45,9.48],[0.53,9.36],[0.47,9.12],[0.49,8.89],[0.45,8.81],[0.38,8.72],[0.48,8.57],[0.69,8.36],[0.65,8.25],[0.58,8.15],[0.5,7.55],[0.51,7.43],[0.59,7.39],[0.62,7.23],[0.59,7.03],[0.54,6.98],[0.53,6.89],[0.55,6.8],[0.67,6.59],[0.71,6.55],[0.74,6.45],[0.91,6.33],[1.0,6.27],[1.08,6.17],[1.19,6.14],[1.11,6.05],[1.01,5.91],[0.75,5.76],[0.26,5.76],[-0.35,5.5],[-0.67,5.32],[-1.06,5.18],[-1.64,4.98],[-2.0,4.76],[-2.27,4.87],[-2.72,5.01],[-3.08,5.08],[-3.09,5.13],[-2.95,5.12],[-2.82,5.15],[-2.79,5.26],[-2.76,5.36],[-2.79,5.6],[-2.96,5.64],[-3.0,5.71],[-3.06,5.93],[-3.2,6.35],[-3.24,6.54],[-3.22,6.69],[-3.24,6.81],[-3.04,7.11],[-2.99,7.21],[-2.96,7.46],[-2.86,7.77],[-2.8,7.9],[-2.67,8.02],[-2.6,8.08],[-2.61,8.15],[-2.54,8.17],[-2.56,8.49],[-2.6,8.8],[-2.65,8.96],[-2.75,9.04],[-2.69,9.22],[-2.7,9.3],[-2.69,9.43],[-2.71,9.53],[-2.78,9.75],[-2.75,9.91],[-2.79,10.19],[-2.78,10.28],[-2.82,10.36],[-2.79,10.43],[-2.88,10.51],[-2.91,10.73],[-2.83,11.0],[-2.75,10.99],[-2.23,10.99],[-1.6,11.0],[-1.54,11.02],[-1.04,11.01],[-0.9,10.98],[-0.7,10.99],[-0.63,10.93],[-0.55,10.98],[-0.45,11.06],[-0.4,11.09],[-0.31,11.12],[-0.07,11.12]];
})();

// ==================== src/scripts/ghana-tape/main.js ==============================
// Ghana black tape: old (Gen 3) Ghana coverage has tape on the car's roof bar, Gen 4 doesn't.
// On Gen 4 panoramas in Ghana (tile width 16384) the tape is drawn on a canvas over Street
// View, projected so it turns and zooms with the view. With cfg.everywhere (Add to all
// rounds, and always in Chaos mode) it goes on every panorama, anywhere.
(() => {
  const ggs = globalThis.__ggs;

  // The car in its own frame: x right, y forward, z up, camera at the origin. Two roof
  // bars with four ends poking out from under the blurred car; tape on the front-left tip.
  const CAR = {
    bars: { ys: [-0.85, 0.85], inner: 0.85, outer: 1.35, w: 0.07, z: -1 },
    tape: { bar: 1, side: 1, len: 0.22, w: 0.085 },
  };
  const GEN4_WIDTH = 16384;
  const NEAR_DEG = 0.05; // ~5 km leeway at Ghana's coarse outline

  // pano -> container div (StreetViewPanorama has no getDiv()); weak, so old ones can go
  const panos = new WeakMap();
  let active = null;
  ggs.maps.hook('StreetViewPanorama', (p, args) => {
    if (!(args[0] instanceof HTMLElement)) return;
    panos.set(p, args[0]);
    active?.attach(p);
  });

  function nearEdge([x, y], poly) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      const dx = xj - xi;
      const dy = yj - yi;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / len2));
      if (Math.hypot(x - (xi + t * dx), y - (yi + t * dy)) < NEAR_DEG) return true;
    }
    return false;
  }
  function insidePolygon([x, y], poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const inGhana = pt => insidePolygon(pt, ggs.GHANA) || nearEdge(pt, ggs.GHANA);

  // { width, centerHeading } of a panorama, or null, from maps.js's shared lookup (which
  // tries again next time after a failure)
  const tiles = id =>
    ggs.maps
      .panoData(id)
      .then(data => ({ width: data.tiles.worldSize.width, centerHeading: data.tiles.centerHeading }))
      .catch(() => null);

  const rad = d => (d * Math.PI) / 180;
  function toCamera([x, y, z], pov) {
    const a = rad(pov.heading);
    const t = rad(pov.pitch);
    const cx = x * Math.cos(a) - y * Math.sin(a);
    const cy = z;
    const cz = x * Math.sin(a) + y * Math.cos(a);
    return [cx, cy * Math.cos(t) - cz * Math.sin(t), cy * Math.sin(t) + cz * Math.cos(t)];
  }
  // Projects a polygon onto the screen, clipping the part behind the camera.
  const NEAR = 0.05;
  function project(pts, pov, fov, w, h) {
    const cam = pts.map(p => toCamera(p, pov));
    const clipped = [];
    for (let i = 0; i < cam.length; i++) {
      const p = cam[i];
      const q = cam[(i + 1) % cam.length];
      const pin = p[2] > NEAR;
      const qin = q[2] > NEAR;
      if (pin) clipped.push(p);
      if (pin !== qin) {
        const k = (NEAR - p[2]) / (q[2] - p[2]);
        clipped.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, NEAR]);
      }
    }
    if (clipped.length < 3) return null;
    const f = w / 2 / Math.tan(rad(fov) / 2);
    return clipped.map(([x, y, z]) => [w / 2 + (f * x) / z, h / 2 - (f * y) / z]);
  }

  // Panoramas gone from the page and from maps.js's list (which keeps the newest few, as a new
  // one can be put on the page after it's made).
  function gone(list) {
    const kept = ggs.maps.panoramas();
    return list.filter(p => !panos.get(p)?.isConnected && !kept.includes(p));
  }
  // The canvas lines up with its panorama once that is on the page.
  function placeable(div) {
    if (div.isConnected && getComputedStyle(div).position === 'static') div.style.position = 'relative';
  }

  function start(cfg) {
    const attached = new Map(); // pano -> { canvas, listeners, resize, info }

    function draw(pano) {
      const st = attached.get(pano);
      if (!st) return;
      const { canvas } = st;
      const div = panos.get(pano);
      placeable(div);
      const w = div.clientWidth;
      const h = div.clientHeight;
      const dpr = devicePixelRatio || 1;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!st.info || !pano.getVisible()) return;

      const pov = pano.getPov();
      // centerHeading points at the back of the car
      const rel = { heading: pov.heading - st.info.centerHeading + 180, pitch: pov.pitch };
      const fov = Math.min(127, 180 / 2 ** (pano.getZoom() ?? 1));
      const P = pts => project(pts, rel, fov, w, h);
      const rect = (x0, x1, y0, y1, z) =>
        P([
          [x0, y0, z],
          [x1, y0, z],
          [x1, y1, z],
          [x0, y1, z],
        ]);
      const path = pts => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => {
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
      };
      // stroked in the same colour so neighbouring strips don't show a seam
      const fill = (pts, color) => {
        if (!pts) return;
        path(pts);
        ctx.fillStyle = ctx.strokeStyle = color;
        ctx.lineWidth = 0.8;
        ctx.fill();
        ctx.stroke();
      };
      const cap = (cx, cy, r, side, z) =>
        P(
          Array.from({ length: 9 }, (_, i) => {
            const a = (i / 8 - 0.5) * Math.PI;
            return [cx + side * r * Math.cos(a), cy + r * Math.sin(a), z];
          }),
        );
      // strips across a bar's width, lit from above
      const shade = (x0, x1, y, hw, z, colors) => {
        const n = colors.length;
        colors.forEach((c, i) => {
          fill(rect(x0, x1, y - hw + (2 * hw * i) / n, y - hw + (2 * hw * (i + 1)) / n, z), c);
        });
      };
      // fades the inner end of a bar into the blurred car
      const fade = (x0, x1, y, hw, z) => {
        const r = rect(x0, x1, y - hw, y + hw, z);
        const ends = P([
          [x0, y, z],
          [x1, y, z],
          [x1, y + 0.001, z],
        ]);
        if (!r || !ends || ends.length < 2) return;
        const g = ctx.createLinearGradient(ends[0][0], ends[0][1], ends[1][0], ends[1][1]);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        fill(r, g);
        ctx.restore();
      };

      const { bars, tape } = CAR;
      // black tape wrapped round the tip of a bar
      const drawTape = (x1, y, side) => {
        const tx0 = side * (bars.outer - tape.len);
        const tx1 = x1 + side * 0.015;
        const tw = tape.w;
        const black = ['#161616', '#2a2a2a', '#383838', '#2c2c2c', '#1b1b1b', '#111'];
        shade(tx0, tx1, y, tw, bars.z + 0.002, black);
        fill(cap(tx1, y, tw, side, bars.z + 0.002), '#1f1f1f');
        for (const k of [0.3, 0.62]) {
          const x = side * (bars.outer - tape.len * k);
          fill(rect(x, x + side * 0.006, y - tw, y + tw, bars.z + 0.003), 'rgba(255,255,255,.07)');
        }
      };
      const drawBarEnd = (y, side, taped) => {
        const x0 = side * bars.inner;
        const x1 = side * bars.outer;
        const hw = bars.w;
        if (!rect(x0, x1, y - hw, y + hw, bars.z)) return;

        ctx.save();
        ctx.filter = 'blur(3px)';
        const shadow = rect(x0, x1 + side * 0.03, y - hw * 0.6 + 0.05, y + hw * 1.4 + 0.05, bars.z - 0.01);
        fill(shadow, 'rgba(0,0,0,.28)');
        ctx.restore();

        const metal = ['#8e8f90', '#c9cacb', '#e9eaea', '#f4f4f4', '#dcdddd', '#b5b6b7', '#828384'];
        shade(x0, x1, y, hw, bars.z, metal);
        fill(rect(x0, x1, y - hw * 0.12, y + hw * 0.12, bars.z + 0.001), '#5a5b5c');
        fill(rect(x0, x1, y + hw * 0.12, y + hw * 0.2, bars.z + 0.001), 'rgba(255,255,255,.35)');
        fill(cap(x1, y, hw, side, bars.z), '#b9babb');
        fill(cap(x1, y, hw * 0.55, side, bars.z + 0.001), '#8a8b8c');
        if (taped) drawTape(x1, y, side);

        fade(x0, side * (bars.inner + (bars.outer - bars.inner) * 0.35), y, hw * 1.6, bars.z);
      };
      bars.ys.forEach((y, i) => {
        for (const side of [-1, 1]) drawBarEnd(y, side, i === tape.bar && side === tape.side);
      });
    }

    // the tape goes on Gen 4 panoramas in Ghana, or on every one with cfg.everywhere
    const wanted = (pos, id) => pos && id && (cfg.everywhere || inGhana([pos.lng(), pos.lat()]));
    const fits = t => t && (cfg.everywhere || t.width >= GEN4_WIDTH);

    async function refresh(pano) {
      const st = attached.get(pano);
      if (!st) return;
      st.info = null;
      const pos = pano.getPosition();
      const id = pano.getPano();
      if (wanted(pos, id)) {
        const t = await tiles(id);
        if (attached.get(pano) !== st || pano.getPano() !== id) return;
        if (fits(t)) st.info = t;
      }
      draw(pano);
    }

    // Panoramas that left the page let go of their canvas and listeners.
    function detach(pano, st) {
      for (const l of st.listeners) l.remove();
      st.resize.disconnect();
      st.canvas.remove();
      attached.delete(pano);
    }

    function attach(pano) {
      if (attached.has(pano)) return;
      for (const p of gone([...attached.keys()])) detach(p, attached.get(p));
      const div = panos.get(pano);
      const canvas = document.createElement('canvas');
      canvas.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1000';
      div.append(canvas);
      const redraw = () => {
        try {
          draw(pano);
        } catch (err) {
          ggs.log('ghana-tape draw failed', err);
        }
      };
      const st = { canvas, info: null, listeners: [] };
      attached.set(pano, st);
      const ev = window.google.maps.event;
      st.listeners = [
        ev.addListener(pano, 'pano_changed', () => refresh(pano)),
        ev.addListener(pano, 'position_changed', () => refresh(pano)),
        ev.addListener(pano, 'pov_changed', redraw),
        ev.addListener(pano, 'zoom_changed', redraw),
        ev.addListener(pano, 'visible_changed', redraw),
      ];
      st.resize = new ResizeObserver(redraw);
      st.resize.observe(div);
      refresh(pano);
    }

    active = { attach };
    for (const [p, el] of ggs.maps.panoramaEls()) if (el instanceof HTMLElement) attach(p);

    return {
      update(next) {
        const changed = !!next.everywhere !== !!cfg.everywhere;
        cfg = next;
        if (changed) for (const p of attached.keys()) refresh(p);
      },
      stop() {
        active = null;
        for (const [p, st] of attached) detach(p, st);
      },
    };
  }

  ggs.scripts['ghana-tape'] = { start };
})();

// ==================== src/scripts/lying-signs/meta.js =============================
(() => {
  globalThis.__ggs.registry.push({
    id: 'lying-signs',
    name: 'Lying signs',
    description: 'Rewrites the text on signs.',
    keywords: ['language', 'gibberish', 'fake text', 'scrambled', 'writing'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // index into WORDS in main.js; 0 picks one per panorama
      {
        key: 'script',
        label: 'Script to write in',
        type: 'select',
        default: 0,
        choices: [
          'Random',
          'Thai',
          'Georgian',
          'Korean',
          'Arabic',
          'Cyrillic',
          'Greek',
          'Hebrew',
          'Japanese',
          'Hindi',
          'Armenian',
          'English (wrong words)',
          'German',
          'Spanish',
          'French',
          'Minecraft',
        ].map((label, value) => ({ value, label })),
      },
    ],
  });
})();

// ==================== src/scripts/lying-signs/words.js ============================
// Lying signs: the words written on signs, one list per script (indexed by the "script"
// option), and Minecraft's enchanting-table letters. Shared as ggs.lyingSigns.words; this
// file also creates the ggs.lyingSigns namespace the other lying-signs files add to.
(() => {
  // biome-ignore format: word list
  const ENGLISH = [
    'JackSucksAtLife', 'JackSucksAtStuff', 'JackSucksAtGeography', 'Llama Crossing', 'JackSucksAtGuessing',
    'JackSucksAtClips', 'JackSucksAtPopUpPirate', 'JackSucksAtEspañol', 'JackApestaEnEspañol',
    'No Context JackSucksAtLife', 'Sock Outlet 42', 'ShopSmellsOfApricots', 'Apricot Outlet', 'qwerty',
    'Fudge', 'pretty decent kitchen', 'Geography Stuff', 'Jack & Oscar', 'Minecraft', 'Becky', 'Rick', 'Kai',
    'Kong', 'Flossy', 'Kazoo', 'Toothbrush', 'Spudger', 'Rhombus', 'Unicycle', 'Beanie', 'Lovely', 'Guinness',
    'Playbutton', 'Pie Shop', 'Tesla', 'Autopilot', 'Geography', 'Flag', 'Europe', 'Luxembourg', 'Seychelles',
    'Car Bar', 'Black tape', 'Vatican', 'Australia', 'Nottinghamshire', 'Welsh', 'Spanish', 'Español',
    'Reddit', 'Knick-Knacks', 'Doodle', 'Nelly', 'Jeremy', 'Vampire', 'Harmony Hollow', 'Minecraft Monday',
    'Piglin', 'Skyblock', 'Hacker Trolling', 'Misprint', 'Briefcase', 'Wigs', 'Recycling', 'Bush', 'Ukulele',
    'Weel', 'Toilet', 'Zigzag', 'Oscar', 'Zigzag Road', 'Oscar Was Here', 'Jack Was Here', 'Sucks At Life',
    'Sucks At Geography', 'Not Luxembourg', 'Definitely Kyrgyzstan', 'Probably Ohio', 'Bolivia?',
    'Wrong Country', 'Trust The Bollard', 'Follow The Tape', 'Guess Again', 'Plonk Here', '5000 Points',
    '4,999', 'Zero Points', 'Round 5', 'Gen 4', 'Trekker', 'Snow Cam', 'Rifts', 'Google Car',
    'Socks For Sale', 'Bingo', 'Big Bang', 'Nature Websites', 'Pop Up Pirate', 'Jacksucks Merch',
    'Silver Playbutton', 'Diamond Playbutton', 'Mossy Bench', 'Jaxsucksatlife', 'Sucks', 'Mossy', 'Apricots',
    'Toothbrush Factory', 'Kazoo Kid', 'Beanie Baby', 'Rhombus Road', 'Unicycle Lane', 'Spudger Street',
    'Flossy Avenue', 'Guinness Bar', 'Vampire Weekend', 'Piglin Bank', 'Skyblock Island',
    'Harmony Hollow Hotel', 'Misprint Museum', 'Briefcase Depot', 'Wig Emporium', 'Recycling Centre',
    'Bush Tucker', 'Weel Deel', 'Toilet Tour', 'Nelly The Elephant', 'Jeremy Fisher', "Becky's Lunch",
    'Kong King', 'Rick Roll', 'Kale Salad', 'Cheese', 'Left Only', 'Badger', 'Toast', 'No Parking', 'Sheep',
    'Bus Stop', 'Pancakes', 'Otter', 'Gravy', 'Wrong Way', 'Mild Peril', 'Beware Of Jack', 'Oscar Crossing',
    'Free Points', 'Actually Chile', 'Nice Try', 'Welcome To Wales',
  ];
  // Indexed by the "script" option; 0 is random (one script per panorama).
  // biome-ignore format: word lists
  const WORDS = [
    null,
    [
      'สวัสดี', 'ถนน', 'ตลาด', 'โรงเรียน', 'วัด', 'ร้านอาหาร', 'ทางออก', 'ระวัง', 'หยุด', 'กรุงเทพ',
      'เชียงใหม่', 'ภูเก็ต', 'ห้ามจอด', 'โรงแรม', 'ธนาคาร', 'สถานี', 'ตำรวจ', 'ยินดีต้อนรับ', 'ก๋วยเตี๋ยว',
      'ชายหาด', 'ขอนแก่น', 'พัทยา', 'อยุธยา', 'หาดใหญ่', 'นครราชสีมา', 'ซอย', 'ทางเข้า', 'ห้องน้ำ',
      'ร้านกาแฟ', 'ร้านขายยา', 'โรงพยาบาล', 'ตลาดน้ำ', 'ปั๊มน้ำมัน', 'มหาวิทยาลัย', 'สนามบิน', 'ท่าเรือ',
      'ลดความเร็ว', 'ทางม้าลาย', 'ห้ามเข้า', 'ส้มตำ', 'ผัดไทย', 'ข้าวมันไก่', 'ชาเย็น', 'เซเว่น', 'นวดแผนไทย',
      'ร้านซ่อมรถ', 'ร้านทอง', 'อู่รถ', 'บ้านพัก', 'ที่จอดรถ',
    ],
    [
      'გამარჯობა', 'ქუჩა', 'ბაზარი', 'სკოლა', 'თბილისი', 'გასასვლელი', 'ფრთხილად', 'გაჩერდი', 'ბათუმი',
      'ქუთაისი', 'სასტუმრო', 'ბანკი', 'აფთიაქი', 'პოლიცია', 'რესტორანი', 'ღვინო', 'ხაჭაპური', 'მოგესალმებით',
      'რუსთავი', 'გორი', 'ზუგდიდი', 'ფოთი', 'თელავი', 'მცხეთა', 'ბორჯომი', 'გუდაური', 'სვანეთი', 'კახეთი',
      'შესასვლელი', 'ტუალეტი', 'კაფე', 'საავადმყოფო', 'უნივერსიტეტი', 'აეროპორტი', 'სადგური', 'მეტრო',
      'ავტოსადგომი', 'გაჩერება', 'შეამცირე სიჩქარე', 'ხინკალი', 'ჩურჩხელა', 'ლობიანი', 'ჭაჭა', 'მაღაზია',
      'ბაზრობა', 'ეკლესია', 'მუზეუმი', 'თეატრი', 'სამრეცხაო',
    ],
    [
      '안녕하세요', '도로', '시장', '학교', '서울', '출구', '주의', '정지', '부산', '식당', '주차금지',
      '호텔', '은행', '약국', '경찰', '편의점', '지하철', '환영합니다', '김치', '노래방', '인천', '대구',
      '대전', '광주', '제주도', '수원', '울산', '강남', '홍대', '명동', '입구', '화장실', '카페', '병원',
      '대학교', '공항', '기차역', '버스정류장', '주차장', '서행', '횡단보도', '진입금지', '치킨', '삼겹살',
      '비빔밥', '떡볶이', '소주', '피시방', '찜질방', '세탁소', '미용실', '부동산', '치과', '교회', '박물관',
    ],
    [
      'مرحبا', 'شارع', 'سوق', 'مدرسة', 'مخرج', 'انتبه', 'قف', 'مطعم', 'القاهرة', 'دبي', 'فندق', 'بنك',
      'صيدلية', 'شرطة', 'ممنوع الوقوف', 'أهلا وسهلا', 'مسجد', 'محطة', 'الرياض', 'جدة', 'عمّان', 'بيروت',
      'الدوحة', 'مسقط', 'الرباط', 'تونس', 'بغداد', 'الإسكندرية', 'مدخل', 'حمام', 'مقهى', 'مستشفى', 'جامعة',
      'مطار', 'محطة القطار', 'موقف الباص', 'موقف سيارات', 'خفف السرعة', 'ممنوع الدخول', 'شاورما', 'فلافل',
      'كنافة', 'قهوة', 'بقالة', 'مخبز', 'جزار', 'كنيسة', 'متحف', 'مغسلة', 'صالون', 'عقارات', 'ميناء',
    ],
    [
      'привет', 'улица', 'рынок', 'школа', 'выход', 'осторожно', 'стоп', 'Москва', 'магазин', 'аптека',
      'банк', 'гостиница', 'полиция', 'вокзал', 'добро пожаловать', 'Новосибирск', 'шаурма',
      'парковка запрещена', 'Санкт-Петербург', 'Казань', 'Екатеринбург', 'Владивосток', 'Сочи', 'Омск',
      'Минск', 'Киев', 'Алматы', 'Бишкек', 'вход', 'туалет', 'кафе', 'больница', 'университет', 'аэропорт',
      'станция', 'остановка', 'парковка', 'въезд запрещён', 'пешеходный переход', 'продукты', 'пельмени',
      'борщ', 'блины', 'квас', 'пекарня', 'мясо', 'церковь', 'музей', 'театр', 'прачечная', 'парикмахерская',
      'шиномонтаж', 'автосервис', 'почта', 'дом культуры',
    ],
    [
      'Αθήνα', 'οδός', 'αγορά', 'σχολείο', 'έξοδος', 'προσοχή', 'στοπ', 'ταβέρνα', 'λιμάνι', 'ξενοδοχείο',
      'τράπεζα', 'φαρμακείο', 'αστυνομία', 'καλώς ήρθατε', 'Θεσσαλονίκη', 'σουβλάκι', 'παραλία', 'Πάτρα',
      'Ηράκλειο', 'Λάρισα', 'Βόλος', 'Ρόδος', 'Κέρκυρα', 'Χανιά', 'Σαντορίνη', 'Μύκονος', 'Λευκωσία',
      'είσοδος', 'τουαλέτα', 'καφενείο', 'νοσοκομείο', 'πανεπιστήμιο', 'αεροδρόμιο', 'σταθμός', 'στάση',
      'πάρκινγκ', 'απαγορεύεται η στάθμευση', 'γύρος', 'μουσακάς', 'φέτα', 'ούζο', 'φούρνος', 'κρεοπωλείο',
      'εκκλησία', 'μουσείο', 'θέατρο', 'περίπτερο', 'κομμωτήριο', 'βουλκανιζατέρ', 'ταχυδρομείο', 'πλατεία',
      'λεωφόρος',
    ],
    [
      'שלום', 'רחוב', 'שוק', 'בית ספר', 'יציאה', 'זהירות', 'עצור', 'מסעדה', 'תל אביב', 'ירושלים', 'מלון',
      'בנק', 'בית מרקחת', 'משטרה', 'ברוכים הבאים', 'חניה אסורה', 'פלאפל', 'תחנה', 'חיפה', 'באר שבע', 'אילת',
      'נתניה', 'הרצליה', 'צפת', 'טבריה', 'כניסה', 'שירותים', 'בית קפה', 'בית חולים', 'אוניברסיטה',
      'שדה תעופה', 'תחנת רכבת', 'תחנת אוטובוס', 'חניון', 'האט', 'מעבר חצייה', 'אין כניסה', 'שווארמה', 'חומוס',
      'סביח', 'מאפייה', 'מכולת', 'קצבייה', 'בית כנסת', 'מוזיאון', 'תיאטרון', 'מכבסה', 'מספרה', 'דואר',
      'שדרות', 'כיכר', 'גן ילדים', 'קופת חולים',
    ],
    [
      '東京', '駅', '市場', '学校', '出口', '注意', '止まれ', '食堂', '大阪', '銀行', '駐車禁止', 'ホテル',
      '薬局', '警察', 'ようこそ', 'ラーメン', '温泉', '京都', '北海道', 'コンビニ', '名古屋', '福岡', '札幌',
      '神戸', '横浜', '広島', '仙台', '沖縄', '奈良', '長崎', '入口', 'トイレ', '喫茶店', '病院', '大学',
      '空港', 'バス停', '駐車場', '徐行', '横断歩道', '進入禁止', '寿司', 'うどん', 'カレー', '焼肉',
      '居酒屋', 'パン屋', '肉屋', '神社', '寺', '博物館', '交番', '郵便局', '美容室', 'ガソリンスタンド',
      '自動販売機', '商店街', '一方通行', '踏切', '公園',
    ],
    [
      'नमस्ते', 'सड़क', 'बाज़ार', 'विद्यालय', 'निकास', 'सावधान', 'रुकिए', 'दिल्ली', 'होटल', 'मुंबई', 'बैंक',
      'दवाखाना', 'पुलिस', 'स्वागत है', 'पार्किंग नहीं', 'चाय', 'रेलवे स्टेशन', 'मंदिर', 'कोलकाता', 'चेन्नई',
      'बेंगलुरु', 'जयपुर', 'लखनऊ', 'वाराणसी', 'आगरा', 'पुणे', 'गोवा', 'काठमांडू', 'प्रवेश', 'शौचालय', 'ढाबा',
      'अस्पताल', 'विश्वविद्यालय', 'हवाई अड्डा', 'बस अड्डा', 'धीरे चलें', 'प्रवेश निषेध', 'समोसा', 'चाट',
      'बिरयानी', 'दाल', 'लस्सी', 'मिठाई', 'किराना', 'मस्जिद', 'गुरुद्वारा', 'संग्रहालय', 'डाकघर', 'नाई',
      'पंचर', 'साइकिल', 'रिक्शा', 'गली', 'चौक', 'नगर पालिका', 'जल',
    ],
    [
      'Երևան', 'փողոց', 'շուկա', 'դպրոց', 'ելք', 'զգույշ', 'կանգ', 'ռեստորան', 'հյուրանոց', 'բանկ',
      'դեղատուն', 'ոստիկանություն', 'բարի գալուստ', 'Գյումրի', 'լավաշ', 'կայարան', 'Վանաձոր', 'Դիլիջան',
      'Սևան', 'Գորիս', 'Ջերմուկ', 'Էջմիածին', 'Արարատ', 'մուտք', 'զուգարան', 'սրճարան', 'հիվանդանոց',
      'համալսարան', 'օդանավակայան', 'կանգառ', 'ավտոկայանատեղի', 'կայանելն արգելված է', 'խորոված', 'դոլմա',
      'թան', 'կոնյակ', 'հացատուն', 'մսավաճառ', 'եկեղեցի', 'թանգարան', 'թատրոն', 'փոստ', 'վարսավիրանոց',
      'անվադող', 'պողոտա', 'հրապարակ', 'դպրոց թիվ 5', 'մանկապարտեզ',
    ],
    ENGLISH,
    [
      'Ausfahrt', 'Bäckerei', 'Achtung', 'Bahnhof', 'Schule', 'Markt', 'Apotheke', 'Einbahnstraße', 'Halt',
      'Willkommen', 'Rathaus', 'Gasthaus', 'Metzgerei', 'Parkverbot', 'Polizei', 'Tankstelle', 'Biergarten',
      'Umleitung', 'Vorsicht', 'Schnitzel', 'Kindergarten', 'Wurst', 'Berlin', 'München', 'Hamburg', 'Köln',
      'Frankfurt', 'Stuttgart', 'Dresden', 'Leipzig', 'Nürnberg', 'Bremen', 'Wien', 'Zürich', 'Hauptstraße',
      'Bahnhofstraße', 'Kirchgasse', 'Am Markt', 'Dorfplatz', 'Einfahrt', 'Ausgang', 'Eingang', 'Toilette',
      'Krankenhaus', 'Universität', 'Flughafen', 'Haltestelle', 'Parkplatz', 'Fußgängerzone', 'Sackgasse',
      'Baustelle', 'Spielstraße', 'Anlieger frei', 'Zone 30', 'Feuerwehr', 'Sparkasse', 'Volksbank',
      'Friseur', 'Fahrschule', 'Imbiss', 'Döner', 'Currywurst', 'Brezel', 'Konditorei', 'Eisdiele',
      'Weinstube', 'Brauerei', 'Bierstube', 'Kirche', 'Friedhof', 'Museum', 'Schwimmbad', 'Sporthalle',
      'Gemeinde', 'Landkreis', 'Autobahn', 'Radweg', 'Wanderweg', 'Bushaltestelle', 'Zahnarzt', 'Reifen',
      'Autohaus', 'Werkstatt', 'Blumen', 'Getränkemarkt', 'Postfiliale', 'Bürgeramt', 'Freibad', 'Schloss',
      'Burg', 'Zum Hirschen', 'Zum Löwen', 'Gasthof Adler',
    ],
    [
      'Salida', 'Panadería', 'Cuidado', 'Escuela', 'Mercado', 'Farmacia', 'Playa', 'Alto', 'Calle',
      'Bienvenidos', 'Ayuntamiento', 'Carnicería', 'Prohibido aparcar', 'Policía', 'Gasolinera', 'Desvío',
      'Peligro', 'Churros', 'Cerveza', 'Iglesia', 'Estación', 'Madrid', 'Barcelona', 'Sevilla', 'Valencia',
      'Bilbao', 'Málaga', 'Granada', 'Zaragoza', 'Ciudad de México', 'Buenos Aires', 'Bogotá', 'Lima',
      'Santiago', 'Quito', 'La Paz', 'Montevideo', 'Calle Mayor', 'Avenida', 'Plaza', 'Paseo', 'Carretera',
      'Entrada', 'Baños', 'Bar', 'Cafetería', 'Hospital', 'Universidad', 'Aeropuerto', 'Parada',
      'Aparcamiento', 'Estacionamiento', 'Ceda el paso', 'Despacio', 'Obras', 'Zona escolar', 'Bomberos',
      'Banco', 'Caja', 'Peluquería', 'Autoescuela', 'Tapas', 'Paella', 'Tortilla', 'Jamón', 'Bodega',
      'Frutería', 'Pescadería', 'Ferretería', 'Papelería', 'Museo', 'Piscina', 'Polideportivo', 'Cementerio',
      'Correos', 'Taller', 'Neumáticos', 'Llantas', 'Farmacia de guardia', 'Se vende', 'Se alquila',
      'Abierto', 'Cerrado', 'Rebajas', 'Empanadas', 'Arepas', 'Tacos', 'Ceviche',
    ],
    [
      'Sortie', 'Boulangerie', 'Attention', 'École', 'Marché', 'Pharmacie', 'Gare', 'Arrêt', 'Rue',
      'Bienvenue', 'Mairie', 'Boucherie', 'Stationnement interdit', 'Police', 'Tabac', 'Déviation', 'Danger',
      'Croissant', 'Fromage', 'Église', 'Plage', 'Paris', 'Lyon', 'Marseille', 'Bordeaux', 'Toulouse',
      'Nantes', 'Lille', 'Strasbourg', 'Nice', 'Montpellier', 'Bruxelles', 'Genève', 'Montréal', 'Québec',
      'Dakar', 'Abidjan', 'Rue de la Gare', 'Grande Rue', 'Place de la Mairie', 'Avenue', 'Route de',
      'Chemin', 'Impasse', 'Entrée', 'Toilettes', 'Café', 'Brasserie', 'Hôpital', 'Université', 'Aéroport',
      'Parking', 'Cédez le passage', 'Ralentir', 'Travaux', 'Zone 30', 'Pompiers', 'Banque',
      'Crédit Agricole', 'Coiffeur', 'Auto-école', 'Pâtisserie', 'Charcuterie', 'Fromagerie', 'Poissonnerie',
      'Épicerie', 'Cave', 'Baguette', 'Crêperie', 'Pain', 'Vin', 'Musée', 'Piscine', 'Gymnase', 'Cimetière',
      'La Poste', 'Garage', 'Pneus', 'Fleuriste', 'Librairie', 'Presse', 'À vendre', 'À louer', 'Ouvert',
      'Fermé', 'Soldes', 'Salle des fêtes', 'Camping', 'Château', 'Abbaye', 'Office de tourisme',
    ],
    'galactic',
  ];
  const GALACTIC_INDEX = WORDS.length - 1;
  // Arabic and Hindi letters join, so on a vertical sign the word is turned, not stacked.
  const JOINED = new Set([4, 9]);

  // Minecraft's enchanting-table letters as strokes on a 10x10 grid (a single point is a dot).
  // biome-ignore format: glyph table
  const GALACTIC = [
    [[[1,3],[9,3]],[[1,3],[1,6]],[[9,3],[9,9]]],          // ᔑ
    [[[3,1],[3,9],[7,9],[7,6]]],                          // ʖ
    [[[8,2],[2,2],[2,9],[8,9]]],                          // ᓵ
    [[[2,8],[2,2],[8,2]],[[2,2],[8,8]]],                  // ↸
    [[[2,2],[8,2],[8,9]],[[2,5],[8,5]]],                  // ᒷ
    [[[2,3],[8,3]],[[2,7],[8,7]],[[5,5]]],                // ⎓
    [[[9,1],[9,9]],[[2,5],[9,5]]],                        // ⊣
    [[[2,3],[8,3]],[[5,3],[5,9]],[[5,1]]],                // ⍑
    [[[5,1],[5,4]],[[5,6],[5,9]]],                        // ╎
    [[[5,2]],[[5,5]],[[5,8]]],                            // ⋮
    [[[2,9],[2,2],[8,2]],[[5,2],[5,6]]],                  // ꖌ
    [[[2,1],[2,9],[8,9]],[[5,5],[8,5]]],                  // ꖎ
    [[[2,9],[2,2],[8,2],[8,5]]],                          // ᒲ
    [[[2,2],[2,6]],[[8,1],[8,9],[5,9]]],                  // リ
    [[[2,2],[8,2]],[[6,2],[6,9],[3,9]]],                  // 𝙹
    [[[3,1],[3,6]],[[3,9]],[[7,1]],[[7,4],[7,9]]],        // !¡
    [[[2,2],[8,2],[8,9]],[[2,6],[8,6]]],                  // ᑑ
    [[[3,3]],[[7,3]],[[3,7]],[[7,7]]],                    // ∷
    [[[2,2],[8,2],[8,5],[2,5],[2,9],[8,9]]],              // ᓭ
    [[[2,2],[8,2],[8,9]],[[5,9]]],                        // ℸ
    [[[3,1],[3,9]],[[7,1],[7,9]],[[5,3]],[[5,7]]],        // ⚍
    [[[2,9],[8,9]],[[5,9],[5,3]],[[5,1]]],                // ⍊
    [[[5,2]],[[2,8]],[[8,8]]],                            // ∴
    [[[3,1],[3,9]],[[7,1],[7,9]]],                        // ||
    [[[2,9],[2,2],[8,2],[8,9]]],                          // ⨅
  ];

  globalThis.__ggs.lyingSigns = { words: { WORDS, GALACTIC_INDEX, JOINED, GALACTIC } };
})();

// ==================== src/scripts/lying-signs/erase.js ============================
// Lying signs: finding the old text's strokes in a box and filling them in from the sign
// around them. Pure pixel work on ImageData arrays; shared on ggs.lyingSigns.
(() => {
  const ls = globalThis.__ggs.lyingSigns;
  // Boxes whose text differs from the sign by less than this (summed RGB) are ignored.
  const MIN_CONTRAST = 45;

  // Colours are counted in an 8-level colour cube: per cell a count and the summed r, g, b.
  const newCube = () => new Float64Array(512 * 4);
  function addToCube(cube, d, i) {
    const k = ((d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5)) * 4;
    cube[k]++;
    cube[k + 1] += d[i];
    cube[k + 2] += d[i + 1];
    cube[k + 3] += d[i + 2];
  }
  function commonest(cube) {
    let b = 0;
    for (let k = 4; k < cube.length; k += 4) if (cube[k] > cube[b]) b = k;
    return b;
  }

  // The old text inside `box` ([x0, y0, x1, y1]). The sign colour is the commonest one and
  // the strokes are what's far from it. Returns the strokes as a mask grown by `grow` px,
  // their colour, the rows they span and how grainy the sign is, or null if nothing stands out.
  function strokes(d, w, h, box, grow) {
    const sign = signColour(d, w, box);
    if (!sign) return null;
    const { bg } = sign;
    const dist = i => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
    const contrast = strokeContrast(d, w, box, dist, sign.n);
    if (contrast < MIN_CONTRAST) return null;
    const s = traceStrokes(d, w, h, box, dist, contrast);
    // text colour: the commonest stroke colour, so an outline or shading doesn't grey the fill
    const f = commonest(s.ink);
    if (!s.ink[f]) return null;
    return {
      mask: dilate(s.core, w, h, grow),
      fg: [1, 2, 3].map(j => Math.round(s.ink[f + j] / s.ink[f])),
      bg,
      contrast,
      top: s.top,
      bottom: s.bottom,
      grain: s.gn ? Math.min(6, (s.gsum / s.gn) * 0.5) : 0,
    };
  }
  // The commonest colour of the opaque pixels in the box, and how many there are.
  function signColour(d, w, [x0, y0, x1, y1]) {
    const bins = newCube();
    let n = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 200) continue;
        n++;
        addToCube(bins, d, i);
      }
    if (!n) return null;
    const b = commonest(bins);
    return { bg: [bins[b + 1] / bins[b], bins[b + 2] / bins[b], bins[b + 3] / bins[b]], n };
  }
  // Typical stroke pixel: the median of the eighth furthest from the sign colour.
  function strokeContrast(d, w, [x0, y0, x1, y1], dist, n) {
    const hist = new Uint32Array(766);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] >= 200) hist[dist(i) | 0]++;
      }
    for (let v = 765, c = 0; v >= 0; v--) {
      c += hist[v];
      if (c >= n / 16) return v;
    }
    return 765;
  }
  // Marks the stroke pixels (far from the sign colour), counts the colours of the clearest
  // ones, notes the rows with enough of them, and measures the sign's grain in between.
  function traceStrokes(d, w, h, box, dist, contrast) {
    const [x0, y0, x1, y1] = box;
    const s = {
      thr: Math.max(24, contrast * 0.45),
      strong: contrast * 0.8,
      core: new Uint8Array(w * h),
      ink: newCube(),
      top: h,
      bottom: -1,
      gsum: 0,
      gn: 0,
    };
    const rowMin = Math.max(2, (x1 - x0) * 0.03);
    for (let y = y0; y < y1; y++) {
      if (traceRow(d, w, y, x0, x1, dist, s) < rowMin) continue;
      if (y < s.top) s.top = y;
      s.bottom = y;
    }
    return s;
  }
  // One row of traceStrokes; returns how many stroke pixels it has.
  function traceRow(d, w, y, x0, x1, dist, s) {
    let row = 0;
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 200) continue;
      const v = dist(i);
      if (v > s.thr) {
        s.core[y * w + x] = 1;
        row++;
      }
      if (v > s.strong) addToCube(s.ink, d, i);
      else if (v <= s.thr && x + 1 < x1 && dist(i + 4) <= s.thr) {
        // grain: brightness change between neighbouring sign pixels
        s.gsum += Math.abs(d[i] + d[i + 1] + d[i + 2] - d[i + 4] - d[i + 5] - d[i + 6]) / 3;
        s.gn++;
      }
    }
    return row;
  }

  // Google's "© 2025 Google" marks: always the same small size and shape on a tile, grey and
  // see-through. The background is lightened by about the same fraction in every channel.
  // Real white or grey lettering is far more opaque.
  function watermark(raw, tileW, bg, fg) {
    const h = raw.h / tileW;
    const aspect = raw.w / raw.h;
    if (raw.vertical || h < 0.018 || h > 0.045 || aspect < 3.5 || aspect > 8) return false;
    if (Math.max(...fg) - Math.min(...fg) > 30) return false; // coloured: not the grey mark
    const a = [0, 1, 2].map(k => (fg[k] - bg[k]) / (256 - bg[k]));
    return Math.min(...a) > 0.1 && Math.max(...a) < 0.55 && Math.max(...a) - Math.min(...a) < 0.1;
  }

  // Where the sign is: pixels of its colour or of the old text's colour. Anything else (a
  // pole in front, the sky past the end of the sign, the side of a curved building) isn't,
  // so the new word is cut off there as the old one was. Closed by r px so outlines and
  // anti-aliasing between the two colours count as sign.
  function surface(d, w, h, s, r) {
    const near = (i, c, lim) =>
      Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]) < lim;
    const lim = Math.max(40, s.contrast * 0.45);
    const m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const j = i * 4;
      if (d[j + 3] >= 200 && (near(j, s.bg, lim) || near(j, s.fg, lim))) m[i] = 1;
    }
    const grown = dilate(m, w, h, r);
    for (let i = 0; i < w * h; i++) grown[i] = !grown[i];
    const shrunk = dilate(grown, w, h, r);
    for (let i = 0; i < w * h; i++) m[i] = !shrunk[i];
    return m;
  }

  // Grows a mask by r px in every direction (a square), with running counts along rows, then columns.
  function dilate(m, w, h, r) {
    const rows = new Uint8Array(w * h);
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) dilateLine(m, rows, y * w, 1, w, r);
    for (let x = 0; x < w; x++) dilateLine(rows, out, x, w, h, r);
    return out;
  }
  // One row or column: `len` cells from `start`, `step` apart.
  function dilateLine(src, dst, start, step, len, r) {
    let c = 0;
    for (let k = 0; k < Math.min(r, len); k++) c += src[start + k * step];
    for (let k = 0; k < len; k++) {
      if (k + r < len) c += src[start + (k + r) * step];
      if (k - r - 1 >= 0) c -= src[start + (k - r - 1) * step];
      dst[start + k * step] = c > 0;
    }
  }

  // Fills the masked pixels of `d` from the rest (push-pull): halve the picture until every
  // cell has something in it, averaging only known pixels, then on the way back up give each
  // unknown pixel the smooth, bilinear value from the level above. Linear in the pixel count.
  // Returns the levels ({ c: rgb, wt: weight, w, h }), finest first.
  function pushPull(d, mask, w, h) {
    const levels = [knownPixels(d, mask, w, h)];
    while (levels.at(-1).w > 1 || levels.at(-1).h > 1) levels.push(halve(levels.at(-1)));
    for (let l = levels.length - 2; l >= 0; l--) pull(levels[l], levels[l + 1]);
    const c0 = levels[0].c;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      d[i * 4] = c0[i * 3];
      d[i * 4 + 1] = c0[i * 3 + 1];
      d[i * 4 + 2] = c0[i * 3 + 2];
    }
    return levels;
  }
  // The finest level: opaque pixels outside the mask, at full weight.
  function knownPixels(d, mask, w, h) {
    const c = new Float32Array(w * h * 3);
    const wt = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (mask[i] || d[i * 4 + 3] < 200) continue;
      wt[i] = 1;
      c[i * 3] = d[i * 4];
      c[i * 3 + 1] = d[i * 4 + 1];
      c[i * 3 + 2] = d[i * 4 + 2];
    }
    return { c, wt, w, h };
  }
  // The level above: each cell the weighted mean of the (up to) four cells under it.
  function halve(lv) {
    const w = Math.ceil(lv.w / 2);
    const h = Math.ceil(lv.h / 2);
    const up = { c: new Float32Array(w * h * 3), wt: new Float32Array(w * h), w, h };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) meanCell(lv, up, x, y);
    return up;
  }
  function meanCell(lv, up, x, y) {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let ws = 0;
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const sx = 2 * x + dx;
        const sy = 2 * y + dy;
        if (sx >= lv.w || sy >= lv.h) continue;
        const j = sy * lv.w + sx;
        const q = lv.wt[j];
        s0 += lv.c[j * 3] * q;
        s1 += lv.c[j * 3 + 1] * q;
        s2 += lv.c[j * 3 + 2] * q;
        ws += q;
      }
    const j = y * up.w + x;
    if (ws) {
      up.c[j * 3] = s0 / ws;
      up.c[j * 3 + 1] = s1 / ws;
      up.c[j * 3 + 2] = s2 / ws;
    }
    up.wt[j] = Math.min(1, ws);
  }
  // Blends each cell not fully known with the bilinear value from the level above.
  function pull(lv, above) {
    const { c, wt } = lv;
    for (let y = 0; y < lv.h; y++)
      for (let x = 0; x < lv.w; x++) {
        const j = y * lv.w + x;
        const q = wt[j];
        if (q >= 1) continue;
        for (let k = 0; k < 3; k++) {
          const up = bilinear(above, (x + 0.5) / 2 - 0.5, (y + 0.5) / 2 - 0.5, k);
          c[j * 3 + k] = c[j * 3 + k] * q + up * (1 - q);
        }
        wt[j] = 1;
      }
  }
  // Channel k of a level at (fx, fy) in its own cells, clamped to its edges.
  function bilinear(lv, fx, fy, k) {
    const { c, w, h } = lv;
    const x = Math.min(w - 1, Math.max(0, fx));
    const y = Math.min(h - 1, Math.max(0, fy));
    const x0 = x | 0;
    const y0 = y | 0;
    const x1 = Math.min(w - 1, x0 + 1);
    const y1 = Math.min(h - 1, y0 + 1);
    const tx = x - x0;
    const ty = y - y0;
    return (
      (c[(y0 * w + x0) * 3 + k] * (1 - tx) + c[(y0 * w + x1) * 3 + k] * tx) * (1 - ty) +
      (c[(y1 * w + x0) * 3 + k] * (1 - tx) + c[(y1 * w + x1) * 3 + k] * tx) * ty
    );
  }

  // The push-pull fill is smooth, which shows on paving, brick or a grainy sign. Each filled
  // pixel gets the fine detail (pixel minus its blurred value, clamped) of the pixel mirrored
  // across the nearest box edge, so the texture outside carries on into the box. With nothing
  // to mirror it gets plain grain.
  function texture(d, mask, w, h, box, levels, grain) {
    const blur = levels[Math.min(2, levels.length - 1)];
    const f = 2 ** Math.min(2, levels.length - 1);
    const known = (x, y) =>
      x >= 0 && y >= 0 && x < w && y < h && !mask[y * w + x] && d[(y * w + x) * 4 + 3] >= 200;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        const src = mirrorOf(x, y, box, known);
        if (src) copyDetail(d, i, src, w, blur, f);
        else addGrain(d, i, grain);
      }
  }
  // The mirror image of (x, y) across the nearest box edge that lands on a known pixel.
  function mirrorOf(x, y, [x0, y0, x1, y1], known) {
    const m = [
      [2 * x0 - x - 1, y, x - x0],
      [2 * x1 - x - 1, y, x1 - x],
      [x, 2 * y0 - y - 1, y - y0],
      [x, 2 * y1 - y - 1, y1 - y],
    ].sort((a, b) => a[2] - b[2]);
    return m.find(([mx, my]) => known(mx, my));
  }
  function copyDetail(d, i, [sx, sy], w, blur, f) {
    const j = (sy * w + sx) * 4;
    for (let k = 0; k < 3; k++) {
      const smooth = bilinear(blur, (sx + 0.5) / f - 0.5, (sy + 0.5) / f - 0.5, k);
      d[i * 4 + k] += Math.max(-30, Math.min(30, d[j + k] - smooth));
    }
  }
  function addGrain(d, i, grain) {
    const n = (Math.random() - 0.5) * 2 * grain;
    d[i * 4] += n;
    d[i * 4 + 1] += n;
    d[i * 4 + 2] += n;
  }

  Object.assign(ls, { strokes, watermark, surface, pushPull, texture });
})();

// ==================== src/scripts/lying-signs/text.js =============================
// Lying signs: writing the new word. Seeded randomness, choosing a word that fits a box, and
// drawing it (or Minecraft glyphs) onto a canvas. Shared on ggs.lyingSigns.
(() => {
  const ls = globalThis.__ggs.lyingSigns;
  const { GALACTIC } = ls.words;

  // Randomness seeded on a sign's place in the panorama, so it reads the same at every zoom.
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Random enchanting-table letters filling box b, in the context's fill colour.
  function drawGalactic(g, b, rand = Math.random) {
    const h = b.h * 0.72;
    const adv = h * 0.62;
    const gap = h * 0.16;
    const n = Math.max(1, Math.floor((b.w - 2) / adv));
    const x0 = b.x + (b.w - n * adv + gap) / 2;
    const y0 = b.y + (b.h - h) / 2;
    g.lineWidth = Math.max(1, h * 0.11);
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle;
    for (let i = 0; i < n; i++) {
      const glyph = GALACTIC[Math.floor(rand() * GALACTIC.length)];
      drawGlyph(g, glyph, x0 + i * adv, y0, (adv - gap) / 10, h / 10);
    }
  }
  function drawGlyph(g, glyph, gx, y0, sx, sy) {
    for (const line of glyph) {
      g.beginPath();
      if (line.length === 1) {
        g.arc(gx + line[0][0] * sx, y0 + line[0][1] * sy, g.lineWidth * 0.7, 0, 7);
        g.fill();
        continue;
      }
      line.forEach(([x, y], k) => {
        (k ? g.lineTo : g.moveTo).call(g, gx + x * sx, y0 + y * sy);
      });
      g.stroke();
    }
  }

  const measurer = new OffscreenCanvas(1, 1).getContext('2d');
  const segmenter = new Intl.Segmenter();
  const graphemes = word => [...segmenter.segment(word)].map(g => g.segment).filter(g => g.trim());

  // Of a few seeded words, the one that best fills a box of this shape (`aspect` = width /
  // height) at this letter height (`textH`, a fraction of the box height). Chosen once per
  // sign so every zoom writes the same word. `stacked` is for a vertical sign: the characters
  // go one under another, upright.
  function chooseWord(textH, aspect, pick, stacked) {
    measurer.font = 'bold 100px sans-serif';
    let best = null;
    for (let k = 0; k < 6; k++) {
      const word = pick();
      const fill =
        (aspect * 0.92) / (stacked ? graphemes(word).length * textH * 1.1 : levelWidth(word, textH));
      if (!best || Math.abs(Math.log(fill)) < Math.abs(Math.log(best.fill))) best = { word, fill };
    }
    return { word: best.word, stacked };
  }
  // A word's width written level with letters textH tall, in the same units as textH.
  function levelWidth(word, textH) {
    const m = measurer.measureText(word);
    const gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 100;
    return (m.width * textH) / gh;
  }

  // Writes a chosen word centred at (cx, cy) with letters textH px tall, stretched a little
  // to fill boxW, shrunk if it still doesn't fit.
  function writeWord(t, cx, cy, textH, boxW, { word, stacked }) {
    if (stacked) {
      writeStacked(t, cx, cy, textH, boxW, word);
      return;
    }
    t.font = 'bold 100px sans-serif';
    let m = t.measureText(word);
    const gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 100;
    const width = (m.width * textH) / gh;
    const sx = Math.min(1.25, Math.max(0.75, (boxW * 0.92) / width));
    let size = (100 * textH) / gh;
    if (width * sx > boxW) size *= boxW / (width * sx);
    t.font = `bold ${size}px sans-serif`;
    m = t.measureText(word);
    t.save();
    t.translate(cx, cy);
    t.scale(sx, 1);
    t.fillText(word, -m.width / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    t.restore();
  }
  // A vertical sign: one character under another, each turned to read along the box.
  function writeStacked(t, cx, cy, textH, boxW, word) {
    const chars = graphemes(word);
    const step = Math.min(textH * 1.1, (boxW * 0.92) / chars.length);
    t.font = `bold ${step / 1.1}px sans-serif`;
    t.textAlign = 'center';
    t.textBaseline = 'middle';
    chars.forEach((ch, i) => {
      t.save();
      t.translate(cx + (i - (chars.length - 1) / 2) * step, cy);
      t.rotate(-Math.PI / 2);
      t.fillText(ch, 0, 0);
      t.restore();
    });
  }

  Object.assign(ls, { hash, rng, drawGalactic, chooseWord, writeWord });
})();

// ==================== src/scripts/lying-signs/edit.js =============================
// Lying signs: editing one tile. The blurred placeholder, the nadir mosaic, and replacing the
// text in each detector box with a new word. Also creates ggs.lyingSigns.stats, the counters
// every lying-signs file adds to (read them in the console).
(() => {
  const ggs = globalThis.__ggs;
  const ls = ggs.lyingSigns;
  const { WORDS, GALACTIC_INDEX, JOINED } = ls.words;
  const { hash, rng, drawGalactic, chooseWord, writeWord, strokes, watermark, surface, pushPull, texture } =
    ls;
  // Letter height as a share of the box height, for boxes cut by a tile edge.
  const TEXT_OF_BOX = 0.8;
  // Road markings, tyres, drain covers: anything below this pitch is ground.
  const GROUND_PITCH = -30;
  // The bottom of the panorama (the car) is stretched too much for the detector, so
  // everything below this pitch is smeared into a coarse mosaic instead.
  const NADIR_PITCH = -68;

  const stats = { seen: 0, edited: 0, boxes: 0, failed: 0, detectMs: 0, detected: 0, editMs: 0, editMax: 0 };
  ls.stats = stats;

  // Placeholder while the detector works: the tile at 1/10 size, scaled back up.
  function blurred(img) {
    const W = img.naturalWidth || img.width;
    const H = img.naturalHeight || img.height;
    const small = new OffscreenCanvas(Math.max(1, (W / 10) | 0), Math.max(1, (H / 10) | 0));
    small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
    const c = new OffscreenCanvas(W, H);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, W, H);
    return c;
  }

  // Edits a tile with the detector's boxes and returns an OffscreenCanvas. With `onto`, an
  // earlier edit of the same tile, only the given boxes are added to it.
  function editSync(src, boxes, cfg, key, onto) {
    const t0 = performance.now();
    const W = src.naturalWidth || src.width;
    const H = src.naturalHeight || src.height;
    const c = onto || new OffscreenCanvas(W, H);
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!onto) {
      g.drawImage(src, 0, 0);
      nadir(g, key, W, H);
    }
    const script = scriptFor(cfg, key);
    for (const raw of usable(boxes, key, H)) editBox(g, raw, script, W);
    const ms = performance.now() - t0;
    stats.editMs += ms;
    stats.editMax = Math.max(stats.editMax, ms);
    return c;
  }
  // One box, with randomness seeded on its sign. A failure loses only that box.
  function editBox(g, raw, script, tileW) {
    const list = WORDS[script];
    const rand = rng(raw.sign.seed);
    const pick = list === 'galactic' ? null : () => list[Math.floor(rand() * list.length)];
    try {
      replaceBox(g, raw, script, pick, rand, tileW);
    } catch (err) {
      stats.failed++;
      if (stats.failed < 4) ggs.log('lying-signs: box failed', err);
    }
  }
  // The word list to write from: the "script" option, or for random (0) one per panorama.
  function scriptFor(cfg, key) {
    const script = cfg.script | 0;
    if (WORDS[script]) return script;
    return 1 + (hash(`script:${key?.pano || ''}`) % (WORDS.length - 1));
  }

  // The boxes worth editing: big enough at this zoom, and not on the ground.
  function usable(boxes, key, H) {
    return boxes.filter(b => {
      if (b.h < 4 || b.w < 4) return false;
      if (onGround(key, b, H)) {
        stats.ground = (stats.ground || 0) + 1;
        return false;
      }
      return true;
    });
  }
  // Anything below GROUND_PITCH, or a big box a little below the horizon (a shop sign there
  // is seldom more than a few degrees tall).
  function onGround(k, b, H) {
    if (!k) return false;
    const deg = 180 / (Math.max(1, 2 ** (k.z - 1)) * H); // degrees per tile pixel
    const pitch = 90 - (k.y * H + b.cy) * deg;
    return pitch < GROUND_PITCH || (pitch < -8 && Math.min(b.w, b.h) * deg > 6);
  }

  function nadir(g, k, W, H) {
    if (!k) return;
    const rows = Math.max(1, 2 ** (k.z - 1));
    // tile y where the mosaic starts
    const top = Math.max(0, (((90 - NADIR_PITCH) / 180) * rows - k.y) * H);
    if (top >= H) return;
    const band = H - top;
    const fade = Math.min(10, band);
    const small = new OffscreenCanvas(Math.max(1, (W / 16) | 0), Math.max(1, (band / 16) | 0));
    small.getContext('2d').drawImage(g.canvas, 0, top, W, band, 0, 0, small.width, small.height);
    const layer = new OffscreenCanvas(W, band);
    const l = layer.getContext('2d');
    l.imageSmoothingQuality = 'high';
    l.drawImage(small, 0, 0, W, band);
    const grad = l.createLinearGradient(0, 0, 0, fade);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    l.globalCompositeOperation = 'destination-in';
    l.fillStyle = grad;
    l.fillRect(0, 0, W, fade);
    l.fillStyle = '#000';
    l.fillRect(0, fade, W, band - fade);
    g.drawImage(layer, 0, top);
    stats.nadir = (stats.nadir || 0) + 1;
  }

  // Replaces one line of text. Works in a frame rotated so the text runs level, cut to the
  // tile, so a huge box inherited from a zoomed-out tile costs no more than its part on this
  // tile. The old strokes are told apart from the sign by colour, grown a little to take their
  // halo, and filled in from the sign around them, so the sign's colour and gradients stay.
  // The new word goes on top at the old text's height and colour.
  function replaceBox(g, raw, script, pick, rand, tileW) {
    // Decisions made while the whole box is on the tile are kept on the sign for every zoom.
    const sign = raw.sign;
    if (sign.fit?.skip) return;
    const fr = frameFor(raw, g.canvas.width, g.canvas.height);
    if (!fr) return;
    const { w, h } = fr;
    const t = levelCopy(g, fr);
    const img = t.getImageData(0, 0, w, h);
    const d = img.data;

    const grow = 1 + Math.round(raw.h * 0.04);
    const s = strokes(d, w, h, fr.box, grow);
    const skip = whySkip(s, sign.fit, raw, tileW);
    // clouds, brickwork, foliage, Google's marks: not text to replace
    if (skip) {
      stats[skip] = (stats[skip] || 0) + 1;
      if (fr.whole && !sign.fit) sign.fit = { skip };
      return;
    }
    const surf = surface(d, w, h, s, grow + 1);
    eraseStrokes(d, w, h, s, fr.box);
    t.putImageData(img, 0, 0);
    t.drawImage(wordLayer(raw, script, pick, rand, fitFor(raw, s, fr), fr, surf), 0, 0);

    g.save();
    g.translate(fr.ox, fr.oy);
    g.rotate(fr.angle);
    g.drawImage(t.canvas, fr.rx, fr.ry);
    g.restore();
  }

  // The patch of the tile around the box, copied into the box's frame on a context of its own.
  function levelCopy(g, fr) {
    const t = new OffscreenCanvas(fr.w, fr.h).getContext('2d', { willReadFrequently: true });
    t.translate(-fr.rx, -fr.ry);
    t.rotate(-fr.angle);
    t.translate(-fr.ox, -fr.oy);
    t.drawImage(g.canvas, 0, 0); // outside the tile stays transparent
    t.setTransform(1, 0, 0, 1, 0, 0);
    return t;
  }
  // Fills the old strokes in from the sign around them and clears everything else, so only
  // they are replaced when the patch goes back.
  function eraseStrokes(d, w, h, s, box) {
    const levels = pushPull(d, s.mask, w, h);
    texture(d, s.mask, w, h, box, levels, s.grain);
    for (let i = 0; i < w * h; i++) if (!s.mask[i]) d[i * 4 + 3] = 0;
  }
  // The frame a box is edited in: origin on the pixel nearest its centre, rotated by its
  // angle, cut to the tile. (bu, bv) is the box centre in the frame, (rx, ry, w, h) the patch
  // edited (the box, padding and some sign around it), `box` the detector's box in the patch.
  // Null if too little of it is on the tile.
  function frameFor(raw, W, H) {
    // level text is copied, not resampled
    const angle = Math.abs(raw.angle) < 0.01 ? 0 : raw.angle;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const ox = Math.round(raw.cx);
    const oy = Math.round(raw.cy);
    const bu = (raw.cx - ox) * ca + (raw.cy - oy) * sa;
    const bv = -(raw.cx - ox) * sa + (raw.cy - oy) * ca;
    // the box hugs the strokes, so give them room
    const pad = raw.h * 0.12;
    const hw = raw.w / 2 + pad;
    const hh = raw.h / 2 + pad;
    const ctx = Math.max(4, Math.round(raw.h * 0.3)); // sign around the box, for the fill
    const [u0, u1, v0, v1] = tileExtent(W, H, ox, oy, ca, sa);
    const rx = Math.floor(Math.max(bu - hw - ctx, u0));
    const ry = Math.floor(Math.max(bv - hh - ctx, v0));
    const w = Math.ceil(Math.min(bu + hw + ctx, u1)) - rx;
    const h = Math.ceil(Math.min(bv + hh + ctx, v1)) - ry;
    if (w < 4 || h < 4) return null;
    // Strokes are looked for in the detector's own box. The padding is room to grow them into.
    const box = [
      Math.max(0, Math.round(bu - raw.w / 2 - rx)),
      Math.max(0, Math.round(bv - raw.h / 2 - ry)),
      Math.min(w, Math.round(bu + raw.w / 2 - rx)),
      Math.min(h, Math.round(bv + raw.h / 2 - ry)),
    ];
    if (box[2] - box[0] < 3 || box[3] - box[1] < 3) return null;
    // the box isn't cut by the tile edge
    const whole = bu - hw - rx > 0 && bv - hh - ry > 0 && bu + hw - rx < w && bv + hh - ry < h;
    return { angle, ox, oy, bu, bv, rx, ry, w, h, box, whole };
  }
  // The tile's extent in the frame: [u0, u1, v0, v1].
  function tileExtent(W, H, ox, oy, ca, sa) {
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const [x, y] of [
      [0, 0],
      [W, 0],
      [0, H],
      [W, H],
    ]) {
      const u = (x - ox) * ca + (y - oy) * sa;
      const v = -(x - ox) * sa + (y - oy) * ca;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    return [u0, u1, v0, v1];
  }
  // Why a box is left alone, if it is: no strokes stand out, or it's a Google watermark.
  function whySkip(s, fit, raw, tileW) {
    if (!s) return 'lowContrast';
    if (!fit && watermark(raw, tileW, s.bg, s.fg)) return 'watermark';
    return null;
  }
  // Letter height, position and colour are measured once the whole box is on the tile, then
  // kept. Until then a box cut by the tile edge is sized from the detector.
  function fitFor(raw, s, fr) {
    const sign = raw.sign;
    if (sign.fit) return sign.fit;
    const measured = fr.whole && s.bottom > s.top;
    const f = {
      textH: measured ? Math.max(0.35, (s.bottom - s.top + 1) / raw.h) : TEXT_OF_BOX,
      dy: measured ? ((s.top + s.bottom + 1) / 2 - (fr.bv - fr.ry)) / raw.h : 0,
      fg: s.fg,
    };
    if (fr.whole) sign.fit = f;
    return f;
  }
  // The new word on its own layer, kept to the sign's surface (`surf`).
  function wordLayer(raw, script, pick, rand, f, fr, surf) {
    const { w, h } = fr;
    const textH = f.textH * raw.h;
    const cx = fr.bu - fr.rx;
    const cy = fr.bv - fr.ry + f.dy * raw.h;
    const layer = new OffscreenCanvas(w, h);
    const x = layer.getContext('2d', { willReadFrequently: true });
    x.fillStyle = `rgb(${f.fg.join(',')})`;
    if (script === GALACTIC_INDEX) {
      const glyphH = textH / 0.72;
      drawGalactic(x, { x: cx - raw.w / 2, y: cy - glyphH / 2, w: raw.w, h: glyphH }, rand);
    } else {
      const words = raw.sign.words;
      const stacked = raw.vertical && !JOINED.has(script);
      words[script] ||= chooseWord(textH / raw.h, raw.w / raw.h, pick, stacked);
      writeWord(x, cx, cy, textH, raw.w, words[script]);
    }
    const ld = x.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) if (!surf[i]) ld.data[i * 4 + 3] = 0;
    x.putImageData(ld, 0, 0);
    return layer;
  }

  Object.assign(ls, { blurred, editSync });
})();

// ==================== src/scripts/lying-signs/detector.js =========================
// Lying signs: the text detector. worker.js (PP-OCRv4 on onnxruntime-web) runs in a blob
// worker, with its files fetched from ggs.extBase, and tiles wait in a queue that runs the
// one nearest the view first. Shared on ggs.lyingSigns as loadDetector, unloadDetector and
// detect.
(() => {
  const ggs = globalThis.__ggs;
  const ls = ggs.lyingSigns;
  const stats = ls.stats;
  // Detector input size. 512-px tiles are upscaled so small text is found.
  const DET_SIZE = 768;
  const VENDOR = 'src/scripts/lying-signs/vendor/';

  // ---- worker ----
  let worker = null;
  let workerReady = null;
  let nextId = 0;
  const waiting = new Map(); // id -> resolve
  // A failed load is tried again after RETRY_MS, at most LOAD_TRIES times a session, so a
  // broken detector doesn't download its files again and again.
  const RETRY_MS = 60000;
  const LOAD_TRIES = 3;
  let failures = 0;
  let failedAt = -Infinity;
  // Counts loads and unloads, so a load overtaken by an unload stops and leaves no worker.
  let loadRun = 0;
  // Rejects the worker's start while it's loading, so an unload can end it.
  let abortInit = null;

  function loadDetector() {
    if (workerReady) return workerReady;
    if (failures >= LOAD_TRIES || performance.now() - failedAt < RETRY_MS) {
      return Promise.reject(new Error('text detector unavailable'));
    }
    const run = ++loadRun;
    workerReady = startWorker(run);
    workerReady.catch(err => {
      // unloaded meanwhile: not a failure, and a newer load may be running
      if (run !== loadRun) return;
      failures++;
      ggs.log('lying-signs: text detector failed to load', err);
      if (failures >= LOAD_TRIES) ggs.status('lying-signs', "Sign reading isn't working on this computer");
      failedAt = performance.now();
      stopWorker();
    });
    return workerReady;
  }
  // The script is off: the worker and its model go, and tiles still waiting get nothing.
  // The next loadDetector starts it again.
  function unloadDetector() {
    loadRun++;
    for (const j of queue.splice(0)) j.res(null);
    stopWorker();
  }
  // Closes the worker (a half-started one too, so a retry doesn't leave it running) and
  // answers every waiting tile with nothing.
  function stopWorker() {
    abortInit?.(new Error('text detector stopped'));
    abortInit = null;
    worker?.terminate();
    worker = null;
    workerReady = null;
    for (const id of [...waiting.keys()]) settle(id, null);
  }
  // Blob URLs handed to the worker are freed once it has loaded them or failed.
  async function startWorker(run) {
    if (!ggs.extBase) throw new Error('extension base URL not known yet');
    const urls = [];
    try {
      const files = await fetchFiles(urls);
      if (run !== loadRun) throw new Error('text detector stopped');
      const src = URL.createObjectURL(new Blob([files.src], { type: 'text/javascript' }));
      urls.push(src);
      worker = new Worker(src);
      worker.onmessage = onResult;
      const backend = await initWorker(files);
      watchCrash();
      stats.backend = backend;
      ggs.debug(`lying-signs: text detector ready (${backend})`);
    } finally {
      for (const u of urls) URL.revokeObjectURL(u);
    }
  }
  // It's running now: a crash later gives up on the tiles it had and loads again on demand.
  function watchCrash() {
    worker.onerror = err => {
      ggs.log('lying-signs: text detector crashed', err.message);
      failedAt = performance.now();
      stopWorker();
    };
  }
  // The worker's source, and the runtime as blob URLs (a page can't hand a worker
  // chrome-extension:// URLs), and the model. A file that didn't come back fails the load.
  async function fetchFiles(urls) {
    const u = f => ggs.extBase + VENDOR + f;
    const get = async url => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url.split('/').pop()}: HTTP ${r.status}`);
      return r;
    };
    const blobUrl = async (url, type) => {
      const bytes = await (await get(url)).arrayBuffer();
      const b = URL.createObjectURL(new Blob([bytes], { type }));
      urls.push(b);
      return b;
    };
    // all settled before failing, so every blob URL made is in `urls` to be freed
    const got = await Promise.allSettled([
      get(`${ggs.extBase}src/scripts/lying-signs/worker.js`).then(r => r.text()),
      blobUrl(u('ort.webgpu.min.js'), 'text/javascript'),
      blobUrl(u('ort-wasm-simd-threaded.asyncify.mjs'), 'text/javascript'),
      blobUrl(u('ort-wasm-simd-threaded.asyncify.wasm'), 'application/wasm'),
      get(u('ch_PP-OCRv4_det.onnx')).then(r => r.arrayBuffer()),
    ]);
    const failed = got.find(r => r.status === 'rejected');
    if (failed) throw failed.reason;
    const [src, ort, mjs, wasm, model] = got.map(r => r.value);
    return { src, ort, mjs, wasm, model };
  }
  // Sends the files to the worker; resolves with the backend it got (webgpu or wasm), or fails
  // if the worker won't start or reports an error.
  function initWorker({ ort, mjs, wasm, model }) {
    return new Promise((res, rej) => {
      abortInit = rej;
      const onmsg = e => {
        if (e.data.type === 'ready') {
          abortInit = null;
          worker.removeEventListener('message', onmsg);
          worker.onerror = null;
          res(e.data.backend);
        } else if (e.data.type === 'error') {
          rej(new Error(e.data.message));
        }
      };
      worker.onerror = e => rej(new Error(e.message || 'worker failed to start'));
      worker.addEventListener('message', onmsg);
      worker.postMessage({ type: 'init', ort, mjs, wasm, model }, [model]);
    });
  }
  function onResult(e) {
    const m = e.data;
    if (m.type === 'boxes') {
      stats.detected++;
      stats.detectMs += m.ms;
      settle(m.id, m.boxes);
    } else if (m.type === 'error') {
      stats.failed++;
      ggs.log('lying-signs: detector error', m.message);
      settle(m.id, null);
    }
  }
  function settle(id, boxes) {
    waiting.get(id)?.(boxes);
    waiting.delete(id);
  }
  async function runDetector(img) {
    const bitmap = await createImageBitmap(img);
    // unloaded while the picture was copied
    if (!worker) {
      bitmap.close();
      return null;
    }
    return new Promise(r => {
      const id = ++nextId;
      waiting.set(id, r);
      const msg = { type: 'detect', id, bitmap, size: DET_SIZE, thresh: 0.25, boxThresh: 0.45 };
      worker.postMessage(msg, [bitmap]);
    });
  }

  // ---- queue ----
  // Nearest tile to the view first. Tiles whose textures are gone, or whose panorama is no
  // longer shown, are dropped unrun. The queue is capped so moving quickly never builds a
  // backlog. A dropped tile is detected if it is uploaded again.
  const queue = []; // [{ img, res, alive, url }]
  let inflight = 0;
  const MAX_INFLIGHT = 2;
  const MAX_QUEUE = 300;

  // Resolves with the tile's boxes, or null if it was dropped or detection failed.
  function detect(img, alive, url) {
    return new Promise(res => {
      queue.push({ img, res, alive, url });
      while (queue.length > MAX_QUEUE) drop(queue.shift());
      pump();
    });
  }
  function drop(job) {
    stats.skipped = (stats.skipped || 0) + 1;
    job.res(null);
  }
  // No detector: every waiting tile gets nothing (it's tried again if uploaded again). One
  // tile failing only drops that tile.
  async function pump() {
    if (inflight >= MAX_INFLIGHT || !queue.length) return;
    inflight++;
    try {
      if (
        await loadDetector().then(
          () => true,
          () => false,
        )
      )
        await runNext();
      else for (const j of queue.splice(0)) j.res(null);
    } finally {
      inflight--;
      if (queue.length && workerReady) pump();
    }
  }
  async function runNext() {
    const job = pickJob();
    // another pump may have taken the last job while the detector loaded
    if (!job) return;
    if (!job.alive()) return drop(job);
    try {
      job.res(await runDetector(job.img));
    } catch {
      stats.failed++;
      job.res(null);
    }
  }
  function pickJob() {
    let best = queue.length - 1;
    let bestD = Infinity;
    for (let i = queue.length - 1; i >= 0; i--) {
      const d = tileDistance(queue[i].url);
      if (d === null) break; // no view info: newest first
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return queue.splice(best, 1)[0];
  }

  // ---- which way you're looking, for the queue order ----
  ggs.maps.hook('StreetViewPanorama', p => {
    try {
      p.addListener('pano_changed', pruneQueue);
    } catch {}
  });
  function pruneQueue() {
    const shown = new Set();
    for (const p of ggs.maps.panoramas()) {
      try {
        shown.add(p.getPano());
      } catch {}
    }
    for (let i = queue.length - 1; i >= 0; i--) {
      const id = ggs.tileKey(queue[i].url)?.pano;
      if (id && !shown.has(id)) drop(queue.splice(i, 1)[0]);
    }
  }
  // Degrees between the middle of a tile and the view, or null without view info.
  function tileDistance(url) {
    const k = ggs.tileKey(url);
    if (!k) return null;
    for (const p of ggs.maps.panoramas()) {
      const view = viewOf(p, k.pano);
      if (view === undefined) continue;
      if (!view) return null;
      return angleTo(k, view);
    }
    return null;
  }
  // The panorama's view if it shows `id`: { pov, centre }, null without view info, or
  // undefined if it shows another panorama (or can't say).
  function viewOf(p, id) {
    try {
      if (p.getPano() !== id) return undefined;
      const pov = p.getPov();
      const centre = p.getPhotographerPov?.()?.heading;
      return pov && centre != null ? { pov, centre } : null;
    } catch {
      return undefined;
    }
  }
  function angleTo({ x, y, z }, { pov, centre }) {
    const cols = 2 ** z;
    const rows = Math.max(1, 2 ** (z - 1));
    const heading = centre + ((+x + 0.5) / cols - 0.5) * 360;
    const pitch = (0.5 - (+y + 0.5) / rows) * 180;
    const dh = Math.abs(((((heading - pov.heading) % 360) + 540) % 360) - 180);
    return Math.hypot(dh * Math.cos((pov.pitch * Math.PI) / 180), pitch - pov.pitch);
  }

  // queue sizes, for ggs.lyingSigns.debug()
  const queueState = () => ({ queue: queue.length, inflight, waiting: waiting.size });

  Object.assign(ls, { loadDetector, unloadDetector, detect, queueState });
})();

// ==================== src/scripts/lying-signs/main.js =============================
// Lying signs: text on every Street View tile (via ggs.tiles, core/tiles.js) is found by a
// detector in a worker (detector.js runs worker.js: PP-OCRv4 on onnxruntime-web, loaded from
// ggs.extBase), painted over, and replaced with new text in another script, language or
// Minecraft glyphs (edit.js, erase.js, text.js; word lists in words.js). A blurred tile shows
// while the detector works, then the edit replaces it in the same texture. This file keeps
// track of the signs found and the tiles on screen, and starts and stops the script.
(() => {
  const ggs = globalThis.__ggs;
  const ls = ggs.lyingSigns;
  const { stats, hash, blurred, editSync, loadDetector, detect } = ls;

  let active = null; // cfg while the script is on

  // ---- signs ----
  // Every text box found in a panorama, at any zoom, in panorama units (1 = its width), with
  // what was decided about it: skipped or not, letter height, colour, the word written.
  // A sign found at one zoom is drawn into the tiles of every zoom on screen, so zooming in
  // or out shows the same words.
  const signs = new Map(); // pano -> [sign]
  const detectedTiles = new Set(); // "pano/z/x/y" the detector has run on
  const tileId = k => `${k.pano}/${k.z}/${k.x}/${k.y}`;
  const MAX_PANOS = 20;

  function toTile(sg, k, W) {
    const u = W * 2 ** k.z;
    return {
      cx: sg.cx * u - k.x * W,
      cy: sg.cy * u - k.y * W,
      w: sg.w * u,
      h: sg.h * u,
      angle: sg.angle,
      vertical: sg.vertical,
      sign: sg,
    };
  }
  function toPano(b, k, W) {
    const u = W * 2 ** k.z;
    return {
      cx: (k.x * W + b.cx) / u,
      cy: (k.y * W + b.cy) / u,
      w: b.w / u,
      h: b.h / u,
      angle: b.angle,
      vertical: b.vertical,
      words: {},
    };
  }
  function touches(sg, k, W) {
    const b = toTile(sg, k, W);
    const r = Math.hypot(b.w, b.h) / 2;
    return b.cx + r > 0 && b.cy + r > 0 && b.cx - r < W && b.cy - r < W;
  }
  const signsIn = (k, W) =>
    (signs.get(k.pano) || []).filter(sg => touches(sg, k, W)).map(sg => toTile(sg, k, W));

  // Adds a tile's detections, biggest first. A known sign wins, as it may span tiles, unless a
  // new box is bigger and covers its middle (the other zoom only saw a sliver of it).
  function addSigns(k, W, found) {
    const list = panoSigns(k.pano);
    const added = [];
    const removed = [];
    for (const b of found.slice().sort((a, c) => c.w * c.h - a.w * a.h)) {
      const sg = toPano(b, k, W);
      const smaller = list.filter(o => inside(o, sg) && sg.w * sg.h > o.w * o.h);
      if (list.some(o => !smaller.includes(o) && inside(sg, o))) continue;
      for (const o of smaller) {
        list.splice(list.indexOf(o), 1);
        removed.push(o);
      }
      sg.seed = hash(`${k.pano}:${Math.round(sg.cx * 4096)}:${Math.round(sg.cy * 4096)}`);
      list.push(sg);
      added.push(sg);
    }
    return { added, removed };
  }
  // The panorama's sign list, made if new; the oldest panorama is forgotten past MAX_PANOS.
  function panoSigns(pano) {
    if (!signs.has(pano)) {
      signs.set(pano, []);
      if (signs.size > MAX_PANOS) forget(signs.keys().next().value);
    }
    return signs.get(pano);
  }
  function forget(pano) {
    signs.delete(pano);
    for (const id of detectedTiles) if (id.startsWith(`${pano}/`)) detectedTiles.delete(id);
  }
  // whether b's middle is inside box a
  function inside(b, a) {
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const c = Math.cos(a.angle);
    const s = Math.sin(a.angle);
    return Math.abs(dx * c + dy * s) < a.w / 2 && Math.abs(-dx * s + dy * c) < a.h / 2;
  }
  // Known well enough to edit without waiting: the detector ran on this tile, on its parent
  // or grandparent, or on all its children (or grandchildren).
  function covered(k) {
    if (detectedTiles.has(tileId(k))) return true;
    for (let up = 1; up <= 2; up++) {
      const f = 2 ** up;
      const parent = { pano: k.pano, z: k.z - up, x: Math.floor(k.x / f), y: Math.floor(k.y / f) };
      if (detectedTiles.has(tileId(parent))) return true;
    }
    return kidsCovered(k, 2);
  }
  function kidsCovered(k, depth) {
    if (depth === 0) return false;
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const c = { pano: k.pano, z: k.z + 1, x: 2 * k.x + dx, y: 2 * k.y + dy };
        if (!detectedTiles.has(tileId(c)) && !kidsCovered(c, depth - 1)) return false;
      }
    return true;
  }

  // ---- tiles ----
  // url -> { key, img, canvas, cfg, recs: [upload records], drawn: Set of signs }
  // Each edit is a ~1 MB canvas, so only the last KEEP_PANOS panoramas' tiles are kept (never
  // one on screen), and at most MAX_TILES in all.
  const tiles = new Map();
  const KEEP_PANOS = 2;
  const MAX_TILES = 1200;
  let recent = []; // panoramas with kept tiles, last used last

  // What goes into WebGL for this tile: the edit if the area is known, otherwise a blur while
  // the detector works. Tiles another script already swapped for a canvas are left alone.
  ggs.tiles.filter((rec, img) => {
    if (!active || !(img instanceof HTMLImageElement)) return img;
    const k = ggs.tileKey(rec.url);
    if (!k) return img;
    const t = track(rec, img, k);
    if (!detectedTiles.has(tileId(k)) && !t.queued) queueDetect(t, rec.url);
    if (t.canvas && t.cfg === active) return t.canvas;
    if (covered(k)) {
      editTile(t);
      return t.canvas;
    }
    t.canvas = null;
    return blurred(img);
  }, 1);

  // The tile's record, made if new, with this upload added to it.
  function track(rec, img, k) {
    let t = tiles.get(rec.url);
    if (!t) {
      t = { key: k, img, canvas: null, cfg: null, recs: [], drawn: new Set() };
      tiles.set(rec.url, t);
      if (tiles.size > MAX_TILES) dropTile(tiles.keys().next().value);
      stats.seen++;
    }
    keepRecent(k.pano);
    t.img = img;
    t.recs = t.recs.filter(ggs.tiles.live);
    t.recs.push(rec);
    return t;
  }

  function keepRecent(pano) {
    if (recent.at(-1) === pano) return;
    recent = [...recent.filter(p => p !== pano), pano];
    if (recent.length <= KEEP_PANOS) return;
    const shown = shownPanos();
    const old = recent.find(p => p !== pano && !shown.has(p));
    if (old) dropPano(old);
  }
  function shownPanos() {
    const shown = new Set();
    for (const p of ggs.maps.panoramas()) {
      try {
        shown.add(p.getPano());
      } catch {}
    }
    return shown;
  }
  function dropPano(pano) {
    recent = recent.filter(p => p !== pano);
    for (const [url, t] of tiles) if (t.key.pano === pano) dropTile(url);
  }
  function dropTile(url) {
    stale.delete(tiles.get(url));
    tiles.delete(url);
  }
  // A tile dropped from `tiles` is done with: its detection is skipped, or its result ignored.
  const kept = (t, url) => tiles.get(url) === t;

  function queueDetect(t, url) {
    const k = t.key;
    const W = t.img.naturalWidth || t.img.width;
    t.queued = true;
    detect(t.img, () => kept(t, url) && t.recs.some(ggs.tiles.live), url).then(found => {
      t.queued = false;
      if (!found || !kept(t, url)) return; // skipped or failed; a later upload retries
      detectedTiles.add(tileId(k));
      stats.boxes += found.length;
      const { added, removed } = addSigns(k, W, found);
      if (!active) return;
      // it was showing the blur
      if (!t.canvas || t.cfg !== active) {
        editTile(t);
        upload(t);
      }
      refresh(k.pano, added, removed, t);
    });
  }

  // The whole tile from the original, with every known sign; or, with `more`, just those
  // signs drawn onto the edit already there.
  function editTile(t, more) {
    const W = t.img.naturalWidth || t.img.width;
    const boxes = more ? more.map(sg => toTile(sg, t.key, W)) : signsIn(t.key, W);
    if (!more) t.drawn = new Set();
    t.canvas = editSync(t.img, boxes, active, t.key, more ? t.canvas : null);
    for (const b of boxes) t.drawn.add(b.sign);
    t.cfg = active;
  }
  // New signs in a panorama are drawn into every edited tile they touch, at any zoom, and
  // those tiles go to WebGL again. A tile that drew a since-replaced sign is redone. The tile
  // just detected (`now`) is done at once, the rest a few at a time in idle time, so a burst
  // of detections never stalls a frame.
  const stale = new Map(); // tile -> Set of signs to add, or 'all' to redo it
  let draining = false;
  function refresh(pano, added, removed, now) {
    for (const t of tiles.values()) {
      if (t.key.pano === pano && t.canvas && t.cfg === active) markStale(t, added, removed);
    }
    if (stale.has(now)) redo(now);
    drain();
  }
  function markStale(t, added, removed) {
    if (removed.some(sg => t.drawn.has(sg))) {
      stale.set(t, 'all');
      return;
    }
    if (stale.get(t) === 'all') return;
    const W = t.img.naturalWidth || t.img.width;
    const mine = added.filter(sg => touches(sg, t.key, W) && !t.drawn.has(sg));
    if (!mine.length) return;
    if (!stale.has(t)) stale.set(t, new Set());
    for (const sg of mine) stale.get(t).add(sg);
  }
  function redo(t) {
    const job = stale.get(t);
    stale.delete(t);
    if (!t.canvas || t.cfg !== active) return;
    if (job === 'all') editTile(t);
    else {
      const more = [...job].filter(sg => !t.drawn.has(sg));
      if (!more.length) return;
      editTile(t, more);
    }
    upload(t);
  }
  const idle = () =>
    new Promise(res =>
      window.requestIdleCallback
        ? requestIdleCallback(res, { timeout: 200 })
        : setTimeout(() => res({ timeRemaining: () => 8 }), 16),
    );
  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (stale.size) {
        const slice = await idle();
        do {
          redo(stale.keys().next().value);
        } while (stale.size && slice.timeRemaining() > 6);
      }
    } finally {
      draining = false;
    }
  }
  function upload(t) {
    t.recs = t.recs.filter(ggs.tiles.live);
    for (const r of t.recs) {
      try {
        if (ggs.tiles.reupload(r, t.canvas, 1)) stats.edited++;
      } catch (err) {
        stats.failed++;
        if (stats.failed < 4) ggs.log('lying-signs: re-upload failed', err);
      }
    }
  }

  ls.debug = () => ({ ...ls.queueState(), tiles: tiles.size, panos: signs.size, stale: stale.size });

  // Everything found and drawn, freed on stop.
  function forgetAll() {
    tiles.clear();
    stale.clear();
    signs.clear();
    detectedTiles.clear();
    recent = [];
  }

  // The detector (worker and model) goes a while after the script stops, so switching it
  // straight back on (Chaos mode) doesn't load it again.
  const UNLOAD_MS = 30000;
  let unloadTimer = null;

  function start(cfg) {
    active = cfg;
    ggs.debug('lying-signs on', cfg);
    clearTimeout(unloadTimer);
    loadDetector().catch(() => {}); // the detector says why itself
    ggs.tiles.replay();
    return {
      stop() {
        active = null;
        forgetAll();
        clearTimeout(unloadTimer);
        unloadTimer = setTimeout(ls.unloadDetector, UNLOAD_MS);
        ggs.tiles.replay();
      },
      update(next) {
        const changed = next.script !== active.script;
        active = next;
        if (changed) ggs.tiles.replay();
      },
    };
  }
  ggs.scripts['lying-signs'] = { start };
})();

// ==================== src/scripts/minecraft/meta.js ===============================
(() => {
  const ggs = globalThis.__ggs;
  ggs.registry.push({
    id: 'minecraft',
    name: 'Minecraft world',
    description: 'The round is redrawn in Minecraft.',
    keywords: ['blocks', 'blocky', 'voxel', 'cubes', 'pixel art'],
    section: 'streetview',
    defaultEnabled: false,
    // each panorama costs a generation; No move can be unticked again
    turnsOn: [{ id: 'nmpz', key: 'noMove' }],
    options: [
      { key: 'hq', label: 'High quality (limited)', type: 'checkbox', default: false },
      {
        key: 'code',
        label: 'Extra usage',
        type: 'text',
        default: '',
        placeholder: 'Code',
        secret: true,
        hidden: true,
      },
    ],
  });
})();

// ==================== src/scripts/minecraft/main.js ===============================
// Minecraft world: the shared redraw core (core/redraw.js) in the "minecraft" style.
(() => {
  const ggs = globalThis.__ggs;
  ggs.scripts.minecraft = ggs.redraw.script('minecraft', 'minecraft', 'Minecraft');
})();

// ==================== src/scripts/gradient/meta.js ================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'gradient',
    name: 'Senegal gradient',
    description: 'Street View melts into a colour gradient.',
    keywords: ['rainbow', 'fade', 'blur', 'smudge'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // 1 = barely blurred, 10 = a few colours per view
      {
        key: 'strength',
        label: 'How much gradient',
        type: 'slider',
        min: 1,
        max: 10,
        default: 8,
        marks: ['Less', 'More'],
      },
    ],
  });
})();

// ==================== src/scripts/gradient/main.js ================================
// Senegal gradient: every Street View tile (via core/tiles.js) is shrunk to a handful of cells
// and scaled back up, so the view is a smooth colour gradient. Each tile is shrunk with its eight
// neighbours so the gradient runs across tile edges. When a neighbour arrives, the tiles around
// it are redone and re-uploaded into the same textures.
(() => {
  const ggs = globalThis.__ggs;
  const KEEP = 2; // panoramas whose tiles are remembered
  let active = null;

  // Cells per tile for the strength setting, made the same size on screen at every zoom:
  // one zoom step in halves the angle a tile covers, so it gets half the cells.
  function cells(z, size) {
    const base = 2 ** (10 - active.strength); // cells across a zoom-3 (45°) tile
    return Math.max(1, Math.min(size, Math.round(base * 2 ** (3 - z))));
  }

  // pano id -> Map of "z/x/y" -> { rec, src }; oldest panorama dropped past KEEP
  const panos = new Map();
  function store(k) {
    let m = panos.get(k.pano);
    if (!m) {
      m = new Map();
      panos.set(k.pano, m);
      while (panos.size > KEEP) panos.delete(panos.keys().next().value);
    }
    return m;
  }
  const tileId = k => `${k.z}/${k.x}/${k.y}`;
  // A panorama wraps round: at zoom z it is 2^z tiles across, so the last column's right-hand
  // neighbour is column 0. Without this the gradient breaks into a hard seam where they meet.
  const wrapX = (z, x) => {
    const cols = 2 ** z;
    return ((x % cols) + cols) % cols;
  };
  const neighbourId = (k, dx, dy) => `${k.z}/${wrapX(k.z, k.x + dx)}/${k.y + dy}`;

  // Draws the tile with its neighbours in a 3x3 grid, shrinks the grid to 3n x 3n cells, scales
  // it back up, blurs the creases between cells and keeps the middle tile. Missing neighbours
  // are mirrored copies, so the edges never fade to black.
  // To save work, the grid starts at half size when the cells are at least 4 px. A wide blur is
  // drawn small (at least 4 px of blur) and scaled up, which looks the same on a smooth gradient
  // and costs far less GPU time.
  const canvases = new Map(); // "w x h" -> a canvas reused for every tile
  function canvas(w, h, name) {
    const key = `${name} ${w}x${h}`;
    if (!canvases.has(key)) {
      const c = new OffscreenCanvas(w, h);
      c.getContext('2d').imageSmoothingQuality = 'high';
      canvases.set(key, c);
    }
    return canvases.get(key);
  }
  // the tile in the middle of a 3x3 grid of its neighbours, each tw x th
  function fillGrid(k, src, tiles, tw, th) {
    const grid = canvas(3 * tw, 3 * th, 'grid');
    const g = grid.getContext('2d');
    g.clearRect(0, 0, grid.width, grid.height);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nb = dx || dy ? tiles.get(neighbourId(k, dx, dy)) : null;
        const x = (dx + 1) * tw;
        const y = (dy + 1) * th;
        if (nb) g.drawImage(nb.src, x, y, tw, th);
        else drawMirrored(g, src, x, y, tw, th, dx, dy);
      }
    return grid;
  }
  function drawMirrored(g, src, x, y, tw, th, dx, dy) {
    g.save();
    g.translate(x + (dx ? tw : 0), y + (dy ? th : 0));
    g.scale(dx ? -1 : 1, dy ? -1 : 1);
    g.drawImage(src, 0, 0, tw, th);
    g.restore();
  }
  // shrink in halves: one big step skips pixels and speckles the colours
  function shrink(grid, n) {
    let cur = grid;
    let cw = grid.width;
    let ch = grid.height;
    while (cw > 6 * n) {
      const half = canvas(cw >> 1, ch >> 1, 'half');
      half.getContext('2d').drawImage(cur, 0, 0, cw, ch, 0, 0, half.width, half.height);
      cur = half;
      cw = half.width;
      ch = half.height;
    }
    const small = canvas(3 * n, 3 * n, 'small');
    small.getContext('2d').drawImage(cur, 0, 0, cw, ch, 0, 0, 3 * n, 3 * n);
    return small;
  }
  function melt(k, src, tiles) {
    const w = src.width || src.naturalWidth || 512;
    const h = src.height || src.naturalHeight || 512;
    const n = cells(k.z, w);
    const blur = Math.min(48, w / n / 3);
    // grid scale, and the size of a tile in it
    const f = 6 * n <= 1.5 * w ? 0.5 : 1;
    const grid = fillGrid(k, src, tiles, Math.round(w * f), Math.round(h * f));
    const small = shrink(grid, n);
    const q = Math.min(1, 4 / blur);
    const bw = Math.round(3 * w * q);
    const bh = Math.round(3 * h * q);
    const big = canvas(bw, bh, 'big');
    const b = big.getContext('2d');
    b.clearRect(0, 0, bw, bh);
    b.filter = `blur(${blur * q}px)`;
    b.drawImage(small, 0, 0, bw, bh);
    b.filter = 'none';
    const out = new OffscreenCanvas(w, h);
    const o = out.getContext('2d');
    o.imageSmoothingQuality = 'high';
    o.drawImage(big, bw / 3, bh / 3, bw / 3, bh / 3, 0, 0, w, h);
    return out;
  }

  // Neighbours of tiles that just arrived get redone once things settle.
  const dirty = new Map(); // "pano/z/x/y" -> { k, tiles }
  let timer = null;
  function touchNeighbours(k, tiles) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nk = { pano: k.pano, z: k.z, x: wrapX(k.z, k.x + dx), y: k.y + dy };
        if (tiles.has(tileId(nk))) dirty.set(`${k.pano}/${tileId(nk)}`, { k: nk, tiles });
      }
    clearTimeout(timer);
    timer = setTimeout(redo, 80);
  }
  // A few tiles per frame, so the game keeps drawing (a replay can leave hundreds dirty at once).
  // Tiles that turn dirty meanwhile join the same pass.
  const PER_FRAME = 4;
  const SLICE = 8;
  let redoing = false;
  const nextFrame = () =>
    new Promise(r => (document.hidden ? setTimeout(r) : requestAnimationFrame(() => setTimeout(r))));
  function reupload(k, t, tiles) {
    try {
      return ggs.tiles.reupload(t.rec, melt(k, t.src, tiles), 2);
    } catch (err) {
      ggs.log('gradient: re-upload failed', err);
      return false;
    }
  }
  // Redoes dirty tiles until PER_FRAME are done or SLICE ms pass. True if it stopped for that
  // (more may be waiting), false once nothing is dirty.
  function redoSome(pass) {
    const t0 = performance.now();
    let done = 0;
    while (active && dirty.size) {
      const [id, { k, tiles }] = dirty.entries().next().value;
      dirty.delete(id);
      const t = tiles.get(tileId(k));
      if (!t || !ggs.tiles.live(t.rec)) continue;
      if (reupload(k, t, tiles)) pass.pano = k.pano;
      if (++done >= PER_FRAME || performance.now() - t0 >= SLICE) return true;
    }
    return false;
  }
  function repaintIfDue(pass) {
    if (!pass.pano || performance.now() - pass.painted <= 150) return;
    pass.painted = performance.now();
    ggs.tiles.repaint(pass.pano);
    pass.pano = null;
  }
  async function redo() {
    timer = null;
    if (redoing) return;
    redoing = true;
    const pass = { pano: null, painted: performance.now() };
    try {
      while (redoSome(pass)) {
        repaintIfDue(pass);
        await nextFrame();
      }
    } finally {
      redoing = false;
    }
    if (pass.pano) ggs.tiles.repaint(pass.pano);
  }

  ggs.tiles.filter((rec, source) => {
    if (!active || !rec.key) return source;
    const k = rec.key;
    const tiles = store(k);
    tiles.set(tileId(k), { rec, src: source });
    touchNeighbours(k, tiles);
    return melt(k, source, tiles);
  }, 2); // after minecraft and lying-signs, so their tiles melt too

  function start(cfg) {
    active = cfg;
    ggs.debug('gradient on', cfg);
    ggs.tiles.replay();
    return {
      stop() {
        active = null;
        clearTimeout(timer);
        timer = null;
        dirty.clear();
        panos.clear();
        ggs.tiles.replay();
      },
      update(next) {
        const changed = next.strength !== active.strength;
        active = next;
        if (changed) ggs.tiles.replay();
      },
    };
  }
  ggs.scripts.gradient = { start };
})();

// ==================== src/scripts/greyscale/meta.js ===============================
(() => {
  globalThis.__ggs.registry.push({
    id: 'greyscale',
    name: 'Colour filter',
    description: 'Black and white, inverted, or one colour only.',
    keywords: ['grayscale', 'monochrome', 'invert', 'tint', 'color'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      {
        key: 'filter',
        label: 'Filter',
        type: 'select',
        default: 'grey',
        choices: [
          { value: 'grey', label: 'Black and white' },
          { value: 'invert', label: 'Inverted' },
          { value: 'red', label: 'Only red' },
          { value: 'orange', label: 'Only orange' },
          { value: 'yellow', label: 'Only yellow' },
          { value: 'green', label: 'Only green' },
          { value: 'blue', label: 'Only blue' },
        ],
      },
    ],
  });
})();

// ==================== src/scripts/greyscale/main.js ===============================
// Colour filter. Black and white and inverted are a CSS filter on the Street View picture only
// (core/view.js). "Only <colour>" redraws each Street View tile (core/tiles.js, after the other
// tile filters) in black and white except pixels of that hue, so a red bus stays red.
// prepare(cfg) redraws the panorama on screen ahead of time (core/tiles.js prerender), for Chaos mode.
(() => {
  const ggs = globalThis.__ggs;
  const CSS = { grey: 'grayscale(1)', invert: 'invert(1)' };
  // centre and half-width of each hue, in degrees
  const HUES = { red: [0, 18], orange: [28, 12], yellow: [52, 14], green: [120, 45], blue: [220, 35] };
  // degrees of soft edge past the half-width
  const FEATHER = 12;
  // pre: { hue, tiles } drawn ahead by prepare
  let keep = null;
  let pre = null;

  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // How much of a pixel's colour to keep: 1 near the hue, fading to 0 (grey) away from it
  function amount(r, g, b, [centre, half]) {
    const max = Math.max(r, g, b);
    const c = max - Math.min(r, g, b);
    if (c <= 20) return 0;
    let hue = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
    hue = (hue * 60 + 360) % 360;
    const off = Math.abs(((hue - centre + 540) % 360) - 180);
    // close to the hue, saturated enough, and not too dark
    return (1 - smooth(half, half + FEATHER, off)) * smooth(0.18, 0.4, c / max) * smooth(25, 60, max);
  }

  function draw(source, hue = keep) {
    const w = source.width || source.naturalWidth || 512;
    const h = source.height || source.naturalHeight || 512;
    // willReadFrequently keeps the pixels in memory, so there's no GPU readback
    const out = new OffscreenCanvas(w, h);
    const g = out.getContext('2d', { willReadFrequently: true });
    g.drawImage(source, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const gr = d[i + 1];
      const b = d[i + 2];
      const grey = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      const k = amount(r, gr, b, hue);
      d[i] = grey + (r - grey) * k;
      d[i + 1] = grey + (gr - grey) * k;
      d[i + 2] = grey + (b - grey) * k;
    }
    g.putImageData(img, 0, 0);
    return out;
  }
  // A tile drawn ahead is only used if no earlier filter changed it. A filter that changes a tile
  // hands on a canvas, so an untouched tile is still an image.
  const ahead = (rec, source) =>
    pre?.hue === keep && source instanceof HTMLImageElement ? pre.tiles.get(rec.url) : null;
  // order 4: after gradient (2) and ascii (3)
  ggs.tiles.filter((rec, source) => (keep ? (ahead(rec, source) ?? draw(source)) : source), 4);

  const drop = p => {
    p?.tiles.cancel();
    if (pre === p) pre = null;
  };
  function apply(cfg) {
    const next = HUES[cfg?.filter] ?? null;
    ggs.view.effect('greyscale', cfg && !next ? { filter: CSS[cfg.filter] ?? CSS.grey } : null);
    if (next !== keep) {
      keep = next;
      const p = pre;
      ggs.tiles.replay().then(() => drop(p));
    }
  }
  ggs.scripts.greyscale = {
    // only the "Only <colour>" filters redraw tiles; the others are instant
    prepare(cfg) {
      const hue = HUES[cfg.filter];
      if (!hue) return null;
      drop(pre);
      const p = { hue, tiles: ggs.tiles.prerender(img => draw(img, hue)) };
      pre = p;
      return { ready: p.tiles.ready, cancel: () => drop(p) };
    },
    start(cfg) {
      apply(cfg);
      return { update: apply, stop: () => apply(null) };
    },
  };
})();

// ==================== src/scripts/peek/meta.js ====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'peek',
    name: 'Partial view',
    description: 'You only see part of Street View.',
    keywords: ['keyhole', 'spotlight', 'tunnel vision', 'crop', 'letterbox'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      {
        key: 'part',
        label: 'Visible part',
        type: 'select',
        default: 'top',
        choices: [
          { value: 'top', label: 'Top half' },
          { value: 'bottom', label: 'Bottom half' },
          { value: 'left', label: 'Left half' },
          { value: 'right', label: 'Right half' },
          { value: 'centre', label: 'Centre' },
          { value: 'spyglass', label: 'Spyglass' },
          { value: 'strip', label: 'Horizon strip' },
          { value: 'edges', label: 'All but the centre' },
          { value: 'topLeft', label: 'Top-left triangle' },
          { value: 'topRight', label: 'Top-right triangle' },
          { value: 'bottomLeft', label: 'Bottom-left triangle' },
          { value: 'bottomRight', label: 'Bottom-right triangle' },
          { value: 'dvd', label: 'Bouncing DVD window' },
          { value: 'random', label: 'Random each round' },
        ],
      },
    ],
  });
})();

// ==================== src/scripts/peek/main.js ====================================
// Partial view: a paper sheet over Street View (core/view.js) with one hole to look through.
// Each PART is the path of what stays visible in a w x h box. Points E past the edge keep the
// cut's outline out of view. 'dvd' is a window that bounces round the box like an old DVD
// screensaver.
(() => {
  const ggs = globalThis.__ggs;
  const { poly, rect, circle } = ggs.view.shape;
  const E = 40;
  const PARTS = {
    top: (w, h) =>
      poly([
        [-E, -E],
        [w + E, -E],
        [w + E, h / 2],
        [-E, h / 2],
      ]),
    bottom: (w, h) =>
      poly([
        [-E, h / 2],
        [w + E, h / 2],
        [w + E, h + E],
        [-E, h + E],
      ]),
    left: (w, h) =>
      poly([
        [-E, -E],
        [w / 2, -E],
        [w / 2, h + E],
        [-E, h + E],
      ]),
    right: (w, h) =>
      poly([
        [w / 2, -E],
        [w + E, -E],
        [w + E, h + E],
        [w / 2, h + E],
      ]),
    centre: (w, h) => rect(w * 0.3, h * 0.3, w * 0.4, h * 0.4, 14),
    spyglass: (w, h) => circle(w / 2, h / 2, Math.min(w, h) * 0.28),
    strip: (w, h) =>
      poly([
        [-E, h * 0.4],
        [w + E, h * 0.4],
        [w + E, h * 0.6],
        [-E, h * 0.6],
      ]),
    // the whole box with the centre put back: a frame you see the edges through
    edges: (w, h) =>
      poly([
        [-E, -E],
        [w + E, -E],
        [w + E, h + E],
        [-E, h + E],
      ]) + rect(w * 0.2, h * 0.2, w * 0.6, h * 0.6, 14),
    topLeft: (w, h) =>
      poly([
        [-E, -E],
        [w + E, -E],
        [-E, h + E],
      ]),
    topRight: (w, h) =>
      poly([
        [-E, -E],
        [w + E, -E],
        [w + E, h + E],
      ]),
    bottomLeft: (w, h) =>
      poly([
        [-E, -E],
        [w + E, h + E],
        [-E, h + E],
      ]),
    bottomRight: (w, h) =>
      poly([
        [w + E, -E],
        [w + E, h + E],
        [-E, h + E],
      ]),
  };
  const NAMES = [...Object.keys(PARTS), 'dvd'];
  // window size as a share of the box, and speed in px per second along each axis
  const DVD = { w: 0.32, h: 0.3, speed: 160 };

  // The bouncing window: moves by the time since the last frame and turns back at each edge.
  function dvd() {
    let x = null;
    let y = 0;
    let dx = 1;
    let dy = 1;
    let last = 0;
    return (w, h) => {
      const now = performance.now();
      // capped, so it doesn't jump after the tab was hidden
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      const ww = w * DVD.w;
      const wh = h * DVD.h;
      if (x == null) {
        x = Math.random() * (w - ww);
        y = Math.random() * (h - wh);
      }
      x += dx * DVD.speed * dt;
      y += dy * DVD.speed * dt;
      if (x < 0 || x > w - ww) {
        dx = -dx;
        x = Math.max(0, Math.min(w - ww, x));
      }
      if (y < 0 || y > h - wh) {
        dy = -dy;
        y = Math.max(0, Math.min(h - wh, y));
      }
      return rect(x, y, ww, wh, 14);
    };
  }

  function start(cfg) {
    let part = cfg.part;
    let round = null;
    let randomPart = null;
    const pick = () => {
      if (part !== 'random') return part;
      const now = ggs.game.roundKey();
      if (now !== round) {
        round = now;
        randomPart = NAMES[Math.floor(Math.random() * NAMES.length)];
      }
      return randomPart;
    };
    const bounce = dvd();
    const cut = (w, h) => (pick() === 'dvd' ? bounce : (PARTS[pick()] ?? PARTS.top))(w, h);
    const mask = ggs.view.mask({ over: 'pano', look: 'paper', cut });
    return {
      stop: mask.stop,
      update(next) {
        part = next.part;
      },
    };
  }
  ggs.scripts.peek = { start };
})();

// ==================== src/scripts/blank/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'blank',
    name: 'Blank screen',
    description: 'Blacks out everything but the guess map.',
    keywords: ['blackout', 'dark', 'no view', 'map only'],
    section: 'streetview',
    defaultEnabled: false,
    options: [],
  });
})();

// ==================== src/scripts/blank/main.js ===================================
// Blank screen: a ggs.BLANK sheet over the window (core/view.js) with one hole round the guess map
// and its Guess button. The hole follows the map as it grows on hover. Only shown during a round,
// and OGGS's own tab and panels sit above it.
(() => {
  const ggs = globalThis.__ggs;
  const PAD = 2;

  function cut() {
    const r = ggs.view.guessArea();
    return r && ggs.view.shape.rect(r.left - PAD, r.top - PAD, r.width + 2 * PAD, r.height + 2 * PAD, 12);
  }
  // A second sheet in the panorama, under GeoGuessr's map, so Street View never shows through
  // the see-through map.
  const under = () => (ggs.view.guessArea() ? '' : null);
  ggs.scripts.blank = {
    start() {
      const top = ggs.view.mask({ over: 'screen', look: 'blank', cut });
      const below = ggs.view.mask({ over: 'pano', look: 'blank', cut: under });
      return {
        stop() {
          top.stop();
          below.stop();
        },
      };
    },
  };
})();

// ==================== src/scripts/flip/meta.js ====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'flip',
    name: 'Flipped view',
    description: 'Street View mirrored or upside down.',
    keywords: ['mirror', 'upside down', 'reflection', 'rotated'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      {
        key: 'flip',
        label: 'Flip',
        type: 'buttons',
        default: 'mirror',
        choices: [
          { value: 'mirror', label: 'Mirror' },
          { value: 'upside', label: 'Upside down' },
        ],
      },
    ],
  });
})();

// ==================== src/scripts/flip/main.js ====================================
// Flipped view: a CSS transform on the Street View picture, with the controls flipped to match
// (core/view.js): the mouse is mirrored round the view's centre, so dragging follows the cursor
// and click-to-move goes where you clicked, and a mirrored view swaps the turn keys.
(() => {
  const ggs = globalThis.__ggs;
  const FLIPS = { mirror: [true, false], upside: [false, true] };
  function apply(cfg) {
    const [x, y] = cfg ? (FLIPS[cfg.flip] ?? FLIPS.mirror) : [];
    ggs.view.effect('flip', cfg && { transform: `scale(${x ? -1 : 1}, ${y ? -1 : 1})` });
    ggs.view.mirror('flip', cfg && { flipX: x, flipY: y, turn: x });
  }
  ggs.scripts.flip = {
    start(cfg) {
      apply(cfg);
      return { update: apply, stop: () => apply(null) };
    },
  };
})();

// ==================== src/scripts/spin/meta.js ====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'spin',
    name: 'Spinning view',
    description: 'Street View slowly spins.',
    keywords: ['rotate', 'dizzy', 'turning', 'carousel', 'merry go round'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // SECS in main.js: 4 is one turn a minute, 10 one every 2 seconds
      { key: 'speed', label: 'Speed', type: 'slider', min: 1, max: 10, default: 4, marks: ['Less', 'More'] },
    ],
  });
})();

// ==================== src/scripts/spin/main.js ====================================
// Spinning view: the Street View picture turns clockwise (core/view.js). It's scaled up by the
// box's diagonal over its short side so no corner shows. A speed change carries on from the
// current angle.
(() => {
  const ggs = globalThis.__ggs;
  // seconds per turn for each step of the Speed slider (1-10)
  const SECS = [120, 90, 75, 60, 40, 25, 15, 8, 4, 2];

  function start(cfg) {
    // base: degrees turned before `from`
    let speed = cfg.speed;
    let from = performance.now();
    let base = 0;
    const angle = now => (base + ((now - from) * 360) / (SECS[speed - 1] ?? 60) / 1000) % 360;
    ggs.view.effect('spin', {
      transform(now, w, h) {
        const grow = Math.hypot(w, h) / Math.max(1, Math.min(w, h));
        return `rotate(${angle(now).toFixed(2)}deg) scale(${grow.toFixed(3)})`;
      },
    });
    return {
      stop() {
        ggs.view.effect('spin', null);
      },
      update(next) {
        const now = performance.now();
        base = angle(now);
        from = now;
        speed = next.speed;
      },
    };
  }
  ggs.scripts.spin = { start };
})();

// ==================== src/scripts/blink/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'blink',
    name: 'Blink',
    description: 'Street View only shows for a moment.',
    keywords: ['flash', 'glimpse', 'quick look', 'seconds'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // index into MS in main.js
      {
        key: 'shown',
        label: 'Shown for (s)',
        type: 'slider',
        min: 0,
        max: 5,
        default: 4,
        marks: ['0.1', '0.5', '1', '2', '5', '10'],
      },
    ],
  });
})();

// ==================== src/scripts/blink/main.js ===================================
// Blink: each round Street View is covered by a paper sheet (core/view.js). It says "Loading…"
// until the round's tiles show (at least LOADING_MS), then "Get ready" for READY_MS. Then the
// view shows for the chosen time, with a bar counting down, and is covered again until the round
// ends. Switched on mid-round (or after a reload), it goes straight to "Get ready".
(() => {
  const ggs = globalThis.__ggs;
  const MS = [100, 500, 1000, 2000, 5000, 10000]; // by the Shown for slider
  const LOADING_MS = 1000;
  const READY_MS = 1000;
  const NO_TILES_MS = 5000; // a round whose tiles never show up moves on anyway
  // While covered, a stylesheet also makes every Street View picture (any .gm-style but the guess
  // map's) see-through. It applies the moment GeoGuessr adds a new one, before the sheet moves onto
  // it, so a new round or a reload never flashes the view. Opacity keeps tiles loading, unlike
  // visibility. Only during a round, since the results screen's map is a .gm-style too.
  const HIDE_CSS =
    '.gm-style:not([class*="guess-map"] *, [data-qa="guess-map"] *) { opacity: 0 !important; }';
  const BAR_CSS =
    'position:fixed;z-index:2147481000;height:4px;' +
    `background:${ggs.YELLOW};box-shadow:0 -1px 0 ${ggs.INK};pointer-events:none;`;
  const CARD_CSS = `position:fixed;z-index:2147481000;transform:translate(-50%,-50%);flex-direction:column;
    align-items:center;gap:10px;font:800 18px/1 system-ui,sans-serif;letter-spacing:.04em;color:${ggs.INK};
    pointer-events:none;`;
  const CARD_HTML = `<span></span>${ggs.bar('160px')}`;

  function start(cfg) {
    let ms = MS[cfg.shown] ?? 5000;
    let round = null; // { key, since, ready, until }
    let first = true;
    const el = (css, html = '') => {
      const e = Object.assign(document.createElement('div'), { hidden: true });
      ggs.html(e, html);
      e.style.cssText = css;
      e.setAttribute('data-ggs-view', '');
      document.body.append(e);
      return e;
    };
    const bar = el(BAR_CSS);
    const card = el(CARD_CSS, CARD_HTML);
    const word = card.querySelector('span');
    const meter = card.querySelector('b');
    const fill = meter.firstElementChild;
    const hide = Object.assign(document.createElement('style'), { textContent: HIDE_CSS });
    document.head.append(hide);

    // the step a round is on: loading, ready, show or done
    function stepOf(now) {
      if (round.ready == null) {
        const loaded = ggs.view.lastTile() >= round.since || now - round.since >= NO_TILES_MS;
        if (now - round.since < LOADING_MS || !loaded) return 'loading';
        round.ready = now;
      }
      if (now < round.ready + READY_MS) return 'ready';
      round.until ??= round.ready + READY_MS + ms;
      return now < round.until ? 'show' : 'done';
    }

    // a new round starts loading; switched on with Street View already up: straight to "Get ready"
    function syncRound(now) {
      const key = ggs.game.roundKey();
      if (round?.key === key) return;
      round = first && ggs.view.lastTile() > 0 ? { key, since: now, ready: now } : { key, since: now };
      first = false;
    }

    function showCard(r, now) {
      word.textContent = step === 'loading' ? 'Loading…' : 'Get ready';
      meter.style.visibility = step === 'ready' ? 'visible' : 'hidden';
      fill.style.width = `${Math.min(100, ((now - round.ready) / READY_MS) * 100) || 0}%`;
      Object.assign(card.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px` });
      card.style.display = 'flex'; // not `hidden`: the inline display would beat it
    }

    function showBar(r, now) {
      const width = (r.width * (round.until - now)) / ms;
      Object.assign(bar.style, { left: `${r.left}px`, top: `${r.bottom - 4}px`, width: `${width}px` });
      bar.hidden = false;
    }

    let step = 'loading';
    function tick() {
      bar.hidden = true;
      card.style.display = 'none';
      if (!ggs.maps.guessMapElement()) return;
      const now = performance.now();
      syncRound(now);
      step = stepOf(now);
      const r = ggs.view.panoElement()?.getBoundingClientRect();
      if (!r) return;
      if (step === 'loading' || step === 'ready') showCard(r, now);
      else if (step === 'show') showBar(r, now);
    }

    // Covered whenever it isn't surely this round's show time, including with no guess map, so
    // a round that starts showing before its map is up stays covered.
    const covered = () =>
      !round || !ggs.maps.guessMapElement() || round.key !== ggs.game.roundKey() || step !== 'show';
    const mask = ggs.view.mask({ over: 'pano', look: 'paper', cut: () => (covered() ? '' : null) });
    const run = () => {
      tick();
      hide.disabled = !(covered() && ggs.maps.guessMapElement());
    };
    const timer = setInterval(run, 30);
    run();
    return {
      stop() {
        clearInterval(timer);
        mask.stop();
        bar.remove();
        card.remove();
        hide.remove();
      },
      update(next) {
        ms = MS[next.shown] ?? 5000;
      },
    };
  }
  ggs.scripts.blink = { start };
})();

// ==================== src/scripts/ascii/meta.js ===================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'ascii',
    name: 'ASCII cam',
    description: 'Street View drawn in text characters.',
    keywords: ['characters', 'letters', 'matrix', 'terminal', 'retro'],
    section: 'streetview',
    defaultEnabled: false,
    // they re-upload tiles later, past this filter
    excludes: ['minecraft', 'lying-signs', 'gradient'],
    options: [
      {
        key: 'look',
        label: 'Look',
        type: 'buttons',
        default: 'white',
        choices: [
          { value: 'white', label: 'Black and white' },
          { value: 'colour', label: 'Colour' },
        ],
      },
    ],
  });
})();

// ==================== src/scripts/ascii/main.js ===================================
// ASCII cam: every Street View tile (via core/tiles.js) is redrawn as text. The tile is shrunk
// to one pixel per character cell and each cell gets a character by its brightness: black on
// white, or coloured on a dark background.
// Only the picture uploaded to WebGL changes. Nothing is read from or sent anywhere.
// prepare(cfg) draws the panorama on screen ahead (core/tiles.js prerender), for Chaos mode.
(() => {
  const ggs = globalThis.__ggs;
  const RAMP = ' .:-=+*#%@'; // darkest to brightest
  const ACROSS = 64; // characters across a zoom-3 (45°) tile
  const BG = '#0b0a12';
  const PAPER = '#ffffff';
  const INK = '#111111';
  let active = null;
  let pre = null; // { look, tiles } drawn ahead by prepare

  // Characters per tile, the same size on screen at every zoom: one zoom step in halves the
  // angle a tile covers, so it gets half the characters. At least 4 px each.
  const across = (z, w) => Math.max(2, Math.min(w / 4, Math.round(ACROSS * 2 ** (3 - z))));

  // White characters, one per RAMP entry, side by side in a strip. Made once per cell size.
  const atlases = new Map();
  function atlas(cw, ch) {
    const key = `${cw}x${ch}`;
    if (atlases.has(key)) return atlases.get(key);
    const a = new OffscreenCanvas(Math.ceil(cw) * RAMP.length, Math.ceil(ch));
    const g = a.getContext('2d');
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.round(ch * 0.92)}px ui-monospace, Menlo, Consolas, monospace`;
    [...RAMP].forEach((c, i) => {
      g.fillText(c, (i + 0.5) * Math.ceil(cw), ch / 2);
    });
    if (atlases.size > 12) atlases.clear();
    atlases.set(key, a);
    return a;
  }

  // RAMP index for the pixel at i, by its brightness
  function charIndex(px, i, paper) {
    let light = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    if (paper) light = 1 - light; // black on white: dark cells get the dense characters
    return Math.min(RAMP.length - 1, Math.round(light ** 0.8 * (RAMP.length - 1)));
  }

  const small = new OffscreenCanvas(1, 1);
  function draw(source, z, look = active.look) {
    const w = source.width || source.naturalWidth || 512;
    const h = source.height || source.naturalHeight || 512;
    const nx = across(z, w);
    const cw = w / nx;
    const ny = Math.max(1, Math.round(h / (cw * 1.6))); // characters are taller than wide
    const ch = h / ny;
    small.width = nx;
    small.height = ny;
    const s = small.getContext('2d', { willReadFrequently: true });
    s.imageSmoothingQuality = 'high';
    s.drawImage(source, 0, 0, nx, ny);
    const px = s.getImageData(0, 0, nx, ny).data;

    // characters drawn once, then coloured (source-in keeps only the glyphs)
    const paper = look === 'white';
    const glyphs = new OffscreenCanvas(w, h);
    const g = glyphs.getContext('2d');
    const strip = atlas(cw, ch);
    const sw = Math.ceil(cw);
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const c = charIndex(px, (y * nx + x) * 4, paper);
        if (c) g.drawImage(strip, c * sw, 0, sw, strip.height, x * cw, y * ch, cw, ch);
      }
    g.globalCompositeOperation = 'source-in';
    if (paper) {
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
    } else {
      g.imageSmoothingEnabled = false;
      g.filter = 'saturate(1.3) brightness(1.6)'; // dim cells would vanish on the dark background
      g.drawImage(small, 0, 0, w, h);
    }

    const out = new OffscreenCanvas(w, h);
    const o = out.getContext('2d');
    o.fillStyle = paper ? PAPER : BG;
    o.fillRect(0, 0, w, h);
    o.drawImage(glyphs, 0, 0);
    return out;
  }

  // A tile drawn ahead is used only while it's still a plain picture. An earlier filter that
  // changes a tile hands on a canvas instead.
  const ahead = (rec, source) =>
    pre?.look === active.look && source instanceof HTMLImageElement ? pre.tiles.get(rec.url) : null;
  // order 3: after gradient (2)
  ggs.tiles.filter(
    (rec, source) => (active && rec.key ? (ahead(rec, source) ?? draw(source, rec.key.z)) : source),
    3,
  );

  const drop = p => {
    p?.tiles.cancel();
    if (pre === p) pre = null;
  };
  ggs.scripts.ascii = {
    prepare(cfg) {
      drop(pre);
      const tiles = ggs.tiles.prerender((img, k) => draw(img, k.z, cfg.look));
      const p = { look: cfg.look, tiles };
      pre = p;
      return { ready: p.tiles.ready, cancel: () => drop(p) };
    },
    start(cfg) {
      active = cfg;
      const p = pre;
      ggs.tiles.replay().then(() => drop(p)); // only the first replay needs them
      return {
        stop() {
          active = null;
          ggs.tiles.replay();
        },
        update(next) {
          const changed = next.look !== active.look;
          active = next;
          if (changed) ggs.tiles.replay();
        },
      };
    },
  };
})();

// ==================== src/scripts/compass/meta.js =================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'compass',
    name: 'Compass lock',
    description: 'Stuck facing one direction.',
    keywords: ['north', 'heading', 'bearing', 'fixed direction'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      {
        key: 'dir',
        label: 'Facing',
        type: 'buttons',
        default: 'n',
        choices: [
          { value: 'n', label: 'North' },
          { value: 'e', label: 'East' },
          { value: 's', label: 'South' },
          { value: 'w', label: 'West' },
        ],
      },
    ],
  });
})();

// ==================== src/scripts/compass/main.js =================================
// Compass lock: every panorama faces the chosen compass direction, level, and can't be turned
// (core/lock.js's pan lock at that heading). Moving still works.
(() => {
  const ggs = globalThis.__ggs;
  const HEADING = { n: 0, e: 90, s: 180, w: 270 };
  const face = cfg => ggs.lock.face('compass', cfg ? (HEADING[cfg.dir] ?? 0) : null);
  ggs.scripts.compass = {
    start(cfg) {
      face(cfg);
      return { update: face, stop: () => face(null) };
    },
  };
})();

// ==================== src/scripts/eye/meta.js =====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'eye',
    name: 'Scream to look',
    description: 'Street View only opens when you make noise.',
    keywords: ['shout', 'yell', 'microphone', 'volume'],
    section: 'misc',
    defaultEnabled: false,
    mic: true, // can't be switched on while the microphone is blocked
    options: [
      // how quiet a sound still opens the eye a crack: 5 is normal talking
      {
        key: 'sensitivity',
        label: '',
        type: 'slider',
        min: 1,
        max: 10,
        default: 5,
        marks: ['Louder', 'Quieter'],
      },
    ],
  });
})();

// ==================== src/scripts/eye/main.js =====================================
// Scream to look: a paper sheet over Street View (core/view.js) with one eye-shaped hole, shut
// when it's quiet. Loudness opens it: a little noise a crack, a scream all the way. It opens
// smoothly and snaps shut. The sound is only measured (an AnalyserNode in this page), never
// recorded or sent. Without a microphone, or when it's refused, the eye stays open.
(() => {
  const ggs = globalThis.__ggs;
  const RANGE_DB = 25; // from a crack to wide open
  const SHUT_STEP = 0.15; // closing speed, per frame
  const GESTURES = ['pointerdown', 'keydown'];

  // the opening between the lids: two curves from far past the sides, apart by `open` (0..1)
  function lids(w, h, open) {
    const n = v => Math.round(v);
    const y = h / 2;
    const bulge = 1.5 * h * open;
    const l = -0.3 * w;
    const r = 1.3 * w;
    return (
      `M${n(l)} ${n(y)}Q${n(w / 2)} ${n(y - bulge)} ${n(r)} ${n(y)}` +
      `Q${n(w / 2)} ${n(y + bulge)} ${n(l)} ${n(y)}Z`
    );
  }

  function start(cfg) {
    let sensitivity = cfg.sensitivity ?? 5;
    let open = 0;
    let stopped = false;
    let stream = null;
    let audio = null;
    let analyser = null;
    let track = null;
    let raf = 0;
    // switched itself off: its message stays for the popup to show
    let blocked = false;
    const status = text => ggs.status('eye', text);
    status('');

    // No sheet unless the microphone is really heard, so silence from a paused page or a
    // lost microphone never keeps the view covered.
    const hearing = () =>
      analyser && audio.state === 'running' && track?.readyState === 'live' && !track.muted;
    const mask = ggs.view.mask({
      over: 'pano',
      look: 'paper',
      cut: (w, h) => (!hearing() || open > 0.98 ? null : lids(w, h, open)),
    });

    const resume = () => {
      audio?.resume().catch(() => {});
    };
    const onState = () => {
      if (stopped) return;
      const running = audio.state === 'running';
      for (const t of GESTURES) window[running ? 'removeEventListener' : 'addEventListener'](t, resume, true);
      status(running ? micState() : 'Click the page to start listening, the eye is open until then');
    };
    function micState() {
      if (track.readyState !== 'live') return 'Microphone lost, so the eye stays open';
      if (track.muted) return 'Microphone muted, so the eye stays open';
      return 'Listening';
    }

    const buf = new Float32Array(1024);
    function frame() {
      raf = requestAnimationFrame(frame);
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const db = 10 * Math.log10(sum / buf.length + 1e-12);
      const floor = -20 - 3 * sensitivity; // 5: normal talking opens it a crack
      const want = Math.max(0, Math.min(1, (db - floor) / RANGE_DB));
      open = want > open ? open + (want - open) * 0.3 : Math.max(want, open - SHUT_STEP);
    }

    // refused: it switches itself off rather than stay on doing nothing
    function micFailed(err) {
      if (err?.name === 'NotAllowedError') {
        blocked = true;
        ggs.saveSetting('eye', { enabled: false });
        status('Microphone blocked, so it was switched off');
      } else {
        status('No microphone, so the eye stays open');
      }
    }

    function listen() {
      audio = new AudioContext();
      ggs.radio?.exempt?.(audio); // radio mode mustn't silence it
      const a = audio.createAnalyser();
      a.fftSize = buf.length;
      audio.createMediaStreamSource(stream).connect(a);
      analyser = a;
      track = stream.getAudioTracks()[0];
      for (const t of ['ended', 'mute', 'unmute']) track?.addEventListener(t, onState);
      audio.addEventListener('statechange', onState);
      onState();
      frame();
    }

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
      } catch (err) {
        mask.stop();
        if (!stopped) micFailed(err);
        return;
      }
      if (stopped) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      listen();
    })();

    return {
      stop() {
        stopped = true;
        cancelAnimationFrame(raf);
        mask.stop();
        for (const t of GESTURES) window.removeEventListener(t, resume, true);
        if (stream) for (const t of stream.getTracks()) t.stop();
        audio?.close().catch(() => {});
        if (!blocked) status('');
      },
      update(next) {
        sensitivity = next.sensitivity ?? 5;
      },
    };
  }
  ggs.scripts.eye = { start };
})();

// ==================== src/scripts/lag/meta.js =====================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'lag',
    name: 'Lag',
    description: 'A terrible connection.',
    keywords: ['slow', 'laggy', 'latency', 'freeze', 'buffering', 'ping'],
    section: 'misc',
    defaultEnabled: false,
    options: [
      { key: 'level', label: '', type: 'slider', min: 1, max: 10, default: 4, marks: ['Less', 'More'] },
    ],
  });
})();

// ==================== src/scripts/lag/looks.js ====================================
// Fake lag's looks: the overlay's styles, the spinners, loading-bar behaviours and labels, and
// the random helpers they use.
(() => {
  const ggs = globalThis.__ggs;
  const between = (lo, hi) => lo + Math.random() * (hi - lo);
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const roll = p => Math.random() < p;

  const CSS = `
    :host { all: initial; position: fixed; inset: 0; z-index: 2147481000; pointer-events: none;
            font: 600 13px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .lag { position: absolute; translate: -50% -50%; animation: in .2s ease-out; transition: opacity .25s; }
    .out { opacity: 0; }
    @keyframes in { from { opacity: 0; } }
    @keyframes turn { to { transform: rotate(360deg); } }
    @keyframes fade { from { opacity: 1; } to { opacity: .15; } }
    @keyframes hop { 0%, 60%, 100% { transform: none; } 30% { transform: translateY(-8px); } }
    @keyframes flip {
      0%, 40% { transform: rotate(0); }
      50%, 90% { transform: rotate(180deg); }
      100% { transform: rotate(360deg); } }
    @keyframes orbit {
      0% { transform: rotate(225deg); opacity: 1; animation-timing-function: ease-out; }
      7% { transform: rotate(345deg); animation-timing-function: linear; }
      30% { transform: rotate(455deg); animation-timing-function: ease-in-out; }
      39% { transform: rotate(690deg); animation-timing-function: linear; }
      70% { transform: rotate(815deg); opacity: 1; animation-timing-function: ease-out; }
      75% { transform: rotate(945deg); animation-timing-function: ease-out; }
      76%, 100% { transform: rotate(945deg); opacity: 0; } }
    @keyframes dash {
      0% { stroke-dasharray: 1 150; stroke-dashoffset: 0; }
      50% { stroke-dasharray: 90 150; stroke-dashoffset: -35; }
      100% { stroke-dasharray: 90 150; stroke-dashoffset: -124; } }
    .shade { filter: drop-shadow(0 1px 3px rgba(0, 0, 0, .55)); }
    .dark { background: rgba(28, 26, 46, .82); color: #fff; box-shadow: 0 6px 18px -6px rgba(0, 0, 0, .6); }
    .ring { width: 46px; height: 46px; border-radius: 50%; border: 5px solid rgba(255, 255, 255, .25);
            border-top-color: #fff; box-sizing: border-box; animation: turn .8s linear infinite; }
    .wheel { width: 56px; height: 56px; border-radius: 14px; }
    .wheel span { position: absolute; left: 50%; top: 50%; width: 4px; height: 12px; margin: -6px -2px;
                  border-radius: 2px; background: #fff; animation: fade .9s linear infinite; }
    .dots { display: flex; gap: 7px; padding: 13px 16px; border-radius: 999px; }
    .dots i { width: 9px; height: 9px; border-radius: 50%; background: ${ggs.YELLOW};
              animation: hop 1s ease-in-out infinite; }
    .dots i:nth-child(2) { animation-delay: .15s; }
    .dots i:nth-child(3) { animation-delay: .3s; }
    .glass { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font-size: 26px; }
    .glass b { animation: flip 2s ease-in-out infinite; }
    .win { width: 48px; height: 48px; }
    .win i { position: absolute; inset: 0; animation: orbit 5.5s infinite both; }
    .win i::after { content: ''; position: absolute; left: 50%; top: 0; width: 6px; height: 6px; margin-left: -3px;
                    border-radius: 50%; background: #fff; }
    .tube { width: 68px; height: 68px; animation: turn 1.4s linear infinite; }
    .tube circle { fill: none; stroke: #fff; stroke-width: 4; stroke-linecap: round;
                   animation: dash 1.4s ease-in-out infinite; }
    .pill { display: flex; align-items: center; gap: 9px; padding: 8px 15px 8px 11px; border-radius: 999px;
            white-space: nowrap; }
    .pill i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, .3);
              border-top-color: ${ggs.YELLOW}; box-sizing: border-box; animation: turn .8s linear infinite; }
    .pct { width: 60px; height: 60px; display: grid; place-items: center; border-radius: 50%; font-size: 14px; }
    .pct::before { content: ''; position: absolute; inset: 6px; border-radius: 50%;
                   border: 3px solid rgba(255, 255, 255, .2); border-left-color: ${ggs.YELLOW};
                   animation: turn 1.1s linear infinite; }
    .ping { padding: 6px 11px; border-radius: 6px; font: 700 12px/1 ui-monospace, Menlo, Consolas, monospace;
            white-space: nowrap; }
    .ping b { color: #ff6b5b; }
    .ping .ok { color: ${ggs.YELLOW}; }
    .card { width: 230px; padding: 12px 14px; background: ${ggs.PAPER}; color: ${ggs.INK}; border: 2px solid ${ggs.INK};
            border-radius: 10px; box-shadow: 4px 4px 0 rgba(28, 26, 46, .35); }
    .card p { margin: 0 0 8px; font-weight: 800; }
    .card span { float: right; font-variant-numeric: tabular-nums; }
    .card small { display: block; font-size: 11px; opacity: .6; }
    .card b { margin-bottom: 6px; }
    .bar { display: block; height: 100%; width: 0; background: ${ggs.YELLOW}; transition: width .15s; }
    .top { position: absolute; height: 4px; overflow: hidden; }
    .top .bar { box-shadow: 0 0 10px ${ggs.YELLOW}; }
    .badge { padding: 5px 9px; border-radius: 5px; font-size: 12px; }
    .badge b { color: ${ggs.YELLOW}; }
    .fog { position: absolute; background: rgba(255, 255, 255, .42); backdrop-filter: saturate(.4);
           animation: in .6s; transition: opacity .25s; }
    .dialog { width: 340px; padding: 22px 24px 18px; background: #fff; color: #202124; border-radius: 8px;
              pointer-events: auto; box-shadow: 0 8px 28px rgba(0, 0, 0, .35);
              font: 400 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .dialog h1 { margin: 0 0 10px; font-size: 16px; font-weight: 500; }
    .dialog p { margin: 0 0 6px; color: #5f6368; }
    .dialog div { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
    .dialog button { font: 500 13px system-ui, sans-serif; padding: 8px 16px; border-radius: 4px; cursor: pointer;
                     border: 1px solid #dadce0; background: #fff; color: #1a73e8; }
    .dialog button.main { background: #1a73e8; border-color: #1a73e8; color: #fff; }
  `;
  // Spinners: html, and an optional live(el, ep) for ones whose text changes.
  const wheelSpokes = Array.from(
    { length: 12 },
    (_, i) =>
      `<span style="transform: rotate(${i * 30}deg) translateY(-15px); ` +
      `animation-delay: ${(i * 0.075 - 0.9).toFixed(3)}s"></span>`,
  ).join('');
  const windowsDots = [0, 1, 2, 3, 4].map(i => `<i style="animation-delay: ${i * 0.24}s"></i>`).join('');
  const SPINNERS = {
    ring: { html: '<div class="lag shade ring"></div>' },
    wheel: { html: `<div class="lag dark wheel">${wheelSpokes}</div>` },
    dots: { html: '<div class="lag dark dots"><i></i><i></i><i></i></div>' },
    glass: { html: '<div class="lag dark glass"><b>⌛</b></div>' },
    windows: { html: `<div class="lag shade win">${windowsDots}</div>` },
    tube: { html: '<svg class="lag shade tube" viewBox="0 0 50 50"><circle cx="25" cy="25" r="20"/></svg>' },
    reconnect: { html: '<div class="lag dark pill"><i></i><span>Reconnecting…</span></div>' },
    server: { html: '<div class="lag dark pill"><i></i><span>Waiting for server…</span></div>' },
    retry: {
      html: '<div class="lag dark pill"><i></i><span>Connection lost. Retrying in 3…</span></div>',
      live(el, ep) {
        let n = 3;
        ep.every(1000, () => {
          n = n > 1 ? n - 1 : 3;
          el.querySelector('span').textContent = `Connection lost. Retrying in ${n}…`;
        });
      },
    },
    percent: {
      html: '<div class="lag dark pct">0%</div>',
      live(el, ep) {
        let p = Math.floor(between(0, 40));
        ep.every(300, () => {
          if (roll(0.6)) p = Math.min(99, p + Math.floor(between(1, 6)));
          el.firstChild.textContent = `${p}%`;
        });
      },
    },
  };
  const FREEZE_SPINNERS = ['ring', 'wheel', 'windows', 'tube', 'server', 'reconnect'];
  // Loading-bar progress per tick (percent): stuck at 99, slipping back now and then, or starting
  // over.
  const BARS = {
    stall: p => Math.min(99, p + between(1, 7)),
    back: p => (roll(0.08) ? Math.max(0, p - between(10, 30)) : Math.min(97, p + between(0, 5))),
    restart: p => (p > 85 ? 0 : p + between(1, 6)),
  };
  const LABELS = ['Loading panorama…', 'Downloading tiles…', 'Syncing round…', 'Buffering…'];

  ggs.lag ??= {};
  Object.assign(ggs.lag, { between, lerp, pick, roll, CSS, SPINNERS, FREEZE_SPINNERS, BARS, LABELS });
})();

// ==================== src/scripts/lag/view.js =====================================
// Fake lag's hold on Street View itself: whether a round is on, where the panorama is, chunky
// or grey tiles while loading is faked, and the panorama object (for rubber-banding and stutter).
(() => {
  const ggs = globalThis.__ggs;
  const inRound = () => !!ggs.maps.guessMapElement() && !!ggs.view.panoElement();
  const panoRect = () => ggs.view.panoElement()?.getBoundingClientRect() ?? null;

  // ---- chunky tiles (core/tiles.js) ----
  // While `chunk` is set, each tile is drawn from a copy `chunk` times smaller, and a few are left
  // grey or blurred as if still loading.
  // A whole-texture upload gets the small copy itself, sized to a power of two (so WebGL 1 can
  // still mipmap and wrap it) and magnified NEAREST. That is next to free, where a full-size copy
  // of every tile stalled the game for up to a second. LINEAR (the default, and what Street View
  // uses) comes back with the full tile. It isn't read back with gl.getTexParameter, which waits
  // for the GPU process.
  // Partial uploads (texSubImage2D, or a mip level) must keep their size, so they get a full-size
  // copy.
  let chunk = 0;
  let greyShare = 0;
  const GREY = '#8e9094';
  const pot = n => 2 ** Math.max(0, Math.round(Math.log2(n)));
  const sharp = new WeakSet(); // textures drawn NEAREST
  function nearest(rec, on) {
    const { gl, tex, target } = rec;
    if (on === sharp.has(tex)) return;
    const prev = gl.getParameter(ggs.glBinding(gl, target)[1]);
    gl.bindTexture(target, tex);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, on ? gl.NEAREST : gl.LINEAR);
    gl.bindTexture(target, prev);
    if (on) sharp.add(tex);
    else sharp.delete(tex);
  }
  // One canvas per size, reused. A whole-texture upload copies it before the filter runs again,
  // and nothing after this filter keeps it, so hundreds of tiles don't leave hundreds of canvases.
  const scratches = new Map();
  function scratch(w, h) {
    const key = `${w}x${h}`;
    if (!scratches.has(key)) {
      const c = new OffscreenCanvas(w, h);
      c.getContext('2d').globalCompositeOperation = 'copy'; // each tile replaces the last
      scratches.set(key, c);
    }
    return scratches.get(key);
  }
  function lowRes(rec, source) {
    const w = source.naturalWidth || source.width || 512;
    const h = source.naturalHeight || source.height || 512;
    const whole = rec.name === 'texImage2D' && rec.args[1] === 0;
    const r = Math.random();
    const grey = r < greyShare;
    const blurry = !grey && r < 2 * greyShare;
    const k = blurry ? 48 : chunk;
    const size = n => (grey ? 1 : whole ? pot(n / k) : Math.max(1, Math.round(n / k)));
    const small = whole ? scratch(size(w), size(h)) : new OffscreenCanvas(size(w), size(h));
    const g = small.getContext('2d');
    if (grey) {
      g.fillStyle = GREY;
      g.fillRect(0, 0, 1, 1);
    } else {
      g.drawImage(source, 0, 0, small.width, small.height);
    }
    if (whole) {
      nearest(rec, !grey && !blurry);
      return small;
    }
    const out = new OffscreenCanvas(w, h);
    const o = out.getContext('2d');
    o.imageSmoothingEnabled = blurry;
    o.drawImage(small, 0, 0, w, h);
    return out;
  }
  ggs.tiles.filter((rec, source) => {
    if (chunk) return lowRes(rec, source);
    if (sharp.has(rec.tex)) nearest(rec, false);
    return source;
  }, 5); // after greyscale (4)

  // Sets the tiles' coarseness (`chunk` times smaller, 0 for normal) and how many are left grey
  // or blurred, then redraws the tiles already on screen.
  function setChunky(size, grey = greyShare) {
    chunk = size;
    greyShare = grey;
    ggs.tiles.replay();
  }
  const chunky = {
    start: setChunky,
    // halves the coarseness, like tiles coming in at a better resolution
    sharpen: grey => setChunky(Math.max(2, chunk >> 1), grey),
    end: () => setChunky(0, 0),
  };

  // ---- panoramas, for rubber-banding and stutter ----
  ggs.lag ??= {};
  ggs.lag.onMove = null; // the running script's pano_changed handler
  ggs.maps.hook('StreetViewPanorama', p => {
    window.google.maps.event.addListener(p, 'pano_changed', () => ggs.lag.onMove?.(p));
  });
  const pano = () => ggs.maps.panoramaAt(ggs.view.panoElement());

  Object.assign(ggs.lag, { inRound, panoRect, chunky, pano });
})();

// ==================== src/scripts/lag/input.js ====================================
// Fake lag's Street View input queue: real input to the panorama is held during a freeze, or
// sent `delay` ms late. Held input is always sent, never lost: all at once when the freeze ends,
// and anything left when the script stops.
(() => {
  const ggs = globalThis.__ggs;
  const INPUT = [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'mousedown',
    'mousemove',
    'mouseup',
    'click',
    'dblclick',
    'contextmenu',
    'wheel',
    'keydown',
    'keyup',
  ];
  // Street View's own keys (as core/lock.js)
  const KEYS = [
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'w',
    'a',
    's',
    'd',
    'W',
    'A',
    'S',
    'D',
    '+',
    '-',
    '=',
    '_',
    'z',
    'x',
    'Z',
    'X',
    'Backspace',
  ];
  // Input events kept during one freeze. Mouse moves past this are dropped.
  const MAX_HELD = 500;

  // Starts listening; freezes nest (each freeze() needs its own thaw()).
  function heldInput() {
    let freezes = 0;
    let delay = 0;
    // Real (trusted) events only, so the copies sent below, and other scripts' copies, pass.
    const queue = []; // { e: a copy, target, at, due }, in order
    let pump = 0;
    let pressed = false;
    function wanted(e) {
      if (!e.isTrusted || !ggs.lag.inRound()) return false;
      if (e.type.startsWith('key')) return wantedKey(e);
      const t = e.target;
      if (pressed) return true;
      return !!ggs.view.panoElement()?.contains(t) && !t.closest?.('[data-ggs-view], [data-ggs-ui]');
    }
    const wantedKey = e =>
      KEYS.includes(e.key) &&
      !ggs.isTyping(e) &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !ggs.maps.guessMapElement()?.contains(e.target);
    // a held press: its drag and release are held too, wherever they go
    function trackPress(e, take) {
      if (!e.isTrusted) return;
      if (e.type === 'pointerdown' || e.type === 'mousedown') pressed = !!take;
      // The release ends it, after the rest of its sequence (mouseup, click) in this task. On
      // pointerup too, since a held pointerdown means the browser sends no mouseup at all.
      if (/^(pointerup|mouseup|pointercancel)$/.test(e.type)) {
        setTimeout(() => {
          pressed = false;
        });
      }
    }
    function hold(e) {
      const take = (freezes || delay || queue.length) && wanted(e);
      trackPress(e, take);
      if (!take) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (queue.length > MAX_HELD && e.type.endsWith('move')) return;
      const now = performance.now();
      const due = freezes ? Infinity : Math.max(now + delay, queue.at(-1)?.due ?? 0);
      queue.push({ e: ggs.view.copyEvent(e), target: e.target, at: now, due });
      run();
    }
    const send = q => {
      if (q.target.isConnected) q.target.dispatchEvent(q.e);
    };
    function run() {
      clearTimeout(pump);
      const now = performance.now();
      while (queue.length && queue[0].due <= now) send(queue.shift());
      if (queue.length && queue[0].due < Infinity) pump = setTimeout(run, queue[0].due - now);
    }
    // A freeze ended: everything held happens at once, squeezed into under half a second.
    function release() {
      const held = queue.filter(q => q.due === Infinity);
      const now = performance.now();
      const t0 = held[0]?.at;
      const span = (held.at(-1)?.at ?? 0) - t0;
      for (const q of held) q.due = now + (q.at - t0) * Math.min(0.15, 400 / (span || 1));
      run();
    }
    const opts = { capture: true, passive: false };
    for (const t of INPUT) window.addEventListener(t, hold, opts);

    return {
      freeze() {
        freezes++;
      },
      thaw() {
        freezes--;
        if (!freezes) release();
      },
      setDelay(ms) {
        delay = ms;
      },
      stop() {
        for (const t of INPUT) window.removeEventListener(t, hold, opts);
        clearTimeout(pump);
        queue.splice(0).forEach(send); // anything still held goes now, in order
      },
    };
  }

  ggs.lag ??= {};
  ggs.lag.heldInput = heldInput;
})();

// ==================== src/scripts/lag/effects.js ==================================
// Fake lag's episodes: each one shows its spinners, bars or readouts, or gets in the way, and
// undoes all of it when it ends on its own timer. EFFECTS lists what an episode can be.
(() => {
  const ggs = globalThis.__ggs;
  const L = ggs.lag;
  const { between, lerp, pick, roll, SPINNERS, FREEZE_SPINNERS, BARS, LABELS } = L;

  // Episodes drawn into `root` (the overlay's shadow root); freezes and input delay go to `input`
  // (input.js).
  function effects(root, input) {
    const running = new Set();

    // A random spot over the panorama, away from its edges and outside the guess map's area.
    function spot() {
      const r = L.panoRect();
      const g = ggs.view.guessArea();
      if (!r || r.width < 200) return null;
      for (let i = 0; i < 12; i++) {
        const x = between(r.left + r.width * 0.15, r.right - r.width * 0.15);
        const y = between(r.top + r.height * 0.15, r.bottom - r.height * 0.2);
        if (!g || x < g.left - 90 || x > g.right + 90 || y < g.top - 50 || y > g.bottom + 50) return [x, y];
      }
      return null;
    }

    // ---- episodes: each owns its timers, elements and undo steps, and ends after its time ----
    function episode(id, ms) {
      const ep = { id, timers: [], els: [], undo: [] };
      ep.after = (t, fn) => ep.timers.push(setTimeout(fn, t));
      ep.every = (t, fn) => ep.timers.push(setInterval(fn, t));
      ep.finally = fn => ep.undo.push(fn);
      ep.show = (html, at, style = {}) => {
        const t = document.createElement('template');
        ggs.html(t, html);
        const el = t.content.firstElementChild;
        if (at) Object.assign(el.style, { left: `${at[0]}px`, top: `${at[1]}px` });
        Object.assign(el.style, style);
        root.append(el);
        ep.els.push(el);
        return el;
      };
      ep.end = () => {
        if (!running.delete(ep)) return;
        ep.timers.forEach(clearTimeout); // clears intervals too
        fadeOut(ep.els);
        undo(ep.undo);
      };
      running.add(ep);
      ep.after(ms, ep.end);
      return ep;
    }
    function fadeOut(els) {
      for (const el of els) {
        el.classList.add('out');
        setTimeout(() => el.remove(), 260);
      }
    }
    function undo(steps) {
      for (const fn of steps) {
        try {
          fn();
        } catch (err) {
          ggs.log('lag: undo failed', err);
        }
      }
    }
    const busy = id => [...running].some(ep => ep.id === id);
    const endAll = () => {
      for (const ep of [...running]) ep.end();
    };

    function spinner(ep, name = pick(Object.keys(SPINNERS)), at = spot()) {
      if (!at) return;
      const s = SPINNERS[name];
      const el = ep.show(s.html, at);
      s.live?.(el, ep);
    }
    function showPing(ep, ms = between(400, 1500)) {
      const r = L.panoRect();
      if (!r) return;
      const html =
        '<div class="lag dark ping">' + 'PING <b>0</b> ms · LOSS <b>0</b>% · FPS <b class="ok">0</b></div>';
      const el = ep.show(html, [r.left + r.width / 2, r.top + 70]);
      const [ping, loss, fps] = el.querySelectorAll('b');
      const tick = () => {
        ping.textContent = Math.round(ms * between(0.7, 1.4));
        loss.textContent = Math.round(between(4, 45));
        fps.textContent = Math.round(between(3, 19));
      };
      tick();
      ep.every(350, tick);
    }

    // ---- the effects ----
    function spinners(ep, k) {
      const n = 1 + (roll(k.s * k.s * 0.6) ? 1 : 0) + (roll(k.hard * 0.4) ? 1 : 0);
      const names = Object.keys(SPINNERS)
        .sort(() => Math.random() - 0.5)
        .slice(0, n);
      for (const name of names) spinner(ep, name);
    }
    function loadingBar(ep) {
      const step = BARS[pick(Object.keys(BARS))];
      const r = L.panoRect();
      let el;
      let at;
      let label = null;
      if (roll(0.5)) at = spot();
      if (at) {
        const text = pick(LABELS);
        const speed = pick(['12 KB/s', '3 KB/s', '0 KB/s']);
        el = ep.show(
          `<div class="lag card"><p>${text}</p>${ggs.bar()}<span>0%</span>` + `<small>${speed}</small></div>`,
          at,
        );
        label = el.querySelector('p');
        label.dataset.text = text;
      } else if (r) {
        el = ep.show('<div class="top"><i class="bar"></i></div>', [r.left, r.top], {
          width: `${r.width}px`,
        });
      }
      if (!el) return;
      const bar = el.querySelector('i');
      const pct = el.querySelector('span');
      let p = 0;
      ep.every(150, () => {
        const was = p;
        p = step(p);
        bar.style.width = `${p}%`;
        if (pct) pct.textContent = `${Math.floor(p)}%`;
        if (label && p < was - 40) label.textContent = 'Retrying…';
        else if (label && p > 30) label.textContent = label.dataset.text;
      });
    }
    // sharpens in steps, like tiles coming in at better resolutions
    function blocky(ep, k, ms) {
      L.chunky.start(Math.round(lerp(10, 40, k.s * k.s)), lerp(0.04, 0.25, k.s * k.s));
      ep.after(ms * 0.55, () => L.chunky.sharpen(0));
      ep.after(ms * 0.8, () => L.chunky.sharpen());
      ep.finally(L.chunky.end);
      if (roll(0.5)) spinner(ep, pick(['ring', 'percent', 'tube']));
    }
    function lowQuality(ep, k, ms) {
      const r = L.panoRect();
      const badge =
        r &&
        ep.show('<div class="lag dark badge">Quality: Auto <b>144p</b></div>', [r.right - 120, r.top + 70]);
      const steps = [
        ['144p', lerp(4, 9, k.s * k.s)],
        ['240p', 4],
        ['480p', 1.5],
      ];
      steps.forEach(([q, px], i) => {
        ep.after((ms * i) / 3, () => {
          ggs.view.effect('lag-quality', { filter: `blur(${px}px) saturate(.85)` });
          if (badge) badge.querySelector('b').textContent = q;
        });
      });
      ep.finally(() => ggs.view.effect('lag-quality', null));
    }
    function freeze(ep) {
      input.freeze();
      ep.finally(input.thaw);
      ep.after(between(300, 800), () => spinner(ep, pick(FREEZE_SPINNERS)));
    }
    function inputDelay(ep, k) {
      const delay = Math.round(lerp(150, 900, k.hard));
      input.setDelay(delay);
      ep.finally(() => input.setDelay(0));
      showPing(ep, delay);
    }
    // the view and the guess map jump back to where they were half a second ago
    function stutter(ep) {
      const p = L.pano();
      const map = ggs.maps.findGuessMap();
      const past = [];
      ep.every(100, () => {
        past.push({ pov: p?.getPov(), centre: map?.getCenter() });
        if (past.length > 5) past.shift();
      });
      ep.every(between(300, 550), () => {
        const old = past[0];
        if (!old || roll(0.3)) return;
        jumpBack(p, map, old);
        past.length = 0;
      });
      showPing(ep);
    }
    function jumpBack(p, map, old) {
      try {
        if (old.pov) p.setPov({ heading: old.pov.heading, pitch: old.pov.pitch });
      } catch {}
      try {
        if (old.centre) map.setCenter(old.centre);
      } catch {}
    }
    // a washed-out panorama with a browser-style "Page Unresponsive" box; either button closes it
    function hang(ep) {
      const r = L.panoRect();
      if (!r) return;
      ep.show('<div class="fog"></div>', [r.left, r.top], { width: `${r.width}px`, height: `${r.height}px` });
      const box = ep.show(
        `<div class="lag dialog"><h1>Page Unresponsive</h1>
        <p>You can wait for it to become responsive or exit the page.</p><p>www.geoguessr.com</p>
        <div><button>Exit page</button><button class="main">Wait</button></div></div>`,
        [r.left + r.width / 2, r.top + r.height * 0.42],
      );
      for (const b of box.querySelectorAll('button')) {
        b.addEventListener('click', e => {
          e.stopPropagation();
          ep.end();
        });
      }
    }

    // weight: how often it's picked. from: the first level it happens at. ms: how long it lasts at
    // level 1 (up to twice that at 10). grows: weighs up to 4x more towards 10.
    const EFFECTS = [
      { id: 'spinner', from: 1, weight: 5, ms: [2000, 5000], run: spinners },
      { id: 'bar', from: 1, weight: 3, ms: [3000, 7000], run: loadingBar },
      { id: 'blocky', from: 1, weight: 3, ms: [3000, 6000], run: blocky },
      { id: 'quality', from: 2, weight: 2, ms: [3000, 6000], run: lowQuality },
      { id: 'ping', from: 3, weight: 2, ms: [4000, 8000], run: ep => showPing(ep) },
      { id: 'freeze', from: 5, weight: 4, ms: [1200, 3000], run: freeze, grows: true },
      { id: 'delay', from: 5, weight: 3, ms: [4000, 8000], run: inputDelay, grows: true },
      { id: 'stutter', from: 6, weight: 2, ms: [3000, 6000], run: stutter, grows: true },
      { id: 'hang', from: 7, weight: 1, ms: [4000, 7000], run: hang },
    ];
    // One episode, picked by weight from those allowed at `level` and not already running.
    function launch(k, level) {
      const list = EFFECTS.filter(e => level >= e.from && !busy(e.id)).map(e => [
        e,
        e.weight * (e.grows ? 1 + 3 * k.hard : 1),
      ]);
      let r = Math.random() * list.reduce((sum, [, w]) => sum + w, 0);
      const fx = list.find(([, w]) => {
        r -= w;
        return r < 0;
      })?.[0];
      if (!fx) return;
      const ms = between(...fx.ms) * k.len;
      const ep = episode(fx.id, ms);
      try {
        fx.run(ep, k, ms);
      } catch (err) {
        ggs.log('lag: effect failed', err);
        ep.end();
      }
    }

    return { episode, busy, endAll, spinner, spot, launch, active: () => running.size > 0 };
  }

  L.effects = effects;
})();

// ==================== src/scripts/lag/main.js =====================================
// Fake lag: the game acts as if the connection is bad. At random gaps (shorter at higher levels)
// an episode is picked from EFFECTS (effects.js) by weight: spinners, loading bars, chunky or
// blurry Street View, a ping readout. Higher levels also get in the way: held or late input,
// snapping back to the last panorama, slow guesses, late or misplaced pins, a stuttering view.
// Every episode ends on its own timer. It all happens only during a round, leaving the round ends
// every episode, and held input is always sent, never lost. This file schedules the episodes and
// does the rubber-banding and the guess map's part.
(() => {
  const ggs = globalThis.__ggs;
  const L = ggs.lag;
  const { between, pick, roll, inRound } = L;

  // How bad, from the level (1-10). s runs 0..1 over the slider. hard is 0 below 5, then rises as
  // a square: 5 is mildly annoying, 10 barely playable.
  // Gaps between episodes: about 45-90 s at 1, 16-32 s at 5, 7-14 s at 7, 1.5-3 s at 10.
  function knobs(level) {
    const s = (level - 1) / 9;
    const hard = level >= 5 ? ((level - 4) / 6) ** 2 : 0;
    const gap = 45 * (1 / 30) ** (s ** 1.5);
    return { level, s, hard, gap: [gap, 2 * gap], len: 1 + s * s, double: hard * 0.7 };
  }

  function start(cfg) {
    let level = Number(cfg.level) || 4;
    let timer = 0;
    let snapUntil = 0;
    const host = document.createElement('div');
    host.setAttribute('data-ggs-ui', ''); // keys on the fake dialog's buttons stay away from GeoGuessr
    const root = host.attachShadow({ mode: 'open' });
    ggs.html(root, `<style>${L.CSS}</style>`);
    document.body.append(host);
    const input = L.heldInput();
    const fx = L.effects(root, input);

    // The first episode comes at once on switching on, and soon in a new round: 1-3 s, plus up to
    // 8 s more at level 1.
    function next(first, now) {
      const k = knobs(level);
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          if (inRound()) {
            fx.launch(k, level);
            if (roll(k.double)) fx.launch(k, level);
          }
          next(false);
        },
        waitFor(k, first, now),
      );
    }
    function waitFor(k, first, now) {
      if (now) return 100;
      if (first) return between(1000, 3000) + (1 - k.s) * between(0, 8000);
      return between(...k.gap) * 1000;
    }
    next(true, true);
    let roundSeen = ggs.game.roundKey();
    const watch = setInterval(() => {
      if (!inRound() && fx.active()) fx.endAll();
      const now = ggs.game.roundKey();
      if (inRound() && now !== roundSeen) {
        roundSeen = now;
        next(true);
      }
    }, 300);

    // ---- rubber-banding: a move sometimes snaps back to the last panorama for a moment ----
    const lastPano = new WeakMap(); // panorama -> { id, round }
    L.onMove = p => {
      if (performance.now() < snapUntil) return;
      const id = p.getPano();
      const round = ggs.game.roundKey();
      const was = lastPano.get(p);
      const k = knobs(level);
      lastPano.set(p, { id, round });
      if (!was || was.round !== round || was.id === id || !inRound()) return;
      if (fx.busy('rubber') || !roll(k.hard * 0.6)) return;
      const ep = fx.episode('rubber', between(250, 600) + between(600, 1500) * k.len);
      snapUntil = Infinity;
      ep.after(between(250, 600), () => {
        if (p.getPano() !== id) return;
        p.setPano(was.id);
        fx.spinner(ep, pick(['reconnect', 'server', 'ring']));
      });
      ep.finally(() => {
        if (p.getPano() === was.id && ggs.game.roundKey() === round) p.setPano(id);
        snapUntil = performance.now() + 500;
      });
    };

    // ---- the guess map: slow guesses, late or misplaced pins (core/aid.js) ----
    let sending = false;
    let pinTimer = 0;
    // The guess is held for a few seconds behind a "Sending guess…" pill, then sent.
    function slowGuess(k) {
      const ms = between(1500, 2500) * (1 + 1.5 * k.hard);
      const ep = fx.episode('guess', ms + 50);
      const btn = ggs.maps.guessButton()?.getBoundingClientRect();
      sending = true;
      ep.finally(() => {
        sending = false;
      });
      const el = ep.show(
        '<div class="lag dark pill"><i></i><span>Sending guess…</span></div>',
        btn ? [btn.left + btn.width / 2, btn.top - 26] : fx.spot(),
      );
      if (k.level >= 8) {
        const say = text => {
          el.querySelector('span').textContent = text;
        };
        ep.after(ms * 0.4, () => say('Connection lost. Retrying (1/3)…'));
        ep.after(ms * 0.7, () => say('Retrying (2/3)…'));
      }
      ep.after(ms, sendGuess);
    }
    function sendGuess() {
      if (!ggs.maps.guessMapElement()) return;
      sending = 'pass';
      try {
        if (!ggs.maps.submitGuess()) ggs.maps.pressSpace();
      } finally {
        sending = true;
      }
    }
    // Cursor desync: leaving the guess map sometimes drags the pin past the map's edge, whether
    // you clicked or not (from level 3, more often higher up).
    function desync(ctx) {
      let prev = null;
      let last = null;
      const ev = ctx.gm.event;
      const a = ev.addListener(ctx.map, 'mousemove', e => {
        prev = last;
        last = e.latLng;
      });
      const b = ev.addListener(ctx.map, 'mouseout', () => {
        const k = knobs(level);
        const bounds = ctx.map.getBounds();
        if (level < 3 || !last || !bounds || !roll(0.1 + 0.5 * k.s)) return;
        const { lat, lng } = pastEdge(prev ?? ctx.map.getCenter(), last, bounds.toSpan());
        clearTimeout(pinTimer);
        pinTimer = setTimeout(() => place(lat, lng), between(150, 600));
      });
      return () => {
        a.remove();
        b.remove();
      };
    }
    // a point further along the move from `from` to `last`, 15-50% of the map's span beyond it
    function pastEdge(from, last, span) {
      const dy = last.lat() - from.lat();
      const dx = last.lng() - from.lng();
      const len = Math.hypot(dx, dy) || 1;
      const far = between(0.15, 0.5);
      const lat = Math.max(-80, Math.min(80, last.lat() + (dy / len) * span.lat() * far));
      const lng = ((last.lng() + (dx / len) * span.lng() * far + 540) % 360) - 180;
      return { lat, lng };
    }
    function misplace(latLng, ctx) {
      const k = knobs(level);
      clearTimeout(pinTimer);
      if (!k.hard || !roll(0.1 + 0.7 * k.hard)) return;
      let lat = latLng.lat();
      let lng = latLng.lng();
      if (roll(0.5)) {
        // late: the pin goes, then shows up a moment later
        setTimeout(() => {
          try {
            ggs.maps.clearGuess();
          } catch {}
        });
        pinTimer = setTimeout(() => place(lat, lng), between(400, 1200) * (1 + k.hard));
      } else {
        // off: it lands, then slides a few dozen pixels away
        const px = between(15, 40) * (1 + k.hard);
        const mPerPx = (156543 * Math.cos((lat * Math.PI) / 180)) / 2 ** (ctx.map?.getZoom() ?? 2);
        ({ lat, lng } = ggs.aid.destination({ lat, lng }, (px * mPerPx) / 1000, between(0, 2 * Math.PI)));
        pinTimer = setTimeout(() => place(lat, lng), between(120, 350));
      }
    }
    const aid = ggs
      .aid('lag', {
        usesLocation: false,
        beforeGuess() {
          const k = knobs(level);
          if (sending === 'pass') return null;
          if (sending) return false;
          if (!k.hard || !roll(0.15 + 0.8 * k.hard)) return null;
          slowGuess(k);
          return false;
        },
        attach: desync,
        click: misplace,
      })
      .start(cfg);
    const place = (lat, lng) => {
      if (!ggs.maps.guessMapElement()) return;
      try {
        ggs.maps.placeGuess(lat, lng, { pan: false });
      } catch {}
    };

    return {
      stop() {
        clearTimeout(timer);
        clearInterval(watch);
        clearTimeout(pinTimer);
        L.onMove = null;
        fx.endAll();
        input.stop();
        aid.stop();
        host.remove();
      },
      update(c) {
        level = Number(c.level) || 4;
        aid.update(c);
      },
    };
  }
  ggs.scripts.lag = { start };
})();

// ==================== src/scripts/scratch/meta.js =================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'scratch',
    name: 'Scratch card',
    description: 'Scratch away foil to see Street View.',
    keywords: ['foil', 'reveal', 'lottery', 'scratchcard', 'ticket', 'rub'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // how much can be scratched each round: a few dabs at 1, the whole view at 10
      {
        key: 'amount',
        label: 'Scratching',
        type: 'slider',
        min: 1,
        max: 10,
        default: 6,
        marks: ['Less', 'More'],
      },
    ],
  });
})();

// ==================== src/scripts/scratch/main.js =================================
// Scratch card: each round Street View starts under a silver foil, a canvas inside the
// panorama's element so GeoGuessr's HUD stays on top. Dragging scratches holes until the round's
// meter runs out. The foil swallows all mouse input, holes included. Keys still turn and move.
// A round's scratches are saved by game token and location, so a reload brings them back.
(() => {
  const ggs = globalThis.__ggs;
  const KEY = 'ggs-scratch'; // localStorage: { id, used, strokes } of the last round scratched
  const BRUSH = 22; // px, radius of a scratch
  const CSS = `
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair; touch-action: none; }
    canvas.empty { cursor: not-allowed; }
    .meter { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%);
             display: flex; align-items: center; gap: 8px; padding: 5px 10px; background: ${ggs.PAPER};
             border: 2px solid ${ggs.INK}; border-radius: 999px; box-shadow: 3px 3px 0 rgba(28,26,46,.3);
             font: 700 11px/1 system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: .06em;
             text-transform: uppercase; color: ${ggs.INK}; pointer-events: none; }
  `;

  // Reload-proof id of the current round, or null without a location (then nothing is kept).
  async function roundId() {
    const loc = await ggs.game.roundLocation().catch(() => null);
    return loc && String(ggs.aid.seeded(`scratch|${ggs.game.context()?.token}|${loc.lat},${loc.lng}`)());
  }

  // the foil: flat brushed silver with a sparkle and a label
  function paintFoil(g, w, h) {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#c9cdd4';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.16)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = -h; x < w; x += 7) {
      g.moveTo(x, h);
      g.lineTo(x + h, 0);
    }
    g.stroke();
    const rand = ggs.aid.seeded('scratch-foil');
    for (let i = 0; i < (w * h) / 400; i++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(28,26,46,.07)';
      g.fillRect(rand() * w, rand() * h, 1.5, 1.5);
    }
    g.fillStyle = 'rgba(28,26,46,.3)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${Math.round(Math.min(w, h) * 0.05)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.fillText('SCRATCH TO REVEAL', w / 2, h / 2);
  }

  function start(cfg) {
    let amount = cfg.amount ?? 6;
    let round = null;
    let drag = null;
    let shut = true; // whole foil, no holes: outside a round
    const host = document.createElement('div');
    host.setAttribute('data-ggs-view', '');
    host.style.cssText = 'all: initial; position: absolute; inset: 0; display: block; z-index: 2147483000;';
    // input on the foil stops here, moves too, so neither Street View nor GeoGuessr see it
    ggs.view.swallow(host, ['pointermove', 'mousemove']);
    const root = host.attachShadow({ mode: 'open' });
    ggs.html(
      root,
      `<style>${CSS}</style><canvas></canvas><div class="meter">Scratch ${ggs.bar('90px')}</div>`,
    );
    const canvas = root.querySelector('canvas');
    const bar = root.querySelector('.meter i');
    const g = canvas.getContext('2d');

    // px of scratching per round, growing x250 over the slider: a few dabs at 1, the whole view at 10
    const total = () => 0.08 * 250 ** ((amount - 1) / 9) * (host.clientWidth + host.clientHeight);
    const meter = () => {
      bar.style.width = `${(1 - round.used) * 100}%`;
      canvas.classList.toggle('empty', round.used >= 1);
    };
    function line(pts) {
      const w = host.clientWidth;
      const h = host.clientHeight;
      g.beginPath();
      g.moveTo(pts[0] * w, pts[1] * h);
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] * w, pts[i + 1] * h);
      g.stroke();
    }
    function redraw() {
      const dpr = devicePixelRatio || 1;
      const w = host.clientWidth;
      const h = host.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintFoil(g, w, h);
      g.globalCompositeOperation = 'destination-out';
      g.strokeStyle = '#000';
      g.lineCap = g.lineJoin = 'round';
      g.lineWidth = 2 * BRUSH;
      if (!shut) for (const s of round.strokes) line(s);
      meter();
    }
    const save = () => {
      if (!round.id) return;
      const strokes = round.strokes.map(s => s.map(v => Math.round(v * 1e4) / 1e4));
      ggs.store.set(KEY, { id: round.id, used: round.used, strokes });
    };

    function newRound(key) {
      const r = { key, id: null, strokes: [], used: 0 };
      round = r;
      drag = null;
      redraw();
      roundId().then(id => {
        if (round !== r || !id) return;
        r.id = id;
        const old = ggs.store.get(KEY);
        if (old?.id === id) {
          r.strokes = [...old.strokes, ...r.strokes];
          r.used = Math.min(1, old.used + r.used);
          redraw();
        }
        save();
      });
    }

    // ---- scratching ----
    const at = e => {
      const b = host.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || shut || round.used >= 1) return;
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = at(e);
      const w = host.clientWidth;
      const h = host.clientHeight;
      drag = { last: [x, y], pts: [x / w, y / h, x / w, y / h] };
      round.strokes.push(drag.pts);
      line(drag.pts);
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      const w = host.clientWidth;
      const h = host.clientHeight;
      let [x, y] = at(e);
      const [lx, ly] = drag.last;
      const d = Math.hypot(x - lx, y - ly);
      if (d < 3) return;
      const left = (1 - round.used) * total();
      if (d > left) {
        // the last bit of the meter
        x = lx + ((x - lx) * left) / d;
        y = ly + ((y - ly) * left) / d;
      }
      round.used = Math.min(1, round.used + Math.min(d, left) / total());
      drag.last = [x, y];
      drag.pts.push(x / w, y / h);
      line([lx / w, ly / h, x / w, y / h]);
      meter();
      if (round.used >= 1) {
        drag = null;
        save();
      }
    });
    for (const t of ['pointerup', 'pointercancel']) {
      canvas.addEventListener(t, () => {
        if (!drag) return;
        drag = null;
        save();
      });
    }

    // ---- placement ----
    // core/view.js keeps the foil in the panorama every frame, as it does the masks. Without a
    // guess map (between rounds, or a moment's blink) it's whole foil, holes put back only once
    // the map is up again. The round key is read in the same frame the map comes back, so a new
    // round gets fresh foil before it's ever drawn uncovered.
    const resized = () => {
      const dpr = devicePixelRatio || 1;
      return (
        canvas.width !== Math.round(host.clientWidth * dpr) ||
        canvas.height !== Math.round(host.clientHeight * dpr)
      );
    };
    function frame() {
      const nowShut = !ggs.maps.guessMapElement();
      const key = ggs.game.roundKey();
      if (round?.key !== key) newRound(key);
      if (nowShut !== shut) {
        if (drag) save();
        shut = nowShut;
        drag = null;
        redraw();
      } else if (resized()) redraw();
    }
    const placed = ggs.view.place(host, { draw: frame });

    return {
      // Switching off clears the saved scratches, so switching on again gives fresh foil.
      // A reload never calls stop, so it keeps them.
      stop() {
        placed.stop();
        ggs.store.set(KEY, null);
      },
      update(next) {
        amount = next.amount ?? 6;
      },
    };
  }
  ggs.scripts.scratch = { start };
})();

// ==================== src/scripts/reverse/meta.js =================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'reverse',
    name: 'Inverted controls',
    description: 'Your controls go the wrong way.',
    keywords: ['backwards', 'opposite', 'swapped', 'wasd', 'confusing'],
    section: 'controls',
    defaultEnabled: false,
    options: [
      { key: 'move', label: 'Move', type: 'checkbox', default: true },
      { key: 'turn', label: 'Pan', type: 'checkbox', default: true },
      { key: 'drag', label: 'Drag', type: 'checkbox', default: true },
      { key: 'zoom', label: 'Zoom', type: 'checkbox', default: true },
    ],
  });
})();

// ==================== src/scripts/reverse/main.js =================================
// Inverted controls: keys, dragging and zoom on Street View go the other way (core/view.js's
// mirrored input). With Flipped view on as well, the two cancel out where they overlap.
(() => {
  const ggs = globalThis.__ggs;
  const flips = c => ({ move: c.move, turn: c.turn, zoom: c.zoom, dragX: c.drag, dragY: c.drag });
  ggs.scripts.reverse = {
    start(cfg) {
      ggs.view.mirror('reverse', flips(cfg));
      return {
        update: c => ggs.view.mirror('reverse', flips(c)),
        stop: () => ggs.view.mirror('reverse', null),
      };
    },
  };
})();

// ==================== src/scripts/maxzoom/meta.js =================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'maxzoom',
    name: 'Max zoom',
    description: 'Street View stuck fully zoomed in.',
    keywords: ['close up', 'magnify', 'zoomed', 'binoculars', 'telescope'],
    section: 'streetview',
    defaultEnabled: false,
    options: [],
  });
})();

// ==================== src/scripts/maxzoom/main.js =================================
// Max zoom: every panorama is held fully zoomed in, with the zoom input blocked (core/lock.js).
// The Maps API takes what it can of ZOOM, so this is its own most zoomed-in view.
(() => {
  const ggs = globalThis.__ggs;
  const ZOOM = 5;
  ggs.scripts.maxzoom = {
    start() {
      ggs.lock.zoomTo('maxzoom', ZOOM);
      return { stop: () => ggs.lock.zoomTo('maxzoom', null) };
    },
  };
})();

// ==================== src/scripts/jammer/meta.js ==================================
(() => {
  globalThis.__ggs.registry.push({
    id: 'jammer',
    name: 'Speech jammer',
    description: 'Hear your own voice loud and a moment late. Wear headphones.',
    keywords: ['echo', 'delay', 'stutter', 'feedback', 'daf'],
    section: 'misc',
    defaultEnabled: false,
    mic: true, // can't be switched on while the microphone is blocked
    options: [],
  });
})();

// ==================== src/scripts/jammer/main.js ==================================
// Speech jammer: delayed auditory feedback. The microphone goes through a delay to the speakers,
// loud, so you hear yourself a fraction of a second late, which makes talking hard. The sound
// only passes through this page's audio graph. It's never recorded or sent. Without a
// microphone, or when it's refused, nothing happens.
//
// Settings from the DAF studies: about 200 ms at the ear disrupts fluent speakers most (Lee 1950,
// Black 1951, Stuart et al. 2002). The delayed voice has to drown out the one heard directly and
// through the bones. So there's no undelayed sound, the lows (bone conduction) are lifted, and a
// compressor keeps it loud as the speaker raises their voice, with a limiter so it can't clip.
// Pink noise underneath masks the voice heard directly.
(() => {
  const ggs = globalThis.__ggs;
  const AT_EAR = 0.2; // seconds from mouth to ear, the browser's own latency included
  const INPUT_GUESS = 0.01; // the microphone's latency, which browsers don't report
  const LOUD = 9; // make-up gain after the compressor (about +19 dB), faded in over FADE_S
  const STATIC = 0.4; // the static's level: about -22 dBFS, some 7 dB under the voice
  const FADE_S = 1.5;
  const GESTURES = ['pointerdown', 'keydown'];

  function graph(audio, stream) {
    const n = (make, set) => Object.assign(make(), set);
    const lowCut = n(() => audio.createBiquadFilter(), { type: 'highpass' });
    lowCut.frequency.value = 80; // rumble and handling noise
    const delay = audio.createDelay(1);
    const latency = (audio.baseLatency || 0) + (audio.outputLatency || 0) + INPUT_GUESS;
    delay.delayTime.value = Math.max(0.05, AT_EAR - latency);
    const lows = n(() => audio.createBiquadFilter(), { type: 'lowshelf' });
    lows.frequency.value = 300;
    lows.gain.value = 6;
    const squeeze = audio.createDynamicsCompressor();
    const squeezeSettings = { threshold: -35, knee: 6, ratio: 12, attack: 0.003, release: 0.15 };
    for (const [k, v] of Object.entries(squeezeSettings)) squeeze[k].value = v;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(1, audio.currentTime);
    gain.gain.linearRampToValueAtTime(LOUD, audio.currentTime + FADE_S); // no sudden blast
    const limit = audio.createDynamicsCompressor();
    const limitSettings = { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.05 };
    for (const [k, v] of Object.entries(limitSettings)) limit[k].value = v;
    audio
      .createMediaStreamSource(stream)
      .connect(lowCut)
      .connect(delay)
      .connect(lows)
      .connect(squeeze)
      .connect(gain)
      .connect(limit);
    // the static joins after the compressor, so it never pushes the voice down
    const hiss = audio.createBufferSource();
    hiss.buffer = pinkNoise(audio, 4);
    hiss.loop = true;
    const hissGain = audio.createGain();
    hissGain.gain.setValueAtTime(0, audio.currentTime);
    hissGain.gain.linearRampToValueAtTime(STATIC, audio.currentTime + FADE_S);
    hiss.connect(hissGain).connect(limit);
    hiss.start();
    limit.connect(audio.destination);
  }

  // Seconds of pink noise (Paul Kellet's filter on white noise): equal energy per octave, so
  // more of it in the lows than white noise, where the voice carries through the bones.
  function pinkNoise(audio, seconds) {
    const buf = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  function start() {
    let stopped = false;
    let stream = null;
    let audio = null;
    // switched itself off: its message stays for the popup to show
    let blocked = false;
    const status = text => ggs.status('jammer', text);
    status('');

    // a page can only start sound after a click or key press, so it waits for one if needed
    const resume = () => {
      audio?.resume().catch(() => {});
    };
    const onState = () => {
      if (stopped) return;
      const running = audio.state === 'running';
      for (const t of GESTURES) window[running ? 'removeEventListener' : 'addEventListener'](t, resume, true);
      status(running ? '' : 'Click the page to start');
    };

    // refused: it switches itself off rather than stay on doing nothing
    function micFailed(err) {
      if (err?.name === 'NotAllowedError') {
        blocked = true;
        ggs.saveSetting('jammer', { enabled: false });
        status('Microphone blocked, so it was switched off');
      } else {
        status('No microphone');
      }
    }

    (async () => {
      try {
        // the browser's voice clean-up would cut the delayed copy out, so it's off
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
      } catch (err) {
        if (!stopped) micFailed(err);
        return;
      }
      if (stopped) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      audio = new AudioContext({ latencyHint: 'interactive' });
      ggs.radio?.exempt?.(audio); // radio mode mustn't silence it
      graph(audio, stream);
      audio.addEventListener('statechange', onState);
      onState();
    })();

    return {
      stop() {
        stopped = true;
        for (const t of GESTURES) window.removeEventListener(t, resume, true);
        if (stream) for (const t of stream.getTracks()) t.stop();
        audio?.close().catch(() => {});
        if (!blocked) status('');
      },
    };
  }
  ggs.scripts.jammer = { start };
})();

// ==================== src/scripts/chaos/meta.js ===================================
// Chaos mode's settings. Loaded after every other meta.js, so its effect list (one box per
// script, plus the three Controls locks) is built from the registry.
(() => {
  const ggs = globalThis.__ggs;
  // Scripts chaos never switches on or off. main.js reads them from this meta.
  const OWN = ['chaos', 'nmpz', 'clean', 'panel'];
  const SKIP = ['liar']; // chaos's own hints already lie half the time
  const OFF = ['blank']; // in the list but not ticked to start with
  const effects = [
    ...ggs.registry
      .filter(m => !m.ui && !OWN.includes(m.id) && !SKIP.includes(m.id))
      .map(m => ({ key: `fx_${m.id}`, label: m.name }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    ...ggs.registry.find(m => m.id === 'nmpz').options.map(o => ({ key: `fx_${o.key}`, label: o.label })),
  ];
  ggs.registry.push({
    id: 'chaos',
    name: 'Chaos',
    description: '',
    keywords: ['random', 'shuffle', 'mix', 'surprise', 'roulette'],
    section: 'chaos',
    own: OWN,
    defaultEnabled: false,
    moreLabel: 'Effects', // the hidden options' fold
    options: [
      // index into EVERY in main.js
      {
        key: 'every',
        label: 'New effect every',
        type: 'slider',
        min: 0,
        max: 6,
        default: 3,
        steps: ['6 s', '8 s', '10 s', '12 s', '15 s', '20 s', '30 s'],
      },
      // a warning, shown only while the microphone isn't allowed; clicking it asks again
      { key: 'micNote', label: 'Mic effects disabled · click to allow the microphone', type: 'mic' },
      ...effects.map(e => ({ ...e, type: 'checkbox', default: !OFF.includes(e.key.slice(3)), hidden: true })),
    ],
  });
})();

// ==================== src/scripts/chaos/main.js ===================================
// Chaos mode: every so often a random effect switches on for LIFE_MS. An effect is another
// script with random settings, or one of the Controls locks. While chaos runs, boot.js runs
// ggs.chaos.mix()'s settings for every script outside Controls and UI.
// The clocks only run while a guess map is on screen. Each round starts already busy: as many
// effects as one interval keeps on (LIFE_MS / interval), with staggered times left, so one ends
// per interval just as later. A drawing board stays for the rest of its round and ends the
// effects that need the map.
// The next effect is picked a whole interval ahead so slow ones (tile filters, Minecraft) can
// prepare; Minecraft starts only LEAD before its slot. One that isn't ready in time waits a
// turn and a quick one goes instead.
(() => {
  const ggs = globalThis.__ggs;
  const EVERY = [6, 8, 10, 12, 15, 20, 30]; // seconds, by the slider
  const LIFE_MS = 30000;
  const TICK_MS = 250;
  // The guess map gone this long means the round is over. It can blink mid-round.
  const AWAY_MS = 1500;
  // Chance of a board per pick at a 30 s interval. It scales with the interval, so a board comes
  // up about once a game whatever the setting.
  const DRAW_CHANCE = 0.04;
  const BOARDS = ['draw-guess', 'flag-guess', 'jack-guess'];
  // Effects that need the guess map, which a board hides (or that press Guess themselves).
  const NEEDS_MAP = [
    'guesses',
    'wobble',
    'ocean',
    'in-country',
    'blind',
    'drift',
    'lat-band',
    'lng-band',
    'radius',
    'distance',
    'liar',
    'lag',
  ];
  // Street View tile filters: slow to switch.
  const TILES = ['ascii', 'minecraft', 'lying-signs', 'gradient', 'greyscale'];
  const PRELOAD_MS = 4000; // before a tile filter ends
  // Only one effect of each group runs at a time, on top of each meta's own `excludes`.
  const GROUPS = [
    TILES,
    ['blank', 'blink', 'eye', 'peek', 'scratch', 'radio'], // hide Street View: two at once leave nothing
    ['flip', 'reverse'], // input mirrors cancel each other out
    ['compass', 'noPan'], // both hold the view still
    ['maxzoom', 'noZoom'], // both hold the zoom
    ['flip', 'spin'], // a flipped picture spinning looks like a plain spinning one
  ];
  const LIARS = ['lat-band', 'lng-band', 'radius', 'distance']; // hints that may lie
  const SKIP = ['liar']; // the hints above already lie
  // Options chaos leaves as the player set them.
  const KEEP = {
    minecraft: ['code'],
    radio: ['streamerMode'],
    'draw-guess': ['hardMode'],
    'flag-guess': ['forceInside'],
  };
  const LOCKS = { noMove: 'move', noPan: 'pan', noZoom: 'zoom' };
  // NMPZ, Clean map, OGGS tab: the player's own
  const own = () => ggs.registry.find(m => m.id === 'chaos').own;
  const MIC = ['eye', 'jammer']; // only once the microphone is allowed
  // Settings chaos always uses: every Reverse control (one alone is too easy to miss),
  // Ghana tape on any round, and Minecraft at high quality.
  const FIXED = {
    reverse: { move: true, turn: true, drag: true, zoom: true },
    'ghana-tape': { everywhere: true },
    minecraft: { hq: true },
  };
  // Effects never queued with less than this long to get ready (ms).
  const LEAD = { minecraft: 10000 };
  // Controls held still leave nothing to reverse.
  const STILL = [...Object.keys(LOCKS), 'compass'];

  const byId = id => ggs.registry.find(m => m.id === id);
  const clash = (a, b) => {
    if (GROUPS.some(g => g.includes(a) && g.includes(b))) return true;
    if ((a === 'reverse' && STILL.includes(b)) || (b === 'reverse' && STILL.includes(a))) return true;
    const boardClash = BOARDS.includes(a)
      ? NEEDS_MAP.includes(b) || BOARDS.includes(b)
      : BOARDS.includes(b) && NEEDS_MAP.includes(a);
    if (boardClash) return true;
    return !!(byId(a)?.excludes?.includes(b) || byId(b)?.excludes?.includes(a));
  };

  const pick = list => list[Math.floor(Math.random() * list.length)];
  // a real choice, never "Random", so the panel can name it
  const randomChoice = o => pick(o.choices.filter(c => !/^random/i.test(c.label))).value;
  const RANDOM = {
    slider: o => o.min + Math.floor(Math.random() * (o.max - o.min + 1)),
    buttons: randomChoice,
    select: randomChoice,
    checkbox: () => Math.random() < 0.5,
  };
  // Random settings: any slider stop, any choice, a coin per checkbox. A script with only
  // checkboxes gets at least one on.
  function randomCfg(meta, stored) {
    const cfg = ggs.config(meta, stored);
    const free = meta.options.filter(o => !KEEP[meta.id]?.includes(o.key) && o.type !== 'text');
    for (const o of free) if (RANDOM[o.type]) cfg[o.key] = RANDOM[o.type](o);
    const boxes = free.filter(o => o.type === 'checkbox');
    const onlyBoxes = boxes.length && boxes.length === meta.options.length;
    if (onlyBoxes && !boxes.some(o => cfg[o.key])) cfg[pick(boxes).key] = true;
    return { ...cfg, ...FIXED[meta.id], enabled: true };
  }
  // "Delay (ms)" at "200" -> "Delay 200 ms". A stop that isn't a number is just itself.
  function withUnit(label, mark) {
    const [, name, unit] = /^(.*?)\s*\((\S+)\)$/.exec(label) ?? [];
    if (!/^[\d.]+$/.test(mark)) return mark;
    return unit ? `${name} ${mark} ${unit}` : `${label} ${mark}`;
  }
  // A few words on the settings it got, for the panel: choices and named slider stops.
  function describe(meta, cfg) {
    return meta.options
      .map(o => {
        const v = cfg[o.key];
        if (KEEP[meta.id]?.includes(o.key)) return '';
        if (o.choices) return o.choices.find(c => String(c.value) === String(v))?.label ?? '';
        if (o.steps) return o.steps[v - o.min] ?? '';
        if (o.marks?.length === o.max - o.min + 1) return withUnit(o.label, o.marks[v - o.min]);
        return '';
      })
      .filter(Boolean)
      .join(' · ');
  }

  const PANEL_CSS = `
    .panel { width: 220px; }
    .head { padding: 8px 12px 0; background: none; } /* just the word, still the drag handle */
    .row { display: flex; align-items: center; gap: 8px; }
    .label { flex: 1; min-width: 0; }
    .label b {
      display: block; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .label small {
      display: block; font-size: 11px; color: rgba(255, 255, 255, .6);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .secs { flex: none; font: 600 11px/1 ui-monospace, monospace; color: rgba(255, 255, 255, .7); }
    .bar {
      height: 4px; margin-top: 4px; border-radius: 2px; background: rgba(255, 255, 255, .12); overflow: hidden;
    }
    .bar i { display: block; height: 100%; background: #fecd19; transition: width ${TICK_MS}ms linear; }
    .next .bar i { background: rgba(255, 255, 255, .7); }
    ul { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    ul:empty { display: none; }
    li { animation: pop .35s ease-out; }
    @keyframes pop { from { opacity: 0; transform: translateX(-12px); } }`;
  const PANEL_HTML =
    '<div class="next"><div class="row"><span class="label"><b>Next effect</b></span>' +
    '<span class="secs"></span></div><div class="bar"><i></i></div></div><ul></ul>';

  // key (script id or lock name) -> { key, name, detail, cfg?, left?, round? }
  const active = new Map();
  // ggs.chaos.mix(stored) -> the settings boot.js runs while chaos is on
  ggs.chaos = {
    mix(stored) {
      const out = {};
      for (const m of ggs.registry) {
        out[m.id] = own().includes(m.id) ? stored[m.id] : (active.get(m.id)?.cfg ?? { enabled: false });
      }
      return out;
    },
  };

  function start(cfg) {
    // clamped: a setting saved when the slider had more steps
    const every = () => EVERY[Math.min(cfg.every, EVERY.length - 1)] * 1000;
    let next = 0;
    let span = every(); // the countdown's full length
    let fresh = true; // the round's first slot fills it up (burst)
    let last = performance.now();
    let awaySince = 0;
    let lastRound = ggs.game.roundKey();
    const panel = ggs.ui.panel({
      id: 'chaos',
      title: 'Chaos',
      css: PANEL_CSS,
      html: PANEL_HTML,
      pos: { x: 16, y: Math.round(innerHeight * 0.3) },
    });
    panel.show(false);
    const list = panel.$('ul');

    let queued = null; // the next effect, getting ready
    let lastKey = null; // the last one switched on
    // Mic effects only once the microphone is allowed. Without it chaos carries on without them.
    const enabled = key => cfg[`fx_${key}`] !== false && (!MIC.includes(key) || ggs.mic.state === 'granted');
    const wantsMic = c => MIC.some(k => c[`fx_${k}`] !== false);
    const askMic = () => {
      if (ggs.mic.state !== 'granted') ggs.mic.ask();
    };
    if (wantsMic(cfg)) askMic(); // when chaos starts, not halfway through a round
    const userLock = key => {
      const n = ggs.config(byId('nmpz'), ggs.settings);
      return n.enabled && n[key];
    };
    // Fits beside the effects still on `ms` from now. A board fits beside anything but the other
    // board, and ends what clashes with it (see add).
    const fits = (key, ms = 0) =>
      BOARDS.includes(key)
        ? !BOARDS.some(b => active.has(b))
        : [...active.values()].every(e => (!e.round && e.left <= ms) || !clash(e.key, key));

    // Locks: the Controls effects, and No move under Minecraft (each panorama costs a generation).
    function locks() {
      const want = { move: active.has('minecraft'), pan: false, zoom: false };
      for (const [key, kind] of Object.entries(LOCKS)) if (active.has(key)) want[kind] = true;
      for (const [kind, on] of Object.entries(want)) ggs.lock[kind]('chaos', on);
    }
    function changed() {
      locks();
      ggs.reapply();
      draw(true);
    }

    // An effect with its random settings, not yet on.
    function make(key) {
      if (LOCKS[key]) return { key, name: byId('nmpz').options.find(o => o.key === key).label, detail: '' };
      const meta = byId(key);
      const c = randomCfg(meta, ggs.settings);
      if (LIARS.includes(key)) c.lies = true; // core/aid.js: half the rounds, a made-up spot
      return { key, name: meta.name, detail: describe(meta, c), cfg: c };
    }
    function add(effect, left) {
      const { key } = effect;
      lastKey = key; // never the same one twice in a row
      delete effect.prep;
      if (BOARDS.includes(key)) {
        // For the rest of the round. The old guess goes, and so does whatever needs the map.
        effect.round = ggs.game.roundKey();
        for (const k of [...active.keys()]) if (clash(k, key)) active.delete(k);
        // after the map effects let go of it
        setTimeout(() => {
          try {
            ggs.maps.clearGuess();
          } catch {}
        }, 300);
      } else {
        effect.left = left;
      }
      active.set(key, effect);
      ggs.debug(`chaos: ${effect.name} ${effect.detail}`);
    }

    // A board some of the time (rarer at short intervals), otherwise any other effect that fits
    // `ms` from now. `quick`: only effects that are on at once (no tile filters).
    function choose(ms, quick) {
      const scripts = ggs.registry
        .filter(m => !m.ui && !own().includes(m.id) && !SKIP.includes(m.id) && ggs.scripts[m.id])
        .map(m => m.id);
      const can = [...scripts, ...Object.keys(LOCKS).filter(k => !userLock(k))]
        // all held by the player: nothing to reverse
        .filter(k => k !== 'reverse' || !Object.keys(LOCKS).every(userLock))
        .filter(k => enabled(k) && !active.has(k) && k !== queued?.key && k !== lastKey && fits(k, ms))
        .filter(k => !(quick && TILES.includes(k)) && ms >= (LEAD[k] ?? 0));
      const boards = can.filter(k => BOARDS.includes(k));
      const others = can.filter(k => !BOARDS.includes(k));
      const board = boards.length && Math.random() < (DRAW_CHANCE * every()) / 30000;
      // only boards left ticked: a board
      const key = board || !others.length ? (pick(boards) ?? null) : pick(others);
      return key && make(key);
    }
    // The effect for the slot `ms` from now, starting to get ready. One with a LEAD (a paid
    // Minecraft generation) only starts once its slot is that near (prepareDue), so less is
    // wasted when the round ends or the player moves before it goes on.
    function queue(ms) {
      queued = choose(ms, false);
      if (!queued) return;
      if (ms > (LEAD[queued.key] ?? ms)) queued.waiting = true;
      else getReady(ms);
    }
    function prepareDue() {
      if (queued?.waiting && next <= LEAD[queued.key]) getReady(next);
    }
    function getReady(ms) {
      delete queued.waiting;
      const prepare = () => {
        try {
          queued.prep = ggs.scripts[queued.key]?.prepare?.(queued.cfg) ?? null;
        } catch (err) {
          ggs.log('chaos: prepare failed', err);
        }
      };
      prepare();
      if (queued.key === 'minecraft' && !queued.prep && queued.cfg.hq) {
        // today's high-quality rounds are used up: try normal quality
        queued.cfg = { ...queued.cfg, hq: false };
        queued.detail = describe(byId('minecraft'), queued.cfg);
        prepare();
      }
      // today's limit is used up: another effect
      if (queued.key === 'minecraft' && !queued.prep) return queue(ms);
      if (!queued.prep && TILES.includes(queued.key)) ggs.tiles.preload();
    }
    const unqueue = () => {
      queued?.prep?.cancel();
      queued = null;
    };
    // Slot time: the queued effect goes if it still fits and is ready. If it's still getting
    // ready, a quick one goes now and it waits for the next slot.
    const stale = q => !(enabled(q.key) && fits(q.key)) || q.prep?.failed?.();
    function slot(left = LIFE_MS) {
      if (queued && stale(queued)) unqueue();
      let e = queued;
      if (e?.prep && !e.prep.ready()) e = choose(0, true);
      else queued = null;
      if (!e) e = choose(0, true);
      if (e) {
        add(e, left);
        changed();
      }
      if (!queued) queue(span);
    }
    queue(next);

    // The round's first slot: the effects a steady stream would have on, the oldest nearly done.
    function burst() {
      fresh = false;
      for (let i = 0; i * span < LIFE_MS; i++) slot(LIFE_MS - i * span);
    }
    // A new round starts clean and is filled at once (burst). True if effects were on.
    function resetRound(round) {
      lastRound = round;
      const gone = active.size > 0;
      active.clear();
      next = 0;
      span = every();
      fresh = true;
      unqueue();
      queue(next);
      return gone;
    }
    // Ran out, its round is over, or switched off meanwhile.
    function ended(key, e, inRound, over, round) {
      const expired = e.round ? over || e.round !== round : inRound && e.left <= 0;
      return expired || (key in LOCKS ? userLock(key) : !enabled(key));
    }
    // A tile filter about to end fetches the real tiles again, so they come back at once.
    function preloadIfDue(key, e) {
      if (!TILES.includes(key) || e.round || e.left > PRELOAD_MS || e.preloaded) return;
      e.preloaded = true;
      ggs.tiles.preload();
    }
    // Counts the effects down and drops those that ended. True if any did.
    function age(dt, inRound, over, round) {
      let gone = false;
      for (const [key, e] of active) {
        if (inRound && !e.round) e.left -= dt;
        if (ended(key, e, inRound, over, round)) {
          active.delete(key);
          gone = true;
        } else {
          preloadIfDue(key, e);
        }
      }
      return gone;
    }

    // In a round: the next slot comes closer, and is filled when it's due.
    function countDown(dt) {
      next -= dt;
      prepareDue();
      if (next > 0) return;
      next = span = every();
      if (fresh) burst();
      else slot();
    }

    const tick = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      // A guess ends the round here, even with the guess map back from spectating.
      const inRound = !!ggs.maps.guessMapElement() && !ggs.game.guessed();
      const round = ggs.game.roundKey();
      if (inRound) awaySince = 0;
      else awaySince ||= now;
      const over = !inRound && now - awaySince > AWAY_MS;
      const reset = round !== lastRound && resetRound(round);
      const gone = age(dt, inRound, over, round);
      if (reset || gone) changed();
      if (inRound) countDown(dt);
      panel.show(!!ggs.game.context());
      draw(false);
    }, TICK_MS);

    // The list is rebuilt when effects come or go. The bars and countdown update every tick.
    function draw(rebuild) {
      panel.$('.next .secs').textContent = `${Math.ceil(Math.max(0, next) / 1000)}s`;
      panel.$('.next .bar i').style.width = `${(100 * Math.max(0, next)) / Math.max(1, span)}%`;
      if (rebuild) {
        ggs.html(
          list,
          [...active.values()]
            .map(
              e =>
                `<li data-key="${ggs.esc(e.key)}"><div class="row"><span class="label"><b>${ggs.esc(e.name)}</b>` +
                `${e.detail ? `<small>${ggs.esc(e.detail)}</small>` : ''}</span></div>` +
                '<div class="bar"><i></i></div></li>',
            )
            .join(''),
        );
      }
      for (const li of list.children) {
        const e = active.get(li.dataset.key);
        if (!e) continue;
        li.querySelector('.bar i').style.width = `${e.round ? 100 : (100 * e.left) / LIFE_MS}%`;
      }
    }

    return {
      update(n) {
        if (wantsMic(n) && !wantsMic(cfg)) askMic();
        cfg = n;
        span = Math.min(span, every()); // a shorter interval takes effect now
        next = Math.min(next, span);
      },
      stop() {
        clearInterval(tick);
        unqueue();
        active.clear();
        for (const kind of Object.values(LOCKS)) ggs.lock[kind]('chaos', false);
        panel.destroy();
      },
    };
  }

  ggs.scripts.chaos = { start };
})();

// ==================== src/scripts/clean/main.js ===================================
// Clean map: one stylesheet hides, each behind its own option, the small Google overlays on both
// maps (the Terms / Map data / Keyboard shortcuts strip and the Google logo) and the GeoGuessr
// logo. Only their display changes. Google's key handlers sit on the map element, so the
// shortcuts still work.
(() => {
  const ggs = globalThis.__ggs;
  const GOOGLE = [
    // Terms, Map data, Keyboard shortcuts (both maps)
    '.gm-style-cc',
    // Google logo. The map and Street View build it differently, so match the link's href, title
    // or label, or the image itself. Not scoped to .gm-style, as the panorama's copy can sit outside.
    'a[href*="google.com/maps"]',
    'a[title^="Open this area in Google Maps"]',
    'a[aria-label^="Open this area in Google Maps"]',
    'a:has(> img[alt="Google"])',
    'img[alt="Google"]',
    // Street View address card
    '.gm-style .gm-iv-address',
    // GeoGuessr's own copy of the logo over Street View
    'img[alt="Google Maps Logo"]',
    'img[src*="google-logo"]',
  ];
  // GeoGuessr class names are CSS-module hashed, so match on the prefix.
  const LOGO = [
    '[class*="header_logo"]',
    '[class*="game_logo"]',
    'a[href="/"] img[alt="GeoGuessr"]',
    'img[alt="GeoGuessr"]',
  ];
  const rule = sels => `${sels.join(',\n')} { display: none !important; }\n`;
  const css = cfg => (cfg.google ? rule(GOOGLE) : '') + (cfg.logo ? rule(LOGO) : '');

  function start(cfg) {
    const style = document.createElement('style');
    style.textContent = css(cfg);
    document.documentElement.appendChild(style);
    ggs.debug('clean on', cfg);
    return {
      stop: () => style.remove(),
      update(next) {
        style.textContent = css(next);
      },
    };
  }
  ggs.scripts.clean = { start };
})();

// ==================== src/boot.js =================================================
// Starts and stops each script to match the settings, live.
// In competitive games (ggs.game.competitive) every script is stopped.
// Scripts that exclude each other never run together. The first one in the registry wins.
// While Chaos mode runs, scripts outside Controls and UI follow ggs.chaos.mix() instead.
(() => {
  const ggs = globalThis.__ggs;
  const running = new Map(); // id -> { stop, update? }
  let settings = null;
  let blocked = false;
  let path = null;
  let check = 0;

  function chaosOn() {
    if (blocked || !ggs.chaos) return false;
    const meta = ggs.registry.find(m => m.id === 'chaos');
    return ggs.config(meta, settings).enabled;
  }

  // Brings one script in line with whether it's wanted: start, stop or pass on new settings.
  function sync(meta, impl, cfg, wanted) {
    const inst = running.get(meta.id);
    try {
      if (wanted && !inst) {
        running.set(meta.id, impl.start(cfg));
        ggs.debug(`started ${meta.id}`);
      } else if (!wanted && inst) {
        inst.stop();
        running.delete(meta.id);
        ggs.debug(`stopped ${meta.id}`);
      } else if (inst) {
        inst.update?.(cfg);
      }
    } catch (err) {
      ggs.log(`${meta.id} failed`, err);
    }
  }

  function implFor(meta) {
    if (meta.ui) return null; // a settings-only entry, no script behind it
    const impl = ggs.scripts[meta.id];
    if (!impl) ggs.log(`no implementation loaded for "${meta.id}"`);
    return impl;
  }

  const clashes = (meta, others) =>
    [...others].some(m => m.excludes?.includes(meta.id) || meta.excludes?.includes(m.id));

  // Scripts put their elements in document.body as they start. Settings can arrive at
  // document_start, before there is a body, so starting waits for the page to be parsed.
  function apply() {
    if (!settings) return;
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', apply, { once: true });
      return;
    }
    const live = chaosOn() ? ggs.chaos.mix(settings) : settings;
    const on = new Map(); // id -> meta, for scripts switched on in this pass
    for (const meta of ggs.registry) {
      const impl = implFor(meta);
      if (!impl) continue;
      const cfg = ggs.config(meta, live);
      const wanted = cfg.enabled && !blocked && !clashes(meta, on.values());
      if (wanted) on.set(meta.id, meta);
      sync(meta, impl, cfg, wanted);
    }
  }

  const RECHECK_MS = 5000;
  // Single-page app, so watch the path and the game on it (party games change game under one
  // path). A game that might be competitive is blocked at once and only unblocked when the
  // check says it's friendly.
  function onPath() {
    const now = `${location.pathname}|${ggs.game.context()?.token ?? ''}`;
    if (now === path) return;
    path = now;
    ggs.game.noteLobby(location.pathname);
    const ctx = ggs.game.context();
    const maybe = ctx && ctx.mode !== 'standard' && ctx.mode !== 'challenge';
    if (maybe && !blocked) setBlocked(true, 'checking the game');
    const id = ++check;
    ggs.game.competitive().then(result => checked(id, maybe, result));
  }
  function checked(id, maybe, { competitive, why, retry }) {
    if (id !== check) return;
    // The game data couldn't be read: checked again shortly (the path test lets it through).
    if (retry) {
      setTimeout(() => {
        if (id === check) path = null;
      }, RECHECK_MS);
    }
    if (competitive || maybe) {
      ggs.debug(competitive ? 'competitive game: all scripts off' : 'friendly game: scripts on', why);
    }
    if (competitive !== blocked) setBlocked(competitive, why);
  }

  // The '_blocked' status line (why, or '' when not) greys out the popup and the panel.
  function setBlocked(on, why) {
    blocked = on;
    ggs.status('_blocked', on ? why : '');
    apply();
  }

  // The game mode goes out as the '_mode' status line, so the form can hide options
  // that do nothing in it (an option's hideIn).
  let mode = null;
  setInterval(() => {
    onPath();
    const now = ggs.game.context()?.mode ?? '';
    if (now !== mode) {
      mode = now;
      ggs.status('_mode', mode);
    }
  }, 500);

  // An empty heartbeat for the "playing now" count on the OGGS stats card (server/card.php):
  // no id, settings or game data, only sent while the tab is visible and the game isn't
  // competitive.
  const ping = () => {
    if (document.visibilityState !== 'visible' || blocked) return;
    fetch('https://oggs.orlandopb.com/ping.php', {
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
    }).catch(() => {});
  };
  setTimeout(ping, 5000);
  setInterval(ping, 2 * 60 * 1000);

  // Chaos mode calls this when its effects change.
  ggs.reapply = apply;
  ggs.onSettings(all => {
    settings = all;
    onPath();
    apply();
  });
})();
