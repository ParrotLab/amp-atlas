import { FolderIcon } from '../components/SystemIcons'

export default function NoFolder({ onSelect }: { onSelect: () => void }) {
  return (
    <div className="no-folder">
      <div className="no-folder-icon"><FolderIcon size={40} /></div>
      <div className="no-folder-title">No folder connected</div>
      <div className="no-folder-hint">Select a folder on your computer to connect this system.</div>
      <button className="no-folder-button" onClick={onSelect}>Select Folder</button>
    </div>
  )
}
