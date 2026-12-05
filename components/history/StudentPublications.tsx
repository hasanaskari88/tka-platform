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

  const selectedContent: any = selected?.document_data.content || {}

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
    {selected&&<div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3"><article className="my-4 max-h-[92vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="flex justify-end"><button onClick={()=>setSelected(null)} className="rounded-lg border px-3 py-1.5 text-sm">Tutup</button></div><header className="border-b-2 border-double border-slate-500 pb-3 text-center"><h2 className="font-black">{selected.document_data.school.name}</h2><p className="text-xs text-slate-500">{selected.document_data.school.address}</p></header><h1 className="my-5 text-center text-xl font-black">{selected.title}</h1>
      {selected.type==='announcement' && <><p className="text-center text-xs text-slate-500">{String(selectedContent.number||'')}</p><p className="whitespace-pre-wrap text-sm leading-7">{String(selectedContent.body||'')}</p></>}
      {selected.type==='report' && <div className="space-y-4 text-sm"><div className="grid grid-cols-2 gap-2"><p>Nama: <b>{selected.document_data.recipient.full_name}</b></p><p>Kelas: <b>{selected.document_data.recipient.class_code||'—'}</b></p></div><table className="w-full border-collapse text-xs"><thead><tr><th className="border p-2 text-left">Paket / Subtes</th><th className="border p-2">Jenis</th><th className="border p-2">Nilai</th><th className="border p-2">Status</th></tr></thead><tbody>{(Array.isArray(selectedContent.rows)?selectedContent.rows:[]).map((row:any,i:number)=><tr key={i}><td className="border p-2">{String(row.title||'')}<br/><small>{String(row.subtest||'')}</small></td><td className="border p-2 text-center">{String(row.activity_type||'')}</td><td className="border p-2 text-center font-bold">{String(row.score??'')}</td><td className="border p-2 text-center">{String(row.status||'')}</td></tr>)}</tbody></table><p className="text-right font-bold">Rata-rata: {String(selectedContent.average??'—')} / 100</p><div><b>Apresiasi</b><p className="whitespace-pre-wrap">{String(selectedContent.appreciation||'')}</p><b>Catatan perkembangan</b><p className="whitespace-pre-wrap">{String(selectedContent.note||'')}</p></div></div>}
      {selected.type==='certificate' && <div className="py-4 text-center"><p>Diberikan kepada</p><h2 className="my-4 text-2xl font-black">{selected.document_data.recipient.full_name}</h2><p>{String(selectedContent.exam_title||'Capaian Akademik')} · {String(selectedContent.subtest||'')}</p><p className="my-4 text-4xl font-black">{String(selectedContent.score??selectedContent.average??'—')}<small className="text-base"> / 100</small></p><p className="font-bold">{String(selectedContent.status||'')}</p></div>}
      {selected.type==='award' && <div className="space-y-3 py-4 text-center"><p>Diberikan kepada</p><h2 className="text-2xl font-black">{selected.document_data.recipient.full_name}</h2><p>Rata-rata nilai</p><p className="text-4xl font-black">{String(selectedContent.display_average??selectedContent.average??'—')}</p><div className="flex justify-center gap-8"><p>Peringkat global<br/><b>#{String(selectedContent.global_rank??'—')}</b></p><p>Peringkat kelas<br/><b>#{String(selectedContent.class_rank??'—')}</b></p></div><p className="whitespace-pre-wrap">{String(selectedContent.appreciation||'')}</p><p className="whitespace-pre-wrap">{String(selectedContent.note||'')}</p></div>}
      <p className="mt-5 text-right text-xs text-slate-500">{selected.document_data.school.issue_place}, {selected.document_data.school.issue_date}</p>{selected.document_data.signatories.map((s,i)=><div key={i} className="mt-8 text-right text-sm">{s.role}<br/><br/><br/><b>{s.full_name}</b>{s.nip&&<><br/>{s.nip}</>}</div>)}</article></div>}
  </section>
}
