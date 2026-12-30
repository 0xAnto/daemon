import { gunzipSync } from 'node:zlib'
import { isFit, parseFit } from './fit'
import { ImportError, type RawActivity } from './raw'
import { parseXml } from './xml'

export const MAX_FILES = 50
export const MAX_FILE_BYTES = 25 * 1024 * 1024
const TOO_LARGE = 'This file is larger than 25 MB.'

function gunzip(data: Uint8Array): Uint8Array {
  try {
    return gunzipSync(data, { maxOutputLength: MAX_FILE_BYTES })
  } catch (err) {
    throw new ImportError((err as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE' ? TOO_LARGE : 'This GZ file is damaged or not complete.')
  }
}

const startsWith = (data: Uint8Array, ...bytes: number[]) => bytes.every((byte, i) => data[i] === byte)

/** The activities of a FIT, GPX, or TCX file, with or without gzip. The content gives the format. */
export async function parseFile(file: Blob): Promise<RawActivity[]> {
  if (file.size > MAX_FILE_BYTES) throw new ImportError(TOO_LARGE)
  let data = new Uint8Array(await file.arrayBuffer())
  if (startsWith(data, 0x1f, 0x8b)) data = new Uint8Array(gunzip(data))
  if (!data.length) throw new ImportError('This file is empty.')
  if (startsWith(data, 0x50, 0x4b)) throw new ImportError('This is a ZIP file. Extract it, then select the files in it.')
  if (isFit(data)) return parseFit(data)
  // Some Strava files have spaces before the XML declaration.
  const text = new TextDecoder().decode(data).trimStart()
  if (!text.startsWith('<')) throw new ImportError('This is not a FIT, GPX, or TCX file.')
  return parseXml(text)
}
