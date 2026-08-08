import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Radio, PlusCircle, Sparkles, Flame, Trophy, Search } from "lucide-react";
import { api, getSessionId } from "../lib/api.js";
import Card from "../components/Card.jsx";
import HeroWeave from "../components/HeroWeave.jsx";
import AnswerDrawer from "../components/AnswerDrawer.jsx";
import InfoModal from "../components/InfoModal.jsx";

export default function Board() {
  const navigate = useNavigate();
  const [live, setLive] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [active, setActive] = useState(null);
  const [info, setInfo] = useState(null);
  const [infoAnchor, setInfoAnchor] = useState(null);
  const sessionId = getSessionId();
  const mountedRef = useRef(true);

  // Reload the board. Retries the live fetch with backoff and only surfaces the
  // error UI if ALL attempts fail — a single transient blip (e.g. right after a
  // submit's navigate, or StrictMode's double mount) must NOT flash
  // "Couldn't load the board". `stats` is non-critical and never errors the UI.
  const load = useCallback(async () => {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const l = await api.live();
        setLive(Array.isArray(l) ? l : []);
        setLoadError(false);
        setLoading(false);
        try { setStats(await api.stats()); } catch { /* non-critical */ }
        return;
      } catch {
        if (attempt < 4 && mountedRef.current) {
          await new Promise((r) => setTimeout(r, attempt * 700));
          continue;
        }
        if (mountedRef.current) setLoadError(true);
        setLoading(false);
        return;
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    // Poll for changes, but keep the board visible between polls — never blank
    // it on a transient. We set the interval AFTER the first load so the
    // StrictMode double-mount can't stack two intervals.
    let t;
    const start = () => { t = setInterval(() => { if (mountedRef.current) load(); }, 8000); };
    const id = setTimeout(start, 8000);
    // Self-heal if the board was shown after a submit's navigate() and the
    // initial load hit a transient (e.g. DB still locking right after a write).
    // Re-fetch the moment the tab becomes visible or regains focus, so a
    // "blank until I refresh" situation clears itself without a manual reload.
    const onVisible = () => { if (document.visibilityState === "visible" && mountedRef.current) load(); };
    const onFocus = () => { if (mountedRef.current) load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      mountedRef.current = false;
      clearTimeout(id);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const handleReact = async (resp) => {
    setLive((prev) => prev.map((sec) => ({
      ...sec,
      responses: sec.responses.map((r) => r.id === resp.id
        ? { ...r, hasReacted: !r.hasReacted, reactionCount: Math.max(0, r.reactionCount + (r.hasReacted ? -1 : 1)) }
        : r),
    })));
    // Fire-and-forget: the optimistic update is already on screen, and the
    // 8s poll re-syncs authoritative counts. Re-fetching here made every
    // heart click re-sort + reshuffle the whole board (visible jump/lag).
    try { await api.react(resp.id, sessionId); } catch {}
  };

  const totalResponses = live.reduce((a, s) => a + s.responses.length, 0);

  // Hearted cards go to the front of their section; within that, most hearts first.
  const sortedLive = live.map((sec) => ({
    ...sec,
    responses: [...sec.responses].sort((a, b) => (b.reactionCount ?? 0) - (a.reactionCount ?? 0)),
  }));

  // The single most-hearted card across the whole board becomes the large
  // featured card, and it is moved to the FRONT of its section.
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

  // Hoist the winner to position 0 of its section so it renders first.
  if (topId != null) {
    for (const sec of sortedLive) {
      const i = sec.responses.findIndex((r) => r.id === topId);
      if (i > 0) {
        const [win] = sec.responses.splice(i, 1);
        sec.responses.unshift(win);
      }
    }
  }

  if (loading && live.length === 0 && !loadError) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-px" style={{ background: "var(--hairline)" }}>
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="aspect-square shimmer" style={{ background: "var(--dark-grey)" }} />
        ))}
      </div>
    );
  }

  if (live.length === 0) {
    return (
      <div className="max-w-2xl py-16">
        {loadError ? (
          <>
            <div className="df-eyebrow mb-6" style={{ color: "var(--theme-contrast)" }}>Connection hiccup</div>
            <h1 className="df-display mb-8">
              <span className="df-line-mask"><span data-anim="line">Couldn't load</span></span>
              <span className="df-line-mask"><span data-anim="line" data-anim-delay={0.08} style={{ color: "var(--theme-contrast)" }}>the board</span></span>
            </h1>
            <p className="mb-10 max-w-md leading-relaxed" style={{ color: "#7d7d7d" }} data-anim="up" data-anim-delay={0.2}>
              The board data didn't come back. It's usually a momentary blip — give it another go.
            </p>
            <button onClick={() => { setLoadError(false); load(); }} className="btn-primary" data-anim="up" data-anim-delay={0.28}>
              Retry
            </button>
          </>
        ) : (
          <>
            <div className="df-eyebrow mb-6">Standby</div>
            <h1 className="df-display mb-8">
              <span className="df-line-mask"><span data-anim="line">The board is</span></span>
              <span className="df-line-mask"><span data-anim="line" data-anim-delay={0.08} style={{ color: "var(--theme-contrast)" }}>warming up</span></span>
            </h1>
            <p className="mb-10 max-w-md leading-relaxed" style={{ color: "#7d7d7d" }} data-anim="up" data-anim-delay={0.2}>
              No live prompts yet. An admin can launch one from Settings, or drop the first answer yourself.
            </p>
            <button onClick={() => navigate("/submit")} className="btn-primary" data-anim="up" data-anim-delay={0.28}>
              Submit an answer
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-24">
      {/* ---------- HERO: oversized masked-line headline + weave band ---------- */}
      <section className="relative pt-6 pb-4">
        <div className="flex items-center gap-3 mb-8" data-anim="up">
          <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--theme-contrast)" }} />
          <span className="df-eyebrow">
            {live.length} Prompt{live.length > 1 ? "s" : ""} Live
          </span>
          <span className="df-rule flex-1 max-w-[240px]" />
        </div>

        {/* headline with a full-bleed weave behind it, pinned to the headline's
            band only (not the whole hero) so the eyebrow and subtext stay clear */}
        <div className="relative inline-block w-full">
          <HeroWeave className="hidden lg:block absolute top-0 left-1/2 -translate-x-1/2 w-screen h-full -z-10 pointer-events-none opacity-60" />
          <h1 className="df-display max-w-[16ch] relative z-10">
            {["What's", "everyone", "into"].map((w, i) => (
              <span key={i} className="df-line-mask">
                <span data-anim="line" data-anim-delay={i * 0.08}>{w}</span>
              </span>
            ))}
            <span className="df-line-mask">
              <span data-anim="line" data-anim-delay={0.24} style={{ color: "var(--theme-contrast)" }}>
                right now?
              </span>
            </span>
          </h1>
        </div>

        <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
          <p className="max-w-md text-[15px] leading-relaxed" style={{ color: "#7d7d7d" }} data-anim="up" data-anim-delay={0.3}>
            Submit an answer for the active question, or tap any card to comment. Like
            the ones you love — the most-hearted answer takes the featured slot.
          </p>
          <button
            onClick={() => navigate("/submit")}
            className="btn-primary"
            data-anim="up"
            data-anim-delay={0.36}
          >
            Submit an answer
          </button>
        </div>

        {stats && (
          <div className="mt-14 flex flex-wrap gap-x-12 gap-y-2" style={{ borderTop: "1px solid var(--hairline)" }}>
            {[
              ["Answers", totalResponses],
              ["Prompts live", live.length],
            ].map(([label, val], i) => (
              <div
                key={label}
                className="py-7"
                data-anim="up"
                data-anim-delay={0.1 + i * 0.07}
              >
                <div className="font-display text-4xl tracking-[-0.04em]">{val}</div>
                <div className="df-eyebrow mt-2">{label}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ---------- live sections ---------- */}
      {sortedLive.map((section, si) => (
        <section key={section.question.id}>
          <div className="flex items-baseline gap-5 mb-8" data-anim="up">
            <span className="font-mono text-[11px] tracking-[0.2em]" style={{ color: "var(--theme-contrast)" }}>
              {String(si + 1).padStart(2, "0")}
            </span>
            <h2 className="slot-title font-display text-2xl md:text-3xl tracking-[-0.035em] truncate">
              {section.question.text}
            </h2>
            <span className="df-rule flex-1 hidden sm:block" />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] shrink-0" style={{ color: "#7d7d7d" }}>
              {section.responses.length} answers
            </span>
          </div>

          {section.responses.length === 0 ? (
            <div className="card-surface py-20 text-center" style={{ color: "#7d7d7d" }} data-anim="up">
              No answers yet — be the first.
              <button onClick={() => navigate("/submit")} className="df-link ml-2" style={{ color: "var(--theme-contrast)" }}>
                Submit one
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-px" style={{ background: "var(--hairline)" }}>
              {section.responses.map((r, i) => (
                // NOTE: the span classes MUST live on this wrapper — it is the
                // direct grid child. Putting them on <Card> does nothing.
                <div
                  key={r.id}
                  className={r.id === topId ? "col-span-2 row-span-2" : ""}
                  data-anim="scale"
                  data-anim-delay={Math.min(i * 0.03, 0.4)}
                >
                  <Card
                    response={r}
                    featured={r.id === topId}
                    onOpen={setActive}
                    onInfo={(r, anchor) => { setInfo(r); setInfoAnchor(anchor); }}
                    onReact={handleReact}
                    sessionId={sessionId}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      ))}

      {active && (
        <AnswerDrawer response={active} onClose={() => setActive(null)} sessionId={sessionId} onReact={handleReact} />
      )}
      {info && (
        <InfoModal response={info} anchor={infoAnchor} onClose={() => { setInfo(null); setInfoAnchor(null); }} />
      )}
    </div>
  );
}
