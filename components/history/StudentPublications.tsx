'use client'
import { useCallback,useEffect,useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { markStudentPublicationRead } from '@/lib/publications/service'
import type { StudentPublicationRecord } from '@/lib/publications/types'
import PublicationDocument from '@/components/publications/PublicationDocument'
import { printStudentPublication } from '@/lib/publications/print'
const dateLabel=(v:string)=>new Date(v).toLocaleDateString('id-ID',{dateStyle:'long'})
export default function StudentPublications(){
 const [items,setItems]=useState<StudentPublicationRecord[]>([]),[selected,setSelected]=useState<StudentPublicationRecord|null>(null),[message,setMessage]=useState('')
 const load=useCallback(async()=>{const db=createClient();const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user){setMessage('Sesi berakhir. Silakan masuk kembali.');return}const {data,error}=await db.from('student_publications').select('*').eq('student_id',user.id).order('published_at',{ascending:false}).limit(100);if(error){setMessage(error.message);return}setItems((data||[]) as StudentPublicationRecord[])},[])
 useEffect(()=>{void load()},[load])
 const openItem=async(x:StudentPublicationRecord)=>{setSelected(x);if(!x.read_at){try{await markStudentPublicationRead(x.id);setItems(old=>old.map(v=>v.id===x.id?{...v,read_at:new Date().toISOString()}:v))}catch(e:any){setMessage(e?.message||'Status baca belum dapat diperbarui.')}}}
 return <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
  <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-black text-slate-900">Publikasi & Riwayat Dokumen</h2><p className="text-xs text-slate-500">Dokumen yang dikirim ke akun Anda.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{items.filter(x=>!x.read_at).length} belum dibaca</span></div>
  {message&&<p className="mt-2 text-xs text-amber-700">{message}</p>}
  {items.length===0?<p className="py-5 text-sm text-slate-500">Belum ada dokumen yang dikirim untuk Anda.</p>:<div className="mt-3 divide-y">{items.map(x=><button key={x.id} onClick={()=>void openItem(x)} className="flex w-full items-center justify-between gap-3 py-3 text-left"><span><b className="block text-sm text-slate-800">{x.title}</b><small className="text-slate-500">{x.type} · {dateLabel(x.published_at)}</small></span><span className={x.read_at?'text-xs text-slate-500':'text-xs font-bold text-indigo-700'}>{x.read_at?'Dibaca':'Baru'}</span></button>)}</div>}
  {selected&&<div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3"><div className="my-4 max-h-[94vh] w-full max-w-4xl overflow-auto rounded-2xl bg-slate-100 p-3 shadow-2xl sm:p-5"><div className="mb-3 flex justify-end gap-2">{selected.type==='report'?<><button onClick={()=>printStudentPublication(selected.document_data)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white">Cetak PDF</button><button onClick={()=>printStudentPublication(selected.document_data,'auto')} className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">Cetak proporsi otomatis</button></>:<button onClick={()=>printStudentPublication(selected.document_data)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white">Cetak PDF</button>}<button onClick={()=>setSelected(null)} className="rounded-lg border bg-white px-3 py-1.5 text-sm">Tutup</button></div><PublicationDocument snapshot={selected.document_data}/></div></div>}
 </section>
}
