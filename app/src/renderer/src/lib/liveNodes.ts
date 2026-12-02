/**
 * Gathering nodes in view (the engine's `nodes`): which are up right now, which just respawned,
 * and the nearest fresh one with its bearing. Positions are the map data's (x, -y), like yours.
 */
import { computed, ref, type ComputedRef } from 'vue'
import type { GatherData } from '@/lib/gatherables.ts'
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

export interface PointOptions {
  /** Resources (ids) pointed at before any other, whatever the distance. */
  priority: string[]
  /** A node that just respawned before a nearer one. */
  freshFirst: boolean
}

/**
 * The node to point at: among the priority resources when one is up, then (if asked) one that just
 * respawned, and the nearest of those. Null without a node, or without your position.
 */
export function pointTo(list: LiveNode[], you: [number, number] | null, opts: PointOptions): NodeBearing | null {
  if (!you) return null
  let best: NodeBearing | null = null
  for (const live of list) {
    const dx = live.node.position[0] - you[0]
    const dy = live.node.position[1] - you[1]
    const distance = Math.hypot(dx, dy)
    const rank = (n: LiveNode): number => (n.gatherId && opts.priority.includes(n.gatherId) ? 2 : 0) + (opts.freshFirst && n.fresh ? 1 : 0)
    if (best && (rank(best.live) > rank(live) || (rank(best.live) === rank(live) && distance >= best.distance))) continue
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

/** A node that is up, as the maps highlight it (the freshest stand out): its resource's icon, on that resource's own point. */
export interface Highlight {
  /** Game position (x, -y), moved onto the map's point for that resource when one is near. */
  position: [number, number]
  /** The resource's icon, relative to index.html; null when the map has none for it. */
  icon: string | null
  name: string
  /** Respawned within the last few minutes (the others are merely up now). */
  fresh: boolean
}

/** The node's position is a few metres off the map's point for it: the highlight goes on the point. */
const SNAP_UNITS = 1000

export function highlights(list: LiveNode[], data: GatherData | null, world: number | null): Highlight[] {
  const out: Highlight[] = []
  for (const l of list) {
    const type = l.gatherId ? data?.types.find((g) => g.id === l.gatherId) : undefined
    let position = l.node.position
    if (type && world !== null) {
      let best = SNAP_UNITS
      for (const p of type.zones[world] ?? []) {
        const d = Math.hypot(p[0] - position[0], p[1] - position[1])
        if (d < best) {
          best = d
          position = p
        }
      }
    }
    out.push({ position, icon: type?.icon ?? null, name: l.name, fresh: l.fresh })
  }
  return out
}
