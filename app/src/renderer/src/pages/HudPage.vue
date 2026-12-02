<script setup lang="ts">
// The in-game overlay. Click-through, and exactly as big as what it shows: it measures itself and
// main sizes the window to fit (an empty HUD is a hidden window). In edit mode it takes the mouse
// so it can be dragged; Escape or Done ends that.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HUD_PINNED_ROWS } from '@shared/settings.ts'
import CubeIcon from '@/components/CubeIcon.vue'
import GenusPill from '@/components/GenusPill.vue'
import LevelBadge from '@/components/LevelBadge.vue'
import LevelBar from '@/components/LevelBar.vue'
import PetIcon from '@/components/PetIcon.vue'
import Sparkline from '@/components/Sparkline.vue'
import { bridge } from '@/lib/bridge.ts'
import { t } from '@/lib/i18n.ts'
import { playSound } from '@/lib/sound.ts'
import { cubeBearings, meters } from '@/lib/cubes.ts'
import { displayName, GENUS_LABEL, petInfo } from '@/lib/petDb.ts'
import { nearbyPets, useSpawns, type NearbyPet } from '@/lib/spawns.ts'
import { windowDrag } from '@/lib/windowDrag.ts'
import { useApp } from '@/stores/app.ts'
import { formatKina } from '@shared/kina.ts'
import { formatAmount } from '@shared/earnings.ts'
import { blankPet, isLargeCube, nextLevelSouls, type Pet } from '@shared/tracker.ts'

const store = useApp()
const root = ref<HTMLElement | null>(null)
const hud = computed(() => store.settings.hud)

const spawns = useSpawns()
/** How many of each pet's soul monsters are around you (nearby mode). */
const near = computed(
  () =>
    new Map<number, NearbyPet>(
      (spawns.value ? nearbyPets(store.nearby, spawns.value) : []).filter((n) => !store.hiddenPet(n.pet)).map((n) => [n.pet, n]),
    ),
)
/** In nearby mode a row is named by the monsters around you, not the pet whose souls they drop. */
const monsterLabel = (pet: number): string =>
  (near.value.get(pet)?.monsters ?? []).map((m) => `${m.name}${m.count > 1 ? ` ×${m.count}` : ''}`).join(', ')

/** Top section: the pets whose soul monsters are around you (a pet with no souls yet included). */
const nearRows = computed<Pet[]>(() => {
  if (!hud.value.nearby) return []
  const known = new Map(store.pets.map((p) => [p.id, p]))
  return [...near.value.keys()]
    .slice(0, hud.value.nearbyCount)
    .map((id) => known.get(id) ?? blankPet(id))
})

/**
 * Middle section: this fight's pets, or the pinned ones. A pet the Nearby section shows already is
 * left out (it was listed twice), and the next one takes its row.
 */
const pinnedRows = computed<Pet[]>(() => {
  const shown = new Set(nearRows.value.map((p) => p.id))
  return hud.value.pinned.map((id) => store.pets.find((p) => p.id === id)).filter((p): p is Pet => !!p && !shown.has(p.id))
})
const rows = computed<Pet[]>(() => {
  const shown = new Set(nearRows.value.map((p) => p.id))
  return hud.value.mode === 'pinned'
    ? pinnedRows.value.slice(0, HUD_PINNED_ROWS)
    : store.recentPets.filter((p) => !shown.has(p.id)).slice(0, hud.value.recentCount)
})
/** Pinned pets past the HUD's rows: counted under them. */
const morePinned = computed(() => (hud.value.mode === 'pinned' ? pinnedRows.value.length - rows.value.length : 0))
const toasts = computed(() => (hud.value.toasts ? store.toasts : []))
/** The count towards the next level, against what it needs: 0/5 at Lv0, 5/25 at Lv1, 9/75 at Lv2. */
const progressText = (pet: Pet): string => {
  const need = nextLevelSouls(pet)
  return need === null ? 'max' : `${pet.souls}/${need}`
}
/** "Fera crystal": a maxed pet's drop is its genus's crystal. */
const crystalLabel = (pet: number): string => {
  const genus = petInfo(pet)?.genus
  return genus ? t('{genus} crystal', { genus: GENUS_LABEL[genus] }) : t('crystal')
}
/** Kina per hour at the top right, once there is a rate. */
const kinaText = computed(() => {
  if (!hud.value.kina) return null
  if (store.kinaRate !== null) return `${formatKina(store.kinaRate)} Kina/h`
  // Kina is coming in, but under a minute of it: no rate yet.
  return store.kina.earned ? t('Kina/h measuring…') : null
})
/** Abyss Points per hour beside it, once there is a rate. */
const abyssText = computed(() => {
  if (!hud.value.abyss) return null
  if (store.abyssRate !== null) return `${formatAmount(store.abyssRate)} AP/h`
  return store.abyss.earned ? t('AP/h measuring…') : null
})
/** The Hidden Cubes in view, nearest first, with how far and which way. */
const cubeRows = computed(() => (hud.value.cubes ? cubeBearings(store.cubes, store.nearby.position) : []))
// A cube coming into view plays its sound (Settings → HUD), once per cube.
const chimed = new Set<number>()
watch(
  () => store.cubes,
  (list) => {
    const fresh = list.filter((c) => !chimed.has(c.id))
    for (const c of fresh) chimed.add(c.id)
    if (fresh.length && store.ready && hud.value.cubes && hud.value.cubeSound) void playSound('cube', hud.value.cubeSoundId, hud.value.cubeVolume)
  },
)
// "spawned 3 min ago", kept current.
const clock = ref(Date.now())
const clockTimer = setInterval(() => (clock.value = Date.now()), 5000)
function since(at: number): string {
  const min = Math.floor((clock.value - at) / 60_000)
  return min < 1 ? t('just now') : min < 60 ? t('{n} min ago', { n: min }) : t('{n} h ago', { n: Math.floor(min / 60) })
}

/** Between fights (idle timeout): nothing to show, so the HUD hides; pinned pets included. A cube in view shows all the same. */
const resting = computed(() => !!hud.value.idleHideSeconds && !store.fighting)
const empty = computed(
  () =>
    cubeRows.value.length === 0 &&
    (resting.value || (nearRows.value.length === 0 && rows.value.length === 0 && toasts.value.length === 0)),
)

const drag = windowDrag({ move: 'hud:moveTo', end: 'hud:dragEnd' })
const done = (): void => void bridge().invoke('hud:setEditing', false)
const onKey = (e: KeyboardEvent): void => {
  if (e.key === 'Escape' && store.hudEditing) done()
}

/** Tell main how big the HUD is: main sizes the window to it, and shows or hides it. */
let sent = ''
function report(): void {
  const el = root.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const key = `${Math.ceil(r.width)}x${Math.ceil(r.height)}`
  if (key === sent) return
  sent = key
  void bridge().invoke('hud:resize', { width: r.width, height: r.height })
}

// A hidden window does not run ResizeObserver (Chromium pauses rendering there), and the HUD is
// hidden exactly while it is empty: the first soul would never show it. So it also measures
// itself after every change to what it shows, which works hidden or not.
watch([cubeRows, nearRows, rows, toasts, kinaText, abyssText, resting, () => store.hudEditing, () => hud.value.scale, () => store.nearby], () => void nextTick(report), { deep: true })

let observer: ResizeObserver | null = null
onMounted(() => {
  window.addEventListener('keydown', onKey)
  observer = new ResizeObserver(report)
  if (root.value) observer.observe(root.value)
  report()
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  window.removeEventListener('keydown', onKey)
  observer?.disconnect()
})
</script>

<template>
  <div class="inline-block">
    <div ref="root" class="inline-block" :style="{ zoom: hud.scale }">
      <div
        v-if="!empty || store.hudEditing"
        :class="[
          'm-1.5 w-80 rounded-lg border bg-darker/90 p-2.5 shadow-card',
          store.hudEditing ? 'cursor-move border-dashed border-accent' : 'border-card',
        ]"
        :style="{ opacity: store.hudEditing ? 1 : hud.opacity }"
        @pointerdown="store.hudEditing && drag.onPointerDown($event)"
      >
        <div v-if="store.hudEditing" class="mb-2 flex items-center justify-between gap-2 text-xs">
          <span class="text-accent">{{ t('Drag to move the HUD') }}</span>
          <button
            type="button"
            class="rounded bg-accent px-2 py-0.5 font-semibold text-white"
            @pointerdown.stop
            @click="done"
          >
            {{ t('Done') }}
          </button>
        </div>

        <section v-if="cubeRows.length" :class="['rounded-md border px-2 py-1.5', cubeRows.some((c) => isLargeCube(c.cube)) ? 'border-[#5ef2d0]/50 bg-[#5ef2d0]/10' : 'border-yellow/40 bg-yellow/10', (nearRows.length || kinaText || abyssText || rows.length) && 'mb-2.5']">
          <div class="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-yellow">
            <span class="size-1.5 animate-pulse rounded-full bg-yellow" />
            {{ cubeRows.length > 1 ? t('Hidden Cubes · {n} nearby', { n: cubeRows.length }) : t('Hidden Cube nearby') }}
          </div>
          <div class="space-y-1.5">
            <div v-for="c in cubeRows" :key="c.cube.id" class="flex items-center gap-2">
              <CubeIcon :size="26" :large="isLargeCube(c.cube)" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2 text-[13px]">
                  <span class="font-medium text-dark">{{ isLargeCube(c.cube) ? t('Large Hidden Cube') : 'Hidden Cube' }}</span>
                  <span v-if="c.distance !== null" class="shrink-0 font-semibold tabular-nums text-yellow">{{ meters(c.distance) }} {{ c.direction ? t(c.direction) : '' }}</span>
                  <span v-else class="shrink-0 text-xs text-darker">{{ t('within ~100 m') }}</span>
                </div>
                <div class="text-[11px] text-darker">
                  {{ c.cube.createdAt ? t('spawned {when}', { when: since(c.cube.createdAt) }) : t('seen {when}', { when: since(c.cube.seenAt) }) }}
                </div>
              </div>
            </div>
          </div>
        </section>

        <div v-if="nearRows.length || kinaText || abyssText" class="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
          <template v-if="nearRows.length"><span class="size-1.5 rounded-full bg-green" /><span class="text-green">{{ t('Nearby') }}</span></template>
          <Sparkline
            v-if="kinaText && store.kinaTimeline.length"
            :values="store.kinaTimeline.map((p) => p.perHour)"
            :stroke="1.5"
            class="mx-1 h-3 min-w-0 flex-1 text-yellow opacity-80"
          />
          <span v-if="kinaText" class="ml-auto shrink-0 normal-case tabular-nums text-yellow" :title="t('This session\'s Kina per hour')">{{ kinaText }}</span>
          <span v-if="abyssText" :class="['shrink-0 normal-case tabular-nums text-blue', !kinaText && 'ml-auto']" :title="t('This session\'s Abyss Points per hour')">{{ abyssText }}</span>
        </div>
        <section v-if="nearRows.length">
          <div class="space-y-2">
            <div v-for="pet in nearRows" :key="pet.id" class="flex items-center gap-2">
              <PetIcon :id="pet.id" :size="30" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2 text-[13px]">
                  <span class="truncate font-medium text-dark">{{ monsterLabel(pet.id) }}</span>
                  <span class="flex shrink-0 items-center gap-1.5 tabular-nums">
                    <span v-if="pet.session" class="text-xs text-green">+{{ pet.session }}</span>
                    <span class="font-semibold">{{ progressText(pet) }}</span>
                    <LevelBadge :pet="pet" />
                  </span>
                </div>
                <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-darker">
                  <span class="truncate">{{ displayName(pet) }} pet</span>
                  <GenusPill :id="pet.id" />
                </div>
                <LevelBar :pet="pet" thin class="mt-1" />
              </div>
            </div>
          </div>
        </section>

        <section v-if="rows.length" :class="nearRows.length ? 'mt-2.5 border-t border-card pt-2.5' : ''">
          <div class="space-y-2">
            <div v-for="pet in rows" :key="pet.id" class="flex items-center gap-2">
              <PetIcon :id="pet.id" :size="30" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2 text-[13px]">
                  <span class="flex min-w-0 items-center gap-1.5">
                    <span class="truncate font-medium text-dark">{{ displayName(pet) }}</span>
                    <GenusPill :id="pet.id" />
                  </span>
                  <span class="flex shrink-0 items-center gap-1.5 tabular-nums">
                    <span v-if="pet.session" class="text-xs text-green">+{{ pet.session }}</span>
                    <span class="font-semibold">{{ progressText(pet) }}</span>
                    <LevelBadge :pet="pet" />
                  </span>
                </div>
                <LevelBar :pet="pet" thin class="mt-1" />
              </div>
            </div>
          </div>
          <div v-if="morePinned > 0" class="mt-1.5 text-center text-[11px] text-darker">… {{ t('{n} more pinned', { n: morePinned }) }}</div>
        </section>

        <p v-if="store.hudEditing && !nearRows.length && !rows.length" class="text-xs text-darker">
          {{
            hud.mode === 'pinned'
              ? t('Nothing nearby, and no pinned pets: pin some on the Pets page.')
              : t('Soul monsters around you, and pets you gain souls for, show up here.')
          }}
        </p>

        <TransitionGroup
          v-if="toasts.length"
          tag="div"
          name="toast"
          :class="['space-y-1', (nearRows.length || rows.length) && 'mt-2.5 border-t border-card pt-2']"
        >
          <div v-for="toast in toasts" :key="toast.at + '-' + toast.pet.id" class="flex items-center gap-2 text-xs">
            <span :class="['font-bold', toast.crystal ? 'text-yellow' : 'text-accent']">+{{ toast.amount }}</span>
            <PetIcon :id="toast.pet.id" :size="18" />
            <span class="truncate">{{ displayName(toast.pet) }}<span v-if="toast.crystal" class="text-yellow"> · {{ crystalLabel(toast.pet.id) }}</span></span>
            <span v-if="toast.levelUp" class="shrink-0 rounded bg-green/20 px-1 text-[10px] font-bold text-green">Lv{{ toast.pet.level }}!</span>
            <span class="ml-auto tabular-nums text-darker">{{ toast.crystal ? toast.pet.crystals : progressText(toast.pet) }}</span>
          </div>
        </TransitionGroup>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 300ms ease;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(12px);
}
.toast-leave-to {
  opacity: 0;
}
</style>
