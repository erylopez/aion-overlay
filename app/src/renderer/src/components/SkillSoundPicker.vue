<script setup lang="ts">
// A tracked skill's cue sound (Cooldowns): none by default, else one of ours or your own mp3 (copied
// into the data folder by main/sounds.ts as `cd-<skill>-<cue>`), how loud, and Test.
import { computed, ref } from 'vue'
import Button from '@/components/Button.vue'
import Slider from '@/components/Slider.vue'
import SelectBox from '@/components/ui/SelectBox.vue'
import { bridge } from '@/lib/bridge.ts'
import { t } from '@/lib/i18n.ts'
import { playSound } from '@/lib/sound.ts'
import { DEFAULT_SKILL_SOUND, type SkillSound } from '@shared/cooldowns.ts'
import { SOUNDS, type CooldownSoundSlot, type SoundId } from '@shared/sounds.ts'

const props = defineProps<{ skill: number; cue: 'ready' | 'keep'; sound: SkillSound | null }>()
const emit = defineEmits<{ change: [SkillSound | null] }>()
const slot = computed(() => `cd-${props.skill}-${props.cue}` as CooldownSoundSlot)
const note = ref<string | null>(null)

const options = computed(() => [
  { id: 'none', label: t('No sound') },
  ...SOUNDS.map((s) => ({ id: s.id, label: s.id === 'custom' && props.sound?.customName ? t('Your own: {name}', { name: props.sound.customName }) : s.label })),
])
const current = computed(() => props.sound?.id ?? 'none')

async function pick(): Promise<void> {
  const result = await bridge().invoke('sounds:pickCustom', slot.value)
  if (!result) return
  note.value = result.ok ? null : `Not taken: ${result.error}.`
  // Main saved it on the skill: play it once, as Test would.
  if (result.ok) await playSound(slot.value, 'custom', props.sound?.volume ?? DEFAULT_SKILL_SOUND.volume, true)
}
function choose(next: string): void {
  note.value = null
  if (next === 'none') return emit('change', null)
  if (next === 'custom' && !props.sound?.customName) return void pick()
  emit('change', { ...DEFAULT_SKILL_SOUND, ...props.sound, id: next as SoundId })
}
async function test(): Promise<void> {
  const s = props.sound
  if (!s) return
  note.value = (await playSound(slot.value, s.id, s.volume, true)) ? null : t('It could not be played: choose your mp3 again.')
}
const pct = (v: number): string => `${Math.round(v * 100)}%`
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <SelectBox size="sm" :model-value="current" :options="options" @update:model-value="choose" />
    <template v-if="sound">
      <Button size="sm" @click="test">{{ t('Test') }}</Button>
      <Button size="sm" @click="pick">{{ sound.customName ? t('Change mp3…') : t('Add mp3…') }}</Button>
      <Slider :model-value="sound.volume" :min="0" :max="1" :step="0.05" :format="pct" @update:model-value="emit('change', { ...sound, volume: $event })" />
    </template>
    <span v-if="note" class="text-[11px] text-darker">{{ note }}</span>
  </div>
</template>
