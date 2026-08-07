import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { Settings } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { api } from "./lib/api.js";
import { initReveals } from "./lib/motion.js";

/* Accent rotates per route — dragonfly changes --theme-contrast section to section */
const ROUTE_ACCENT = {
  "/": "orange",
  "/submit": "purple",
  "/leaderboard": "pink",
  "/bracket": "orange",
  "/admin": "purple",
};

const NAV = [
  { to: "/", label: "Board", n: "01" },
  { to: "/submit", label: "Submit", n: "02" },
  { to: "/leaderboard", label: "Leaderboard", n: "03" },
  { to: "/bracket", label: "Bracket", n: "04" },
];

function NavItem({ to, label, n }) {
  return (
    <NavLink to={to} className="group relative px-1 py-2">
      {({ isActive }) => (
        <span className="flex items-baseline gap-1.5">
          <span
            className="font-mono text-[9px] tracking-[0.2em] transition-colors duration-500"
            style={{ color: isActive ? "var(--theme-contrast)" : "#7d7d7d" }}
          >
            {n}
          </span>
          <span
            className="text-[13px] uppercase tracking-[0.14em] font-medium transition-colors duration-500"
            style={{ color: isActive ? "var(--off-white)" : "#7d7d7d" }}
          >
            {label}
          </span>
          <span
            className="absolute left-0 -bottom-0.5 h-px w-full origin-right scale-x-0 transition-transform duration-[600ms] ease-df group-hover:origin-left group-hover:scale-x-100"
            style={{
              background: "var(--theme-contrast)",
              transform: isActive ? "scaleX(1)" : undefined,
            }}
          />
        </span>
      )}
    </NavLink>
  );
}

const TICKER = [
  "Daily Prompt",
  "What's everyone into",
  "Movies",
  "Music",
  "Games",
  "Books",
  "Comics",
  "Food",
  "Sports",
  "Podcasts",
];

export default function App({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [liveCount, setLiveCount] = useState(0);
  const [clock, setClock] = useState("");
  const mainRef = useRef(null);

  const accent = ROUTE_ACCENT[location.pathname] || "orange";

  useEffect(() => {
    document.documentElement.setAttribute("data-accent", accent);
  }, [accent]);

  // Re-run scroll reveals whenever the route changes
  useEffect(() => {
    const cleanup = initReveals(mainRef.current || document);
    return cleanup;
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    const tick = async () => {
      try {
        const data = await api.live();
        if (active) setLiveCount(Array.isArray(data) ? data.length : 0);
      } catch {}
    };
    tick();
    const t = setInterval(tick, 15000);
    return () => { active = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      setClock(
        new Date().toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    }, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="df-grid df-grain min-h-full flex flex-col relative overflow-x-hidden">
      {/* ---------- Header ---------- */}
      <header
        className="sticky top-0 z-40"
        style={{ background: "rgba(0,0,0,0.86)", backdropFilter: "blur(12px)", borderBottom: "1px solid var(--hairline)" }}
      >
        <div className="mx-auto max-w-[1700px] px-5 lg:px-10 h-[76px] flex items-center gap-8">
          <button onClick={() => navigate("/")} className="group flex items-center gap-3 shrink-0">
            <div
              className="w-9 h-9 grid place-items-center overflow-hidden transition-transform duration-[700ms] ease-df group-hover:rotate-[-8deg]"
              style={{ border: "1px solid var(--hairline)" }}
            >
              <img src="/deer.png" alt="" className="w-full h-full object-contain" />
            </div>
            <span className="font-display text-[17px] font-medium tracking-[-0.03em]">
              Daily<span style={{ color: "var(--theme-contrast)" }}>/</span>Prompt
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-7">
            {NAV.map((i) => <NavItem key={i.to} {...i} />)}
          </nav>

          <div className="ml-auto flex items-center gap-5">
            <span className="hidden lg:block font-mono text-[10px] tracking-[0.2em]" style={{ color: "#7d7d7d" }}>
              {clock}
            </span>
            <span className="hidden sm:flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: "#7d7d7d" }}>
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ background: liveCount > 0 ? "var(--theme-contrast)" : "#7d7d7d" }}
              />
              {liveCount > 0 ? `${liveCount} Live` : "Standby"}
            </span>
            <button
              onClick={() => navigate("/admin")}
              title="Settings & Admin"
              className="w-9 h-9 grid place-items-center transition-colors duration-500 group"
              style={{ border: "1px solid var(--hairline)", color: "#7d7d7d" }}
            >
              <Settings className="w-4 h-4 transition-transform duration-[700ms] ease-df group-hover:rotate-90" />
            </button>
          </div>
        </div>

        {/* mobile nav */}
        <nav className="md:hidden flex items-center gap-5 px-5 pb-3 overflow-x-auto">
          {NAV.map((i) => <NavItem key={i.to} {...i} />)}
        </nav>
      </header>

      {/* ---------- Marquee ticker ---------- */}
      <div className="relative overflow-hidden py-2.5 z-10" style={{ borderBottom: "1px solid var(--hairline)" }}>
        <div className="df-marquee">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex shrink-0" aria-hidden={dup === 1}>
              {TICKER.map((t, i) => (
                <span
                  key={`${dup}-${i}`}
                  className="flex items-center gap-6 px-6 font-mono text-[10px] uppercase tracking-[0.28em] whitespace-nowrap"
                  style={{ color: "#7d7d7d" }}
                >
                  {t}
                  <span style={{ color: "var(--theme-contrast)" }}>◆</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ---------- Page ---------- */}
      <main
        ref={mainRef}
        key={location.pathname}
        className="relative z-10 flex-1 mx-auto w-full max-w-[1700px] px-5 lg:px-10 py-12"
      >
        {children}
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="relative z-10 mt-16" style={{ borderTop: "1px solid var(--hairline)" }}>
        <div className="mx-auto max-w-[1700px] px-5 lg:px-10 py-10 flex flex-col md:flex-row gap-6 md:items-end justify-between">
          <div>
            <div className="df-eyebrow mb-3">Demo build</div>
            <div className="df-display" style={{ fontSize: "clamp(1.75rem,4vw,3.25rem)" }}>
              Daily<span style={{ color: "var(--theme-contrast)" }}>/</span>Prompt
            </div>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] max-w-xs leading-relaxed" style={{ color: "#7d7d7d" }}>
            Styling &amp; motion demo — dragonfly.xyz design language.
            <br />Not the production site.
          </p>
        </div>
      </footer>
    </div>
  );
}
