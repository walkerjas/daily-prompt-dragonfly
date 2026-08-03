import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { Settings, Sparkles, LayoutGrid, PlusCircle, Trophy, Crown, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "./lib/api.js";
import { getSessionId } from "./lib/api.js";

function NavItem({ to, icon: Icon, label }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
          isActive
            ? "bg-white/[0.10] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]"
            : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
        }`
      }
    >
      <Icon className="w-4 h-4" />
      {label}
    </NavLink>
  );
}

export default function App({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [liveCount, setLiveCount] = useState(0);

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

  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl">
        <div className="mx-auto max-w-[1700px] px-5 lg:px-8 h-[68px] flex items-center gap-4">
          <button onClick={() => navigate("/")} className="flex items-center gap-3 group">
            <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-brand-500 to-fuchsia-500 grid place-items-center shadow-glow overflow-hidden">
              <img src="/deer.png" alt="Daily Prompt" className="w-full h-full object-contain" />
            </div>
            <div className="text-left leading-none">
              <div className="font-display font-extrabold text-lg tracking-tight">Daily Prompt</div>
              <div className="text-[10px] uppercase tracking-[0.25em] text-brand-300/80 font-semibold">Premium</div>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1 ml-4">
            <NavItem to="/" icon={LayoutGrid} label="Board" />
            <NavItem to="/submit" icon={PlusCircle} label="Submit" />
            <NavItem to="/leaderboard" icon={Crown} label="Leaderboard" />
            <NavItem to="/bracket" icon={Trophy} label="Bracket" />
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 chip border-brand-400/30 text-brand-200">
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              {liveCount > 0 ? `${liveCount} live` : "Standby"}
            </div>
            <button
              onClick={() => navigate("/admin")}
              title="Settings & Admin"
              className="relative w-11 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] grid place-items-center text-slate-300 hover:text-white transition-all group"
            >
              <Settings className="w-5 h-5 transition-transform duration-500 group-hover:rotate-90" />
            </button>
          </div>
        </div>

        {/* mobile nav */}
        <nav className="md:hidden flex items-center gap-1 px-3 pb-2 overflow-x-auto">
          <NavItem to="/" icon={LayoutGrid} label="Board" />
          <NavItem to="/submit" icon={PlusCircle} label="Submit" />
          <NavItem to="/leaderboard" icon={Crown} label="Board" />
          <NavItem to="/bracket" icon={Trophy} label="Bracket" />
        </nav>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1700px] px-5 lg:px-8 py-6">{children}</main>

      <footer className="border-t border-white/[0.06] py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-[1700px] px-5 flex items-center justify-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-brand-400" />
          Daily Prompt Premium · self-hosted · crafted with the Vibe Workshop
        </div>
      </footer>
    </div>
  );
}
