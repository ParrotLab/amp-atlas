import { personalSetting } from './personalSetting'

export type Arrangement = 'folders' | 'sections' | 'sub-systems'
export interface FileListSetting {
  arrangement: Arrangement
  /** “Take order” instead of “desk__take-order-playbook”. */
  friendlyNames: boolean
  showExtensions: boolean
}

// Each person's own choice. It changes how files are listed, never the files.
const setting = personalSetting<FileListSetting>('amp-atlas-file-list', { arrangement: 'sections', friendlyNames: true, showExtensions: false })
export const getFileListSetting = setting.get
export const setFileListSetting = setting.set
export const useFileListSetting = setting.use
