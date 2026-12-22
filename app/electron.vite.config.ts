import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// The page may only run its own code. Styles stay open because the editor and diagrams set them
// inline. Development is left out: hot reload needs inline scripts and a socket.
const contentPolicy = {
  name: 'atlas-content-policy',
  apply: 'build' as const,
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: https:; connect-src 'self'; base-uri 'none'; form-action 'none'"
    },
    injectTo: 'head-prepend' as const
  }]
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve('src/renderer')
      }
    },
    plugins: [react(), contentPolicy],
    // Mermaid is imported lazily (see MermaidBlockView), so Vite would otherwise only discover it
    // when someone first opens a file containing a diagram — then optimize it mid-session and
    // force a full page reload, losing the open file and any in-flight autosave. Pre-bundling at
    // dev-server start avoids that. It stays a separate async chunk in production either way.
    optimizeDeps: {
      include: ['mermaid']
    }
  }
})
