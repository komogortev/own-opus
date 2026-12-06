/**
 * The owner's readable list of the branch register (`docs/BRANCHES.md`), rendered from `branches.ts`. The doc's
 * generated block must equal this render (`branchDoc.test.ts`); `UPDATE_BRANCHES=1 pnpm vitest run branchDoc` rewrites it.
 */
import type { Branch } from './branches'

export const DOC_BEGIN = '<!-- branches:begin (generated from src/narrative/content/branches.ts; do not edit by hand) -->'
export const DOC_END = '<!-- branches:end -->'

const cell = (s: string) => s.replace(/\|/g, '\\|')

export function renderBranches(rows: readonly Branch[]): string {
  const out: string[] = [DOC_BEGIN, '']
  out.push('| Id | Branch | Episode | Owner | Status | Resolutions |', '|---|---|---|---|---|---|')
  for (const b of rows) out.push(`| ${b.id} | ${cell(b.title)} | ${cell(b.episode)} | ${b.owner ?? '—'} | ${b.status} | ${b.resolutions.map((r) => `\`${r.id}\``).join(' · ')} |`)
  for (const b of rows) {
    out.push('', `### ${b.id} — ${b.title}${b.status === 'declared' ? ' (declared, not built)' : ''}`, '')
    out.push(`- **Opens:** ${b.trigger}`)
    out.push(`- **Code:** ${b.code.map((c) => `\`${c}\``).join(', ')}`)
    if (b.fixed) out.push(`- **Corrected from the inventory:** ${b.fixed}`)
    out.push('', '| Resolution | Kind | Takes it | Writes |', '|---|---|---|---|')
    for (const r of b.resolutions) out.push(`| \`${b.id}:${r.id}\` | ${r.kind} | ${cell(r.takes)} | ${cell(r.writes)} |`)
  }
  out.push('', DOC_END)
  return out.join('\n')
}
