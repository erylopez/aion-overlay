// Skill cooldowns (shared/cooldowns.ts): the engine tells what you cast with a cooldown (`skillCast`,
// the server's own figure, reductions included) and what the server moved (`cooldowns`: a reset or
// a reduction). For each skill you track, this keeps when its charges in use come back, and the
// widgets (one window per skill, see windows.ts) draw from that.
import { broadcast } from './broadcast.ts'
import { cooldownConfig, cooldownItems, updateCooldowns } from './cooldownConfig.ts'
import { settings } from './settings.ts'
import { tracker } from './tracker.ts'
import { syncCooldowns } from './windows.ts'
import { type CooldownState } from '../shared/cooldowns.ts'

const state: CooldownState = {}
const lastCharge: Record<number, number> = {}

const tracked = (skill: number): { charges: number } | undefined => cooldownItems().find((i) => i.skill === skill)

/** The engine's clock is this machine's; a stamp far from it is not trusted. */
const stamp = (ev: Record<string, unknown>): number => {
  const ts = ev['ts']
  return typeof ts === 'number' && Math.abs(ts - Date.now()) < 5_000 ? ts : Date.now()
}

function changed(): void {
  broadcast('cooldowns:changed', state)
}

/**
 * A skill with charges used: its cast says where the recharge stands. The first use starts one
 * (`started`, `ms` its length); a use while one runs says how much of it is left. Charges come
 * back one after another, each a full recharge after the last.
 */
function chargeCast(skill: number, started: boolean, ms: number, at: number): void {
  learn(skill)
  const item = tracked(skill)
  const entry = state[skill] ?? { ends: [], duration: 0 }
  // Only a skill with charges sends this, so it holds at least two; one used again while a recharge
  // runs, as many as are in use at once. Learned for the skill, and a tracked one is raised to it.
  // One use told twice must not count twice: a second report this close is the same use.
  if (at - (lastCharge[skill] ?? 0) < 400) return
  lastCharge[skill] = at
  // A charge skill holds at least two. More is not guessed from uses in flight (a use told twice
  // or a missed recharge would raise it for good): set it by hand for the rare skill with more.
  const need = 2
  const cfg = settings.get('cooldowns')
  if ((cfg.learned[skill] ?? 0) < need) settings.set('cooldowns', { ...cfg, learned: { ...cfg.learned, [skill]: need } })
  if (item && item.charges < need) {
    updateCooldowns((now) => ({ ...now, items: now.items.map((i) => (i.skill === skill ? { ...i, charges: need } : i)) }))
  }
  if (!item) return
  const duration = started ? ms : Math.max(entry.duration, ms)
  const ends = entry.ends.filter((e) => e > at)
  if (started || !ends.length) {
    // A recharge begins with this use (or one is running that we did not see begin).
    ends.splice(0, ends.length, at + ms)
  } else {
    // This use takes another charge: the running recharge is as told, the next follows it.
    ends[0] = at + ms
    ends.push(ends[ends.length - 1]! + duration)
  }
  while (ends.length > Math.max(item.charges, need)) ends.pop()
  state[skill] = { ends, duration }
  changed()
}

function learn(skill: number): void {
  if (!cooldownConfig().seen.includes(skill)) updateCooldowns((now) => ({ ...now, seen: [skill, ...now.seen].slice(0, 60) }))
}

/** A skill used: you learn it (for the picker), and a tracked one takes a charge. */
function cast(skill: number, ms: number, at: number): void {
  learn(skill)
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

/** The app knows which character is yours: from a login (the game says who), or a skill you used. */
let ready = false
function setReady(on: boolean): void {
  if (ready === on) return
  ready = on
  broadcast('cooldowns:ready', ready)
}

export const cooldownStore = {
  all: (): CooldownState => state,
  ready: (): boolean => ready,
}

export function startCooldowns(): void {
  tracker.onEvent('skillSelf', () => setReady(true))
  tracker.onEvent('skillCast', (ev) => {
    setReady(true)
    const skill = ev['skill']
    const ms = ev['ms']
    const charge = ev['charge'] as { started?: unknown; ms?: unknown } | null | undefined
    if (typeof skill !== 'number') return
    if (charge && typeof charge.started === 'boolean' && typeof charge.ms === 'number') chargeCast(skill, charge.started, charge.ms, stamp(ev))
    else if (typeof ms === 'number' && ms > 0) cast(skill, ms, stamp(ev))
  })
  tracker.onEvent('cooldowns', (ev) => {
    const list = (Array.isArray(ev['list']) ? ev['list'] : []).filter((e): e is [number, number] => Array.isArray(e) && typeof e[0] === 'number' && typeof e[1] === 'number')
    if (list.length) moved(list, stamp(ev))
  })
  // A skill no longer tracked is forgotten; a new character starts with none in use.
  // Another character: its own skills, none in use yet, its own widgets (the status follows this event).
  tracker.onEvent('character', () => {
    setReady(true)
    for (const k of Object.keys(state)) delete state[Number(k)]
    changed()
    setTimeout(syncCooldowns, 100)
  })
  settings.onChanged((_, key) => {
    if (key !== 'cooldowns') return
    for (const k of Object.keys(state)) if (!tracked(Number(k))) delete state[Number(k)]
  })
}
