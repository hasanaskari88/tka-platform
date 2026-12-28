'use client'
import { useCallback,useEffect,useRef,useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
export default function PublicationNotifications(){
 const [count,setCount]=useState(0)
 const refreshRequest=useRef(0)
 const refresh=useCallback(async()=>{const request=++refreshRequest.current;try{const db=createClient();const {data:{user},error}=await db.auth.getUser();if(request!==refreshRequest.current)return;if(error||!user){setCount(0);return}const {count:total,error:queryError}=await db.from('student_publications').select('id',{count:'exact',head:true}).eq('student_id',user.id).is('read_at',null).is('withdrawn_at',null);if(request!==refreshRequest.current)return;if(queryError){setCount(0);return}setCount(total||0)}catch{if(request===refreshRequest.current)setCount(0)}},[])
 useEffect(()=>{void refresh();const onFocus=()=>void refresh();window.addEventListener('focus',onFocus);return()=>window.removeEventListener('focus',onFocus)},[refresh])
 if(!count)return null
 return <div className="mx-auto mb-4 max-w-6xl px-4 sm:px-8"><Link href="/history" className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 hover:bg-indigo-100"><span><b>{count} dokumen baru</b><span className="ml-1">telah dikirim ke akun Anda.</span></span><span className="shrink-0 font-bold">Buka riwayat →</span></Link></div>
}
