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
