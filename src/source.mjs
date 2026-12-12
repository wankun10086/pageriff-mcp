import { open, realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { z } from 'zod'

export const designId = z.string().regex(/^PR-[A-F0-9]{8,32}$/)
const maxBytes = 512 * 1024

// Return only fields in the handoff contract, never browser state or local paths.
const object = z.record(z.string(),z.unknown())
const pack = z.object({
  id: designId,
  brief: object,
  layout: object,
  style: object,
  prompt: z.string(),
  assets: z.array(object),
  guidelines: z.union([z.string(), object, z.array(z.unknown())])
})

function verify(data,id) {
  const design=pack.parse(data)
  if(id && id!==design.id) throw Error('Unexpected design')
  return design
}

function local(root) {
  if(!isAbsolute(root)) throw Error('Use an absolute path')
  async function design(id) {
    if(id) designId.parse(id)
    const base=await realpath(root)
    const directory=(await stat(base)).isDirectory()
    if(directory && !id) throw Error('Select a design')
    const file=directory ? await realpath(join(base,id+'.json')) : base
    if(directory && dirname(file)!==base) throw Error('Invalid export path')
    const handle=await open(file,'r')
    try {
      const info=await handle.stat()
      if(!info.isFile() || info.size>maxBytes) throw Error('Invalid file')
      const contents=await handle.readFile('utf8')
      return verify(JSON.parse(contents.replace(/^\uFEFF/,'')),id)
    } finally {
      await handle.close()
    }
  }
  return {
    design,
    async search(query,id) {
      const {assets}=await design(id)
      const term=query.trim().toLowerCase()
      return assets.filter(item=>JSON.stringify(item).toLowerCase().includes(term)).slice(0,20)
    }
  }
}

function online(host,token) {
  const base = new URL(host)
  const loopback = ['localhost','127.0.0.1','[::1]'].includes(base.hostname)
  if(base.username || base.password || base.search || base.hash || base.pathname!=='/' ||
     !(base.protocol==='https:' || (base.protocol==='http:' && loopback)) ||
     !/^[A-Za-z0-9_-]{32,128}$/.test(token??'')) throw Error('Invalid API settings')

  async function read(path,privateRoute) {
    const headers={accept:'application/json'}
    if(privateRoute) headers.authorization='Bearer '+token
    const response=await fetch(new URL('/api/'+path,base),{
      headers,redirect:'error',signal:AbortSignal.timeout(10000)
    })
    if(!response.ok || !response.body) throw Error('Unavailable')
    const reader=response.body.getReader()
    const chunks=[]
    let length=0
    try {
      while(true) {
        const {done,value}=await reader.read()
        if(done) break
        length+=value.byteLength
        if(length>maxBytes) throw Error('Unexpected response size')
        chunks.push(value)
      }
    } finally { await reader.cancel() }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }

  return {
    async design(id) {
      const data=await read('designs/'+designId.parse(id),true)
      return verify(data,id)
    },
    async search(query) {
      const data=await read('resources?q='+encodeURIComponent(query),false)
      return z.array(object).parse(data.resources).slice(0,20)
    }
  }
}

export function connect({PAGERIFF_FILE, PAGERIFF_API_URL, PAGERIFF_TOKEN}) {
  if(PAGERIFF_FILE && (PAGERIFF_API_URL || PAGERIFF_TOKEN)) throw Error('Choose one source')
  return PAGERIFF_FILE ? local(PAGERIFF_FILE) : online(PAGERIFF_API_URL,PAGERIFF_TOKEN)
}
