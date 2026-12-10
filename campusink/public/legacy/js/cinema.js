/* ============================================================
   CampusInk — cinema.js
   The premium motion layer, built to the reference's benchmark.

   SCOPE — this file is the motion layer SHARED across pages (index, blog,
   profile). Page-specific motion lives beside its page: home.js owns the
   homepage hero, its section reveals and its marquee. That split is the
   reason both files exist; they are not two competing systems, though they
   looked like it while this file still carried a second hero timeline
   (`initHeroCinema`), a second reveal engine (`initReveals` + `REVEALS`)
   and a pointer-light effect. None of the three was reachable — no page
   ever had `data-cine-hero`, `data-reveal-cine` or `data-pointer-light` —
   so all 156 lines were deleted rather than wired up. If you want a
   cinematic reveal, extend home.js's `[data-reveal]`; do not reintroduce a
   parallel attribute here.

   Three things separate this from ordinary scroll animation:

   1. OVERLAP. Timelines start before the previous one finishes, using
      negative position offsets. Sequential animation is what makes a page
      feel like a slideshow.
   2. COMPOUND TRANSFORMS. Every reveal combines at least three of
      translate / rotate / scale / blur / clip-path. A lone fade-up reads
      as a template.
   3. CONTINUOUS STATE. Panels respond to their distance from the viewport
      centre on every frame, so the composition is always resolving rather
      than snapping between two states.
   ============================================================ */

(function () {
  "use strict";

  const App = window.CampusInk || {};
  const HAS = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  const REDUCED = App.reduced || document.documentElement.dataset.reducedMotion === "true";

  if (!HAS) return;

  /* Local clamp — avoids a gsap.utils call inside the per-frame loop. */
  const clamp = (min, max, v) => (v < min ? min : v > max ? max : v);

  /* --------------------------------------------------------
     1. THE 3D COVERFLOW
     Panels travel horizontally while their rotation, depth, scale, blur
     and opacity are all driven by distance from the viewport centre.
     -------------------------------------------------------- */
  function initCoverflow() {
    const stage = document.querySelector("[data-flow]");
    if (!stage) return;

    const track = stage.querySelector(".flow__track");
    const panels = gsap.utils.toArray(".flow__panel", stage);
    if (!track || !panels.length) return;

    const mm = gsap.matchMedia();

    mm.add("(min-width: 901px)", () => {
      /* quickSetters bypass GSAP's property parsing — with six properties
         per panel updating every frame, this is the difference between
         smooth and janky. */
      const setters = panels.map((p) => ({
        el: p,
        rotY: gsap.quickSetter(p, "rotationY", "deg"),
        z: gsap.quickSetter(p, "z", "px"),
        scale: gsap.quickSetter(p, "scale"),
        opacity: gsap.quickSetter(p, "opacity"),
        media: p.querySelector(".flow__media"),
        mediaX: p.querySelector(".flow__media")
          ? gsap.quickSetter(p.querySelector(".flow__media"), "xPercent")
          : null,
        // Tracks the current coarse depth band so the class is only written
        // when it actually changes, not on every frame.
        band: -1,
      }));

      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 120);

      /* Panel geometry is measured ONCE per layout, not per frame.

         The original version called getBoundingClientRect() on every panel
         inside the scroll callback — immediately after GSAP had written new
         transforms. That read-after-write pattern forces a synchronous layout
         recalculation on every single scroll frame, which is one of the most
         reliable ways to lose 60fps.

         Each panel's resting centre is static; only the track's x changes.
         So we cache the centres and derive screen position arithmetically. */
      let centres = [];
      let halfVw = window.innerWidth / 2;

      function measure() {
        halfVw = window.innerWidth / 2;
        centres = setters.map((s) => s.el.offsetLeft + s.el.offsetWidth / 2);
      }

      /** Pure math — no DOM reads, so nothing can invalidate layout. */
      function resolve(trackX) {
        const x = trackX !== undefined ? trackX : gsap.getProperty(track, "x");
        for (let i = 0; i < setters.length; i++) {
          const s = setters[i];
          // Screen centre = resting centre + however far the track has moved.
          const centre = centres[i] + x;
          const d = clamp(-1.6, 1.6, (centre - halfVw) / halfVw);
          const a = d < 0 ? -d : d;

          /* Only compositor-friendly properties are touched per frame.

             The previous version also wrote `filter: blur(Npx)` here. Blur is
             not composited — every distinct radius forces the GPU to
             re-rasterize the whole panel, and doing that for seven large
             panels sixty times a second is what made this section stutter.

             Depth now comes from rotation, Z, scale and opacity alone, all of
             which the compositor handles without repainting. */
          s.rotY(-d * 34);            // lean away from centre
          s.z(-a * 340);              // recede into depth
          s.scale(1 - a * 0.14);      // shrink with distance
          s.opacity(1 - a * 0.42);    // fade toward the edges
          if (s.mediaX) s.mediaX(d * 9);

          /* Softness is kept, but quantised into three bands applied as
             classes. A class flips a handful of times across the whole scroll
             instead of producing a new blur radius every frame. */
          const band = a < 0.42 ? 0 : a < 0.9 ? 1 : 2;
          if (band !== s.band) {
            s.band = band;
            s.el.classList.remove("is-near", "is-mid", "is-far");
            s.el.classList.add(band === 0 ? "is-near" : band === 1 ? "is-mid" : "is-far");
          }
        }
      }

      measure();

      const drift = gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: stage,
          start: "top top",
          end: () => "+=" + distance() * 1.15,
          pin: true,
          scrub: 0.6,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          // self.progress avoids reading the transform back off the element.
          onUpdate: (self) => resolve(-distance() * self.progress),
          /* `self`, not the outer `drift` const.
             onRefresh fires during the gsap.to() call that creates `drift`,
             so referencing `drift` here hits its temporal dead zone and
             throws — inside a GSAP callback, where it is swallowed and the
             whole coverflow silently fails to initialise. */
          onRefresh: (self) => {
            measure();
            resolve(-distance() * self.progress);
          },
        },
      });

      resolve(0);

      return () => {
        drift.scrollTrigger?.kill();
        drift.kill();
        panels.forEach((p) => gsap.set(p, { clearProps: "all" }));
        gsap.set(track, { clearProps: "x" });
      };
    });
  }

  /* --------------------------------------------------------
     2. TILTING CARDS — parallax layers inside a hovered card
     -------------------------------------------------------- */
  function initCardDepth() {
    if (REDUCED || App.touch) return;

    gsap.utils.toArray("[data-depth-card]").forEach((card) => {
      const layers = gsap.utils.toArray("[data-depth]", card);
      const qx = gsap.quickTo(card, "rotationY", { duration: 0.7, ease: "power3" });
      const qy = gsap.quickTo(card, "rotationX", { duration: 0.7, ease: "power3" });

      const layerSetters = layers.map((l) => ({
        depth: parseFloat(l.dataset.depth) || 10,
        x: gsap.quickTo(l, "x", { duration: 0.8, ease: "power3" }),
        y: gsap.quickTo(l, "y", { duration: 0.8, ease: "power3" }),
      }));

      card.style.transformStyle = "preserve-3d";

      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        qx(nx * 9);
        qy(-ny * 9);
        layerSetters.forEach((s) => {
          s.x(nx * s.depth);
          s.y(ny * s.depth);
        });
      });

      card.addEventListener("pointerleave", () => {
        qx(0);
        qy(0);
        layerSetters.forEach((s) => {
          s.x(0);
          s.y(0);
        });
      });
    });
  }

  /* --------------------------------------------------------
     6. PARALLAX MEDIA — layers move at their own rate
     -------------------------------------------------------- */
  function initParallax() {
    if (REDUCED) return;

    gsap.utils.toArray("[data-parallax]").forEach((el) => {
      const amount = parseFloat(el.dataset.parallax) || 15;
      gsap.fromTo(
        el,
        { yPercent: -amount / 2 },
        {
          yPercent: amount / 2,
          ease: "none",
          scrollTrigger: {
            trigger: el.closest("section, .band, .flow") || el,
            start: "top bottom",
            end: "bottom top",
            scrub: 1,
          },
        }
      );
    });
  }

  /* --------------------------------------------------------
     7. THE SINGLE GLOBAL SCROLL LISTENER

     Progress readout, velocity skew and the marquee's speed all need the
     same two numbers every frame — scroll progress and scroll velocity.
     Previously each created its own global ScrollTrigger and called
     getVelocity() independently, so the work was done three times per frame.

     One trigger now computes both once and fans the values out.
     -------------------------------------------------------- */
  function initGlobalScroll() {
    const bar = document.querySelector(".frame-progress__rail i");
    const num = document.querySelector("[data-progress-num]");

    const skewTargets = REDUCED ? [] : gsap.utils.toArray("[data-velocity]");
    const skewSetters = skewTargets.map((t) =>
      gsap.quickTo(t, "skewY", { duration: 0.8, ease: "power3" })
    );

    // Anything that wants scroll velocity registers here instead of making
    // its own trigger. home.js's marquee hooks in through this.
    const consumers = (window.__ciScrollConsumers = window.__ciScrollConsumers || []);

    let lastPct = -1;

    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: (self) => {
        const p = self.progress;

        if (bar) bar.style.transform = `scaleX(${p})`;

        // Only touch the DOM when the rounded value actually changes,
        // instead of writing the same string 60 times a second.
        if (num) {
          const pct = Math.round(p * 100);
          if (pct !== lastPct) {
            lastPct = pct;
            num.textContent = String(pct).padStart(2, "0");
          }
        }

        if (!skewSetters.length && !consumers.length) return;

        const raw = self.getVelocity();
        if (skewSetters.length) {
          const v = clamp(-6, 6, raw / 400);
          for (const s of skewSetters) s(v);
        }
        for (const fn of consumers) fn(raw);
      },
    });
  }

  /* --------------------------------------------------------
     Boot
     -------------------------------------------------------- */
  function build() {
    initCoverflow();
    initCardDepth();
    initParallax();
    initGlobalScroll();

    if (document.fonts?.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }

  window.CampusInkCinema = { initCoverflow };
})();
