// Skill cooldowns (shared/cooldowns.ts): the engine tells what you cast with a cooldown (`skillCast`,
// the server's own figure, reductions included) and what the server moved (`cooldowns`: a reset or
// a reduction). For each skill you track, this keeps when its charges in use come back, and the
// widgets (one window per skill, see windows.ts) draw from that.
import { broadcast } from './broadcast.ts'
import { cooldownConfig, cooldownItems, updateCooldowns } from './cooldownConfig.ts'
import { settings } from './settings.ts'
import { tracker } from './tracker.ts'
import { syncCooldowns } from './windows.ts'
import type { CooldownState } from '../shared/cooldowns.ts'

const state: CooldownState = {}

const tracked = (skill: number): { charges: number } | undefined => cooldownItems().find((i) => i.skill === skill)

/** The engine's clock is this machine's; a stamp far from it is not trusted. */
const stamp = (ev: Record<string, unknown>): number => {
  const ts = ev['ts']
  return typeof ts === 'number' && Math.abs(ts - Date.now()) < 5_000 ? ts : Date.now()
}

function changed(): void {
  broadcast('cooldowns:changed', state)
}

/** A skill used: you learn it (for the picker), and a tracked one takes a charge. */
function cast(skill: number, ms: number, at: number): void {
  if (!cooldownConfig().seen.includes(skill)) updateCooldowns((now) => ({ ...now, seen: [skill, ...now.seen].slice(0, 60) }))
  const item = tracked(skill)
  if (!item) return
  const now = at
  const entry = state[skill] ?? { ends: [], duration: 0 }
  const ends = entry.ends.filter((e) => e > now)
  ends.push(now + ms)
  ends.sort((a, b) => a - b)
  // More in use than it holds (a charge the game did not tell us came back): the oldest is back.
  while (ends.length > item.charges) ends.shift()
  state[skill] = { ends, duration: Math.max(entry.duration, ms) }
  changed()
}

/** The server moved a running cooldown: the soonest charge in use is set to what it says. */
function moved(list: [number, number][], at: number): void {
  let any = false
  for (const [skill, left] of list) {
    const item = tracked(skill)
    if (!item) continue
    const entry = state[skill] ?? { ends: [], duration: 0 }
    const ends = entry.ends.filter((e) => e > at)
    if (left === 0) ends.shift()
    else if (ends.length) ends[0] = at + left
    else ends.push(at + left)
    ends.sort((a, b) => a - b)
    state[skill] = { ends, duration: Math.max(entry.duration, left) }
    any = true
  }
  if (any) changed()
}

export const cooldownStore = {
  all: (): CooldownState => state,
}

export function startCooldowns(): void {
  tracker.onEvent('skillCast', (ev) => {
    const skill = ev['skill']
    const ms = ev['ms']
    if (typeof skill === 'number' && typeof ms === 'number' && ms > 0) cast(skill, ms, stamp(ev))
  })
  tracker.onEvent('cooldowns', (ev) => {
    const list = (Array.isArray(ev['list']) ? ev['list'] : []).filter((e): e is [number, number] => Array.isArray(e) && typeof e[0] === 'number' && typeof e[1] === 'number')
    if (list.length) moved(list, stamp(ev))
  })
  // A skill no longer tracked is forgotten; a new character starts with none in use.
  // Another character: its own skills, none in use yet, its own widgets (the status follows this event).
  tracker.onEvent('character', () => {
    for (const k of Object.keys(state)) delete state[Number(k)]
    changed()
    setTimeout(syncCooldowns, 100)
  })
  settings.onChanged((_, key) => {
    if (key !== 'cooldowns') return
    for (const k of Object.keys(state)) if (!tracked(Number(k))) delete state[Number(k)]
  })
}
