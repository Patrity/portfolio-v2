import { describe, it, expect } from 'vitest'
import { chunkText, paragraphTimings, wavToPcm, CHUNK_GAP_SECONDS } from './tts'

describe('chunkText', () => {
  // Each chunk is synthesized independently, so every boundary resets prosody. Short
  // paragraphs shipped as their own chunks came back flat and slow next to long ones,
  // which is audible as uneven pacing across a finished post.
  it('packs adjacent short paragraphs into one chunk', () => {
    const c = chunkText('One two three.\n\nFour five six.', 100)
    expect(c).toEqual(['One two three.\nFour five six.'])
  })

  it('starts a new chunk once packing would exceed the budget', () => {
    const c = chunkText('alpha beta.\n\ngamma delta.\n\nepsilon zeta.', 4)
    expect(c).toEqual(['alpha beta.\ngamma delta.', 'epsilon zeta.'])
    for (const chunk of c) expect(chunk.split(/\s+/).length).toBeLessThanOrEqual(4)
  })

  it('preserves the paragraph break inside a packed chunk', () => {
    expect(chunkText('One.\n\nTwo.', 100)[0]).toContain('\n')
  })

  it('never exceeds the word budget', () => {
    // The 512-token cap counts the reference clip + transcript (~290 tokens),
    // so overrunning here is a hard RuntimeError from Breeze, not a soft truncation.
    const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} with padding words.`).join(' ')
    const c = chunkText(long, 25)
    expect(c.length).toBeGreaterThan(1)
    for (const chunk of c) expect(chunk.split(/\s+/).length).toBeLessThanOrEqual(25)
  })

  it('splits an oversized paragraph on sentence boundaries', () => {
    const c = chunkText('Alpha beta gamma. Delta epsilon zeta. Eta theta iota.', 4)
    expect(c.length).toBe(3)
    expect(c[0]).toBe('Alpha beta gamma.')
  })

  it('keeps every word of an oversized paragraph, including decimals and brackets', () => {
    const para = 'It went from 24.85 to 24.84 today. Qwen3.5-9B gained 48 percent (caching will help, since prompts were uncached.) The rest is fine!'
    expect(chunkText(para, 6).join(' ')).toBe(para)
  })

  it('drops blank paragraphs', () => {
    expect(chunkText('One.\n\n\n\nTwo.', 100)).toEqual(['One.\nTwo.'])
  })

  it('handles a paragraph with no terminal punctuation', () => {
    const c = chunkText('no full stop here at all', 3)
    expect(c.join(' ').split(/\s+/).length).toBe(6)
  })
})

describe('wavToPcm', () => {
  const wav = (rate: number, extra = false) => {
    const fmt = Buffer.alloc(24); fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt32LE(rate, 12)
    const list = extra ? Buffer.concat([Buffer.from('LIST'), Buffer.from([3, 0, 0, 0, 1, 2, 3, 0])]) : Buffer.alloc(0)
    const data = Buffer.concat([Buffer.from('data'), Buffer.from([4, 0, 0, 0, 9, 8, 7, 6])])
    return Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVE'), fmt, list, data])
  }
  it('returns the samples, skipping other chunks', () => {
    expect([...wavToPcm(wav(24000, true))]).toEqual([9, 8, 7, 6])
  })
  it('refuses a sample rate the timeline would get wrong', () => {
    expect(() => wavToPcm(wav(44100))).toThrow('24000')
  })
})

describe('paragraphTimings', () => {
  it('spreads time by characters and counts the gap between chunks', () => {
    const t = paragraphTimings(['aaaa', 'bbbb', 'cccc'], ['aaaa\nbbbb', 'cccc'], [8, 3])
    expect(t.map(p => p.start)).toEqual([0, 4, 8 + CHUNK_GAP_SECONDS])
    expect(t[2].end).toBe(11 + CHUNK_GAP_SECONDS)
  })
  it('handles a paragraph split across chunks', () => {
    const t = paragraphTimings(['aaaa. bbbb.', 'cc'], ['aaaa.', 'bbbb.', 'cc'], [1, 1, 1])
    expect(t[1].start).toBe(2 + 2 * CHUNK_GAP_SECONDS)
  })
})
