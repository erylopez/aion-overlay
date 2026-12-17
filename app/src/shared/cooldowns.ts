/**
 * Skill cooldowns: the skills you track, one floating widget each. The game tells what it set
 * (a cast's cooldown) and what it moved (a reset, a reduction); the app keeps when each tracked
 * skill's charges come back. Skills are the base code (the last four digits, the specialization,
 * dropped): 11110000 is Focused Block.
 */
import names from './skillNames.json' with { type: 'json' }
import type { SoundId } from './sounds.ts'

/** How an available skill stands out: a glow, a pulsing ring, a solid border, one flash, or not. */
export const READY_STYLES = ['glow', 'pulse', 'border', 'flash', 'none'] as const
export type ReadyStyle = (typeof READY_STYLES)[number]

export const COOLDOWN_SIZE = [32, 128] as const
export const MAX_TRACKED = 24
export const MAX_CHARGES = 4

export interface TrackedSkill {
  /** The base code, 8 digits. */
  skill: number
  /** Uses it holds at once, each coming back on its own cooldown (Focused Block: 2). */
  charges: number
  /** The icon's size on screen, in DIPs. */
  size: number
  /** Top-left, screen DIPs; null: stacked along the bottom of the primary display. */
  position: { x: number; y: number } | null
  /** Prompt to use this skill while its buff (KEEP_UP) is about to run out: `warn` seconds before. */
  keepUp?: { warn: number; /** Keeps prompting this many seconds after the buff ended. */ after: number } | null
  /** A sound when a charge comes back (`ready`) or when the keep-up prompt starts (`keep`); none by default. */
  sounds?: { ready: SkillSound | null; keep: SkillSound | null }
}

/** One cue's sound: which (shared/sounds.ts), how loud, and the name of your own mp3 when that is chosen. */
export interface SkillSound {
  id: SoundId
  volume: number
  customName: string | null
}
export const DEFAULT_SKILL_SOUND: SkillSound = { id: 'chime', volume: 0.7, customName: null }
export const DEFAULT_COLORS = { ready: '#3ddc84', keep: '#ff8a1f' } as const

/**
 * Skills whose use keeps one of your buffs up: with it on, the widget says "use now" when the buff
 * is about to end (or just did) and the skill is ready. By base skill code; the buff is the game's
 * `SkillAbnormal` id (as in A2Tools' Cooldowns plugin, selfbuffs.js). Only what was checked is here.
 */
export const KEEP_UP: Record<number, { buff: number; name: string }> = {
  // Gladiator: Ruinous Blow keeps Furor (2 stacks) up.
  11100000: { buff: 111000071, name: 'Furor' },
}
export const KEEP_WARN = [1, 20] as const
export const KEEP_WARN_DEFAULT = 5
/** After the buff ends it can still prompt for this long (seconds): out of combat it stays quiet. */
export const KEEP_AFTER = [0, 30] as const
export const KEEP_AFTER_DEFAULT = 8

/** What one character tracks: stored per character (the key is `characterId`), so each class has its own. */
export interface CharacterCooldowns {
  items: TrackedSkill[]
  /** Skills this character used that had a cooldown, newest first. */
  seen: number[]
}
export const NO_CHARACTER: CharacterCooldowns = { items: [], seen: [] }

/** A class name (the game's, or the engine's alias) to its skills' first two digits. */
export const classPrefixOf = (className: string | null | undefined): number | null => {
  const n = className?.toLowerCase()
  if (!n) return null
  if (n === 'elementalist' || n === 'summoner') return 16
  return SKILL_CLASSES.find((c) => c.name.toLowerCase() === n)?.prefix ?? null
}

/** When each charge in use comes back: epoch ms, soonest first; a skill with none is ready. */
export interface SkillCooldown {
  ends: number[]
  /** The longest cooldown seen for it (the ring's full turn), ms. */
  duration: number
}
export type CooldownState = Record<number, SkillCooldown>

const NAMES = names as Record<string, string>
export const skillName = (skill: number): string => NAMES[String(skill)] ?? `Skill ${skill}`

/** The classes by the first two digits of their skills. */
export const SKILL_CLASSES: { prefix: number; name: string }[] = [
  { prefix: 11, name: 'Gladiator' },
  { prefix: 12, name: 'Templar' },
  { prefix: 13, name: 'Assassin' },
  { prefix: 14, name: 'Ranger' },
  { prefix: 15, name: 'Sorcerer' },
  { prefix: 16, name: 'Spiritmaster' },
  { prefix: 17, name: 'Cleric' },
  { prefix: 18, name: 'Chanter' },
  { prefix: 19, name: 'Brawler' },
]

/** Every named base skill of a class, by name. */
export const skillsOfClass = (prefix: number): { skill: number; name: string }[] =>
  Object.entries(NAMES)
    .filter(([id]) => Math.floor(Number(id) / 1_000_000) === prefix)
    .map(([id, name]) => ({ skill: Number(id), name }))
    .sort((a, b) => a.name.localeCompare(b.name))

/** What is left on a skill at `now`: ms until its next charge, how many are ready. */
export function cooldownOf(state: SkillCooldown | undefined, charges: number, now: number): { left: number; ready: number; total: number } {
  const pending = (state?.ends ?? []).filter((e) => e > now).slice(0, charges)
  return { left: pending.length ? Math.max(0, Math.min(...pending) - now) : 0, ready: Math.max(0, charges - pending.length), total: state?.duration ?? 0 }
}
