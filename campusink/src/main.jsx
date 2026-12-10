import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { BrowserRouter, useLocation } from "react-router-dom";
import { pageMarkup, pageScripts, pageBodyClasses } from "../src_pages.js";
import "../styles.css";
import Gallery from "./Gallery.jsx";

const routes = {
  "/": "home",
  "/index.html": "home",
  "/blog": "blog",
  "/blog.html": "blog",
  "/signin": "signin",
  "/signin.html": "signin",
  "/signup": "signup",
  "/signup.html": "signup",
  "/forgot-password": "forgot-password",
  "/forgot-password.html": "forgot-password",
  "/profile": "profile",
  "/profile.html": "profile",
  "/editor": "editor",
  "/editor.html": "editor",
};
const loadedScripts = new Set();
function scriptUrl(src) {
  if (src.startsWith("http") || src.startsWith("/")) return src;
  return `/legacy/${src}`;
}
function loadScript(src) {
  const url = scriptUrl(src);
  if (loadedScripts.has(url)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = false;
    script.onload = () => { loadedScripts.add(url); resolve(); };
    script.onerror = () => { console.warn("Could not load legacy script:", url); resolve(); };
    document.body.appendChild(script);
  });
}

function LegacyPage({ page }) {
  // Strip section labels accidentally emitted as visible text by the legacy HTML-to-React converter.
  // Keep the actual ambience, preloader, navigation and drawer markup intact.
  const markup = (pageMarkup[page] || pageMarkup.home)
    .replace(/={2,}\s*Ambience\s*\+\s*pointer\s*layers\s*={2,}/gi, "")
    .replace(/={2,}\s*Preloader\s*={2,}/gi, "")
    .replace(/={2,}\s*Navigation\s*={2,}/gi, "")
    .replace(/\bMobile\s+drawer\b/gi, "");
  useEffect(() => {
    document.body.className = (pageBodyClasses[page] || []).join(" ");
    let cancelled = false;
    (async () => {
      for (const src of (pageScripts[page] || [])) {
        if (cancelled) return;
        await loadScript(src);
      }
      window.dispatchEvent(new Event("resize"));
    })();
    return () => { cancelled = true; };
  }, [page]);

  return <main className="legacy-page" key={page} dangerouslySetInnerHTML={{ __html: markup }} />;
}

function HomePage() {
  const [slot, setSlot] = React.useState(null);
  React.useEffect(() => setSlot(document.getElementById("gallery-root")), []);
  return <><LegacyPage page="home" />{slot && createPortal(<Gallery />, slot)}</>;
}
function BlogPage() { return <LegacyPage page="blog" />; }
function SignInPage() { return <LegacyPage page="signin" />; }
function SignUpPage() { return <LegacyPage page="signup" />; }
function ForgotPasswordPage() { return <LegacyPage page="forgot-password" />; }
function ProfilePage() { return <LegacyPage page="profile" />; }
function EditorPage() { return <LegacyPage page="editor" />; }

const pageComponents = {
  home: HomePage,
  blog: BlogPage,
  signin: SignInPage,
  signup: SignUpPage,
  "forgot-password": ForgotPasswordPage,
  profile: ProfilePage,
  editor: EditorPage,
};

function AppRoutes() {
  const location = useLocation();
  const page = routes[location.pathname] || "home";
  const Page = pageComponents[page];

  useEffect(() => {
    const titles = {
      home: "CampusInk — Where Students Share Ideas",
      blog: "Reading — CampusInk",
      signin: "Sign In — CampusInk",
      signup: "Sign Up — CampusInk",
      "forgot-password": "Forgot Password — CampusInk",
      profile: "Profile — CampusInk",
      editor: "Write — CampusInk",
    };
    document.title = titles[page] || titles.home;
  }, [page]);

  return <Page />;
}

function App() {
  useEffect(() => { document.documentElement.classList.add("js"); }, []);
  return <BrowserRouter><AppRoutes /></BrowserRouter>;
}

createRoot(document.getElementById("root")).render(<App />);
