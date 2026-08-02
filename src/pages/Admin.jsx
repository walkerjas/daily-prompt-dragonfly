import { useEffect, useState } from "react";
import { Lock, ShieldCheck, Plus, Trash2, Radio, PowerOff, Search, Loader2, Trophy, Eye, EyeOff, Play, RotateCcw, Check } from "lucide-react";
import { api } from "../lib/api.js";
import { typeMeta } from "../lib/format.js";

export default function Admin() {
  const [authed, setAuthed] = useState(localStorage.getItem("dpp_admin") === "1");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");

  if (!authed) {
    return (
      <div className="max-w-md mx-auto card-surface rounded-3xl p-8 animate-fade-up">
        <div className="w-12 h-12 rounded-2xl bg-brand-600/30 grid place-items-center mx-auto mb-4"><Lock className="w-6 h-6 text-brand-300" /></div>
        <h1 className="font-display font-extrabold text-2xl text-center mb-1">Admin access</h1>
        <p className="text-slate-400 text-center text-sm mb-6">Enter the admin password to manage prompts and the bracket.</p>
        <input type="password" className="input" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doAuth()} />
        {err && <p className="text-rose-400 text-sm mt-2">{err}</p>}
        <button onClick={doAuth} className="btn-primary w-full mt-4 py-3">Unlock</button>
      </div>
    );
  }

  async function doAuth() {
    try { const r = await api.adminVerify(pw); if (r.ok) { localStorage.setItem("dpp_admin", "1"); setAuthed(true); } }
    catch { setErr("Incorrect password"); }
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex items-center gap-3">
        <ShieldCheck className="w-7 h-7 text-emerald-400" />
        <div>
          <h1 className="font-display font-extrabold text-3xl">Admin console</h1>
          <p className="text-slate-400 text-sm">Manage live prompts and the bracket tournament.</p>
        </div>
        <button onClick={() => { localStorage.removeItem("dpp_admin"); setAuthed(false); }} className="ml-auto text-sm text-slate-400 hover:text-white">Lock</button>
      </div>
      <PromptsPanel />
      <BracketPanel />
    </div>
  );
}

function PromptsPanel() {
  const [questions, setQuestions] = useState([]);
  const [text, setText] = useState("");
  const [cat, setCat] = useState("movie");
  const [busy, setBusy] = useState(false);

  const load = () => api.questions().then(setQuestions).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);

  const create = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { await api.createQuestion(text.trim(), cat); setText(""); load(); }
    finally { setBusy(false); }
  };

  return (
    <section className="card-surface rounded-3xl p-6">
      <h2 className="font-bold text-xl mb-4 flex items-center gap-2"><Radio className="w-5 h-5 text-brand-300" /> Prompts</h2>
      <div className="flex flex-wrap gap-2 mb-5">
        <input className="input flex-1 min-w-[200px]" placeholder="New prompt text…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="input w-40 shrink-0">
          {["movie","tv","music","book","audiobook","comic","game","sport","food","podcast","concert"].map((t) => <option key={t} value={t}>{typeMeta(t).emoji} {typeMeta(t).label}</option>)}
        </select>
        <button onClick={create} disabled={busy} className="btn-primary"><Plus className="w-4 h-4" /> Add</button>
      </div>

      <div className="space-y-2">
        {questions.map((q) => (
          <div key={q.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <div className="flex-1 min-w-0">
              <div className="font-semibold truncate">{q.text}</div>
              <div className="text-xs text-slate-400 flex items-center gap-2">
                <span className="chip">{typeMeta(q.category).emoji} {typeMeta(q.category).label}</span>
                <span>{q.responseCount} answers</span>
              </div>
            </div>
            <span className={`chip ${q.isLive ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200" : "bg-white/[0.05] text-slate-400"}`}>
              {q.isLive ? `Slot ${q.liveSlot}` : "Offline"}
            </span>
            {!q.isLive && <button onClick={() => api.setLive(q.id).then(load)} title="Make live (Slot 1)" className="btn-ghost px-3 py-2"><Radio className="w-4 h-4" /> Go live</button>}
            {q.isLive && <button onClick={() => api.setLiveOff(q.id).then(load)} title="Take offline" className="btn-ghost px-3 py-2"><PowerOff className="w-4 h-4" /> Off</button>}
            <button onClick={() => api.deleteQuestion(q.id).then(load)} title="Delete" className="w-9 h-9 grid place-items-center rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        {questions.length === 0 && <div className="text-slate-500 text-sm py-4">No prompts yet.</div>}
      </div>
    </section>
  );
}

function BracketPanel() {
  const [settings, setSettings] = useState({ visible: false });
  const [active, setActive] = useState(null);
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState(8);
  const [entries, setEntries] = useState([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const s = await api.bracket.settings().catch(() => ({ visible: false }));
    setSettings(s);
    const a = await api.bracket.active().catch(() => null);
    setActive(a);
    if (a) setEntries(a.entries);
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    const tm = setTimeout(async () => {
      if (!query.trim()) { setResults([]); return; }
      setSearching(true);
      try { setResults(await api.search(query, "all")); } catch { setResults([]); }
      finally { setSearching(false); }
    }, 350);
    return () => clearTimeout(tm);
  }, [query]);

  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try { await api.bracket.create(name.trim(), capacity); setName(""); await load(); } finally { setBusy(false); }
  };
  const addEntry = async (r) => {
    if (!active) return;
    setBusy(true);
    try { await api.bracket.addEntry(active.id, { title: r.title, subtitle: r.subtitle || null, itemType: r.itemType, artworkUrl: r.artworkUrl }); setQuery(""); setResults([]); await load(); } finally { setBusy(false); }
  };

  return (
    <section className="card-surface rounded-3xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-bold text-xl flex items-center gap-2"><Trophy className="w-5 h-5 text-gold-400" /> Bracket tournament</h2>
        <button onClick={() => api.bracket.setSettings(!settings.visible).then(load)} className={`btn ${settings.visible ? "btn-ghost" : "btn-primary"}`}>
          {settings.visible ? <><EyeOff className="w-4 h-4" /> Hide from users</> : <><Eye className="w-4 h-4" /> Make visible</>}
        </button>
      </div>

      {!active && (
        <div className="space-y-3">
          <p className="text-slate-400 text-sm">No active bracket. Create one, add exactly {capacity} entries, then start it.</p>
          <div className="flex flex-wrap gap-2">
            <input className="input flex-1 min-w-[200px]" placeholder="Bracket name (e.g. Best Sci-Fi)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
            <select value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="input w-28 shrink-0">
              {[4,8,16,32].map((c) => <option key={c} value={c}>{c} entries</option>)}
            </select>
            <button onClick={create} disabled={busy} className="btn-primary"><Plus className="w-4 h-4" /> Create</button>
          </div>
        </div>
      )}

      {active && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="chip border-gold-400/30 text-gold-200">{active.name}</div>
            <div className="chip">{active.status === "active" ? `Round ${active.currentRound}/${active.totalRounds}` : active.status}</div>
            <div className="chip">{entries.length}/{active.capacity} entries</div>
            <div className="ml-auto flex gap-2">
              {active.status === "setup" && entries.length === active.capacity && (
                <button onClick={() => api.bracket.start(active.id).then(load)} className="btn-primary"><Play className="w-4 h-4" /> Start</button>
              )}
              {active.status === "active" && (
                <button onClick={() => api.bracket.closeRound(active.id).then(load)} className="btn-ghost"><Check className="w-4 h-4" /> Close round</button>
              )}
              <button onClick={() => api.bracket.reset(active.id).then(load)} className="btn-ghost"><RotateCcw className="w-4 h-4" /> Reset</button>
              <button onClick={() => api.bracket.remove(active.id).then(() => { setActive(null); load(); })} className="btn-ghost text-rose-300"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>

          {/* add entries */}
          <div className="glass rounded-2xl p-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input className="input pl-9" placeholder="Search to add entries…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {searching && <div className="text-sm text-slate-500 py-3 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Searching…</div>}
            {!searching && results.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 max-h-64 overflow-y-auto">
                {results.map((r) => (
                  <button key={r.id} onClick={() => addEntry(r)} className="relative rounded-xl overflow-hidden border border-white/10 hover:border-brand-400/60 text-left transition">
                    <div className="aspect-square bg-ink-900">{r.artworkUrl ? <img src={r.artworkUrl} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full grid place-items-center text-3xl">{typeMeta(r.itemType).emoji}</div>}</div>
                    <div className="p-1.5"><div className="text-[11px] font-bold truncate">{r.title}</div></div>
                    <div className="absolute top-1 right-1 w-6 h-6 grid place-items-center rounded-full bg-brand-600 text-white"><Plus className="w-3.5 h-3.5" /></div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* entries grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {entries.map((e) => (
              <div key={e.id} className="relative rounded-xl overflow-hidden border border-white/10 bg-ink-900">
                <div className="aspect-square">{e.artwork_url ? <img src={e.artwork_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full grid place-items-center text-3xl">{typeMeta(e.item_type).emoji}</div>}</div>
                <div className="p-2"><div className="text-[11px] font-bold truncate">{e.title}</div></div>
                <button onClick={() => api.bracket.removeEntry(active.id, e.id).then(load)} className="absolute top-1 right-1 w-6 h-6 grid place-items-center rounded-full bg-rose-600/80 text-white"><X className="w-3.5 h-3.5" /></button>
              </div>
            ))}
            {Array.from({ length: Math.max(0, active.capacity - entries.length) }).map((_, i) => (
              <div key={`slot-${i}`} className="rounded-xl border border-dashed border-white/15 grid place-items-center aspect-square text-slate-600 text-sm">Slot</div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
