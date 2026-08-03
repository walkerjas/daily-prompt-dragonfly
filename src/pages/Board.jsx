import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Radio, PlusCircle, Sparkles, Flame, Trophy, Search } from "lucide-react";
import { api, getSessionId } from "../lib/api.js";
import Card from "../components/Card.jsx";
import AnswerDrawer from "../components/AnswerDrawer.jsx";
import InfoModal from "../components/InfoModal.jsx";

export default function Board() {
  const navigate = useNavigate();
  const [live, setLive] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null);
  const [info, setInfo] = useState(null);
  const sessionId = getSessionId();

  const load = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([api.live(), api.stats()]);
      setLive(Array.isArray(l) ? l : []);
      setStats(s);
    } catch (e) { /* ignore transient */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  const handleReact = async (resp) => {
    setLive((prev) => prev.map((sec) => ({
      ...sec,
      responses: sec.responses.map((r) => r.id === resp.id
        ? { ...r, hasReacted: !r.hasReacted, reactionCount: Math.max(0, r.reactionCount + (r.hasReacted ? -1 : 1)) }
        : r),
    })));
    try { await api.react(resp.id, sessionId); } catch {}
    finally { load(); }
  };

  const totalResponses = live.reduce((a, s) => a + s.responses.length, 0);

  // Hearted cards go to the front of their section; within that, most hearts first.
  const sortedLive = live.map((sec) => ({
    ...sec,
    responses: [...sec.responses].sort((a, b) => (b.reactionCount ?? 0) - (a.reactionCount ?? 0)),
  }));

  // The single most-heart card across the whole board becomes the large featured card.
  let topId = null;
  let topCount = 0;
  for (const sec of sortedLive) {
    for (const r of sec.responses) {
      const c = r.reactionCount ?? 0;
      if (c > topCount) { topCount = c; topId = r.id; }
    }
  }
  // Only enlarge it if it actually has hearts (don't blow up a random 0-heart card).
  if (topCount === 0) topId = null;

  if (loading && live.length === 0) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="card-surface aspect-square shimmer rounded-3xl" />
        ))}
      </div>
    );
  }

  if (live.length === 0) {
    return (
      <div className="card-surface rounded-3xl p-12 text-center max-w-2xl mx-auto animate-fade-up">
        <div className="mb-4"><img src="/deer.png" alt="" className="w-20 h-20 object-contain mx-auto" /></div>
        <h1 className="font-display font-extrabold text-3xl mb-2">The board is warming up</h1>
        <p className="text-slate-400 mb-6">No live prompts yet. An admin can launch one from Settings, or drop the first answer yourself.</p>
        <button onClick={() => navigate("/submit")} className="btn-primary mx-auto">Submit an answer</button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* hero */}
      <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div>
          <div className="flex items-center gap-2 chip border-brand-400/30 text-brand-200 mb-3">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" /> {live.length} prompt{live.length > 1 ? "s" : ""} live
          </div>
          <h1 className="font-display font-extrabold text-4xl tracking-tight">What's everyone into right now?</h1>
          <p className="text-slate-400 mt-1">Tap any card to comment. Like the ones you love.</p>
        </div>
        <button onClick={() => navigate("/submit")} className="btn-primary">
          <PlusCircle className="w-4 h-4" /> Submit an answer
        </button>
      </div>

      {/* live sections — FULL WIDTH grids (extended margins) */}
      {sortedLive.map((section, si) => (
        <section key={section.question.id} className="animate-fade-up">
          <div className="flex items-center gap-3 mb-4">
            <div className={`chip ${si === 0 ? "bg-brand-500/20 border-brand-400/40 text-brand-200" : "bg-white/[0.06] text-slate-300"}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${si === 0 ? "bg-brand-400 animate-pulse" : "bg-slate-500"}`} />
              Slot {section.question.liveSlot ?? "–"}
            </div>
            <h2 className="slot-title font-display font-bold text-xl truncate">{section.question.text}</h2>
            <span className="ml-auto text-sm text-slate-500">{section.responses.length} answers</span>
          </div>

          {section.responses.length === 0 ? (
            <div className="card-surface rounded-3xl py-16 text-center text-slate-400">
              No answers yet — be the first. <button onClick={() => navigate("/submit")} className="text-brand-300 underline ml-1">Submit one</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
              {section.responses.map((r, i) => (
                <Card
                  key={r.id}
                  response={r}
                  featured={r.id === topId}
                  onOpen={setActive}
                  onInfo={setInfo}
                  onReact={handleReact}
                  sessionId={sessionId}
                />
              ))}
            </div>
          )}
        </section>
      ))}

      {active && (
        <AnswerDrawer response={active} onClose={() => setActive(null)} sessionId={sessionId} onReact={handleReact} />
      )}
      {info && (
        <InfoModal response={info} onClose={() => setInfo(null)} />
      )}
    </div>
  );
}
