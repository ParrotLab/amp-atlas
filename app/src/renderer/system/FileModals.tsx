import MoveToModal from '../components/MoveToModal'
import NewItemModal from '../components/NewItemModal'
import { displayName } from '../utils/naming'
import { scaffoldFor } from '../utils/scaffold'
import type { FileActions, NamePrompt } from './useFileActions'

const SCAFFOLD_TITLES = { playbook: 'New Playbook', project: 'New Project', 'sub-system': 'New Sub-system' }

/** What the name prompt says for each thing that can be created or renamed. */
function wordingFor(p: NamePrompt, rootPath: string, folders: string[]) {
  switch (p.kind) {
    case 'scaffold':
      return {
        title: SCAFFOLD_TITLES[p.type],
        previewFor: (name: string) => `will create ${scaffoldFor(p.type, name, '').folder}/`,
      }
    case 'rename': {
      // Show/edit the name without the .md extension (files); folders keep their exact name.
      const base = p.absPath.split('/').pop() || ''
      return {
        title: 'Rename',
        previewFor: (name: string) => name,
        initialName: p.isDir ? base : displayName(base),
        confirmLabel: 'Rename',
      }
    }
    default:
      return {
        title: p.kind === 'file' ? 'New File' : 'New Folder',
        previewFor: (name: string, folder: string) => `${folder ? folder + ' / ' : ''}${name}`,
        // No parent means no default folder: the user has to pick one.
        location: { folders, initial: p.parentAbs === undefined ? undefined : relativeTo(rootPath, p.parentAbs) },
      }
  }
}

/** Absolute folder → system-relative folder ('' = top level). */
const relativeTo = (rootPath: string, abs: string) => (abs === rootPath ? '' : abs.replace(rootPath + '/', ''))

export default function FileModals({ files, rootPath }: { files: FileActions; rootPath: string }) {
  const { prompt, moving } = files
  return (
    <>
      {prompt && (
        <NewItemModal
          isOpen
          {...wordingFor(prompt, rootPath, files.createFolders)}
          onConfirm={files.answerPrompt}
          onCancel={() => files.setPrompt(null)}
        />
      )}
      <MoveToModal
        isOpen={!!moving}
        itemName={moving ? displayName(moving.from.split('/').pop() || '') : ''}
        folders={moving?.folders ?? []}
        currentFolder={moving ? relativeTo(rootPath, moving.from.replace(/\/[^/]+$/, '')) : ''}
        onPick={files.pickMoveFolder}
        onCancel={files.cancelMove}
      />
    </>
  )
}
