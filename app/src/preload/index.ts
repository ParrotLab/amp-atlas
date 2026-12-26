import { contextBridge, ipcRenderer } from 'electron'
import type { AskServer } from '../shared/api/calls'
import type { NewSystem } from '../shared/company/newSystem'
import type { Guardrails, Person } from '../shared/company/schema'
import type { SyncProgress } from '../shared/company/membership'
import type { LiveEvent } from '../shared/api/types'
import type { CloudWork } from '../shared/drafts/cloud'
import type { ClashChoice } from '../shared/drafts/liveUpdate'

const api = {
  fs: {
    readDirectory: (path: string) => ipcRenderer.invoke('fs:readDirectory', path),
    readFile: (path: string) => ipcRenderer.invoke('fs:readFile', path),
    writeFile: (path: string, content: string, expected?: string) => ipcRenderer.invoke('fs:writeFile', path, content, expected),
    stat: (path: string) => ipcRenderer.invoke('fs:stat', path),
    watch: (path: string) => ipcRenderer.invoke('fs:watch', path),
    unwatch: () => ipcRenderer.invoke('fs:unwatch'),
    mkdir: (path: string) => ipcRenderer.invoke('fs:mkdir', path),
    createFile: (path: string, content: string) => ipcRenderer.invoke('fs:createFile', path, content),
    move: (from: string, to: string) => ipcRenderer.invoke('fs:move', from, to),
    delete: (path: string) => ipcRenderer.invoke('fs:delete', path),
    listFolders: (root: string) => ipcRenderer.invoke('fs:listFolders', root),
    listFiles: (root: string) => ipcRenderer.invoke('fs:listFiles', root),
    onChanged: (cb: (paths: string[]) => void) => {
      const handler = (_e: unknown, paths: string[]) => cb(paths)
      ipcRenderer.on('fs:changed', handler)
      return () => ipcRenderer.removeListener('fs:changed', handler)
    },
  },
  dialog: {
    selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  },
  git: {
    status: (repoPath: string) => ipcRenderer.invoke('git:status', repoPath),
    log: (repoPath: string, maxCount?: number) => ipcRenderer.invoke('git:log', repoPath, maxCount),
    save: (repoPath: string, message: string) => ipcRenderer.invoke('git:save', repoPath, message),
    publish: (repoPath: string) => ipcRenderer.invoke('git:publish', repoPath),
    mergePR: (repoPath: string, prNumber: number) => ipcRenderer.invoke('git:mergePR', repoPath, prNumber),
    latestReview: (repoPath: string, prNumber: number) => ipcRenderer.invoke('git:latestReview', repoPath, prNumber),
    updatePR: (repoPath: string, prNumber: number, title: string, body: string, reviewers: string[]) => ipcRenderer.invoke('git:updatePR', repoPath, prNumber, title, body, reviewers),
    updateFromLive: (repoPath: string) => ipcRenderer.invoke('git:updateFromLive', repoPath),
    refreshMain: (repoPath: string) => ipcRenderer.invoke('git:refreshMain', repoPath),
    createPR: (repoPath: string, title: string, body: string, reviewers: string[]) => ipcRenderer.invoke('git:createPR', repoPath, title, body, reviewers),
    convertPrToDraft: (repoPath: string, num: number) => ipcRenderer.invoke('git:convertPrToDraft', repoPath, num),
    markPrReady: (repoPath: string, num: number) => ipcRenderer.invoke('git:markPrReady', repoPath, num),
    listAdoptableBranches: (repoPath: string) => ipcRenderer.invoke('git:listAdoptableBranches', repoPath),
    deleteBranch: (repoPath: string, branch: string) => ipcRenderer.invoke('git:deleteBranch', repoPath, branch),
    discard: (repoPath: string) => ipcRenderer.invoke('git:discard', repoPath),
    prStatus: (repoPath: string) => ipcRenderer.invoke('git:prStatus', repoPath),
    checkMerged: (repoPath: string) => ipcRenderer.invoke('git:checkMerged', repoPath),
    listPRs: (repoPath: string) => ipcRenderer.invoke('git:listPRs', repoPath),
    publishedDraft: (repoPath: string, branch: string) => ipcRenderer.invoke('git:publishedDraft', repoPath, branch),
    prDiff: (repoPath: string, prNumber: number) => ipcRenderer.invoke('git:prDiff', repoPath, prNumber),
    fileWatchers: (repoPath: string, relPath: string) => ipcRenderer.invoke('git:fileWatchers', repoPath, relPath),
    reviewRequestCount: (repoPath: string, login: string) => ipcRenderer.invoke('git:reviewRequestCount', repoPath, login),
    prFileDiff: (repoPath: string, prNumber: number, filePath: string) => ipcRenderer.invoke('git:prFileDiff', repoPath, prNumber, filePath),
    prFileContent: (repoPath: string, prNumber: number, filePath: string) => ipcRenderer.invoke('git:prFileContent', repoPath, prNumber, filePath),
    reviewPR: (repoPath: string, prNumber: number, action: string, body: string) => ipcRenderer.invoke('git:reviewPR', repoPath, prNumber, action, body),
    hasUnpublishedWork: (repoPath: string) => ipcRenderer.invoke('git:hasUnpublishedWork', repoPath),
    resyncFromLive: (repoPath: string) => ipcRenderer.invoke('git:resyncFromLive', repoPath),
  },
  drafts: {
    list: (system: string) => ipcRenderer.invoke('drafts:list', system),
    open: (system: string, branch: string) => ipcRenderer.invoke('drafts:open', system, branch),
    create: (system: string, name: string) => ipcRenderer.invoke('drafts:create', system, name),
    moveChanges: (system: string, name: string) => ipcRenderer.invoke('drafts:moveChanges', system, name),
    putAway: (system: string, branch: string) => ipcRenderer.invoke('drafts:putAway', system, branch),
    findCloudWork: (system: string, work: CloudWork[]) => ipcRenderer.invoke('drafts:findCloudWork', system, work),
    bringIn: (folder: string, apply: boolean) => ipcRenderer.invoke('drafts:bringIn', folder, apply),
    clash: (folder: string) => ipcRenderer.invoke('drafts:clash', folder),
    settle: (folder: string, versions: { live: string; draft: string }, choices: ClashChoice[]) => ipcRenderer.invoke('drafts:settle', folder, versions, choices),
  },
  claude: {
    installed: () => ipcRenderer.invoke('claude:installed'),
    open: (folder: string, which: 'desktop' | 'terminal', text: string) => ipcRenderer.invoke('claude:open', folder, which, text),
    startInCloud: (folder: string, request: string, path?: string) => ipcRenderer.invoke('claude:startInCloud', folder, request, path),
    showFolder: (folder: string) => ipcRenderer.invoke('claude:showFolder', folder),
  },
  system: {
    adoptFolders: (paths: string[]) => ipcRenderer.invoke('system:adoptFolders', paths),
    forgetFolder: (path: string) => ipcRenderer.invoke('system:forgetFolder', path),
    read: (folder: string) => ipcRenderer.invoke('system:read', folder),
    search: (folder: string, query: string) => ipcRenderer.invoke('system:search', folder, query),
    work: (folder: string) => ipcRenderer.invoke('system:work', folder),
    planning: (folder: string) => ipcRenderer.invoke('system:planning', folder),
    draftChanges: (folder: string) => ipcRenderer.invoke('system:draftChanges', folder),
    reviewCheck: (folder: string, number: number) => ipcRenderer.invoke('system:reviewCheck', folder, number),
    submitCheck: (folder: string) => ipcRenderer.invoke('system:submitCheck', folder),
    standards: (folder: string) => ipcRenderer.invoke('system:standards', folder),
    capabilities: (repoPath: string) => ipcRenderer.invoke('system:capabilities', repoPath),
  },
  diagnostics: {
    recent: () => ipcRenderer.invoke('diagnostics:recent'),
    reveal: () => ipcRenderer.invoke('diagnostics:reveal'),
    log: (message: string) => ipcRenderer.send('diagnostics:log', message),
  },
  auth: {
    startDeviceFlow: () => ipcRenderer.invoke('auth:startDeviceFlow'),
    pollToken: (deviceCode: string, interval: number) => ipcRenderer.invoke('auth:pollToken', deviceCode, interval),
    identity: () => ipcRenderer.invoke('auth:identity'),
    status: () => ipcRenderer.invoke('auth:status'),
    signOut: () => ipcRenderer.invoke('auth:signOut'),
  },
  server: {
    ask: ((call, ...args) => ipcRenderer.invoke('server:ask', call, ...args)) as AskServer,
    listen: () => ipcRenderer.invoke('server:listen'),
    onLive: (cb: (event: LiveEvent['event'], what?: string) => void) => {
      const heard = (_: unknown, event: LiveEvent['event'], what?: string) => cb(event, what)
      ipcRenderer.on('server:live', heard)
      return () => { ipcRenderer.removeListener('server:live', heard) }
    },
  },
  company: {
    status: () => ipcRenderer.invoke('company:status'),
    team: () => ipcRenderer.invoke('company:team'),
    join: (repo: string) => ipcRenderer.invoke('company:join', repo),
    sync: (addedFolders: string[]) => ipcRenderer.invoke('company:sync', addedFolders),
    showFolder: () => ipcRenderer.invoke('company:showFolder'),
    repos: () => ipcRenderer.invoke('company:repos'),
    look: (repo: string) => ipcRenderer.invoke('company:look', repo),
    addSystem: (system: NewSystem) => ipcRenderer.invoke('company:addSystem', system),
    settings: () => ipcRenderer.invoke('company:settings'),
    changeGuardrails: (wanted: Guardrails) => ipcRenderer.invoke('company:changeGuardrails', wanted),
    addPerson: (person: Person) => ipcRenderer.invoke('company:addPerson', person),
    changePerson: (person: Person) => ipcRenderer.invoke('company:changePerson', person),
    removePerson: (login: string) => ipcRenderer.invoke('company:removePerson', login),
    onProgress: (cb: (progress: SyncProgress) => void) => {
      const handler = (_e: unknown, progress: SyncProgress) => cb(progress)
      ipcRenderer.on('company:progress', handler)
      return () => ipcRenderer.removeListener('company:progress', handler)
    },
  },
  github: {
    collaborators: (repoPath: string) => ipcRenderer.invoke('github:collaborators', repoPath),
  },
  app: {
    version: () => ipcRenderer.invoke('app:version'),
    /** The page a link asked for, if there's one waiting. */
    waitingPage: () => ipcRenderer.invoke('app:waitingPage'),
    onPageWaiting: (cb: () => void) => {
      const handler = () => cb()
      ipcRenderer.on('app:pageWaiting', handler)
      return () => ipcRenderer.removeListener('app:pageWaiting', handler)
    },
  }
}

contextBridge.exposeInMainWorld('api', api)
