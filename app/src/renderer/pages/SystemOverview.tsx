import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { stampUpdated } from '../../shared/system/updated'
import CommandPalette from '../components/CommandPalette'
import ConfirmModal from '../components/ConfirmModal'
import FileTree from '../components/FileTree'
import FileViewer from '../components/FileViewer'
import PropertiesPanel from '../components/PropertiesPanel'
import { ChartIcon, NetworkIcon } from '../components/SystemIcons'
import StatusBar from '../components/StatusBar'
import TabBar from '../components/TabBar'
import { useToast } from '../components/Toast'
import { useFileDocument } from '../hooks/useFileDocument'
import { useOnline } from '../hooks/useOnline'
import { useProfile } from '../hooks/useProfile'
import ChooseVersion from '../system/ChooseVersion'
import DocumentHeader from '../system/DocumentHeader'
import DraftBanners from '../system/DraftBanners'
import DraftModals, { DraftDialog } from '../system/DraftModals'
import FileList from '../system/FileList'
import FileModals from '../system/FileModals'
import NewItemDialog from '../system/NewItemDialog'
import NoFolder from '../system/NoFolder'
import { SystemMapTab, SystemOverviewTab } from '../system/PinnedTabs'
import SystemName from '../system/SystemName'
import { useConfirm } from '../system/useConfirm'
import { useDraftActions } from '../system/useDraftActions'
import { useDraftStatus } from '../system/useDraftStatus'
import { useFileActions } from '../system/useFileActions'
import { useLiveUpdate } from '../system/useLiveUpdate'
import { useNewItem } from '../system/useNewItem'
import { useOpenVersion } from '../system/useOpenVersion'
import { useReviewActions } from '../system/useReviewActions'
import { useFocusMode, useShortcuts } from '../system/useShortcuts'
import { useSystemContents } from '../system/useSystemContents'
import { useTabs, type PinnedTab } from '../system/useTabs'
import WorkWithClaude from '../system/WorkWithClaude'
import { githubActionsAvailable } from '../utils/capabilities'
import { describeFile } from '../utils/describeFile'
import { humanize } from '../utils/draftName'
import { TEXT_SIZES, useEditorSetting } from '../utils/editorSetting'
import { useFileListSetting } from '../utils/fileListSetting'
import { primaryColor } from '../utils/appearance'
import { detectFileType, getSchema } from '../utils/frontmatterSchemas'
import { useNewLook } from '../utils/newLook'
import { getSystem, SystemConfig, updateSystemFolder } from '../utils/systemStore'
import '../system/SystemScreen.css'

/** One system: its files, the open tabs, the editor and the draft bar. The work happens in ../system. */
export default function SystemOverview() {
  const { systemId } = useParams<{ systemId: string }>()
  const [system, setSystem] = useState<SystemConfig | undefined>()
  useEffect(() => { if (systemId) setSystem(getSystem(systemId)) }, [systemId])
  const version = useOpenVersion(system)
  const { rootPath } = version

  const [treeKey, setTreeKey] = useState(0)           // rebuild the file tree from scratch
  const [treeRefresh, setTreeRefresh] = useState(0)   // reload it, keeping folders open
  const [propsOpen, setPropsOpen] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [dialog, setDialog] = useState<DraftDialog | null>(null)

  // Two people changed the same part, and the person is choosing. Says where they came from.
  const [choosing, setChoosing] = useState<'draft' | 'submit' | null>(null)

  const newLook = useNewLook()
  const { showToast } = useToast()
  const online = useOnline()
  const confirm = useConfirm()
  const status = useDraftStatus(systemId, version)
  const [params, setParams] = useSearchParams()
  const wantedFile = params.get('open')
  const wanted = useMemo(() => wantedFile ? { path: wantedFile, done: () => setParams({}, { replace: true }) } : null, [wantedFile, setParams])
  const tabs = useTabs(systemId, rootPath, status.branch, wanted)
  const drafts = useDraftActions({
    systemId, version, status, tabs, ask: confirm.ask, flush: () => doc.flush(), resetTree: () => setTreeKey(k => k + 1),
  })
  const review = useReviewActions({ systemId, version, status, tabs, onClash: () => { setDialog(null); setChoosing('submit') } })
  const files = useFileActions({
    rootPath, tabs, ask: confirm.ask,
    onChanged: async () => { setTreeRefresh(t => t + 1); await status.refresh() },
  })

  const { isMain, caps, changes } = status
  const { selectedFile } = tabs
  const draftTitle = status.activeDrafts.find(d => d.branch === status.branch)?.title ?? humanize(status.branch)
  const profile = useProfile()
  const stamp = useCallback((data: Record<string, unknown>) => newLook ? stampUpdated(data, profile.name) : data, [newLook, profile.name])
  const doc = useFileDocument(selectedFile, isMain, stamp)
  const contents = useSystemContents(rootPath, treeKey * 1000 + treeRefresh, newLook)
  const newItem = useNewItem({
    rootPath, isMain, contents, systemName: system?.name ?? '', by: profile.name, tabs, drafts, flush: () => doc.flush(),
    onChanged: async () => { setTreeRefresh(t => t + 1); await status.refresh() },
  })
  // Another page can send someone here to add something.
  const wantedNew = params.get('new')
  useEffect(() => {
    if (!contents || (wantedNew !== 'playbook' && wantedNew !== 'sop' && wantedNew !== 'project')) return
    newItem.start(wantedNew, params.get('in') ?? undefined)
    setParams({}, { replace: true })
  }, [contents, wantedNew, params, setParams, newItem])
  const { friendlyNames } = useFileListSetting()
  const { textSize } = useEditorSetting()
  const relative = (path: string) => path.slice(rootPath.length + 1)
  // Only files with a known schema (e.g. playbooks) have editable properties.
  const hasProperties = !doc.problem && !!getSchema(selectedFile ? detectFileType(selectedFile, doc.data) : null)

  const live = useLiveUpdate({ version, status, flush: () => doc.flush() })
  const choose = async () => {
    await doc.flush()
    if ((await window.api.git.status(rootPath)).status?.isClean === false) await drafts.save()
    setChoosing('draft')
  }

  useFocusMode(focusMode, () => setFocusMode(false))
  useShortcuts({
    editing: !isMain,
    everywhere: newLook,
    onSearch: () => { if (rootPath) setShowSearch(v => !v) },
    onSave: () => { if (status.isDirty && caps.isGitRepo) void drafts.save() },
    onSubmit: () => setDialog('submit'),
  })

  // React to external file changes: refresh status + tree, reconcile the open file.
  const onDiskChange = useRef<(paths: string[]) => void>(() => {})
  onDiskChange.current = paths => {
    void status.refresh()
    setTreeRefresh(t => t + 1)
    if (!selectedFile || !paths.includes(selectedFile)) return
    window.api.fs.stat(selectedFile).then(s => {
      if (s.ok) { void doc.reconcile(); return }
      showToast('This file was removed.')
      tabs.close(selectedFile)
    })
  }
  useEffect(() => {
    if (!rootPath) return
    window.api.fs.watch(rootPath)
    const unsub = window.api.fs.onChanged(paths => onDiskChange.current(paths))
    return () => { window.api.fs.unwatch(); unsub() }
  }, [rootPath])

  const selectFolder = async () => {
    const result = await window.api.dialog.selectFolder()
    if (!result.ok || !result.path || !systemId) return
    setSystem(updateSystemFolder(systemId, result.path).find(s => s.id === systemId))
    tabs.clear()
  }

  const explainNoGitHub = () => showToast(
    !online
      ? "You're offline — keep editing; publishing and review need a connection."
      : caps.connected
        ? 'This folder isn’t connected to your company, so it can’t be published or reviewed.'
        : 'You’re signed out. Sign in again from Settings to publish and review.',
  )

  /** Tabs use the same names as the file list. A playbook's file is always SKILL.md, so never that. */
  const tabName = (tab: { path: string; name: string }) => {
    if (!newLook) return tab.name
    if (friendlyNames) return describeFile(relative(tab.path), contents?.system).title
    return tab.name === 'SKILL.md' ? tab.path.split('/').slice(-2)[0] : tab.name
  }
  const tabStatus = (path: string) => {
    const rel = path.replace(rootPath + '/', '')
    return changes.modified.has(rel) ? 'modified' as const : changes.added.has(rel) ? 'new' as const : undefined
  }

  /** This system as it is in the open version, for the pinned tabs. */
  const here = useMemo(() => newLook && system && contents ? {
    id: system.id, companyId: contents.id, name: system.name, icon: system.icon, folder: rootPath,
    color: contents.about?.color ?? primaryColor(system.gradient), about: contents.about, metrics: contents.metrics, contents: contents.system,
  } : null, [newLook, system, contents, rootPath])
  const pinned = here && tabs.pinned
  const pin = (id: PinnedTab, name: string, icon: ReactNode) => ({ id, name, icon, active: pinned === id, onClick: () => { void doc.flush(); tabs.pin(id) } })

  if (choosing) return (
    <ChooseVersion
      folder={rootPath}
      draftName={draftTitle}
      systemName={system?.name ?? ''}
      doneMessage={status.prStatus.hasPR && status.prStatus.state === 'OPEN' && !status.prStatus.draft
        ? 'Your draft is up to date. Choose “Add to review” to send the update.'
        : choosing === 'submit' ? 'Your draft is up to date. You can submit it now.' : 'Your draft is up to date.'}
      onClose={async () => {
        setChoosing(null)
        await status.refresh()
        await live.bringIn()
      }}
    />
  )

  return (
    <div className="system-screen">
      <div className="system-files">
        {newLook && system && <SystemName system={system} />}
        {rootPath && newLook ? (
          <FileList
            key={`${rootPath} ${treeKey}`}
            rootPath={rootPath}
            contents={contents}
            selectedFile={selectedFile}
            modified={changes.modified}
            added={changes.added}
            canEdit={!isMain && caps.isGitRepo}
            onOpen={tabs.open}
            onSearch={() => setShowSearch(true)}
            onNeedDraft={() => showToast('Create a draft to make changes.')}
            onNewItem={kind => caps.isGitRepo ? newItem.start(kind) : explainNoGitHub()}
            onNewSubSystem={() => files.setPrompt({ kind: 'scaffold', type: 'sub-system' })}
            onNewFile={parentAbs => files.setPrompt({ kind: 'file', parentAbs })}
            onNewFolder={parentAbs => files.setPrompt({ kind: 'folder', parentAbs })}
            onRename={(absPath, isDir) => files.setPrompt({ kind: 'rename', absPath, isDir })}
            onMove={files.move}
            onDelete={files.remove}
          />
        ) : rootPath ? (
          <FileTree
            key={`${rootPath} ${treeKey}`}
            rootPath={rootPath}
            onFileSelect={tabs.open}
            selectedFile={selectedFile}
            gitModified={changes.modified}
            gitNew={changes.added}
            gitDeleted={changes.deleted}
            refreshToken={treeRefresh}
            canEdit={!isMain && caps.isGitRepo}
            onSearch={() => setShowSearch(true)}
            onNeedDraft={() => showToast('Create a draft to make changes.')}
            onNewScaffold={type => files.setPrompt({ kind: 'scaffold', type })}
            onNewFile={parentAbs => files.setPrompt({ kind: 'file', parentAbs })}
            onNewFolder={parentAbs => files.setPrompt({ kind: 'folder', parentAbs })}
            onRename={(absPath, isDir) => files.setPrompt({ kind: 'rename', absPath, isDir })}
            onMove={files.move}
            onDelete={files.remove}
          />
        ) : !version.finding && (
          <NoFolder onSelect={selectFolder} />
        )}
      </div>

      <div className="system-main">
        <TabBar
          tabs={tabs.tabs.map(t => ({ ...t, name: tabName(t), status: tabStatus(t.path) }))}
          pinned={here ? [pin('map', 'Map', <NetworkIcon size={14} />), pin('overview', 'Overview', <ChartIcon size={14} />)] : []}
          activeTab={pinned ? undefined : selectedFile}
          onTabClick={tabs.select}
          onTabClose={tabs.close}
          onReorder={tabs.reorder}
        />
        <DraftBanners
          published={!!status.publishedBranch}
          liveEdited={isMain && status.isDirty}
          waiting={live.waiting}
          onSave={drafts.save}
          onChoose={choose}
          onGoLive={review.goLiveAfterPublish}
          onMoveChanges={() => setDialog('move-changes')}
        />
        <div className="system-document" style={newLook ? { '--doc-scale': TEXT_SIZES[textSize] } as CSSProperties : undefined}>
          {pinned === 'map' ? <SystemMapTab system={here!} openFile={selectedFile && relative(selectedFile)} />
            : pinned === 'overview' ? <SystemOverviewTab system={here!} files={contents!.files} />
            : <FileViewer
            filePath={selectedFile}
            rootPath={rootPath}
            readOnly={isMain}
            body={doc.body}
            onBodyChange={doc.updateBody}
            writeStatus={doc.status}
            onToggleProperties={() => setPropsOpen(!propsOpen)}
            propsOpen={propsOpen}
            hasProperties={hasProperties}
            focusMode={focusMode}
            onToggleFocus={() => setFocusMode(v => !v)}
            onRenameTitle={files.renameOpenFile}
            externalPrompt={doc.externalPrompt}
            onReloadExternal={() => doc.resolveExternal('reload')}
            onKeepExternal={() => doc.resolveExternal('keep')}
            header={newLook && selectedFile && (
              <DocumentHeader
                path={relative(selectedFile)}
                system={contents?.system}
                systemName={contents?.name ?? system?.name ?? ''}
                readOnly={isMain}
                data={doc.data}
                problem={doc.problem}
                onChange={doc.updateData}
                headText={doc.headText}
                onHeadChange={doc.updateHead}
                onRename={files.renameOpenFile}
                onOpen={path => tabs.open(`${rootPath}/${path}`)}
                focusMode={focusMode}
                onToggleFocus={() => setFocusMode(v => !v)}
                saving={doc.status === 'writing'}
              />
            )}
          />}
          {!newLook && (
            <PropertiesPanel
              isOpen={propsOpen && !focusMode && hasProperties}
              onClose={() => setPropsOpen(false)}
              filePath={selectedFile}
              data={doc.data}
              onChange={doc.updateData}
              readOnly={isMain}
            />
          )}
        </div>
        <StatusBar
          editedCount={changes.modified.size}
          savedCount={0}
          newCount={changes.added.size}
          isDirty={status.isDirty}
          hasUnpublishedWork={status.hasUnpublished}
          branchName={status.branch}
          isMain={isMain}
          activeDrafts={status.activeDrafts}
          lastSaved={status.lastSaved}
          lastRefreshedLabel={status.liveUpdatedLabel}
          onSave={drafts.save}
          onDiscard={drafts.discard}
          onPublish={() => setDialog('submit')}
          onPublishLive={() => setDialog('publish')}
          onRefresh={status.refreshLive}
          onSwitchBranch={drafts.switchTo}
          onNewDraft={() => setDialog('new-draft')}
          onArchiveBranch={drafts.archive}
          onPullBackToDraft={review.pullBack}
          onAddExistingWork={drafts.switchTo}
          repoPath={rootPath}
          prStatus={status.prStatus}
          canUseGit={caps.isGitRepo}
          canUseGitHub={githubActionsAvailable(caps, online)}
          onNeedGit={() => showToast('This folder isn’t connected to your company, so there is nothing to save to.')}
          onNeedGitHub={explainNoGitHub}
          draftTools={version.ownFolders && (
            <WorkWithClaude folder={rootPath} file={selectedFile?.slice(rootPath.length + 1)} flush={() => doc.flush()} />
          )}
        />
      </div>

      {newItem.asking && contents && (
        <NewItemDialog
          start={newItem.asking}
          contents={contents}
          draftName={isMain ? undefined : draftTitle}
          onCreate={newItem.create}
          onClose={newItem.close}
        />
      )}
      <FileModals files={files} rootPath={rootPath} />
      <DraftModals
        open={dialog}
        onClose={() => setDialog(null)}
        rootPath={rootPath}
        status={status}
        drafts={drafts}
        review={review}
        system={contents?.system}
        draftName={draftTitle}
        flush={() => doc.flush()}
        onOpenFile={path => tabs.open(`${rootPath}/${path}`)}
      />
      <CommandPalette isOpen={showSearch} rootPath={rootPath} onClose={() => setShowSearch(false)} onSelect={tabs.open} />
      <ConfirmModal
        isOpen={!!confirm.question}
        title={confirm.question?.title ?? ''}
        message={confirm.question?.message ?? ''}
        confirmLabel={confirm.question?.confirmLabel}
        danger={confirm.question?.danger}
        onConfirm={() => confirm.answer(true)}
        onCancel={() => confirm.answer(false)}
      />
    </div>
  )
}
