import type { SystemAbout } from '../../../shared/company/about'
import { forgetEverySystem } from '../../hooks/useEverySystem'
import { forgetWork } from '../../hooks/useWork'
import { forgetStarted } from '../../planning/usePlanDraft'
import { forgetPlanning } from '../../planning/usePlanning'
import { saveSystems } from '../../utils/systemStore'
import { forgetLook } from '../Planning'
import { createFakeApi, ROOT } from './fakeApi'

/** An ISO date some days from now. */
export const inDays = (days: number): string => {
  const at = new Date()
  at.setDate(at.getDate() + days)
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
}
const ABOUT: SystemAbout = {
  summary: 'Bread and the shop.', color: '#A34A00', icon: 'rocket', manager: 'riley',
  subSystems: [{ id: 'baking', name: 'Baking', manager: 'riley', alsoCalled: [] }],
}

/** A made-up bakery's plans: two breakthroughs, and projects that are late, stuck, planned and done. */
export const PLANS = (): Record<string, string> => ({
  'work/breakthroughs/sell-out-by-noon/breakthrough.md': `---\nstatus: In progress\nsystems: [Demo System]\nowners: [Riley Stone, Sam]\nquarter: Q1 2027\nnow: 72%\ntarget: 80%\nby: 2027-03-31\nmeasure: Loaves sold before noon, from the till\nlinks:\n  - "[Till report](https://till.example.com/report)"\n---\n\n# Sell out by noon\n\n## The breakthrough\n\nSell four of every five loaves before noon.\n\n## Why now\n\nBread that’s left at closing is thrown away.\n\n## What’s in the way, in order\n\n1. The first batch is late.\n2. Nobody knows what sold yesterday.\n`,
  'work/breakthroughs/try-delivery/breakthrough.md': '---\nstatus: Proposed\nquarter: Q1 2027\n---\n\n# Would people pay for delivery?\n',
  'work/projects/earlier-ovens/README.md': `---\nowner: Casey Lin\nstatus: In progress\nbreakthrough: sell-out-by-noon\nstage: AI-ify\nstarted: ${inDays(-20)}\nends: ${inDays(-3)}\nlinks:\n  - "[Oven rota](https://rota.example.com/ovens)"\n---\n\n# Start the ovens earlier\n`,
  'work/projects/earlier-ovens/pitch.md': '# Pitch: Start the ovens earlier\n\n## Problem\n\nThe first batch is ready at nine, and the queue starts at eight.\n',
  'work/projects/earlier-ovens/plan.md': '# Plan: Start the ovens earlier\n\n## Approach\n\nMove one oven first, then the rest.\n\n## What has to get done\n\n- [x] Ask who can start at five\n- [ ] Write the new opening steps\n- [ ] Try it for one week\n\n## Not in this project\n\nBuying another oven.\n',
  'work/projects/earlier-ovens/updates.md': `# Updates: Start the ovens earlier\n\n## ${inDays(-2)}\n\n**Status:** At risk\n**What changed:** The first oven starts at five now. The other two are still at six.\n**Next:** Agree on who opens on Mondays.\n\n## ${inDays(-9)}\n\n**Status:** On track\n**What changed:** Two people said yes to starting early.\n**Confirmed by:** Casey Lin\n`,
  'work/projects/count-sales/README.md': '---\nowner: Sam\nstatus: In progress\nbreakthrough: Sell out by noon\n---\n\n# Count what sold yesterday\n',
  'work/projects/count-sales/updates.md': `# Updates\n\n## ${inDays(-1)}\n\n**Status:** On track\n**What changed:** The till sends its numbers every night.\n**Confirmed by:** Sam\n`,
  'work/projects/bike-delivery/README.md': '---\nstatus: Proposed\nbreakthrough: try-delivery\n---\n\n# Try delivery by bike\n',
  'work/projects/new-sign/README.md': '---\nowner: Riley Stone\nstatus: Done\n---\n\n# A new sign for the door\n',
})

export function planningWorld() {
  localStorage.clear()
  forgetEverySystem(); forgetWork(); forgetPlanning(); forgetLook(); forgetStarted()
  saveSystems([{ id: 'demo', name: 'Demo System', folderPath: ROOT, icon: 'book', gradient: '' }])
  const { api, world } = createFakeApi()
  Object.assign(world.branches.main, PLANS())
  const read = api.system.read.getMockImplementation()!
  api.system.read.mockImplementation(async folder => ({ ...await read(folder), id: 'demo', about: ABOUT }))
  api.company.team.mockResolvedValue({
    stalledAfterDays: 7, jobsNeedProject: false, gates: [],
    planning: { mostActiveProjects: 5, briefs: { system: 'demo', folder: 'reference/briefs' }, assistant: { name: 'Pip', link: 'https://chat.example.com/pip' } },
    people: [
      { login: 'riley', name: 'Riley Stone', role: 'admin', systems: ['demo'] },
      { login: 'sam', name: 'Sam', role: 'manager', systems: ['demo'] },
      { login: 'casey', name: 'Casey Lin', role: 'manager', systems: ['demo'] },
    ],
  })
  // The drafts on this computer, as the main process finds them.
  api.system.work.mockImplementation(async () => ({
    ok: true, projects: [],
    drafts: [...world.folders].map(branch => ({
      branch, changedAt: new Date().toISOString(), files: Object.keys(world.branches[branch]).filter(f => world.branches[branch][f] !== world.branches.main[f]),
    })),
    published: [{ id: 'p1', title: 'New rota for the first oven', by: 'sam', at: `${inDays(-4)}T09:00:00Z`, files: ['work/projects/earlier-ovens/rota.md'] }],
  }))
  return { api, world }
}
