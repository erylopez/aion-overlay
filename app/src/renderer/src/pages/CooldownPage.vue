<script setup lang="ts">
// One tracked skill's widget (a window of its own, placed where you like): its icon, dimmed while
// it is on cooldown with the seconds left over it, and a highlight (set in Cooldowns) while it is
// available. A skill with charges shows how many are ready. Dragged while the dashboard is up.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { playSound } from '@/lib/sound.ts'
import { skillIcon } from '@/lib/skillIcons.ts'
import { windowDrag } from '@/lib/windowDrag.ts'
import { useApp } from '@/stores/app.ts'
import { cooldownOf, KEEP_UP, skillName } from '@shared/cooldowns.ts'

const props = defineProps<{ skill: number }>()
const store = useApp()
const cfg = computed(() => store.settings.cooldowns)
const item = computed(() => store.myCooldowns.items.find((i) => i.skill === props.skill) ?? null)
const size = computed(() => item.value?.size ?? 56)
const charges = computed(() => item.value?.charges ?? 1)

const now = ref(Date.now())
const ticker = setInterval(() => (now.value = Date.now()), 100)
onBeforeUnmount(() => clearInterval(ticker))

const cd = computed(() => cooldownOf(store.cooldowns[props.skill], charges.value, now.value))
/** On cooldown: every charge is in use. With charges left it is still usable (and still counts down the next). */
const usable = computed(() => cd.value.ready > 0)
const counting = computed(() => cd.value.left > 0)
const icon = computed(() => {
  const i = skillIcon(props.skill)
  return i && i !== 'basic' ? i : null
})
/** The part of the next charge's cooldown still to go, 0..1. */
const fraction = computed(() => (cd.value.total > 0 ? Math.min(1, cd.value.left / cd.value.total) : counting.value ? 1 : 0))

function text(ms: number): string {
  const s = ms / 1000
  // Minutes and hours count down whole, as the game's skill bar does: 1m from 60 s to 119 s (rounding up showed 2m for a minute and a bit).
  if (s >= 3600) return `${Math.floor(s / 3600)}h`
  if (s >= 60) return `${Math.floor(s / 60)}m`
  if (s >= 10 || !cfg.value.tenths) return String(Math.ceil(s))
  return s.toFixed(1)
}

// "flash": once, as it comes back (or as the keep-up prompt starts).
const flashing = ref(false)
let flashTimer: ReturnType<typeof setTimeout> | null = null
function flash(): void {
  flashing.value = true
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flashing.value = false), 1200)
}
watch(usable, (now_, was) => {
  if (now_ && !was) flash()
})

// "Keep the buff up" (Cooldowns): the skill is ready and its buff is about to end, or just ended.
const keep = computed(() => (item.value?.keepUp ? KEEP_UP[props.skill] ?? null : null))
let buffSeenAt = 0
const refresh = computed(() => {
  const k = keep.value
  if (!k || !usable.value) return false
  const b = store.buffs.find((x) => x.id === k.buff)
  if (b) {
    buffSeenAt = now.value
    return b.endsAt !== null && b.endsAt - now.value <= (item.value?.keepUp?.warn ?? 5) * 1000
  }
  return buffSeenAt > 0 && now.value - buffSeenAt <= (item.value?.keepUp?.after ?? 8) * 1000
})
watch(refresh, (on) => {
  if (!on) return
  if (cfg.value.keepStyle === 'flash') flash()
  cue('keep')
})
// A charge came back: the sound of its own, when one is chosen.
watch(
  () => cd.value.ready,
  (n, was) => {
    if (n > was) cue('ready')
  },
)
function cue(which: 'ready' | 'keep'): void {
  const s = item.value?.sounds?.[which]
  if (s) void playSound(`cd-${props.skill}-${which}`, s.id, s.volume)
}

/** The prompt wins over the plain "available" highlight; each has its own style and colour. */
const mode = computed<'keep' | 'ready' | null>(() => (refresh.value ? 'keep' : usable.value ? 'ready' : null))
const tint = computed(() => (mode.value === 'keep' ? cfg.value.keepColor : cfg.value.readyColor))
const highlight = computed(() => {
  const style = mode.value === 'keep' ? cfg.value.keepStyle : cfg.value.style
  if (!mode.value || style === 'none') return ''
  if (style === 'flash') return flashing.value ? 'cd-flash' : ''
  return `cd-${style}`
})

const drag = windowDrag({ move: 'cooldown:moveTo', end: 'cooldown:dragEnd', key: props.skill })
</script>

<template>
  <div v-if="item" class="select-none" :style="{ padding: '14px', cursor: cfg.locked ? 'default' : 'grab' }" :title="skillName(skill)" @pointerdown="drag.onPointerDown" @pointerup="drag.onPointerUp">
    <div :class="['relative overflow-hidden rounded-lg border border-black/60 bg-darker', highlight]" :style="{ width: `${size}px`, height: `${size}px`, '--c': tint }">
      <img v-if="icon" :src="icon" alt="" draggable="false" :class="['size-full object-cover transition-[filter] duration-200', !usable && 'brightness-50 grayscale']" />
      <span v-else class="flex size-full items-center justify-center bg-dark px-1 text-center text-[10px] font-semibold leading-tight text-dark">{{ skillName(skill) }}</span>
      <!-- The part of the cooldown still to go, sweeping away clockwise. -->
      <div v-if="counting" class="absolute inset-0" :style="{ background: `conic-gradient(rgba(0, 0, 0, 0.62) ${fraction * 360}deg, transparent 0)` }" />
      <span
        v-if="counting"
        class="absolute inset-0 flex items-center justify-center font-bold tabular-nums text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.9)]"
        :style="{ fontSize: `${Math.round(size * 0.36)}px` }"
      >{{ text(cd.left) }}</span>
      <span v-if="refresh" class="absolute inset-x-0 top-0 text-center text-[10px] font-extrabold uppercase leading-4 text-black" :style="{ background: cfg.keepColor }">{{ keep?.name }}</span>
      <span
        v-if="charges > 1"
        class="absolute bottom-0 right-0 rounded-tl-md bg-black/75 px-1 text-[11px] font-bold leading-4 tabular-nums"
        :class="cd.ready ? 'text-[#3ddc84]' : 'text-white/70'"
      >{{ cd.ready }}</span>
    </div>
  </div>
</template>

<style scoped>
/* --c is the highlight's colour (Cooldowns: the available colour, or the keep-up prompt's). */
.cd-glow {
  border-color: var(--c);
  box-shadow: 0 0 10px 2px color-mix(in srgb, var(--c) 85%, transparent), 0 0 22px 4px color-mix(in srgb, var(--c) 45%, transparent);
}
.cd-border {
  border: 3px solid var(--c);
}
.cd-pulse {
  border-color: var(--c);
  animation: cd-pulse 1.3s ease-in-out infinite;
}
.cd-flash {
  border-color: var(--c);
  animation: cd-flash 1.2s ease-out;
}
@keyframes cd-pulse {
  0%, 100% { box-shadow: 0 0 4px 1px color-mix(in srgb, var(--c) 55%, transparent); }
  50% { box-shadow: 0 0 14px 4px color-mix(in srgb, var(--c) 95%, transparent); }
}
@keyframes cd-flash {
  0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.95); filter: brightness(2.2); }
  100% { box-shadow: 0 0 20px 8px color-mix(in srgb, var(--c) 0%, transparent); filter: brightness(1); }
}
@media (prefers-reduced-motion: reduce) {
  .cd-pulse, .cd-flash { animation: none; box-shadow: 0 0 8px 2px color-mix(in srgb, var(--c) 80%, transparent); }
}
</style>
