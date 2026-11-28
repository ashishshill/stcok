// Usage: node scripts/check-sfc.mjs app/pages/foo.vue [more.vue ...]   (or a directory)
// Compiles each Vue SFC (script + template) and reports syntax errors. Does not need a browser.
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import { readFileSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const files = []
const walk = p => { if (statSync(p).isDirectory()) readdirSync(p).forEach(f => walk(join(p, f))); else if (p.endsWith('.vue')) files.push(p) }
process.argv.slice(2).forEach(walk)
let bad = 0
for (const f of files) {
  const src = readFileSync(f, 'utf8'); const { descriptor, errors } = parse(src, { filename: f })
  const errs = [...errors]
  try {
    let bindings
    if (descriptor.script || descriptor.scriptSetup) { const s = compileScript(descriptor, { id: f }); bindings = s.bindings }
    if (descriptor.template) { const t = compileTemplate({ source: descriptor.template.content, filename: f, id: f, compilerOptions: { bindingMetadata: bindings } }); errs.push(...t.errors) }
  } catch (e) { errs.push(e) }
  if (errs.length) { bad++; console.log('✗', f); errs.forEach(e => console.log('   ', e.message || e, e.loc ? `(line ${e.loc.start.line})` : '')) } else console.log('✓', f)
}
process.exit(bad ? 1 : 0)
