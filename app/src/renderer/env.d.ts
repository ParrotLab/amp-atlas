declare module '*.css' {
  const css: string
  export default css
}

declare module '*?raw' {
  const src: string
  export default src
}

declare module '*.svg' {
  const src: string
  export default src
}

declare module '*.png' {
  const src: string
  export default src
}

interface FileEntry {
  name: string
  isDirectory: boolean
  path: string
}

interface FsResult<T = unknown> {
  ok: boolean
  error?: string
  entries?: T[]
  content?: string
  stats?: {
    size: number
    isDirectory: boolean
    modified: string
    created: string
  }
}

interface GitStatus {
  current: string | null
  tracking: string | null
  ahead: number
  behind: number
  staged: string[]
  modified: string[]
  not_added: string[]
  deleted: string[]
  renamed: { from: string; to: string }[]
  conflicted: string[]
  isClean: boolean
}

interface GitLogEntry {
  hash: string
  date: string
  message: string
  author_name: string
}

interface ElectronAPI {
  fs: {
    readDirectory: (path: string) => Promise<FsResult<FileEntry>>
    readFile: (path: string) => Promise<FsResult>
    /** With `expected`, a file that says anything else is left alone, and `changed` is what it says now. */
    writeFile: (path: string, content: string, expected?: string) => Promise<{ ok: boolean; error?: string; changed?: string; gone?: boolean }>
    stat: (path: string) => Promise<FsResult>
    watch: (path: string) => Promise<{ ok: boolean; error?: string }>
    unwatch: () => Promise<{ ok: boolean }>
    onChanged: (cb: (paths: string[]) => void) => () => void
    mkdir: (path: string) => Promise<{ ok: boolean; error?: string }>
    createFile: (path: string, content: string) => Promise<{ ok: boolean; error?: string }>
    move: (from: string, to: string) => Promise<{ ok: boolean; error?: string }>
    delete: (path: string) => Promise<{ ok: boolean; error?: string }>
    listFolders: (root: string) => Promise<{ ok: boolean; error?: string; folders: string[] }>
    listFiles: (root: string) => Promise<{ ok: boolean; error?: string; files: string[] }>
  }
  dialog: {
    selectFolder: () => Promise<{ ok: boolean; canceled?: boolean; path?: string }>
  }
  git: {
    status: (repoPath: string) => Promise<{ ok: boolean; error?: string; status?: GitStatus }>
    log: (repoPath: string, maxCount?: number) => Promise<{ ok: boolean; error?: string; log?: GitLogEntry[] }>
    save: (repoPath: string, message: string) => Promise<{ ok: boolean; error?: string; summary?: { changes: number; insertions: number; deletions: number } }>
    publish: (repoPath: string) => Promise<{ ok: boolean; error?: string }>
    mergePR: (repoPath: string, prNumber: number) => Promise<{ ok: boolean; error?: string }>
    latestReview: (repoPath: string, prNumber: number) => Promise<{ ok: boolean; review: { state: string; body: string; authorName: string } | null; error?: string }>
    updatePR: (repoPath: string, prNumber: number, title: string, body: string, reviewers: string[]) => Promise<{ ok: boolean; error?: string }>
    updateFromLive: (repoPath: string) => Promise<
      | { ok: true; updated: boolean }
      | { ok: false; conflicted: true; files: string[] }
    >
    refreshMain: (repoPath: string) => Promise<{ ok: boolean; updated: boolean }>
    createPR: (repoPath: string, title: string, body: string, reviewers: string[]) => Promise<{ ok: boolean; error?: string; url?: string; alreadyExists?: boolean }>
    convertPrToDraft: (repoPath: string, num: number) => Promise<{ ok: boolean; error?: string }>
    markPrReady: (repoPath: string, num: number) => Promise<{ ok: boolean; error?: string }>
    listAdoptableBranches: (repoPath: string) => Promise<{ ok: boolean; error?: string; branches: { name: string; isRemoteOnly: boolean }[] }>
    deleteBranch: (repoPath: string, branch: string) => Promise<{ ok: boolean; error?: string; unsaved?: boolean }>
    discard: (repoPath: string) => Promise<{ ok: boolean; error?: string }>
    prStatus: (repoPath: string) => Promise<{ ok: boolean; hasPR: boolean; unknown?: boolean; pr?: { number: number; title: string; url: string; state: string; draft: boolean; canSkipApproval?: boolean; reviewState: 'in_review' | 'changes_requested' | 'approved'; approvedBy: string[]; changesRequestedBy: string[]; requestedReviewers: string[]; reviewers: string[]; reviewDetails: Array<{ name: string; status: 'approved' | 'changes_requested' | 'pending'; at?: string }>; body: string } }>
    checkMerged: (repoPath: string) => Promise<{ ok: boolean; merged: boolean; branch?: string }>
    listPRs: (repoPath: string) => Promise<{ ok: boolean; error?: string; prs: Array<{ number: number; title: string; state: string; author: { login: string; name: string }; createdAt: string; updatedAt: string; draft: boolean; files: string[]; headRefName: string; canSkipApproval?: boolean; reviewState: 'in_review' | 'changes_requested' | 'approved'; approvedBy: string[]; changesRequestedBy: string[]; reviewDetails: Array<{ name: string; status: 'approved' | 'changes_requested' | 'pending'; at?: string }>; url: string; changedFiles: number; body: string; requestedReviewers: string[]; reviewers: string[] }> }>
    publishedDraft: (repoPath: string, branch: string) => Promise<{ ok: boolean; published: { number: number; title: string; by: string; at: string } | null; error?: string }>
    prDiff: (repoPath: string, prNumber: number) => Promise<{ ok: boolean; files: string[]; error?: string }>
    fileWatchers: (repoPath: string, relPath: string) => Promise<{
      ok: boolean
      watchers: Array<{ number: number; author: string; title: string; branch: string }>
    }>
    reviewRequestCount: (repoPath: string, login: string) => Promise<{ ok: boolean; count: number }>
    prFileDiff: (repoPath: string, prNumber: number, filePath: string) => Promise<{ ok: boolean; lines: Array<{ type: string; content: string }>; error?: string }>
    prFileContent: (repoPath: string, prNumber: number, filePath: string) => Promise<{ ok: boolean; content: string; error?: string }>
    reviewPR: (repoPath: string, prNumber: number, action: string, body: string) => Promise<{ ok: boolean; error?: string }>
    hasUnpublishedWork: (repoPath: string) => Promise<{ ok: boolean; hasWork: boolean; error?: string }>
    resyncFromLive: (repoPath: string) => Promise<{ ok: boolean; error?: string }>
  }
  /** Drafts in folders of their own. `system` is always the system's own folder. */
  drafts: {
    list: (system: string) => Promise<{ ok: boolean; error?: string; folders?: { branch: string; folder: string }[] }>
    open: (system: string, branch: string) => Promise<{ ok: boolean; error?: string; folder?: string }>
    create: (system: string, name: string) => Promise<{ ok: boolean; error?: string; branch?: string; folder?: string; pulled?: boolean }>
    moveChanges: (system: string, name: string) => Promise<{ ok: boolean; error?: string; branch?: string; folder?: string; pulled?: boolean }>
    putAway: (system: string, branch: string) => Promise<{ ok: boolean; error?: string }>
    /** Look on GitHub for what Claude made in the cloud, and give it a folder here. */
    findCloudWork: (system: string, work: import('../shared/drafts/cloud').CloudWork[]) => Promise<{ ok: boolean; error?: string; found?: import('../shared/drafts/cloud').FoundWork[] }>
    /** These three take the draft's own folder. `apply` false only looks for a clash. */
    bringIn: (folder: string, apply: boolean) => Promise<{ ok: boolean; error?: string; update?: import('../shared/drafts/liveUpdate').LiveUpdate }>
    clash: (folder: string) => Promise<{ ok: boolean; error?: string; clash?: import('../shared/drafts/liveUpdate').Clash }>
    settle: (folder: string, versions: { live: string; draft: string }, choices: import('../shared/drafts/liveUpdate').ClashChoice[]) => Promise<{ ok: boolean; error?: string; changedAgain?: boolean }>
  }
  claude: {
    installed: () => Promise<{ desktop: boolean; terminal: boolean }>
    open: (folder: string, which: 'desktop' | 'terminal', text: string) => Promise<{ ok: boolean; missing?: boolean; error?: string }>
    /** Opens the browser on a new Claude session. `id` is how its work is recognized later. */
    startInCloud: (folder: string, request: string, path?: string) => Promise<{ ok: boolean; error?: string; id?: string }>
    showFolder: (folder: string) => Promise<{ ok: boolean; error?: string }>
  }
  system: {
    adoptFolders: (paths: string[]) => Promise<{ ok: boolean }>
    forgetFolder: (path: string) => Promise<{ ok: boolean }>
    /** What's in a system: its sub-systems, playbooks and agents. `name` comes from the company's settings. */
    read: (folder: string) => Promise<{ ok: boolean; error?: string; id?: string | null; name?: string | null; about?: import('../shared/company/about').SystemAbout | null; metrics?: import('../shared/metrics').SystemMetrics | null; system?: import('../shared/system/readSystem').System }>
    /** Words inside a system's documents. */
    search: (folder: string, query: string) => Promise<{ ok: boolean; error?: string; hits?: { path: string; line: string }[] }>
    /** Its projects, the drafts on this computer, and what was published in the last 30 days. */
    planning: (folder: string) => Promise<{ ok: boolean; error?: string; planning?: import('../shared/planning/planning').SystemPlanning }>
    work: (folder: string) => Promise<{ ok: boolean; error?: string; projects?: import('../shared/work/work').Project[]; published?: import('../shared/work/work').Published[]; drafts?: import('../shared/work/work').LocalDraft[] }>
    /** What a draft changes, who has to approve it, and anything to look at before it's sent. */
    draftChanges: (folder: string) => Promise<{ ok: boolean; error?: string; changes?: Omit<import('../shared/api/ask').DraftReadRequest, 'title'> | null }>
    reviewCheck: (folder: string, number: number) => Promise<{ ok: boolean; error?: string; check?: Pick<import('../shared/drafts/submitCheck').SubmitCheck, 'files' | 'checks' | 'found'> }>
    submitCheck: (folder: string) => Promise<{ ok: boolean; error?: string; check?: import('../shared/drafts/submitCheck').SubmitCheck }>
    /** The company's own starting points for new files, if it has any. */
    standards: (folder: string) => Promise<{ ok: boolean; error?: string; standards?: import('../shared/company/standards').Standards }>
    capabilities: (repoPath: string) => Promise<{
      ok: boolean; isGitRepo: boolean; connected: boolean
    }>
  }
  diagnostics: {
    recent: () => Promise<{ ok: boolean; text: string; error?: string }>
    reveal: () => Promise<{ ok: boolean; error?: string }>
    log: (message: string) => void
  }
  auth: {
    startDeviceFlow: () => Promise<{ ok: boolean; error?: string; deviceCode?: string; userCode?: string; verificationUri?: string; interval?: number; expiresIn?: number }>
    pollToken: (deviceCode: string, interval: number) => Promise<{ ok: boolean; connected?: boolean; error?: string }>
    identity: () => Promise<{ ok: boolean; identity: { login: string; name: string | null; avatarUrl: string } | null }>
    status: () => Promise<{ connected: boolean; everConnected: boolean }>
    signOut: () => Promise<{ ok: boolean }>
  }
  /** The company's server: the inbox, runs, jobs, the action log and costs. */
  server: {
    ask: import('../shared/api/calls').AskServer
    /** Start hearing about changes as they happen. Asking twice is fine. */
    listen: () => Promise<void>
    onLive: (cb: (event: import('../shared/api/types').LiveEvent['event'], what?: string) => void) => () => void
  }
  company: {
    status: () => Promise<import('../shared/company/membership').CompanyStatus>
    /** Who this person works with, and what needs approval. */
    team: () => Promise<import('../shared/company/about').CompanyTeam | null>
    join: (repo: string) => Promise<boolean>
    /** Folders already added to Atlas are used as they are, so nobody ends up with two copies. */
    sync: (addedFolders: string[]) => Promise<
      | { ok: true; membership: import('../shared/company/membership').Membership }
      | { ok: false; reason: 'removed' | 'not-joined' | 'failed' }
    >
    showFolder: () => Promise<{ ok: boolean }>
    /** For admins: the company's repos that aren't systems yet, what's in one, and adding it for everyone. */
    repos: () => Promise<{ ok: boolean; error?: string; repos?: import('../shared/company/newSystem').RepoChoice[] }>
    look: (repo: string) => Promise<{ ok: boolean; error?: string; look?: import('../shared/company/newSystem').RepoLook }>
    addSystem: (system: import('../shared/company/newSystem').NewSystem) => Promise<{ ok: boolean; error?: string; id?: string }>
    /** For admins: the settings as they are on GitHub now, and changing them. */
    settings: () => Promise<{ ok: boolean; error?: string; settings?: import('../shared/company/settingsEditor').CompanySettings }>
    changeGuardrails: (wanted: import('../shared/company/schema').Guardrails) => Promise<{ ok: boolean; error?: string }>
    addPerson: (person: import('../shared/company/schema').Person) => Promise<{ ok: boolean; error?: string }>
    changePerson: (person: import('../shared/company/schema').Person) => Promise<{ ok: boolean; error?: string }>
    removePerson: (login: string) => Promise<{ ok: boolean; error?: string }>
    onProgress: (cb: (progress: import('../shared/company/membership').SyncProgress) => void) => () => void
  }
  github: {
    collaborators: (repoPath: string) => Promise<{ ok: boolean; error?: string; collaborators: { login: string; name: string }[] }>
  }
  app: {
    version: () => Promise<string>
    waitingPage: () => Promise<string | null>
    onPageWaiting: (cb: () => void) => () => void
  }
}

interface Window {
  api: ElectronAPI
}
