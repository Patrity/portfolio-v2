// Breeze TTS 2 adapter, through audio.cpp on the rig. The standalone Python Breeze server
// (:8880, multipart) was retired on 2026-10-20. See homelab/audio-cpp-reference.md.
//
// Requires in-repo (the clip rides along on every call):
//   assets/voice/tony.wav   - the reference clip
//   assets/voice/tony.txt   - its EXACT transcript
//
// audio.cpp is LAN-only (192.168.2.25). It serves one request per model and queues the rest,
// answering 503 if the queue wait runs out.

import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'

const SR = 24000

export interface TtsOptions {
  /** STT endpoint used to read each chunk back. Unset disables verification. */
  sttUrl?: string
  sttModel: string
  /** Re-renders allowed per chunk when the read-back looks wrong. */
  maxRetries: number
  server: string          // http://192.168.2.25:8885
  refAudio: string        // assets/voice/tony.wav
  refText: string         // assets/voice/tony.txt contents
  instruction: string     // narration direction, e.g. "Warm, measured documentary narration."
  cfgScale: number        // 4 — also what lifts the prompt cap 256 -> 512
  temperature: number
  seed: number
  maxWords: number        // ~100. cap is 512 tokens INCLUDING the reference (~290)
  format: 'wav' | 'mp3'
}

/** Split into request-sized pieces on paragraph, then sentence, boundaries. */
/**
 * Split into synthesis chunks, packing ADJACENT paragraphs together up to the budget.
 *
 * Each chunk is generated independently, so every boundary resets prosody. Emitting one
 * chunk per paragraph left five- and seven-word chunks sitting next to seventy-word ones,
 * and the short ones came back flat and slow — audible as uneven pacing and energy across
 * the finished file. Packing keeps chunk sizes in the same band so the delivery matches.
 */
export function chunkText(text: string, maxWords: number): string[] {
  const out: string[] = []
  const paras = text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  const words = (t: string) => t.split(/\s+/).length

  // Pack consecutive short paragraphs into one chunk before falling back to sentences.
  const packed: string[] = []
  for (const para of paras) {
    const prev = packed[packed.length - 1]
    if (prev && words(prev) + words(para) <= maxWords) packed[packed.length - 1] = `${prev}\n${para}`
    else packed.push(para)
  }

  for (const para of packed) {
    if (words(para) <= maxWords) { out.push(para); continue }
    // too long: fall back to sentences, accumulating up to the budget
    let buf: string[] = []
    let n = 0
    // Split on whitespace after a terminator. Matching sentences instead silently dropped any
    // text before a decimal (24.85) or a period inside brackets, since neither fit the pattern.
    for (const sent of para.split(/(?<=[.!?]["')\]]*)\s+/)) {
      const w = sent.trim().split(/\s+/).length
      if (n + w > maxWords && buf.length) { out.push(buf.join(' ').trim()); buf = []; n = 0 }
      buf.push(sent.trim()); n += w
    }
    if (buf.length) out.push(buf.join(' ').trim())
  }
  return out
}

/** Pull the sample data out of a WAV, walking chunks since audio.cpp may add its own. */
export function wavToPcm(wav: Buffer): Buffer {
  if (wav.toString('latin1', 0, 4) !== 'RIFF') throw new Error('TTS did not return a WAV')
  const rate = wav.readUInt32LE(24)
  if (rate !== SR) throw new Error(`expected ${SR} Hz audio, got ${rate}`)
  for (let i = 12; i + 8 <= wav.length; i += 8 + wav.readUInt32LE(i + 4) + (wav.readUInt32LE(i + 4) % 2)) {
    if (wav.toString('latin1', i, i + 4) === 'data') return wav.subarray(i + 8, i + 8 + wav.readUInt32LE(i + 4))
  }
  throw new Error('WAV has no data chunk')
}

async function synthesizeChunk(text: string, o: TtsOptions, refBytes: Buffer): Promise<Buffer> {
  const body = JSON.stringify({
    model: 'breeze-tts',
    input: text,
    instructions: o.instruction,   // plural: audio.cpp silently ignores `instruction`
    voice_ref: { type: 'base64', data: refBytes.toString('base64') },
    reference_text: o.refText,
    response_format: 'wav',
    options: { guidance_scale: String(o.cfgScale), temperature: String(o.temperature), seed: String(o.seed) },
  })

  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`${o.server}/v1/audio/speech`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    })
    if (res.status === 503) { await new Promise(r => setTimeout(r, 1500 * (attempt + 1))); continue }
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new Error(`TTS failed: HTTP ${res.status}${detail ? ` ${detail.slice(0, 300)}` : ''}`)
    }
    return wavToPcm(Buffer.from(await res.arrayBuffer()))
  }
  throw new Error('TTS stayed busy after retries')
}

function pcmToWav(pcm: Buffer, sampleRate = SR): Buffer {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)          // PCM chunk size
  header.writeUInt16LE(1, 20)           // format = PCM
  header.writeUInt16LE(1, 22)           // mono
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)  // byte rate
  header.writeUInt16LE(2, 32)           // block align
  header.writeUInt16LE(16, 34)          // bits per sample
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

function wavToMp3(wav: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', '128k', '-f', 'mp3', 'pipe:1'])
    const out: Buffer[] = []; const err: Buffer[] = []
    ff.stdout.on('data', c => out.push(c))
    ff.stderr.on('data', c => err.push(c))
    ff.on('error', reject)
    ff.on('close', code => code === 0
      ? resolve(Buffer.concat(out))
      : reject(new Error(`ffmpeg exited ${code}: ${Buffer.concat(err).toString().slice(0, 300)}`)))
    ff.stdin.end(wav)
  })
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * Read a rendered chunk back with STT and decide whether Breeze actually said it.
 *
 * Breeze has two silent failure modes and neither changes the HTTP status:
 *   babble     - fluent-sounding invented words ("Woot Pound saves like far all 600 watts")
 *   repetition - one clause looped dozens of times
 * Babble is caught by novel word adjacencies; repetition is caught by length, since the
 * looped text is entirely in-vocabulary and scores perfectly on every content metric.
 */
async function chunkLooksWrong(pcm: Buffer, expected: string, o: TtsOptions): Promise<string | null> {
  if (!o.sttUrl) return null
  let heard: string
  try {
    const form = new FormData()
    form.set('file', new Blob([pcmToWav(pcm)], { type: 'audio/wav' }), 'c.wav')
    form.set('model', o.sttModel)
    const res = await fetch(o.sttUrl, { method: 'POST', body: form })
    if (!res.ok) return null                       // STT down: do not block the render
    heard = norm((await res.json() as { text?: string }).text ?? '')
  } catch { return null }
  if (!heard) return 'silent'

  const want = norm(expected).split(' ')
  const got = heard.split(' ')

  // Repetition/truncation: a loop inflates the transcript, a dropped tail shrinks it.
  const ratio = got.length / Math.max(want.length, 1)
  if (ratio > 1.35) return `repetition (heard ${got.length} words for ${want.length})`
  if (ratio < 0.65) return `truncated (heard ${got.length} words for ${want.length})`

  const bigrams = (w: string[]) => {
    const s = new Set<string>()
    for (let i = 0; i < w.length - 1; i++) s.add(w[i] + ' ' + w[i + 1])
    return s
  }
  const wantPairs = bigrams(want)
  const gotPairs = bigrams(got)

  // Babble: fluent, but its word PAIRS are novel. (precision)
  let hit = 0
  for (const g of gotPairs) if (wantPairs.has(g)) hit++
  const precision = gotPairs.size ? hit / gotPairs.size : 1
  if (precision < 0.55) return `babble (${(precision * 100).toFixed(0)}% phrase match)`

  // Dropped clause: the audio is perfectly clean but a phrase never got said. Precision
  // stays high because everything heard IS in the source, so only recall catches it.
  // Skipped on very short chunks: a six-word heading has five bigrams, so one STT
  // normalisation ("Wall Four" -> "Wall 4") reads as 20% loss and retries forever.
  if (want.length < 12) return null
  let found = 0
  for (const w of wantPairs) if (gotPairs.has(w)) found++
  const recall = wantPairs.size ? found / wantPairs.size : 1
  if (recall < 0.7) return `dropped content (${(recall * 100).toFixed(0)}% of phrases heard)`
  return null
}

export const CHUNK_GAP_SECONDS = 0.35

const countChars = (t: string) => t.replace(/\s/g, '').length

/**
 * Time each paragraph from the render itself: every chunk's real duration is known, and
 * inside a chunk speech is spread by character count. Error resets at each chunk, so it
 * cannot accumulate. Parakeet, the rig's STT, doesn't return word timestamps.
 */
export function paragraphTimings(paragraphs: string[], chunks: string[], durations: number[]) {
  const spans: { from: number, chars: number, start: number, seconds: number }[] = []
  let from = 0
  let start = 0
  chunks.forEach((c, i) => {
    spans.push({ from, chars: countChars(c), start, seconds: durations[i] })
    from += countChars(c)
    start += durations[i] + CHUNK_GAP_SECONDS
  })
  const total = start - CHUNK_GAP_SECONDS
  const timeAt = (offset: number) => {
    const s = spans.findLast(x => offset >= x.from) ?? spans[0]
    return s.start + (Math.min(offset - s.from, s.chars) / Math.max(s.chars, 1)) * s.seconds
  }
  let offset = 0
  const starts = paragraphs.map((p) => {
    const at = timeAt(offset)
    offset += countChars(p)
    return at
  })
  return paragraphs.map((text, i) => ({ start: starts[i], end: starts[i + 1] ?? total, text }))
}

export interface Rendered { audio: Buffer, chunks: string[], durations: number[] }

export async function synthesize(text: string, o: TtsOptions): Promise<Rendered> {
  const refBytes = await readFile(o.refAudio)
  const chunks = chunkText(text, o.maxWords)
  const gap = Buffer.alloc(Math.round(SR * CHUNK_GAP_SECONDS) * 2)   // between chunks, mono s16
  const parts: Buffer[] = []
  const durations: number[] = []
  let retries = 0

  for (let i = 0; i < chunks.length; i++) {
    process.stderr.write(`  chunk ${i + 1}/${chunks.length} (${chunks[i].split(/\s+/).length}w)`)
    let pcm: Buffer | undefined
    // The failure is deterministic for a given seed, so a retry must move the seed.
    for (let attempt = 0; attempt <= o.maxRetries; attempt++) {
      const seed = o.seed + attempt * 7919
      pcm = await synthesizeChunk(chunks[i], { ...o, seed }, refBytes)
      const problem = await chunkLooksWrong(pcm, chunks[i], o)
      if (!problem) { if (attempt) process.stderr.write(` ok after ${attempt} retry`); break }
      retries++
      process.stderr.write(`\n    ${problem} -> reseed`)
      if (attempt === o.maxRetries) process.stderr.write(`\n    WARNING: still bad, keeping last take`)
    }
    process.stderr.write('\n')
    parts.push(pcm!)
    durations.push(pcm!.length / 2 / SR)
    if (i < chunks.length - 1) parts.push(gap)
  }
  if (retries) process.stderr.write(`  re-rendered ${retries} bad chunk(s)\n`)

  const wav = pcmToWav(Buffer.concat(parts))
  return { audio: o.format === 'mp3' ? await wavToMp3(wav) : wav, chunks, durations }
}
