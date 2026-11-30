// Turns Readwise Books (+ Reader) API responses into the JSON payload the page renders.
// Default time zone; override with the TIMEZONE var in wrangler.toml.
export const TZ = "Asia/Shanghai";
const API = "https://readwise.io/books/api/v1";
const READER_LIST = "https://readwise.io/api/v3/list/";

export function ymd(d, tz = TZ) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function shortTitle(t) {
  if (!t) return "未命名";
  let s = t.split(/[（(【\[]/)[0].split(/[：:]/)[0].trim();
  return s || t.trim();
}
function cleanAuthor(a) {
  if (!a || a === "Unknown") return "";
  return a.replace(/,?\s*ePUBw\.COM/gi, "").trim();
}
function normTitle(t) {
  return (t || "").trim();
}
function normAuthor(a) {
  return (a || "").toLowerCase().replace(/[\s,，·•.\-_.．、&/／]/g, "");
}
function authorOverlap(a, b) {
  a = normAuthor(a); b = normAuthor(b);
  if (!a || !b) return false;
  return a.includes(b) || b.includes(a);
}

export function makeApi(token, fetchImpl = fetch) {
  const api = async function api(path, params = {}, maxPages = 5) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
    let url = `${API}${path}${qs.toString() ? "?" + qs : ""}`;
    let out = null;
    for (let i = 0; i < maxPages && url; i++) {
      const r = await fetchImpl(url, { headers: { Authorization: `Token ${token}`, Accept: "application/json" } });
      if (!r.ok) throw new Error(`Readwise ${path} -> HTTP ${r.status}`);
      const j = await r.json();
      if (!out) out = j; else out.results = out.results.concat(j.results || []);
      url = j.next || null;
    }
    return out;
  };
  api.token = token;
  api.fetch = fetchImpl;
  return api;
}

// Covers for uploaded EPUBs live on the Reader document (image_url), not on Books product.
async function listReaderDocs(api, category) {
  const fetchImpl = api.fetch || fetch;
  const out = [];
  let cursor = null;
  for (let i = 0; i < 25; i++) {
    const u = new URL(READER_LIST);
    u.searchParams.set("category", category);
    u.searchParams.set("withHtmlContent", "false");
    if (cursor) u.searchParams.set("pageCursor", cursor);
    const r = await fetchImpl(u, { headers: { Authorization: `Token ${api.token}`, Accept: "application/json" } });
    if (!r.ok) throw new Error(`Reader list ${category} -> HTTP ${r.status}`);
    const j = await r.json();
    out.push(...(j.results || []));
    cursor = j.nextPageCursor;
    if (!cursor) break;
  }
  return out;
}

export async function loadCoverIndex(api) {
  if (!api?.token) return [];
  const docs = [];
  for (const category of ["epub", "pdf"]) {
    try {
      docs.push(...await listReaderDocs(api, category));
    } catch (e) {
      console.warn("cover index", category, e);
    }
  }
  return docs
    .filter(d => d && d.image_url)
    .map(d => ({
      title: normTitle(d.title),
      author: d.author || "",
      created: d.created_at || d.saved_at || null,
      image_url: d.image_url,
    }));
}

export function assignCovers(books, index) {
  const map = new Map();
  const used = new Set();
  for (const book of books) {
    const title = normTitle(book?.title || book?.product?.title);
    const exact = title && index.find(d => !used.has(d.image_url) && d.title === title);
    if (exact) { used.add(exact.image_url); map.set(book.id, exact.image_url); }
    else if (book?.product?.cover_url) map.set(book.id, book.product.cover_url);
  }
  for (const book of books) {
    if (map.has(book.id)) continue;
    const created = Date.parse(book?.created || "");
    if (!created) continue;
    let best = null, bestDt = 20 * 60 * 1000;
    for (const d of index) {
      if (used.has(d.image_url) || !d.created) continue;
      if (!authorOverlap(book.author, d.author)) continue;
      const dt = Math.abs(Date.parse(d.created) - created);
      if (dt < bestDt) { best = d; bestDt = dt; }
    }
    if (best) { used.add(best.image_url); map.set(book.id, best.image_url); }
  }
  return map;
}

export async function latestLibraryHighlight(api, libraryBooks, coverIndex = [], coverMap = new Map()) {
  // Books API has no highlights list. Walk the classic v2 highlights feed (newest
  // first) and keep the first highlight whose parent title matches a book already
  // in the Readwise Books library. Category=books alone is not enough (manual
  // imports and non-library files can also be "books"). Skip EPUB table-of-contents
  // markers (.h1 / epub-toc-), which are not reading notes.
  const titles = new Map();
  for (const b of libraryBooks) {
    if (!b || b.is_private || b.status === "deleted") continue;
    for (const t of [normTitle(b.title), normTitle(b.product && b.product.title)]) {
      if (t && !titles.has(t)) titles.set(t, b);
    }
  }
  if (!titles.size || !api?.token) return null;

  const fetchImpl = api.fetch || fetch;
  const headers = { Authorization: `Token ${api.token}`, Accept: "application/json" };
  const tocNote = /^\.h\d$/i;
  const bookCache = new Map();
  const getBook = async id => {
    if (bookCache.has(id)) return bookCache.get(id);
    const r = await fetchImpl(`https://readwise.io/api/v2/books/${id}/`, { headers });
    const b = r.ok ? await r.json() : null;
    bookCache.set(id, b);
    return b;
  };

  let url = "https://readwise.io/api/v2/highlights/?page_size=50";
  for (let i = 0; i < 10 && url; i++) {
    const r = await fetchImpl(url, { headers });
    if (!r.ok) throw new Error(`highlights -> HTTP ${r.status}`);
    const j = await r.json();
    for (const h of j.results || []) {
      const text = (h.text || "").trim();
      if (!text || !h.book_id) continue;
      const note = (h.note || "").trim();
      const hurl = h.url || "";
      if (tocNote.test(note) || hurl.startsWith("epub-toc-")) continue;
      const parent = await getBook(h.book_id);
      const pt = normTitle(parent && parent.title);
      const lib = pt && titles.get(pt);
      if (!lib) continue;
      const prod = lib.product || {};
      let cover = coverMap.get(lib.id) || prod.cover_url || null;
      if (!cover) {
        const hit = coverIndex.find(d => d.title === normTitle(lib.title) || d.title === pt);
        if (hit) cover = hit.image_url;
      }
      const userNote = note && !note.startsWith(".") ? note : null;
      return {
        text,
        note: userNote,
        highlighted_at: h.highlighted_at || h.created_at || null,
        title: shortTitle(lib.title || prod.title || parent.title),
        full_title: (lib.title || prod.title || parent.title || "").trim(),
        author: cleanAuthor(lib.author || prod.author || parent.author),
        cover,
        url: prod.store_url || null,
      };
    }
    url = j.next || null;
  }
  return null;
}

export async function buildPayload(api, { now = new Date(), tz = TZ } = {}) {
  const today = ymd(now, tz);
  const year = Number(today.slice(0, 4));
  const month = today.slice(0, 7);
  const since = new Date(now.getTime() - 400 * 864e5).toISOString();

  const [reading, finished, sessions, days, summary, coverIndex, library] = await Promise.all([
    api("/books", { status: "currently_reading", is_private: false, limit: 200 }, 2),
    api("/books", { status: "finished", is_private: false, order: "-finished_reading_at", limit: 100 }, 1),
    api("/sessions", { started_after: since, limit: 1000 }, 3),
    api("/stats/sessions-by-day", { from: `${year}-01-01`, to: today }, 1),
    api("/stats/summary", { period: "year", year }, 1),
    loadCoverIndex(api).catch(() => []),
    api("/books", { is_private: false, limit: 1000 }, 5).catch(() => ({ results: [] })),
  ]);

  const books = new Map();
  for (const b of [...(reading.results || []), ...(finished.results || [])]) if (!b.is_private) books.set(b.id, b);

  // Titles for books seen in this month's day totals but not on those shelves
  const monthDays = (days.results || []).filter(d => d.date.startsWith(month));
  const missing = [...new Set(monthDays.flatMap(d => d.book_ids || []))].filter(id => !books.has(id));
  const extra = new Map();
  if (missing.length) {
    const r = await api("/books", { ids: missing.slice(0, 100), is_private: false, limit: 100 }, 1);
    for (const b of r.results || []) if (!b.is_private) extra.set(b.id, b);
  }

  // Per-book session aggregates
  const agg = new Map();
  for (const s of sessions.results || []) {
    if (s.is_deleted) continue;
    const a = agg.get(s.book_id) || { first: null, last: null };
    const st = s.started_at, en = s.ended_at || s.started_at;
    if (!a.first || st < a.first) a.first = st;
    if (!a.last || en > a.last) a.last = en;
    agg.set(s.book_id, a);
  }

  const covers = assignCovers([...books.values()], coverIndex);
  const libraryBooks = (library && library.results) || [];
  const latest_note = await latestLibraryHighlight(api, libraryBooks, coverIndex, covers).catch(() => null);
  const card = b => {
    const a = agg.get(b.id) || {};
    const started = [b.started_reading_at, a.first].filter(Boolean).sort()[0] || null;
    const p = b.product || {};
    return {
      id: b.id,
      title: shortTitle(b.title || p.title),
      full_title: (b.title || p.title || "").trim(),
      author: cleanAuthor(b.author || p.author),
      status: b.status,
      progress: b.status === "finished" ? 1 : (typeof b.progress === "number" ? Math.max(0, Math.min(1, b.progress)) : null),
      started_at: started,
      finished_at: b.finished_reading_at || null,
      last_read_at: a.last || null,
      cover: covers.get(b.id) || null,
      url: p.store_url || null,
      activity: [a.last, b.finished_reading_at, started].filter(Boolean).sort().pop() || b.status_changed_at || b.updated || null,
    };
  };

  const all = [...books.values()].map(card);
  const current = all.filter(b => b.status === "currently_reading")
    .sort((x, y) => String(y.last_read_at || y.activity || "").localeCompare(String(x.last_read_at || x.activity || "")));
  const recent = [...all].sort((x, y) => String(y.activity || "").localeCompare(String(x.activity || ""))).slice(0, 5);

  const titleOf = id => {
    const b = books.get(id) || extra.get(id);
    return b ? shortTitle(b.title) : null;
  };
  const daysOut = monthDays.map(d => ({
    date: d.date,
    seconds: d.total_time_seconds || 0,
    sessions: d.session_count || 0,
    books: (d.book_ids || []).map(titleOf).filter(Boolean),
  }));

  // Streaks over this year
  let longest = 0, run = 0, prev = null;
  const readDates = (days.results || []).filter(d => d.total_time_seconds > 0).map(d => d.date).sort();
  for (const d of readDates) {
    const gap = prev ? Math.round((Date.parse(d) - Date.parse(prev)) / 864e5) : null;
    run = gap === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let curStreak = 0;
  {
    const set = new Set(readDates);
    let t = Date.parse(today);
    if (!set.has(today)) t -= 864e5; // today not read yet doesn't break the streak
    while (set.has(new Date(t).toISOString().slice(0, 10))) { curStreak++; t -= 864e5; }
  }

  const strip = ({ activity, ...rest }) => rest;
  return {
    version: 1,
    generated_at: now.toISOString(),
    timezone: tz,
    today,
    month,
    year,
    current: current[0] ? strip(current[0]) : null,
    current_others: current.slice(1, 4).map(b => ({ title: b.title, progress: b.progress })),
    current_count: current.length,
    month_days: daysOut,
    month_total_seconds: daysOut.reduce((s, d) => s + d.seconds, 0),
    month_reading_days: daysOut.filter(d => d.seconds > 0).length,
    recent: recent.map(strip),
    latest_note,
    year_stats: {
      books_started: summary.books_started || 0,
      books_finished: summary.books_finished || 0,
      total_seconds: summary.total_time_seconds || 0,
      reading_days: summary.reading_days || 0,
      sessions: summary.session_count || 0,
      longest_streak: longest,
      current_streak: curStreak,
      goal: summary.target_books_read ?? null,
    },
  };
}
