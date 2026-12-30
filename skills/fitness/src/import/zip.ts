import { inflateRawSync } from 'node:zlib'
import { ImportError } from './raw'

export interface ZipEntry {
  /** Without its folders. */
  name: string
  /** The real size decides, not the size in the header. Throws ERR_BUFFER_TOO_LARGE above `maxBytes`. */
  read(maxBytes: number): Uint8Array
}

const END = 0x06054b50
const ENTRY = 0x02014b50
const LOCAL = 0x04034b50

/** The activity files of a ZIP archive. Other files are not read. */
export function zipEntries(data: Uint8Array): ZipEntry[] {
  const zip = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  try {
    // The end record can have a comment of 64 KB after it.
    let end = zip.length - 22
    while (zip.readUInt32LE(end) !== END) if (--end < zip.length - 22 - 0xffff) throw new Error('no end record')

    const entries: ZipEntry[] = []
    let at = zip.readUInt32LE(end + 16)
    for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
      if (zip.readUInt32LE(at) !== ENTRY) throw new Error('no entry')
      const [flags, method] = [zip.readUInt16LE(at + 8), zip.readUInt16LE(at + 10)]
      const [size, local] = [zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 42)]
      const nameEnd = at + 46 + zip.readUInt16LE(at + 28)
      const name = zip.toString('utf8', at + 46, nameEnd).split(/[/\\]/).at(-1) ?? ''
      at = nameEnd + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
      // macOS adds a "._run.fit" for each "run.fit".
      if (name.startsWith('.') || !/\.(fit|gpx|tcx|gz)$/i.test(name)) continue
      entries.push({
        name,
        read(maxBytes) {
          if (flags & 1) throw new ImportError('This file has a password.')
          if (zip.readUInt32LE(local) !== LOCAL) throw new Error('no local header')
          const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
          const content = zip.subarray(start, start + size)
          if (method === 8) return inflateRawSync(content, { maxOutputLength: maxBytes })
          if (method !== 0) throw new Error('unknown method')
          if (content.length > maxBytes) throw Object.assign(new Error('too large'), { code: 'ERR_BUFFER_TOO_LARGE' })
          return content
        },
      })
    }
    return entries
  } catch {
    throw new ImportError('This ZIP file is damaged or not complete.')
  }
}
