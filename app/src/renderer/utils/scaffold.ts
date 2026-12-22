import subSystemReadme from '../../../templates/sub-system/README.md?raw'

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/** A file to create, by its path inside the system. */
export interface ScaffoldFile { path: string; content: string }

/** The readme that starts a sub-system. Its folder keeps the name as typed, without any slashes. */
export function subSystemFile(name: string, date: string): ScaffoldFile {
  return {
    path: `reference/${name.trim().replace(/[/\\]+/g, '-')}/README.md`,
    content: subSystemReadme.split('{{name}}').join(name).split('{{date}}').join(date),
  }
}
