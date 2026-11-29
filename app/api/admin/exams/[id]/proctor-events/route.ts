import { NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

function rejectCrossOriginMutation(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Permintaan lintas situs ditolak.' }, { status: 403 })
  }
  return null
}

async function fetchAllRows(buildQuery: () => any) {
  const rows: any[] = []
  for (let offset = 0; offset < 20000; offset += 500) {
    const { data, error } = await buildQuery().range(offset, offset + 499)
    if (error) return { data: null, error }
    rows.push(...(data || []))
    if (!data || data.length < 500) break
  }
  return { data: rows, error: null }
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth=await requireTrustedAdmin()
    if(!auth.authorized)return NextResponse.json({error:auth.error},{status:auth.status})
    const {id}=await context.params
    const [activeResult,archivedResult,changesResult,actionsResult,changeActionsResult]=await Promise.all([
      fetchAllRows(() => auth.adminClient.from('exam_proctor_events').select('id, session_id, user_id, event_type, violation_number, occurred_at, archived_at, archived_by')
        .eq('exam_id',id).eq('event_type','tab_hidden').is('archived_at',null).order('occurred_at',{ascending:false})),
      fetchAllRows(() => auth.adminClient.from('exam_proctor_events').select('id, session_id, user_id, event_type, violation_number, occurred_at, archived_at, archived_by')
        .eq('exam_id',id).not('archived_at','is',null).order('archived_at',{ascending:false})),
      fetchAllRows(() => auth.adminClient.from('exam_proctor_changes').select('id, changed_by, version, reason, previous_settings, new_settings, paused_sessions, affected_sessions, created_at, archived_at, archived_by')
        .eq('exam_id',id).order('version',{ascending:false})),
      fetchAllRows(() => auth.adminClient.from('exam_proctor_event_actions').select('id, event_id, session_id, user_id, action, actor_id, reason, created_at, client_event_id')
        .eq('exam_id',id).order('created_at',{ascending:false})),
      fetchAllRows(() => auth.adminClient.from('exam_proctor_change_actions').select('id, change_id, action, actor_id, reason, created_at')
        .eq('exam_id',id).order('created_at',{ascending:false})),
    ])
    if(activeResult.error)return NextResponse.json({error:activeResult.error.message},{status:400})
    if(archivedResult.error||changesResult.error||actionsResult.error||changeActionsResult.error)return NextResponse.json({error:'Riwayat pengawasan belum dapat dimuat.'},{status:503})
    return NextResponse.json({events:activeResult.data||[],archivedEvents:archivedResult.data||[],changes:changesResult.data||[],actions:actionsResult.data||[],changeActions:changeActionsResult.data||[]})
  }catch(error){
    const message=error instanceof Error?error.message:'Kesalahan server.'
    return NextResponse.json({error:message},{status:500})
  }
}
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try{
    const originError=rejectCrossOriginMutation(request)
    if(originError)return originError
    const auth=await requireTrustedAdmin()
    if(!auth.authorized)return NextResponse.json({error:auth.error},{status:auth.status})
    const {id}=await context.params
    const body=await request.json()
    const action=body?.action
    const eventIds=Array.isArray(body?.eventIds)?body.eventIds.filter((value:unknown):value is string=>typeof value==='string'):null
    const allowedActions=['archive','restore','delete','delete_all_archived']
    if(!allowedActions.includes(action))return NextResponse.json({error:'Tindakan pengelolaan catatan tidak valid.'},{status:400})
    if(action!=='delete_all_archived'&&(!eventIds?.length||eventIds.length>500))return NextResponse.json({error:'Pilih minimal satu dan maksimal 500 catatan.'},{status:400})
    if(eventIds&&eventIds.some((value: string)=>!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)))return NextResponse.json({error:'ID catatan tidak valid.'},{status:400})
    const {data,error}=await auth.adminClient.rpc('manage_exam_proctor_events',{
      p_exam_id:id,p_actor_id:auth.userId,p_action:action,p_event_ids:eventIds,
      p_reason:typeof body?.reason==='string'?body.reason.slice(0,500):null,
    })
    if(error){console.error('Pengelolaan catatan pengawasan gagal:',error);return NextResponse.json({error:'Catatan pengawasan gagal dikelola.'},{status:400})}
    return NextResponse.json(data)
  }catch(error){
    const message=error instanceof Error?error.message:'Kesalahan server.'
    return NextResponse.json({error:message},{status:500})
  }
}
