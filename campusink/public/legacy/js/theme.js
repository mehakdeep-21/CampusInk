/* ============================================================
   CampusInk — theme.js
   The theme engine.

   Every theme is a set of CSS custom-property values that get written onto
   :root. Because the entire stylesheet is already built on those tokens
   (--bg-0, --purple, --stroke …), switching a theme needs no new CSS and no
   re-render — the browser recalculates from the variables.

   Preference order:
     1. the signed-in account's saved settings (authoritative, cross-device)
     2. localStorage (so an anonymous visitor keeps their choice)
     3. the built-in Dark defaults already in base.css

   Runs before core.js so the correct palette is in place on first paint.
   ============================================================ */

(function () {
  "use strict";

  const CACHE_KEY = "campusink:appearance";
  const THEMES_KEY = "campusink:themes";

  const DEFAULTS = {
    theme: "dark",
    accent: "#8B5CF6",
    radius: 22,
    cardStyle: "glass",
    fontSize: "md",
    animationSpeed: 1,
    reducedMotion: false,
  };

  const FONT_SCALE = { sm: 0.92, md: 1, lg: 1.08, xl: 1.16 };

  const root = document.documentElement;
  let themeMap = {};
  let current = { ...DEFAULTS };

  /* ---------- storage helpers ---------- */
  function readCache(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch {
      return fallback;
    }
  }

  function writeCache(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode — preferences just will not persist */
    }
  }

  /* ---------- colour maths ----------
     The accent is a single hex value, but the UI needs lighter and darker
     relatives for glows and gradients. Derived here rather than asking the
     user to pick five colours. */
  function hexToRgb(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex));
    return m
      ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) }
      : { r: 139, g: 92, b: 246 };
  }

  function shift(hex, amount) {
    const { r, g, b } = hexToRgb(hex);
    const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
    const f = (n) => clamp(amount > 0 ? n + (255 - n) * amount : n * (1 + amount));
    return `#${[f(r), f(g), f(b)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  }

  function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  /* ---------- application ---------- */

  /**
   * Writes an appearance object onto :root.
   * @param {object}  appearance
   * @param {object}  opts
   * @param {boolean} opts.persist   also cache locally (default true)
   * @param {boolean} opts.animate   cross-fade the change (default true)
   */
  function apply(appearance, opts = {}) {
    const { persist = true, animate = true } = opts;
    current = { ...DEFAULTS, ...current, ...(appearance || {}) };

    /* A short transition on the root makes a theme swap read as a deliberate
       change rather than a flash. Removed afterwards so it never interferes
       with the scroll animations. */
    if (animate && !current.reducedMotion) {
      root.style.transition = "background-color .5s ease, color .5s ease";
      clearTimeout(apply._t);
      apply._t = setTimeout(() => (root.style.transition = ""), 600);
    }

    // 1. palette tokens
    const theme = themeMap[current.theme];
    if (theme && theme.tokens) {
      for (const [token, value] of Object.entries(theme.tokens)) {
        if (value) root.style.setProperty(token, value);
      }
    }
    root.dataset.theme = current.theme;
    root.dataset.themeMode = theme?.isLight ? "light" : "dark";

    // 2. accent — overrides the theme's purple and its derived glows
    if (current.accent) {
      root.style.setProperty("--purple", current.accent);
      root.style.setProperty("--accent", current.accent);
      root.style.setProperty("--accent-soft", shift(current.accent, 0.35));
      root.style.setProperty("--accent-deep", shift(current.accent, -0.35));
      root.style.setProperty("--glow-purple", `0 0 60px -10px ${rgba(current.accent, 0.55)}`);
    }

    // 3. geometry
    root.style.setProperty("--radius", `${current.radius}px`);
    root.style.setProperty("--radius-lg", `${Math.round(current.radius * 1.36)}px`);

    // 4. card treatment — read by the .glass rules
    root.dataset.cardStyle = current.cardStyle;

    // 5. typography scale
    root.style.setProperty("--font-scale", String(FONT_SCALE[current.fontSize] || 1));

    // 6. motion. 0 disables animation entirely, which is why the value is
    //    also mirrored onto data-reduced-motion for CSS to key off.
    const speed = current.reducedMotion ? 0 : Number(current.animationSpeed);
    root.style.setProperty("--anim-scale", String(speed));
    root.dataset.reducedMotion = current.reducedMotion || speed === 0 ? "true" : "false";

    if (window.gsap) {
      // Global GSAP timeScale keeps JS-driven motion in step with the CSS.
      window.gsap.globalTimeline.timeScale(speed === 0 ? 1000 : speed);
    }

    if (persist) writeCache(CACHE_KEY, current);

    window.dispatchEvent(new CustomEvent("campusink:theme", { detail: current }));
    return current;
  }

  /** Applies one change and pushes it to the account if signed in. */
  async function set(patch, { save = true } = {}) {
    apply({ ...current, ...patch });
    if (save && window.api && window.CampusInk?.getUser()) {
      try {
        await window.api.settings.update({ appearance: current });
      } catch {
        /* stays applied locally; will re-sync on next load */
      }
    }
    return current;
  }

  /** Loads the palette definitions. Cached so a reload is instant. */
  async function loadThemes() {
    const cached = readCache(THEMES_KEY, null);
    if (cached && Array.isArray(cached) && cached.length) {
      themeMap = Object.fromEntries(cached.map((t) => [t.key, t]));
    }

    if (!window.api) return themeMap;

    try {
      const themes = await window.api.settings.themes();
      if (Array.isArray(themes) && themes.length) {
        themeMap = Object.fromEntries(themes.map((t) => [t.key, t]));
        writeCache(THEMES_KEY, themes);
        // Re-apply now that real token values are available.
        apply(current, { animate: false });
      }
    } catch {
      /* offline — the cached definitions (or base.css defaults) stand */
    }
    return themeMap;
  }

  function list() {
    return Object.values(themeMap).sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  /* ---------- boot ----------
     Apply the cached preference synchronously so there is no flash of the
     default palette, then fetch the definitions. */
  current = { ...DEFAULTS, ...readCache(CACHE_KEY, {}) };

  // Honour the OS setting for a first-time visitor.
  if (
    !localStorage.getItem(CACHE_KEY) &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    current.reducedMotion = true;
  }

  apply(current, { animate: false, persist: false });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadThemes);
  } else {
    loadThemes();
  }

  /* When core.js confirms the session, the account's saved appearance wins. */
  window.addEventListener("campusink:session", (e) => {
    const appearance = e.detail?.settings?.appearance;
    if (appearance) apply(appearance);
  });

  window.CampusInkTheme = {
    apply,
    set,
    list,
    loadThemes,
    get current() {
      return { ...current };
    },
    DEFAULTS,
  };
})();
