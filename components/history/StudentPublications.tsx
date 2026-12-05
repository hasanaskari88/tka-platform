'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { markStudentPublicationRead } from '@/lib/publications/service'
import type { StudentPublicationRecord } from '@/lib/publications/types'

const dateLabel = (value: string) => new Date(value).toLocaleDateString('id-ID', { dateStyle: 'long' })

export default function StudentPublications() {
  const [items, setItems] = useState<StudentPublicationRecord[]>([])
  const [selected, setSelected] = useState<StudentPublicationRecord | null>(null)
  const [message, setMessage] = useState('')
  const load = useCallback(async () => {
    const db = createClient()
    const { data, error } = await db.from('student_publications').select('*').order('published_at', { ascending: false }).limit(100)
    if (error) { setMessage(error.message); return }
    setItems((data || []) as StudentPublicationRecord[])
  }, [])
  useEffect(() => { void load() }, [load])

  const openItem = async (item: StudentPublicationRecord) => {
    setSelected(item)
    if (!item.read_at) {
      try { await markStudentPublicationRead(item.id); setItems(old=>old.map(x=>x.id===item.id?{...x,read_at:new Date().toISOString()}:x)) }
      catch (error: any) { setMessage(error?.message || 'Status baca belum dapat diperbarui.') }
    }
  }

  return <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
    <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-black text-slate-900">Publikasi & Riwayat Siswa</h2><p className="text-xs text-slate-500">Dokumen resmi dan apresiasi yang dikirim guru.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{items.filter(x=>!x.read_at).length} belum dibaca</span></div>
    {message&&<p className="mt-2 text-xs text-amber-700">{message}</p>}
    {items.length===0?<p className="py-5 text-sm text-slate-500">Belum ada dokumen yang dikirim untuk Anda.</p>:<div className="mt-3 divide-y">{items.map(item=><button key={item.id} onClick={()=>void openItem(item)} className="flex w-full items-center justify-between gap-3 py-3 text-left"><span><b className="block text-sm text-slate-800">{item.title}</b><small className="text-slate-500">{item.type} · {dateLabel(item.published_at)}</small></span><span className={item.read_at?'text-xs text-slate-500':'text-xs font-bold text-indigo-700'}>{item.read_at?'Dibaca':'Baru'}</span></button>)}</div>}
    {selected&&<div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3"><article className="my-4 max-h-[92vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="flex justify-end"><button onClick={()=>setSelected(null)} className="rounded-lg border px-3 py-1.5 text-sm">Tutup</button></div><header className="border-b-2 border-double border-slate-500 pb-3 text-center"><h2 className="font-black">{selected.document_data.school.name}</h2><p className="text-xs text-slate-500">{selected.document_data.school.address}</p></header><h1 className="my-5 text-center text-xl font-black">{selected.title}</h1><p className="whitespace-pre-wrap text-sm leading-7">{String(selected.document_data.content.body||'')}</p><p className="mt-5 text-right text-xs text-slate-500">{selected.document_data.school.issue_place}, {selected.document_data.school.issue_date}</p>{selected.document_data.signatories.map((s,i)=><div key={i} className="mt-8 text-right text-sm">{s.role}<br/><br/><br/><b>{s.full_name}</b>{s.nip&&<><br/>{s.nip}</>}</div>)}</article></div>}
  </section>
}
