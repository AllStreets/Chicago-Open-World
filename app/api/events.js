// app/api/events.js — GET /api/events: Chicago's live, ticketed events for the VISIT lens. A CDN-cached proxy of CHI
// ATLAS's /api/events (Ticketmaster Discovery behind CHI's own key — no ticketing key lives on this project). Each
// show's many sessions fold into one entry with its next date and how many more there are; every venue gets a place
// (CHI's coordinates when it sends them, else the venue table in shared/eventVenues.js). CHI answers its own made-up
// list when Ticketmaster fails; those rows have no ticket link and are dropped, so this never shows simulated events.
// On a total failure: 503, never cached, and the panel says live events are unavailable.
import { findVenue } from '../../shared/eventVenues.js'

export const EVENTS_SOURCE = process.env.CHI_EVENTS_URL || 'https://chi-nine-zeta.vercel.app/api/events?size=200'
// the CDN keeps an answer 15 min (Vercel-CDN-Cache-Control); browsers must always ask again (a bare `public` let
// some browsers hold an old list indefinitely)
export const CACHE = { ok: 'public, max-age=0, must-revalidate', cdn: 'public, s-maxage=900, stale-while-revalidate=3600', fail: 'no-store' }
const TYPES = new Set(['music', 'sports', 'arts', 'comedy', 'family', 'film', 'festival', 'other'])
const JSON_TYPE = 'application/json; charset=utf-8'

const num = (v) => { const n = typeof v === 'string' ? parseFloat(v) : v; return Number.isFinite(n) ? n : null }

// One CHI row → our shape, or null for a row that isn't a real, dated, ticketed event.
export function cleanEvent(e) {
  if (!e?.name || !e?.url || !e?.date) return null
  const t = Date.parse(e.date)
  if (!Number.isFinite(t)) return null
  let lat = num(e.lat), lon = num(e.lon)
  if (lat == null || lon == null) { const v = findVenue(e.venue); if (v) { lat = v.lat; lon = v.lon } }
  const price = typeof e.price === 'string' && e.price !== 'See site' ? e.price.replace(/^\$(\d+)–\1$/, '$$$1') : null // "$23–23" → "$23"
  return {
    id: String(e.id), name: String(e.name).trim(), type: TYPES.has(e.type) ? e.type : 'other', genre: e.genre || null,
    venue: e.venue || null, address: e.address || null, date: new Date(t).toISOString(), allDay: !/T\d/.test(e.date),
    price, url: e.url, image: e.image || null, lat, lon,
  }
}

// Fold a show's sessions together: same name at the same venue → the earliest, with the rest as `more` dates.
export function foldEvents(rows, nowMs = Date.now()) {
  const byKey = new Map()
  for (const e of rows) {
    if (!e || Date.parse(e.date) < nowMs - 3 * 3600_000) continue // keep tonight's shows that started a little while ago
    const k = `${e.name.toLowerCase()}|${(e.venue ?? '').toLowerCase()}`
    const g = byKey.get(k)
    if (!g) byKey.set(k, { ...e, dates: [e.date] })
    else { g.dates.push(e.date); if (e.date < g.date) Object.assign(g, { ...e, dates: g.dates }) }
  }
  return [...byKey.values()].map((g) => ({ ...g, dates: [...new Set(g.dates)].sort().slice(0, 40) })).sort((a, b) => a.date.localeCompare(b.date))
}

export async function buildEvents({ fetchImpl = globalThis.fetch, nowMs = Date.now(), url = EVENTS_SOURCE, timeoutMs = 9000 } = {}) {
  const fail = (error) => ({ status: 503, headers: { 'Content-Type': JSON_TYPE, 'Cache-Control': CACHE.fail }, body: { error } })
  let list
  try {
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json', 'User-Agent': 'chicago-open-world (events proxy)' } })
    if (!r.ok) return fail(`CHI ATLAS ${r.status}`)
    list = await r.json()
  } catch {
    return fail('CHI ATLAS unreachable')
  }
  const events = foldEvents((Array.isArray(list) ? list : list?.events ?? []).map(cleanEvent), nowMs)
  if (!events.length) return fail('no live events') // CHI served its fallback list: say so rather than show it
  return {
    status: 200,
    headers: { 'Content-Type': JSON_TYPE, 'Cache-Control': CACHE.ok, 'Vercel-CDN-Cache-Control': CACHE.cdn },
    body: { version: 1, generatedAt: new Date(nowMs).toISOString(), source: 'ticketmaster-via-chi-atlas', events },
  }
}

// Node (req, res) handler: Vercel's Node runtime in production, the Vite dev middleware locally (vite.config.js).
export default async function handler(req, res) {
  let r
  try {
    r = await buildEvents()
  } catch {
    r = { status: 503, headers: { 'Content-Type': JSON_TYPE, 'Cache-Control': CACHE.fail }, body: { error: 'events proxy failed' } }
  }
  res.statusCode = r.status
  for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v)
  res.end(JSON.stringify(r.body))
}
