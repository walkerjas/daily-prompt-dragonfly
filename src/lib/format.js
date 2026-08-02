export function typeMeta(t) {
  switch (t) {
    case "music": return { emoji: "🎵", label: "Music", ring: "from-fuchsia-500/30" };
    case "movie": return { emoji: "🎬", label: "Film", ring: "from-amber-500/30" };
    case "tv": return { emoji: "📺", label: "TV", ring: "from-sky-500/30" };
    case "book": return { emoji: "📖", label: "Book", ring: "from-emerald-500/30" };
    case "audiobook": return { emoji: "🎧", label: "Audiobook", ring: "from-teal-500/30" };
    case "comic": return { emoji: "💥", label: "Comic", ring: "from-orange-500/30" };
    case "game": return { emoji: "🎮", label: "Game", ring: "from-violet-500/30" };
    case "sport": return { emoji: "🏆", label: "Sport", ring: "from-yellow-500/30" };
    case "food": return { emoji: "🍔", label: "Food", ring: "from-rose-500/30" };
    case "podcast": return { emoji: "🎙️", label: "Podcast", ring: "from-cyan-500/30" };
    case "concert": return { emoji: "🎤", label: "Concert", ring: "from-pink-500/30" };
    default: return { emoji: "📺", label: "Media", ring: "from-brand-500/30" };
  }
}

export function timeAgo(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
