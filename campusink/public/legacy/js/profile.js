/* ============================================================
   CampusInk — profile.js
   Profile page: identity, stats, tabbed collections, and the settings
   drawer that drives the theme engine and privacy controls.

   Tab panels load lazily — opening the page fetches the profile and its
   posts, nothing else. Followers, bookmarks and drafts are only requested
   the first time their tab is opened.
   ============================================================ */

(function () {
  "use strict";

  const App = window.CampusInk || {};
  const api = window.api;
  const Theme = window.CampusInkTheme;
  const HAS_GSAP = typeof window.gsap !== "undefined";
  const $ = (s) => document.querySelector(s);

  const params = new URLSearchParams(location.search);
  let handle = params.get("u");

  let profile = null;
  let stats = null;
  let isSelf = false;
  const loaded = new Set();   // which tabs have already fetched

  /* --------------------------------------------------------
     Shared helpers
     -------------------------------------------------------- */
  const initials = (name) =>
    String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  function paintAvatar(el, user, big) {
    if (!el) return;
    el.textContent = "";
    if (user?.avatar) {
      el.style.backgroundImage = `url("${user.avatar}")`;
      el.style.backgroundSize = "cover";
      el.style.backgroundPosition = "center";
    } else {
      el.style.backgroundImage = "";
      el.textContent = initials(user?.name);
    }
    if (big) el.classList.add("pf-avatar");
  }

  function relativeTime(d) {
    const s = Math.floor((Date.now() - new Date(d)) / 1000);
    const units = [[31536000, "year"], [2592000, "month"], [604800, "week"], [86400, "day"], [3600, "hour"], [60, "minute"]];
    for (const [secs, label] of units) {
      const n = Math.floor(s / secs);
      if (n >= 1) return `${n} ${label}${n > 1 ? "s" : ""} ago`;
    }
    return "just now";
  }

  /** Post card, matching the homepage grid so cards look identical everywhere. */
  function buildCard(p, opts = {}) {
    const el = document.createElement("article");
    el.className = "bcard glass glass--grad";

    const g = p.gradient || {};
    const media = document.createElement("div");
    media.className = "bcard__media";
    const art = document.createElement("div");
    art.className = "art";
    if (p.featuredImage?.url) {
      art.classList.remove("art");
      art.style.cssText = `position:absolute;inset:0;background-image:url("${p.featuredImage.url}");background-size:cover;background-position:center`;
    } else {
      art.style.setProperty("--c1", g.c1 || "#8B5CF6");
      art.style.setProperty("--c2", g.c2 || "#4DA8FF");
      art.style.setProperty("--c3", g.c3 || "#D946EF");
    }
    media.appendChild(art);

    if (p.category) {
      const tag = document.createElement("span");
      tag.className = "bcard__tag";
      tag.textContent = p.category.name || "";
      media.appendChild(tag);
    }

    // Drafts and scheduled posts are labelled so the author can tell them apart.
    if (p.status && p.status !== "published") {
      const badge = document.createElement("span");
      badge.className = "bcard__tag";
      badge.style.cssText = "left:auto;right:.9rem;background:rgba(245,158,11,.9);color:#000";
      badge.textContent = p.status === "scheduled" ? "Scheduled" : "Draft";
      media.appendChild(badge);
    }

    const body = document.createElement("div");
    body.className = "bcard__body";

    const h3 = document.createElement("h3");
    h3.className = "bcard__title";
    h3.textContent = p.title;

    const ex = document.createElement("p");
    ex.className = "bcard__excerpt";
    ex.textContent = p.excerpt || "";

    const foot = document.createElement("div");
    foot.className = "bcard__foot";
    const stat = document.createElement("div");
    stat.className = "stats";
    stat.innerHTML =
      `<span><i class="fa-regular fa-clock"></i> ${p.readingMinutes || 1} min</span>` +
      `<span><i class="fa-regular fa-heart"></i> ${p.likeCount || 0}</span>` +
      `<span><i class="fa-regular fa-comment"></i> ${p.commentCount || 0}</span>`;
    foot.appendChild(stat);

    const link = document.createElement("a");
    link.className = "btn btn--ghost btn--sm";
    link.style.alignSelf = "flex-start";
    if (opts.edit) {
      link.href = `editor.html?id=${p.id || p._id}`;
      link.innerHTML = 'Continue writing <i class="fa-solid fa-pen"></i>';
    } else {
      link.href = `blog.html?slug=${encodeURIComponent(p.slug)}`;
      link.innerHTML = 'Read <i class="fa-solid fa-arrow-right"></i>';
    }

    body.append(h3, ex, foot, link);
    el.append(media, body);
    return el;
  }

  function buildPerson(u) {
    const el = document.createElement("article");
    el.className = "person";

    const av = document.createElement("span");
    av.className = "author__avatar";
    paintAvatar(av, u);

    const meta = document.createElement("a");
    meta.className = "person__meta";
    meta.href = `profile.html?u=${encodeURIComponent(u.username)}`;
    const n = document.createElement("span");
    n.className = "person__name";
    n.textContent = u.name;
    const s = document.createElement("span");
    s.className = "person__sub";
    s.textContent = `@${u.username} · ${u.followerCount || 0} followers`;
    meta.append(n, s);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn btn--sm ${u.isFollowing ? "btn--primary" : "btn--ghost"}`;
    btn.textContent = u.isFollowing ? "Following" : "Follow";
    btn.addEventListener("click", async () => {
      if (!App.getUser()) return App.toast("Sign in to follow people.", "info");
      try {
        const r = await api.users.follow(u.username);
        btn.textContent = r.following ? "Following" : "Follow";
        btn.className = `btn btn--sm ${r.following ? "btn--primary" : "btn--ghost"}`;
      } catch (err) {
        App.toast(err.message || "That did not work.", "error");
      }
    });

    // Hide the follow button on your own row.
    const me = App.getUser();
    if (me && me.username === u.username) btn.remove();

    el.append(av, meta, btn);
    return el;
  }

  /* --------------------------------------------------------
     Load the profile
     -------------------------------------------------------- */
  async function load() {
    // No ?u= means "my profile" — resolve it from the session.
    if (!handle) {
      const me = await App.hydrateSession();
      if (!me) {
        return showMissing("Sign in to see your profile.");
      }
      handle = me.username;
      history.replaceState(null, "", `profile.html?u=${handle}`);
    }

    try {
      profile = await api.users.profile(handle);
    } catch (err) {
      return showMissing(err.status === 403 ? err.message : "That account does not exist.");
    }

    isSelf = Boolean(profile.isSelf);
    document.title = `${profile.name} (@${profile.username}) — CampusInk`;

    $("#skeleton").classList.add("hidden");
    $("#profile").classList.remove("hidden");

    paintIdentity();
    await Promise.all([loadStats(), loadTab("posts")]);
    wireTabs();
    if (isSelf) await wireSettings();
    reveal();
  }

  function showMissing(msg) {
    $("#skeleton").classList.add("hidden");
    $("#nf-msg").textContent = msg;
    $("#not-found").classList.remove("hidden");
    App.initLottie?.($("#not-found"));
  }

  function paintIdentity() {
    paintAvatar($("#pf-avatar"), profile, true);
    $("#pf-name").textContent = profile.name;
    $("#pf-handle").textContent = `@${profile.username}`;
    $("#pf-bio").textContent = profile.bio || "";

    // Cover: uploaded image, or a gradient derived from the accent.
    const art = $("#pf-cover-art");
    if (profile.cover) {
      art.classList.remove("art");
      art.style.cssText = `position:absolute;inset:0;background-image:url("${profile.cover}");background-size:cover;background-position:center`;
    } else {
      art.style.setProperty("--c1", "#8B5CF6");
      art.style.setProperty("--c2", "#4DA8FF");
      art.style.setProperty("--c3", "#D946EF");
    }

    /* chips: department, year, skills, interests */
    const chips = $("#pf-chips");
    chips.textContent = "";
    const chip = (text, icon, accent) => {
      const s = document.createElement("span");
      s.className = `pf-chip${accent ? " pf-chip--accent" : ""}`;
      if (icon) s.innerHTML = `<i class="${icon}"></i>`;
      s.append(text);
      chips.appendChild(s);
    };
    if (profile.department) chip(profile.department, "fa-solid fa-graduation-cap", true);
    if (profile.year) chip(profile.year, "fa-regular fa-calendar");
    (profile.skills || []).forEach((s) => chip(s, "fa-solid fa-wrench"));
    (profile.interests || []).forEach((s) => chip(s, "fa-regular fa-star"));

    /* social links */
    const social = $("#pf-social");
    social.textContent = "";
    const icons = {
      website: "fa-solid fa-globe", github: "fa-brands fa-github",
      linkedin: "fa-brands fa-linkedin-in", twitter: "fa-brands fa-x-twitter",
      instagram: "fa-brands fa-instagram",
    };
    for (const [key, icon] of Object.entries(icons)) {
      const url = profile.social?.[key];
      if (!url) continue;
      const a = document.createElement("a");
      a.className = "ibtn";
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.setAttribute("aria-label", key);
      a.innerHTML = `<i class="${icon}"></i>`;
      social.appendChild(a);
    }

    /* actions */
    if (isSelf) {
      $("#btn-edit").classList.remove("hidden");
      $("#btn-cover").classList.remove("hidden");
      $("#btn-avatar").classList.remove("hidden");
      document.querySelector('[data-tab="drafts"]').hidden = false;
      document.querySelector('[data-tab="bookmarks"]').hidden = false;
    } else {
      const btn = $("#btn-follow");
      btn.classList.remove("hidden");
      const paint = (on) => {
        btn.textContent = on ? "Following" : "Follow";
        btn.className = `btn btn--sm ${on ? "btn--ghost" : "btn--primary"}`;
      };
      paint(profile.isFollowing);
      btn.addEventListener("click", async () => {
        if (!App.getUser()) return App.toast("Sign in to follow people.", "info");
        try {
          const r = await api.users.follow(profile.username);
          paint(r.following);
          $("#n-followers").textContent = r.followerCount;
          App.toast(r.following ? `Following ${profile.name}.` : "Unfollowed.", "info", 2000);
        } catch (err) {
          App.toast(err.message || "That did not work.", "error");
        }
      });
    }
  }

  async function loadStats() {
    try {
      stats = await api.users.stats(profile.username);
    } catch {
      stats = null;
      return;
    }

    const cells = [
      ["Posts", stats.published],
      ["Views", stats.views],
      ["Likes", stats.likes],
      ["Comments", stats.comments],
      ["Followers", stats.followers],
      ["Words", stats.words],
    ];

    const host = $("#pf-stats");
    host.textContent = "";
    cells.forEach(([label, value]) => {
      const d = document.createElement("div");
      d.className = "pf-stat";
      const b = document.createElement("b");
      b.dataset.target = value || 0;
      /* Render the true figure immediately. The count-up tween overwrites it
         from 0 on its first frame, but if the ticker never runs — background
         tab, GSAP blocked, reduced motion — the number on screen is still
         correct rather than a permanent zero. */
      b.textContent = (value || 0).toLocaleString();
      const s = document.createElement("span");
      s.textContent = label;
      d.append(b, s);
      host.appendChild(d);
    });

    countUp();

    $("#n-posts").textContent = stats.published;
    $("#n-followers").textContent = stats.followers;
    $("#n-following").textContent = stats.following;

    paintAbout();
  }

  /** Counters roll once, on load — this section is above the fold. */
  function countUp() {
    const nums = document.querySelectorAll(".pf-stat b");
    if (!HAS_GSAP || App.reduced) {
      nums.forEach((n) => (n.textContent = (+n.dataset.target).toLocaleString()));
      return;
    }
    nums.forEach((n, i) => {
      const target = +n.dataset.target;
      const obj = { v: 0 };
      gsap.to(obj, {
        v: target,
        duration: 1.6,
        ease: "power2.out",
        delay: 0.25 + i * 0.06,
        onUpdate: () => (n.textContent = Math.round(obj.v).toLocaleString()),
        // Guarantees the exact figure, not a rounding artefact of the last frame.
        onComplete: () => (n.textContent = target.toLocaleString()),
      });
    });
  }

  function paintAbout() {
    if (!stats) return;

    const ach = $("#pf-achievements");
    ach.textContent = "";
    (stats.achievements || []).forEach((a) => {
      const d = document.createElement("div");
      d.className = `ach ${a.earned ? "ach--earned" : "ach--locked"}`;
      d.innerHTML = `<span class="ach__icon"><i class="${a.earned ? a.icon : "fa-solid fa-lock"}"></i></span>`;
      const label = document.createElement("span");
      label.className = "ach__label";
      label.textContent = a.label;
      d.appendChild(label);
      ach.appendChild(d);
    });

    const act = $("#pf-activity");
    act.textContent = "";
    const rows = [
      ["fa-solid fa-feather", `Joined ${relativeTime(stats.memberSince)}`],
      ["fa-regular fa-comment", `Wrote <b>${stats.commentsMade}</b> comments`],
      ["fa-regular fa-heart", `Gave <b>${stats.likesGiven}</b> likes`],
      ["fa-regular fa-clock", `<b>${stats.readingMinutes}</b> minutes of reading published`],
    ];
    if (stats.topPost) {
      rows.push(["fa-solid fa-trophy", `Best post: <b>${escapeText(stats.topPost.title)}</b>`]);
    }
    rows.forEach(([icon, html]) => {
      const d = document.createElement("div");
      d.className = "act";
      d.innerHTML = `<i class="${icon}"></i><span>${html}</span>`;
      act.appendChild(d);
    });
  }

  /** Escapes text destined for an innerHTML template string. */
  function escapeText(s) {
    const d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  /* --------------------------------------------------------
     Tabs — each loads on first open
     -------------------------------------------------------- */
  async function loadTab(name) {
    if (loaded.has(name)) return;
    loaded.add(name);

    const empty = (msg) => {
      const box = $("#pf-empty");
      $("#pf-empty-msg").textContent = msg;
      box.classList.remove("hidden");
      App.initLottie?.(box);
    };

    try {
      if (name === "posts") {
        const rows = await api.users.posts(profile.username, { limit: 12 });
        const host = $("#list-posts");
        if (!rows.length) return empty(isSelf ? "You have not published anything yet." : "No posts yet.");
        rows.forEach((p) => host.appendChild(buildCard(p)));
        animateIn(host.children);
      }

      if (name === "drafts") {
        const rows = await api.users.drafts({ limit: 20 });
        const host = $("#list-drafts");
        if (!rows.length) return empty("No drafts. Start something new.");
        rows.forEach((p) => host.appendChild(buildCard(p, { edit: true })));
        $("#n-drafts").textContent = rows.length;
        animateIn(host.children);
      }

      if (name === "bookmarks") {
        const rows = await api.users.bookmarks({ limit: 20 });
        const host = $("#list-bookmarks");
        if (!rows.length) return empty("Nothing saved yet.");
        rows.forEach((p) => host.appendChild(buildCard(p)));
        $("#n-saved").textContent = rows.length;
        animateIn(host.children);
      }

      if (name === "followers" || name === "following") {
        const rows = await api.users[name](profile.username, { limit: 30 });
        const host = $(`#list-${name}`);
        if (!rows.length) {
          return empty(name === "followers" ? "No followers yet." : "Not following anyone yet.");
        }
        rows.forEach((u) => host.appendChild(buildPerson(u)));
        animateIn(host.children);
      }
    } catch (err) {
      empty(err.message || "Could not load that.");
    }
  }

  function animateIn(nodes) {
    if (!HAS_GSAP || App.reduced) return;
    gsap.from(nodes, {
      y: 26, opacity: 0, duration: 0.9, ease: "expo.out", stagger: 0.05,
    });
  }

  function wireTabs() {
    const tabs = document.querySelectorAll(".pf-tab");
    tabs.forEach((tab) => {
      tab.addEventListener("click", async () => {
        const name = tab.dataset.tab;
        tabs.forEach((t) => {
          const on = t === tab;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-selected", String(on));
        });
        document.querySelectorAll(".pf-panel").forEach((p) => {
          const on = p.dataset.panel === name;
          p.classList.toggle("is-active", on);
          p.hidden = !on;
        });
        $("#pf-empty").classList.add("hidden");
        await loadTab(name);
      });
    });
  }

  function reveal() {
    if (!HAS_GSAP || App.reduced) return;
    gsap.timeline({ defaults: { ease: "expo.out" } })
      .from(".pf-cover", { scale: 1.06, opacity: 0, duration: 1.3 })
      .from(".pf-avatar-wrap", { scale: 0.7, opacity: 0, duration: 1 }, "-=0.9")
      .from(".pf-identity > *", { y: 22, opacity: 0, duration: 0.9, stagger: 0.06 }, "-=0.8")
      .from(".pf-actions > *", { y: 16, opacity: 0, duration: 0.7 }, "-=0.7")
      .from(".pf-stat", { y: 24, opacity: 0, duration: 0.8, stagger: 0.04 }, "-=0.6");
  }

  /* --------------------------------------------------------
     Settings drawer (own profile only)
     -------------------------------------------------------- */
  async function wireSettings() {
    const drawer = $("#pf-settings");
    const open = () => {
      drawer.hidden = false;
      if (App.lenis) App.lenis.stop();
    };
    const close = () => {
      drawer.hidden = true;
      if (App.lenis) App.lenis.start();
    };

    $("#btn-edit").addEventListener("click", (e) => {
      e.preventDefault();
      open();
    });
    $("#btn-close-settings").addEventListener("click", close);
    drawer.addEventListener("click", (e) => {
      if (e.target === drawer) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !drawer.hidden) close();
    });

    // settings sub-tabs
    document.querySelectorAll(".pf-stab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".pf-stab").forEach((t) => t.classList.toggle("is-active", t === tab));
        document.querySelectorAll(".pf-spanel").forEach((p) => {
          const on = p.dataset.spanel === tab.dataset.stab;
          p.classList.toggle("is-active", on);
          p.hidden = !on;
        });
      });
    });

    await Promise.all([wireProfileForm(), wireAppearance(), wirePrivacy()]);
    wireImageUploads();
  }

  async function wireProfileForm() {
    const form = $("#form-profile");
    const DEPARTMENTS = ["Computer Science","Information Technology","AI & Data Science","Electronics",
      "Mechanical","Civil","Biotechnology","Commerce","Design","Humanities","Other"];
    const YEARS = ["Year 1","Year 2","Year 3","Year 4","Postgraduate","Alumni"];

    const fill = (sel, list, value) => {
      const el = form.querySelector(sel);
      list.forEach((v) => {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = v;
        el.appendChild(o);
      });
      el.value = value || list[0];
    };
    fill('[name="department"]', DEPARTMENTS, profile.department);
    fill('[name="year"]', YEARS, profile.year);

    form.name.value = profile.name || "";
    form.username.value = profile.username || "";
    form.bio.value = profile.bio || "";
    form.skills.value = (profile.skills || []).join(", ");
    form.interests.value = (profile.interests || []).join(", ");
    form.website.value = profile.social?.website || "";
    form.github.value = profile.social?.github || "";
    form.linkedin.value = profile.social?.linkedin || "";

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = form.querySelector("button[type=submit]");
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Saving…';

      const split = (v) => v.split(",").map((s) => s.trim()).filter(Boolean);

      try {
        const updated = await api.users.updateMe({
          name: form.name.value,
          username: form.username.value,
          bio: form.bio.value,
          department: form.department.value,
          year: form.year.value,
          skills: split(form.skills.value),
          interests: split(form.interests.value),
          social: {
            website: form.website.value,
            github: form.github.value,
            linkedin: form.linkedin.value,
          },
        });

        App.setUser(updated);
        App.toast("Profile updated.", "success");

        // A username change moves the profile URL.
        if (updated.username !== profile.username) {
          location.href = `profile.html?u=${updated.username}`;
          return;
        }
        profile = { ...profile, ...updated };
        paintIdentity();
      } catch (err) {
        // Paint field errors the same way the auth forms do.
        if (err.details) {
          for (const [field, msg] of Object.entries(err.details)) {
            const input = form.querySelector(`[name="${field}"]`);
            const wrap = input?.closest(".field");
            if (wrap) {
              wrap.classList.add("is-invalid");
              const slot = wrap.querySelector(".field__msg");
              if (slot) slot.textContent = msg;
            }
          }
        }
        App.toast(err.message || "Could not save.", "error");
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    });
  }

  async function wireAppearance() {
    if (!Theme) return;
    const themes = await Theme.loadThemes().then(() => Theme.list());
    const current = Theme.current;

    /* theme swatches */
    const grid = $("#theme-grid");
    grid.textContent = "";
    themes.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `theme-swatch${t.key === current.theme ? " is-active" : ""}`;
      btn.dataset.key = t.key;
      const chip = document.createElement("span");
      chip.className = "theme-swatch__chip";
      chip.style.background = `linear-gradient(135deg, ${t.preview?.from || "#000"}, ${t.preview?.to || "#8B5CF6"})`;
      const label = document.createElement("span");
      label.className = "theme-swatch__label";
      label.textContent = t.label;
      btn.append(chip, label);
      btn.addEventListener("click", () => {
        grid.querySelectorAll(".theme-swatch").forEach((s) => s.classList.toggle("is-active", s === btn));
        Theme.set({ theme: t.key });
      });
      grid.appendChild(btn);
    });

    /* accent */
    const ACCENTS = ["#8B5CF6", "#4DA8FF", "#D946EF", "#00E676", "#F59E0B", "#FB7185", "#22D3EE"];
    const row = $("#accent-row");
    row.textContent = "";
    ACCENTS.forEach((hex) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `accent-dot${hex.toLowerCase() === (current.accent || "").toLowerCase() ? " is-active" : ""}`;
      dot.style.background = hex;
      dot.setAttribute("aria-label", `Accent ${hex}`);
      dot.addEventListener("click", () => {
        row.querySelectorAll(".accent-dot").forEach((d) => d.classList.toggle("is-active", d === dot));
        Theme.set({ accent: hex });
      });
      row.appendChild(dot);
    });

    /* radius + speed sliders */
    const radius = $("#s-radius");
    radius.value = current.radius;
    $("#v-radius").textContent = current.radius;
    radius.addEventListener("input", () => {
      $("#v-radius").textContent = radius.value;
      Theme.apply({ ...Theme.current, radius: +radius.value });
    });
    // Persist on release, not on every pixel of drag.
    radius.addEventListener("change", () => Theme.set({ radius: +radius.value }));

    const speed = $("#s-speed");
    speed.value = current.animationSpeed;
    $("#v-speed").textContent = current.animationSpeed;
    speed.addEventListener("input", () => {
      $("#v-speed").textContent = speed.value;
      Theme.apply({ ...Theme.current, animationSpeed: +speed.value });
    });
    speed.addEventListener("change", () => Theme.set({ animationSpeed: +speed.value }));

    /* segmented controls */
    const seg = (host, options, key, value) => {
      const el = $(host);
      el.textContent = "";
      options.forEach(([val, label]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = val === value ? "is-active" : "";
        b.textContent = label;
        b.addEventListener("click", () => {
          el.querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
          Theme.set({ [key]: val });
        });
        el.appendChild(b);
      });
    };
    seg("#s-card", [["glass", "Glass"], ["solid", "Solid"], ["outline", "Outline"]], "cardStyle", current.cardStyle);
    seg("#s-font", [["sm", "S"], ["md", "M"], ["lg", "L"], ["xl", "XL"]], "fontSize", current.fontSize);

    const motion = $("#s-motion");
    motion.checked = current.reducedMotion;
    motion.addEventListener("change", () => Theme.set({ reducedMotion: motion.checked }));
  }

  async function wirePrivacy() {
    let settings;
    try {
      settings = await api.settings.get();
    } catch {
      return;
    }

    const map = {
      "#p-visibility": ["privacy", "profileVisibility"],
      "#p-email": ["privacy", "showEmail"],
      "#p-dept": ["privacy", "showDepartment"],
      "#p-mentions": ["privacy", "allowMentions"],
      "#p-comments": ["privacy", "allowComments"],
      "#n-comment": ["notifications", "emailOnComment"],
      "#n-follow": ["notifications", "emailOnFollow"],
      "#n-mention": ["notifications", "emailOnMention"],
    };

    for (const [sel, [group, key]] of Object.entries(map)) {
      const el = $(sel);
      if (!el) continue;
      const value = settings[group][key];
      if (el.type === "checkbox") el.checked = Boolean(value);
      else el.value = value;

      el.addEventListener("change", async () => {
        const payload = { [group]: { [key]: el.type === "checkbox" ? el.checked : el.value } };
        try {
          await api.settings.update(payload);
          App.toast("Saved.", "success", 1400);
        } catch (err) {
          App.toast(err.message || "Could not save that.", "error");
        }
      });
    }
  }

  function wireImageUploads() {
    const pairs = [
      ["#btn-avatar", "#file-avatar", "avatar"],
      ["#btn-cover", "#file-cover", "cover"],
    ];
    pairs.forEach(([btnSel, inputSel, kind]) => {
      const btn = $(btnSel);
      const input = $(inputSel);
      if (!btn || !input) return;
      btn.addEventListener("click", () => input.click());
      input.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          App.toast("Uploading…", "info", 1500);
          const stored = await api.uploads[kind](file);
          if (kind === "avatar") {
            profile.avatar = stored.url;
            paintAvatar($("#pf-avatar"), profile, true);
          } else {
            profile.cover = stored.url;
            const art = $("#pf-cover-art");
            art.classList.remove("art");
            art.style.cssText = `position:absolute;inset:0;background-image:url("${stored.url}");background-size:cover;background-position:center`;
          }
          App.toast(`${kind === "avatar" ? "Photo" : "Cover"} updated.`, "success");
        } catch (err) {
          App.toast(err.message || "Upload failed.", "error");
        }
      });
    });
  }

  /* --------------------------------------------------------
     Boot
     -------------------------------------------------------- */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
