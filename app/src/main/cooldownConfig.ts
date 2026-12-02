// What the character playing tracks (shared/cooldowns.ts): kept per character in the settings, so
// the widgets swap when you change characters.
import { settings } from './settings.ts'
import { tracker } from './tracker.ts'
import { characterId } from '../shared/characters.ts'
import { NO_CHARACTER, type CharacterCooldowns, type TrackedSkill } from '../shared/cooldowns.ts'

/** The character playing, as its settings key; null until it is known. */
export function cooldownKey(): string | null {
  const s = tracker.status()
  return s.character && s.server ? characterId(s.server, s.character) : null
}

export const cooldownConfig = (): CharacterCooldowns => {
  const key = cooldownKey()
  return (key && settings.get('cooldowns').characters[key]) || NO_CHARACTER
}
export const cooldownItems = (): TrackedSkill[] => cooldownConfig().items

/** Change what the character playing tracks; nothing with no character known. */
export function updateCooldowns(change: (now: CharacterCooldowns) => CharacterCooldowns): void {
  const key = cooldownKey()
  if (!key) return
  const cfg = settings.get('cooldowns')
  settings.set('cooldowns', { ...cfg, characters: { ...cfg.characters, [key]: change(cooldownConfig()) } })
}
