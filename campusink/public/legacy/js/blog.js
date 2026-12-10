/* ============================================================
   CampusInk — blog.js
   The reading page: article, actions, threaded comments, related posts.

   Comment bodies are inserted with textContent, never innerHTML. The server
   already strips tags on the way in, but defence in depth matters most
   exactly here — this is the one surface where one user's text is rendered
   into every other user's page.
   ============================================================ */

(function () {
  "use strict";

  const App = window.CampusInk || {};
  const api = window.api;
  const HAS_GSAP = typeof window.gsap !== "undefined";

  const $ = (sel) => document.querySelector(sel);
  const slug = new URLSearchParams(location.search).get("slug");

  let post = null;
  let commentPage = 1;
  let socket = null;

  /* --------------------------------------------------------
     Helpers
     -------------------------------------------------------- */
  const initials = (name) =>
    String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

  function relativeTime(date) {
    const s = Math.floor((Date.now() - new Date(date)) / 1000);
    if (s < 60) return "just now";
    const units = [
      [31536000, "year"], [2592000, "month"], [604800, "week"],
      [86400, "day"], [3600, "hour"], [60, "minute"],
    ];
    for (const [secs, label] of units) {
      const n = Math.floor(s / secs);
      if (n >= 1) return `${n} ${label}${n > 1 ? "s" : ""} ago`;
    }
    return "just now";
  }

  const fullDate = (d) =>
    new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  /** Avatar element — an image when one exists, initials otherwise. */
  function paintAvatar(el, user) {
    if (!el) return;
    el.textContent = "";
    el.style.backgroundImage = "";
    if (user?.avatar) {
      el.style.backgroundImage = `url("${CSS.escape(user.avatar).replace(/\\/g, "")}")`;
      el.style.backgroundSize = "cover";
      el.style.backgroundPosition = "center";
    } else {
      el.textContent = initials(user?.name);
    }
  }

  /* --------------------------------------------------------
     Article
     -------------------------------------------------------- */
  async function loadArticle() {
    if (!slug) return showMissing();

    try {
      post = await api.posts.bySlug(slug);
    } catch (err) {
      return showMissing();
    }

    document.title = `${post.title} — CampusInk`;
    $("#skeleton").classList.add("hidden");
    $("#article").classList.remove("hidden");

    /* ---- masthead ---- */
    const cat = $("#art-category");
    if (post.category) {
      cat.textContent = post.category.name;
      cat.href = `index.html#categories`;
    } else {
      cat.remove();
    }

    // Split into words so the title can rise in on a mask.
    const titleEl = $("#art-title");
    titleEl.textContent = "";
    for (const word of post.title.split(" ")) {
      const span = document.createElement("span");
      span.className = "word";
      span.textContent = word + " ";
      titleEl.appendChild(span);
    }

    $("#art-excerpt").textContent = post.excerpt || "";
    $("#art-date").textContent = fullDate(post.publishedAt || post.createdAt);
    $("#art-date").setAttribute("datetime", post.publishedAt || post.createdAt);
    $("#art-read").textContent = `${post.readingMinutes} min read`;
    $("#art-views").textContent = `${(post.viewCount || 0).toLocaleString()} views`;

    const author = post.author;
    $("#art-author-link").href = `profile.html?u=${encodeURIComponent(author.username)}`;
    $("#art-author-name").textContent = author.name;
    $("#art-author-dept").textContent = [author.department, author.year].filter(Boolean).join(" · ");
    paintAvatar($("#art-avatar"), author);

    /* ---- cover ---- */
    const coverArt = $("#art-cover-art");
    if (post.featuredImage?.url) {
      coverArt.classList.remove("art");
      coverArt.style.cssText =
        `background-image:url("${post.featuredImage.url}");background-size:cover;background-position:center`;
    } else {
      const g = post.gradient || {};
      coverArt.style.setProperty("--c1", g.c1 || "#8B5CF6");
      coverArt.style.setProperty("--c2", g.c2 || "#4DA8FF");
      coverArt.style.setProperty("--c3", g.c3 || "#D946EF");
    }

    /* ---- body ----
       The server sanitises on write with an allow-list, so this HTML has
       already had scripts, event handlers and javascript: URLs stripped. */
    const body = $("#art-body");
    body.innerHTML = post.content;

    // Label code blocks from the language class the sanitiser preserves.
    body.querySelectorAll("pre").forEach((pre) => {
      const code = pre.querySelector("code");
      const match = /language-([a-z0-9+#-]+)/i.exec(code?.className || "");
      pre.dataset.lang = match ? match[1] : "code";
    });

    // External links open safely.
    body.querySelectorAll("a[href^='http']").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    });

    /* ---- tags ---- */
    const tagWrap = $("#art-tags");
    (post.tags || []).forEach((t) => {
      const a = document.createElement("a");
      a.className = "tag-chip";
      a.href = `index.html#latest`;
      a.innerHTML = '<i class="fa-solid fa-hashtag" aria-hidden="true"></i>';
      a.append(t.name);
      tagWrap.appendChild(a);
    });

    /* ---- author card ---- */
    paintAvatar($("#ac-avatar"), author);
    $("#ac-name").textContent = author.name;
    $("#ac-bio").textContent = author.bio || "Student writer at CampusInk.";
    $("#ac-stats").textContent =
      `${author.postCount || 0} posts · ${author.followerCount || 0} followers`;

    /* ---- actions ---- */
    syncLike(post.isLiked, post.likeCount);
    syncBookmark(post.isBookmarked);

    // Own posts get an edit shortcut instead of a follow button.
    if (post.isOwner) {
      const follow = $("#btn-follow");
      follow.textContent = "Edit post";
      follow.onclick = () => App.navigate(`editor.html?id=${post.id || post._id}`);
    }

    registerView();
    revealArticle();
    loadComments(true);
    loadRelated();
    connectLive();
  }

  function showMissing() {
    $("#skeleton").classList.add("hidden");
    $("#article").classList.add("hidden");
    $("#not-found").classList.remove("hidden");
    App.initLottie?.($("#not-found"));
  }

  /** Entrance timeline — overlapping, and only ever runs once. */
  function revealArticle() {
    if (!HAS_GSAP || App.reduced) return;

    const words = gsap.utils.toArray("#art-title .word");
    gsap
      .timeline({ defaults: { ease: "expo.out" } })
      .from("#art-category", { y: 20, opacity: 0, duration: 0.8 })
      .from(words, { yPercent: 115, opacity: 0, duration: 1.2, stagger: 0.035 }, "-=0.6")
      .from("#art-excerpt", { y: 24, opacity: 0, duration: 1 }, "-=0.9")
      .from(".art-byline > *", { y: 16, opacity: 0, duration: 0.8, stagger: 0.05 }, "-=0.8")
      .from(".art-cover", { scale: 1.04, opacity: 0, filter: "blur(12px)", duration: 1.4 }, "-=0.9")
      .from(".art-rail > *", { x: -18, opacity: 0, duration: 0.7, stagger: 0.06 }, "-=1");
  }

  /** Reading progress, measured against the article body only. */
  function initProgress() {
    const bar = $(".read-progress i");
    const body = $("#art-body");
    if (!bar || !body || !window.ScrollTrigger) return;

    ScrollTrigger.create({
      trigger: body,
      start: "top 80%",
      end: "bottom bottom",
      onUpdate: (self) => {
        bar.style.transform = `scaleX(${self.progress})`;
      },
    });
  }

  /* --------------------------------------------------------
     Actions
     -------------------------------------------------------- */
  function syncLike(liked, count) {
    const btn = $("#btn-like");
    btn.classList.toggle("is-active", !!liked);
    btn.setAttribute("aria-pressed", String(!!liked));
    btn.querySelector("i").className = liked ? "fa-solid fa-heart" : "fa-regular fa-heart";
    $("#like-count").textContent = count ?? 0;
  }

  function syncBookmark(on) {
    const btn = $("#btn-bookmark");
    btn.classList.toggle("is-active", !!on);
    btn.setAttribute("aria-pressed", String(!!on));
    btn.querySelector("i").className = on ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark";
  }

  /** Wraps an action so it prompts sign-in rather than failing with a 401. */
  function needsAuth(fn) {
    return async (...args) => {
      if (!App.getUser()) {
        App.toast("Sign in to do that.", "info");
        return;
      }
      try {
        await fn(...args);
      } catch (err) {
        App.toast(err.message || "That did not work.", "error");
      }
    };
  }

  function initActions() {
    const id = () => post.id || post._id;

    $("#btn-like").addEventListener(
      "click",
      needsAuth(async () => {
        // Optimistic: flip immediately, reconcile from the response.
        const wasLiked = $("#btn-like").classList.contains("is-active");
        syncLike(!wasLiked, (+$("#like-count").textContent || 0) + (wasLiked ? -1 : 1));
        if (HAS_GSAP) {
          gsap.fromTo("#btn-like i", { scale: 0.6 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
        }
        const r = await api.posts.like(id());
        syncLike(r.liked, r.likeCount);
      })
    );

    $("#btn-bookmark").addEventListener(
      "click",
      needsAuth(async () => {
        const r = await api.posts.bookmark(id());
        syncBookmark(r.bookmarked);
        App.toast(r.bookmarked ? "Saved to your reading list." : "Removed from your list.", "info", 2400);
      })
    );

    $("#btn-share").addEventListener("click", async () => {
      const url = location.href;
      try {
        if (navigator.share) {
          await navigator.share({ title: post.title, url });
        } else {
          await navigator.clipboard.writeText(url);
          App.toast("Link copied to your clipboard.", "success", 2400);
        }
      } catch {
        /* user dismissed the share sheet */
      }
    });

    $("#btn-report").addEventListener(
      "click",
      needsAuth(async () => {
        const reason = window.prompt(
          "Why are you reporting this post?\nspam · harassment · plagiarism · misinformation · explicit · other"
        );
        if (!reason) return;
        await api.posts.report(id(), { reason: reason.trim().toLowerCase(), details: "" });
        App.toast("Thanks — a moderator will take a look.", "success");
      })
    );

    $("#btn-follow").addEventListener(
      "click",
      needsAuth(async () => {
        if (post.isOwner) return;
        const btn = $("#btn-follow");
        const r = await api.users.follow(post.author.username);
        btn.textContent = r.following ? "Following" : "Follow";
        btn.classList.toggle("btn--primary", r.following);
        btn.classList.toggle("btn--ghost", !r.following);
        App.toast(r.following ? `Following ${post.author.name}.` : "Unfollowed.", "info", 2200);
      })
    );
  }

  /** Counts a read once per post per session. */
  function registerView() {
    const key = `campusink:viewed:${post.slug}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    api.posts.view(post.id || post._id).catch(() => {});
  }

  /* --------------------------------------------------------
     Comments
     -------------------------------------------------------- */
  function buildComment(c, isReply) {
    const el = document.createElement("article");
    el.className = `comment${isReply ? " comment--reply" : ""}${c.isDeleted ? " comment--deleted" : ""}`;
    el.dataset.id = c._id || c.id;

    const avatar = document.createElement("span");
    avatar.className = "author__avatar";
    avatar.setAttribute("aria-hidden", "true");
    paintAvatar(avatar, c.author);

    const main = document.createElement("div");

    const head = document.createElement("div");
    head.className = "comment__head";
    const name = document.createElement("a");
    name.className = "comment__name";
    name.href = `profile.html?u=${encodeURIComponent(c.author?.username || "")}`;
    name.textContent = c.author?.name || "Unknown";
    const handle = document.createElement("span");
    handle.className = "comment__handle";
    handle.textContent = `@${c.author?.username || "unknown"}`;
    const time = document.createElement("span");
    time.className = "comment__time";
    time.textContent = relativeTime(c.createdAt) + (c.isEdited ? " · edited" : "");
    head.append(name, handle, time);

    const body = document.createElement("p");
    body.className = "comment__body";
    // textContent, never innerHTML — see the file header.
    body.textContent = c.body;
    highlightMentions(body);

    const actions = document.createElement("div");
    actions.className = "comment__actions";

    if (!c.isDeleted) {
      const like = document.createElement("button");
      like.type = "button";
      like.className = `comment__action${c.isLiked ? " is-liked" : ""}`;
      like.innerHTML = `<i class="fa-${c.isLiked ? "solid" : "regular"} fa-heart"></i>`;
      like.append(` ${c.likeCount || 0}`);
      like.addEventListener("click", needsAuth(async () => {
        const r = await api.comments.like(c._id || c.id);
        like.className = `comment__action${r.liked ? " is-liked" : ""}`;
        like.innerHTML = `<i class="fa-${r.liked ? "solid" : "regular"} fa-heart"></i>`;
        like.append(` ${r.likeCount}`);
      }));
      actions.appendChild(like);

      if (!isReply) {
        const reply = document.createElement("button");
        reply.type = "button";
        reply.className = "comment__action";
        reply.innerHTML = '<i class="fa-solid fa-reply"></i> Reply';
        reply.addEventListener("click", () => openReply(el, c));
        actions.appendChild(reply);
      }

      if (c.isOwn) {
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "comment__action";
        edit.innerHTML = '<i class="fa-solid fa-pen"></i> Edit';
        edit.addEventListener("click", () => startEdit(el, c, body));
        actions.appendChild(edit);

        const del = document.createElement("button");
        del.type = "button";
        del.className = "comment__action";
        del.innerHTML = '<i class="fa-solid fa-trash"></i> Delete';
        del.addEventListener("click", needsAuth(async () => {
          if (!confirm("Delete this comment?")) return;
          await api.comments.remove(c._id || c.id);
          el.remove();
          bumpCommentTotal(-1);
          App.toast("Comment deleted.", "info", 2000);
        }));
        actions.appendChild(del);
      }
    }

    main.append(head, body, actions);
    el.append(avatar, main);

    // Replies render straight after their parent.
    if (c.replies?.length) {
      const frag = document.createDocumentFragment();
      c.replies.forEach((r) => frag.appendChild(buildComment(r, true)));
      el._replies = frag;
    }
    return el;
  }

  /** Turns @handles into links without ever parsing HTML. */
  function highlightMentions(node) {
    const text = node.textContent;
    if (!/@[a-z0-9_]{3,20}/i.test(text)) return;
    node.textContent = "";
    const parts = text.split(/(@[a-z0-9_]{3,20})/gi);
    for (const part of parts) {
      if (/^@[a-z0-9_]{3,20}$/i.test(part)) {
        const a = document.createElement("a");
        a.className = "mention";
        a.href = `profile.html?u=${encodeURIComponent(part.slice(1))}`;
        a.textContent = part;
        node.appendChild(a);
      } else {
        node.appendChild(document.createTextNode(part));
      }
    }
  }

  function openReply(host, parent) {
    if (host.querySelector(".reply-box")) return;
    if (!App.getUser()) return App.toast("Sign in to reply.", "info");

    const box = document.createElement("div");
    box.className = "reply-box";
    box.innerHTML = `
      <label class="field">
        <textarea class="field__input" placeholder=" " maxlength="2000"></textarea>
        <span class="field__label">Replying to @${parent.author?.username || ""}</span>
        <span class="field__line"></span>
      </label>
      <button class="btn btn--primary btn--sm" type="button">Post reply</button>`;

    const ta = box.querySelector("textarea");
    box.querySelector("button").addEventListener("click", async () => {
      const value = ta.value.trim();
      if (!value) return;
      try {
        const created = await api.comments.create({
          postId: post.id || post._id,
          parentId: parent._id || parent.id,
          body: value,
        });
        const node = buildComment({ ...created, isOwn: true }, true);
        host.after(node);
        box.remove();
        bumpCommentTotal(1);
        if (HAS_GSAP) gsap.from(node, { y: 14, opacity: 0, duration: 0.6, ease: "expo.out" });
      } catch (err) {
        App.toast(err.message || "Could not post that reply.", "error");
      }
    });

    host.querySelector("div").appendChild(box);
    ta.focus();
  }

  function startEdit(host, c, bodyEl) {
    if (host.querySelector(".reply-box")) return;
    const box = document.createElement("div");
    box.className = "reply-box";
    box.innerHTML = `
      <label class="field">
        <textarea class="field__input" placeholder=" " maxlength="2000"></textarea>
        <span class="field__label">Edit your comment</span>
        <span class="field__line"></span>
      </label>
      <button class="btn btn--primary btn--sm" type="button">Save</button>`;
    const ta = box.querySelector("textarea");
    ta.value = c.body;

    box.querySelector("button").addEventListener("click", async () => {
      try {
        const updated = await api.comments.update(c._id || c.id, ta.value.trim());
        c.body = updated.body;
        bodyEl.textContent = updated.body;
        highlightMentions(bodyEl);
        box.remove();
        App.toast("Comment updated.", "success", 2000);
      } catch (err) {
        App.toast(err.message || "Could not save that.", "error");
      }
    });

    host.querySelector("div").appendChild(box);
    ta.focus();
  }

  function bumpCommentTotal(delta) {
    const el = $("#comment-total");
    const next = Math.max(0, (parseInt(el.textContent, 10) || 0) + delta);
    el.textContent = next;
    $("#comment-empty").classList.toggle("hidden", next > 0);
  }

  async function loadComments(reset) {
    if (reset) {
      commentPage = 1;
      $("#comment-list").textContent = "";
    }

    const list = await api.comments.forPost(post.id || post._id, { page: commentPage, limit: 10 });
    const meta = list.__meta;
    const host = $("#comment-list");

    const frag = document.createDocumentFragment();
    list.forEach((c) => {
      const node = buildComment(c, false);
      frag.appendChild(node);
      if (node._replies) frag.appendChild(node._replies);
    });
    host.appendChild(frag);

    const total = post.commentCount || list.length;
    $("#comment-total").textContent = total;
    $("#comment-empty").classList.toggle("hidden", total > 0);
    $("#btn-more-comments").classList.toggle("hidden", list.length < 10);
    void meta;
  }

  function initCommentForm() {
    const form = $("#comment-form");
    const ta = form.querySelector("textarea");
    const counter = $("#comment-count-chars");

    ta.addEventListener("input", () => {
      counter.textContent = `${ta.value.length} / 2000`;
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const value = ta.value.trim();
      if (!value) return App.toast("Write something first.", "error");

      const btn = form.querySelector("button[type=submit]");
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Posting…';

      try {
        const created = await api.comments.create({ postId: post.id || post._id, body: value });
        const node = buildComment({ ...created, isOwn: true }, false);
        $("#comment-list").prepend(node);
        ta.value = "";
        counter.textContent = "0 / 2000";
        bumpCommentTotal(1);
        if (HAS_GSAP) gsap.from(node, { y: 18, opacity: 0, duration: 0.7, ease: "expo.out" });
      } catch (err) {
        App.toast(err.message || "Could not post that comment.", "error");
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    });

    $("#btn-more-comments").addEventListener("click", async () => {
      commentPage += 1;
      await loadComments(false);
    });
  }

  /* --------------------------------------------------------
     Live comments over Socket.IO
     -------------------------------------------------------- */
  function connectLive() {
    if (typeof io === "undefined") return;
    try {
      socket = io({ withCredentials: true });
      socket.on("connect", () => socket.emit("post:join", String(post.id || post._id)));

      socket.on("comment:new", (c) => {
        // Our own comment is already on screen from the optimistic insert.
        const mine = App.getUser();
        if (mine && c.author?.username === mine.username) return;
        if ($(`.comment[data-id="${c._id}"]`)) return;

        const node = buildComment(c, Boolean(c.parent));
        if (c.parent) {
          const parentEl = $(`.comment[data-id="${c.parent}"]`);
          if (parentEl) parentEl.after(node);
          else $("#comment-list").prepend(node);
        } else {
          $("#comment-list").prepend(node);
        }
        bumpCommentTotal(1);
        if (HAS_GSAP) gsap.from(node, { y: 14, opacity: 0, duration: 0.6, ease: "expo.out" });
      });

      socket.on("comment:delete", ({ id }) => {
        const el = $(`.comment[data-id="${id}"]`);
        if (el) {
          el.remove();
          bumpCommentTotal(-1);
        }
      });
    } catch {
      /* live updates are an enhancement; the page works without them */
    }
  }

  /* --------------------------------------------------------
     Related posts
     -------------------------------------------------------- */
  async function loadRelated() {
    try {
      const rows = await api.posts.list({
        limit: 3,
        category: post.category?.slug,
        sort: "trending",
      });
      const others = rows.filter((p) => p.slug !== post.slug).slice(0, 3);
      if (!others.length) return $("#related-wrap").remove();

      const host = $("#related");
      others.forEach((p) => host.appendChild(buildCard(p)));

      if (HAS_GSAP && !App.reduced) {
        gsap.from("#related .bcard", {
          y: 40, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.08,
          scrollTrigger: { trigger: "#related", start: "top 85%", once: true },
        });
      }
    } catch {
      $("#related-wrap").remove();
    }
  }

  /* Card markup lives in core.js so the homepage grid and this related strip
     cannot drift apart — they already had, which is why featured images only
     ever needed adding in one of them. */
  const buildCard = (p) => window.CampusInk.buildPostCard(p);

  /* --------------------------------------------------------
     Boot
     -------------------------------------------------------- */
  async function boot() {
    if (!api) return;
    await loadArticle();
    if (!post) return;
    initActions();
    initCommentForm();
    initProgress();
    App.initTilt?.();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.addEventListener("beforeunload", () => socket?.disconnect());
})();
