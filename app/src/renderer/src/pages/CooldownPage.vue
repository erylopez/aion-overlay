<script setup lang="ts">
// One tracked skill's widget (a window of its own, placed where you like): its icon, dimmed while
// it is on cooldown with the seconds left over it, and a highlight (set in Cooldowns) while it is
// available. A skill with charges shows how many are ready. Dragged while the dashboard is up.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { skillIcon } from '@/lib/skillIcons.ts'
import { windowDrag } from '@/lib/windowDrag.ts'
import { useApp } from '@/stores/app.ts'
import { cooldownOf, skillName } from '@shared/cooldowns.ts'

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

// "flash": once, as it comes back.
const flashing = ref(false)
let flashTimer: ReturnType<typeof setTimeout> | null = null
watch(usable, (now_, was) => {
  if (!now_ || was) return
  flashing.value = true
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flashing.value = false), 1200)
})

const highlight = computed(() => {
  const style = cfg.value.style
  if (!usable.value || style === 'none') return ''
  if (style === 'flash') return flashing.value ? 'cd-flash' : ''
  return `cd-${style}`
})

const drag = windowDrag({ move: 'cooldown:moveTo', end: 'cooldown:dragEnd', key: props.skill })
</script>

<template>
  <div v-if="item" class="select-none" :style="{ padding: '14px', cursor: cfg.locked ? 'default' : 'grab' }" :title="skillName(skill)" @pointerdown="drag.onPointerDown" @pointerup="drag.onPointerUp">
    <div :class="['relative overflow-hidden rounded-lg border border-black/60 bg-darker', highlight]" :style="{ width: `${size}px`, height: `${size}px` }">
      <img v-if="icon" :src="icon" alt="" draggable="false" :class="['size-full object-cover transition-[filter] duration-200', !usable && 'brightness-50 grayscale']" />
      <span v-else class="flex size-full items-center justify-center bg-dark px-1 text-center text-[10px] font-semibold leading-tight text-dark">{{ skillName(skill) }}</span>
      <!-- The part of the cooldown still to go, sweeping away clockwise. -->
      <div v-if="counting" class="absolute inset-0" :style="{ background: `conic-gradient(rgba(0, 0, 0, 0.62) ${fraction * 360}deg, transparent 0)` }" />
      <span
        v-if="counting"
        class="absolute inset-0 flex items-center justify-center font-bold tabular-nums text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.9)]"
        :style="{ fontSize: `${Math.round(size * 0.36)}px` }"
      >{{ text(cd.left) }}</span>
      <span
        v-if="charges > 1"
        class="absolute bottom-0 right-0 rounded-tl-md bg-black/75 px-1 text-[11px] font-bold leading-4 tabular-nums"
        :class="cd.ready ? 'text-[#3ddc84]' : 'text-white/70'"
      >{{ cd.ready }}</span>
    </div>
  </div>
</template>

<style scoped>
.cd-glow {
  border-color: #3ddc84;
  box-shadow: 0 0 10px 2px rgba(61, 220, 132, 0.85), 0 0 22px 4px rgba(61, 220, 132, 0.45);
}
.cd-border {
  border: 3px solid #3ddc84;
}
.cd-pulse {
  border-color: #3ddc84;
  animation: cd-pulse 1.3s ease-in-out infinite;
}
.cd-flash {
  border-color: #3ddc84;
  animation: cd-flash 1.2s ease-out;
}
@keyframes cd-pulse {
  0%, 100% { box-shadow: 0 0 4px 1px rgba(61, 220, 132, 0.55); }
  50% { box-shadow: 0 0 14px 4px rgba(61, 220, 132, 0.95); }
}
@keyframes cd-flash {
  0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.95); filter: brightness(2.2); }
  100% { box-shadow: 0 0 20px 8px rgba(61, 220, 132, 0); filter: brightness(1); }
}
@media (prefers-reduced-motion: reduce) {
  .cd-pulse, .cd-flash { animation: none; box-shadow: 0 0 8px 2px rgba(61, 220, 132, 0.8); }
}
</style>
