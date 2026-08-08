import { useEffect, useState } from "react";
import { Trophy, Search, Loader2, Check } from "lucide-react";
import { api, getSessionId } from "../lib/api.js";
import { typeMeta } from "../lib/format.js";

export default function Bracket() {
  const sessionId = getSessionId();
  const [active, setActive] = useState(null);
  const [visible, setVisible] = useState(false);
  const [entryQuery, setEntryQuery] = useState("");
  const [entryResults, setEntryResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async (first = false) => {
    if (first) setLoading(true);
    const s = await api.bracket.settings().catch(() => ({ visible: false }));
    setVisible(s.visible);
    const a = await api.bracket.active(sessionId).catch(() => null);
    setActive(a);
    if (first) setLoading(false);
  };

  useEffect(() => { load(true); const t = setInterval(() => load(false), 6000); return () => clearInterval(t); }, []);

  useEffect(() => {
    const tm = setTimeout(async () => {
      if (!entryQuery.trim()) { setEntryResults([]); return; }
      setSearching(true);
      try { setEntryResults(await api.search(entryQuery, "all")); } catch { setEntryResults([]); }
      finally { setSearching(false); }
    }, 350);
    return () => clearTimeout(tm);
  }, [entryQuery]);

  // While the initial fetch is in flight, render nothing. This avoids BOTH
  // the old "No bracket running" flash AND the null-crash on active.entries
  // (active is still null until the first load() resolves).
  if (loading) return null;

  if (!visible) {
    return (
      <div className="card-surface rounded-3xl p-12 text-center max-w-xl mx-auto animate-fade-up">
        <Trophy className="w-12 h-12 text-gold-400 mx-auto mb-4" />
        <h1 className="font-display font-extrabold text-2xl mb-2">Bracket is dark</h1>
        <p className="text-slate-400">The admin hasn't opened the bracket yet. Check back when voting goes live.</p>
      </div>
    );
  }

  if (!active) {
    return (
      <div className="card-surface rounded-3xl p-12 text-center max-w-xl mx-auto animate-fade-up">
        <Trophy className="w-12 h-12 text-gold-400 mx-auto mb-4" />
        <h1 className="font-display font-extrabold text-2xl mb-2">No bracket running</h1>
        <p className="text-slate-400">An admin needs to create and start one from Settings.</p>
      </div>
    );
  }

  const entryMap = new Map(active.entries.map((e) => [e.id, e]));
  const roundMatchups = (round) => active.matchups.filter((m) => m.round === round);
  const totalRounds = active.totalRounds;
  // Split each round into left/right halves; final round (=== totalRounds) sits center.
  const leftRounds = [], rightRounds = [], centerRounds = [];
  for (let round = 1; round <= totalRounds; round++) {
    const m = roundMatchups(round);
    if (round === totalRounds) { centerRounds.push({ round, m }); continue; }
    const half = Math.ceil(m.length / 2);
    leftRounds.push({ round, m: m.slice(0, half) });
    rightRounds.push({ round, m: m.slice(half) });
  }
  const addEntry = async (r) => {
    setBusy(true);
    try { await api.bracket.addEntry(active.id, { title: r.title, subtitle: r.subtitle || null, itemType: r.itemType, artworkUrl: r.artworkUrl }); setEntryQuery(""); setEntryResults([]); await load(); }
    finally { setBusy(false); }
  };

  const renderRound = (block, side) => (
    <div key={`${side}-${block.round}`} className="w-64 shrink-0">
      <div className="text-xs uppercase tracking-widest text-slate-500 font-bold mb-3 text-center">
        {block.round === totalRounds ? "Final" : `Round ${block.round}`}
      </div>
      <div className="space-y-3">
        {block.m.map((mu) => (
          <Matchup key={mu.id} mu={mu} entryMap={entryMap} onVote={async (entryId) => { await api.bracket.vote(mu.id, sessionId, entryId); load(); }} />
        ))}
        {block.m.length === 0 && <div className="card-surface rounded-xl p-4 text-xs text-slate-500 text-center">TBD</div>}
      </div>
    </div>
  );

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="chip border-gold-400/30 text-gold-200 mb-2"><Trophy className="w-3.5 h-3.5" /> Bracket · Round {active.currentRound}/{active.totalRounds}</div>
          <h1 className="font-display font-extrabold text-3xl">{active.name}</h1>
        </div>
        <div className="text-sm text-slate-400">Tap a side to vote. Winners advance inward to the champion.</div>
      </div>

      <div className="overflow-x-auto pb-4">
        <div className="flex items-stretch gap-5 min-w-max">
          {/* left side */}
          <div className="flex gap-5 items-center">
            {leftRounds.map((b) => renderRound(b, "L"))}
          </div>
          {/* center final */}
          <div className="flex flex-col items-center justify-center px-2">
            <div className="text-xs uppercase tracking-widest text-gold-400 font-bold mb-3">🏆 Champion</div>
            {centerRounds.map((b) => (
              <div key={`C-${b.round}`} className="w-64">
                {b.m.map((mu) => (
                  <Matchup key={mu.id} mu={mu} entryMap={entryMap} center onVote={async (entryId) => { await api.bracket.vote(mu.id, sessionId, entryId); load(); }} />
                ))}
                {b.m.length === 0 && <div className="card-surface rounded-xl p-4 text-xs text-slate-500 text-center">TBD</div>}
              </div>
            ))}
          </div>
          {/* right side (reversed so it grows toward center) */}
          <div className="flex gap-5 items-center">
            {[...rightRounds].reverse().map((b) => renderRound(b, "R"))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Matchup({ mu, entryMap, onVote, center }) {
  const e1 = mu.entry1_id ? entryMap.get(mu.entry1_id) : null;
  const e2 = mu.entry2_id ? entryMap.get(mu.entry2_id) : null;
  return (
    <div className={`card-surface rounded-2xl p-3 space-y-2 ${center ? "ring-1 ring-gold-400/40" : ""}`}>
      <Side entry={e1} votes={mu.votes.entry1} voted={mu.votes.userVote === mu.entry1_id} onClick={() => e1 && onVote(mu.entry1_id)} dim={!!mu.winner_id && mu.winner_id !== mu.entry1_id} winner={mu.winner_id === mu.entry1_id} />
      <div className="text-center text-xs text-slate-500">vs</div>
      <Side entry={e2} votes={mu.votes.entry2} voted={mu.votes.userVote === mu.entry2_id} onClick={() => e2 && onVote(mu.entry2_id)} dim={!!mu.winner_id && mu.winner_id !== mu.entry2_id} winner={mu.winner_id === mu.entry2_id} />
    </div>
  );
}

function Side({ entry, votes, voted, onClick, dim, winner }) {
  const label = entry?.title || "TBD";
  const art = entry?.artwork_url;
  const type = entry?.item_type;
  return (
    <button onClick={onClick} disabled={!entry} className={`w-full flex items-center gap-2 rounded-xl p-2 text-left transition border ${voted ? "border-brand-400/60 bg-brand-500/10" : "border-white/10 hover:border-white/30 bg-white/[0.03]"} ${dim ? "opacity-40" : ""} ${winner ? "ring-1 ring-gold-400/60" : ""}`}>
      <div className="w-10 h-10 rounded-lg overflow-hidden bg-ink-900 shrink-0">
        {art ? <img src={art} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full grid place-items-center text-lg">{type ? typeMeta(type).emoji : "❓"}</div>}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold truncate">{label}</div>
        <div className="text-[11px] text-slate-400">{votes} votes</div>
      </div>
      {winner && <Trophy className="w-4 h-4 text-gold-400 shrink-0" />}
    </button>
  );
}
