import { reflowMarkdown } from './reflowMarkdown'

/** HTML that markdown files really use. Anything else in angle brackets is someone's placeholder. */
const HTML_TAGS = new Set(('a abbr b blockquote br caption center code col colgroup dd del details div dl dt em figcaption figure font footer ' +
  'h1 h2 h3 h4 h5 h6 header hr i iframe img input ins kbd label li main mark nav ol p picture pre q s samp section small source ' +
  'span strike strong style sub summary sup svg table tbody td tfoot th thead time tr tt u ul var video').split(' '))

/**
 * Make placeholders like `<client-name>` show up in the editor. Markdown reads them as unknown HTML
 * and hides them, so people couldn't see them and didn't know they were there. Real HTML, links in
 * angle brackets, comments and code are left alone.
 */
export function showPlaceholders(markdown: string): string {
  let fence = ''
  return markdown.split('\n').map(line => {
    const mark = line.match(/^\s*(?:>\s*)*(```+|~~~+)/)?.[1]
    if (mark) {
      if (!fence) fence = mark
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = ''
      return line
    }
    if (fence) return line
    // Skip `code` first, so only angle brackets outside it are looked at.
    return line.replace(/(`+)(?!`).*?[^`]\1(?!`)|(\\?)<(\/?)([A-Za-z][^<>]*)>/g, (all, code, escaped, _slash, inner) => {
      if (code || escaped) return all
      const name = String(inner).match(/^[A-Za-z][\w-]*/)![0].toLowerCase()
      const isLink = /^[A-Za-z][A-Za-z0-9+.-]*:\S*$/.test(inner) || /^\S+@\S+\.\S+$/.test(inner)
      return isLink || HTML_TAGS.has(name) ? all : '\\' + all
    })
  }).join('\n')
}

/**
 * A markdown file's text, ready to load into the editor. A hard space at the end of a line, which
 * Google Docs leaves behind, would make the editor show a whole list item as code nobody can edit.
 */
export const toEditorMarkdown = (markdown: string): string => showPlaceholders(reflowMarkdown(markdown.replace(/\u00a0+$/gm, '')))
