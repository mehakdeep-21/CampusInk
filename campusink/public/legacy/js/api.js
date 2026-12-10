/* CampusInk api.js: frontend only. Data lives in this browser's localStorage. Demo logins are not secure. */
(function () {
  "use strict";
  class ApiError extends Error { constructor(status, message, details) { super(message); this.name = "ApiError"; this.status = status; this.details = details || null; } }
  const KEY = "campusink-db", S = window.SEED;
  const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const uid = () => Math.random().toString(36).slice(2, 10);
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const text = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const fail = (s, m) => { throw new ApiError(s, m); };
  const clean = (h) => { const d = new DOMParser().parseFromString(h || "", "text/html"); d.querySelectorAll("script,iframe,object,embed").forEach((n) => n.remove()); d.querySelectorAll("*").forEach((n) => [...n.attributes].forEach((a) => { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name); })); return d.body.innerHTML; };
  function seed() {
    const users = S.AUTHORS.map((a, i) => ({ ...a, id: "u" + i, email: a.username + "@college.edu", password: "CampusInk#2026", role: "user", following: [], createdAt: ago(90) }));
    users.forEach((u, i) => (u.following = [users[(i + 1) % users.length].id, users[(i + 2) % users.length].id]));
    const posts = S.POSTS.map((p, i) => { const c = S.COVERS[p.title]; return { ...p, id: "p" + i, authorId: users.find((u) => u.username === p.author).id, content: p.body, slug: slug(p.title), status: "published", featuredImage: c ? { url: c[0], alt: c[1] } : undefined, publishedAt: ago(i * 2.4 + 0.5), likes: users.slice(0, (i % users.length) + 1).map((u) => u.id), marks: [], viewCount: 40 + i * 17 }; });
    const comments = posts.map((p, i) => ({ id: "c" + i, postId: p.id, authorId: users[(i + 1) % users.length].id, body: S.COMMENTS[i % S.COMMENTS.length], createdAt: ago(0.2), likes: [] }));
    return { users, posts, comments, me: null, settings: { privacy: { profileVisibility: "public", showEmail: false, showDepartment: true, allowMentions: true, allowComments: true, indexBySearchEngines: true }, notifications: { emailOnComment: true, emailOnFollow: true, emailOnMention: true, emailNewsletter: false, pushOnLike: true, pushOnComment: true, pushOnFollow: true } } };
  }
  let db; try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  db = db || seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { fail(413, "Browser storage is full. Try a smaller image."); } };
  const me = () => db.users.find((u) => u.id === db.me);
  const need = () => me() || fail(401, "Please sign in.");
  const user = (u) => { const { password, following, ...r } = u; const ps = db.posts.filter((p) => p.authorId === u.id && p.status === "published"); return { ...r, _id: u.id, avatar: u.avatar || null, cover: u.cover || null, skills: u.skills || [], interests: u.interests || [], social: u.social || {}, followerCount: db.users.filter((x) => x.following.includes(u.id)).length, followingCount: following.length, postCount: ps.length, totalLikes: ps.reduce((n, p) => n + p.likes.length, 0), isFollowing: !!me()?.following.includes(u.id), isSelf: u.id === db.me, isVerified: true }; };
  const cat = (n) => { const c = S.CATEGORIES.find((x) => x.name === n || slug(x.name) === n || x.id === n) || S.CATEGORIES[0]; return { ...c, id: slug(c.name), _id: slug(c.name), slug: slug(c.name), postCount: db.posts.filter((p) => p.category === c.name && p.status === "published").length }; };
  const post = (p) => { const words = text(p.content).split(" ").length; return { ...p, _id: p.id, author: user(db.users.find((u) => u.id === p.authorId)), category: cat(p.category), tags: (p.tags || []).map((t) => ({ name: t, slug: slug(t) })), excerpt: p.excerpt || text(p.content).slice(0, 160), readingTime: Math.max(1, Math.round(words / 200)), wordCount: words, createdAt: p.publishedAt, updatedAt: p.publishedAt, likeCount: p.likes.length, bookmarkCount: p.marks.length, commentCount: db.comments.filter((c) => c.postId === p.id).length, isLiked: p.likes.includes(db.me), isBookmarked: p.marks.includes(db.me), isOwner: p.authorId === db.me }; };
  const comment = (c) => ({ ...c, _id: c.id, author: user(db.users.find((u) => u.id === c.authorId)), likeCount: c.likes.length, isLiked: c.likes.includes(db.me), isOwn: c.authorId === db.me, replies: db.comments.filter((r) => r.parent === c.id).map(comment) });
  const toggle = (a) => { const i = a.indexOf(need().id); i < 0 ? a.push(db.me) : a.splice(i, 1); return i < 0; };
  function list(rows, q = {}) {
    let r = rows.map(post);
    if (q.category) r = r.filter((p) => p.category.slug === slug(q.category));
    if (q.tag) r = r.filter((p) => p.tags.some((t) => t.slug === q.tag));
    if (q.author) r = r.filter((p) => p.author.username === q.author);
    const s = String(q.q || q.search || "").toLowerCase();
    if (s) r = r.filter((p) => (p.title + text(p.content)).toLowerCase().includes(s));
    r.sort((a, b) => /popular|trending|likes|views/.test(q.sort || "") ? b.viewCount - a.viewCount : b.publishedAt.localeCompare(a.publishedAt));
    const n = +q.limit || 12, page = +q.page || 1;
    return r.slice((page - 1) * n, page * n);
  }
  const live = () => db.posts.filter((p) => p.status === "published");
  const readFile = (f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok({ url: r.result }); r.readAsDataURL(f); });
  function route(method, path, body = {}, q = {}) {
    const [a, b, c] = path.split("/").slice(1).map(decodeURIComponent), G = method === "GET";
    if (a === "auth") {
      const email = String(body.email || body.identifier || "").toLowerCase();
      const found = db.users.find((u) => u.email === email || u.username === email);
      if (b === "me") return { user: user(need()), settings: db.settings };
      if (b === "signin") { if (!found || found.password !== body.password) fail(401, "Wrong email or password."); db.me = found.id; return { user: user(found) }; }
      if (b === "signup") { if (found) fail(409, "That email is already registered."); const u = { ...body, id: uid(), email, username: body.username || slug(email.split("@")[0]) + uid().slice(0, 3), following: [], role: "user", createdAt: ago(0) }; delete u.confirmPassword; db.users.push(u); db.me = u.id; return { user: user(u), message: "Account created." }; }
      if (b === "logout") db.me = null;
      if (b === "verify-otp") { if (String(body.otp) !== "123456") fail(400, "Demo code is 123456."); return { resetToken: email }; }
      if (b === "reset-password") { const u = db.users.find((x) => x.email === String(body.email || body.resetToken).toLowerCase()) || fail(404, "Account not found."); u.password = body.password || body.newPassword; }
      if (b === "password") need().password = body.newPassword || body.password;
      return { message: b === "forgot-password" ? "Demo mode: use code 123456." : "Done." };
    }
    if (a === "posts") {
      if (G && !b) return list(live(), q);
      if (b === "feed") return list(live(), { ...q, sort: c === "latest" ? "" : "popular" });
      if (b === "me") return list(db.posts.filter((p) => p.authorId === need().id && (!q.status || p.status === q.status)), q);
      if (b === "slug") return post(db.posts.find((p) => p.slug === c) || fail(404, "Post not found."));
      if (!b) { const p = { status: "draft", ...body, content: clean(body.content), id: uid(), authorId: need().id, slug: slug(body.title || "untitled") + "-" + uid().slice(0, 4), publishedAt: ago(0), likes: [], marks: [], viewCount: 0 }; db.posts.push(p); return post(p); }
      const p = db.posts.find((x) => x.id === b) || fail(404, "Post not found.");
      if (c === "like") { const liked = toggle(p.likes); return { liked, likeCount: p.likes.length }; }
      if (c === "bookmark") { const bookmarked = toggle(p.marks); return { bookmarked, bookmarkCount: p.marks.length }; }
      if (c === "view") return { counted: true, viewCount: ++p.viewCount };
      if (c === "report") return { message: "Thanks for the report." };
      if (p.authorId !== need().id) fail(403, "Not your post.");
      if (method === "DELETE") { db.posts.splice(db.posts.indexOf(p), 1); return {}; }
      Object.assign(p, body, "content" in body ? { content: clean(body.content) } : {}); return post(p);
    }
    if (a === "comments") {
      if (b === "post") return db.comments.filter((x) => x.postId === c && !x.parent).map(comment);
      if (!b) { const x = { id: uid(), postId: body.post || body.postId, parent: body.parent || body.parentId || null, body: body.body, authorId: need().id, createdAt: ago(0), likes: [] }; db.comments.push(x); return comment(x); }
      const x = db.comments.find((y) => y.id === b) || fail(404, "Comment not found.");
      if (c === "like") { const liked = toggle(x.likes); return { liked, likeCount: x.likes.length }; }
      if (x.authorId !== need().id) fail(403, "Not your comment.");
      if (method === "DELETE") db.comments = db.comments.filter((y) => y !== x && y.parent !== x.id); else x.body = body.body;
      return comment(x);
    }
    if (a === "users") {
      if (b === "me") { if (c === "bookmarks") return list(db.posts.filter((p) => p.marks.includes(need().id)), q); if (c === "drafts") return list(db.posts.filter((p) => p.authorId === need().id && p.status === "draft"), q); Object.assign(need(), body); return user(me()); }
      const u = db.users.find((x) => x.username === b) || fail(404, "User not found.");
      if (!c) return user(u);
      if (c === "follow") { const f = need().following, i = f.indexOf(u.id); i < 0 ? f.push(u.id) : f.splice(i, 1); return { following: i < 0, isFollowing: i < 0, followerCount: user(u).followerCount }; }
      if (c === "posts") return list(live().filter((p) => p.authorId === u.id), q);
      if (c === "followers") return db.users.filter((x) => x.following.includes(u.id)).map(user);
      if (c === "following") return db.users.filter((x) => u.following.includes(x.id)).map(user);
      const ps = live().filter((p) => p.authorId === u.id);
      return { ...user(u), totalViews: ps.reduce((n, p) => n + p.viewCount, 0) };
    }
    if (a === "categories") return S.CATEGORIES.map((x) => cat(x.name));
    if (a === "tags") return [...new Set(live().flatMap((p) => p.tags || []))].map((t) => ({ name: t, slug: slug(t) }));
    if (a === "settings") { if (b === "themes") return S.THEMES; if (!G) Object.assign(db.settings, body); return db.settings; }
    if (a === "search") { const s = String(q.q || "").toLowerCase(); if (b === "recent") return []; const posts = s ? list(live(), q) : []; if (b === "suggest") return posts.map((p) => ({ type: "post", label: p.title, title: p.title, slug: p.slug })); return { posts, users: db.users.filter((u) => s && u.name.toLowerCase().includes(s)).map(user), categories: [], tags: [] }; }
    if (a === "notifications") return b === "unread-count" ? { unread: 0 } : [];
    if (a === "uploads") return readFile(body.get("image"));
    if (a === "contact") return { message: "Thanks! (Demo: nothing was sent.)" };
    fail(404, "Not available in the frontend-only version.");
  }
  async function request(method, path, { body, query } = {}) {
    const out = await route(method, path, body, query);
    save();
    return out === undefined ? {} : JSON.parse(JSON.stringify(out));
  }

  const api = {
    ApiError,
    get: (p, query) => request("GET", p, { query }),
    post: (p, body) => request("POST", p, { body }),
    patch: (p, body) => request("PATCH", p, { body }),
    put: (p, body) => request("PUT", p, { body }),
    del: (p, body) => request("DELETE", p, { body }),

    /* ---- endpoint map ------------------------------------------------
       Grouped so callers read as api.auth.signin(...) rather than
       hand-writing paths at every call site. */

    auth: {
      signup: (data) => api.post("/auth/signup", data),
      signin: (data) => api.post("/auth/signin", data),
      logout: (allDevices) => api.post("/auth/logout", { allDevices: !!allDevices }),
      me: () => api.get("/auth/me"),
      refresh: () => api.post("/auth/refresh"),
      resendVerification: () => api.post("/auth/resend-verification"),
      forgotPassword: (email) => api.post("/auth/forgot-password", { email }),
      verifyOtp: (email, otp) => api.post("/auth/verify-otp", { email, otp }),
      resetPassword: (data) => api.post("/auth/reset-password", data),
      changePassword: (data) => api.patch("/auth/password", data),
    },

    posts: {
      list: (query) => api.get("/posts", query),
      feed: (type, query) => api.get(`/posts/feed/${type}`, query),
      bySlug: (slug) => api.get(`/posts/slug/${encodeURIComponent(slug)}`),
      create: (data) => api.post("/posts", data),
      update: (id, data) => api.patch(`/posts/${id}`, data),
      remove: (id) => api.del(`/posts/${id}`),
      like: (id) => api.post(`/posts/${id}/like`),
      bookmark: (id) => api.post(`/posts/${id}/bookmark`),
      view: (id) => api.post(`/posts/${id}/view`),
      report: (id, data) => api.post(`/posts/${id}/report`, data),
      mine: (query) => api.get("/posts/me/all", query),
    },

    comments: {
      forPost: (postId, query) => api.get(`/comments/post/${postId}`, query),
      create: (data) => api.post("/comments", data),
      update: (id, body) => api.patch(`/comments/${id}`, { body }),
      remove: (id) => api.del(`/comments/${id}`),
      like: (id) => api.post(`/comments/${id}/like`),
    },

    users: {
      profile: (username) => api.get(`/users/${encodeURIComponent(username)}`),
      updateMe: (data) => api.patch("/users/me", data),
      follow: (username) => api.post(`/users/${encodeURIComponent(username)}/follow`),
      followers: (username, query) => api.get(`/users/${encodeURIComponent(username)}/followers`, query),
      following: (username, query) => api.get(`/users/${encodeURIComponent(username)}/following`, query),
      posts: (username, query) => api.get(`/users/${encodeURIComponent(username)}/posts`, query),
      bookmarks: (query) => api.get("/users/me/bookmarks", query),
      drafts: (query) => api.get("/users/me/drafts", query),
      stats: (username) => api.get(`/users/${encodeURIComponent(username)}/stats`),
    },

    search: {
      all: (q, query) => api.get("/search", { q, ...query }),
      suggest: (q) => api.get("/search/suggest", { q }),
      recent: () => api.get("/search/recent"),
      clearRecent: () => api.del("/search/recent"),
    },

    taxonomy: {
      categories: () => api.get("/categories"),
      tags: (query) => api.get("/tags", query),
    },

    notifications: {
      list: (query) => api.get("/notifications", query),
      unreadCount: () => api.get("/notifications/unread-count"),
      markRead: (id) => api.patch(`/notifications/${id}/read`),
      markAllRead: () => api.patch("/notifications/read-all"),
      remove: (id) => api.del(`/notifications/${id}`),
    },

    settings: {
      get: () => api.get("/settings"),
      update: (data) => api.patch("/settings", data),
      themes: () => api.get("/settings/themes"),
    },

    uploads: {
      avatar: (file) => {
        const fd = new FormData();
        fd.append("image", file);
        return request("POST", "/uploads/avatar", { body: fd });
      },
      cover: (file) => {
        const fd = new FormData();
        fd.append("image", file);
        return request("POST", "/uploads/cover", { body: fd });
      },
      postImage: (file) => {
        const fd = new FormData();
        fd.append("image", file);
        return request("POST", "/uploads/post", { body: fd });
      },
    },

    contact: {
      send: (data) => api.post("/contact", data),
    },

    admin: {
      stats: () => api.get("/admin/stats"),
      users: (query) => api.get("/admin/users", query),
      updateUser: (id, data) => api.patch(`/admin/users/${id}`, data),
      posts: (query) => api.get("/admin/posts", query),
      updatePost: (id, data) => api.patch(`/admin/posts/${id}`, data),
      reports: (query) => api.get("/admin/reports", query),
      resolveReport: (id, data) => api.patch(`/admin/reports/${id}`, data),
      messages: (query) => api.get("/admin/messages", query),
      updateMessage: (id, data) => api.patch(`/admin/messages/${id}`, data),
      categories: { create: (d) => api.post("/admin/categories", d), update: (id, d) => api.patch(`/admin/categories/${id}`, d), remove: (id) => api.del(`/admin/categories/${id}`) },
      announce: (data) => api.post("/admin/announce", data),
    },
  };

  window.api = api;
})();
