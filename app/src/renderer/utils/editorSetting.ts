import { personalSetting } from './personalSetting'

export const TEXT_SIZES = { small: 0.9, normal: 1, large: 1.15 }
export type TextSize = keyof typeof TEXT_SIZES
export interface EditorSetting {
  textSize: TextSize
  /** The row of properties under a document's title. */
  showProperties: boolean
}

// Each person's own choice. It changes how a document looks to them, never the document.
const setting = personalSetting<EditorSetting>('amp-atlas-editor', { textSize: 'normal', showProperties: true })
export const setEditorSetting = setting.set
export const useEditorSetting = setting.use
