// app/src/services/__tests__/liveEvents.test.js — the /api/events proxy of CHI ATLAS (fetch mocked: no test calls CHI
// or Ticketmaster), the venue table, and the client store, grouping and search.
import { describe, it, expect, beforeEach } from 'vitest'
import { buildEvents, cleanEvent, foldEvents } from '../../../api/events.js'
import { findVenue } from '../../../../shared/eventVenues.js'
import { useLiveEvents, loadLiveEvents, _resetLiveEvents, dayBucket, filterEvents, eventSpot, inMap } from '../liveEvents.js'
import { useStore } from '../../state/store.js'

const NOW = Date.parse('2026-12-04T00:00:00Z') // Thu 6 pm in Chicago
const row = (o) => ({ id: 'a', name: 'Show', date: '2026-12-04T03:00:00Z', venue: 'Metro', type: 'music', price: '$23–23', url: 'https://t/a', ...o })
const json = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => body })

describe('/api/events', () => {
  it('drops CHI’s made-up fallback rows (no ticket link) and answers 503 rather than show them', async () => {
    const r = await buildEvents({ fetchImpl: json([{ id: '1', name: 'Live Jazz at Green Mill', date: '2026-12-05T02:00:00Z', venue: 'Green Mill', type: 'music', price: '$10 cover' }]), nowMs: NOW })
    expect(r.status).toBe(503)
    expect(r.headers['Cache-Control']).toBe('no-store')
  })
  it('folds a show’s sessions into one entry with all its dates, sorted by the next one', async () => {
    const rows = [row({ id: 'b2', name: 'Balloon', venue: 'The Fields Studios', date: '2026-12-04T18:15:00Z' }), row({ id: 'b1', name: 'Balloon', venue: 'The Fields Studios', date: '2026-12-04T18:00:00Z' }), row()]
    const r = await buildEvents({ fetchImpl: json(rows), nowMs: NOW })
    expect(r.status).toBe(200)
    expect(r.headers['Vercel-CDN-Cache-Control']).toMatch(/s-maxage=900/)
    expect(r.headers['Cache-Control']).toMatch(/max-age=0/)
    expect(r.body.events.map((e) => e.id)).toEqual(['a', 'b1'])
    expect(r.body.events[1].dates).toEqual(['2026-12-04T18:00:00.000Z', '2026-12-04T18:15:00.000Z'])
  })
  it('places a venue from CHI’s coordinates, else the venue table; tidies a one-price range', () => {
    expect(cleanEvent(row({ lat: '41.9', lon: '-87.65' }))).toMatchObject({ lat: 41.9, lon: -87.65, price: '$23' })
    expect(cleanEvent(row({ venue: 'Metro Chicago' }))).toMatchObject({ lat: 41.9497, lon: -87.6588 })
    expect(cleanEvent(row({ venue: 'Somewhere Unknown', price: 'See site' }))).toMatchObject({ lat: null, lon: null, price: null })
  })
  it('answers 503 when CHI is down', async () => {
    expect((await buildEvents({ fetchImpl: json(null, false), nowMs: NOW })).status).toBe(503)
    expect((await buildEvents({ fetchImpl: async () => { throw new Error('x') }, nowMs: NOW })).status).toBe(503)
  })
  it('keeps a show that started within three hours, drops older ones', () => {
    const out = foldEvents([cleanEvent(row({ id: 'old', date: '2026-12-03T20:00:00Z' })), cleanEvent(row({ id: 'now', name: 'Now', date: '2026-12-03T22:30:00Z' }))], NOW)
    expect(out.map((e) => e.id)).toEqual(['now'])
  })
})

describe('venue table', () => {
  it('matches loosely by name, never on a short fragment', () => {
    expect(findVenue('Zanies Comedy Club - Chicago')?.name).toBe('Zanies Comedy Club')
    expect(findVenue('The Chicago Theatre')?.name).toBe('The Chicago Theatre')
    expect(findVenue('USG Arena at Blackhawks Ice Center')?.name).toBe('Fifth Third Arena')
    expect(findVenue('The Park')).toBeNull()
    expect(findVenue('')).toBeNull()
  })
})

describe('client events', () => {
  beforeEach(() => _resetLiveEvents())
  it('loads, marks the feed live, and keeps the list when a refresh fails', async () => {
    const events = [{ id: 'a', name: 'Show', date: '2026-12-04T03:00:00.000Z', type: 'music', venue: 'Metro', lat: 41.9497, lon: -87.6588 }]
    await loadLiveEvents({ fetchImpl: json({ events }) })
    expect(useLiveEvents.getState()).toMatchObject({ status: 'live', events })
    expect(useStore.getState().feeds.events).toBe('LIVE')
    await loadLiveEvents({ fetchImpl: json(null, false), force: true })
    expect(useLiveEvents.getState()).toMatchObject({ status: 'live', events })
  })
  it('says offline (never simulates) when nothing loads', async () => {
    await loadLiveEvents({ fetchImpl: json(null, false) })
    expect(useLiveEvents.getState()).toMatchObject({ status: 'offline', events: [] })
  })
  it('groups by Chicago day and searches names, venues and categories', () => {
    expect(dayBucket('2026-12-04T03:00:00Z', NOW)).toBe('today') // 9 pm tonight
    expect(dayBucket('2026-12-04T18:00:00Z', NOW)).toBe('tomorrow')
    expect(dayBucket('2026-12-08T18:00:00Z', NOW)).toBe('week')
    expect(dayBucket('2026-12-20T18:00:00Z', NOW)).toBe('later')
    const ev = [{ name: 'Krampusnacht', venue: 'Empty Bottle', type: 'music' }, { name: 'Bulls v Knicks', venue: 'United Center', type: 'sports' }]
    expect(filterEvents(ev, { query: 'bottle' }).map((e) => e.name)).toEqual(['Krampusnacht'])
    expect(filterEvents(ev, { query: 'sports' }).map((e) => e.name)).toEqual(['Bulls v Knicks'])
    expect(filterEvents(ev, { type: 'music' }).map((e) => e.name)).toEqual(['Krampusnacht'])
  })
  it('puts in-map venues on the ground plane and nothing else', () => {
    expect(inMap({ lat: 41.8807, lon: -87.6742 })).toBe(true)
    expect(eventSpot({ lat: 41.8807, lon: -87.6742 })).toMatchObject({ x: expect.any(Number), z: expect.any(Number) })
    expect(eventSpot({ lat: 41.9696, lon: -87.6585 })).toBeNull() // the Aragon, north of the map
    expect(eventSpot({ lat: null, lon: null })).toBeNull()
  })
})
