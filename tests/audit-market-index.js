// Market index audit: the self-hosted `market/index.json` (format 1) is
// hand-maintained, so it is the one distribution file that can silently point
// users at a version that does not exist.
//
//   node tests/audit-market-index.js
//
// Checks the documented format-1 shape and, for the package in package.json,
// asserts that the index lists exactly the version being shipped. Exit code 1
// lists every finding.
const fs = require('node:fs')
const path = require('node:path')

const repo = path.resolve(__dirname, '..')
const indexFile = path.join(repo, 'market', 'index.json')
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'))
const findings = []

const localized = (value) =>
  typeof value === 'string'
    ? value.trim().length > 0
    : value !== null && typeof value === 'object' && typeof value.en === 'string' && value.en.trim().length > 0

if (!fs.existsSync(indexFile)) {
  findings.push('market/index.json: missing')
} else {
  let index
  try {
    index = JSON.parse(fs.readFileSync(indexFile, 'utf8'))
  } catch (error) {
    findings.push('market/index.json: invalid JSON (' + error.message + ')')
  }

  if (index !== undefined) {
    if (index.format !== 1) findings.push('market/index.json: format must be 1')
    if (!localized(index.title)) findings.push('market/index.json: title must be localized text')
    if (!Array.isArray(index.plugins) || index.plugins.length === 0) findings.push('market/index.json: plugins must be a non-empty array')

    const declaredCategories = new Set(Object.keys(index.metadata?.categories ?? {}))
    const declaredLabels = new Set(Object.keys(index.metadata?.labels ?? {}))
    const seen = new Set()

    for (const plugin of index.plugins ?? []) {
      const at = 'market/index.json: plugin ' + String(plugin.name)
      if (!/^[a-z0-9][a-z0-9._-]*$/.test(plugin.name ?? '')) findings.push(at + ' has an invalid npm name')
      if (seen.has(plugin.name)) findings.push(at + ' is listed twice')
      seen.add(plugin.name)
      if (!Array.isArray(plugin.versions) || plugin.versions.length === 0) {
        findings.push(at + ' needs a non-empty versions array')
        continue
      }
      for (const version of plugin.versions) {
        if (!/^\d+\.\d+\.\d+/.test(version.version ?? '')) findings.push(at + ' has an invalid version ' + String(version.version))
        if (!Number.isInteger(version.publishTimestamp)) findings.push(at + '@' + version.version + ' needs an integer publishTimestamp (seconds)')
        if (!version.source || !['npm', 'git'].includes(version.source.type)) findings.push(at + '@' + version.version + ' needs source.type npm|git')
        if (version.engines !== undefined && typeof version.engines.dsh !== 'string') findings.push(at + '@' + version.version + ' engines.dsh must be a string')
      }
      if (plugin.distTags !== undefined || plugin['dist-tags'] !== undefined) {
        const tags = plugin['dist-tags'] ?? {}
        const versions = new Set(plugin.versions.map((version) => version.version))
        for (const [tag, version] of Object.entries(tags)) {
          if (!versions.has(version)) findings.push(at + ' dist-tags.' + tag + ' points at an unlisted version ' + version)
        }
      }
      if (plugin.icon !== undefined && !/^(https:\/\/|data:image\/(svg\+xml|png|jpeg|webp);base64,)/.test(plugin.icon)) {
        findings.push(at + ' icon must be an https URL or an inline data:image base64')
      }
      if (plugin.metadata?.category !== undefined && !declaredCategories.has(plugin.metadata.category)) {
        findings.push(at + ' metadata.category "' + plugin.metadata.category + '" is not declared in metadata.categories')
      }
      for (const label of plugin.metadata?.labels ?? []) {
        if (!declaredLabels.has(label)) findings.push(at + ' metadata.labels "' + label + '" is not declared in metadata.labels')
      }
    }

    const mine = (index.plugins ?? []).find((plugin) => plugin.name === pkg.name)
    if (mine === undefined) {
      findings.push('market/index.json: no entry for package.json name "' + pkg.name + '"')
    } else {
      const versions = (mine.versions ?? []).map((version) => version.version)
      if (!versions.includes(pkg.version)) findings.push('market/index.json: missing version ' + pkg.version + ' (package.json)')
      if (mine['dist-tags']?.latest !== undefined && mine['dist-tags'].latest !== pkg.version) {
        findings.push('market/index.json: dist-tags.latest is ' + mine['dist-tags'].latest + ', package.json is ' + pkg.version)
      }
    }
  }
}

for (const finding of findings) console.log('FAIL  ' + finding)
console.log('market index: ' + (findings.length === 0 ? 'OK' : findings.length + ' finding(s)'))
process.exitCode = findings.length === 0 ? 0 : 1
