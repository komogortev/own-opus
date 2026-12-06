import { describe, expect, it } from 'vitest'
import { LineQueue, readerGap, readingS } from './lineQueue'

describe('LineQueue', () => {
  it('says one line per gap, in order, and pushes append after what is pending', () => {
    const said: string[] = []
    const q = new LineQueue((_s, t) => said.push(t), 4)
    q.push([{ speaker: 'a', text: '1' }, { speaker: 'a', text: '2' }])
    q.tick(0)
    q.tick(1)
    expect(said).toEqual(['1'])
    q.push([{ speaker: 'b', text: '3' }])
    q.tick(4)
    q.tick(8)
    expect(said).toEqual(['1', '2', '3'])
    expect(q.size).toBe(0)
  })
  it('stays busy until the last line has had its gap on screen', () => {
    const q = new LineQueue(() => {}, 4)
    q.push([{ speaker: 'a', text: '1' }])
    expect(q.busy).toBe(true)
    q.tick(10)
    expect([q.size, q.busy]).toEqual([0, true])
    q.tick(13.9)
    expect(q.busy).toBe(true)
    q.tick(14)
    expect(q.busy).toBe(false)
  })
  it('clear drops what is pending', () => {
    const q = new LineQueue(() => {}, 4)
    q.push([{ speaker: 'a', text: '1' }])
    q.clear()
    q.tick(0)
    expect(q.said).toEqual([])
  })
})

describe('LineQueue at the reader\'s pace (dialogue pass 2026-12-05)', () => {
  const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen'
  it('a long line holds the queue as long as it takes to read; a short one keeps the gap', () => {
    const said: string[] = []
    const q = new LineQueue((_s, t) => said.push(t), 4, readerGap(4))
    q.push([{ speaker: 'a', text: long }, { speaker: 'a', text: 'short' }, { speaker: 'a', text: 'last' }])
    q.tick(0)
    q.tick(4)
    expect(said).toHaveLength(1) // 18 words: not replaced at the old 4 s
    q.tick(readingS(long))
    expect(said).toHaveLength(2)
    q.tick(readingS(long) + 3.9)
    expect(said).toHaveLength(2) // a short line still has its 4 s
  })
  it('advance says the next line on the next tick; a timed beat (hold) keeps its time', () => {
    const said: string[] = []
    const q = new LineQueue((_s, t) => said.push(t), 4, readerGap(4))
    q.push([{ speaker: 'a', text: 'first' }, { speaker: 'a', text: '', hold: 3 }, { speaker: 'a', text: 'after the hush' }])
    q.tick(0)
    q.tick(1)
    expect(q.advance()).toBe(true)
    q.tick(1.01)
    expect(said).toEqual(['first', '']) // the hush began
    expect(q.advance()).toBe(false)
    q.tick(2)
    expect(said).toHaveLength(2)
    q.tick(4.01)
    expect(said).toEqual(['first', '', 'after the hush'])
  })
})
