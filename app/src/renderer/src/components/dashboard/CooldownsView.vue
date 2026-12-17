<script setup lang="ts">
// Cooldowns: pick the skills to track and each gets a small floating widget over the game (its
// icon, the seconds left, a highlight while it is available), placed where you like. Skills
// come from your own casts: the game says what cooldown it set, and what it moved.
import { computed, ref } from 'vue'
import Button from '@/components/Button.vue'
import SkillSoundPicker from '@/components/SkillSoundPicker.vue'
import SettingRow from '@/components/SettingRow.vue'
import Slider from '@/components/Slider.vue'
import Toggle from '@/components/Toggle.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Section from '@/components/ui/Section.vue'
import SelectBox from '@/components/ui/SelectBox.vue'
import { t } from '@/lib/i18n.ts'
import { skillIcon } from '@/lib/skillIcons.ts'
import { useApp } from '@/stores/app.ts'
import { classPrefixOf, COOLDOWN_SIZE, KEEP_AFTER, KEEP_AFTER_DEFAULT, KEEP_UP, KEEP_WARN, KEEP_WARN_DEFAULT, MAX_CHARGES, MAX_TRACKED, skillName, skillsOfClass, SKILL_CLASSES, type ReadyStyle, type SkillSound, type TrackedSkill } from '@shared/cooldowns.ts'

const store = useApp()
const cfg = computed(() => store.settings.cooldowns)
const set = (patch: Partial<typeof cfg.value>): void => void store.set('cooldowns', { ...cfg.value, ...patch })
/** What the character playing tracks, kept under its own key: another character has its own. */
const mine = computed(() => store.myCooldowns)
const setMine = (patch: Partial<typeof mine.value>): void => {
  const key = store.cooldownKey
  if (key) set({ characters: { ...cfg.value.characters, [key]: { ...mine.value, ...patch } } })
}
const character = computed(() => store.status?.character ?? null)

const STYLES: { id: ReadyStyle; label: string }[] = [
  { id: 'glow', label: 'Glow' },
  { id: 'pulse', label: 'Pulsing glow' },
  { id: 'border', label: 'Border' },
  { id: 'flash', label: 'One flash when it comes back' },
  { id: 'none', label: 'None' },
]

const tracked = computed(() => new Set(mine.value.items.map((i) => i.skill)))
const icon = (skill: number): string | null => {
  const i = skillIcon(skill)
  return i && i !== 'basic' ? i : null
}

function add(skill: number): void {
  if (tracked.value.has(skill) || mine.value.items.length >= MAX_TRACKED) return
  setMine({ items: [...mine.value.items, { skill, charges: cfg.value.learned[skill] ?? 1, size: 56, position: null, keepUp: null }] })
}
const open = ref(new Set<number>())
const toggleOpen = (skill: number): void => {
  const next = new Set(open.value)
  if (!next.delete(skill)) next.add(skill)
  open.value = next
}
function patchSound(skill: number, cue: 'ready' | 'keep', sound: SkillSound | null): void {
  const it = mine.value.items.find((i) => i.skill === skill)
  patch(skill, { sounds: { ready: null, keep: null, ...it?.sounds, [cue]: sound } })
}
function patch(skill: number, p: Partial<TrackedSkill>): void {
  setMine({ items: mine.value.items.map((i) => (i.skill === skill ? { ...i, ...p } : i)) })
}
const remove = (skill: number): void => setMine({ items: mine.value.items.filter((i) => i.skill !== skill) })
const resetPositions = (): void => setMine({ items: mine.value.items.map((i) => ({ ...i, position: null })) })

// ---- picking ----------------------------------------------------------------------------------
/** Used lately (with a cooldown) and not tracked yet. */
const recent = computed(() => mine.value.seen.filter((s) => !tracked.value.has(s)))
/** The class of the character playing: from its record, else from the skills it used or tracks. Unknown: pick one. */
const known = computed<number | null>(() => {
  const key = store.cooldownKey
  const fromRecord = classPrefixOf(key ? store.characters[key]?.className : null)
  if (fromRecord) return fromRecord
  const any = mine.value.items[0]?.skill ?? mine.value.seen[0]
  return any ? Math.floor(any / 1_000_000) : null
})
const picked = ref<number>(11)
const classPrefix = computed(() => known.value ?? picked.value)
const query = ref('')
const browse = computed(() => {
  const q = query.value.trim().toLowerCase()
  return skillsOfClass(classPrefix.value).filter((s) => !tracked.value.has(s.skill) && icon(s.skill) && (!q || s.name.toLowerCase().includes(q)))
})
const classChoices = SKILL_CLASSES.map((c) => ({ id: c.prefix, label: c.name }))
</script>

<template>
  <div>
    <PageHeader
      title="Cooldowns"
      :about="t('Track the skills you choose: each gets its own small widget over the game, with the seconds left and a highlight when it is ready, and you place it wherever you like.')"
    />

    <!-- Nothing can be tracked until the app knows which character is yours (a skill seen is not enough: the settings are the character's, which only a login tells). -->
    <div v-if="!store.cooldownsReady || !character" class="mb-6 flex gap-3 rounded-xl border border-yellow/40 bg-yellow/10 px-4 py-3" role="alert">
      <svg viewBox="0 0 16 16" class="mt-0.5 size-4 shrink-0 text-yellow" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2 1.5 13.5h13zM8 6.5v3.2M8 11.6h.01" /></svg>
      <div class="text-sm leading-snug">
        <template v-if="!character">
          <div class="font-medium text-yellow">{{ t('The app does not know which character you are playing') }}</div>
          <p class="mt-0.5 text-dark">{{ t('Go back to the character selection screen and enter the game with your character again. Using a skill is not enough: only a login tells the app who you are.') }}</p>
          <p class="mt-1 text-xs text-darker">{{ t('Needed once: from then on the app remembers your character, also after it is restarted.') }}</p>
        </template>
        <template v-else>
          <div class="font-medium text-yellow">{{ t('Waiting for a skill of yours') }}</div>
          <p class="mt-0.5 text-dark">{{ t('Use any skill in game: the app learns from it which one of the characters on screen is yours. If nothing changes, enter the game again from the character selection screen.') }}</p>
        </template>
      </div>
    </div>

    <Section title="Widgets">
      <SettingRow label="Cooldown widgets" hint="One floating icon for each skill below. Drag them where you want, any time.">
        <Toggle :model-value="cfg.enabled" @update:model-value="set({ enabled: $event })" />
      </SettingRow>
      <template v-if="cfg.enabled">
        <SettingRow label="When it is available" hint="How a skill that can be used stands out from one on cooldown.">
          <SelectBox size="sm" :model-value="cfg.style" :options="STYLES" @update:model-value="set({ style: $event })" />
        </SettingRow>
        <SettingRow label="Available colour" hint="The colour of the highlight above.">
          <input type="color" class="h-7 w-10 cursor-pointer rounded border border-light bg-transparent" :value="cfg.readyColor" @input="set({ readyColor: ($event.target as HTMLInputElement).value })" />
        </SettingRow>
        <SettingRow label="Keep-up prompt" hint="How the 'use it now' prompt stands out (set per skill, under its options) and its colour.">
          <div class="flex items-center gap-2">
            <SelectBox size="sm" :model-value="cfg.keepStyle" :options="STYLES" @update:model-value="set({ keepStyle: $event })" />
            <input type="color" class="h-7 w-10 cursor-pointer rounded border border-light bg-transparent" :value="cfg.keepColor" @input="set({ keepColor: ($event.target as HTMLInputElement).value })" />
          </div>
        </SettingRow>
        <SettingRow label="Lock the widgets" hint="Clicks go through them to the game, and they can not be dragged. Unlocked, drag any of them with the mouse whenever you want.">
          <Toggle :model-value="cfg.locked" @update:model-value="set({ locked: $event })" />
        </SettingRow>
        <SettingRow label="Tenths of a second" hint="Under 10 seconds the time left shows one decimal.">
          <Toggle :model-value="cfg.tenths" @update:model-value="set({ tenths: $event })" />
        </SettingRow>
      </template>
    </Section>

    <Section title="Tracked skills">
      <template #actions>
        <Button v-if="mine.items.some((i) => i.position)" size="sm" @click="resetPositions">{{ t('Reset positions') }}</Button>
      </template>
      <p v-if="!character" class="py-4 text-sm text-darker">{{ t('Log in with a character: its skills are kept for it alone.') }}</p>
      <p v-else-if="!mine.items.length" class="py-4 text-sm text-darker">{{ t('None yet for {name}: pick skills below.', { name: character }) }}</p>
      <div v-for="it in mine.items" :key="it.skill" class="py-2.5">
      <div class="flex items-center gap-3">
        <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-dark">
          <img v-if="icon(it.skill)" :src="icon(it.skill)!" alt="" draggable="false" class="size-full object-cover" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm font-medium">{{ skillName(it.skill) }}</div>
          <div class="text-[11px] tabular-nums text-darker">{{ it.skill }}</div>
        </div>
        <label class="flex shrink-0 items-center gap-2 text-xs text-darker" :title="t('Uses it holds at once, each back on its own cooldown')">
          {{ t('Charges') }}
          <span class="inline-flex items-center overflow-hidden rounded-md border border-light">
            <button type="button" class="size-7 hover:bg-dark disabled:opacity-40" :disabled="it.charges <= 1" @click="patch(it.skill, { charges: it.charges - 1 })">−</button>
            <span class="w-6 text-center text-sm tabular-nums text-default">{{ it.charges }}</span>
            <button type="button" class="size-7 hover:bg-dark disabled:opacity-40" :disabled="it.charges >= MAX_CHARGES" @click="patch(it.skill, { charges: it.charges + 1 })">+</button>
          </span>
        </label>
        <label class="flex shrink-0 items-center gap-2 text-xs text-darker">
          {{ t('Size') }}
          <Slider :model-value="it.size" :min="COOLDOWN_SIZE[0]" :max="COOLDOWN_SIZE[1]" :step="4" :format="(v: number) => `${v}`" @update:model-value="patch(it.skill, { size: $event })" />
        </label>
        <button type="button" class="flex size-7 shrink-0 items-center justify-center rounded-md text-darker hover:bg-dark hover:text-default" :title="t('Stop tracking')" @click="remove(it.skill)">
          <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m4 4 8 8M12 4l-8 8" /></svg>
        </button>
      </div>
      <button type="button" class="ml-[52px] mt-1 text-xs text-darker hover:text-default" @click="toggleOpen(it.skill)">{{ open.has(it.skill) ? t('Hide options') : t('Options: sounds and prompts') }}</button>
      <div v-if="open.has(it.skill)" class="ml-[52px] mt-2 space-y-3 rounded-lg border border-light bg-dark/40 p-3 text-xs">
        <div>
          <div class="mb-1 text-darker">{{ t('Sound when a charge comes back') }}</div>
          <SkillSoundPicker :skill="it.skill" cue="ready" :sound="it.sounds?.ready ?? null" @change="patchSound(it.skill, 'ready', $event)" />
        </div>
        <template v-if="KEEP_UP[it.skill]">
          <label class="flex items-center gap-2">
            <input type="checkbox" :checked="!!it.keepUp" @change="patch(it.skill, { keepUp: ($event.target as HTMLInputElement).checked ? { warn: KEEP_WARN_DEFAULT, after: KEEP_AFTER_DEFAULT } : null })" />
            <span class="text-default">{{ t('Keep {buff} up', { buff: KEEP_UP[it.skill]!.name }) }}</span>
            <span class="text-darker">{{ t('Prompts to use this skill while {buff} is about to end and the skill is ready.', { buff: KEEP_UP[it.skill]!.name }) }}</span>
          </label>
          <template v-if="it.keepUp">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label class="flex items-center gap-2 text-darker">
                {{ t('Warn this long before it ends') }}
                <Slider :model-value="it.keepUp.warn" :min="KEEP_WARN[0]" :max="KEEP_WARN[1]" :step="1" :format="(v: number) => `${v}s`" @update:model-value="patch(it.skill, { keepUp: { ...it.keepUp!, warn: $event } })" />
              </label>
              <label class="flex items-center gap-2 text-darker" :title="t('Out of combat the buff drops and nothing is wrong: this is how long the prompt stays after it ended.')">
                {{ t('Keep prompting after it ended') }}
                <Slider :model-value="it.keepUp.after" :min="KEEP_AFTER[0]" :max="KEEP_AFTER[1]" :step="1" :format="(v: number) => `${v}s`" @update:model-value="patch(it.skill, { keepUp: { ...it.keepUp!, after: $event } })" />
              </label>
            </div>
            <div>
              <div class="mb-1 text-darker">{{ t('Sound when the prompt starts') }}</div>
              <SkillSoundPicker :skill="it.skill" cue="keep" :sound="it.sounds?.keep ?? null" @change="patchSound(it.skill, 'keep', $event)" />
            </div>
          </template>
        </template>
      </div>
      </div>
    </Section>

    <Section v-if="recent.length" title="Used lately">
      <div class="flex flex-wrap gap-2 py-3">
        <button
          v-for="s in recent"
          :key="s"
          type="button"
          class="flex items-center gap-2 rounded-lg border border-card bg-dark py-1 pl-1 pr-2.5 text-xs hover:border-light"
          @click="add(s)"
        >
          <span class="flex size-7 items-center justify-center overflow-hidden rounded-md bg-card"><img v-if="icon(s)" :src="icon(s)!" alt="" draggable="false" class="size-full object-cover" /></span>
          {{ skillName(s) }}
        </button>
      </div>
    </Section>

    <Section v-if="character" title="Add a skill">
      <div class="flex items-center gap-2 py-3">
        <span v-if="known" class="text-xs font-medium text-darker">{{ SKILL_CLASSES.find((c) => c.prefix === known)?.name }}</span>
        <SelectBox v-else size="sm" :model-value="picked" :options="classChoices" @update:model-value="picked = $event" />
        <input v-model="query" type="search" :placeholder="t('Search')" class="h-7 w-56 rounded-md border border-light bg-default px-2 text-xs outline-none focus:border-accent" />
      </div>
      <div class="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-1.5 overflow-y-auto pb-3">
        <button
          v-for="s in browse"
          :key="s.skill"
          type="button"
          class="flex items-center gap-2 rounded-lg border border-card bg-dark py-1 pl-1 pr-2 text-left text-xs hover:border-light"
          @click="add(s.skill)"
        >
          <span class="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-card"><img :src="icon(s.skill)!" alt="" draggable="false" class="size-full object-cover" /></span>
          <span class="truncate">{{ s.name }}</span>
        </button>
        <p v-if="!browse.length" class="col-span-full py-3 text-sm text-darker">{{ t('No one matches') }}</p>
      </div>
    </Section>
  </div>
</template>
