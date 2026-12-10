/* ============================================================
   CampusInk — editor.js
   Markdown composing, live preview, autosave, publishing.

   Markdown is the source of truth. The HTML sent to the server is derived
   from it, sanitised client-side with DOMPurify and again server-side with
   the allow-list in helpers.js. Two independent passes, because this is the
   payload that ends up rendered in every reader's browser.
   ============================================================ */

(function () {
  "use strict";

  const App = window.CampusInk || {};
  const api = window.api;
  const $ = (s) => document.querySelector(s);

  const AUTOSAVE_MS = 2500;
  const LOCAL_KEY = "campusink:draft";

  let postId = new URLSearchParams(location.search).get("id");
  let dirty = false;
  let saving = false;
  let saveTimer = null;
  let tags = [];
  let cover = null;          // { url, publicId }
  let gradient = randomGradient();

  /* --------------------------------------------------------
     Markdown → safe HTML
     -------------------------------------------------------- */
  if (window.marked) {
    marked.setOptions({ gfm: true, breaks: true, headerIds: false, mangle: false });
  }

  function toHtml(md) {
    const raw = window.marked ? marked.parse(md || "") : escapeHtml(md || "");
    if (!window.DOMPurify) return raw;
    return DOMPurify.sanitize(raw, {
      ALLOWED_TAGS: [
        "h1","h2","h3","h4","h5","h6","p","a","ul","ol","li","blockquote","b","i",
        "strong","em","s","strike","code","pre","hr","br","div","span","img",
        "figure","figcaption","table","thead","tbody","tr","th","td","mark","sup","sub",
      ],
      ALLOWED_ATTR: ["href","src","alt","title","class","width","height","colspan","rowspan"],
      ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|\/)/i,
    });
  }

  function escapeHtml(s) {
    const d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function randomGradient() {
    const palette = ["#8B5CF6", "#4DA8FF", "#D946EF", "#00E676", "#F59E0B", "#0EA5E9"];
    const pick = () => palette[Math.floor(Math.random() * palette.length)];
    return { c1: pick(), c2: pick(), c3: pick() };
  }

  /* --------------------------------------------------------
     Metrics
     -------------------------------------------------------- */
  function updateMetrics() {
    const md = $("#md").value;
    const text = md.replace(/[#*`>_\-\[\]()!]/g, " ");
    const words = text.split(/\s+/).filter(Boolean).length;
    $("#m-words").textContent = words.toLocaleString();
    $("#m-chars").textContent = md.length.toLocaleString();
    $("#m-read").textContent = Math.max(1, Math.ceil(words / 200));
  }

  /** Title textarea grows with its content instead of scrolling. */
  function autoGrow(el) {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  /* --------------------------------------------------------
     Status pill
     -------------------------------------------------------- */
  function setStatus(state, label) {
    const el = $("#ed-status");
    el.className = `ed-status is-${state}`;
    el.querySelector("span").textContent = label;
  }

  /* --------------------------------------------------------
     Markdown toolbar
     Wraps or prefixes the current selection, then restores it so the
     writer can keep typing without reaching for the mouse again.
     -------------------------------------------------------- */
  const ACTIONS = {
    bold: { wrap: "**" },
    italic: { wrap: "_" },
    code: { wrap: "`" },
    h2: { prefix: "## " },
    quote: { prefix: "> " },
    ul: { prefix: "- " },
    ol: { prefix: "1. " },
    hr: { block: "\n---\n" },
    pre: { block: "\n```\n\n```\n", caretOffset: 5 },
    link: { custom: true },
  };

  function applyMarkdown(kind) {
    const ta = $("#md");
    const { selectionStart: s, selectionEnd: e, value } = ta;
    const selected = value.slice(s, e);
    const cfg = ACTIONS[kind];
    if (!cfg) return;

    let insert;
    let caret;

    if (cfg.wrap) {
      insert = `${cfg.wrap}${selected || ""}${cfg.wrap}`;
      caret = selected ? s + insert.length : s + cfg.wrap.length;
    } else if (cfg.prefix) {
      // Prefix every selected line, not just the first.
      const lines = (selected || "").split("\n");
      insert = lines.map((l) => cfg.prefix + l).join("\n");
      caret = s + insert.length;
    } else if (cfg.block) {
      insert = cfg.block;
      caret = s + (cfg.caretOffset ?? insert.length);
    } else if (kind === "link") {
      const url = window.prompt("Link URL", "https://");
      if (!url) return;
      insert = `[${selected || "link text"}](${url})`;
      caret = s + insert.length;
    }

    ta.setRangeText(insert, s, e, "end");
    ta.selectionStart = ta.selectionEnd = caret;
    ta.focus();
    onInput();
  }

  /* --------------------------------------------------------
     Images
     -------------------------------------------------------- */
  async function uploadInline(file) {
    if (!file) return;
    const ta = $("#md");
    const placeholder = `\n![uploading ${file.name}…]()\n`;
    const at = ta.selectionStart;
    ta.setRangeText(placeholder, at, at, "end");
    onInput();

    try {
      const { url } = await api.uploads.postImage(file);
      // Swap the placeholder for the real markdown once the URL lands.
      ta.value = ta.value.replace(placeholder, `\n![${file.name}](${url})\n`);
      onInput();
      App.toast("Image uploaded.", "success", 2000);
    } catch (err) {
      ta.value = ta.value.replace(placeholder, "");
      onInput();
      App.toast(err.message || "Upload failed.", "error");
    }
  }

  async function uploadCover(file) {
    if (!file) return;
    try {
      setStatus("saving", "Uploading…");
      const stored = await api.uploads.postImage(file);
      cover = stored;
      const art = $("#ed-cover-art");
      art.classList.remove("art");
      art.style.cssText = `background-image:url("${stored.url}");background-size:cover;background-position:center`;
      setStatus("saved", "Cover set");
      markDirty();
    } catch (err) {
      App.toast(err.message || "Upload failed.", "error");
      setStatus("error", "Upload failed");
    }
  }

  /* --------------------------------------------------------
     Tags
     -------------------------------------------------------- */
  function renderTags() {
    const host = $("#ed-tags");
    host.textContent = "";
    tags.forEach((t, i) => {
      const chip = document.createElement("span");
      chip.className = "ed-tag";
      chip.append(`#${t}`);
      const x = document.createElement("button");
      x.type = "button";
      x.setAttribute("aria-label", `Remove tag ${t}`);
      x.innerHTML = '<i class="fa-solid fa-xmark"></i>';
      x.addEventListener("click", () => {
        tags.splice(i, 1);
        renderTags();
        markDirty();
      });
      chip.appendChild(x);
      host.appendChild(chip);
    });
  }

  function addTag(raw) {
    const t = String(raw).toLowerCase().trim().replace(/[^a-z0-9-]/g, "-").replace(/^-|-$/g, "");
    if (!t) return;
    if (tags.length >= 8) return App.toast("Eight tags is the limit.", "info", 2000);
    if (tags.includes(t)) return;
    tags.push(t);
    renderTags();
    markDirty();
  }

  /* --------------------------------------------------------
     Preview
     -------------------------------------------------------- */
  function renderPreview() {
    $("#pv-title").textContent = $("#ed-title").value.trim() || "Untitled";
    const html = toHtml($("#md").value);
    const body = $("#pv-body");
    body.innerHTML = html || '<p class="ed-muted">Nothing to preview yet.</p>';
    body.querySelectorAll("pre").forEach((pre) => {
      const code = pre.querySelector("code");
      const m = /language-([a-z0-9+#-]+)/i.exec(code?.className || "");
      pre.dataset.lang = m ? m[1] : "code";
    });
  }

  function switchView(view) {
    const write = view === "write";
    $("#pane-write").classList.toggle("is-active", write);
    $("#pane-preview").classList.toggle("is-active", !write);
    $("#pane-preview").hidden = write;
    $("#pane-write").hidden = !write;
    $("#tab-write").classList.toggle("is-active", write);
    $("#tab-preview").classList.toggle("is-active", !write);
    $("#tab-write").setAttribute("aria-selected", String(write));
    $("#tab-preview").setAttribute("aria-selected", String(!write));
    if (!write) renderPreview();
  }

  /* --------------------------------------------------------
     Saving
     -------------------------------------------------------- */
  function collect(status) {
    const md = $("#md").value;
    return {
      title: $("#ed-title").value.trim(),
      markdown: md,
      content: toHtml(md),
      excerpt: $("#ed-excerpt").value.trim(),
      category: $("#ed-category").value || undefined,
      tags,
      featuredImage: cover || undefined,
      gradient,
      allowComments: $("#ed-comments").checked,
      status,
    };
  }

  function markDirty() {
    dirty = true;
    setStatus("", "Unsaved");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save(true), AUTOSAVE_MS);
    // Local mirror, so a crash or accidental close does not lose the text.
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...collect("draft"), postId, at: Date.now() }));
    } catch {
      /* quota or private mode — the server save still covers us */
    }
  }

  async function save(isAuto) {
    if (saving || !dirty) return;
    const data = collect("draft");
    if (!data.title && !data.markdown.trim()) return;
    if (!data.title) {
      if (!isAuto) App.toast("Give it a title first.", "error");
      return;
    }

    saving = true;
    setStatus("saving", isAuto ? "Saving…" : "Saving draft…");

    try {
      if (postId) {
        await api.posts.update(postId, data);
      } else {
        const created = await api.posts.create(data);
        postId = created.id || created._id;
        // Keep the URL in step so a refresh reopens the same draft.
        history.replaceState(null, "", `editor.html?id=${postId}`);
        $("#btn-delete").classList.remove("hidden");
        updateSlug(created.slug);
      }
      dirty = false;
      setStatus("saved", "Saved");
      localStorage.removeItem(LOCAL_KEY);
    } catch (err) {
      setStatus("error", "Not saved");
      if (!isAuto) App.toast(err.message || "Could not save.", "error");
    } finally {
      saving = false;
    }
  }

  async function publish() {
    const scheduled = document.querySelector('input[name="when"]:checked').value === "later";
    const when = $("#ed-when").value;

    const data = collect(scheduled ? "scheduled" : "published");
    if (!data.title) return App.toast("Give it a title first.", "error");
    if (!data.markdown.trim()) return App.toast("Write something first.", "error");
    if (scheduled) {
      if (!when) return App.toast("Pick a date and time to publish.", "error");
      data.scheduledFor = new Date(when).toISOString();
    }

    const btn = $("#btn-publish");
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Publishing…';

    try {
      let result;
      if (postId) {
        result = await api.posts.update(postId, data);
      } else {
        result = await api.posts.create(data);
        postId = result.id || result._id;
      }
      dirty = false;
      localStorage.removeItem(LOCAL_KEY);
      setStatus("saved", scheduled ? "Scheduled" : "Published");

      App.toast(
        scheduled ? "Scheduled. It will go live automatically." : "Published.",
        "success"
      );
      setTimeout(() => {
        App.navigate(scheduled ? "index.html" : `blog.html?slug=${result.slug}`);
      }, 900);
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = label;
      if (err.details?.code === "EMAIL_UNVERIFIED") {
        App.toast("Confirm your email address before publishing.", "error");
      } else {
        App.toast(err.message || "Could not publish.", "error");
      }
    }
  }

  function updateSlug(slug) {
    $("#ed-slug").textContent = slug ? `/blog.html?slug=${slug}` : "/blog.html?slug=…";
  }

  /* --------------------------------------------------------
     Loading an existing post
     -------------------------------------------------------- */
  async function loadExisting() {
    try {
      const mine = await api.posts.mine({ limit: 50 });
      const found = mine.find((p) => String(p.id || p._id) === String(postId));
      if (!found) throw new Error("not found");

      // The listing omits body fields, so fetch the full document by slug.
      const full = await api.posts.bySlug(found.slug);

      $("#ed-title").value = full.title;
      $("#md").value = full.markdown || htmlToMarkdownish(full.content);
      $("#ed-excerpt").value = full.excerpt || "";
      $("#ed-comments").checked = full.allowComments !== false;
      $("#ed-category").value = full.category?._id || full.category || "";
      tags = (full.tags || []).map((t) => t.name || t);
      gradient = full.gradient || gradient;

      if (full.featuredImage?.url) {
        cover = full.featuredImage;
        const art = $("#ed-cover-art");
        art.classList.remove("art");
        art.style.cssText = `background-image:url("${full.featuredImage.url}");background-size:cover;background-position:center`;
      }

      if (full.status === "scheduled" && full.scheduledFor) {
        document.querySelector('input[name="when"][value="later"]').checked = true;
        $("#ed-when").classList.remove("hidden");
        $("#ed-when").value = new Date(full.scheduledFor).toISOString().slice(0, 16);
      }

      renderTags();
      updateSlug(full.slug);
      applyGradient();
      $("#btn-delete").classList.remove("hidden");
      setStatus("saved", full.status === "published" ? "Published" : "Draft");
      autoGrow($("#ed-title"));
      updateMetrics();
    } catch {
      App.toast("Could not open that post.", "error");
      postId = null;
    }
  }

  /** Crude fallback for posts written before markdown was stored. */
  function htmlToMarkdownish(html) {
    const d = document.createElement("div");
    d.innerHTML = html || "";
    return d.textContent.trim();
  }

  function applyGradient() {
    const art = $("#ed-cover-art");
    if (cover) return;
    art.style.setProperty("--c1", gradient.c1);
    art.style.setProperty("--c2", gradient.c2);
    art.style.setProperty("--c3", gradient.c3);
  }

  /* --------------------------------------------------------
     Recover an unsaved local draft
     -------------------------------------------------------- */
  function offerRecovery() {
    if (postId) return;
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(LOCAL_KEY));
    } catch {
      return;
    }
    if (!saved || (!saved.title && !saved.markdown)) return;
    // Anything older than a day is more likely to confuse than help.
    if (Date.now() - (saved.at || 0) > 864e5) return localStorage.removeItem(LOCAL_KEY);

    if (confirm("You have an unsaved draft from a previous session. Restore it?")) {
      $("#ed-title").value = saved.title || "";
      $("#md").value = saved.markdown || "";
      tags = saved.tags || [];
      renderTags();
      autoGrow($("#ed-title"));
      updateMetrics();
      markDirty();
    } else {
      localStorage.removeItem(LOCAL_KEY);
    }
  }

  /* --------------------------------------------------------
     Wiring
     -------------------------------------------------------- */
  function onInput() {
    updateMetrics();
    markDirty();
  }

  function initEvents() {
    const title = $("#ed-title");
    const md = $("#md");

    title.addEventListener("input", () => {
      autoGrow(title);
      markDirty();
    });
    md.addEventListener("input", onInput);

    // Tab inserts a real tab instead of leaving the textarea.
    md.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const { selectionStart: s, selectionEnd: en } = md;
        md.setRangeText("  ", s, en, "end");
        onInput();
      }
    });

    document.querySelectorAll("[data-md]").forEach((btn) => {
      btn.addEventListener("click", () => applyMarkdown(btn.dataset.md));
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const map = { b: "bold", i: "italic", k: "link" };
      if (map[e.key.toLowerCase()] && document.activeElement === md) {
        e.preventDefault();
        applyMarkdown(map[e.key.toLowerCase()]);
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        save(false);
      } else if (e.key.toLowerCase() === "p" && e.shiftKey) {
        e.preventDefault();
        switchView($("#pane-write").classList.contains("is-active") ? "preview" : "write");
      }
    });

    $("#tab-write").addEventListener("click", () => switchView("write"));
    $("#tab-preview").addEventListener("click", () => switchView("preview"));

    $("#btn-settings").addEventListener("click", () => {
      const open = $("#ed-main").classList.toggle("settings-open");
      $("#btn-settings").setAttribute("aria-expanded", String(open));
    });

    $("#btn-save").addEventListener("click", () => {
      dirty = true;
      save(false);
    });
    $("#btn-publish").addEventListener("click", publish);

    // Images
    $("#btn-image").addEventListener("click", () => $("#file-inline").click());
    $("#file-inline").addEventListener("change", (e) => uploadInline(e.target.files[0]));
    $("#btn-cover").addEventListener("click", () => $("#file-cover").click());
    $("#file-cover").addEventListener("change", (e) => uploadCover(e.target.files[0]));

    // Drag and drop straight into the body
    md.addEventListener("dragover", (e) => {
      e.preventDefault();
      md.classList.add("is-dropping");
    });
    md.addEventListener("dragleave", () => md.classList.remove("is-dropping"));
    md.addEventListener("drop", (e) => {
      e.preventDefault();
      md.classList.remove("is-dropping");
      const file = e.dataTransfer.files?.[0];
      if (file?.type.startsWith("image/")) uploadInline(file);
    });

    // Paste an image from the clipboard
    md.addEventListener("paste", (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        uploadInline(item.getAsFile());
      }
    });

    // Tags
    const tagInput = $("#ed-tag-input");
    tagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        addTag(tagInput.value);
        tagInput.value = "";
      } else if (e.key === "Backspace" && !tagInput.value && tags.length) {
        tags.pop();
        renderTags();
        markDirty();
      }
    });

    // Schedule toggle
    document.querySelectorAll('input[name="when"]').forEach((r) => {
      r.addEventListener("change", () => {
        const later = document.querySelector('input[name="when"]:checked').value === "later";
        $("#ed-when").classList.toggle("hidden", !later);
        $("#btn-publish").innerHTML = later
          ? 'Schedule <i class="fa-regular fa-clock"></i>'
          : 'Publish <i class="fa-solid fa-arrow-right"></i>';
      });
    });

    ["#ed-excerpt", "#ed-category", "#ed-comments", "#ed-when"].forEach((sel) =>
      $(sel).addEventListener("change", markDirty)
    );

    // Delete
    $("#btn-delete").addEventListener("click", async () => {
      if (!postId) return;
      if (!confirm("Delete this post permanently? This cannot be undone.")) return;
      try {
        await api.posts.remove(postId);
        localStorage.removeItem(LOCAL_KEY);
        App.toast("Post deleted.", "info");
        setTimeout(() => App.navigate("index.html"), 700);
      } catch (err) {
        App.toast(err.message || "Could not delete that.", "error");
      }
    });

    // Warn before losing unsaved work.
    window.addEventListener("beforeunload", (e) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    });
  }

  async function loadCategories() {
    try {
      const cats = await api.taxonomy.categories();
      const sel = $("#ed-category");
      cats.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c._id || c.id;
        opt.textContent = c.name;
        sel.appendChild(opt);
      });
    } catch {
      /* the field simply stays as "Uncategorised" */
    }
  }

  /* --------------------------------------------------------
     Boot
     -------------------------------------------------------- */
  async function boot() {
    if (!api) return;

    // Confirm the session against the server before showing the editor.
    const user = await App.hydrateSession();
    if (!user) {
      $("#ed-main").classList.add("hidden");
      $("#gate").classList.remove("hidden");
      App.initLottie?.($("#gate"));
      return;
    }

    await loadCategories();
    applyGradient();
    initEvents();

    if (postId) {
      await loadExisting();
    } else {
      offerRecovery();
      updateMetrics();
    }

    $("#ed-title").focus();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
