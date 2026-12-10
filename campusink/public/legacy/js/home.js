/* ============================================================
   CampusInk — home.js
   Every section on the home page gets its own entrance. The list,
   in scroll order, so it is easy to keep them distinct:

     Hero          character rise + layered background
     Marquee       infinite loop, skewed by scroll velocity
     Featured      pinned horizontal scroll (the signature move)
     Categories    elastic scale-in, rippling out from the centre
     Why           3D rotateX flip, staggered
     Latest        clip-path wipe from the bottom edge
     Statistics    counters roll + divider rules draw vertically
     Testimonials  opposing infinite rows over a parallax field
     FAQ           items slide in from the right, sticky heading
     CTA           blur-to-sharp scale against a rotating aura
   ============================================================ */

(function () {
  "use strict";

  const App = window.CampusInk || {};
  const REDUCED = App.reduced;
  const HAS_GSAP = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";

  /* --------------------------------------------------------
     Splitting — run before any character animation is built
     -------------------------------------------------------- */
  if (typeof window.Splitting !== "undefined") {
    Splitting({ target: "[data-splitting]", by: "chars" });
  }

  /* --------------------------------------------------------
     Hero background: Vanta NET + particles.js + blob drift
     -------------------------------------------------------- */
  /* A WebGL mesh is the single heaviest thing on this page. Skip it outright
     on machines that are unlikely to keep up — the hero still has particles,
     gradient blobs and light rays, so nothing looks broken without it. */
  function canAffordWebGL() {
    if (navigator.deviceMemory && navigator.deviceMemory <= 4) return false;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) return false;
    if (window.matchMedia("(pointer: coarse)").matches) return false;
    return true;
  }

  function initHeroBackground() {
    if (REDUCED) return;

    // Vanta NET — a slow constellation mesh sitting furthest back
    if (window.VANTA && window.VANTA.NET && window.THREE && canAffordWebGL()) {
      try {
        window._vanta = VANTA.NET({
          el: "#vanta-bg",
          mouseControls: true,
          touchControls: false,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          scale: 1,
          scaleMobile: 1,
          color: 0x8b5cf6,
          backgroundAlpha: 0,
          points: 9,
          maxDistance: 21,
          spacing: 19,
          showDots: true,
        });
      } catch (err) {
        console.warn("Vanta unavailable:", err);
      }
    }

    // particles.js — glowing motes drifting in front of the mesh
    if (typeof window.particlesJS !== "undefined") {
      particlesJS("particles-bg", {
        particles: {
          number: { value: 34, density: { enable: true, value_area: 900 } },
          color: { value: ["#8B5CF6", "#4DA8FF", "#D946EF", "#F8FAFC"] },
          shape: { type: "circle" },
          opacity: {
            value: 0.55,
            random: true,
            anim: { enable: true, speed: 0.6, opacity_min: 0.1, sync: false },
          },
          size: {
            value: 2.4,
            random: true,
            anim: { enable: true, speed: 1.6, size_min: 0.4, sync: false },
          },
          line_linked: { enable: false },
          move: {
            enable: true,
            speed: 0.7,
            direction: "top",
            random: true,
            straight: false,
            out_mode: "out",
          },
        },
        interactivity: {
          detect_on: "canvas",
          // Hover interaction re-evaluates every particle on each mousemove.
          // The hero already has a spotlight and parallax responding to the
          // pointer, so this bought very little for the cost.
          events: {
            onhover: { enable: false },
            onclick: { enable: false },
            resize: true,
          },
          modes: {},
        },
        // retina_detect renders the canvas at 2x on high-DPI screens, i.e.
        // four times the pixels for a field of soft out-of-focus dots.
        retina_detect: false,
      });
    }

    suspendHeroBackgroundOffscreen();
  }

  /* Both canvases animate forever by default, including while the user is
     10,000px further down the page. Stop them whenever the hero is not in
     view and the rest of the site gets those frames back. */
  function suspendHeroBackgroundOffscreen() {
    const hero = document.querySelector(".hero");
    if (!hero || !("IntersectionObserver" in window)) return;

    const particlesCanvas = document.querySelector("#particles-bg canvas");

    const setRunning = (on) => {
      // Vanta exposes explicit play/pause on its effect instance.
      if (window._vanta) {
        try {
          on ? window._vanta.play() : window._vanta.pause();
        } catch (err) {
          /* older builds lack these — safe to ignore */
        }
      }

      // particles.js has no public pause, but its draw loop is a plain rAF
      // per instance; cancelling it stops the work and re-requesting resumes.
      const pjs = window.pJSDom && window.pJSDom[0] && window.pJSDom[0].pJS;
      if (pjs) {
        if (!on && pjs.fn && pjs.fn.vendors && pjs.fn.drawAnimFrame) {
          cancelAnimationFrame(pjs.fn.drawAnimFrame);
          pjs.fn.drawAnimFrame = null;
        } else if (on && pjs.fn && !pjs.fn.drawAnimFrame && pjs.fn.vendors) {
          pjs.fn.vendors.draw();
        }
      }

      if (particlesCanvas) particlesCanvas.style.visibility = on ? "" : "hidden";
      hero.classList.toggle("bg-idle", !on);
    };

    new IntersectionObserver(
      (entries) => setRunning(entries[0].isIntersecting),
      { rootMargin: "120px" }
    ).observe(hero);

    // A backgrounded tab should not be running a WebGL mesh either.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) setRunning(false);
      else setRunning(hero.getBoundingClientRect().bottom > -120);
    });
  }

  /* --------------------------------------------------------
     1. HERO — character rise, typed subtitle, floating cards
     -------------------------------------------------------- */
  function initHero() {
    // Typed.js subtitle
    if (typeof window.Typed !== "undefined" && document.getElementById("typed")) {
      new Typed("#typed", {
        strings: ["Write.", "Learn.", "Share.", "Inspire."],
        typeSpeed: 78,
        backSpeed: 40,
        backDelay: 1500,
        startDelay: 500,
        loop: true,
        smartBackspace: false,
      });
    }

    if (!HAS_GSAP) return;

    /* The gradient line is animated as one element rather than per character.
       Its colour comes from a gradient clipped to the text, and a transformed
       .char paints in its own layer that the parent's clipped background never
       reaches — which rendered the whole word invisible. It still slides up
       behind the same .line mask, so the reveal reads the same. */
    const chars = gsap.utils.toArray("#hero-title .char, #hero-title .grad-text");
    const bits = gsap.utils.toArray("[data-hero-el]");
    const floats = gsap.utils.toArray("[data-float]");

    if (REDUCED) {
      gsap.set([...chars, ...bits, ...floats], { clearProps: "all", opacity: 1 });
      return;
    }

    gsap.set(chars, { yPercent: 118, opacity: 0 });
    gsap.set(floats, { opacity: 0, y: 60, rotateY: -18, transformOrigin: "center" });

    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });

    tl.to(chars, {
      yPercent: 0,
      opacity: 1,
      duration: 1.35,
      stagger: { each: 0.026, from: "start" },
    })
      .to(
        bits,
        { opacity: 1, y: 0, duration: 1.1, stagger: 0.11 },
        "-=0.95"
      )
      .to(
        floats,
        { opacity: 1, y: 0, rotateY: 0, duration: 1.4, stagger: 0.13 },
        "-=1.15"
      );

    // Idle drift so the cards never sit perfectly still
    floats.forEach((card, i) => {
      gsap.to(card, {
        y: "+=18",
        rotate: i % 2 ? -1.6 : 1.6,
        duration: 3.4 + i * 0.6,
        ease: "sine.inOut",
        yoyo: true,
        repeat: -1,
        delay: 1.6 + i * 0.25,
      });
    });

    // Pointer parallax — each layer answers the mouse at its own depth
    const holder = document.querySelector(".hero__floats");
    if (holder && !App.touch) {
      const setters = floats.map((c) => ({
        x: gsap.quickTo(c, "xPercent", { duration: 0.9, ease: "power3" }),
        y: gsap.quickTo(c, "yPercent", { duration: 0.9, ease: "power3" }),
      }));

      document.querySelector(".hero").addEventListener(
        "mousemove",
        (e) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          setters.forEach((s, i) => {
            const depth = (i + 1) * 3.2;
            s.x(nx * depth);
            s.y(ny * depth);
          });
        },
        { passive: true }
      );
    }

    // Hero content lifts and fades as the page scrolls past it
    gsap.to(".hero__copy", {
      y: -90,
      opacity: 0.15,
      ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 0.6 },
    });

    gsap.to(".hero__floats", {
      y: -160,
      ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 0.6 },
    });

    /* Blobs are deliberately NOT scroll-scrubbed.

       Each is a 60px-blurred layer covering up to a third of the viewport.
       Driving its transform from scroll forced the compositor to re-rasterize
       that blurred texture on every scroll frame — profiling identified this
       as the single most expensive thing on the page.

       They now drift on one cheap CSS keyframe instead. Visually near
       identical (these are out-of-focus light; nobody tracks their exact
       position) and it costs nothing per scroll frame. */
    gsap.utils.toArray("[data-blob]").forEach((b, i) => {
      b.classList.add("blob--drift");
      b.style.animationDelay = `${i * -7}s`;
    });
  }

  /* --------------------------------------------------------
     2. MARQUEE — seamless loop, skewed by scroll velocity
     -------------------------------------------------------- */
  function loopStrip(el, duration, direction) {
    if (!el || !HAS_GSAP || REDUCED) return null;

    const kids = Array.from(el.children);
    if (!kids.length) return null;

    const gap = parseFloat(getComputedStyle(el).gap) || 0;
    let dist = 0;
    kids.forEach((k) => (dist += k.getBoundingClientRect().width + gap));
    if (dist <= 0) return null;

    // One duplicate set is enough for the wrap to be invisible
    kids.forEach((k) => el.appendChild(k.cloneNode(true)));

    const from = direction > 0 ? -dist : 0;
    const to = direction > 0 ? 0 : -dist;

    return gsap.fromTo(
      el,
      { x: from },
      { x: to, duration, ease: "none", repeat: -1 }
    );
  }

  function initMarquee() {
    const track = document.getElementById("marquee-track");
    const tween = loopStrip(track, 26, -1);
    if (!tween) return;

    /* Scroll velocity leans the strip and briefly speeds it up.

       Registered on cinema.js's single global scroll listener rather than
       creating a second one — velocity was previously being computed twice
       per frame for no reason. */
    const skewTo = gsap.quickTo(track, "skewX", { duration: 0.7, ease: "power3" });

    const consumers = (window.__ciScrollConsumers = window.__ciScrollConsumers || []);
    consumers.push((rawVelocity) => {
      const v = gsap.utils.clamp(-18, 18, rawVelocity / 220);
      skewTo(v);
      tween.timeScale(gsap.utils.clamp(0.4, 3.2, 1 + Math.abs(v) / 8));
    });
  }

  /* --------------------------------------------------------
     3. FEATURED
     Replaced by the 3D coverflow in cinema.js (initCoverflow). The old
     flat pinned-gallery module used to live here; it was left targeting
     markup that no longer exists, so it has been removed rather than
     kept as a no-op.
     -------------------------------------------------------- */

  /* --------------------------------------------------------
     4. CATEGORIES — elastic scale-in rippling from the centre
     -------------------------------------------------------- */
  function initCategories() {
    const grid = document.getElementById("cats");
    if (!grid || !HAS_GSAP || REDUCED) return;

    gsap.from(grid.children, {
      scale: 0.55,
      opacity: 0,
      y: 40,
      duration: 1.1,
      ease: "back.out(1.7)",
      stagger: { each: 0.055, from: "center", grid: "auto" },
      scrollTrigger: { trigger: grid, start: "top 82%", once: true },
    });
  }

  /* --------------------------------------------------------
     5. WHY — 3D rotateX flip
     -------------------------------------------------------- */
  function initFeatures() {
    const grid = document.getElementById("features");
    if (!grid || !HAS_GSAP || REDUCED) return;

    gsap.set(grid, { perspective: 1000 });

    gsap.from(grid.children, {
      rotateX: -62,
      y: 70,
      opacity: 0,
      transformOrigin: "50% 0%",
      duration: 1.15,
      ease: "power3.out",
      stagger: 0.09,
      scrollTrigger: { trigger: grid, start: "top 80%", once: true },
    });
  }

  /* --------------------------------------------------------
     6. LATEST — clip-path wipe from the bottom edge
     -------------------------------------------------------- */
  /**
   * Replaces the hand-written cards in #blog-grid with real posts.
   *
   * The markup in index.html is a design placeholder — six invented posts
   * whose "Read More" pointed at signin.html, so clicking any of them led
   * nowhere. It stays in the HTML as the no-JS/offline fallback and is only
   * swapped out once a real response arrives.
   */
  async function loadLatest() {
    const grid = document.getElementById("blog-grid");
    if (!grid || !window.api || !window.CampusInk?.buildPostCard) return;

    let posts = [];
    try {
      // api.get unwraps the { success, data } envelope, so this is the array.
      const res = await window.api.posts.list({ limit: 6, sort: "recent" });
      posts = Array.isArray(res) ? res : res?.posts || [];
    } catch {
      return; // leave the placeholder markup in place
    }
    if (!posts.length) return;

    grid.replaceChildren(...posts.map((p) => window.CampusInk.buildPostCard(p)));
  }

  function initLatest() {
    const grid = document.getElementById("blog-grid");
    if (!grid || !HAS_GSAP || REDUCED) return;

    gsap.utils.toArray(grid.children).forEach((card, i) => {
      gsap.fromTo(
        card,
        { clipPath: "inset(0% 0% 100% 0%)", y: 45 },
        {
          clipPath: "inset(0% 0% 0% 0%)",
          y: 0,
          duration: 1.25,
          ease: "expo.out",
          delay: (i % 3) * 0.09,
          scrollTrigger: { trigger: card, start: "top 88%", once: true },
        }
      );
    });
  }

  /* --------------------------------------------------------
     7. STATISTICS — counters + divider rules
     -------------------------------------------------------- */
  function initCounters() {
    // Plain DOM query, not gsap.utils.toArray — this runs before the HAS_GSAP
    // guard below, and touching `gsap` when the CDN failed would throw and
    // abort every section built after this one.
    const nums = Array.from(document.querySelectorAll("[data-counter]"));
    if (!nums.length) return;

    nums.forEach((el) => {
      const target = parseFloat(el.dataset.counter) || 0;
      const suffix = el.dataset.suffix || "";

      if (!HAS_GSAP || REDUCED) {
        el.textContent = target + suffix;
        return;
      }

      const state = { v: 0 };
      ScrollTrigger.create({
        trigger: el,
        start: "top 88%",
        once: true,
        onEnter: () => {
          gsap.to(state, {
            v: target,
            duration: 2.2,
            ease: "power2.out",
            onUpdate: () => {
              el.textContent = Math.round(state.v).toLocaleString() + suffix;
            },
          });
        },
      });
    });

    if (!HAS_GSAP || REDUCED) return;

    gsap.from(".stats-grid .stat", {
      y: 40,
      opacity: 0,
      duration: 1,
      ease: "expo.out",
      stagger: 0.1,
      scrollTrigger: { trigger: ".stats-band", start: "top 85%", once: true },
    });

    // The divider rules live on ::before, so they are driven by a class
    // and CSS transitions rather than by GSAP directly.
    ScrollTrigger.create({
      trigger: ".stats-band",
      start: "top 85%",
      once: true,
      onEnter: () => document.querySelector(".stats-band").classList.add("is-in"),
    });
  }

  /* --------------------------------------------------------
     8. TESTIMONIALS — opposing rows + parallax field
     -------------------------------------------------------- */
  function initTestimonials() {
    document.querySelectorAll("[data-tst-row]").forEach((row) => {
      const dir = parseInt(row.dataset.tstRow, 10) || 1;
      const tween = loopStrip(row, 52, dir);

      // pause on hover so a quote can actually be read
      if (tween) {
        row.addEventListener("mouseenter", () => gsap.to(tween, { timeScale: 0, duration: 0.6 }));
        row.addEventListener("mouseleave", () => gsap.to(tween, { timeScale: 1, duration: 0.6 }));
      }
    });

    if (!HAS_GSAP || REDUCED) return;

    gsap.to("#tst-bg", {
      yPercent: 18,
      ease: "none",
      scrollTrigger: { trigger: ".tst", start: "top bottom", end: "bottom top", scrub: 1 },
    });
  }

  /* --------------------------------------------------------
     9. FAQ — accordion
     -------------------------------------------------------- */
  function initAccordion() {
    const acc = document.getElementById("acc");
    if (!acc) return;

    const items = Array.from(acc.querySelectorAll(".acc__item"));

    const close = (item) => {
      const panel = item.querySelector(".acc__panel");
      const btn = item.querySelector(".acc__btn");
      item.classList.remove("is-open");
      btn.setAttribute("aria-expanded", "false");
      if (HAS_GSAP && !REDUCED) {
        gsap.to(panel, { height: 0, duration: 0.5, ease: "expo.out" });
      } else {
        panel.style.height = "0px";
      }
    };

    const open = (item) => {
      const panel = item.querySelector(".acc__panel");
      const btn = item.querySelector(".acc__btn");
      item.classList.add("is-open");
      btn.setAttribute("aria-expanded", "true");
      if (HAS_GSAP && !REDUCED) {
        gsap.to(panel, { height: "auto", duration: 0.65, ease: "expo.out" });
        gsap.fromTo(
          panel.querySelector("p"),
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.7, ease: "expo.out", delay: 0.06 }
        );
      } else {
        panel.style.height = "auto";
      }
    };

    items.forEach((item) => {
      item.querySelector(".acc__btn").addEventListener("click", () => {
        const isOpen = item.classList.contains("is-open");
        items.forEach((other) => other !== item && other.classList.contains("is-open") && close(other));
        isOpen ? close(item) : open(item);
      });
    });

    // First question starts open so the section never reads as empty
    if (items[0]) open(items[0]);

    if (!HAS_GSAP || REDUCED) return;

    gsap.from(items, {
      x: 60,
      opacity: 0,
      duration: 0.95,
      ease: "expo.out",
      stagger: 0.07,
      scrollTrigger: { trigger: acc, start: "top 80%", once: true },
    });
  }

  /* --------------------------------------------------------
     10. CTA — blur-to-sharp scale
     -------------------------------------------------------- */
  function initCta() {
    const cta = document.getElementById("cta");
    if (!cta) return;

    // The rotating aura is paused in CSS; only let it run while on screen.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => cta.classList.toggle("is-live", entries[0].isIntersecting),
        { rootMargin: "100px" }
      ).observe(cta);
    } else {
      cta.classList.add("is-live");
    }

    if (!HAS_GSAP || REDUCED) return;

    // Scale + fade only. Tweening `filter: blur()` on a section this large
    // means re-blurring the whole box every frame of the entrance — it was
    // the most expensive second on the page for a barely visible effect.
    gsap.fromTo(
      cta,
      { scale: 0.9, opacity: 0 },
      {
        scale: 1,
        opacity: 1,
        duration: 1.4,
        ease: "expo.out",
        scrollTrigger: { trigger: cta, start: "top 85%", once: true },
      }
    );

    gsap.from(cta.querySelectorAll(".char"), {
      yPercent: 100,
      opacity: 0,
      duration: 1,
      ease: "expo.out",
      stagger: 0.02,
      scrollTrigger: { trigger: cta, start: "top 78%", once: true },
    });
  }

  /* --------------------------------------------------------
     Generic reveals — for anything marked data-reveal
     -------------------------------------------------------- */
  function initGenericReveals() {
    if (!HAS_GSAP) return;

    if (REDUCED) {
      gsap.set("[data-reveal]", { clearProps: "all", opacity: 1 });
      return;
    }

    // Headings split into characters
    gsap.utils.toArray('[data-reveal="chars"]').forEach((el) => {
      const chars = el.querySelectorAll(".char");
      if (!chars.length) return;
      gsap.from(chars, {
        yPercent: 105,
        opacity: 0,
        duration: 1.1,
        ease: "expo.out",
        stagger: 0.02,
        scrollTrigger: { trigger: el, start: "top 88%", once: true },
      });
    });

    // Plain fade-ups
    gsap.utils.toArray('[data-reveal="fade"]').forEach((el) => {
      gsap.from(el, {
        y: 30,
        opacity: 0,
        duration: 1,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
      });
    });

    // Section dividers wipe outward from the centre
    gsap.utils.toArray(".divider").forEach((d) => {
      gsap.from(d, {
        scaleX: 0,
        duration: 1.4,
        ease: "expo.out",
        scrollTrigger: { trigger: d, start: "top 92%", once: true },
      });
    });

    // Footer wordmark rises out of the bottom edge
    const wm = document.querySelector(".footer__wordmark");
    if (wm) {
      gsap.from(wm, {
        yPercent: 45,
        opacity: 0,
        duration: 1.6,
        ease: "expo.out",
        scrollTrigger: { trigger: ".footer", start: "top 60%", once: true },
      });
    }
  }

  /* --------------------------------------------------------
     Boot — sections that animate on scroll can build immediately;
     the hero waits for the preloader to finish.
     -------------------------------------------------------- */
  function build() {
    initHeroBackground();
    initMarquee();

    initCategories();
    initFeatures();
    // Real posts first, then the reveal — initLatest animates whatever
    // children the grid has, so animating the placeholders and swapping them
    // afterwards would leave the real cards stuck at their start values.
    loadLatest()
      .catch(() => {})
      .finally(() => {
        initLatest();
        if (HAS_GSAP) ScrollTrigger.refresh();
      });
    initCounters();
    initTestimonials();
    initAccordion();
    initCta();
    initGenericReveals();

    if (HAS_GSAP) {
      // Fonts land after first paint and change every measurement
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => ScrollTrigger.refresh());
      }
      window.addEventListener("load", () => ScrollTrigger.refresh());
    }
  }

  window.addEventListener("campusink:loaded", initHero, { once: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
