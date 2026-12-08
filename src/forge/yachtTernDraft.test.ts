/**
 * L66: the hero draft as a def file. The committed `yachtTernDraft.ts` is what the forge writes for draft rev 47
 * (`build/ternDraft.ts`), so the game imports exactly the draft the owner sculpted. Regenerate after a new draft rev:
 * `$env:WRITE_TERN_DRAFT='1'; pnpm vitest run src/forge/yachtTernDraft.test.ts` (with TERN_DRAFT_REV bumped).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Forge } from '@/forge/forge'
import { assetFromModule } from '@/forge/source'
import { TERN_DRAFT_REV, buildTernDraft, type TernDraft } from '@/forge/build/ternDraft'
import * as saved from '@/entities/defs/yachtTern'

const FILE = new URL('../entities/defs/yachtTernDraft.ts', import.meta.url)
const draft = JSON.parse(readFileSync(`docs/forge-drafts/yacht-draft-rev${TERN_DRAFT_REV}.json`, 'utf-8')) as TernDraft
const built = buildTernDraft(draft, assetFromModule('YACHT_TERN', saved as unknown as Record<string, unknown>))
const HEADER = [
  `YACHT_TERN_DRAFT: the owner's hero draft rev ${TERN_DRAFT_REV} (\`docs/forge-drafts/\`), written by the forge's source writer`,
  `from \`src/forge/build/ternDraft.ts\` (L66). The game mounts it through \`mountAsset\`; regenerate, do not edit by hand.`,
].join('\n')
const body = (s: string) => s.slice(s.indexOf('import type')).replace(/\r\n/g, '\n')

describe('yacht.tern draft (L66)', () => {
  it('the def file is what the forge writes for the draft', async () => {
    const text = new Forge().load(built).source(HEADER)
    if (process.env.WRITE_TERN_DRAFT) writeFileSync(FILE, text)
    expect(body(readFileSync(FILE, 'utf8'))).toBe(body(text))
    const mod = (await import('@/entities/defs/yachtTernDraft')) as unknown as Record<string, unknown>
    const back = assetFromModule('YACHT_TERN_DRAFT', mod)
    expect(back.lods[0]!.parts.length).toBe(draft.parts.length)
    expect(back.doors?.map((d) => d.open)).toContain('iris')
    expect(back.poses?.map((p) => p.name)).toEqual(['sails'])
  })
})
