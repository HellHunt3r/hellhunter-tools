import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { offlineFiles, workerSource } from './src/lib/offline.ts'
import { pagePaths } from './src/lib/routes.ts'

// The commit the site is built from, shown in the footer so a visitor can
// compare the running site with the source. A container build has no .git
// folder and passes BUILD_COMMIT instead.
function buildCommit(): string {
  if (process.env.BUILD_COMMIT) return process.env.BUILD_COMMIT
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

// Every page is the same index.html; the app picks what to show from the
// path (src/lib/routes.ts). Writing a copy per page lets the web server
// answer /uuid from a file and everything unknown with a real 404, without
// a list of pages in its configuration.
function pageCopies(): Plugin {
  let outDir = 'dist'
  return {
    name: 'page-copies',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      for (const path of pagePaths()) {
        mkdirSync(join(outDir, path), { recursive: true })
        copyFileSync(join(outDir, 'index.html'), join(outDir, path, 'index.html'))
      }
    },
  }
}

// The service worker (src/sw.js) keeps the site's files in the browser, so
// the tools open without a connection. It needs the names of the files of
// this build, which exist only now; they and the commit are written in
// front of its code. The file is /sw.js and not under /assets/: its address
// must stay the same from build to build, and it must cover the whole site.
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const built = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
      const code = readFileSync('src/sw.js', 'utf8')
      writeFileSync(join(outDir, 'sw.js'), workerSource(buildCommit(), offlineFiles(built), code))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pageCopies(), serviceWorker()],
  define: { __BUILD_COMMIT__: JSON.stringify(buildCommit()) },
})
