// Only for prebuilt anonymous public files. No evaluation or DOM injection.
const hash = async (body) => new Uint8Array(await crypto.subtle.digest('SHA-256', body))
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
export async function read(url) {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw Error('HTTP ' + res.status)
  return new Uint8Array(await res.arrayBuffer())
}
export async function unpack(common, patch) {
  const v = new DataView(patch.buffer, patch.byteOffset, patch.byteLength)
  let pos = 0
  const u32 = () => {
    const n = v.getUint32(pos, true)
    pos += 4
    return n
  }
  if (u32() !== 0x314b5053 || !same(await hash(common), patch.subarray(4, 36)))
    throw Error('wrong pack')
  pos = 68
  const size = u32()
  if (size > 8 * 1024 * 1024) throw Error('oversize')
  const result = new Uint8Array(size)
  let j = 0
  while (pos < patch.length) {
    const n = u32()
    if (n > patch.length - pos) throw Error('short literal')
    result.set(patch.subarray(pos, pos + n), j)
    j += n
    pos += n
    const start = u32(),
      count = u32()
    if (start + count > common.length) throw Error('invalid copy')
    result.set(common.subarray(start, start + count), j)
    j += count
  }
  if (j !== size || !same(await hash(result), patch.subarray(36, 68)))
    throw Error('content mismatch')
  return result
}
export function session(fetchFile = read) {
  let pack = null
  const pending = new Map()
  async function load(name) {
    if (!/^[a-z0-9-]+$/.test(name)) throw Error('invalid slug')
    if (!pack && name !== 'offpulse') return { body: await fetchFile(name), mode: 'cold' }
    try {
      if (!pack) pack = await fetchFile('shared')
      const body = await unpack(pack, await fetchFile(name + '.patch'))
      return { body, mode: 'reuse' }
    } catch {
      pack = null
      return { body: await fetchFile(name), mode: 'fallback' }
    }
  }
  return (name) => {
    if (!pending.has(name))
      pending.set(
        name,
        load(name).finally(() => pending.delete(name)),
      )
    return pending.get(name)
  }
}
