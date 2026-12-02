/**
 * The object templates of the gathering nodes the game sends as they come into view (`34 36`),
 * by what they are. From another overlay's author (only Sapphire played through by them); on
 * Odyle 1500000 and Orichalcum 1500004 our own logs agree: each lands within 2-4 m of that
 * resource's point on the map. `id` is the resource's id in gatherables.json, null for the ones
 * the map has no icons for yet.
 */
export interface NodeKind {
  name: string
  id: string | null
  templates: number[]
}

export const NODE_KINDS: NodeKind[] = [
  { name: 'Empyrean Trace', id: null, templates: [1200860, 1200865, 1200868] },
  { name: 'Odyle', id: 'odyle', templates: [1500000, 1500001, 1500002, 1500003, 1500062, 1500063, 1550000, 1550001, 1550002, 1550003, 1550062, 1550063, 1590001, 1590002] },
  { name: 'Orichalcum', id: 'orichalcum-ore', templates: [1500004, 1500005, 1500006, 1500007, 1550004, 1550005, 1550006, 1550007] },
  { name: 'Ruko', id: null, templates: [1500008] },
  { name: 'Fess', id: null, templates: [1500009] },
  { name: 'Remi', id: null, templates: [1500010] },
  { name: 'Linon', id: null, templates: [1500011] },
  { name: 'Yggdrasil', id: 'yggdrasil-log', templates: [1500012, 1500013, 1500014, 1500015] },
  { name: 'Silver', id: null, templates: [1500016, 1550016] },
  { name: 'Gold', id: null, templates: [1500017, 1550017] },
  { name: 'Platinum', id: null, templates: [1500018, 1550018] },
  { name: 'Mithril', id: null, templates: [1500019, 1550019] },
  { name: 'Sapphire', id: 'sapphire-gemstone', templates: [1500020, 1500031, 1550020, 1550031] },
  { name: 'Diamond', id: 'diamond-gemstone', templates: [1500021, 1500029, 1550021, 1550029] },
  { name: 'Ruby', id: 'ruby-gemstone', templates: [1500022, 1500030, 1550022, 1550030] },
  { name: 'Aquamarine', id: null, templates: [1500023, 1550023] },
  { name: 'Zircon', id: null, templates: [1500024, 1550024] },
  { name: 'Topaz', id: null, templates: [1500025, 1550025] },
  { name: 'Garnet', id: null, templates: [1500026, 1550026] },
  { name: 'Lazuli', id: null, templates: [1500027, 1550027] },
  { name: 'Moonstone', id: null, templates: [1500028, 1550028] },
  { name: 'Aria', id: 'aria', templates: [1500032, 1500034, 1500036, 1500038] },
  { name: 'Targena', id: 'targena', templates: [1500033, 1500035, 1500037, 1500039] },
  { name: 'Mela', id: 'mela', templates: [1500040] },
  { name: 'Coriolus', id: 'coriolus', templates: [1500041] },
  { name: 'Inina', id: 'inina', templates: [1500042] },
  { name: 'Cypri', id: 'cypri', templates: [1500043, 1500061] },
  { name: 'Kukuru', id: 'kukuru', templates: [1500045] },
  { name: 'Omblic', id: null, templates: [1500046] },
  { name: 'Modida', id: null, templates: [1500047] },
  { name: 'Venera', id: null, templates: [1500048] },
  { name: 'Wiki', id: null, templates: [1500049] },
  { name: 'Luum', id: null, templates: [1500051] },
  { name: 'Zeyla', id: null, templates: [1500052] },
  { name: 'Afari', id: null, templates: [1500053] },
  { name: 'Ruta', id: null, templates: [1500054] },
  { name: 'Triora', id: null, templates: [1500055] },
  { name: 'Perer', id: null, templates: [1500057] },
  { name: 'Pleuro', id: null, templates: [1500058] },
  { name: 'Esosa', id: null, templates: [1500060] },
  { name: 'Lapageria', id: null, templates: [1550008] },
  { name: 'Zoot', id: null, templates: [1550009] },
  { name: 'Xilix', id: null, templates: [1550010] },
  { name: 'Anathe', id: null, templates: [1550011] },
  { name: 'Asvata', id: 'asvata-log', templates: [1550012, 1550013, 1550014, 1550015] },
  { name: 'Azpha', id: 'azpha', templates: [1550032, 1550034, 1550036, 1550038] },
  { name: 'Calendula', id: 'calendula', templates: [1550033, 1550035, 1550037, 1550039] },
  { name: 'Raydam', id: 'raydam', templates: [1550040] },
  { name: 'Morfa', id: 'morfa', templates: [1550041] },
  { name: 'Conide', id: 'conide', templates: [1550042] },
  { name: 'Pujery', id: 'pujery', templates: [1550043, 1550061] },
  { name: 'Ohkra', id: 'ohkra', templates: [1550045] },
  { name: 'Kirka', id: null, templates: [1550046] },
  { name: 'Blueta', id: null, templates: [1550047] },
  { name: 'Blicora', id: null, templates: [1550048] },
  { name: 'Vinna', id: null, templates: [1550049] },
  { name: 'Pressa', id: null, templates: [1550051] },
  { name: 'Rogen', id: null, templates: [1550052] },
  { name: 'Kisaki', id: null, templates: [1550053] },
  { name: 'Chikra', id: null, templates: [1550054] },
  { name: 'Zeller', id: null, templates: [1550055] },
  { name: 'Vigen', id: null, templates: [1550057] },
  { name: 'Jardine', id: null, templates: [1550058] },
  { name: 'Carpen', id: null, templates: [1550060] },
]

const BY_TEMPLATE = new Map<number, NodeKind>(NODE_KINDS.flatMap((k) => k.templates.map((t) => [t, k] as const)))

/** What a node template is; null for one that is not a known resource. */
export const nodeKind = (template: number): NodeKind | null => BY_TEMPLATE.get(template) ?? null
