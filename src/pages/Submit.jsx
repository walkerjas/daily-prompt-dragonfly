import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Loader2, Send, X, ImagePlus, Check } from "lucide-react";
import HeroWeave from "../components/HeroWeave.jsx";
import { api, getSessionId } from "../lib/api.js";
import { typeMeta } from "../lib/format.js";

const PLACEHOLDER = {
  movie: "e.g. Dune: Part Two",
  tv: "e.g. Severance",
  music: "e.g. Midnights — Taylor Swift",
  book: "e.g. Project Hail Mary",
  audiobook: "e.g. The Hobbit",
  comic: "e.g. Saga",
  game: "e.g. Baldur's Gate 3",
  sport: "e.g. Lakers",
  food: "e.g. Ramen Nagi",
  podcast: "e.g. Huberman Lab",
  concert: "e.g. Taylor Swift Eras",
};

export default function Submit() {
  const navigate = useNavigate();
  const sessionId = getSessionId();
  const [questions, setQuestions] = useState([]);
  const [qid, setQid] = useState(null);
  const [name, setName] = useState(localStorage.getItem("dpp_name") || "");
  const [anon, setAnon] = useState(localStorage.getItem("dpp_anon") === "true");
  const [type, setType] = useState("movie");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.live().then((l) => {
      setQuestions(l);
      if (l.length) setQid(l[0].question.id);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!query.trim()) { setResults([]); return; }
      setSearching(true);
      try { setResults(await api.search(query, type)); }
      catch { setResults([]); }
      finally { setSearching(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [query, type]);

  const submit = async () => {
    if (!qid || !picked) return;
    setBusy(true);
    try {
      await api.createResponse(qid, {
        personName: anon ? "Anonymous" : name.trim() || "Anonymous",
        isAnonymous: anon,
        itemTitle: picked.title,
        itemSubtitle: picked.subtitle || null,
        itemType: picked.itemType,
        artworkUrl: picked.artworkUrl,
        externalId: picked.id.startsWith("tmdb") ? picked.id : null,
      });
      if (!anon && name.trim()) localStorage.setItem("dpp_name", name.trim());
      localStorage.setItem("dpp_anon", String(anon));
      setDone(true);
      setTimeout(() => navigate("/"), 1200);
    } catch (e) { alert("Failed: " + e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="relative">
      {/* full-bleed WebGL weave behind the submit window, left-to-right margins */}
      <HeroWeave className="absolute inset-x-0 top-0 h-full -z-10 pointer-events-none opacity-60" />

      <div className="relative z-10 max-w-3xl mx-auto animate-fade-up">
      <h1 className="font-display font-extrabold text-3xl mb-1">Add your answer</h1>
      <p className="text-slate-400 mb-6">Pick the live prompt, search for your pick, and post it to the board.</p>

      {done && (
        <div className="card-surface rounded-2xl p-6 text-center mb-6 border-brand-400/40">
          <Check className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
          <div className="text-xl font-bold">Posted! 🎉</div>
        </div>
      )}

      {/* prompt select */}
      <div className="card-surface rounded-2xl p-5 mb-4">
        <label className="text-xs uppercase tracking-widest text-slate-500 font-bold">Live prompt</label>
        {questions.length === 0 ? (
          <p className="text-slate-400 mt-2">No live prompts right now. An admin can launch one from Settings.</p>
        ) : (
          <div className="flex flex-wrap gap-2 mt-2">
            {questions.map((s) => (
              <button key={s.question.id} onClick={() => setQid(s.question.id)}
                className={`chip px-3 py-2 ${qid === s.question.id ? "bg-brand-500/20 border-brand-400/50 text-brand-100" : "hover:bg-white/10"}`}>
                Slot {s.question.liveSlot ?? "–"} · {s.question.text}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* name */}
      <div className="card-surface rounded-2xl p-5 mb-4 space-y-3">
        <div className="flex items-center gap-3">
          <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} disabled={anon} />
          <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer select-none shrink-0">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="w-4 h-4 accent-brand-500" /> Anonymous
          </label>
        </div>
      </div>

      {/* search */}
      <div className="card-surface rounded-2xl p-5 mb-4">
        <label className="text-xs uppercase tracking-widest text-slate-500 font-bold">What's your pick?</label>
        <div className="flex gap-2 mt-2 mb-3">
          <select value={type} onChange={(e) => setType(e.target.value)} className="input w-40 shrink-0">
            {["movie","tv","music","book","audiobook","comic","game","sport","food","podcast","concert"].map((t) => (
              <option key={t} value={t}>{typeMeta(t).label}</option>
            ))}
          </select>
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className="input pl-9" placeholder={PLACEHOLDER[type] || "Search…"} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        {searching && <div className="text-sm text-slate-500 py-4 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Searching…</div>}
        {!searching && results.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-h-96 overflow-y-auto pr-1" data-lenis-prevent>
            {results.map((r) => (
              <button key={r.id} onClick={() => setPicked(r)}
                className={`df-card group relative overflow-hidden cursor-pointer transition-all duration-[600ms] ease-df h-full flex flex-col text-left ${picked?.id === r.id ? "ring-2 ring-brand-400" : "hover:ring-1 hover:ring-white/20"}`}
                style={{ background: "var(--dark-grey)" }}>
                <div className="relative overflow-hidden aspect-[2/3] flex-1 min-h-0" style={{ background: "#080808" }}>
                  {r.artworkUrl ? (
                    <img src={r.artworkUrl} alt={r.title} loading="lazy" className="w-full h-full object-contain" />
                  ) : (
                    <div className="w-full h-full grid place-items-center text-6xl">{typeMeta(r.itemType).emoji}</div>
                  )}
                </div>
                <div className="px-4 pt-3 pb-3.5 shrink-0">
                  <h3 className="font-bold leading-tight text-white text-base line-clamp-2">{r.title}</h3>
                  {r.subtitle && <p className="text-sm text-slate-300/80 mt-1 line-clamp-1">{r.subtitle}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
        {!searching && query.trim() && results.length === 0 && (
          <div className="text-sm text-slate-500 py-4">No matches. Try a different title or type.</div>
        )}
      </div>

      {picked && (
        <div className="card-surface rounded-2xl p-5 mb-4 flex items-center gap-3 animate-fade-up">
          <div className="w-16 h-16 rounded-xl overflow-hidden bg-ink-900 shrink-0">
            {picked.artworkUrl ? <img src={picked.artworkUrl} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full grid place-items-center text-2xl">{typeMeta(picked.itemType).emoji}</div>}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold truncate">{picked.title}</div>
            {picked.subtitle && <div className="text-sm text-slate-400 truncate">{picked.subtitle}</div>}
          </div>
          <button onClick={() => setPicked(null)} className="w-8 h-8 grid place-items-center rounded-full bg-white/10 hover:bg-white/20"><X className="w-4 h-4" /></button>
        </div>
      )}

      <button disabled={!qid || !picked || busy} onClick={submit} className="btn-primary w-full py-3.5 text-base">
        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />} Post to board
      </button>
      </div>
    </div>
  );
}
