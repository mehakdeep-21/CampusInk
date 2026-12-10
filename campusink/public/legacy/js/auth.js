/* ============================================================
   CampusInk — auth.js
   Sign Up · Sign In · Forgot Password

   NOTE ON SCOPE: this is a front-end coursework build. There is no
   server, so "accounts" live in localStorage and the CAPTCHA is a
   local canvas challenge, not a bot-defence service. Nothing here
   should be treated as real authentication.
   ============================================================ */

(function () {
  "use strict";

  const App = window.CampusInk || {};
  const HAS_GSAP = typeof window.gsap !== "undefined";
  const EMAIL_RE = App.EMAIL_RE || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /* --------------------------------------------------------
     Field state helpers
     -------------------------------------------------------- */
  function setField(input, ok, message) {
    const field = input.closest(".field") || input.closest(".captcha");
    if (!field) return ok;

    field.classList.toggle("is-valid", ok === true);
    field.classList.toggle("is-invalid", ok === false);

    const msg = field.querySelector(".field__msg");
    if (msg) msg.textContent = message || "";

    input.setAttribute("aria-invalid", String(ok === false));
    return ok;
  }

  function clearField(input) {
    const field = input.closest(".field");
    if (!field) return;
    field.classList.remove("is-valid", "is-invalid");
    const msg = field.querySelector(".field__msg");
    if (msg) msg.textContent = "";
  }

  /* Every rule the forms use, keyed by the input's name attribute. */
  const RULES = {
    name: (v) =>
      v.trim().length < 2
        ? "Enter your full name."
        : !/^[\p{L}\s.'-]+$/u.test(v.trim())
        ? "Letters, spaces, hyphens and apostrophes only."
        : true,

    email: (v) => (EMAIL_RE.test(v.trim()) ? true : "Enter a valid email address."),

    username: (v) =>
      !/^[a-z0-9_]{3,20}$/i.test(v.trim())
        ? "3–20 characters: letters, numbers and underscores."
        : true,

    department: (v) => (v ? true : "Choose your department."),

    year: (v) => (v ? true : "Choose your year of study."),

    password: (v) =>
      v.length < 8
        ? "At least 8 characters."
        : !/[A-Za-z]/.test(v) || !/[0-9]/.test(v)
        ? "Mix in at least one letter and one number."
        : true,

    confirm: (v, form) =>
      v !== form.querySelector('[name="password"]').value
        ? "Passwords do not match."
        : v
        ? true
        : "Re-enter your password.",

    captcha: (v, form) =>
      v.trim().toUpperCase() === (form.dataset.captcha || "").toUpperCase()
        ? true
        : "That does not match the code shown.",
  };

  function validate(input, form) {
    const rule = RULES[input.name];
    if (!rule) return true;
    const result = rule(input.value, form);
    return setField(input, result === true, result === true ? "" : result);
  }

  function validateForm(form) {
    let firstBad = null;
    let ok = true;

    form.querySelectorAll("input[name], select[name]").forEach((input) => {
      if (input.type === "checkbox" || !RULES[input.name]) return;
      if (!validate(input, form)) {
        ok = false;
        if (!firstBad) firstBad = input;
      }
    });

    if (firstBad) {
      firstBad.focus();
      if (HAS_GSAP) {
        gsap.fromTo(
          form.closest(".auth__card") || form,
          { x: -8 },
          { x: 0, duration: 0.55, ease: "elastic.out(1,0.35)" }
        );
      }
    }
    return ok;
  }

  /* --------------------------------------------------------
     CAPTCHA placeholder
     Draws a distorted code onto a canvas. Real deployments would
     swap this whole block for reCAPTCHA / hCaptcha / Turnstile.
     -------------------------------------------------------- */
  const CAPTCHA_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/0/1 lookalikes

  function drawCaptcha(canvas, form) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 148;
    const h = canvas.clientHeight || 50;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    let code = "";
    for (let i = 0; i < 5; i++) {
      code += CAPTCHA_CHARS[Math.floor(Math.random() * CAPTCHA_CHARS.length)];
    }
    form.dataset.captcha = code;

    // faint interference lines
    const inks = ["#8B5CF6", "#4DA8FF", "#D946EF", "#00E676", "#F59E0B"];
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = inks[i % inks.length] + "55";
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }

    // characters, each nudged and rotated
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const step = w / (code.length + 1);

    for (let i = 0; i < code.length; i++) {
      ctx.save();
      ctx.translate(step * (i + 1), h / 2 + (Math.random() * 8 - 4));
      ctx.rotate((Math.random() * 0.5 - 0.25));
      ctx.font = `600 ${20 + Math.random() * 6}px "Space Grotesk", sans-serif`;
      ctx.fillStyle = inks[i % inks.length];
      ctx.fillText(code[i], 0, 0);
      ctx.restore();
    }

    // speckle
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
    }

    canvas.setAttribute("aria-label", "CAPTCHA image. Refresh if unreadable.");
  }

  function initCaptcha(form) {
    const canvas = form.querySelector(".captcha__canvas");
    const refresh = form.querySelector(".captcha__refresh");
    if (!canvas) return;

    const redraw = () => drawCaptcha(canvas, form);
    redraw();

    if (refresh) {
      refresh.addEventListener("click", () => {
        redraw();
        const input = form.querySelector('[name="captcha"]');
        if (input) {
          input.value = "";
          clearField(input);
        }
        if (HAS_GSAP) {
          gsap.fromTo(
            refresh.querySelector("i"),
            { rotate: 0 },
            { rotate: 360, duration: 0.6, ease: "power2.inOut" }
          );
        }
      });
    }

    // Fonts arrive late; redraw once so the code uses Space Grotesk.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
  }

  /* --------------------------------------------------------
     Password strength meter
     -------------------------------------------------------- */
  const LEVELS = [
    { label: "Too short", color: "#475569" },
    { label: "Weak", color: "#fb7185" },
    { label: "Fair", color: "#F59E0B" },
    { label: "Good", color: "#4DA8FF" },
    { label: "Strong", color: "#00E676" },
  ];

  function score(pw) {
    if (!pw) return -1;
    let s = 0;
    if (pw.length >= 8) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/[0-9]/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw)) s++;
    if (pw.length >= 14) s++;
    return Math.min(s, 4);
  }

  function initStrength(form) {
    const input = form.querySelector('[name="password"]');
    const meter = form.querySelector(".pw-meter");
    if (!input || !meter) return;

    const segs = meter.querySelectorAll(".pw-meter__seg");
    const label = meter.querySelector(".pw-meter__label");

    input.addEventListener("input", () => {
      const s = score(input.value);
      const level = LEVELS[Math.max(s, 0)];

      segs.forEach((seg, i) => {
        const on = s > 0 && i < s;
        seg.style.background = on ? level.color : "rgba(255,255,255,0.1)";
        seg.style.boxShadow = on ? `0 0 12px -2px ${level.color}` : "none";
      });

      label.textContent = input.value ? `Password strength: ${level.label}` : "";
      label.style.color = input.value ? level.color : "var(--faint)";
    });
  }

  /* --------------------------------------------------------
     Success overlay
     -------------------------------------------------------- */
  function showSuccess(card, title, note, then) {
    const box = card.querySelector(".form-success");
    if (!box) {
      if (then) then();
      return;
    }

    const h = box.querySelector("[data-success-title]");
    const p = box.querySelector("[data-success-note]");
    if (h) h.textContent = title;
    if (p) p.textContent = note;

    box.classList.add("is-on");
    App.initLottie && App.initLottie(box);
    App.playLottie && App.playLottie(box.querySelector("[data-lottie]"));

    if (HAS_GSAP) {
      gsap.fromTo(box, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: "power2.out" });
      gsap.fromTo(
        box.querySelectorAll("h3, p"),
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, ease: "expo.out", stagger: 0.08, delay: 0.25 }
      );
    }

    if (then) setTimeout(then, 2100);
  }

  /* --------------------------------------------------------
     Shared form wiring
     -------------------------------------------------------- */
  function wire(form) {
    initCaptcha(form);
    initStrength(form);

    form.querySelectorAll("input[name], select[name]").forEach((input) => {
      if (input.type === "checkbox") return;

      // Validate when the user leaves a field, then live-correct once dirty.
      input.addEventListener("blur", () => {
        if (input.value || input.tagName === "SELECT") validate(input, form);
      });

      input.addEventListener("input", () => {
        const field = input.closest(".field");
        if (field && field.classList.contains("is-invalid")) validate(input, form);
      });

      if (input.tagName === "SELECT") {
        input.addEventListener("change", () => validate(input, form));
      }
    });
  }

  /**
   * Paints server-side validation failures onto the matching inputs, so a
   * rejection from the API renders exactly like a client-side one — same
   * red border, same shake, same message slot.
   */
  function applyServerErrors(form, err) {
    if (!err || !err.details) return;
    let firstBad = null;
    for (const [field, message] of Object.entries(err.details)) {
      const input = form.querySelector(`[name="${field}"]`);
      if (!input) continue;
      setField(input, false, message);
      if (!firstBad) firstBad = input;
    }
    if (firstBad) firstBad.focus();
  }

  /** Draws a new CAPTCHA and clears the old answer after a failed submit. */
  function refreshCaptcha(form) {
    const canvas = form.querySelector(".captcha__canvas");
    if (!canvas) return;
    drawCaptcha(canvas, form);
    const input = form.querySelector('[name="captcha"]');
    if (input) {
      input.value = "";
      clearField(input);
    }
  }

  /* Buttons show a spinner while the request is in flight. */
  function busy(btn, on, label) {
    if (on) {
      btn.dataset.label = btn.innerHTML;
      btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> ${label}`;
      btn.disabled = true;
    } else {
      btn.innerHTML = btn.dataset.label || label;
      btn.disabled = false;
    }
  }

  /* --------------------------------------------------------
     SIGN UP
     -------------------------------------------------------- */
  function initSignup() {
    const form = document.getElementById("signup-form");
    if (!form) return;
    wire(form);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      if (!form.querySelector('[name="terms"]').checked) {
        App.toast("Please accept the community guidelines to continue.", "error");
        return;
      }
      if (!validateForm(form)) {
        App.toast("Some fields still need attention.", "error");
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      busy(btn, true, "Creating account…");

      const data = new FormData(form);
      const payload = {
        name: data.get("name"),
        email: data.get("email"),
        username: data.get("username"),
        password: data.get("password"),
        confirm: data.get("confirm"),
        department: data.get("department"),
        year: data.get("year"),
      };

      try {
        const result = await window.api.auth.signup(payload);
        busy(btn, false);
        App.setUser(result.user);

        showSuccess(
          form.closest(".auth__card"),
          "Welcome to CampusInk",
          result.requiresVerification
            ? "Account created. Check your email to confirm your address."
            : "Your account is ready. Taking you to the homepage…",
          () => {
            sessionStorage.setItem(
              "campusink:flash",
              `Account created. Welcome, ${result.user.name}.`
            );
            App.navigate("index.html");
          }
        );
      } catch (err) {
        busy(btn, false);
        applyServerErrors(form, err);
        App.toast(err.message || "Could not create that account.", "error");
        // The CAPTCHA answer is single-use; give them a fresh challenge.
        refreshCaptcha(form);
      }
    });
  }

  /* --------------------------------------------------------
     SIGN IN
     -------------------------------------------------------- */
  function initSignin() {
    const form = document.getElementById("signin-form");
    if (!form) return;
    wire(form);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validateForm(form)) {
        App.toast("Check the highlighted fields.", "error");
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      busy(btn, true, "Signing in…");

      const data = new FormData(form);

      try {
        const result = await window.api.auth.signin({
          email: data.get("email"),
          password: data.get("password"),
          remember: Boolean(data.get("remember")),
        });

        busy(btn, false);
        App.setUser(result.user);

        // Apply the account's saved theme straight away — this is what makes
        // appearance follow the user from one device to the next.
        if (result.settings?.appearance && window.CampusInkTheme) {
          window.CampusInkTheme.apply(result.settings.appearance, { persist: false });
        }

        showSuccess(form.closest(".auth__card"), "Signed in", "Loading your feed…", () => {
          sessionStorage.setItem("campusink:flash", `Welcome back, ${result.user.name}.`);
          App.navigate("index.html");
        });
      } catch (err) {
        busy(btn, false);
        applyServerErrors(form, err);
        App.toast(err.message || "Could not sign you in.", "error");
        refreshCaptcha(form);
      }
    });
  }

  /* --------------------------------------------------------
     FORGOT PASSWORD — email → OTP → done
     -------------------------------------------------------- */
  function initForgot() {
    const form = document.getElementById("forgot-form");
    if (!form) return;
    wire(form);

    const steps = form.querySelectorAll(".auth__step");
    const otpInputs = form.querySelectorAll(".otp input");

    const goStep = (index) => {
      steps.forEach((s, i) => s.classList.toggle("is-active", i === index));
      const active = steps[index];
      if (HAS_GSAP) {
        gsap.fromTo(
          active.children,
          { y: 26, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.75, ease: "expo.out", stagger: 0.07 }
        );
      }
      const first = active.querySelector("input");
      if (first) setTimeout(() => first.focus(), 300);
    };

    /* OTP boxes: auto-advance, backspace steps back, paste fills all six. */
    otpInputs.forEach((input, i) => {
      input.addEventListener("input", () => {
        input.value = input.value.replace(/\D/g, "").slice(0, 1);
        if (input.value && otpInputs[i + 1]) otpInputs[i + 1].focus();
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !input.value && otpInputs[i - 1]) {
          otpInputs[i - 1].focus();
        }
      });

      input.addEventListener("paste", (e) => {
        e.preventDefault();
        const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").split("");
        otpInputs.forEach((box, k) => (box.value = digits[k] || ""));
        const next = Math.min(digits.length, otpInputs.length - 1);
        otpInputs[next].focus();
      });
    });

    // Step 1 → send the code
    form.querySelector("[data-send-otp]").addEventListener("click", async () => {
      const email = form.querySelector('[name="email"]');
      if (!validate(email, form)) return;

      const btn = form.querySelector("[data-send-otp]");
      busy(btn, true, "Sending code…");

      try {
        const result = await window.api.auth.forgotPassword(email.value.trim());
        busy(btn, false);
        form.dataset.resetEmail = email.value.trim();
        const shown = form.querySelector("[data-sent-to]");
        if (shown) shown.textContent = email.value.trim();
        goStep(1);
        App.toast(result.message || "A 6-digit code is on its way to your inbox.", "success");
      } catch (err) {
        busy(btn, false);
        App.toast(err.message || "Could not send a code right now.", "error");
      }
    });

    // Step 2 → verify
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const code = Array.from(otpInputs)
        .map((i) => i.value)
        .join("");

      if (code.length < 6) {
        App.toast("Enter all six digits of the code.", "error");
        if (HAS_GSAP) {
          gsap.fromTo(
            form.querySelector(".otp"),
            { x: -8 },
            { x: 0, duration: 0.55, ease: "elastic.out(1,0.35)" }
          );
        }
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      busy(btn, true, "Verifying…");

      try {
        const email = form.dataset.resetEmail || form.querySelector('[name="email"]').value.trim();
        const verified = await window.api.auth.verifyOtp(email, code);
        busy(btn, false);
        // Hand the reset ticket to step 3 rather than re-sending the OTP.
        form.dataset.resetToken = verified.resetToken;
        goStep(2);
      } catch (err) {
        busy(btn, false);
        App.toast(err.message || "That code did not verify.", "error");
        if (HAS_GSAP) {
          gsap.fromTo(
            form.querySelector(".otp"),
            { x: -8 },
            { x: 0, duration: 0.55, ease: "elastic.out(1,0.35)" }
          );
        }
      }
    });

    /* Step 3 → choose the new password */
    const newPassForm = form.querySelector("[data-new-password]");
    if (newPassForm) {
      newPassForm.addEventListener("click", async (e) => {
        const trigger = e.target.closest("[data-do-reset]");
        if (!trigger) return;
        e.preventDefault();

        const pw = form.querySelector('[name="password"]');
        const cf = form.querySelector('[name="confirm"]');
        const okPw = validate(pw, form);
        const okCf = validate(cf, form);
        if (!okPw || !okCf) return;

        busy(trigger, true, "Saving…");
        try {
          await window.api.auth.resetPassword({
            email: form.dataset.resetEmail,
            resetToken: form.dataset.resetToken,
            password: pw.value,
            confirm: cf.value,
          });
          busy(trigger, false);
          showSuccess(
            form.closest(".auth__card"),
            "Password updated",
            "Taking you to sign in…",
            () => {
              sessionStorage.setItem(
                "campusink:flash",
                "Password updated. Sign in with your new password."
              );
              App.navigate("signin.html");
            }
          );
        } catch (err) {
          busy(trigger, false);
          applyServerErrors(form, err);
          App.toast(err.message || "Could not reset that password.", "error");
        }
      });
    }

    // Resend
    const resend = form.querySelector("[data-resend]");
    if (resend) {
      resend.addEventListener("click", (e) => {
        e.preventDefault();
        otpInputs.forEach((i) => (i.value = ""));
        otpInputs[0].focus();
        App.toast("A new code has been sent.", "info");
      });
    }
  }

  /* --------------------------------------------------------
     Page entrance
     -------------------------------------------------------- */
  function initEntrance() {
    if (!HAS_GSAP || App.reduced) return;

    const tl = gsap.timeline({ defaults: { ease: "expo.out" }, delay: 0.35 });

    const asideBits = gsap.utils.toArray(".auth__aside-inner > *");
    if (asideBits.length) {
      tl.from(asideBits, { x: -50, opacity: 0, duration: 1.1, stagger: 0.09 }, 0);
    }

    const card = document.querySelector(".auth__card");
    if (card) {
      tl.from(card, { y: 50, opacity: 0, scale: 0.97, duration: 1.2 }, 0.15);
      tl.from(
        card.querySelectorAll(".field, .auth__meta, .btn, .auth__alt, .captcha, .otp"),
        { y: 24, opacity: 0, duration: 0.85, stagger: 0.055 },
        0.5
      );
    }
  }

  /* --------------------------------------------------------
     Boot
     -------------------------------------------------------- */
  function boot() {
    if (typeof window.Splitting !== "undefined") {
      Splitting({ target: "[data-splitting]", by: "chars" });
    }
    initSignup();
    initSignin();
    initForgot();
    initEntrance();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
