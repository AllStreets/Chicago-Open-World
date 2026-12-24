// Team lights end to end: the real driver (TeamLights.jsx) writing the façade uniforms frame by frame, the I key in the
// HUD, and the ⌘K "Preview <team> lights" row. The pure rules are covered in teamLights.test.js.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'

const frame = vi.hoisted(() => ({ current: null }))
vi.mock('@react-three/fiber', async (importOriginal) => ({ ...(await importOriginal()), useFrame: (fn) => { frame.current = fn } }))

import TeamLights from '../TeamLights.jsx'
import Hud from '../../hud/Hud.jsx'
import CommandPalette from '../../hud/CommandPalette.jsx'
import { facadeUniforms } from '../../world/materials/facadeMaterial.js'
import { hexLinear } from '../../world/materials/stylePalette.js'
import { useSports } from '../sportsStore.js'
import { useTeamLights } from '../teamLightsStore.js'
import { useStore } from '../../state/store.js'
import { TEAM_LIGHT, ROTATE_MS, PREVIEW_MS, STORAGE_KEY } from '../teamLights.js'
import { chicagoToUtc } from '../chicagoTime.js'
import { TEAMS } from '../../../../shared/teams.js'

const NIGHT = chicagoToUtc('2026-10-05', 23)
const TWO_AM = chicagoToUtc('2026-10-06', 2)

const win = (key) => {
  const t = TEAMS.find((x) => x.key === key)
  return { id: key, teams: [key], results: { [key]: 'W' }, sport: t.sport, league: t.league, start: new Date(chicagoToUtc('2026-10-05', 18)).toISOString(), venue: t.home, simulated: false }
}
// advance the clock and the render loop together, a tenth of a second per frame
const run = (ms) => act(() => { for (let t = 0; t < ms; t += 100) { vi.advanceTimersByTime(100); frame.current(null, 0.1) } })
const showing = () => useTeamLights.getState().lit?.team ?? null
const fade = () => facadeUniforms.uTeamFade.value
const expectColours = (key) => {
  const [a, b] = TEAM_LIGHT[key]
  expect(facadeUniforms.uTeamA.value.toArray()).toEqual(hexLinear(a))
  expect(facadeUniforms.uTeamB.value.toArray()).toEqual(hexLinear(b))
}
const pressI = (target = window, extra = {}) => act(() => { fireEvent.keyDown(target, { code: 'KeyI', key: 'i', ...extra }) })

const start = (nowMs, games, ui = null) => {
  vi.setSystemTime(nowMs)
  useSports.setState({ games, source: 'LIVE' })
  render(<><TeamLights />{ui}</>)
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  useStore.setState(useStore.getInitialState())
  useSports.setState(useSports.getInitialState())
  useTeamLights.setState({ ...useTeamLights.getInitialState(), on: true })
  facadeUniforms.uNight.value = 1
  facadeUniforms.uTeamFade.value = 0
})
afterEach(() => { vi.useRealTimers(); facadeUniforms.uNight.value = 0 })

describe('a win night on the skyline', () => {
  it('stays lit up to 2 a.m. Chicago time, then fades out', () => {
    start(TWO_AM - 10000, [win('cubs')])
    run(9000) // 1:59:59
    expect(showing()).toBe('cubs')
    expectColours('cubs')
    expect(fade()).toBeGreaterThan(0.9)
    run(20000) // the schedule is rescanned every 15 s, so the switch-off can trail 2:00 by that much
    expect(showing()).toBeNull()
    expect(fade()).toBe(0)
  })

  it('two winners swap every 12 s and come back round', () => {
    expect(ROTATE_MS).toBe(12000)
    start(NIGHT, [win('bulls'), win('cubs')]) // NIGHT sits on a 12 s boundary
    run(11900)
    expect(showing()).toBe('cubs')
    expectColours('cubs')
    run(600) // past 12 s
    expect(showing()).toBe('bulls')
    run(3000) // through dark and back up
    expectColours('bulls')
    expect(fade()).toBeGreaterThan(0.9)
    run(12000)
    expect(showing()).toBe('cubs')
  })
})

describe('the I key', () => {
  it('turns a win night off and on again, and remembers the choice', () => {
    start(NIGHT, [win('cubs')], <Hud />)
    run(3000)
    expect(fade()).toBeGreaterThan(0.9)

    pressI()
    expect(useTeamLights.getState().on).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('off')
    expect(useStore.getState().toast.text).toMatch(/Team lights off/)
    run(3000)
    expect(showing()).toBeNull()
    expect(fade()).toBe(0)

    pressI()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('on')
    expect(useStore.getState().toast.text).toMatch(/Team lights on/)
    run(3000)
    expect(showing()).toBe('cubs')
    expect(fade()).toBeGreaterThan(0.9)
  })

  it('ignores a held key, a chord and typing', () => {
    start(NIGHT, [], <><Hud /><input aria-label="notes" /></>)
    pressI(window, { repeat: true })
    pressI(window, { metaKey: true })
    pressI(window, { ctrlKey: true })
    pressI(screen.getByRole('textbox', { name: 'notes' }))
    expect(useTeamLights.getState().on).toBe(true)
  })
})

describe('⌘K Preview … lights', () => {
  const preview = (name) => {
    act(() => useStore.getState().setPaletteOpen(true))
    const input = screen.getByRole('combobox')
    act(() => { fireEvent.change(input, { target: { value: `Preview ${name} lights` } }) })
    act(() => { fireEvent.keyDown(input, { key: 'Enter' }) })
  }

  it('shows the team for a minute, then returns to the real winner', () => {
    expect(PREVIEW_MS).toBe(60000)
    start(NIGHT, [win('cubs')], <CommandPalette />)
    preview('Bears')
    run(3000)
    expect(useTeamLights.getState().lit).toMatchObject({ team: 'bears', why: 'preview' })
    expectColours('bears')
    run(56000) // 59 s
    expect(showing()).toBe('bears')
    run(4000)
    expect(useTeamLights.getState().preview).toBeNull()
    expect(useTeamLights.getState().lit).toMatchObject({ team: 'cubs', why: 'win' })
    expectColours('cubs')
  })

  it('works with the switch off and in daylight, then goes dark again', () => {
    useTeamLights.setState({ on: false })
    facadeUniforms.uNight.value = 0
    start(NIGHT, [], <CommandPalette />)
    preview('Sky')
    run(3000)
    expect(showing()).toBe('sky')
    expect(fade()).toBeGreaterThan(0) // faint by day, but there
    run(60000)
    expect(showing()).toBeNull()
    expect(fade()).toBe(0)
    expect(useTeamLights.getState().on).toBe(false)
  })
})
