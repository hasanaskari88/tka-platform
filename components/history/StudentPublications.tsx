'use client'
import { useCallback,useEffect,useRef,useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { markStudentPublicationRead } from '@/lib/publications/service'
import type { StudentPublicationRecord } from '@/lib/publications/types'
import PublicationDocument from '@/components/publications/PublicationDocument'
import { printStudentPublication } from '@/lib/publications/print'
import { getSafePublicationPage } from '@/lib/publications/pagination'
const PAGE_SIZE=10
const dateLabel=(v:string)=>new Date(v).toLocaleDateString('id-ID',{dateStyle:'long'})
export default function StudentPublications(){
 const [items,setItems]=useState<StudentPublicationRecord[]>([]),[selected,setSelected]=useState<StudentPublicationRecord|null>(null),[message,setMessage]=useState('')
 const [page,setPage]=useState(1),[total,setTotal]=useState(0),[unread,setUnread]=useState(0),[loading,setLoading]=useState(true)
 const pageCount=Math.max(1,Math.ceil(total/PAGE_SIZE))
 const loadRequest=useRef(0)
 const readRequests=useRef(new Set<string>())
 const load=useCallback(async()=>{
  const request=++loadRequest.current
  setLoading(true)
  let pageAdjusted=false
  try{
   const db=createClient()
   const {data:{user},error:authError}=await db.auth.getUser()
   if(request!==loadRequest.current)return
   if(authError||!user){setMessage('Sesi berakhir. Silakan masuk kembali.');setItems([]);setTotal(0);setUnread(0);setSelected(null);return}
   const [list,unreadResult]=await Promise.all([
    db.from('student_publications').select('*',{count:'exact'}).eq('student_id',user.id).is('withdrawn_at',null).order('published_at',{ascending:false}).range((page-1)*PAGE_SIZE,page*PAGE_SIZE-1),
    db.from('student_publications').select('id',{count:'exact',head:true}).eq('student_id',user.id).is('withdrawn_at',null).is('read_at',null),
   ])
   if(request!==loadRequest.current)return
   if(list.error){setMessage(list.error.message);setItems([]);setTotal(0);setSelected(null)}
   else{
    const nextTotal=list.count||0
    const safePage=getSafePublicationPage(page,nextTotal,PAGE_SIZE)
    setTotal(nextTotal)
    if(safePage!==page){pageAdjusted=true;setPage(safePage);setItems([])}
    else{setMessage('');setItems((list.data||[]) as StudentPublicationRecord[])}
   }
   if(unreadResult.error){setUnread(0);setMessage(old=>old||'Jumlah dokumen belum dibaca belum dapat diperbarui.')}
   else setUnread(unreadResult.count||0)
  }catch(e:unknown){
   if(request!==loadRequest.current)return
   setMessage(e instanceof Error?e.message:'Riwayat dokumen belum dapat dimuat. Periksa koneksi lalu coba kembali.')
   setItems([]);setTotal(0);setUnread(0);setSelected(null)
  }finally{
   if(request===loadRequest.current&&!pageAdjusted)setLoading(false)
  }
 },[page])
 useEffect(()=>{
  const initialRefresh=window.setTimeout(()=>void load(),0)
  const onFocus=()=>void load()
  window.addEventListener('focus',onFocus)
  return()=>{window.clearTimeout(initialRefresh);window.removeEventListener('focus',onFocus);loadRequest.current+=1}
 },[load])
 const openItem=async(x:StudentPublicationRecord)=>{setSelected(x);if(x.read_at||readRequests.current.has(x.id))return;readRequests.current.add(x.id);try{await markStudentPublicationRead(x.id);setItems(old=>old.map(v=>v.id===x.id?{...v,read_at:new Date().toISOString()}:v));setUnread(v=>Math.max(0,v-1))}catch(e:unknown){setMessage(e instanceof Error?e.message:'Status baca belum dapat diperbarui.')}finally{readRequests.current.delete(x.id)}}
 return <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
  <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-black text-slate-900">Publikasi & Riwayat Dokumen</h2><p className="text-xs text-slate-500">Dokumen yang dikirim ke akun Anda.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{unread} belum dibaca</span></div>
  {message&&<p className="mt-2 text-xs text-amber-700">{message}</p>}
  {loading?<p className="py-5 text-sm text-slate-500">Memuat dokumen…</p>:items.length===0?<p className="py-5 text-sm text-slate-500">Belum ada dokumen pada halaman ini.</p>:<div className="mt-3 divide-y">{items.map(x=><button key={x.id} onClick={()=>void openItem(x)} className="flex w-full items-center justify-between gap-3 py-3 text-left"><span><b className="block text-sm text-slate-800">{x.title}</b><small className="text-slate-500">{x.type} · {dateLabel(x.published_at)}</small></span><span className={x.read_at?'text-xs text-slate-500':'text-xs font-bold text-indigo-700'}>{x.read_at?'Dibaca':'Baru'}</span></button>)}</div>}
  {total>0&&<div className="mt-3 flex flex-col justify-between gap-2 border-t pt-3 text-xs text-slate-500 sm:flex-row sm:items-center"><span>Menampilkan {(page-1)*PAGE_SIZE+1}–{Math.min(page*PAGE_SIZE,total)} dari {total} dokumen</span><div className="flex items-center gap-2"><button type="button" disabled={page<=1||loading} onClick={()=>setPage(p=>Math.max(1,p-1))} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Sebelumnya</button><span>Halaman {page} / {pageCount}</span><button type="button" disabled={page>=pageCount||loading} onClick={()=>setPage(p=>Math.min(pageCount,p+1))} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Berikutnya</button></div></div>}
  {selected&&<div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3"><div className="my-4 max-h-[94vh] w-full max-w-4xl overflow-auto rounded-2xl bg-slate-100 p-3 shadow-2xl sm:p-5"><div className="mb-3 flex flex-wrap justify-end gap-2"><button onClick={()=>void printStudentPublication(selected.document_data)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white">Cetak standar</button><button onClick={()=>void printStudentPublication(selected.document_data,'auto')} className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">Cetak proporsi otomatis</button><button onClick={()=>setSelected(null)} className="rounded-lg border bg-white px-3 py-1.5 text-sm">Tutup</button></div><PublicationDocument snapshot={selected.document_data}/></div></div>}
 </section>
}
