/**
 * Build id for the alpha corner badge (A4): the HEAD sha, whether the tree had uncommitted changes, and the build
 * date (UTC). Read once when Vite loads its config and injected with `define` as `__BUILD_STAMP__`.
 */
import { execSync } from 'node:child_process'

export interface BuildStamp {
  sha: string
  date: string
  dirty: boolean
}

type Run = (cmd: string) => string

const git: Run = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

export function buildStamp(run: Run = git, now: Date = new Date()): BuildStamp {
  const date = now.toISOString().slice(0, 10)
  try {
    const sha = run('git rev-parse HEAD').trim()
    const dirty = run('git status --porcelain --untracked-files=no').trim().length > 0
    return { sha, date, dirty }
  } catch {
    return { sha: '', date, dirty: false }
  }
}
