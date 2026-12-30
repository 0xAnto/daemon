import { gunzipSync } from 'node:zlib'
import { isFit, parseFit } from './fit'
import { ImportError, type RawActivity } from './raw'
import { parseXml } from './xml'
import { zipEntries } from './zip'

export const MAX_FILES = 50
const MB = 1024 * 1024
const MAX_FILE_BYTES = 25 * MB
const TOO_LARGE = 'This file is larger than 25 MB.'

/** What the ZIP files of one upload can still contain. */
export const zipBudget = () => ({ files: MAX_FILES, bytes: 200 * MB })
export type ZipBudget = ReturnType<typeof zipBudget>

export interface ActivityFile {
  name: string
  /** Throws an ImportError if the file is not a good activity file. */
  parse(): RawActivity[]
}

const startsWith = (data: Uint8Array, ...bytes: number[]) => bytes.every((byte, i) => data[i] === byte)
const isZip = (data: Uint8Array) => startsWith(data, 0x50, 0x4b)

/** Runs a decompression with the size limit of one file. */
function unpack(run: (maxBytes: number) => Uint8Array, budget?: ZipBudget): Uint8Array {
  const limit = Math.min(MAX_FILE_BYTES, budget?.bytes ?? Infinity)
  if (limit <= 0) throw new ImportError('The files in the ZIP are larger than 200 MB in total.')
  let used = limit
  try {
    const data = run(limit)
    used = data.length
    return data
  } catch (err) {
    if (err instanceof ImportError) throw err
    if ((err as { code?: string }).code !== 'ERR_BUFFER_TOO_LARGE') throw new ImportError('This file is damaged or not complete.')
    throw new ImportError(limit < MAX_FILE_BYTES ? 'The files in the ZIP are larger than 200 MB in total.' : TOO_LARGE)
  } finally {
    if (budget) budget.bytes -= used
  }
}

/** The content gives the format. */
function parseData(packed: Uint8Array, budget?: ZipBudget): RawActivity[] {
  const data = startsWith(packed, 0x1f, 0x8b) ? unpack((maxOutputLength) => gunzipSync(packed, { maxOutputLength }), budget) : packed
  if (!data.length) throw new ImportError('This file is empty.')
  if (isZip(data)) throw new ImportError('This is a ZIP file in a different archive. Extract it first.')
  if (isFit(data)) return parseFit(data)
  // Some Strava files have spaces before the XML declaration.
  const text = new TextDecoder().decode(data).trimStart()
  if (!text.startsWith('<')) throw new ImportError('This is not a FIT, GPX, or TCX file.')
  return parseXml(text)
}

/** The file, or the activity files in it if it is a ZIP archive. Each FIT, GPX, or TCX file can have gzip. */
export async function openFile(file: File, budget: ZipBudget): Promise<ActivityFile[]> {
  if (!isZip(new Uint8Array(await file.slice(0, 2).arrayBuffer()))) {
    if (file.size > MAX_FILE_BYTES) throw new ImportError(TOO_LARGE)
    const data = new Uint8Array(await file.arrayBuffer())
    return [{ name: file.name, parse: () => parseData(data) }]
  }
  if (file.size > 200 * MB) throw new ImportError('This ZIP file is larger than 200 MB.')
  const entries = zipEntries(new Uint8Array(await file.arrayBuffer()))
  if (!entries.length) throw new ImportError('This ZIP file has no FIT, GPX, or TCX file.')
  if (entries.length > budget.files) {
    throw new ImportError(`The ZIP files have more than ${MAX_FILES} activity files. Extract them, then import a maximum of ${MAX_FILES} files at a time.`)
  }
  budget.files -= entries.length
  return entries.map(({ name, read }) => ({ name, parse: () => parseData(unpack(read, budget), budget) }))
}
