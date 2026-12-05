'use client'

import { useCallback,useEffect,useMemo,useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { sendStudentPublications,updateStudentPublication,withdrawStudentPublication,deleteStudentPublication } from '@/lib/publications/service'
import { prepareStudentPublication,type PreparedStudentDocument,type StudentPublicationRecord,type StudentPublicationSnapshot } from '@/lib/publications/types'
import type { VisualPreset } from '@/components/admin/DocumentVisualSettings'
import PublicationDocument from '@/components/publications/PublicationDocument'
import { printStudentPublication } from '@/lib/publications/print'
const fallbackPreset:VisualPreset={leftLogo:'/Logo-kab-smg.png',rightLogo:'/logo-sd-getasan.png',theme:'candy',themeEnabled:false,pattern:'cartoon3d-dot',patternEnabled:false,patternOpacity:12,watermark:{enabled:true,opacity:.2,size:60}}
const formatDate=(v:string)=>new Date(v).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})
const statusOf=(x:StudentPublicationRecord)=>x.withdrawn_at?'Ditarik':x.read_at?'Dibaca':'Terkirim'
export default function KelolaDokumenPage(){
 const db=useMemo(()=>createClient(),[])
 const [items,setItems]=useState<StudentPublicationRecord[]>([]),[students,setStudents]=useState<any[]>([]),[school,setSchool]=useState<any>({}),[signatories,setSignatories]=useState<any[]>([])
 const [presets,setPresets]=useState<Record<string,VisualPreset>>({report:fallbackPreset,certificate:fallbackPreset,award:fallbackPreset})
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[message,setMessage]=useState('')
 const [title,setTitle]=useState(''),[body,setBody]=useState(''),[number,setNumber]=useState(''),[issueDate,setIssueDate]=useState(new Date().toISOString().slice(0,10)),[issuePlace,setIssuePlace]=useState('Getasan')
 const [design,setDesign]=useState<'report'|'certificate'|'award'>('report'),[recipientIds,setRecipientIds]=useState<string[]>([]),[signatoryId,setSignatoryId]=useState('')
 const [editing,setEditing]=useState<StudentPublicationRecord|null>(null),[search,setSearch]=useState(''),[previewOpen,setPreviewOpen]=useState(false)
 const load=useCallback(async()=>{
  setLoading(true)
  const loadAllPublications=async()=>{const all:any[]=[];for(let from=0;;from+=300){const result=await db.from('student_publications').select('*').order('published_at',{ascending:false}).range(from,from+299);if(result.error)return {data:null,error:result.error};all.push(...(result.data||[]));if((result.data||[]).length<300)break;}return {data:all,error:null}}
  const [pub,student,schoolResult,signatoryResult,visual]=await Promise.all([loadAllPublications(),db.from('profiles').select('id,full_name,username,class_code').eq('role','student').order('full_name'),db.from('school_document_settings').select('*').limit(1).maybeSingle(),db.from('teacher_signatories').select('*'),db.rpc('get_school_document_visual_settings')])
  if(pub.error)setMessage(pub.error.message);else setItems((pub.data||[]) as StudentPublicationRecord[])
  if(!student.error)setStudents(student.data||[])
  if(schoolResult.data){setSchool(schoolResult.data);setIssuePlace(schoolResult.data.issue_place||'Getasan')}
  if(!signatoryResult.error)setSignatories((signatoryResult.data||[]).filter((x:any)=>x.active!==false&&x.is_active!==false))
  const settings=visual.data?.settings
  if(settings){const next:any={};for(const key of ['report','certificate','award']){const doc=settings.documents?.[key];next[key]=doc&&doc.useGlobal===false?(doc.overrides||settings.defaults||fallbackPreset):(settings.defaults||fallbackPreset)}setPresets(next)}
  setLoading(false)
 },[db])
 useEffect(()=>{void load()},[load])
 const filtered=items.filter(x=>(x.title+' '+(x.document_data?.recipient?.full_name||'')).toLowerCase().includes(search.toLowerCase()))
 const schoolInfo=useMemo(()=>({name:school.school_name||school.name||'SD NEGERI GETASAN',address:school.school_address||school.address||'Jl. P. Diponegoro Km 6, Desa Getasan, Kab. Semarang, Jawa Tengah (50774)',issue_place:issuePlace,issue_date:issueDate,academic_year:school.academic_year||'2026/2027',learning_period:school.learning_period||'Semester Ganjil'}),[school,issuePlace,issueDate])
 const preparedDocuments=useMemo<PreparedStudentDocument[]>(()=>{
  if(editing){const old=editing.document_data,signer=signatories.find(x=>x.id===signatoryId);return [{student:old.recipient,type:'announcement',title,school:schoolInfo,visual:{preset_source:design,preset:presets[design]},signatories:signatoryId&&signer?[{role:signer.role||signer.position||'Penandatangan',full_name:signer.full_name||signer.name,nip:signer.nip||null}]:old.signatories,content:{...old.content,number:number.trim()||null,date:issueDate,place:issuePlace,body:body.trim()}}]}
  const signer=signatories.find(x=>x.id===signatoryId)
  return students.filter(s=>recipientIds.includes(s.id)).map(s=>({student:{student_id:s.id,full_name:s.full_name||'Siswa',username:s.username||null,class_code:s.class_code||null},type:'announcement',title,school:schoolInfo,visual:{preset_source:design,preset:presets[design]},signatories:signer?[{role:signer.role||signer.position||'Penandatangan',full_name:signer.full_name||signer.name,nip:signer.nip||null}]:[],content:{number:number.trim()||null,date:issueDate,place:issuePlace,body:body.trim()}}))
 },[editing,students,recipientIds,title,schoolInfo,design,presets,signatories,signatoryId,number,issueDate,issuePlace,body])
 const previewSnapshot=useMemo<StudentPublicationSnapshot|null>(()=>preparedDocuments.length&&title.trim()&&schoolInfo.name.trim()?prepareStudentPublication(preparedDocuments[0]):null,[preparedDocuments,title,schoolInfo.name])
 const sendAnnouncement=async()=>{
  if(!title.trim()||!body.trim()||!recipientIds.length){setMessage('Judul, isi pengumuman, dan minimal satu penerima wajib diisi.');return}
  if(!previewOpen){setMessage('Periksa pratinjau terlebih dahulu sebelum mengirim.');return}
  setSaving(true);setMessage('')
  try{await sendStudentPublications(preparedDocuments);setMessage('Pengumuman berhasil dikirim ke '+preparedDocuments.length+' siswa.');setTitle('');setBody('');setNumber('');setRecipientIds([]);setPreviewOpen(false);await load()}
  catch(e:any){setMessage(e?.message||'Pengiriman pengumuman gagal.')}finally{setSaving(false)}
 }
 const saveEdit=async()=>{
  if(!editing||!title.trim()||!body.trim())return
  setSaving(true)
  try{await updateStudentPublication(editing.id,prepareStudentPublication(preparedDocuments[0]));setEditing(null);setPreviewOpen(false);setTitle('');setBody('');setNumber('');setMessage('Dokumen berhasil diperbarui.');await load()}
  catch(e:any){setMessage(e?.message||'Pembaruan gagal.')}finally{setSaving(false)}
 }
 const beginEdit=(x:StudentPublicationRecord)=>{setEditing(x);setTitle(x.title);setBody(String(x.document_data.content?.body||''));setNumber(String(x.document_data.content?.number||''));setIssueDate(x.document_data.school.issue_date||new Date().toISOString().slice(0,10));setIssuePlace(x.document_data.school.issue_place||'Getasan');setDesign(x.document_data.visual.preset_source);setSignatoryId('')}
 const cancelEdit=()=>{setEditing(null);setTitle('');setBody('');setNumber('');setPreviewOpen(false)}
 const withdraw=async(x:StudentPublicationRecord)=>{if(!window.confirm('Tarik dokumen ini dari riwayat siswa?'))return;try{await withdrawStudentPublication(x.id);setMessage('Dokumen ditarik dari riwayat siswa.');await load()}catch(e:any){setMessage(e?.message||'Gagal menarik dokumen.')}}
 const remove=async(x:StudentPublicationRecord)=>{if(!window.confirm('Hapus permanen dokumen ini? Tindakan tidak dapat dibatalkan.'))return;try{await deleteStudentPublication(x.id);setMessage('Dokumen dihapus permanen.');await load()}catch(e:any){setMessage(e?.message||'Gagal menghapus dokumen.')}}
 return <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
  <header><h1 className="text-2xl font-black text-slate-900">Kelola Dokumen</h1><p className="mt-1 text-sm text-slate-600">Publikasi rapor, sertifikat, penghargaan, dan pengumuman pribadi siswa.</p></header>
  <section className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm"><h2 className="text-lg font-bold text-slate-900">{editing?'Perbarui Dokumen':'Buat Pengumuman'}</h2>
   <div className="grid gap-3 sm:grid-cols-2">
    <label className="text-sm font-semibold">Judul<input value={title} onChange={e=>setTitle(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal"/></label>
    <label className="text-sm font-semibold">Nomor (opsional)<input value={number} onChange={e=>setNumber(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal"/></label>
    <label className="text-sm font-semibold">Tanggal<input type="date" value={issueDate} onChange={e=>setIssueDate(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal"/></label>
    <label className="text-sm font-semibold">Tempat<input value={issuePlace} onChange={e=>setIssuePlace(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal"/></label>
    <label className="text-sm font-semibold">Desain dokumen<select value={design} onChange={e=>setDesign(e.target.value as any)} className="mt-1 w-full rounded-lg border p-2"><option value="report">Rapor</option><option value="certificate">Sertifikat</option><option value="award">Penghargaan</option></select></label>
    <label className="text-sm font-semibold">Penandatangan (opsional)<select value={signatoryId} onChange={e=>setSignatoryId(e.target.value)} className="mt-1 w-full rounded-lg border p-2"><option value="">Gunakan tanda tangan tersimpan</option>{signatories.map((s:any)=><option key={s.id} value={s.id}>{s.full_name||s.name} · {s.role||s.position}</option>)}</select></label>
   </div>
   <label className="block text-sm font-semibold">Isi pengumuman<textarea rows={5} value={body} onChange={e=>setBody(e.target.value)} className="mt-1 w-full rounded-lg border p-3 font-normal"/></label>
   {!editing&&<div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm">Penerima ({recipientIds.length} dipilih)</b><button type="button" onClick={()=>setRecipientIds(recipientIds.length===students.length?[]:students.map(s=>s.id))} className="text-xs font-bold text-indigo-700">{recipientIds.length===students.length?'Batalkan semua':'Pilih semua siswa'}</button></div><div className="grid max-h-52 gap-1 overflow-auto rounded-lg border p-2 sm:grid-cols-2">{students.map(s=><label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={recipientIds.includes(s.id)} onChange={e=>setRecipientIds(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id))}/><span>{s.full_name} <small className="text-slate-500">{s.class_code||''}</small></span></label>)}</div></div>}
   <div className="flex flex-wrap gap-2"><button disabled={!previewSnapshot||!title.trim()||!body.trim()} onClick={()=>setPreviewOpen(true)} className="rounded-lg border border-indigo-300 px-4 py-2 text-sm font-bold text-indigo-700">Pratinjau Dokumen</button>
    {editing?<button disabled={saving||!title.trim()||!body.trim()} onClick={()=>void saveEdit()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving?'Menyimpan…':'Simpan Perubahan'}</button>:<button disabled={saving||!recipientIds.length||!previewOpen||!title.trim()||!body.trim()} onClick={()=>void sendAnnouncement()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving?'Mengirim…':'Kirim ke Siswa'}</button>}
    {editing&&<button onClick={cancelEdit} className="rounded-lg border px-4 py-2 text-sm font-semibold">Batal</button>}</div>
  </section>
  {previewOpen&&previewSnapshot&&<section className="rounded-2xl border bg-white p-4 shadow-sm"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Pratinjau · {previewSnapshot.recipient.full_name}</h2><div className="flex gap-2"><button onClick={()=>printStudentPublication(previewSnapshot)} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white">Cetak PDF</button><button onClick={()=>setPreviewOpen(false)} className="rounded-lg border px-4 py-2 text-xs font-bold">Tutup</button></div></div><PublicationDocument snapshot={previewSnapshot}/></section>}
  {message&&<p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{message}</p>}
  <section className="rounded-2xl border bg-white p-4 shadow-sm"><div className="flex flex-wrap justify-between gap-2"><h2 className="text-lg font-bold">Dokumen terkirim</h2><input placeholder="Cari judul atau siswa…" value={search} onChange={e=>setSearch(e.target.value)} className="rounded-lg border px-3 py-2 text-sm"/></div>
   {loading?<p className="py-6 text-sm text-slate-500">Memuat dokumen…</p>:<div className="mt-3 divide-y">{filtered.map(x=><article key={x.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"><div><b className="text-sm">{x.title}</b><p className="text-xs text-slate-500">{x.document_data?.recipient?.full_name} · {x.type} · {formatDate(x.published_at)} · {statusOf(x)}</p></div><div className="flex flex-wrap gap-2"><button onClick={()=>printStudentPublication(x.document_data)} className="rounded border px-3 py-1.5 text-xs font-semibold">Lihat / Cetak</button>{x.type==='announcement'&&!x.withdrawn_at&&<button onClick={()=>beginEdit(x)} className="rounded border px-3 py-1.5 text-xs font-semibold">Ubah</button>}{!x.withdrawn_at&&<button onClick={()=>void withdraw(x)} className="rounded border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800">Tarik</button>}<button onClick={()=>void remove(x)} className="rounded border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700">Hapus</button></div></article>)}</div>}
  </section>
 </main>
}
