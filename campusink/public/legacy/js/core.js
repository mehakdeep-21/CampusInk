/* ============================================================
   CampusInk — core.js
   Shared behaviour for every page:
   preloader · smooth scroll · custom cursor · navigation ·
   auth session · toasts · micro-interactions · page transitions
   ============================================================ */

(function () {
  "use strict";

  /* --------------------------------------------------------
     0. Environment flags
     -------------------------------------------------------- */
  document.documentElement.classList.add("js");

  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TOUCH = window.matchMedia("(hover: none), (pointer: coarse)").matches;
  const HAS_GSAP = typeof window.gsap !== "undefined";

  if (HAS_GSAP && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
  }

  /* Public namespace so page scripts can reuse these helpers. */
  const App = (window.CampusInk = {
    reduced: REDUCED,
    touch: TOUCH,
    lenis: null,
  });

  /* --------------------------------------------------------
     1. Smooth scrolling (Lenis) wired into GSAP's ticker
     -------------------------------------------------------- */
  function initLenis() {
    if (typeof window.Lenis === "undefined" || REDUCED) return;

    /* `duration` is the knob for how the whole site feels. Higher = more
       glide but more delay between the wheel and the screen, which reads as
       lag. 0.9 keeps a premium settle while staying responsive; anything
       past ~1.2 starts to feel disconnected, especially inside the pinned
       gallery where ScrollTrigger's own scrub smoothing adds to it. */
    const lenis = new Lenis({
      duration: 0.9,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.6,
    });

    App.lenis = lenis;

    if (HAS_GSAP && window.ScrollTrigger) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => {
        lenis.raf(t);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }
  }

  App.scrollTo = function (target, offset = 0) {
    if (App.lenis) App.lenis.scrollTo(target, { offset, duration: 1.3 });
    else {
      const el = typeof target === "string" ? document.querySelector(target) : target;
      if (el) el.scrollIntoView({ behavior: "smooth" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  /* --------------------------------------------------------
     2. Lottie mounting
     Any element with data-lottie="<key>" gets that animation.
     -------------------------------------------------------- */
  function initLottie(scope = document) {
    if (typeof window.lottie === "undefined" || !window.LOTTIE_DATA) return;

    scope.querySelectorAll("[data-lottie]").forEach((el) => {
      if (el.dataset.lottieMounted) return;
      const data = window.LOTTIE_DATA[el.dataset.lottie];
      if (!data) return;

      el.dataset.lottieMounted = "1";
      const anim = lottie.loadAnimation({
        container: el,
        renderer: "svg",
        loop: el.dataset.lottieLoop !== "false",
        autoplay: el.dataset.lottieAuto !== "false",
        // structuredClone keeps lottie from mutating the shared source object
        animationData: structuredClone(data),
      });
      el._lottie = anim;
    });
  }
  App.initLottie = initLottie;

  App.playLottie = function (el) {
    if (el && el._lottie) {
      el._lottie.goToAndPlay(0, true);
    }
  };

  /* --------------------------------------------------------
     3. Preloader
     Counter → wordmark rise → curtain split
     -------------------------------------------------------- */
  function initLoader() {
    const loader = document.querySelector(".loader");
    const done = () => {
      document.body.classList.remove("is-loading");
      window.dispatchEvent(new CustomEvent("campusink:loaded"));
      if (App.lenis) App.lenis.start();
    };

    if (!loader) {
      done();
      return;
    }

    document.body.classList.add("is-loading");
    if (App.lenis) App.lenis.stop();

    const fill = loader.querySelector(".loader__fill");
    const pct = loader.querySelector(".loader__pct");
    const word = loader.querySelector(".loader__word");
    const curtain = document.querySelector(".loader__curtain");

    // split the wordmark into per-letter spans for the rise
    if (word && !word.dataset.split) {
      word.dataset.split = "1";
      word.innerHTML = word.textContent
        .trim()
        .split("")
        .map((c) => `<span>${c === " " ? "&nbsp;" : c}</span>`)
        .join("");
    }

    if (!HAS_GSAP || REDUCED) {
      loader.remove();
      if (curtain) curtain.remove();
      done();
      return;
    }

    const letters = word ? word.querySelectorAll("span") : [];
    const counter = { v: 0 };
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      loader.remove();
      if (curtain) curtain.remove();
      done();
    };

    const tl = gsap.timeline({ onComplete: finish });

    /* Failsafe: requestAnimationFrame is throttled to a standstill in
       background tabs, which would otherwise leave the page stuck behind
       the curtain. Force the intro through if it has not finished in time. */
    const bail = setTimeout(() => {
      if (!finished) {
        tl.kill();
        finish();
      }
    }, 7000);

    tl.eventCallback("onComplete", () => {
      clearTimeout(bail);
      finish();
    });

    // A tab that was hidden during load catches up the moment it is shown.
    document.addEventListener("visibilitychange", function onVis() {
      if (document.visibilityState === "visible" && !finished) {
        document.removeEventListener("visibilitychange", onVis);
        setTimeout(() => {
          if (!finished) {
            tl.progress(1);
          }
        }, 2500);
      }
    });

    tl.set(letters, { yPercent: 115, opacity: 0 })
      .to(letters, {
        yPercent: 0,
        opacity: 1,
        duration: 1,
        ease: "expo.out",
        stagger: 0.045,
      })
      .to(
        counter,
        {
          v: 100,
          duration: 1.9,
          ease: "power2.inOut",
          onUpdate: () => {
            const n = Math.round(counter.v);
            if (pct) pct.textContent = String(n).padStart(3, "0");
            if (fill) fill.style.width = n + "%";
          },
        },
        0.15
      )
      .to(letters, {
        yPercent: -115,
        opacity: 0,
        duration: 0.65,
        ease: "expo.in",
        stagger: 0.028,
      })
      .to(loader, { opacity: 0, duration: 0.45, ease: "power2.inOut" }, "-=0.3");

    // curtain panels peel away, revealing the page underneath
    if (curtain) {
      tl.to(
        curtain.querySelectorAll("i"),
        {
          scaleY: 0,
          duration: 1,
          ease: "expo.inOut",
          stagger: 0.07,
        },
        "-=0.45"
      );
    }
  }

  /* --------------------------------------------------------
     4. Custom cursor + spotlight
     -------------------------------------------------------- */
  function initCursor() {
    if (TOUCH || REDUCED || !HAS_GSAP) return;

    const dot = document.querySelector(".cursor");
    const ring = document.querySelector(".cursor-ring");
    const spot = document.querySelector(".spotlight");
    if (!dot || !ring) return;

    // quickTo gives each layer its own lag, so they trail the pointer
    const dx = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power3" });
    const dy = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power3" });
    const rx = gsap.quickTo(ring, "x", { duration: 0.55, ease: "power3" });
    const ry = gsap.quickTo(ring, "y", { duration: 0.55, ease: "power3" });
    const sx = spot ? gsap.quickTo(spot, "x", { duration: 1.1, ease: "power3" }) : null;
    const sy = spot ? gsap.quickTo(spot, "y", { duration: 1.1, ease: "power3" }) : null;

    window.addEventListener(
      "mousemove",
      (e) => {
        dx(e.clientX);
        dy(e.clientY);
        rx(e.clientX);
        ry(e.clientY);
        if (sx) {
          sx(e.clientX);
          sy(e.clientY);
        }
        if (!document.body.classList.contains("spot-on")) {
          document.body.classList.add("spot-on");
        }
      },
      { passive: true }
    );

    document.addEventListener("mouseleave", () => document.body.classList.remove("spot-on"));

    // Delegated hover states — works for elements added later too.
    const GROW = "button, .btn, .ibtn, .cat, .acc__btn, input[type='submit']";
    const LINK = "a, label.check, .link-u";

    document.addEventListener(
      "mouseover",
      (e) => {
        if (e.target.closest(GROW)) document.body.classList.add("cursor-grow");
        else if (e.target.closest(LINK)) document.body.classList.add("cursor-link");
      },
      { passive: true }
    );

    document.addEventListener(
      "mouseout",
      (e) => {
        if (e.target.closest(GROW)) document.body.classList.remove("cursor-grow");
        if (e.target.closest(LINK)) document.body.classList.remove("cursor-link");
      },
      { passive: true }
    );
  }

  /* --------------------------------------------------------
     5. Session

     The real session lives in HttpOnly cookies, which this script cannot
     read by design. What is cached here is only a *hint* about the signed-in
     user, so the navigation can render its correct state on first paint
     instead of flashing "Sign In" and then swapping.

     The server is always the authority: hydrate() calls /auth/me on boot and
     corrects the hint. Nothing security-relevant is stored client-side.
     -------------------------------------------------------- */
  const SESSION_KEY = "campusink:user";

  App.getUser = function () {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  };

  App.setUser = function (user) {
    if (!user) return App.clearUser();
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    syncAuthUI();
  };

  App.clearUser = function () {
    localStorage.removeItem(SESSION_KEY);
    syncAuthUI();
  };

  /**
   * Confirms the cached hint against the server. Runs once on every page load.
   * A 401 simply means the cookies expired — clear the hint and move on.
   */
  App.hydrateSession = async function hydrateSession() {
    if (!window.api) return null;
    try {
      const { user, settings } = await window.api.auth.me();
      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      App.user = user;
      App.settings = settings;
      syncAuthUI();
      window.dispatchEvent(new CustomEvent("campusink:session", { detail: { user, settings } }));
      return user;
    } catch (err) {
      if (err && err.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        App.user = null;
        syncAuthUI();
      }
      window.dispatchEvent(new CustomEvent("campusink:session", { detail: { user: null } }));
      return null;
    }
  };

  /* --------------------------------------------------------
     Account menu

     One trigger, one panel. Replaces the old row of Sign In /
     Forgot Password / Sign Up items in the top bar — account actions are a
     different kind of thing from site navigation and should not compete
     with it for space or weight.
     -------------------------------------------------------- */
  function initAccountMenu() {
    const wrap = document.getElementById("acct");
    const trigger = document.getElementById("acct-trigger");
    if (!wrap || !trigger) return;

    const setOpen = (open) => {
      wrap.classList.toggle("is-open", open);
      trigger.setAttribute("aria-expanded", String(open));
      if (open && HAS_GSAP && !REDUCED) {
        gsap.fromTo(
          wrap.querySelectorAll(".acct__menu > div:not(.hidden) > *"),
          { y: -8, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45, ease: "expo.out", stagger: 0.04 }
        );
      }
    };

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(!wrap.classList.contains("is-open"));
    });

    // Click anywhere else closes it.
    document.addEventListener("click", (e) => {
      if (!wrap.contains(e.target)) setOpen(false);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && wrap.classList.contains("is-open")) {
        setOpen(false);
        trigger.focus();
      }
    });

    // Following a link should not leave the panel hanging open behind the
    // page transition.
    wrap.addEventListener("click", (e) => {
      if (e.target.closest("a, [data-logout]")) setOpen(false);
    });
  }

  /**
   * Points the account links at the signed-in user and paints their avatar.
   * Called from syncAuthUI so it stays correct after sign-in and sign-out.
   */
  function paintAccountMenu(user) {
    const face = document.getElementById("acct-face");
    const avatar = document.getElementById("acct-avatar");

    const initials = (name) =>
      String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

    [face, avatar].forEach((el) => {
      if (!el) return;
      if (user?.avatar) {
        el.textContent = "";
        el.style.backgroundImage = `url("${user.avatar}")`;
      } else if (user) {
        el.style.backgroundImage = "";
        el.textContent = initials(user.name);
      } else {
        el.style.backgroundImage = "";
        el.innerHTML = '<i class="fa-solid fa-user"></i>';
      }
    });

    if (!user) return;

    // Deep links into the profile page's tabs.
    const q = encodeURIComponent(user.username || "");
    const set = (id, href) => {
      const el = document.getElementById(id);
      if (el) el.href = href;
    };
    set("acct-profile", `profile.html?u=${q}`);
    set("acct-drafts", `profile.html?u=${q}&tab=drafts`);
    set("acct-saved", `profile.html?u=${q}&tab=bookmarks`);
    set("acct-settings", `profile.html?u=${q}&settings=1`);
  }

  /**
   * Calls-to-action that mean different things depending on who is looking.
   *
   * "Start Writing" pointing at the sign-up form is correct for a visitor and
   * actively broken for someone already signed in — it bounced them straight
   * back to a form they had just completed. Each marked link carries both
   * destinations and both labels, and swaps between them here.
   */
  function syncCtas(user) {
    document.querySelectorAll("[data-cta]").forEach((el) => {
      const suffix = user ? "in" : "out";
      const href = el.dataset[`href${suffix === "in" ? "In" : "Out"}`];
      const label = el.dataset[`label${suffix === "in" ? "In" : "Out"}`];
      if (href) el.setAttribute("href", href);
      const slot = el.querySelector("[data-cta-label]");
      if (slot && label) slot.textContent = label;
    });
  }

  /* Show "Log Out" only while signed in; Sign Up / Sign In only while out. */
  function syncAuthUI() {
    const user = App.getUser();
    paintAccountMenu(user);
    syncCtas(user);
    document.querySelectorAll("[data-auth='in']").forEach((el) => {
      el.classList.toggle("hidden", !user);
    });
    document.querySelectorAll("[data-auth='out']").forEach((el) => {
      el.classList.toggle("hidden", !!user);
    });
    document.querySelectorAll("[data-user-name]").forEach((el) => {
      el.textContent = user ? user.name || user.username || "Student" : "";
    });
  }
  App.syncAuthUI = syncAuthUI;

  function initLogout() {
    document.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-logout]");
      if (!btn) return;
      e.preventDefault();

      /* Ask the server to revoke the refresh token and clear the cookies.
         The local hint is cleared regardless of the outcome — if the network
         call fails the user must still end up signed out on this device. */
      try {
        if (window.api) await window.api.auth.logout();
      } catch {
        /* offline or already expired — the cookies still get cleared below */
      }

      App.clearUser();
      App.user = null;

      const onHome = /(^|\/)(index\.html)?$/.test(location.pathname.split("/").pop() || "index.html");

      if (onHome) {
        App.toast("You are successfully logged out.", "success");
        App.scrollTo(0);
      } else {
        // Flag the message so the home page can raise it after redirecting.
        sessionStorage.setItem("campusink:flash", "You are successfully logged out.");
        App.navigate("index.html");
      }
    });
  }

  /* Any message parked in sessionStorage surfaces on the next page load. */
  function flushFlash() {
    const msg = sessionStorage.getItem("campusink:flash");
    if (!msg) return;
    sessionStorage.removeItem("campusink:flash");
    setTimeout(() => App.toast(msg, "success"), 400);
  }

  /* --------------------------------------------------------
     5b. Post cards

     One builder, used by the homepage grid and the article page's related
     strip. They were separate before, which is why only one of them ever
     learned about featured images.
     -------------------------------------------------------- */

  /** Initials fallback when an author has no avatar image. */
  function paintAvatar(el, author) {
    const name = (author && author.name) || "?";
    if (author && author.avatar && author.avatar.url) {
      el.style.backgroundImage = `url("${author.avatar.url}")`;
      el.textContent = "";
      return;
    }
    el.textContent = name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || "")
      .join("")
      .toUpperCase();
  }

  /**
   * Media block for a card: the post's featured image when it has one, the
   * generated gradient when it does not.
   *
   * The gradient is not just the empty state — it also stays in the DOM
   * underneath the photo as its fallback, so a broken or unreachable image
   * URL degrades to artwork instead of a blank box. Hosted images can 404
   * long after the post was written.
   */
  function buildMedia(p) {
    const media = document.createElement("div");
    media.className = "bcard__media";

    const g = p.gradient || {};
    const art = document.createElement("div");
    art.className = "art";
    art.style.setProperty("--c1", g.c1 || "#8B5CF6");
    art.style.setProperty("--c2", g.c2 || "#4DA8FF");
    art.style.setProperty("--c3", g.c3 || "#D946EF");
    media.appendChild(art);

    const url = p.featuredImage && p.featuredImage.url;
    if (url) {
      const img = document.createElement("img");
      img.className = "bcard__img";
      img.src = url;
      img.alt = (p.featuredImage && p.featuredImage.alt) || p.title || "";
      img.loading = "lazy";
      img.decoding = "async";
      // Drop the <img> on error and the gradient beneath it shows through.
      img.addEventListener("error", () => img.remove(), { once: true });
      media.appendChild(img);
    }

    if (p.category && p.category.name) {
      const tag = document.createElement("span");
      tag.className = "bcard__tag";
      tag.textContent = p.category.name;
      media.appendChild(tag);
    }

    /* Bookmark toggle. initCardActions delegates from document, so this needs
       no per-card wiring — it is still local-only state, same as before. */
    const mark = document.createElement("button");
    mark.type = "button";
    mark.className = "ibtn bookmark bcard__bookmark";
    mark.setAttribute("aria-label", "Bookmark this post");
    mark.setAttribute("aria-pressed", "false");
    mark.innerHTML = '<i class="fa-regular fa-bookmark" aria-hidden="true"></i>';
    media.appendChild(mark);

    return media;
  }

  /**
   * Builds a post card. The title carries the only <a>; its ::after is
   * stretched over the whole card by CSS so the entire surface is clickable
   * without nesting the bookmark/like buttons inside a link.
   */
  App.buildPostCard = function (p) {
    const el = document.createElement("article");
    el.className = "bcard glass glass--grad";

    const body = document.createElement("div");
    body.className = "bcard__body";

    const h3 = document.createElement("h3");
    h3.className = "bcard__title";
    const link = document.createElement("a");
    link.className = "bcard__link";
    link.href = `blog.html?slug=${encodeURIComponent(p.slug)}`;
    link.textContent = p.title || "Untitled";
    h3.appendChild(link);

    const ex = document.createElement("p");
    ex.className = "bcard__excerpt";
    ex.textContent = p.excerpt || "";

    const foot = document.createElement("div");
    foot.className = "bcard__foot";

    const who = document.createElement("div");
    who.className = "author";
    const av = document.createElement("span");
    av.className = "author__avatar";
    av.setAttribute("aria-hidden", "true");
    paintAvatar(av, p.author);
    const meta = document.createElement("span");
    meta.className = "author__meta";
    const nm = document.createElement("span");
    nm.className = "author__name";
    nm.textContent = (p.author && p.author.name) || "";
    const dept = document.createElement("span");
    dept.className = "author__dept";
    dept.textContent = (p.author && p.author.department) || "";
    meta.append(nm, dept);
    who.append(av, meta);

    const stats = document.createElement("div");
    stats.className = "stats";
    const mins = document.createElement("span");
    mins.innerHTML = '<i class="fa-regular fa-clock" aria-hidden="true"></i> ';
    mins.append(`${p.readingMinutes || 1} min`);
    const likes = document.createElement("button");
    likes.type = "button";
    likes.className = "like-btn";
    likes.setAttribute("aria-label", "Like this post");
    likes.setAttribute("aria-pressed", "false");
    const n = p.likeCount || 0;
    likes.innerHTML =
      `<span><i class="fa-regular fa-heart" aria-hidden="true"></i> ` +
      `<span data-count="${n}">${n}</span></span>`;
    stats.append(mins, likes);

    foot.append(who, stats);
    body.append(h3, ex, foot);
    el.append(buildMedia(p), body);
    return el;
  };

  /* --------------------------------------------------------
     6. Toasts
     -------------------------------------------------------- */
  const ICONS = {
    success: "fa-check",
    error: "fa-xmark",
    info: "fa-circle-info",
  };

  App.toast = function (message, type = "info", ms = 4200) {
    let host = document.querySelector(".toasts");
    if (!host) {
      host = document.createElement("div");
      host.className = "toasts";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }

    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.innerHTML = `
      <span class="toast__icon"><i class="fa-solid ${ICONS[type] || ICONS.info}"></i></span>
      <span class="toast__text"></span>
      <i class="toast__bar"></i>`;
    el.querySelector(".toast__text").textContent = message;
    host.appendChild(el);

    const remove = () => {
      if (!el.isConnected) return;
      if (HAS_GSAP) {
        gsap.to(el, {
          x: 40,
          opacity: 0,
          duration: 0.4,
          ease: "power2.in",
          onComplete: () => el.remove(),
        });
      } else {
        el.remove();
      }
    };

    if (HAS_GSAP) {
      gsap.from(el, { x: 60, opacity: 0, duration: 0.55, ease: "back.out(1.5)" });
      gsap.fromTo(
        el.querySelector(".toast__bar"),
        { scaleX: 1 },
        { scaleX: 0, duration: ms / 1000, ease: "none", onComplete: remove }
      );
    } else {
      setTimeout(remove, ms);
    }

    el.addEventListener("click", remove);
    return el;
  };

  /* --------------------------------------------------------
     7. Navigation
     -------------------------------------------------------- */
  function initNav() {
    const nav = document.querySelector(".nav");
    const burger = document.querySelector(".burger");
    const drawer = document.querySelector(".drawer");

    if (nav) {
      const onScroll = () => {
        nav.classList.toggle("is-stuck", window.scrollY > 40);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    if (burger && drawer) {
      const setOpen = (open) => {
        burger.classList.toggle("is-open", open);
        drawer.classList.toggle("is-open", open);
        burger.setAttribute("aria-expanded", String(open));
        document.body.style.overflow = open ? "hidden" : "";
        if (App.lenis) open ? App.lenis.stop() : App.lenis.start();

        if (open && HAS_GSAP) {
          gsap.fromTo(
            drawer.querySelectorAll("li"),
            { y: 40, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.7, ease: "expo.out", stagger: 0.06, delay: 0.2 }
          );
        }
      };

      burger.addEventListener("click", () => setOpen(!drawer.classList.contains("is-open")));
      drawer.addEventListener("click", (e) => {
        if (e.target.closest("a")) setOpen(false);
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && drawer.classList.contains("is-open")) setOpen(false);
      });
    }

    // In-page anchors route through Lenis
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href");
      if (id === "#" || id.length < 2) return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      App.scrollTo(target, -80);
    });
  }

  /* --------------------------------------------------------
     8. Micro-interactions: magnetic pull + ripple
     -------------------------------------------------------- */
  function initMagnetic() {
    if (TOUCH || REDUCED || !HAS_GSAP) return;

    document.querySelectorAll("[data-magnetic]").forEach((el) => {
      const strength = parseFloat(el.dataset.magnetic) || 0.3;
      const qx = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3" });
      const qy = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3" });

      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        qx((e.clientX - (r.left + r.width / 2)) * strength);
        qy((e.clientY - (r.top + r.height / 2)) * strength * 1.4);
      });

      el.addEventListener("mouseleave", () => {
        qx(0);
        qy(0);
      });
    });
  }

  function initRipple() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".btn");
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      const span = document.createElement("span");
      span.className = "ripple";
      span.style.cssText = `width:${size}px;height:${size}px;left:${
        e.clientX - r.left - size / 2
      }px;top:${e.clientY - r.top - size / 2}px`;
      btn.appendChild(span);
      setTimeout(() => span.remove(), 700);
    });
  }

  /* --------------------------------------------------------
     9. Vanilla Tilt on 3D cards
     -------------------------------------------------------- */
  function initTilt() {
    if (typeof window.VanillaTilt === "undefined" || TOUCH || REDUCED) return;
    const nodes = document.querySelectorAll("[data-tilt]");
    if (!nodes.length) return;

    VanillaTilt.init(nodes, {
      max: 9,
      speed: 700,
      // `glare` adds a second overlay element per card and repaints its
      // gradient on every mousemove. The cards already have a gradient
      // border and edge highlight, so it was redundant polish at real cost.
      glare: false,
      scale: 1.015,
      gyroscope: false,
      perspective: 1100,
    });
  }
  App.initTilt = initTilt;

  /* --------------------------------------------------------
     10. Like / bookmark toggles
     -------------------------------------------------------- */
  function initCardActions() {
    document.addEventListener("click", (e) => {
      const like = e.target.closest(".like-btn");
      if (like) {
        e.preventDefault();
        const countEl = like.querySelector("[data-count]");
        const on = like.classList.toggle("is-liked");
        like.setAttribute("aria-pressed", String(on));
        if (countEl) {
          const n = parseInt(countEl.dataset.count, 10) || 0;
          countEl.dataset.count = on ? n + 1 : n;
          countEl.textContent = on ? n + 1 : n;
        }
        const icon = like.querySelector("i");
        if (icon) {
          icon.className = on ? "fa-solid fa-heart" : "fa-regular fa-heart";
          if (HAS_GSAP) {
            gsap.fromTo(icon, { scale: 0.6 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
          }
        }
        return;
      }

      const mark = e.target.closest(".bookmark");
      if (mark) {
        e.preventDefault();
        const on = mark.classList.toggle("is-active");
        mark.setAttribute("aria-pressed", String(on));
        mark.classList.add("pop");
        setTimeout(() => mark.classList.remove("pop"), 520);
        const icon = mark.querySelector("i");
        if (icon) icon.className = on ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark";
        App.toast(on ? "Saved to your reading list." : "Removed from your reading list.", "info", 2600);
      }
    });
  }

  /* --------------------------------------------------------
     11. Back to top + scroll progress ring
     -------------------------------------------------------- */
  function initToTop() {
    const btn = document.querySelector(".to-top");
    if (!btn) return;

    const ring = btn.querySelector("circle");
    const CIRC = 151;

    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
      btn.classList.toggle("is-on", window.scrollY > 500);
      if (ring) ring.style.strokeDashoffset = String(CIRC - CIRC * p);
    };

    window.addEventListener("scroll", update, { passive: true });
    update();

    btn.addEventListener("click", () => App.scrollTo(0));
  }

  /* --------------------------------------------------------
     12. Page transitions
     Internal .html links wipe out before navigating, and every page
     wipes back in on arrival — no abrupt white flash between pages.
     -------------------------------------------------------- */
  function initPageTransition() {
    const pt = document.querySelector(".pt");

    // entrance
    if (pt && HAS_GSAP && !REDUCED) {
      gsap.set(pt.querySelectorAll("i"), { scaleY: 1, transformOrigin: "top" });
      gsap.to(pt.querySelectorAll("i"), {
        scaleY: 0,
        duration: 0.9,
        ease: "expo.inOut",
        stagger: 0.06,
        delay: document.querySelector(".loader") ? 0 : 0.05,
      });
    }

    App.navigate = function (href) {
      if (!pt || !HAS_GSAP || REDUCED) {
        location.href = href;
        return;
      }

      let gone = false;
      const go = () => {
        if (gone) return;
        gone = true;
        location.href = href;
      };

      gsap.set(pt.querySelectorAll("i"), { transformOrigin: "bottom" });
      gsap.to(pt.querySelectorAll("i"), {
        scaleY: 1,
        duration: 0.75,
        ease: "expo.inOut",
        stagger: 0.05,
        onComplete: go,
      });

      // Never let a stalled animation strand the user on the old page.
      setTimeout(go, 1400);
    };

    document.addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      const href = a.getAttribute("href");
      if (
        !href ||
        a.target === "_blank" ||
        a.hasAttribute("download") ||
        href.startsWith("#") ||
        href.startsWith("http") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        a.hasAttribute("data-logout")
      ) {
        return;
      }
      e.preventDefault();
      App.navigate(href);
    });
  }

  /* --------------------------------------------------------
     13. Footer forms (newsletter + contact)
     -------------------------------------------------------- */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  App.EMAIL_RE = EMAIL_RE;

  function initFooterForms() {
    const news = document.querySelector("[data-newsletter]");
    if (news) {
      news.addEventListener("submit", (e) => {
        e.preventDefault();
        const input = news.querySelector("input");
        if (!EMAIL_RE.test(input.value.trim())) {
          App.toast("Please enter a valid email address.", "error");
          input.focus();
          return;
        }
        App.toast("You're subscribed. Fresh posts every Monday.", "success");
        news.reset();
      });
    }

    const contact = document.querySelector("[data-contact]");
    if (contact) {
      contact.addEventListener("submit", async (e) => {
        e.preventDefault();
        const data = new FormData(contact);
        const name = (data.get("name") || "").toString().trim();
        const email = (data.get("email") || "").toString().trim();
        const message = (data.get("message") || "").toString().trim();

        if (!name || !EMAIL_RE.test(email) || message.length < 10) {
          App.toast("Fill in every field — messages need at least 10 characters.", "error");
          return;
        }

        const btn = contact.querySelector("button[type='submit']");
        const label = btn ? btn.innerHTML : "";
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Sending…';
        }

        try {
          await window.api.contact.send({ name, email, body: message });
          App.toast(`Thanks ${name}, we'll reply within 24 hours.`, "success");
          contact.reset();
        } catch (err) {
          App.toast(err.message || "Could not send that just now.", "error");
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = label;
          }
        }
      });
    }
  }

  /* --------------------------------------------------------
     14. Year stamp
     -------------------------------------------------------- */
  function initYear() {
    document.querySelectorAll("[data-year]").forEach((el) => {
      el.textContent = new Date().getFullYear();
    });
  }

  /* --------------------------------------------------------
     Boot
     -------------------------------------------------------- */
  function boot() {
    /* `.reveal-init` hides the hero's supporting copy so GSAP can bring it in.
       If GSAP never arrived (blocked CDN, offline), nothing is left to reveal
       it — so drop the class and show the content immediately. */
    if (!HAS_GSAP) {
      document
        .querySelectorAll(".reveal-init")
        .forEach((el) => el.classList.remove("reveal-init"));
    }

    initLenis();
    initCursor();
    initNav();
    initAccountMenu();
    syncAuthUI();
    initLogout();
    initLottie();
    initTilt();
    initMagnetic();
    initRipple();
    initCardActions();
    initToTop();
    initPageTransition();
    initFooterForms();
    initYear();
    initLoader();
    flushFlash();

    // Confirm the cached session against the server and apply saved theme.
    App.hydrateSession();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
