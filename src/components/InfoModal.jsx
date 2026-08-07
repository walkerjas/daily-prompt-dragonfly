import { useEffect, useState } from "react";
import { X, ExternalLink, Play, Loader2 } from "lucide-react";
import { api } from "../lib/api.js";
import { typeMeta } from "../lib/format.js";

// On-site info card for a movie/TV pick. Shows the TMDB overview + where to
// watch. The ONLY way out to an external site is the "View on TMDB" link — so
// people stay on the board unless they deliberately choose to leave.
export default function InfoModal({ response, onClose }) {
  const [meta, setMeta] = useState(null);
  const [watch, setWatch] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!response) return;
    setLoading(true);
    const tmdb = response.externalId?.startsWith("tmdb") ? response.externalId : null;
    Promise.all([
      tmdb ? api.metadata(tmdb).catch(() => null) : Promise.resolve(null),
      tmdb ? api.watch(tmdb).catch(() => null) : Promise.resolve(null),
    ]).then(([m, w]) => {
      setMeta(m); setWatch(w); setLoading(false);
    });
  }, [response]);

  if (!response) return null;
  const t = typeMeta(response.itemType);

  const ProvRow = ({ label, list }) =>
    list?.length ? (
      <div>
        <div className="text-xs uppercase tracking-wider text-slate-500 font-bold mb-2">{label}</div>
        <div className="flex flex-wrap gap-2">
          {list.map((p) => (
            <div key={p.name} className="flex items-center gap-2 rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5">
              {p.logo ? <img src={p.logo} alt={p.name} className="w-5 h-5 object-contain" /> : <span className="w-5 h-5 rounded bg-ink-700" />}
              <span className="text-sm text-slate-200">{p.name}</span>
            </div>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm animate-fade-up" onClick={onClose} />
      <aside className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl bg-ink-900 border border-white/10 shadow-2xl animate-scale-in">
        {/* hero */}
        {/* REVERT: h-52 + object-cover */}
        <div className="relative h-[19rem] shrink-0 overflow-hidden" style={{ background: "#080808" }}>
          {response.artworkUrl ? (
            <img src={response.artworkUrl} alt={response.itemTitle} className="w-full h-full object-contain" />
          ) : (
            <div className="w-full h-full grid place-items-center text-7xl">{t.emoji}</div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-900 to-transparent pointer-events-none" />
          <button onClick={onClose} className="absolute top-4 right-4 w-10 h-10 grid place-items-center rounded-full bg-ink-950/70 border border-white/10 text-slate-200 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-4 left-5 right-5">
            <div className="chip bg-ink-950/70 border-white/10 mb-2">{t.emoji} {t.label}{meta?.year ? ` · ${meta.year}` : ""}{meta?.genres?.length ? ` · ${meta.genres.slice(0, 2).join(", ")}` : ""}</div>
            <h2 className="font-display font-extrabold text-2xl text-white leading-tight">{response.itemTitle}</h2>
            {response.itemSubtitle && <p className="text-sm text-slate-300/90 mt-1">{response.itemSubtitle}</p>}
          </div>
        </div>

        <div className="p-5 space-y-5">
          {loading ? (
            <div className="flex items-center gap-2 text-slate-400 py-6 justify-center"><Loader2 className="w-5 h-5 animate-spin" /> Loading info…</div>
          ) : (
            <>
              {meta?.overview ? (
                <p className="text-sm text-slate-200 leading-relaxed">{meta.overview}</p>
              ) : (
                <p className="text-sm text-slate-500">No description available.</p>
              )}

              {watch ? (
                <div className="space-y-4">
                  <ProvRow label="Stream" list={watch.stream} />
                  <ProvRow label="Rent" list={watch.rent} />
                  <ProvRow label="Buy" list={watch.buy} />
                  {!watch.stream?.length && !watch.rent?.length && !watch.buy?.length && (
                    <p className="text-sm text-slate-500">No US streaming options listed right now.</p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Where-to-watch info not available for this title.</p>
              )}

              {meta?.tmdbUrl && (
                <a href={meta.tmdbUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-brand-300 hover:text-brand-200">
                  View on TMDB <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
