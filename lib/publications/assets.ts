import { createClient } from '@/lib/supabase/client'
import type { StudentPublicationSnapshot } from './types'
export type ResolvedPublicationAssets = { stamp: string | null; signatures: Record<string, string> }
export async function resolvePublicationAssets(snapshot: Pick<StudentPublicationSnapshot, 'assets'>): Promise<ResolvedPublicationAssets> {
 const db=createClient(), assets=snapshot.assets, paths:Array<[string,string]>=[]
 if(assets?.stamp?.path)paths.push(['__stamp__',assets.stamp.path])
 for(const [id,asset] of Object.entries(assets?.signatures||{}))if(asset?.path)paths.push([id,asset.path])
 const resolved=await Promise.all(paths.map(async([key,path])=>{const {data,error}=await db.storage.from('school-document-assets').createSignedUrl(path,3600);return [key,error?'':data?.signedUrl||''] as const}))
 const map=Object.fromEntries(resolved),signatures=Object.fromEntries(Object.entries(map).filter(([key,url])=>key!=='__stamp__'&&url))
 return {stamp:map.__stamp__||null,signatures}
}
export function getStampTarget(signatories:StudentPublicationSnapshot['signatories']):string|null {
 const principal=signatories.find(item=>item.id==='principal'||/kepala sekolah/i.test(item.role));if(principal?.id)return principal.id
 const teacher=signatories.find(item=>item.id?.startsWith('class_teacher_')||/guru|wali kelas/i.test(item.role));return teacher?.id||null
}
