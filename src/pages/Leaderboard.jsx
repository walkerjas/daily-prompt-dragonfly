import { useEffect, useState, useMemo, useCallback } from "react";
import { Crown, Flame, Trophy } from "lucide-react";
import { api, getSessionId } from "../lib/api.js";
import { typeMeta } from "../lib/format.js";
import Card from "../components/Card.jsx";
import AnswerDrawer from "../components/AnswerDrawer.jsx";
import InfoModal from "../components/InfoModal.jsx";

export default function Leaderboard() {
  const [all, setAll] = useState([]);
  const [active, setActive] = useState(null);
  const [info, setInfo] = useState(null);
  const [infoAnchor, setInfoAnchor] = useState(null);
  const sessionId = getSessionId();

  useEffect(() => {
    api.responses().then(setAll).catch(() => {});
  }, []);

  // Re-sort from the live `all` so a heart toggled here reflects immediately.
  const byReact = useMemo(
    () => [...all].sort((a, b) => (b.reactionCount || 0) - (a.reactionCount || 0)).slice(0, 18),
    [all]
  );
  const byShout = useMemo(
    () => [...all].sort((a, b) => (b.shoutCount || 0) - (a.shoutCount || 0)).slice(0, 18),
    [all]
  );

  const handleReact = (resp) => {
    setAll((prev) => prev.map((r) =>
      r.id === resp.id
        ? { ...r, hasReacted: !r.hasReacted, reactionCount: Math.max(0, (r.reactionCount ?? 0) + (r.hasReacted ? -1 : 1)) }
        : r
    ));
    api.react(resp.id, sessionId).catch(() => {});
  };

  return (
    <div className="space-y-10 animate-fade-up">
      <div>
        <h1 className="font-display font-extrabold text-3xl mb-1 flex items-center gap-2"><Trophy className="w-7 h-7 text-gold-400" /> Leaderboard</h1>
        <p className="text-slate-400">The most-loved picks across the whole board.</p>
      </div>

      <section>
        <div className="flex items-center gap-2 mb-4">
          <Flame className="w-5 h-5 text-rose-400" />
          <h2 className="font-bold text-xl">Most liked</h2>
        </div>
        {byReact.length === 0 ? <Empty /> : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
            {byReact.map((r, i) => <Card key={r.id} response={r} onOpen={setActive} onInfo={(resp, anchor) => { setInfo(resp); setInfoAnchor(anchor); }} onReact={handleReact} sessionId={sessionId} />)}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center gap-2 mb-4">
          <Crown className="w-5 h-5 text-gold-400" />
          <h2 className="font-bold text-xl">Most discussed</h2>
        </div>
        {byShout.length === 0 ? <Empty /> : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
            {byShout.map((r) => <Card key={r.id} response={r} onOpen={setActive} onInfo={(resp, anchor) => { setInfo(resp); setInfoAnchor(anchor); }} onReact={handleReact} sessionId={sessionId} />)}
          </div>
        )}
      </section>

      {active && (
        <AnswerDrawer response={active} onClose={() => setActive(null)} sessionId={sessionId} onReact={handleReact} />
      )}
      {info && (
        <InfoModal response={info} anchor={infoAnchor} onClose={() => { setInfo(null); setInfoAnchor(null); }} />
      )}
    </div>
  );
}

function Empty() {
  return <div className="card-surface rounded-2xl py-12 text-center text-slate-400">No answers yet.</div>;
}
