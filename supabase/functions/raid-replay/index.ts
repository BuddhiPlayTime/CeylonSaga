// Deploy as raid-replay. Secrets stay in the Supabase function environment.
import {createClient} from 'npm:@supabase/supabase-js@2'

const headers = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS'
}
const reply = (status:number) => Response.json({ok:status===200},{status,headers})
const secret=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default ??
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(Deno.env.get('SUPABASE_URL')!,secret,
  {auth:{persistSession:false,autoRefreshToken:false}})
const bucket = admin.storage.from('raid-replays')

Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers})
  if(req.method!=='POST')return reply(405)
  const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if(!jwt)return reply(401)
  const {data:{user},error}=await admin.auth.getUser(jwt)
  if(error||!user)return reply(401)
  if(Number(req.headers.get('content-length'))>2010000)return reply(413)
  const form=await req.formData().catch(()=>null)
  const id=form?.get('report'),file=form?.get('replay')
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!(file instanceof File)||file.size>2000000)return reply(400)
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(bytes[0]!==31||bytes[1]!==139)return reply(400)
  // Reject malformed files before evicting any existing recordings.
  try{
    const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
    const parts:Uint8Array[]=[]
    let length=0
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      length+=value.byteLength
      if(length>16000000){await reader.cancel();return reply(413)}
      parts.push(value)
    }
    const tape=JSON.parse(await new Blob(parts).text())
    if(tape.version!==1||!Array.isArray(tape.layout?.sites)||!Array.isArray(tape.troops)||
       !Array.isArray(tape.frames)||tape.frames.length<2||tape.frames.length>18002)return reply(400)
  }catch{return reply(400)}
  const plan=await admin.rpc('plan_raid_upload',{player_id:user.id,battle_id:id,file_bytes:file.size})
  if(plan.error)return reply(409)
  if(plan.data.stored)return reply(200)
  const paths:string[]=plan.data.remove
  for(let i=0;i<paths.length;i+=100){
    const deletion=await bucket.remove(paths.slice(i,i+100))
    if(deletion.error)return reply(503)
  }
  const result=await bucket.upload(id+'.bin',bytes,{contentType:'application/octet-stream',upsert:false})
  if(result.error)return reply(503)
  return reply(200)
})
