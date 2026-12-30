import type { ReactNode } from 'react'
import type { SelectionAction } from '../components/EditorBubbleMenu'
import FileViewer from '../components/FileViewer'
import type { PlanDraft } from './usePlanDraft'

/** One of a project's or breakthrough's documents. It can be changed right here in a person's own draft. */
export default function PlanDocument({ draft: { doc, from }, path, header, selectionActions }: { draft: PlanDraft; path: string; header?: ReactNode; selectionActions?: SelectionAction[] }) {
  return (
    <div className="plan-document">
      <FileViewer filePath={`${from.folder}/${path}`} rootPath={from.folder} readOnly={!from.branch} body={doc.body} onBodyChange={doc.updateBody}
        clash={doc.clash} onSettleClash={keep => void doc.settleClash(keep)} saveError={doc.saveError} onSaveAgain={doc.saveAgain}
        header={header} selectionActions={selectionActions} />
    </div>
  )
}
