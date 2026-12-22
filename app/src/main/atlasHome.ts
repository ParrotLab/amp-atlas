import { app } from 'electron'
import { join } from 'path'

/** Where Atlas keeps systems and drafts. The person's own folder, not a hidden one, so Claude can open them. */
export const atlasHome = (): string => join(app.getPath('home'), 'AMP Atlas')
