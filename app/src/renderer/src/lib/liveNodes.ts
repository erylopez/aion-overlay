/**
 * Gathering nodes in view (the engine's `nodes`): which are up right now, which just respawned,
 * and the nearest fresh one with its bearing. Positions are the map data's (x, -y), like yours.
 */
import { computed, ref, type ComputedRef } from 'vue'
import { useApp } from '@/stores/app.ts'
import { nodeKind } from '@shared/gatherNodes.ts'
import { FRESH_NODE_MS, type GatherNode } from '@shared/tracker.ts'

export interface LiveNode {
  node: GatherNode
  name: string
  /** The resource's id in gatherables.json (its icon), when the map has it. */
  gatherId: string | null
  /** Respawned within the last few minutes. */
  fresh: boolean
}

/**
 * The nodes worth showing: known resources, only those pinned when some are (like the map's icons).
 * `now` is the clock the freshness is read against.
 */
export function liveNodes(nodes: GatherNode[], pinned: string[], now: number): LiveNode[] {
  const out: LiveNode[] = []
  for (const node of nodes) {
    const kind = nodeKind(node.template)
    if (!kind) continue
    if (pinned.length && !(kind.id && pinned.includes(kind.id))) continue
    out.push({ node, name: kind.name, gatherId: kind.id, fresh: node.createdAt !== null && now - node.createdAt < FRESH_NODE_MS })
  }
  return out
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

export interface NodeBearing {
  live: LiveNode
  /** Game units (centimetres). */
  distance: number
  direction: (typeof COMPASS)[number]
  /** Degrees clockwise from north (up on the maps). */
  angle: number
}

/** The nearest fresh node, with how far and which way; null without one, or without your position. */
export function nearestFresh(list: LiveNode[], you: [number, number] | null): NodeBearing | null {
  if (!you) return null
  let best: NodeBearing | null = null
  for (const live of list) {
    if (!live.fresh) continue
    const dx = live.node.position[0] - you[0]
    const dy = live.node.position[1] - you[1]
    const distance = Math.hypot(dx, dy)
    if (best && distance >= best.distance) continue
    const angle = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
    best = { live, distance, direction: COMPASS[Math.round(angle / 45) % 8]!, angle }
  }
  return best
}

/** A clock the freshness is read against: a node stops being fresh while the page is open. */
const clock = ref(Date.now())
let ticking = false

/** The live nodes as a computed, kept up to date with the clock. */
export function useLiveNodes(): ComputedRef<LiveNode[]> {
  const store = useApp()
  if (!ticking) {
    ticking = true
    setInterval(() => (clock.value = Date.now()), 10_000)
  }
  return computed(() => liveNodes(store.nodes, store.settings.gatherables.pinned, clock.value))
}
