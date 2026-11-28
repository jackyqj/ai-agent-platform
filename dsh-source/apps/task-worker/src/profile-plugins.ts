import { existsSync, lstatSync, mkdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Platform plugins the worker patch names by package.
 * Built `dsh` resolves those bare names from `$DSH_HOME/profiles/sdk`,
 * which does not see `apps/task-worker` dependencies.
 */
const SDK_PROFILE_PLUGINS = {
  'dsh-credentials-pg': '../../../packages/credentials/credentials-pg/',
  'dsh-fs-sandbox-read': '../../../packages/platform/fs-sandbox-read/',
} as const

/** Expand a leading `~` the same way `@deepseek-ai/dsh-home-paths` does. */
function expandHomePrefix(path: string): string {
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

/**
 * Harness home the spawned dsh process will use.
 * Precedence matches `@deepseek-ai/dsh-home-paths`: `$DSH_HOME`, then `~/.dsh`.
 * A blank `$DSH_HOME` is unset.
 * @param env - environment mapping; defaults to `process.env`.
 * @returns the absolute harness home.
 */
export function workerDshHome(env: Record<string, string | undefined> = process.env): string {
  const fromEnv = env.DSH_HOME
  const selected = fromEnv !== undefined && fromEnv.trim().length > 0 ? fromEnv : join(homedir(), '.dsh')
  return resolve(expandHomePrefix(selected))
}

/** Absolute directory of one platform plugin package next to this module. */
function pluginPackageDir(relativeDir: string): string {
  return fileURLToPath(new URL(relativeDir, import.meta.url))
}

/**
 * Point the sdk profile's `node_modules` at the platform plugin packages.
 * Replaces a stale link. A missing package directory fails before the link is written.
 * @param home - absolute harness home (`workerDshHome()`).
 */
export function ensureSdkProfilePlugins(home: string): void {
  const scope = join(home, 'profiles', 'sdk', 'node_modules', '@deepseek-ai')
  mkdirSync(scope, { recursive: true })
  for (const [name, relativeDir] of Object.entries(SDK_PROFILE_PLUGINS)) {
    const target = pluginPackageDir(relativeDir)
    if (!existsSync(join(target, 'package.json'))) {
      throw new Error(`sdk profile plugin package is missing at ${target}`)
    }
    ensureDirLink(join(scope, name), target)
  }
}

/** Make `link` a directory symlink to `target`, leaving an already-correct link in place. */
function ensureDirLink(link: string, target: string): void {
  try {
    if (lstatSync(link).isSymbolicLink() && readlinkSync(link) === target) return
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  rmSync(link, { recursive: true, force: true })
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir')
}
