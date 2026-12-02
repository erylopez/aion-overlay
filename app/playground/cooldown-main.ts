import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import '@/assets/main.css'
import CooldownPage from '@/pages/CooldownPage.vue'
import { useApp } from '@/stores/app.ts'
import { installStub, setSetting, getSettings } from './stub.ts'

// The cooldown widgets: http://localhost:5199/cooldown.html  (?style=glow|pulse|border|flash|none)
installStub()
const params = new URLSearchParams(location.search)
const SKILLS = [
  { skill: 11_110_000, charges: 2, size: 56, position: null }, // Focused Block: 2 charges
  { skill: 11_190_000, charges: 1, size: 56, position: null }, // on cooldown
  { skill: 11_250_000, charges: 1, size: 56, position: null }, // ready
  { skill: 11_260_000, charges: 1, size: 80, position: null }, // big, on cooldown
]
setSetting('cooldowns', { ...getSettings().cooldowns, enabled: true, style: params.get('style') ?? 'glow' })
const pinia = createPinia()
const root = document.getElementById('widgets')!
for (const s of SKILLS) {
  const el = document.createElement('div')
  root.append(el)
  createApp({ render: () => h(CooldownPage, { skill: s.skill }) }).use(pinia).mount(el)
}
void useApp(pinia).init().then(() => {
  const store = useApp(pinia)
  // Kept under the character playing, as the app does.
  setSetting('cooldowns', { ...getSettings().cooldowns, characters: { [store.cooldownKey!]: { items: SKILLS, seen: [] } } })
  const t = Date.now()
  store.cooldowns = {
    11_110_000: { ends: [t + 7_400], duration: 12_000 },
    11_190_000: { ends: [t + 8_400], duration: 14_100 },
    11_260_000: { ends: [t + 31_000], duration: 46_100 },
  }
})
