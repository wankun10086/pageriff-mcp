import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { connect,designId } from '../src/source.mjs'

const check=(ok,label)=>{if(!ok) throw Error('PageRiff smoke check failed — '+label)}

function fixture() {
  return {
    id:'PR-'+randomUUID().replaceAll('-','').slice(0,16).toUpperCase(),
    brief:{
      name:'Sample',description:'Example project for local testing',headline:'Preview your text',
      cta:'Preview',audience:'Editors',kind:'desktop',features:['Compare draft text']
    },
    layout:{id:'cinema'}, style:{id:'dusk'}, prompt:'Build the preview',
    assets:[{name:'Sample font',access:'reference'}], guidelines:{checks:['Check keyboard focus']}
  }
}

async function withClient(env,run) {
  const transport=new StdioClientTransport({
    command:process.execPath,
    args:[fileURLToPath(new URL('../src/index.mjs',import.meta.url))],
    env
  })
  const client=new Client({name:'pageriff-smoke',version:'1'})
  try {
    await client.connect(transport)
    await run((name,args)=>client.callTool({name,arguments:args}))
  } finally {await client.close()}
}

async function verify(call,pack) {
  const {id,brief,layout,style,prompt,assets,guidelines}=pack
  for(const [name,expected] of [
    ['get_design',{id,brief,layout,style,prompt}],
    ['get_assets',{id,assets}],
    ['get_guidelines',{id,guidelines,style,layout}]
  ]) {
    const result=await call(name,{id})
    check(!result.isError && isDeepStrictEqual(JSON.parse(result.content[0].text),expected),name)
  }
  const found=await call('search_resources',{query:'font',id})
  check(!found.isError && JSON.parse(found.content[0].text).resources.length>0,'resource lookup')
  check((await call('get_design',{id:id==='PR-00000000'?'PR-11111111':'PR-00000000'})).isError,'unknown ID')
}

async function roundTrip(origin,pack) {
  const token=randomUUID()
  const env={PAGERIFF_API_URL:origin,PAGERIFF_TOKEN:token}
  connect(env) // Apply the same HTTPS and origin constraints before creating a fixture.
  const url=new URL('/api/designs',origin)
  const request=(method,path,body)=>fetch(url.href+path,{
    method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    redirect:'error',signal:AbortSignal.timeout(12000),body
  })
  const path='/'+pack.id
  try {
    const created=await request('POST','',JSON.stringify(pack))
    check(created.status===201 && (await created.json()).id===pack.id,'temporary design creation')
    await withClient(env,call=>verify(call,pack))
    await withClient({...env,PAGERIFF_TOKEN:randomUUID()},async call=>{
      check((await call('get_design',{id:pack.id})).isError,'owner isolation')
    })
  } finally {
    // The temporary token cannot delete a design created by another user.
    const removed=await request('DELETE',path)
    check(removed.ok || removed.status===404,'temporary design cleanup')
    check((await request('GET',path)).status===404,'design revocation')
  }
}

export async function smoke(input=fixture(),origin) {
  const pack=JSON.parse(JSON.stringify(input))
  designId.parse(pack.id)
  const dir=await mkdtemp(join(tmpdir(),'pageriff-smoke-'))
  try {
    await writeFile(join(dir,pack.id+'.json'),JSON.stringify(pack),{mode:0o600})
    await withClient({PAGERIFF_FILE:dir},call=>verify(call,pack))
  } finally { await rm(dir,{force:true,recursive:true}) }
  if(origin) await roundTrip(origin,pack)
  console.log('PageRiff stdio smoke passed ('+(origin?'offline and connected':'offline')+').')
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  await smoke(undefined,process.argv.includes('--offline')?undefined:process.env.PAGERIFF_SMOKE_URL)
}
