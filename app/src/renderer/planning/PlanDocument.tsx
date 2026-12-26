import type { ReactNode } from 'react'
import type { SelectionAction } from '../components/EditorBubbleMenu'
import FileViewer from '../components/FileViewer'
import type { PlanDraft } from './usePlanDraft'

const nothing = () => {}

/** One of a project's or breakthrough's documents, to read. It's changed in the editor. */
export default function PlanDocument({ draft: { doc, from }, path, header, selectionActions }: { draft: PlanDraft; path: string; header?: ReactNode; selectionActions?: SelectionAction[] }) {
  return (
    <div className="plan-document">
      <FileViewer filePath={`${from.folder}/${path}`} rootPath={from.folder} readOnly body={doc.body} onBodyChange={nothing} header={header} selectionActions={selectionActions} />
    </div>
  )
}
