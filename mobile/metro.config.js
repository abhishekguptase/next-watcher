const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')

const config = getDefaultConfig(__dirname)
const shared = path.resolve(__dirname, '../src/lib'), own = path.resolve(__dirname, 'src/platform')
config.watchFolders = [...(config.watchFolders ?? []), shared]

/** Parts of the website's library that depend on a browser, and what stands in for them here. */
const SWAPS = { db: 'db.ts', settings: 'settings.ts', platform: 'platform.ts' }

config.resolver.resolveRequest = (context, name, platform) => {
  const from = context.originModulePath
  const target = name.startsWith('@lib/') ? path.join(shared, name.slice(5))
    : name.startsWith('.') && from.startsWith(shared) ? path.resolve(path.dirname(from), name) : undefined
  if (target) {
    const swap = SWAPS[path.relative(shared, target)]
    return context.resolveRequest(context, swap ? path.join(own, swap) : target, platform)
  }
  if (name === 'dexie-react-hooks') return { type: 'sourceFile', filePath: path.join(own, 'live.ts') }
  // The website has its own copy of React next door. Everything here must use this app's.
  if (from.startsWith(shared)) return context.resolveRequest({ ...context, originModulePath: path.join(own, 'db.ts') }, name, platform)
  return context.resolveRequest(context, name, platform)
}
module.exports = config
