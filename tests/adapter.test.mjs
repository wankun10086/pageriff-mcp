import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,writeFile,rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { connect } from '../src/source.mjs'

const id='PR-AA00BB11'
const pack={
  id,brief:{name:'Sample'},layout:{id:'manual'},style:{id:'graphite'},
  prompt:'Create the homepage',assets:[{name:'Sample Font'}],guidelines:['Compare at 390 px'],
  unrelated:'do not include this value'
}

async function sample(t) {
  const dir=await mkdtemp(join(tmpdir(),'pageriff-test-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const file=join(dir,id+'.json')
  await writeFile(file,JSON.stringify(pack))
  return {dir,file}
}

test('a real stdio client discovers and calls all four tools',async t=>{
  const {file}=await sample(t)
  const transport=new StdioClientTransport({
    command:process.execPath,
    args:[fileURLToPath(new URL('../src/index.mjs',import.meta.url))],
    env:{PAGERIFF_FILE:file}
  })
  const client=new Client({name:'test',version:'1'})
  await client.connect(transport)
  t.after(()=>client.close())
  const {tools}=await client.listTools()
  assert.deepEqual(tools.map(tool=>tool.name).sort(),['get_assets','get_design','get_guidelines','search_resources'])
  for(const tool of tools) {
    assert.ok(tool.annotations.readOnlyHint)
    const args=tool.name==='search_resources'?{query:'font'}:{id}
    const result=await client.callTool({name:tool.name,arguments:args})
    assert.ok(!result.isError)
    const data=JSON.parse(result.content[0].text)
    assert.ok(!JSON.stringify(data).includes(pack.unrelated))
    switch(tool.name) {
      case 'get_design': assert.equal(data.prompt,pack.prompt); break
      case 'get_guidelines': assert.deepEqual(data.guidelines,pack.guidelines); break
      case 'search_resources': assert.deepEqual(data.resources,pack.assets); break
      case 'get_assets': assert.deepEqual(data.assets,pack.assets)
    }
  }
  const missing=await client.callTool({name:'get_design',arguments:{id:'PR-AABBCCDD'}})
  assert.ok(missing.isError)
  assert.ok(!missing.content[0].text.includes(file))
})

test('directory lookups require a valid ID and a matching export',async t=>{
  const {dir,file}=await sample(t)
  const source=connect({PAGERIFF_FILE:dir})
  assert.equal((await source.design(id)).brief.name,'Sample')
  await assert.rejects(source.design('../file'))
  await assert.rejects(source.search('sample'))
  await writeFile(file,JSON.stringify({...pack,id:'PR-AABBCCDD'}))
  await assert.rejects(source.design(id))
})

test('remote mode reads only the configured origin and sends credentials to private routes only',async t=>{
  const token=randomUUID()
  const calls=[]
  const server=createServer((req,res)=>{
    calls.push([req.method,req.url,req.headers.authorization])
    if(req.url==='/api/designs/PR-AABBCCDD') {
      res.writeHead(302,{Location:'/unexpected'})
      return res.end()
    }
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify(req.url.startsWith('/api/designs/')?pack:{resources:pack.assets}))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const api='http://127.0.0.1:'+server.address().port
  const source=connect({PAGERIFF_TOKEN:token,PAGERIFF_API_URL:api})
  assert.equal((await source.design(id)).id,id)
  assert.deepEqual(await source.search('Sans & Serif'),pack.assets)
  await assert.rejects(source.design('PR-AABBCCDD'))
  assert.deepEqual(calls,[
    ['GET','/api/designs/'+id,'Bearer '+token],
    ['GET','/api/resources?q=Sans%20%26%20Serif',undefined],
    ['GET','/api/designs/PR-AABBCCDD','Bearer '+token]
  ])
})

test('invalid, ambiguous or insecure settings fail before any requests',()=>{
  for(const address of ['http://example.com','https://host.invalid/?query','https://host.invalid/extra','file:///tmp/']) {
    assert.throws(()=>connect({PAGERIFF_TOKEN:randomUUID(),PAGERIFF_API_URL:address}))
  }
  assert.throws(()=>connect({PAGERIFF_FILE:'export.json'}))
  assert.throws(()=>connect({PAGERIFF_FILE:tmpdir(),PAGERIFF_TOKEN:randomUUID()}))
})
