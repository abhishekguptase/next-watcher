// VS Code terminals can start in "c:\"; Windows then loads vitest twice under two spellings of the
// same path and every test file fails. Starting it from the real path avoids that.
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

const root = realpathSync.native(process.cwd())
const { status } = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)],
  { cwd: root, stdio: 'inherit' })
process.exit(status ?? 1)
