/**
 * Everything the windows render from, kept in step with main. Each window has its own copy of
 * this store (separate renderers); main broadcasts every change to all of them.
 */
import { defineStore } from 'pinia'
import { computed, reactive, ref, toRaw } from 'vue'
import { SETTINGS_DEFAULTS, type SettingKey, type Settings } from '@shared/settings.ts'
import { characterId } from '@shared/characters.ts'
import { NO_CHARACTER, type CharacterCooldowns, type CooldownState } from '@shared/cooldowns.ts'
import { MAX_LEVEL, pvpSummary, NO_NEARBY, type Cube, type Enemy, type GatherNode, type Nearby, type TargetPlayer, type Pet, type ShopStock, type SoulToast, type TrackerStatus } from '@shared/tracker.ts'
import { kinaPerHour, kinaSeries, NO_KINA, type KinaSession } from '@shared/kina.ts'
import { NO_ABYSS, type AbyssSession, type RiftFarm } from '@shared/abyss.ts'
import { perHour, series } from '@shared/earnings.ts'
import type { FieldBosses, TimerAlert, TimerId } from '@shared/timers.ts'
import type { Buff } from '@shared/buffs.ts'
import type { Characters } from '@shared/characters.ts'
import { NO_APPLICANTS, type Applicants } from '@shared/applicants.ts'
import { NO_GUILD, type GuildState } from '@shared/guild.ts'
import { NO_GUILD_EVENTS, type GuildEventsState } from '@shared/guildEvents.ts'
import { bridge } from '@/lib/bridge.ts'
import type { Genus } from '@/lib/petDb.ts'
import type { Continent } from '@/lib/spawns.ts'

const TOAST_MS = 5000

export const useApp = defineStore('app', () => {
  const settings = ref<Settings>(structuredClone(SETTINGS_DEFAULTS))
  const status = ref<TrackerStatus | null>(null)
  const petMap = ref(new Map<number, Pet>())
  const toasts = ref<SoulToast[]>([])
  const hudEditing = ref(false)
  const panelVisible = ref(false)
  const ready = ref(false)
  const nearby = ref<Nearby>(NO_NEARBY)
  /** The timers alerting now (the bubble shakes while there are any). */
  const alerting = ref<TimerAlert[]>([])
  /** The field bosses as the map last listed them (the Gartua timer). */
  const fieldBosses = ref<FieldBosses>({})
  /** Your characters, with their counters at their last login (the Characters page). */
  const characters = ref<Characters>({})
  /** Join requests to your party (the Applicants widget). */
  const applicants = ref<Applicants>(NO_APPLICANTS)
  /** The guild as the Lokthar site has it, and your main there (the Guild page). */
  const guild = ref<GuildState>(NO_GUILD)
  /** The Lokthar site's guild events that ask who comes, and your answers (main/guildEvents.ts). */
  const guildEvents = ref<GuildEventsState>({ ...NO_GUILD_EVENTS })
  /** Timers to scroll to and highlight in the Event Alerts and Field Bosses pages (the bubble was clicked on their alert). */
  const timerFocus = ref<{ ids: TimerId[]; at: number } | null>(null)
  /** The Black Cloud Merchant's stock: the tabs opened, until their restock. */
  const shop = ref<ShopStock[]>([])
  /** Player kills around you, oldest first (the PvP Log and the kill feed). */
  /** The Hidden Cubes in view (within about 100 m). */
  const pvpStats = ref(pvpSummary([]))
  const cubes = ref<Cube[]>([])
  /** The gathering nodes in view. */
  const nodes = ref<GatherNode[]>([])
  /** When each tracked skill's charges in use come back. */
  const cooldowns = ref<CooldownState>({})
  /** The app knows which character is yours (see 'cooldowns:ready'). */
  const cooldownsReady = ref(false)
  /** The character playing, as the key its Cooldowns settings are kept under; null until known. */
  const cooldownKey = computed(() => (status.value?.character && status.value.server ? characterId(status.value.server, status.value.character) : null))
  /** What that character tracks. */
  const myCooldowns = computed<CharacterCooldowns>(() => (cooldownKey.value && settings.value?.cooldowns.characters[cooldownKey.value]) || NO_CHARACTER)
  const enemies = ref<Enemy[]>([])
  const target = ref<TargetPlayer | null>(null)
  /** What is on your character (while the buffs overlay is on). */
  const buffs = ref<Buff[]>([])
  /** This session's Kina; the rate is redrawn every few seconds as active time runs on. */
  const kina = ref<KinaSession>(NO_KINA)
  const now = ref(Date.now())
  setInterval(() => (now.value = Date.now()), 5000)
  const kinaRate = computed(() => kinaPerHour(kina.value, now.value))
  /** Kina per hour over time, for the sparklines. */
  const kinaTimeline = computed(() => kinaSeries(kina.value, now.value))
  /** This session's Abyss Points, counted as the Kina is. */
  const abyss = ref<AbyssSession>(NO_ABYSS)
  const abyssRate = computed(() => perHour(abyss.value, now.value))
  const abyssTimeline = computed(() => series(abyss.value, now.value))
  /** The rift farms, newest first (shared/abyss.ts). */
  const rifts = ref<RiftFarm[]>([])
  /**
   * The collection's search, sort and filter pills. Kept here, not in the tab: the tab is rebuilt
   * after a pet's map closes, and the filters used to reset with it.
   */
  const collectionView = reactive({
    query: '',
    sort: 'souls' as 'souls' | 'name' | 'level' | 'recent' | 'range',
    filter: 'all' as 'all' | 'nearby' | 'pinned' | 'unfinished' | 'session',
    genus: null as Genus | null,
    continent: null as Continent | null,
  })
  /** The pet whose drop locations the panel is showing, if any. */
  const openPetId = ref<number | null>(null)

  const pets = computed(() => [...petMap.value.values()])
  const sessionSouls = computed(() => pets.value.reduce((n, p) => n + p.session, 0))
  /** Pets that gained souls this session, most recent first (by the last toast, then by count). */
  const lastSoulAt = ref(new Map<number, number>())
  /**
   * The current fight: when it began and when anything last happened (a kill, a soul, a crystal).
   * After settings.hud.idleHideSeconds of nothing, `fighting` turns false: the HUD clears and hides
   * until the next one, which then lists only its own pets.
   */
  const fightStart = ref(0)
  const lastActivity = ref(0)
  const fighting = ref(false)
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  function activity(at = Date.now()): void {
    if (!fighting.value) fightStart.value = at
    lastActivity.value = at
    fighting.value = true
    armIdle()
  }
  function armIdle(): void {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = null
    const secs = settings.value.hud.idleHideSeconds
    if (!secs || !fighting.value) return
    const left = lastActivity.value + secs * 1000 - Date.now()
    if (left <= 0) fighting.value = false
    else idleTimer = setTimeout(armIdle, left)
  }
  const recentPets = computed(() =>
    pets.value
      .filter((p) => p.session > 0 && !(settings.value.hideMaxed && p.level >= MAX_LEVEL))
      // With the idle timeout on, only this fight's pets: the last one's are cleared.
      .filter((p) => !settings.value.hud.idleHideSeconds || (lastSoulAt.value.get(p.id) ?? 0) >= fightStart.value)
      .sort((a, b) => (lastSoulAt.value.get(b.id) ?? 0) - (lastSoulAt.value.get(a.id) ?? 0) || b.session - a.session),
  )

  function addToast(t: SoulToast): void {
    toasts.value = [...toasts.value, t].slice(-4)
    activity(t.at)
    lastSoulAt.value = new Map(lastSoulAt.value).set(t.pet.id, t.at)
    // The array holds reactive proxies of the toasts, so compare the raw object: comparing the
    // proxy to `t` never matched, and lines stayed up until newer ones pushed them out.
    setTimeout(() => (toasts.value = toasts.value.filter((x) => toRaw(x) !== t)), TOAST_MS)
  }

  function setPet(p: Pet): void {
    petMap.value = new Map(petMap.value).set(p.id, p)
  }

  async function init(): Promise<void> {
    const api = bridge()
    api.on('settings:changed', (s) => {
      settings.value = s
      armIdle()
    })
    api.on('tracker:combat', (at) => activity(at))
    api.on('tracker:status', (s) => (status.value = s))
    api.on('tracker:pets', (list) => (petMap.value = new Map(list.map((p) => [p.id, p]))))
    api.on('tracker:pet', setPet)
    api.on('tracker:soul', (t) => {
      setPet(t.pet)
      addToast(t)
    })
    api.on('tracker:nearby', (n) => (nearby.value = n))
    api.on('tracker:shop', (s) => (shop.value = s))
    api.on('tracker:fieldBosses', (b) => (fieldBosses.value = b))
    api.on('characters:changed', (c) => (characters.value = c))
    api.on('applicants:changed', (a) => (applicants.value = a))
    api.on('guild:changed', (g) => (guild.value = g))
    api.on('guildEvents:state', (g) => (guildEvents.value = g))
    api.on('tracker:pvp', (k) => {
      pvpStats.value = pvpSummary(k)
    })
    api.on('tracker:pvpSummary', (s) => (pvpStats.value = s))
    api.on('tracker:cubes', (c) => (cubes.value = c))
    api.on('tracker:nodes', (n) => (nodes.value = n))
    api.on('cooldowns:changed', (c) => (cooldowns.value = c))
    api.on('cooldowns:ready', (r) => (cooldownsReady.value = r))
    api.on('tracker:enemies', (e) => (enemies.value = e))
    api.on('tracker:target', (t) => (target.value = t))
    api.on('buffs:list', (b) => (buffs.value = b))
    api.on('tracker:kina', (k) => {
      kina.value = k
      now.value = Date.now()
    })
    api.on('tracker:abyss', (a) => {
      abyss.value = a
      now.value = Date.now()
    })
    api.on('tracker:rifts', (r) => (rifts.value = r))
    api.on('timers:alerting', (a) => (alerting.value = a))
    api.on('hud:editing', (e) => (hudEditing.value = e))
    api.on('panel:visible', (v) => (panelVisible.value = v))
    settings.value = await api.invoke('settings:all')
    const t = await api.invoke('tracker:get', false)
    status.value = t.status
    pvpStats.value = t.pvpSummary ?? pvpSummary(t.pvp)
    cubes.value = t.cubes
    nodes.value = t.nodes
    cooldowns.value = await api.invoke('cooldowns:get')
    cooldownsReady.value = await api.invoke('cooldowns:ready')
    enemies.value = t.enemies
    target.value = t.target
    petMap.value = new Map(t.pets.map((p) => [p.id, p]))
    nearby.value = t.nearby
    shop.value = t.shop
    kina.value = t.kina
    abyss.value = t.abyss
    rifts.value = t.rifts
    fieldBosses.value = t.fieldBosses
    characters.value = await api.invoke('characters:get')
    applicants.value = await api.invoke('applicants:get')
    guild.value = await api.invoke('guild:get')
    guildEvents.value = await api.invoke('guildEvents:get')
    alerting.value = await api.invoke('timers:get')
    buffs.value = await api.invoke('buffs:get')
    ready.value = true
  }

  /** Optimistic: the local copy changes now, main's broadcast confirms it. */
  async function set<K extends SettingKey>(key: K, value: Settings[K]): Promise<void> {
    settings.value = { ...settings.value, [key]: value }
    await bridge().invoke('settings:set', key, JSON.parse(JSON.stringify(value)))
  }

  async function setHud(patch: Partial<Settings['hud']>): Promise<void> {
    await set('hud', { ...settings.value.hud, ...patch })
  }

  function togglePin(id: number): Promise<void> {
    const pinned = settings.value.hud.pinned
    return setHud({ pinned: pinned.includes(id) ? pinned.filter((p) => p !== id) : [...pinned, id] })
  }

  /** A pet at the cap that the "hide maxed pets" setting leaves out (no more souls to collect). */
  function hiddenPet(id: number): boolean {
    return settings.value.hideMaxed && (petMap.value.get(id)?.level ?? 0) >= MAX_LEVEL
  }

  /** Show a pet's drop locations; the panel grows to fit the map while it is open. */
  function openPet(id: number | null): void {
    openPetId.value = id
  }

  return {
    settings, applicants, guild, nodes, cooldowns, cooldownsReady, cooldownKey, myCooldowns, status, pets, toasts, fighting, collectionView, shop, kina, kinaRate, kinaTimeline, abyss, abyssRate, abyssTimeline, rifts, alerting, timerFocus, fieldBosses, characters, guildEvents, pvpStats, cubes, enemies, target, buffs, hudEditing, panelVisible, ready, sessionSouls, recentPets, openPetId, nearby,
    init, set, setHud, togglePin, openPet, hiddenPet,
  }
})
