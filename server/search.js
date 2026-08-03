// Search providers for the submit flow. Returns a normalized list of:
//   { id, itemType, title, subtitle, artworkUrl, year }
// Artwork CDNs are public (no key needed to view). API keys are read from env;
// the server loads Coffee Talk's secrets.env so we reuse the same metadata keys.

import fs from "node:fs";
import path from "node:path";

// Reuse Coffee Talk's API keys (same tower). Source that file so we don't
// duplicate secrets. Keys also fall back to plain env vars if set directly.
try {
  const ctEnv = "/home/mcqueen/coffee-talk-host/secrets.env";
  if (fs.existsSync(ctEnv)) {
    for (const line of fs.readFileSync(ctEnv, "utf8").split("\n")) {
      const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  }
} catch {}

const REQ_TIMEOUT = 4000; // ms — bound every upstream call so a slow/dead provider can't hang the search
const TMDB_IMG = "https://image.tmdb.org/t/p/w500";
const GMAPS_IMG = "https://maps.googleapis.com/maps/api/place/photo";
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

async function getJson(url, opts = {}) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(REQ_TIMEOUT), ...opts });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function searchTMDB(query, type) {
  const key = env("VITE_TMDB_API_KEY") || env("TMDB_API_KEY");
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

async function searchSteam(q) {
  // Free Steam store search (no API key). RAWG is unreachable from this tower
  // (consistent 8s timeouts), so Steam is the live game metadata source here.
  const data = await getJson(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&cc=us&l=en`);
  const out = [];
  for (const g of (data?.items ?? []).slice(0, 8)) {
    if (!g.name) continue;
    out.push({
      id: `steam-${g.id}`, itemType: "game", title: g.name,
      subtitle: buildSub("Game", g.price?.final ? `$${(g.price.final / 100).toFixed(2)}` : "Steam"),
      artworkUrl: g.tiny_image || g.capsule || "",
      year: null,
    });
  }
  return out;
}

async function searchComicVine(q) {
  const key = env("COMIC_VINE_API_KEY");
  if (!key) return [];
  const data = await getJson(`https://comicvine.gamespot.com/api/search/?api_key=${key}&format=json&query=${encodeURIComponent(q)}&resources=volume&field_list=id,name,start_year,publisher,image,deck&limit=8`, { headers: { "User-Agent": "DailyPromptPremium/1.0" } });
  const out = [];
  for (const r of data?.results ?? []) {
    const cover = r.image?.medium_url ?? r.image?.small_url ?? "";
    if (!cover || cover.includes("blank_thumb") || cover.includes("default_cover")) continue;
    out.push({ id: `comicvine-${r.id}`, itemType: "comic", title: r.name ?? "Unknown", subtitle: buildSub(r.publisher?.name, r.start_year), artworkUrl: cover, year: r.start_year ?? null });
  }
  return out.slice(0, 8);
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

async function searchGoogleMaps(q) {
  const key = env("GOOGLE_MAPS_KEY");
  if (!key) return [];
  const data = await getJson(`https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(q)}&type=restaurant&key=${key}`);
  const out = await Promise.all((data?.results ?? []).slice(0, 8).map(async (r) => {
    const ref = r.photos?.[0]?.photo_reference;
    if (!ref) return null;
    const rating = r.rating ? `★ ${r.rating}` : null;
    return {
      id: `gmaps-${r.place_id}`, itemType: "food", title: r.name ?? "Unknown",
      subtitle: buildSub(r.formatted_address, rating),
      artworkUrl: `${GMAPS_IMG}?maxwidth=500&photoreference=${ref}&key=${key}`,
      year: null,
    };
  }));
  return out.filter(Boolean);
}

async function searchTicketmaster(q) {
  const key = env("TICKETMASTER_API_KEY");
  if (!key) return [];
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const base = "https://app.ticketmaster.com/discovery/v2/events.json";
  const mk = (extra) => `${base}?apikey=${key}&stateCode=GA&segmentName=Music&sort=date,asc&size=12&startDateTime=${encodeURIComponent(now)}${extra}`;
  let events = [];
  const kwRes = await getJson(mk(`&keyword=${encodeURIComponent(q)}`));
  events = kwRes?._embedded?.events ?? [];
  if (events.length === 0) {
    const feedRes = await getJson(mk(""));
    events = feedRes?._embedded?.events ?? [];
  }
  const out = [];
  for (const e of events) {
    const artist = e._embedded?.attractions?.[0]?.name ?? e.name;
    const venue = e._embedded?.venues?.[0];
    const city = venue?.city?.name ? `${venue.city.name}, ${venue.state?.stateCode ?? "GA"}` : null;
    const date = e.dates?.start?.localDate ?? null;
    const img = (e.images ?? []).filter((i) => i.url && i.width >= 300).sort((a, b) => ((b.ratio === "16_9" ? 1000 : 0) + b.width) - ((a.ratio === "16_9" ? 1000 : 0) + a.width))[0];
    if (!img?.url) continue;
    out.push({ id: `tm-${e.id}`, itemType: "concert", title: artist, subtitle: buildSub(`Upcoming · ${date ?? "TBD"}`, venue?.name, city), artworkUrl: img.url, year: date?.slice(0, 4) ?? null });
    if (out.length >= 8) break;
  }
  return out;
}

async function searchSetlistFm(q) {
  const key = env("SETLIST_FM_API_KEY");
  if (!key) return [];
  const data = await getJson(`https://api.setlist.fm/rest/1.0/search/setlists?artistName=${encodeURIComponent(q)}&p=1`, { headers: { "x-api-key": key, Accept: "application/json" } });
  const out = [];
  for (const s of (data?.setlist ?? []).filter((x) => x.sets?.set?.length)) {
    const [dd, mm, yyyy] = s.eventDate.split("-");
    const city = [s.venue.city.name, s.venue.city.state ?? s.venue.city.country.name].filter(Boolean).join(", ");
    const songs = s.sets?.set?.[0]?.song?.slice(0, 3).map((x) => x.name).join(", ") ?? null;
    out.push({ id: `setlist-${s.id}`, itemType: "concert", title: s.artist.name, subtitle: buildSub(`Concert · ${yyyy}-${mm}-${dd}`, s.venue.name, city, songs ? `Played: ${songs}…` : null), artworkUrl: "", year: yyyy ?? null });
    if (out.length >= 8) break;
  }
  return out;
}

async function searchConcerts(q) {
  const [tm, sl] = await Promise.all([searchTicketmaster(q), searchSetlistFm(q)]);
  const seen = new Set();
  const out = [];
  for (const r of [...tm, ...sl]) {
    const k = `${r.title?.toLowerCase()}|${r.year ?? ""}|${r.id}`;
    if (!seen.has(k)) { seen.add(k); out.push(r); }
  }
  return out.slice(0, 12);
}

// category -> the provider tasks that matter for it. "all" hits everything.
const TASKS = {
  tmdb: (query, type) => searchTMDB(query, type),
  deezer: (query) => searchDeezer(query),
  itunesMusic: (query) => searchITunesMusic(query),
  musicbrainz: (query) => searchMusicBrainz(query),
  openlibrary: (query) => searchOpenLibrary(query),
  itunesAudiobooks: (query) => searchITunesAudiobooks(query),
  itunesPodcasts: (query) => searchITunesPodcasts(query),
  rawg: (query) => searchSteam(query),
  comicvine: (query) => searchComicVine(query),
  espn: (query) => searchESPN(query),
  gmaps: (query) => searchGoogleMaps(query),
  concerts: (query) => searchConcerts(query),
};

const TYPE_TO_TASKS = {
  movie: ["tmdb"],
  tv: ["tmdb"],
  music: ["deezer", "itunesMusic", "musicbrainz"],
  book: ["openlibrary"],
  audiobook: ["itunesAudiobooks"],
  comic: ["comicvine"],
  game: ["rawg"],
  sport: ["espn"],
  food: ["gmaps"],
  podcast: ["itunesPodcasts"],
  concert: ["concerts"],
  all: Object.keys(TASKS),
};

// in-memory cache so repeat searches (and the admin bracket search) don't re-hit every API
const cache = new Map();
const CACHE_TTL = 60_000;

export async function searchAll(query, type = "all") {
  const cacheKey = `${type}:${query.toLowerCase()}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.t < CACHE_TTL) return hit.v;

  const which = TYPE_TO_TASKS[type] || TYPE_TO_TASKS.all;
  const results = await Promise.all(which.map((name) => TASKS[name](query, type)));
  const seen = new Set();
  const out = [];
  for (const list of results) {
    for (const r of list) {
      const k = `${r.title?.toLowerCase()}|${r.year ?? ""}|${r.id}`;
      if (!seen.has(k)) { seen.add(k); out.push(r); }
    }
  }
  const final = out.slice(0, 24);
  cache.set(cacheKey, { t: Date.now(), v: final });
  return final;
}

export function tmdbPageUrl(externalId) {
  if (!externalId) return null;
  const m = externalId.match(/^tmdb-(movie|tv)-(\d+)$/);
  if (m) return `https://www.themoviedb.org/${m[1]}/${m[2]}`;
  return null;
}

// TMDB details (overview, genres, year) for the Answer drawer.
export async function tmdbDetails(externalId) {
  const m = externalId?.match(/^tmdb-(movie|tv)-(\d+)$/);
  if (!m) return null;
  const key = env("VITE_TMDB_API_KEY") || env("TMDB_API_KEY");
  if (!key) return null;
  const [, kind, id] = m;
  const d = await getJson(`https://api.themoviedb.org/3/${kind}/${id}?api_key=${key}&language=en-US`);
  if (!d) return null;
  const date = d.release_date ?? d.first_air_date;
  return {
    title: d.title ?? d.name ?? "Unknown",
    year: date ? date.slice(0, 4) : null,
    overview: d.overview ?? null,
    genres: (d.genres ?? []).map((g) => g.name),
    tmdbUrl: `https://www.themoviedb.org/${kind}/${id}`,
  };
}
