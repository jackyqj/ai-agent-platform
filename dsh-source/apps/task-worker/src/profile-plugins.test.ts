import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { ensureSdkProfilePlugins, workerDshHome } from './profile-plugins.ts'

test('worker DSH home follows DSH_HOME, then ~/.dsh', () => {
  assert.equal(workerDshHome({ DSH_HOME: '/var/dsh-home' }), '/var/dsh-home')
  assert.equal(workerDshHome({ DSH_HOME: '~/harness' }), join(homedir(), 'harness'))
  const fallback = workerDshHome({ DSH_HOME: '   ' })
  assert.equal(fallback, workerDshHome({}))
  assert.match(fallback, /\.dsh$/)
})

test('sdk profile node_modules resolves the worker plugins', () => {
  const home = mkdtempSync(join(tmpdir(), 'sdk-profile-plugins-'))
  try {
    const scope = join(home, 'profiles', 'sdk', 'node_modules', '@deepseek-ai')
    mkdirSync(scope, { recursive: true })
    symlinkSync(tmpdir(), join(scope, 'dsh-credentials-pg'), 'dir')
    writeFileSync(join(home, 'profiles', 'sdk', 'package.json'), '{"name":"dsh-profile-sdk","private":true}\n')

    ensureSdkProfilePlugins(home)
    ensureSdkProfilePlugins(home)

    const credentials = fileURLToPath(new URL('../../../packages/credentials/credentials-pg/', import.meta.url))
    const sandbox = fileURLToPath(new URL('../../../packages/platform/fs-sandbox-read/', import.meta.url))
    assert.equal(readlinkSync(join(scope, 'dsh-credentials-pg')), credentials)
    assert.equal(readlinkSync(join(scope, 'dsh-fs-sandbox-read')), sandbox)
    const req = createRequire(join(home, 'profiles', 'sdk', 'package.json'))
    assert.ok(req.resolve('@deepseek-ai/dsh-credentials-pg').startsWith(credentials))
    assert.ok(req.resolve('@deepseek-ai/dsh-fs-sandbox-read').startsWith(sandbox))
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
