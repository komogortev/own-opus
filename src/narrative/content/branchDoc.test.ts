/**
 * `docs/BRANCHES.md` carries the register as rendered (`branchDoc.ts`): a row changed in code and not in the doc fails.
 * `UPDATE_BRANCHES=1` rewrites the generated block instead (the prose around it is kept).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BRANCHES, type Branch } from './branches'
import { DOC_BEGIN, DOC_END, renderBranches } from './branchDoc'

const DOC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'BRANCHES.md')

function block(text: string): string {
  const a = text.indexOf(DOC_BEGIN), b = text.indexOf(DOC_END)
  if (a < 0 || b < a) throw new Error('docs/BRANCHES.md: generated block markers missing')
  return text.slice(a, b + DOC_END.length).replace(/\r\n/g, '\n')
}

describe('docs/BRANCHES.md matches the register', () => {
  it('the generated block equals the render of content/branches.ts', () => {
    let text = readFileSync(DOC, 'utf8')
    if (process.env.UPDATE_BRANCHES) {
      const a = text.indexOf(DOC_BEGIN), b = text.indexOf(DOC_END)
      text = text.slice(0, a) + renderBranches(BRANCHES) + text.slice(b + DOC_END.length)
      writeFileSync(DOC, text)
    }
    expect(block(text)).toBe(renderBranches(BRANCHES))
  })

  it('KNOWN POSITIVE: a row edited in code and not in the doc is a difference', () => {
    const edited: Branch[] = BRANCHES.map((b) => (b.id === 'B11' ? { ...b, title: 'renamed' } : b))
    expect(block(readFileSync(DOC, 'utf8'))).not.toBe(renderBranches(edited))
  })
})
