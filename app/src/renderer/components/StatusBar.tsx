import { useState, useEffect, type ReactNode } from 'react'
import Button from './Button'
import Badge, { reviewVariant, reviewLabel } from './Badge'
import SplitButton from './SplitButton'
import { humanize } from '../utils/draftName'
import { RefreshIcon, CheckIcon, ChevronDownIcon, ArchiveIcon } from './SystemIcons'
import './StatusBar.css'

interface DraftItem {
  branch: string
  title: string
}

interface StatusBarProps {
  editedCount: number
  savedCount: number
  newCount: number
  isDirty: boolean
  hasUnpublishedWork?: boolean
  branchName?: string
  isMain?: boolean
  activeDrafts: DraftItem[]
  lastSaved?: string
  lastRefreshedLabel?: string
  onSave: () => void
  onDiscard: () => void
  onPublish: () => void
  onPublishLive?: () => void
  onRefresh?: () => Promise<void> | void
  onSwitchBranch?: (branch: string) => void
  onNewDraft?: () => void
  onArchiveBranch?: (branch: string) => void
  onPullBackToDraft?: () => void
  onAddExistingWork?: (branch: string) => void
  repoPath?: string
  prStatus?: { hasPR: boolean; state?: string; draft?: boolean; canSkipApproval?: boolean; reviewState?: 'in_review' | 'changes_requested' | 'approved' }
  canUseGit?: boolean
  canUseGitHub?: boolean
  onNeedGit?: () => void
  onNeedGitHub?: () => void
  /** More ways to work on a draft, shown before Save. */
  draftTools?: ReactNode
}

export default function StatusBar({
  editedCount, newCount, isDirty, hasUnpublishedWork = false,
  branchName, isMain,
  activeDrafts, lastSaved, lastRefreshedLabel,
  onSave, onDiscard, onPublish, onPublishLive, onRefresh, onSwitchBranch, onNewDraft, onArchiveBranch,
  onPullBackToDraft, onAddExistingWork, repoPath, prStatus,
  canUseGit = true, canUseGitHub = true, onNeedGit, onNeedGitHub, draftTools,
}: StatusBarProps) {
  const [showDropdown, setShowDropdown] = useState(false)
  const [showAdopt, setShowAdopt] = useState(false)
  const [adoptable, setAdoptable] = useState<{ name: string; isRemoteOnly: boolean }[]>([])
  // Refresh button feedback: Refresh → Refreshing… → Refreshed (green + check, ~1.5s) → Refresh.
  const [refreshState, setRefreshState] = useState<'idle' | 'refreshing' | 'done'>('idle')
  const runRefresh = async () => {
    if (refreshState === 'refreshing') return
    setRefreshState('refreshing')
    try { await onRefresh?.() } finally {
      setRefreshState('done')
      setTimeout(() => setRefreshState('idle'), 1500)
    }
  }
  // Prefer the draft's original name (keeps the user's capitalization); fall back to the humanized branch.
  const currentDraftTitle = activeDrafts.find(d => d.branch === branchName)?.title
  const displayBranch = isMain ? 'Live Version' : branchName ? `Draft: ${currentDraftTitle ?? humanize(branchName)}` : ''
  const unsaved = editedCount + newCount
  const prOpen = prStatus?.hasPR && prStatus.state === 'OPEN'
  // A draft PR (pulled back) isn't in review, so it's "Submit for review", not "Add to review".
  const publishLabel = prOpen && !prStatus?.draft ? 'Add to review' : 'Submit for review'

  useEffect(() => {
    if (!showAdopt || !repoPath) return
    window.api.git.listAdoptableBranches(repoPath).then(r => {
      if (r.ok) {
        const known = new Set(activeDrafts.map(d => d.branch))
        setAdoptable(r.branches.filter(b => !known.has(b.name)))
      }
    })
  }, [showAdopt, repoPath, activeDrafts])

  // A pulled-back PR is a draft again — show that, not its (stale) review state. Otherwise
  // reviewState resolves precedence (a change request beats an approval; a re-requested
  // reviewer counts as pending → in_review), so the badge maps straight off it.
  const prBadge = prOpen && (
    prStatus?.draft
      ? <Badge variant="neutral">Draft</Badge>
      : <Badge variant={reviewVariant(prStatus?.reviewState)}>{reviewLabel(prStatus?.reviewState)}</Badge>
  )

  const canPublishLive = prStatus?.reviewState === 'approved' || (prOpen && prStatus?.reviewState === 'in_review' && prStatus.canSkipApproval)

  const doPublish = () => { if (canUseGitHub) onPublish(); else onNeedGitHub?.() }
  const doDiscard = () => {
    if (!canUseGit) { onNeedGit?.(); return }
    onDiscard() // confirmation handled by the in-app ConfirmModal in SystemOverview
  }

  return (
    <div className="status-bar">
      <div className="status-left">
        {displayBranch && (
          <>
            <div className="status-branch-wrapper">
              <button
                className={`status-branch-btn ${showDropdown ? 'open' : ''}`}
                onClick={() => setShowDropdown(!showDropdown)}
                aria-haspopup="listbox"
                aria-expanded={showDropdown}
              >
                <span className={`status-dot ${isMain ? 'green' : 'violet'}`} />
                <span className="branch-label">{displayBranch}</span>
                {isMain && <span className="status-readonly-pill">Read only</span>}
                {prBadge}
                <span className="status-branch-chevron"><ChevronDownIcon size={14} /></span>
              </button>

              {showDropdown && (
                <>
                  <div className="status-dropdown-overlay" onClick={() => setShowDropdown(false)} />
                  <div className="status-dropdown">
                    <div className="status-dropdown-label">Switch version</div>
                    <button
                      className={`status-dropdown-item ${isMain ? 'active' : ''}`}
                      onClick={() => { onSwitchBranch?.('main'); setShowDropdown(false) }}
                    >
                      <span className="status-dot green" />
                      Live Version
                      <span className="status-readonly-pill">Read only</span>
                      {isMain && <span className="status-dropdown-check">✓</span>}
                    </button>

                    {activeDrafts.length > 0 && (
                      <>
                        <div className="status-dropdown-divider" />
                        <div className="status-dropdown-label">Your Drafts</div>
                        {activeDrafts.map(d => (
                          <div key={d.branch} className={`status-dropdown-item ${d.branch === branchName ? 'active' : ''}`}>
                            <span className="status-dot violet" />
                            <span className="status-dropdown-item-name" onClick={() => { onSwitchBranch?.(d.branch); setShowDropdown(false) }}>
                              Draft: {d.title}
                            </span>
                            {d.branch === branchName && prBadge}
                            {d.branch === branchName && <span className="status-dropdown-check">✓</span>}
                            {d.branch !== branchName && (
                              <button
                                className="status-archive-btn"
                                title="Archive this draft"
                                aria-label="Archive this draft"
                                onClick={(e) => { e.stopPropagation(); onArchiveBranch?.(d.branch); setShowDropdown(false) }}
                              >
                                <ArchiveIcon size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                      </>
                    )}

                    <div className="status-dropdown-divider" />
                    <button className="status-dropdown-item new-draft" onClick={() => { onNewDraft?.(); setShowDropdown(false) }}>
                      <span style={{ fontSize: '14px', color: '#8B2BFF' }}>+</span>
                      New Draft
                    </button>
                    <button className="status-dropdown-item" style={{ color: '#6B6966' }} onClick={() => { setShowAdopt(true); setShowDropdown(false) }}>
                      Add existing work…
                    </button>
                  </div>
                </>
              )}
            </div>
            {!isMain && <span className="status-sep">&middot;</span>}
          </>
        )}

        {!isMain && (
          <span className="status-item" style={{ color: '#8E8B87' }}>
            {unsaved > 0 ? `${unsaved} unsaved edit${unsaved !== 1 ? 's' : ''}` : 'all changes saved'}
            {lastSaved && ` · saved ${lastSaved}`}
          </span>
        )}
      </div>

      {showAdopt && (
        <div className="status-dropdown-overlay" onClick={() => setShowAdopt(false)}>
          <div className="status-dropdown" style={{ left: 20, bottom: 56 }} onClick={e => e.stopPropagation()}>
            <div className="status-dropdown-label">Add existing work</div>
            {adoptable.length === 0 && <div className="status-dropdown-item" style={{ color: '#B5B1AC' }}>Nothing to add</div>}
            {adoptable.map(b => (
              <button key={b.name} className="status-dropdown-item" onClick={() => { onAddExistingWork?.(b.name); setShowAdopt(false) }}>
                <span className="status-dot violet" />
                {humanize(b.name)}{b.isRemoteOnly ? ' (not on this computer yet)' : ''}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="status-right">
        {isMain ? (
          <div className="status-freshness">
            {lastRefreshedLabel && <span className="status-updated">{lastRefreshedLabel}</span>}
            <Button
              variant="outline"
              size="sm"
              icon={refreshState === 'done' ? <CheckIcon /> : <RefreshIcon />}
              disabled={refreshState === 'refreshing'}
              className={refreshState === 'done' ? 'btn-refreshed' : ''}
              onClick={runRefresh}
              title="Get the latest Live Version"
            >
              {refreshState === 'refreshing' ? 'Refreshing…' : refreshState === 'done' ? 'Refreshed' : 'Refresh'}
            </Button>
          </div>
        ) : (<>
          {draftTools}
          <SplitButton
            label="Save"
            kbd="⌘S"
            title="Save (⌘S)"
            disabled={canUseGit && !isDirty}
            menuDisabled={canUseGit && !isDirty && !hasUnpublishedWork}
            onClick={() => canUseGit ? onSave() : onNeedGit?.()}
            items={[
              // Once approved (or for an admin, who doesn't need it), publishing is the primary next step.
              ...(canPublishLive && onPublishLive
                ? [{ label: 'Publish', onClick: onPublishLive }]
                : []),
              { label: publishLabel, kbd: '⌘↵', onClick: doPublish },
              // Claw an in-review PR back to draft to keep working (re-submit requests review again).
              ...(prOpen && onPullBackToDraft && !prStatus?.draft
                ? [{ label: 'Pull back to draft', onClick: onPullBackToDraft }]
                : []),
              { label: 'Discard changes', danger: true, onClick: doDiscard },
            ]}
          />
        </>)}
      </div>
    </div>
  )
}
