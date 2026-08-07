import { useEffect, useState } from "react";
import { X, Heart, Send, ExternalLink, MessageCircle, ImagePlus, Loader2 } from "lucide-react";
import { api } from "../lib/api.js";
import { typeMeta, timeAgo } from "../lib/format.js";

const PRESETS = ["Best pick! 🔥", "Same! 🙌", "Classic 💯", "Need to try this 👀", "Obsessed 😍"];

function metaLabel(response, tmdb) {
  const t = typeMeta(response.itemType);
  const bits = [];
  if (tmdb?.year) bits.push(tmdb.year);
  if (tmdb?.genres?.length) bits.push(tmdb.genres.slice(0, 2).join(", "));
  return `${t.emoji} ${t.label}${bits.length ? " · " + bits.join(" · ") : ""}`;
}

export default function AnswerDrawer({ response, onClose, sessionId, onReact }) {
  const [comments, setComments] = useState([]);
  const [name, setName] = useState(localStorage.getItem("dpp_name") || "");
  const [anon, setAnon] = useState(localStorage.getItem("dpp_anon") === "true");
  const [text, setText] = useState("");
  const [img, setImg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [meta, setMeta] = useState(null);

  useEffect(() => {
    if (response) {
      setComments([]);
      setText(""); setImg(""); setSent(false); setMeta(null);
      api.shouts(response.id).then(setComments).catch(() => {});
      if (response.externalId?.startsWith("tmdb")) {
        api.metadata(response.externalId).then(setMeta).catch(() => {});
      }
    }
  }, [response]);

  if (!response) return null;
  const hearted = !!response.hasReacted || (response.reactionCount ?? 0) > 0;

  const post = async (msg) => {
    const personName = anon ? "Anonymous" : name.trim() || "Anonymous";
    if (!anon && name.trim()) { localStorage.setItem("dpp_name", name.trim()); }
    localStorage.setItem("dpp_anon", String(anon));
    setBusy(true);
    try {
      await api.shout(response.id, { personName, text: msg || null, imageUrl: img || null });
      setSent(true); setText(""); setImg("");
      setComments(await api.shouts(response.id));
      setTimeout(() => setSent(false), 1800);
    } catch (e) {
      alert("Could not post: " + e.message);
    } finally { setBusy(false); }
  };

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { const r = await api.upload(f); setImg(r.url); }
    catch (err) { alert("Upload failed"); }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm animate-fade-up" onClick={onClose} />
      <aside className="relative w-full max-w-[560px] h-[100dvh] bg-ink-900 border-l border-white/10 shadow-2xl flex flex-col animate-scale-in">
        {/* artwork banner */}
        {/* REVERT: h-64 + object-cover */}
        <div className="relative h-[clamp(11rem,30vh,22rem)] shrink-0 overflow-hidden" style={{ background: "#080808" }}>
          {response.artworkUrl ? (
            <img src={response.artworkUrl} alt={response.itemTitle} className="w-full h-full object-contain" />
          ) : (
            <div className="w-full h-full grid place-items-center text-7xl">{meta.emoji}</div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink-900 to-transparent pointer-events-none" />
          <button onClick={onClose} className="absolute top-4 right-4 w-10 h-10 grid place-items-center rounded-full bg-ink-950/70 border border-white/10 text-slate-200 hover:text-white hover:bg-ink-800 transition">
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-4 left-5 right-5">
          <div className="chip bg-ink-950/70 border-white/10 mb-2">{metaLabel(response, meta)}</div>
          <h2 className="font-display font-extrabold text-2xl text-white leading-tight">{response.itemTitle}</h2>
          {response.itemSubtitle && <p className="text-sm text-slate-300/90 mt-1">{response.itemSubtitle}</p>}
          {meta?.overview && (
            <p className="text-xs text-slate-300/80 mt-2 line-clamp-3 max-w-prose">{meta.overview}</p>
          )}
          <div className="flex items-center gap-3 mt-2 text-sm text-slate-300">
            <span className="flex items-center gap-1.5"><Heart className={`w-4 h-4 ${hearted ? "fill-rose-400 text-rose-400" : ""}`} />{response.reactionCount ?? 0}</span>
            <span className="flex items-center gap-1.5"><MessageCircle className="w-4 h-4" />{response.shoutCount ?? 0}</span>
            {!response.isAnonymous && <span>by <b className="text-brand-200">{response.personName}</b></span>}
            {response.isAnonymous && <span>by Anonymous</span>}
            {response.tmdbUrl && (
              <a href={response.tmdbUrl} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 text-brand-300 hover:text-brand-200">
                TMDB <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          </div>
        </div>

        {/* reactions row */}
        <div className="px-5 py-3 border-b border-white/10 flex items-center gap-3">
          <button onClick={() => onReact?.(response)} className={`btn ${hearted ? "bg-rose-500/20 text-rose-300 border border-rose-400/40" : "btn-ghost"}`}>
            <Heart className={`w-4 h-4 ${hearted ? "fill-rose-400" : ""}`} /> {response.reactionCount > 0 ? response.reactionCount : "Like"}
          </button>
        </div>

        {/* comments */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="text-xs uppercase tracking-widest text-slate-500 font-bold">Discussion</div>
          {comments.length === 0 && <div className="text-sm text-slate-500 py-6 text-center">No comments yet — start the conversation.</div>}
          {comments.map((c) => (
            <div key={c.id} className="flex gap-3">
              <div className="w-9 h-9 rounded-full bg-brand-600/30 text-brand-200 grid place-items-center text-sm font-bold shrink-0">
                {(c.personName || "A").charAt(0).toUpperCase()}
              </div>
              <div className="bg-white/[0.04] rounded-2xl rounded-tl-sm px-4 py-2.5 flex-1 min-w-0">
                <div className="text-xs font-semibold text-brand-200 mb-0.5">{c.personName} <span className="text-slate-500 font-normal">· {timeAgo(c.createdAt)}</span></div>
                {c.text && <div className="text-sm text-slate-100">{c.text}</div>}
                {/* Comment media: show the WHOLE picture/GIF, never crop.
                    max-h is capped well inside the drawer's scroll area so a tall
                    image can't run past the bottom. min-w-0 on this bubble lets a
                    wide image shrink instead of overflowing.
                    REVERT: max-h-56 w-full object-cover */}
                {c.imageUrl && (
                  <img
                    src={c.imageUrl}
                    alt=""
                    loading="lazy"
                    className="mt-2 block w-auto h-auto max-w-full max-h-[min(15rem,18vh)] object-contain rounded-lg"
                    style={{ background: "#080808" }}
                  />
                )}
              </div>
            </div>
          ))}
          {sent && <div className="text-center text-xs text-brand-300 font-semibold animate-fade-up">Posted! 💬</div>}
        </div>

        {/* composer */}
        <div className="border-t border-white/10 p-4 space-y-3 bg-ink-900">
          <div className="flex items-center gap-3">
            <input className="input py-2.5" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} disabled={anon} maxLength={40} />
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer select-none">
              <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="w-4 h-4 accent-brand-500" /> Anon
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p} disabled={busy} onClick={() => post(p)} className="text-xs px-2.5 py-1.5 rounded-full border border-white/10 bg-white/[0.04] hover:border-brand-400/50 hover:bg-brand-500/10 transition disabled:opacity-50">
                {p}
              </button>
            ))}
          </div>
          <div className="flex gap-2 items-center">
            <input className="input" placeholder="Write a comment…" value={text} onChange={(e) => setText(e.target.value.slice(0, 140))} onKeyDown={(e) => { if (e.key === "Enter" && (text.trim() || img)) post(text.trim()); }} />
            <button disabled={(!text.trim() && !img) || busy} onClick={() => post(text.trim())} className="btn-primary px-4">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
            <label className="btn-ghost px-3 cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              <input type="file" accept="image/*" className="hidden" onChange={onFile} />
            </label>
          </div>
          {img && <p className="text-xs text-brand-300">📷 Photo attached — hit send to post it.</p>}
        </div>
      </aside>
    </div>
  );
}
