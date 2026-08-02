// Search providers for the submit flow. Returns a normalized list of:
//   { id, itemType, title, subtitle, artworkUrl, year }
// TMDB artwork is served from image.tmdb.org (public CDN, no key needed to view).
// API keys are read from env; providers without a key gracefully return [].

const TMDB_IMG = "https://image.tmdb.org/t/p/w500";
const TMDB_GENRES = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi",
  53: "Thriller", 10752: "War", 37: "Western", 10759: "Action & Adventure",
  10762: "Kids", 10764: "Reality", 10765: "Sci-Fi & Fantasy", 10768: "War & Politics",
};
const env = (n) => process.env[n] || "";
const yearFrom = (d) => (d ? (d.slice(0, 4) || null) : null);
const buildSub = (...p) => p.filter(Boolean).join(" · ");
const genreNames = (ids) =>
  !ids?.length ? "" : ids.slice(0, 2).map((i) => TMDB_GENRES[i]).filter(Boolean).join(", ");

async function getJson(url, opts) {
  try {
    const r = await fetch(url, opts);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function searchTMDB(query, type) {
  const key = env("TMDB_API_KEY");
  if (!key) return [];
  const data = await getJson(
    `https://api.themoviedb.org/3/search/multi?api_key=${key}&query=${encodeURIComponent(query)}&language=en-US&page=1&include_adult=false`
  );
  if (!data?.results) return [];
  const out = [];
  for (const r of data.results) {
    if (r.media_type === "person" || !r.poster_path) continue;
    if (r.media_type === "movie" && (type === "all" || type === "movie"))
      out.push({ id: `tmdb-movie-${r.id}`, itemType: "movie", title: r.title ?? "Unknown", subtitle: buildSub("Film", yearFrom(r.release_date), genreNames(r.genre_ids)), artworkUrl: `${TMDB_IMG}${r.poster_path}`, year: yearFrom(r.release_date) });
    else if (r.media_type === "tv" && (type === "all" || type === "tv"))
      out.push({ id: `tmdb-tv-${r.id}`, itemType: "tv", title: r.name ?? "Unknown", subtitle: buildSub("TV Series", yearFrom(r.first_air_date), genreNames(r.genre_ids)), artworkUrl: `${TMDB_IMG}${r.poster_path}`, year: yearFrom(r.first_air_date) });
  }
  return out.slice(0, 8);
}

async function searchDeezer(q) {
  const data = await getJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10`);
  const seen = new Set();
  const out = [];
  for (const t of data?.data ?? []) {
    const art = t.album?.cover_big ?? t.album?.cover_medium ?? "";
    if (!art) continue;
    const sub = buildSub(t.title, t.album?.title);
    const k = `${t.artist?.name?.toLowerCase()}|${t.title?.toLowerCase()}`;
    if (!seen.has(k)) { seen.add(k); out.push({ id: `deezer-${t.id}`, itemType: "music", title: t.artist?.name ?? "Unknown Artist", subtitle: sub, artworkUrl: art, year: null }); }
    if (out.length >= 8) break;
  }
  return out;
}

async function searchITunesMusic(q) {
  const [a, s] = await Promise.all([
    getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=album&limit=8`),
    getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=8`),
  ]);
  const seen = new Set();
  const out = [];
  for (const list of [s?.results ?? [], a?.results ?? []]) {
    for (const r of list) {
      const isT = r.wrapperType === "track";
      const title = r.artistName ?? "Unknown Artist";
      const sub = isT ? buildSub(r.trackName, r.collectionName) : (r.collectionName ?? r.trackName ?? null);
      const art = r.artworkUrl100?.replace("100x100bb", "600x600bb").replace("100x100", "600x600") ?? "";
      const k = `${title.toLowerCase()}|${(isT ? r.trackName : r.collectionName ?? "").toLowerCase()}`;
      if (art && !seen.has(k)) { seen.add(k); out.push({ id: `itunes-music-${out.length}`, itemType: "music", title, subtitle: sub, artworkUrl: art, year: null }); }
      if (out.length >= 8) break;
    }
  }
  return out;
}

async function searchMusicBrainz(q) {
  const data = await getJson(`https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(q)}&fmt=json&limit=10`, { headers: { "User-Agent": "DailyPromptPremium/1.0" } });
  return (data?.recordings ?? []).slice(0, 8).map((r) => ({
    id: `mb-${r.id}`, itemType: "music",
    title: r["artist-credit"]?.[0]?.name ?? "Unknown Artist",
    subtitle: buildSub(r.title, r.releases?.[0]?.date?.slice(0, 4)),
    artworkUrl: `https://coverartarchive.org/release/${r.releases?.[0]?.id}/front-250`,
    year: r.releases?.[0]?.date?.slice(0, 4) ?? null,
  }));
}

async function searchOpenLibrary(q) {
  const data = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=key,title,author_name,first_publish_year,subject,cover_i&limit=12`);
  const out = [];
  for (const doc of data?.docs ?? []) {
    if (!doc.cover_i) continue;
    const y = doc.first_publish_year ? String(doc.first_publish_year) : null;
    out.push({ id: `ol-${doc.key ?? Math.random()}`, itemType: "book", title: doc.title ?? "Unknown Title", subtitle: buildSub(doc.author_name?.slice(0, 2).join(", "), y, doc.subject?.[0]), artworkUrl: `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`, year: y });
    if (out.length >= 8) break;
  }
  return out;
}

async function searchITunesAudiobooks(q) {
  const data = await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=audiobook&entity=audiobook&limit=8`);
  return (data?.results ?? []).slice(0, 8).map((r, i) => ({
    id: `itunes-audiobook-${i}`, itemType: "audiobook", title: r.collectionName ?? "Unknown Title",
    subtitle: buildSub(r.artistName, r.releaseDate?.slice(0, 4), r.primaryGenreName),
    artworkUrl: r.artworkUrl100?.replace("100x100bb", "600x600bb").replace("100x100", "600x600") ?? "",
    year: r.releaseDate?.slice(0, 4) ?? null,
  }));
}

async function searchITunesPodcasts(q) {
  const data = await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=podcast&entity=podcast&limit=10`);
  return (data?.results ?? []).slice(0, 8).map((r, i) => ({
    id: `itunes-podcast-${r.collectionId ?? i}`, itemType: "podcast", title: r.collectionName ?? "Unknown Podcast",
    subtitle: buildSub(r.artistName, r.primaryGenreName),
    artworkUrl: r.artworkUrl100?.replace("100x100bb", "600x600bb").replace("100x100", "600x600") ?? "",
    year: r.releaseDate?.slice(0, 4) ?? null,
  }));
}

async function searchRAWG(q) {
  const key = env("RAWG_API_KEY");
  if (!key) return [];
  const data = await getJson(`https://api.rawg.io/api/games?key=${key}&search=${encodeURIComponent(q)}&page_size=8&search_precise=true`);
  const out = [];
  for (const g of data?.results ?? []) {
    if (!g.background_image) continue;
    const y = g.released?.slice(0, 4) ?? null;
    out.push({ id: `rawg-${g.id}`, itemType: "game", title: g.name ?? "Unknown", subtitle: buildSub("Game", y, g.genres?.slice(0, 2).map((x) => x.name).join(", ")), artworkUrl: g.background_image, year: y });
  }
  return out;
}

async function searchESPN(q) {
  const data = await getJson(`https://site.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&limit=12&type=team,athlete`, { headers: { "User-Agent": "DailyPromptPremium/1.0" } });
  const out = [];
  for (const item of data?.items ?? []) {
    if (!item.displayName) continue;
    let art = "";
    if (item.type === "team" && item.league && item.id) art = `https://a.espncdn.com/i/teamlogos/${item.league}/500/${item.id}.png`;
    else if (item.headshot) art = item.headshot;
    if (!art) continue;
    out.push({ id: `espn-${item.type}-${item.id}`, itemType: "sport", title: item.displayName, subtitle: item.label ?? item.league?.toUpperCase() ?? item.sport ?? null, artworkUrl: art, year: null });
    if (out.length >= 8) break;
  }
  return out;
}

export async function searchAll(query, type = "all") {
  const tasks = [searchTMDB(query, type), searchDeezer(query), searchITunesMusic(query), searchMusicBrainz(query), searchOpenLibrary(query), searchITunesAudiobooks(query), searchITunesPodcasts(query), searchRAWG(query), searchESPN(query)];
  const results = await Promise.all(tasks);
  const seen = new Set();
  const out = [];
  for (const list of results) {
    for (const r of list) {
      const k = `${r.title?.toLowerCase()}|${r.year ?? ""}|${r.id}`;
      if (!seen.has(k)) { seen.add(k); out.push(r); }
    }
  }
  return out.slice(0, 24);
}

export function tmdbPageUrl(externalId) {
  if (!externalId) return null;
  const m = externalId.match(/^tmdb-(movie|tv)-(\d+)$/);
  if (m) return `https://www.themoviedb.org/${m[1]}/${m[2]}`;
  return null;
}
