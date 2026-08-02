import { Heart, MessageCircle, ExternalLink } from "lucide-react";
import { typeMeta } from "../lib/format.js";

export default function Card({
  response,
  featured = false,
  onOpen,
  onReact,
  sessionId,
  compact = false,
}) {
  const meta = typeMeta(response.itemType);
  const reacted = !!response.hasReacted;
  const hearted = reacted || (response.reactionCount ?? 0) > 0;

  return (
    <div
      onClick={() => onOpen?.(response)}
      className={`group relative rounded-3xl overflow-hidden cursor-pointer bg-ink-850 border border-white/[0.07] hover:border-brand-400/50 transition-all duration-300 animate-fade-up hover:shadow-glow ${
        featured ? "col-span-2 row-span-2" : ""
      }`}
    >
      <div className={`relative overflow-hidden bg-ink-900 ${featured ? "aspect-[4/5]" : "aspect-square"}`}>
        {response.artworkUrl ? (
          <img
            src={response.artworkUrl}
            alt={response.itemTitle}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.07]"
          />
        ) : (
          <div className="w-full h-full grid place-items-center text-6xl">{meta.emoji}</div>
        )}

        {/* gradient scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/20 to-transparent opacity-90" />

        {/* type badge */}
        <div className="absolute top-3 left-3 chip bg-ink-950/70 border-white/10 text-slate-200">
          <span>{meta.emoji}</span>
          {meta.label}
        </div>

        {/* tmdb link */}
        {response.tmdbUrl && (
          <a
            href={response.tmdbUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="View on TMDB"
            className="absolute top-3 right-3 w-9 h-9 grid place-items-center rounded-full bg-ink-950/70 border border-white/10 text-slate-300 hover:text-brand-300 hover:border-brand-400/50 transition"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}

        {/* title block */}
        <div className="absolute inset-x-0 bottom-0 p-4">
          <h3 className={`font-bold leading-tight text-white ${featured ? "text-2xl" : "text-base"} line-clamp-2`}>
            {response.itemTitle}
          </h3>
          {response.itemSubtitle && (
            <p className="text-sm text-slate-300/80 mt-1 line-clamp-1">{response.itemSubtitle}</p>
          )}
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
            {!response.isAnonymous && <span className="font-medium text-brand-200">{response.personName}</span>}
            {response.isAnonymous && <span>Anonymous</span>}
          </div>
        </div>
      </div>

      {/* action bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-ink-850">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onReact?.(response);
          }}
          className={`flex items-center gap-1.5 text-sm font-bold transition ${
            hearted ? "text-rose-400" : "text-slate-400 hover:text-rose-400"
          }`}
        >
          <Heart className={`w-4 h-4 ${reacted ? "fill-rose-400" : ""}`} />
          {response.reactionCount > 0 ? response.reactionCount : ""}
        </button>
        <div className="flex items-center gap-3 text-slate-400">
          <span className="flex items-center gap-1.5 text-sm">
            <MessageCircle className="w-4 h-4" />
            {response.shoutCount > 0 ? response.shoutCount : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
