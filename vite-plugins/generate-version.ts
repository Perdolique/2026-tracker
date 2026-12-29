import type { Plugin } from 'vite'
import { spawnSync } from 'node:child_process'

const git = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' })
const gitHash = git.status === 0 ? git.stdout.trim() : 'dev'

export function generateVersionPlugin(version: string): Plugin {
  const build = `v${version}-${gitHash}`
  const appVersion = JSON.stringify(build)
  const source = JSON.stringify({ version, gitHash }, null, 2)
  return {
    name: 'generate-version',

    config() {
      return { define: { 'import.meta.env.VITE_APP_VERSION': appVersion } }
    },

    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source })
    },

    configureServer(server) {
      server.middlewares.use('/version.json', (_request, response) => {
        response.setHeader('Content-Type', 'application/json')
        response.end(source)
      })
    },
  }
}
