import { Heart, MessageCircle, Info } from "lucide-react";
import { typeMeta } from "../lib/format.js";
import { useEffect, useState, useRef } from "react";
import { api } from "../lib/api.js";

export default function Card({
  response,
  featured = false,
  onOpen,
  onReact,
  onInfo,
  sessionId,
  compact = false,
  noHearts = false,
}) {
  const meta = typeMeta(response.itemType);
  const reacted = !!response.hasReacted;
  const hearted = reacted || (response.reactionCount ?? 0) > 0;
  const cardRef = useRef(null);

  return (
    <div
      ref={cardRef}
      onClick={(e) => {
        if (e.target.closest("button")) return;
        onOpen?.(response);
      }}
      className="df-card group relative overflow-hidden cursor-pointer transition-all duration-[600ms] ease-df h-full flex flex-col"
      style={{ background: "var(--dark-grey)" }}
    >
      {/* clean poster — no text overlays on the image.
          TMDB/Steam artwork is 2:3 portrait, so the frame is 2:3 and the image
          is object-contain: nothing gets cropped off.
          The FEATURED (most-hearted) card spans 2x2 grid cells, so its poster
          frame stays 2:3 but is drawn at roughly double the linear size.
          REVERT: featured "aspect-[4/5]" / normal "aspect-square" + object-cover. */}
      <div className="relative overflow-hidden aspect-[2/3] flex-1 min-h-0" style={{ background: "#080808" }}>
        {response.artworkUrl ? (
          <img
            src={response.artworkUrl}
            alt={response.itemTitle}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-[1.04]"
          />
        ) : (
          <div className={`w-full h-full grid place-items-center ${featured ? "text-8xl" : "text-6xl"}`}>{meta.emoji}</div>
        )}

        {/* Winner badge — only on the most-hearted card */}
        {featured && (
          <div
            className="absolute top-0 left-0 z-10 flex items-center gap-1.5 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em]"
            style={{ background: "var(--theme-contrast)", color: "#000" }}
          >
            <Heart className="w-3 h-3 fill-current" />
            Most loved
          </div>
        )}
      </div>

      {/* footer: actions on the left, streaming logo on the right */}
      <div className="px-4 pt-3 pb-3.5 shrink-0" style={{ background: "var(--dark-grey)" }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => { e.stopPropagation(); onReact?.(response); }}
              className={`flex items-center gap-1.5 text-sm font-bold transition px-2 py-1.5  hover:bg-white/5 ${
                hearted ? "text-rose-400" : "text-slate-400 hover:text-rose-400"
              }`}
              aria-label="Like"
            >
              <Heart className={`w-4 h-4 ${reacted ? "fill-rose-400" : ""}`} />
              {response.reactionCount > 0 ? response.reactionCount : ""}
            </button>

            <button
              onClick={(e) => { e.stopPropagation(); onOpen?.(response); }}
              className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-[color:var(--theme-contrast)] transition px-2 py-1.5  hover:bg-white/5"
              aria-label="Comment"
            >
              <MessageCircle className="w-4 h-4" />
              {response.shoutCount > 0 ? response.shoutCount : ""}
            </button>

            <button
              onClick={(e) => { e.stopPropagation(); onInfo?.(response, cardRef.current); }}
              className="w-8 h-8 grid place-items-center  text-slate-400 hover:text-[color:var(--theme-contrast)] hover:bg-white/10 transition"
              aria-label="More info"
              title="More info"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>

          <StreamingBadge response={response} />
        </div>

        {/* title block lives in the footer so the image stays clean */}
        <div className="mt-2.5">
          <h3 className={`font-bold leading-tight text-white ${featured ? "text-2xl" : "text-base"} line-clamp-2`}>
            {response.itemTitle}
          </h3>
          {response.itemSubtitle && (
            <p className="text-sm text-slate-300/80 mt-1 line-clamp-1">{response.itemSubtitle}</p>
          )}
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
            {!response.isAnonymous && <span className="font-medium text-[color:var(--theme-contrast)]">{response.personName}</span>}
            {response.isAnonymous && <span>Anonymous</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

// Per-title cache so the external TMDB call fires once per title, not once per
// card mount (the Board reloads every 8s and re-mounts cards, which would
// otherwise stampede TMDB). Keyed by externalId; value is the resolved badge.
const WATCH_CACHE = new Map();

// Streaming-service logo shown in the footer (right side). Lazily fetched for
// TMDB-backed titles; renders nothing when there's no streaming data.
function StreamingBadge({ response }) {
  const [prov, setProv] = useState(() => WATCH_CACHE.get(response.externalId) || null);
  useEffect(() => {
    const id = response.externalId;
    if (!id?.startsWith("tmdb")) return;
    if (WATCH_CACHE.has(id)) { setProv(WATCH_CACHE.get(id) || null); return; }
    let alive = true;
    api.watch(id)
      .then((d) => {
        const p = d.stream?.[0] || d.rent?.[0] || d.buy?.[0] || null;
        WATCH_CACHE.set(id, p);
        if (alive) setProv(p);
      })
      .catch(() => { if (alive) WATCH_CACHE.set(id, null); });
    return () => { alive = false; };
  }, [response.externalId]);
  if (!prov) return null;
  return (
    <div className="h-8 flex items-center  overflow-hidden bg-white/[0.04] border border-white/10 px-1.5 py-0.5" title={prov.name}>
      {prov.logo ? (
        <img src={prov.logo} alt={prov.name} className="h-6 w-auto object-contain" />
      ) : (
        <span className="text-[10px] font-bold text-slate-200 px-1 leading-none text-center">{prov.name}</span>
      )}
    </div>
  );
}
