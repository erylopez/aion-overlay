<script setup lang="ts">
// Markers on the game's own map (main/gameMap.ts): this window lies over the part of the screen
// picked for it, click-through and out of screen captures. It takes pictures of that part of the
// screen, has the vision worker find your zone's map on them (workers/mapVision.ts), and draws the
// markers where they fall: gatherables, your tracked pets' spawns, Hidden Cubes, enemies and you.
// With the game's map closed (or another one open) nothing matches, and nothing is drawn.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { bridge } from '@/lib/bridge.ts'
import { gatherLayers, useGatherables } from '@/lib/gatherables.ts'
import { highlights, pointTo, useLiveNodes } from '@/lib/liveNodes.ts'
import { currentWorld, mapImage, nearbyPets, project, useSpawns } from '@/lib/spawns.ts'
import { useApp } from '@/stores/app.ts'
import MapVision from '@/workers/mapVision.ts?worker'
import { detailGroupAt, type GameMapState } from '@shared/gameMap.ts'
import type { InvokeResult } from '@shared/ipc.ts'
import { canAttack, isLargeCube, LARGE_CUBE_COLOR } from '@shared/tracker.ts'
import { drawSkull } from '@/lib/skull.ts'

/** Pictures are taken at most this often, and one at a time. */
const FRAME_MS = 120
/**
 * The map not found for IDLE_AFTER_MS (the game's map closed, as it mostly is): a picture only every
 * IDLE_FRAME_MS, and the screen captured at IDLE_FPS, so the overlay leaves the game alone. Opened,
 * the map is found within a second or so, and it is back to full speed.
 */
const IDLE_AFTER_MS = 3_000
const IDLE_FRAME_MS = 1_000
const FPS = { on: 10, idle: 2 }
/** The slow way (a whole screen captured each time) never more often than this. */
const SLOW_FRAME_MS = 500
/** And made at most this big across (the match needs no more). */
const PICTURE_PX = 720
/** A picture the worker has not answered in this long is given up on (it never should). */
const WAIT_MS = 5_000
/** A match older than this (or than three pictures take, on a slow computer): the map is gone (closed, or the game hidden). */
const STALE_MS = 900
const PALETTE = ['#f76b15', '#30a46c', '#0090ff', '#e54666', '#12a594', '#ab4aba', '#8e8c99', '#ffffff']

const store = useApp()
const api = bridge()
const spawns = useSpawns()
const gather = useGatherables()
const cfg = computed(() => store.settings.gameMap)
const canvas = ref<HTMLCanvasElement | null>(null)

// The zone: yours, else the last one known.
const lastWorld = ref<number | null>(null)
const worldId = computed(() => (spawns.value ? (currentWorld(store.nearby, spawns.value) ?? lastWorld.value) : null))
watch(worldId, (id) => id !== null && (lastWorld.value = id))
const world = computed(() => (spawns.value && worldId.value !== null ? (spawns.value.worlds[worldId.value] ?? null) : null))

// ---- vision ---------------------------------------------------------------------------------

const worker = new MapVision()
/** The sizes the map was found at, per zone (the worker's KNOWN_SCALES), kept between runs. */
const SCALES_KEY = 'gameMap.scales'
try {
  worker.postMessage({ type: 'scales', known: JSON.parse(localStorage.getItem(SCALES_KEY) ?? '{}') })
} catch {
  // None kept: they are learned again.
}
/** The zone map the worker has: its key and size, and whether it is the game's full detail. */
const reference = ref<{ key: string; width: number; height: number; detail: boolean } | null>(null)
/** The full detail of the zone, while it is being had (downloaded once, then kept). */
const detail = ref<'shipped' | 'loading' | 'ready'>('shipped')
/** The last match, zone map pixels → this window's CSS pixels, and when it was made. */
const placed = ref<{ m: number[]; at: number } | null>(null)
let busy = false
/** When the picture in flight was sent: one not answered in WAIT_MS is given up on. */
let sentAt = 0
let lastInliers = 0
let lastScore: number | undefined
let lastMs = 0
let lastMode = ''
/** The last thing that went wrong, for Map V2 and the log. */
const lastError = ref<{ at: number; text: string } | null>(null)
function fail(text: string): void {
  lastError.value = { at: Date.now(), text }
  note(text)
}
/** A line for the map log (main/gameMapLog.ts). */
const note = (line: string): void => void api.invoke('gamemap:log', line)
/** The screen capture's state, and the pictures taken (Map V2 shows them). */
const capture = ref<'starting' | 'on' | 'slow' | 'position' | 'failed'>('starting')
let pictures = 0
/** Window CSS pixels per picture pixel, for the picture in flight. */
let cssPerPicture = 1

worker.onmessage = (e: MessageEvent): void => {
  const msg = e.data
  if (msg.key && ['detailError', 'reference'].includes(msg.type) && msg.key !== world.value?.key) return
  if (msg.type === 'reference') {
    if (msg.detail && reference.value && placed.value) {
      const ratio = reference.value.width / msg.width
      placed.value = { ...placed.value, m: placed.value.m.map((v, i) => i === 2 || i === 5 ? v : v * ratio) }
    }
    if (!msg.error && !msg.detail) basicWidth = msg.width
    reference.value = msg.error ? null : { key: msg.key, width: msg.width, height: msg.height, detail: !!msg.detail }
    note(msg.error ? `zone map ${msg.key} not loaded: ${msg.error}` : `zone map ${msg.key} ${msg.detail ? 'detail' : 'basic'} ready, ${msg.width}x${msg.height}`)
    if (msg.detail) {
      detail.value = 'ready'
      detailPending = false
    }
    return
  }
  if (msg.type === 'features') return void api.invoke('gamemap:saveFeatures', msg.key, msg.data, msg.col, msg.row)
  if (msg.type === 'scales') {
    try {
      const all = JSON.parse(localStorage.getItem(SCALES_KEY) ?? '{}') as Record<string, number[]>
      delete all[msg.key]
      // The latest last, the oldest zones dropped past a few hundred.
      const keys = Object.keys(all).slice(-299)
      localStorage.setItem(SCALES_KEY, JSON.stringify(Object.fromEntries([...keys.map((k) => [k, all[k]]), [msg.key, msg.scales]])))
    } catch {
      // Not kept: learned again next time.
    }
    return
  }
  if (msg.type === 'detailError') {
    detailPending = false
    note(`zone map ${msg.key} detail not made: ${msg.error}`)
    detail.value = 'shipped'
    return
  }
  busy = false
  sentAt = 0
  if (msg.key !== reference.value?.key) return
  lastInliers = msg.inliers
  lastScore = msg.score
  lastMs = msg.ms
  lastMode = msg.mode
  modes.set(msg.mode, (modes.get(msg.mode) ?? 0) + 1)
  if (msg.error) fail(msg.error)
  if (msg.matrix) {
    const k = cssPerPicture
    const [a, b, c, d, e2, f] = msg.matrix as number[]
    const m = [a! * k, b! * k, c! * k, d! * k, e2! * k, f! * k]
    if (placed.value && m.every((v, i) => v === placed.value!.m[i])) placed.value.at = Date.now()
    else placed.value = { m, at: Date.now() }
  }
}
let detailGroup = ''
/** The width of the shipped (basic) zone map: the sizes the vision keeps are in its pixels. */
let basicWidth = 0
let groupOrigin: [number, number] | null = null
let detailPending = false
let retryDetailAt = 0
watch(
  world,
  (w) => {
    if (!w || reference.value?.key === w.key) return
    detailGroup = ''
    groupOrigin = null
    retryDetailAt = 0
    detailPending = false
    reference.value = null
    placed.value = null
    detail.value = 'shipped'
    worker.postMessage({ type: 'reference', key: w.key, url: new URL(mapImage(w), location.href).href })
  },
  { immediate: true },
)

/** The game's own map of the zone at full detail, for the worker to follow the map on instead. */
async function loadDetail(): Promise<void> {
  const w = world.value
  const ref = reference.value
  if (!w || !ref || ref.key !== w.key || detailPending || detailGroup === 'whole' || Date.now() < retryDetailAt) return
  let uv = store.nearby.position ? project(w, store.nearby.position) : null
  // A map panned away from the player needs detail at the centre of the viewport.
  if (placed.value && Date.now() - placed.value.at < IDLE_AFTER_MS) {
    const [a, b, c, d, e, f] = placed.value.m as [number, number, number, number, number, number]
    const x = innerWidth / 2 - c
    const y = innerHeight / 2 - f
    const det = a * e - b * d
    if (det) uv = [(e * x - b * y) / det / ref.width, (a * y - d * x) / det / ref.height]
  }
  if (!uv) return
  const [, , cols, rows] = w.sectors
  const col = detailGroupAt(uv[0], cols, groupOrigin?.[0])
  const row = detailGroupAt(uv[1], rows, groupOrigin?.[1])
  const group = `${w.key}:${col}:${row}`
  if (group === detailGroup) return
  detailPending = true
  detailGroup = group
  groupOrigin = [col, row]
  detail.value = 'loading'
  const got = await api.invoke('gamemap:detail', w.key, cols, rows, col, row).catch(() => null)
  if (detailGroup !== group) return
  if (!got) {
    detailPending = false
    detailGroup = ''
    retryDetailAt = Date.now() + 30_000
    detail.value = ref.detail ? 'ready' : 'shipped'
    return
  }
  if (got.kind === 'features') {
    if (got.whole) detailGroup = 'whole'
    worker.postMessage({ type: 'detail', key: w.key, features: got.data }, [got.data])
  } else {
    worker.postMessage({ type: 'detail', key: w.key, col, row, cols, rows, tiles: got.tiles }, got.tiles.map((t) => t.data))
  }
}

// ---- capture ----------------------------------------------------------------------------------

const video = document.createElement('video')
video.muted = true
// On the page (a near-invisible speck in the corner): a video off the page may never call back with
// its frames, which is how a stuck capture is told from a working one.
Object.assign(video.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0.01', pointerEvents: 'none' })
document.body.appendChild(video)
let stream: MediaStream | null = null
let display: { bounds: { x: number; y: number; width: number; height: number }; scaleFactor: number } | null = null
const picture = new OffscreenCanvas(1, 1)
const pictureCtx = picture.getContext('2d', { willReadFrequently: true })!

/** A step that never ends (Windows not answering the capture request) is given up on. */
function within<T>(ms: number, what: string, job: Promise<T>, releaseLate?: (value: T) => void): Promise<T> {
  let expired = false
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      expired = true
      reject(new Error(`${what}: no answer in ${ms / 1000} s`))
    }, ms)
    job.then((value) => {
      clearTimeout(timer)
      if (expired) releaseLate?.(value)
      else resolve(value)
    }, (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
}

/** When the stream last gave a picture: one that stops giving them is started again. */
let frameAt = 0
function onFrame(): void {
  frameAt = Date.now()
  video.requestVideoFrameCallback(onFrame)
}
video.requestVideoFrameCallback(onFrame)
/** The stream gives no pictures: they are taken the slow way (main/gameMap.ts grab) meanwhile. */
let slow = false
/** Stream failures in a row: the first tried again at once (FIRST_RETRY_MS), and after two, the slow way. */
let failures = 0
const FIRST_RETRY_MS = 1_500
/** The stream failed twice and this zone's map size is known: the map is placed by your position meanwhile. */
const positional = (): boolean => failures >= 2 && knownScale() !== null
/** A capture is being started: no new one until it is done. */
let starting = false

/**
 * The stream gives no pictures, but the map found before in this zone left its size behind: the
 * minimap follows you, so the map is placed with you in its middle at that size, from where the
 * engine says you are. Nothing is seen on the screen, so it is drawn whether or not the map is up.
 */
function knownScale(): number | null {
  const region = cfg.value.region
  const w = world.value
  if (!region || !w || !display || !basicWidth) return null
  const perDip = display.scaleFactor
  const sw = region.width * perDip
  const sh = region.height * perDip
  const fit = Math.min(1, PICTURE_PX / Math.max(sw, sh))
  try {
    const all = JSON.parse(localStorage.getItem(SCALES_KEY) ?? '{}') as Record<string, number[]>
    return all[`${w.key}|${Math.max(1, Math.round(sw * fit))}`]?.[0] ?? null
  } catch {
    return null
  }
}

/** Place the map by where you are (see knownScale); false when it cannot be. */
function placeByPosition(): boolean {
  const region = cfg.value.region
  const w = world.value
  const ref = reference.value
  const pos = store.nearby.position
  const size = knownScale()
  if (!region || !w || !ref || !pos || !size || !display || ref.key !== w.key) return false
  const perDip = display.scaleFactor
  const fit = Math.min(1, PICTURE_PX / Math.max(region.width * perDip, region.height * perDip))
  const css = region.width / Math.max(1, Math.round(region.width * perDip * fit))
  const a = size * css * (basicWidth / ref.width)
  const [u, v] = project(w, pos)
  const m = [a, 0, innerWidth / 2 - a * u * ref.width, 0, a, innerHeight / 2 - a * v * ref.height]
  placed.value = { m, at: Date.now() }
  return true
}

async function startCapture(): Promise<void> {
  if (!slow) capture.value = 'starting'
  for (const track of stream?.getTracks() ?? []) track.stop()
  stream = null
  video.srcObject = null
  display = await api.invoke('gamemap:display')
  const region = cfg.value.region
  note(
    `capture: asking for the screen; region ${region ? `${region.width}x${region.height} at ${region.x},${region.y}` : 'none'}, ` +
      `display ${display ? `${display.bounds.width}x${display.bounds.height} at ${display.bounds.x},${display.bounds.y}, ${display.scaleFactor * 100}%` : 'none'}, window ${window.innerWidth}x${window.innerHeight} at ${window.devicePixelRatio * 100}%`,
  )
  stream = await within(8_000, 'the screen capture request', navigator.mediaDevices.getDisplayMedia({ video: { frameRate: FPS.on }, audio: false }),
    (late) => late.getTracks().forEach((track) => track.stop()))
  fps = FPS.on
  const track = stream.getVideoTracks()[0]
  const s = track?.getSettings()
  note(`capture: got the screen, ${s?.width ?? '?'}x${s?.height ?? '?'} at ${s?.frameRate ?? '?'} fps ("${track?.label ?? '?'}")`)
  // The screen capture can end under us (a display or resolution change): start it again.
  const mine = stream
  track?.addEventListener('ended', () => {
    if (stream !== mine) return
    fail('the screen capture ended: starting it again')
    setTimeout(() => void retryCapture(), 1000)
  })
  video.srcObject = stream
  await within(5_000, 'playing the screen capture', video.play())
  // Playing is not enough: a stuck capture plays a 2×2 nothing. A real picture of the screen, or it failed.
  const asked = Date.now()
  while (video.videoWidth < 16 || frameAt < asked) {
    if (Date.now() - asked > 3_000) throw new Error(`the screen capture gives no pictures (${video.videoWidth}x${video.videoHeight})`)
    await new Promise((r) => setTimeout(r, 100))
  }
  note(`capture: playing, video ${video.videoWidth}x${video.videoHeight}${slow ? ': back from the slow way' : ''}`)
  slow = false
  failures = 0
  capture.value = 'on'
}

/** Start the capture; failed, try again in a while (logged each time), the slow way meanwhile. */
async function retryCapture(): Promise<void> {
  if (starting) return
  starting = true
  try {
    await startCapture()
  } catch (err) {
    for (const track of stream?.getTracks() ?? []) track.stop()
    stream = null
    video.srcObject = null
    // The first failure is tried again at once, still "starting": a window opened as the last one
    // closed (the region picked again) asks for the screen while the last one's capture of it is
    // still letting go, and Windows plays the new one only a moment later.
    if (++failures === 1) {
      note(`capture: ${String(err)}; trying again`)
      setTimeout(() => void retryCapture(), FIRST_RETRY_MS)
      return
    }
    fail(`no screen capture: ${String(err)}`)
    if (failures >= 2 && !slow && !positional()) {
      slow = true
      note('capture: the stream gives no pictures, taking them the slow way meanwhile')
    }
    capture.value = positional() ? 'position' : slow ? 'slow' : 'failed'
    setTimeout(() => void retryCapture(), slow ? 60_000 : 10_000)
  } finally {
    starting = false
  }
}

/** A small JPEG of what the overlay sees, for Map V2 (now and then). */
const thumb = new OffscreenCanvas(1, 1)
let preview: string | null = null
async function makePreview(): Promise<void> {
  if (!picture.width || picture.width < 2) return
  const k = Math.min(1, 220 / Math.max(picture.width, picture.height))
  thumb.width = Math.round(picture.width * k)
  thumb.height = Math.round(picture.height * k)
  thumb.getContext('2d')!.drawImage(picture, 0, 0, thumb.width, thumb.height)
  const blob = await thumb.convertToBlob({ type: 'image/jpeg', quality: 0.7 })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  preview = `data:image/jpeg;base64,${btoa(bin)}`
}

/** When the last picture was taken. */
let snapAt = 0
/** The screen capture's frame rate, as last asked. */
let fps = FPS.on
function setFps(want: number): void {
  const track = stream?.getVideoTracks()[0]
  if (!track || want === fps) return
  fps = want
  track.applyConstraints({ frameRate: want }).catch(() => undefined)
}

/** This part of the screen, as a picture for the worker. */
function snap(): void {
  void loadDetail()
  const region = cfg.value.region
  if (busy && Date.now() - sentAt > WAIT_MS) {
    fail('the worker did not answer: going on without it')
    busy = false
  }
  if (busy || !reference.value || !display || !region) return
  if (capture.value === 'position' || (failures >= 2 && !slow && capture.value === 'failed')) {
    if (placeByPosition()) capture.value = 'position'
    return
  }
  // Gone a while: fewer pictures, and fewer frames of the screen.
  const idle = !placed.value || Date.now() - placed.value.at > IDLE_AFTER_MS
  setFps(idle ? FPS.idle : FPS.on)
  if (Date.now() - snapAt < (slow ? Math.max(SLOW_FRAME_MS, idle ? IDLE_FRAME_MS : 0) : idle ? IDLE_FRAME_MS : 0)) return
  snapAt = Date.now()
  if (slow) return void grab(region)
  // A stream that stopped giving pictures (Windows does, after hours): started again.
  if (capture.value === 'on' && Date.now() - frameAt > 15_000 && !starting) {
    fail('the screen capture stopped giving pictures: starting it again')
    capture.value = 'failed'
    void retryCapture()
    return
  }
  if (capture.value !== 'on' || video.videoWidth < 16) return
  const perDip = video.videoWidth / display.bounds.width
  const sx = (region.x - display.bounds.x) * perDip
  const sy = (region.y - display.bounds.y) * perDip
  const sw = region.width * perDip
  const sh = region.height * perDip
  const fit = Math.min(1, PICTURE_PX / Math.max(sw, sh))
  const w = Math.max(1, Math.round(sw * fit))
  const h = Math.max(1, Math.round(sh * fit))
  if (picture.width !== w || picture.height !== h) {
    picture.width = w
    picture.height = h
  }
  pictureCtx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h)
  if (!pictures++) note(`first picture: ${w}x${h} from ${Math.round(sw)}x${Math.round(sh)} at ${Math.round(sx)},${Math.round(sy)} of the ${video.videoWidth}x${video.videoHeight} screen`)
  send(w, h, pictureCtx.getImageData(0, 0, w, h).data, region.width / w)
}

/** The region the slow way: a fresh picture of the screen from the app, cut down to the region. */
async function grab(region: { width: number; height: number }): Promise<void> {
  const fit = Math.min(1, PICTURE_PX / (Math.max(region.width, region.height) * (display?.scaleFactor ?? 1)))
  const w = Math.max(16, Math.round(region.width * (display?.scaleFactor ?? 1) * fit))
  const h = Math.max(16, Math.round(region.height * (display?.scaleFactor ?? 1) * fit))
  busy = true
  sentAt = Date.now()
  let got: InvokeResult<'gamemap:grab'> = null
  try {
    got = await api.invoke('gamemap:grab', w, h)
  } catch (err) {
    fail(`slow capture: ${String(err)}`)
  }
  busy = false
  if (!got || !slow) return
  const data = new Uint8ClampedArray(got.rgba.buffer, got.rgba.byteOffset, got.rgba.byteLength).slice()
  // Shown on Map V2 like a stream picture.
  if (picture.width !== got.width || picture.height !== got.height) {
    picture.width = got.width
    picture.height = got.height
  }
  pictureCtx.putImageData(new ImageData(data, got.width, got.height), 0, 0)
  if (!pictures++) note(`first picture (slow way): ${got.width}x${got.height}`)
  send(got.width, got.height, data, region.width / got.width)
}

/** A picture to the worker, with where you are. */
function send(w: number, h: number, data: Uint8ClampedArray<ArrayBuffer>, css: number): void {
  cssPerPicture = css
  busy = true
  sentAt = Date.now()
  // Where you are on the zone map: a lost map is looked for around you first (it opens on you).
  const pos = store.nearby.position
  const ref = reference.value
  const player = pos && world.value && ref ? project(world.value, pos).map((v, i) => v * (i ? ref.height : ref.width)) : null
  worker.postMessage({ type: 'frame', key: ref?.key, width: w, height: h, rgba: data, player }, [data.buffer])
}

// ---- drawing ----------------------------------------------------------------------------------

const icons = new Map<string, HTMLImageElement>()
function icon(src: string): HTMLImageElement {
  let img = icons.get(src)
  if (!img) {
    img = new Image()
    img.src = src
    img.onload = draw
    icons.set(src, img)
  }
  return img
}

const now = ref(Date.now())
const found = computed(() => !!placed.value && now.value - placed.value.at < Math.max(slow ? 3 * STALE_MS : STALE_MS, 3 * lastMs))

/** Tracked pets with spawns here: pinned, then those around you; each its colour. */
const pets = computed(() => {
  const data = spawns.value
  if (!data || !cfg.value.pets) return []
  const ids = [...new Set([...store.settings.hud.pinned, ...nearbyPets(store.nearby, data).map((n) => n.pet)])].filter((id) => !store.hiddenPet(id))
  return ids
    .map((id, i) => ({
      color: PALETTE[i % PALETTE.length]!,
      points: (data.pets[id] ?? []).flatMap((d) => d.worlds.filter((w) => w.world === worldId.value).flatMap((w) => w.points)),
    }))
    .filter((p) => p.points.length)
})
const gatherables = computed(() => (cfg.value.gatherables ? gatherLayers(gather.value, worldId.value, store.settings.gatherables.pinned) : []))

const liveNodeList = useLiveNodes()

function draw(): void {
  const el = canvas.value
  if (!el) return
  const dpr = window.devicePixelRatio || 1
  const W = window.innerWidth
  const H = window.innerHeight
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
    el.width = Math.round(W * dpr)
    el.height = Math.round(H * dpr)
  }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  // The part of the screen watched (Map V2 → Show the watched area): to see it lies on the map.
  if (cfg.value.showArea) {
    ctx.setLineDash([8, 5])
    ctx.lineWidth = 2
    ctx.strokeStyle = found.value ? '#30a46c' : '#3b82f6'
    ctx.strokeRect(1, 1, W - 2, H - 2)
    ctx.setLineDash([])
    ctx.font = '600 11px Inter Variable, Segoe UI, sans-serif'
    ctx.textAlign = 'left'
    const label = `${W}×${H} · ${found.value ? 'map found' : capture.value === 'on' ? 'looking' : capture.value === 'slow' ? 'looking (slow capture)' : capture.value === 'position' ? 'placed by your position' : `capture ${capture.value}`}`
    ctx.fillStyle = 'rgba(0,0,0,0.7)'
    ctx.fillRect(4, 4, ctx.measureText(label).width + 10, 18)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, 9, 17)
  }
  const w = world.value
  const r = reference.value
  if (!found.value || !w || !r || r.key !== w.key) return
  const [a, b, c, d, e, f] = placed.value!.m as [number, number, number, number, number, number]
  const scale = Math.hypot(a, d)
  const at = (p: [number, number]): [number, number] => {
    const [u, v] = project(w, p)
    const x = u * r.width
    const y = v * r.height
    return [a * x + b * y + c, d * x + e * y + f]
  }
  const inside = ([x, y]: [number, number], pad: number): boolean => x > -pad && y > -pad && x < W + pad && y < H + pad

  // Gatherables: their icons, a little bigger as the map zooms in.
  const size = Math.min(26, Math.max(12, 8 + scale * 4))
  for (const layer of gatherables.value) {
    const img = icon(layer.icon)
    if (!img.complete) continue
    for (const p of layer.points) {
      const [x, y] = at(p)
      if (inside([x, y], size)) ctx.drawImage(img, x - size / 2, y - size / 2, size, size)
    }
  }
  // Nodes that are up: an aquamarine plate behind their icon; one that just respawned has it bigger,
  // brighter, and a ring spreading out of it (redrawn with the clock below).
  if (cfg.value.gatherables) {
    const t = (Date.now() % 1400) / 1400
    for (const h of highlights(liveNodeList.value, gather.value, worldId.value)) {
      const [x, y] = at(h.position)
      if (!inside([x, y], size * 2)) continue
      if (h.fresh) {
        ctx.beginPath()
        ctx.arc(x, y, size * (0.7 + 0.9 * t), 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(94, 242, 208, ${0.95 * (1 - t)})`
        ctx.lineWidth = 2.5
        ctx.stroke()
      }
      const plate = size * (h.fresh ? 0.78 : 0.62)
      ctx.beginPath()
      ctx.arc(x, y, plate, 0, Math.PI * 2)
      ctx.fillStyle = h.fresh ? 'rgba(94, 242, 208, 0.95)' : 'rgba(94, 242, 208, 0.6)'
      ctx.fill()
      ctx.strokeStyle = h.fresh ? '#ffffff' : 'rgba(255, 255, 255, 0.7)'
      ctx.lineWidth = 1.5
      ctx.stroke()
      const img = h.icon ? icon(h.icon) : null
      if (img?.complete) {
        const big = size * (h.fresh ? 1.15 : 0.95)
        ctx.drawImage(img, x - big / 2, y - big / 2, big, big)
      }
    }
  }
  // Pets' spawns: dots in their colour.
  for (const pet of pets.value) {
    ctx.fillStyle = pet.color
    ctx.strokeStyle = '#09090b'
    ctx.lineWidth = 1.5
    for (const p of pet.points) {
      const [x, y] = at(p)
      if (!inside([x, y], 6)) continue
      ctx.beginPath()
      ctx.arc(x, y, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
  // Hidden Cubes: golden diamonds (aquamarine for a Large one).
  if (cfg.value.cubes) {
    for (const cube of store.cubes) {
      const [x, y] = at(cube.position)
      if (!inside([x, y], 10)) continue
      ctx.beginPath()
      ctx.moveTo(x, y - 9)
      ctx.lineTo(x + 8, y)
      ctx.lineTo(x, y + 9)
      ctx.lineTo(x - 8, y)
      ctx.closePath()
      ctx.fillStyle = isLargeCube(cube) ? LARGE_CUBE_COLOR : '#fbbf24'
      ctx.strokeStyle = isLargeCube(cube) ? '#064e43' : '#78350f'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
    }
  }
  // The nearest node that just respawned (else the nearest up; the settings set what comes first): its name, how far and an arrow to it, along the bottom.
  const near = cfg.value.gatherables && store.settings.gatherables.arrow ? pointTo(liveNodeList.value, store.nearby.position, { priority: store.settings.gatherables.priority, freshFirst: store.settings.gatherables.arrowFresh }) : null
  if (near) {
    const text = near.live.fresh ? `${near.live.name} spawned` : near.live.name
    const dist = `${Math.round(near.distance / 100)} m ${near.direction}`
    ctx.font = '600 11px Inter Variable, Segoe UI, sans-serif'
    const bar = Math.min(W - 8, 30 + ctx.measureText(text).width + 8 + ctx.measureText(dist).width + 12)
    const x0 = (W - bar) / 2
    const y0 = H - 26
    ctx.fillStyle = 'rgba(9, 9, 11, 0.82)'
    const tint = near.live.fresh ? '#5ef2d0' : '#d4d4d8'
    ctx.strokeStyle = near.live.fresh ? 'rgba(94, 242, 208, 0.6)' : 'rgba(212, 212, 216, 0.4)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(x0, y0, bar, 20, 6)
    ctx.fill()
    ctx.stroke()
    // The arrow points along the bearing (north is up on the map).
    ctx.save()
    ctx.translate(x0 + 14, y0 + 10)
    ctx.rotate((near.angle * Math.PI) / 180)
    ctx.fillStyle = tint
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(5.5, 6)
    ctx.lineTo(0, 3.2)
    ctx.lineTo(-5.5, 6)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    ctx.textAlign = 'left'
    ctx.fillStyle = tint
    ctx.fillText(text, x0 + 28, y0 + 14)
    ctx.textAlign = 'right'
    ctx.fillText(dist, x0 + bar - 8, y0 + 14)
  }
  // Where you last died, in this zone: a skull.
  const death = store.pvpStats.death
  if (death && death.place.world === worldId.value) {
    const [x, y] = at(death.place.position)
    if (inside([x, y], 20)) drawSkull(ctx, x, y, 22)
  }
  // Enemies: pins with their names, red when they can attack you, grey when not (PvP off, outside the Abyss).
  if (cfg.value.enemies) {
    const abyss = world.value?.group === 'abyss'
    ctx.font = '600 11px Inter Variable, Segoe UI, sans-serif'
    ctx.textAlign = 'center'
    for (const enemy of store.enemies) {
      if (!enemy.position) continue
      const [x, y] = at(enemy.position)
      if (!inside([x, y], 40)) continue
      ctx.beginPath()
      ctx.arc(x, y - 14, 6, Math.PI * 0.85, Math.PI * 2.15)
      ctx.lineTo(x, y)
      ctx.closePath()
      const threat = canAttack(enemy, abyss)
      ctx.fillStyle = threat ? '#ef4444' : '#9ca3af'
      ctx.strokeStyle = threat ? '#450a0a' : '#1f2937'
      ctx.lineWidth = 1.5
      ctx.fill()
      ctx.stroke()
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.strokeText(enemy.name, x, y - 24)
      ctx.fillStyle = threat ? '#fecaca' : '#e5e7eb'
      ctx.fillText(enemy.name, x, y - 24)
    }
  }
}
watch([() => placed.value?.m, found, gatherables, pets, () => store.cubes, liveNodeList, () => store.enemies, () => store.pvpStats.death, cfg, capture], draw)

// ---- the loop, and what the Map page shows ------------------------------------------------------

let reported = ''
function report(): void {
  const state: GameMapState = {
    status: !world.value ? 'nomap' : found.value ? 'found' : 'searching',
    world: worldId.value,
    inliers: found.value ? lastInliers : 0,
    score: found.value && lastScore !== undefined ? Math.round(lastScore * 100) : undefined,
    ms: lastMs,
    detail: detail.value,
    mode: lastMode,
    // A plain copy: a reactive one cannot be sent to the app (and every report after the first problem failed).
    error: lastError.value ? { ...lastError.value } : null,
    capture: capture.value,
    pictures,
  }
  const key = JSON.stringify(state)
  // The dashboard requests the preview only while inspecting this map.
  const withPreview = preview !== null
  if (key === reported && !withPreview) return
  reported = key

  api.invoke('gamemap:report', withPreview ? { ...state, preview } : state).catch((err: unknown) => {
    // Said once: Map V2 shows nothing new while this fails.
    if (!reportFailed) note(`report to Map V2 failed: ${String(err)}`)
    reportFailed = true
  })
  preview = null
}
let reportFailed = false
let encoding = false
const stopPreview = api.on('gamemap:preview', async () => {
  if (encoding) return
  encoding = true
  try {
    await makePreview()
    report()
  } catch {
    // Another request follows while visible.
  } finally {
    encoding = false
  }
})

/** Once a minute in the map log: how it went. */
const modes = new Map<string, number>()
let statsTimer: ReturnType<typeof setInterval> | null = null
function logStats(): void {
  const list = [...modes.entries()].map(([m, n]) => `${m} ${n}`).join(', ')
  note(`last minute: ${list || 'no pictures'}; capture ${capture.value}, ${detail.value} map, zone ${worldId.value ?? '?'}`)
  modes.clear()
}

let snapTimer: ReturnType<typeof setInterval> | null = null
let tickTimer: ReturnType<typeof setInterval> | null = null
/** Redraws while a node that just respawned is on show: its ring spreads out. */
let pulseTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  snapTimer = setInterval(snap, FRAME_MS)
  pulseTimer = setInterval(() => {
    if (found.value && liveNodeList.value.some((l) => l.fresh)) draw()
  }, 100)
  tickTimer = setInterval(() => {
    now.value = Date.now()
    report()
  }, 250)
  note(`overlay opened (${window.innerWidth}x${window.innerHeight})`)
  // Once the settings are in: the region is the overlay's own, and the log should say which.
  const start = (): void => void retryCapture()
  if (store.ready) start()
  else {
    const stop = watch(
      () => store.ready,
      (ok) => {
        if (!ok) return
        stop()
        start()
      },
    )
  }
  statsTimer = setInterval(logStats, 60_000)
})
onBeforeUnmount(() => {
  if (snapTimer) clearInterval(snapTimer)
  if (statsTimer) clearInterval(statsTimer)
  if (tickTimer) clearInterval(tickTimer)
  if (pulseTimer) clearInterval(pulseTimer)
  for (const track of stream?.getTracks() ?? []) track.stop()
  stopPreview()
  worker.terminate()
  video.remove()
})
</script>

<template>
  <canvas ref="canvas" class="pointer-events-none fixed inset-0 size-full" />
</template>
