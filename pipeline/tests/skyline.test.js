import { describe, it, expect, beforeAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseTallestWikitext, validateSkyline } from '../lib/skyline.js'
import { assertSkyline } from '../lib/skyline.js'
import { signedArea } from '../lib/geom.js'
import { buildingTris } from '../lib/tileTris.js'
import { tileKeyFor } from '../lib/tiles.js'
import { WORLD_BBOX } from '../lib/sources.js'
import { project } from '../../shared/project.js'
import { decodeTileMeta } from '../../shared/tileMeta.js'

const file = (p) => fileURLToPath(new URL(p, import.meta.url))
const LIST = JSON.parse(readFileSync(file('../data/skyline.json'), 'utf8')).buildings
const WT = `==Tallest buildings==
{| class="wikitable"
|-
|1
|[[Willis Tower]]
|[[File:x.jpg]]
|{{Coord|41|52|44|N|87|38|8|W|region:US}}
|{{Sort|1451|1,451 (442)}}
|110
|1974
|Office
|-
|15
|[[400 Lake Shore Drive|400 Lake Shore Drive North Tower]]
|[[File:y.jpg]]
|{{Coord|41|53|23.53|N|87|36|53.6|W|region:US}}
|{{Convert|259.1|m|ft|abbr=values|order=flip}}
|73
|2026
|Residential
|-
|8
|[[One Chicago Square|One Chicago East Tower]]
| [[File:z.jpg]]
|{{Coord|41.8960713|-87.6281|type:landmark}}
|{{Convert|296.6|m|ft|abbr=values|order=flip}}
|76
|2022
|Mixed-use
|}
=== Tallest buildings by pinnacle height ===`
describe('skyline', () => {
  it('parses name, coords, metres, floors, year', () => {
    const [w, l] = parseTallestWikitext(WT)
    expect(w).toMatchObject({ rank: 1, name: 'Willis Tower', heightM: 442, floors: 110, year: 1974 })
    expect(w.lat).toBeCloseTo(41.87889, 4); expect(w.lon).toBeCloseTo(-87.63556, 4)
    expect(l).toMatchObject({ rank: 15, name: '400 Lake Shore Drive North Tower', heightM: 259.1, year: 2026 })
  })
  it('parses decimal-degree coordinates', () => {
    const o = parseTallestWikitext(WT)[2]
    expect(o).toMatchObject({ rank: 8, name: 'One Chicago East Tower', heightM: 296.6 })
    expect(o.lat).toBeCloseTo(41.89607, 4); expect(o.lon).toBeCloseTo(-87.6281, 4)
  })
  it('validate reports missing and wrong heights', () => {
    const sky = [{ name: 'A', lat: 41.88203, lon: -87.62784, heightM: 100 }, { name: 'B', lat: 41.9, lon: -87.6, heightM: 50 }]
    const b = [{ centroid: [0, 0], polygons: [{ outer: [[-10, 10], [10, 10], [10, -10], [-10, -10]], holes: [] }], pieces: [{ top: 70 }] }]
    const r = validateSkyline(b, sky, { s: 41.8, w: -87.7, n: 41.95, e: -87.59 })
    expect(r.wrongHeight).toEqual([{ name: 'A', expected: 100, got: 70 }])
    expect(r.missing).toEqual(['B'])
  })
  it('matches a footprint just off the listed point, but not a neighbour further out', () => {
    const sky = [{ name: 'A', lat: 41.88203, lon: -87.62784, heightM: 100 }]
    const at = (x) => [{ polygons: [{ outer: [[x, -10], [x + 20, -10], [x + 20, 10], [x, 10]] }], pieces: [{ top: 100 }] }]
    const box = { s: 41.8, w: -87.7, n: 41.95, e: -87.59 }
    expect(validateSkyline(at(10), sky, box).matches[0]).toMatchObject({ via: 'near' })
    expect(validateSkyline(at(30), sky, box).missing).toEqual(['A'])
  })
  it('skips entries outside the bbox', () => {
    const r = validateSkyline([], [{ name: 'Far', lat: 42.5, lon: -87.6, heightM: 100 }], { s: 41.8, w: -87.7, n: 41.95, e: -87.59 })
    expect(r.missing).toEqual([])
  })
  it('ignores antennas and counts crowns (architectural height), and reports how it matched', () => {
    const sky = [{ name: 'W', lat: 41.88203, lon: -87.62784, heightM: 442 }]
    const box = [[-20, 20], [20, 20], [20, -20], [-20, -20]], mast = [[0, 0], [1, 0], [1, -1], [0, -1]]
    const b = [{ centroid: [0, 0], area: 1600, polygons: [{ outer: box, holes: [] }], pieces: [{ outer: box, top: 442 }, { outer: mast, top: 527 }] }]
    const r = validateSkyline(b, sky, { s: 41.8, w: -87.7, n: 41.95, e: -87.59 })
    expect(r.wrongHeight).toEqual([])
    expect(r.matches[0]).toMatchObject({ name: 'W', via: 'contains' })
    b[0].pieces = [{ outer: box, top: 400 }]; b[0].crownTop = 442
    expect(validateSkyline(b, sky, { s: 41.8, w: -87.7, n: 41.95, e: -87.59 }).wrongHeight).toEqual([])
  })
})

describe('assertSkyline', () => {
  it('passes a clean validation and fails loudly on any missing or wrong-height entry', () => {
    expect(() => assertSkyline({ missing: [], wrongHeight: [] })).not.toThrow()
    expect(() => assertSkyline({ missing: ['Willis Tower'], wrongHeight: [] })).toThrow(/Willis Tower/)
    expect(() => assertSkyline({ missing: [], wrongHeight: [{ name: 'Aon Center', expected: 346, got: 300 }] })).toThrow(/Aon Center.*346.*300/)
  })
})

// The real curated list against the buildings as built (app/public/world, committed).
describe('the curated top 50 against the built world', () => {
  // These two carry antennas, which the list's architectural height leaves out: measure their roof instead.
  const MASTED = ['Willis Tower', '875 North Michigan Avenue']
  let built

  const flat = ([a, b, c]) => Math.abs(a[1] - b[1]) < 0.05 && Math.abs(a[1] - c[1]) < 0.05
  const up = ([a, b, c]) => (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0.01
  const ring = (t) => t.slice(0, 3).map((p) => [p[0], p[2]])

  // The highest roof level covering at least 3 % of the largest one (after architecturalTop's antenna rule).
  const roofTop = (roof) => {
    const levels = new Map()
    for (const t of roof) {
      const y = Math.round(t[0][1])
      levels.set(y, (levels.get(y) ?? 0) + Math.abs(signedArea(ring(t))))
    }
    const largest = Math.max(...levels.values())
    return Math.max(...[...levels].filter(([, area]) => area >= 0.03 * largest).map(([y]) => y))
  }

  beforeAll(async () => {
    const keys = new Set()
    for (const e of LIST) {
      const [x, z] = project(e.lon, e.lat)
      for (const dx of [-60, 0, 60]) for (const dz of [-60, 0, 60]) keys.add(tileKeyFor([x + dx, z + dz]))
    }
    built = []
    for (const key of keys) {
      const glb = file(`../../app/public/world/tiles/${key}.glb`)
      if (!existsSync(glb)) continue
      const meta = decodeTileMeta(JSON.parse(readFileSync(file(`../../app/public/world/tiles/${key}.json`), 'utf8'))).buildings
      for (let i = 0; i < meta.length; i++) {
        const { tris } = await buildingTris(glb, i)
        const roof = tris.filter((t) => up(t) && flat(t))
        if (!roof.length) continue
        const pts = roof.flatMap((t) => t.slice(0, 3))
        built.push({
          id: meta[i].id,
          polygons: roof.map((t) => ({ outer: ring(t) })),
          centroid: [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[2], 0) / pts.length],
          roof, highest: tris.reduce((m, t) => Math.max(m, t[0][1], t[1][1], t[2][1]), 0),
        })
      }
    }
  }, 300000)

  const check = (buildings) => {
    const measured = buildings.map((b) => ({ ...b, pieces: [{ top: b.highest }] }))
    for (const e of LIST.filter((x) => MASTED.includes(x.name))) {
      const hit = validateSkyline(measured, [e], WORLD_BBOX).matches[0]
      if (hit) hit.building.pieces = [{ top: roofTop(hit.building.roof) }]
    }
    return validateSkyline(measured, LIST, WORLD_BBOX)
  }

  it('the list is whole: ranks 1 to 50, every one inside the world (entries outside it are skipped unchecked)', () => {
    expect(LIST.map((e) => e.rank)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1))
    expect(new Set(LIST.map((e) => e.name)).size).toBe(50)
    const { s, w, n, e } = WORLD_BBOX
    expect(LIST.filter((x) => x.lat < s || x.lat > n || x.lon < w || x.lon > e)).toEqual([])
  })

  it('all 50 towers are built at their listed height', () => {
    const sky = check(built)
    expect(sky.matches).toHaveLength(50)
    expect(() => assertSkyline(sky)).not.toThrow()
  })

  it('fails when any one of the 50 is dropped from the built buildings', () => {
    const passed = check(built).matches.filter((m) => {
      const sky = check(built.filter((b) => b.id !== m.building.id))
      return !sky.missing.length && !sky.wrongHeight.length
    })
    expect(passed.map((m) => m.name)).toEqual([])
  }, 120000)
})

// Runs the real build-world.js in a child process. Its own `node:fs` is swapped for one that serves a made-up OSM
// cache (one footprint per listed tower, no heroes) and writes nothing, so no fetched data is needed and the
// committed world is left alone. The fixture stops at the first cache file the build wants after the skyline check.
describe('build-world skyline gate', () => {
  const FS = `
    import * as fs from 'node:fs'
    export const { existsSync, statSync } = fs
    export const writeFileSync = () => {}, rmSync = () => {}, mkdirSync = () => {}, copyFileSync = () => {}
    export const readdirSync = () => ['osm-allbuildings-0.json']
    export const readFileSync = (path, enc) => {
      if (path.endsWith('osm-allbuildings-0.json')) return JSON.stringify({ data: { elements: JSON.parse(process.env.TOWERS) } })
      if (path.endsWith('heroes.json')) return '{"heroes":[]}'
      if (path.endsWith('rooftops.json')) return '{"clubs":[]}'
      if (path.includes('/cache/')) throw new Error('fixture ends here')
      return fs.readFileSync(path, enc)
    }`
  const url = (src) => `data:text/javascript,${encodeURIComponent(src)}`
  // the landmark registry check runs first and wants every hero; the fixture has none
  const REGISTRY = `
    export * from ${JSON.stringify(new URL('../lib/landmarkRuntime.js', import.meta.url).href)}
    export const validateLandmarkRegistry = () => {}`
  const SWAPS = { 'node:fs': url(FS), '../lib/landmarkRuntime.js': url(REGISTRY) }
  const HOOKS = `
    const swaps = ${JSON.stringify(SWAPS)}
    export const resolve = (spec, ctx, next) => swaps[spec] && ctx.parentURL?.endsWith('/build/build-world.js')
      ? { url: swaps[spec], shortCircuit: true }
      : next(spec, ctx)`
  const REGISTER = `import { register } from 'node:module'; register(${JSON.stringify(url(HOOKS))})`

  const tower = (e, i) => ({
    type: 'way', id: i + 1, tags: { building: 'yes', height: String(e.heightM) },
    geometry: [[-1, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => ({ lat: e.lat + a * 0.0001, lon: e.lon + b * 0.0001 })),
  })
  const build = (towers) => spawnSync(process.execPath, ['--import', url(REGISTER), file('../build/build-world.js')], {
    env: { ...process.env, TOWERS: JSON.stringify(towers.map(tower)) }, encoding: 'utf8', timeout: 60000,
  })

  it('gets past the check with all 50 towers', () => {
    const r = build(LIST)
    expect(r.stdout).toContain('skyline: missing 0, wrong height 0')
    expect(r.stderr).not.toContain('skyline validation failed')
  }, 90000)

  it('exits non-zero, naming the tower, when one is missing', () => {
    const r = build(LIST.filter((e) => e.name !== 'Willis Tower'))
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('skyline validation failed')
    expect(r.stderr).toContain('missing: Willis Tower')
  }, 90000)
})
