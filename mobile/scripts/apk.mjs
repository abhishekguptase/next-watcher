// Builds an installable APK: node scripts/apk.mjs [--emulator]. Needs JDK 17 and the Android SDK (see the README).
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), local = process.env.LOCALAPPDATA ?? ''
process.env.ANDROID_HOME ??= join(local, 'Android', 'Sdk')
if (!process.env.JAVA_HOME && existsSync(join(local, 'Programs', 'jdk-17'))) process.env.JAVA_HOME = join(local, 'Programs', 'jdk-17')
process.env.NODE_ENV = 'production'

function run(cmd, args, cwd = root) {
  const { status } = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (status) process.exit(status)
}
// Nearly every phone is arm64. The emulator on a PC is x86_64.
const chips = process.argv.includes('--emulator') ? 'arm64-v8a,x86_64' : 'arm64-v8a', android = join(root, 'android')
const props = join(android, 'gradle.properties'), age = f => (existsSync(f) ? statSync(f).mtimeMs : 0)
// Making the Android project again throws away everything already compiled, so only do it when what goes into it changed.
if (['app.config.ts', 'package.json', 'assets/icon-front.png'].some(f => age(join(root, f)) > age(props))) {
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install', '--clean'])
  // One job at a time keeps the build inside the memory of a small computer.
  writeFileSync(props, readFileSync(props, 'utf8').replace(/^org\.gradle\.(jvmargs|parallel|workers\.max)=.*\r?\n?/gm, '').trimEnd() +
    '\norg.gradle.jvmargs=-Xmx2560m -XX:MaxMetaspaceSize=768m\norg.gradle.parallel=false\norg.gradle.workers.max=3\n')
  const wrapper = join(android, 'gradle', 'wrapper', 'gradle-wrapper.properties')
  writeFileSync(wrapper, readFileSync(wrapper, 'utf8').replace(/networkTimeout=\d+/, 'networkTimeout=60000'))
}
run(process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew', ['assembleRelease', `-PreactNativeArchitectures=${chips}`, ...(process.platform === 'win32' ? ['--init-script', '../scripts/cmake.gradle'] : []), '--no-daemon', '--console=plain'], android)
const out = join(root, 'build', 'next-watcher.apk')
mkdirSync(dirname(out), { recursive: true })
copyFileSync(join(android, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), out)
console.log(`\n${out} (${(statSync(out).size / 1048576).toFixed(0)} MB)`)
