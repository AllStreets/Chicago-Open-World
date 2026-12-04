// app/src/services/liveEvents.js — Chicago's live ticketed events (Ticketmaster via CHI ATLAS, through our cached
// /api/events). Loaded when the VISIT lens first opens and refreshed every 15 minutes while it stays open; nothing is
// ever simulated — offline, the list says so. Also holds which event's card is open.
import { create } from 'zustand'
import { project } from '../../../shared/project.js'
import { useStore } from '../state/store.js'

export const REFRESH_MS = 15 * 60_000
export const MAP_BBOX = { s: 41.826, w: -87.695, n: 41.952, e: -87.595 } // the world's ground, as livePlaces uses
export const inMap = (e) => e.lat != null && e.lon != null && e.lat >= MAP_BBOX.s && e.lat <= MAP_BBOX.n && e.lon >= MAP_BBOX.w && e.lon <= MAP_BBOX.e

export const EVENT_TYPES = {
  music: { label: 'Music', color: '#b48cff' }, sports: { label: 'Sports', color: '#ff9f43' }, arts: { label: 'Arts', color: '#ff6b9a' },
  comedy: { label: 'Comedy', color: '#ffd43b' }, family: { label: 'Family', color: '#51cf66' }, film: { label: 'Film', color: '#4dabf7' },
  festival: { label: 'Festival', color: '#ff8787' }, other: { label: 'Other', color: '#94a3b8' },
}

// world position for an event in the map (x, z on the ground plane); null outside it
export function eventSpot(e) {
  if (!inMap(e)) return null
  const [x, z] = project(e.lon, e.lat)
  return { x, z }
}

export const useLiveEvents = create((set) => ({
  status: 'idle', // idle | loading | live | offline
  events: [],
  at: 0,
  open: null, // the event whose card is showing
  set: (p) => set(p),
  openEvent: (e) => set({ open: e }),
  closeEvent: () => set((s) => (s.open ? { open: null } : {})),
}))

let inflight = null
export async function loadLiveEvents({ fetchImpl = globalThis.fetch, force = false } = {}) {
  const st = useLiveEvents.getState()
  if (inflight) return inflight
  if (!force && st.status === 'live' && Date.now() - st.at < REFRESH_MS) return st.events
  if (st.status !== 'live') st.set({ status: 'loading' })
  inflight = (async () => {
    try {
      const r = await fetchImpl('/api/events', { cache: 'no-cache', headers: { accept: 'application/json' } })
      const j = r?.ok ? await r.json() : null
      const events = Array.isArray(j?.events) ? j.events : null
      if (!events?.length) throw new Error('no events')
      useLiveEvents.getState().set({ status: 'live', events, at: Date.now() })
      useStore.getState().setFeed?.('events', 'LIVE')
      return events
    } catch {
      // keep a list we already have (a refresh failing shouldn't empty the panel)
      if (useLiveEvents.getState().status !== 'live') useLiveEvents.getState().set({ status: 'offline' })
      return useLiveEvents.getState().events
    } finally {
      inflight = null
    }
  })()
  return inflight
}

// ── grouping and search, for the panel ─────────────────────────────────────────────────────────────────────────
const CT = 'America/Chicago'
const dayKey = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: CT }) // YYYY-MM-DD in Chicago
export function dayBucket(iso, nowMs = Date.now()) {
  const d = dayKey(Date.parse(iso)), today = dayKey(nowMs), tomorrow = dayKey(nowMs + 86400000)
  if (d <= today) return 'today'
  if (d === tomorrow) return 'tomorrow'
  if (Date.parse(iso) - nowMs < 7 * 86400000) return 'week'
  return 'later'
}
export const BUCKETS = [['today', 'Today & tonight'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['later', 'Later']]

export function filterEvents(events, { query = '', type = 'all' } = {}) {
  const q = query.trim().toLowerCase()
  return events.filter((e) => (type === 'all' || e.type === type) && (!q || [e.name, e.venue, e.genre, EVENT_TYPES[e.type]?.label].some((s) => s?.toLowerCase().includes(q))))
}

export function fmtTime(iso, allDay) {
  if (allDay) return 'All day'
  return new Date(iso).toLocaleTimeString('en-US', { timeZone: CT, hour: 'numeric', minute: '2-digit' })
}
export function fmtDay(iso, opts = { weekday: 'short', month: 'short', day: 'numeric' }) {
  return new Date(iso).toLocaleDateString('en-US', { timeZone: CT, ...opts })
}
export const _resetLiveEvents = () => { inflight = null; useLiveEvents.setState({ status: 'idle', events: [], at: 0, open: null }) }
