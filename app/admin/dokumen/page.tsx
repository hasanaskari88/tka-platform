'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { sendStudentPublications, updateStudentPublication, withdrawStudentPublication, deleteStudentPublication } from '@/lib/publications/service'
import type { PreparedStudentDocument, StudentPublicationRecord, StudentPublicationSnapshot } from '@/lib/publications/types'
import type { VisualPreset } from '@/components/admin/DocumentVisualSettings'

const fallbackPreset: VisualPreset = {
  leftLogo: '/Logo-kab-smg.png',
  rightLogo: '/logo-sd-getasan.png',
  theme: 'candy',
  themeEnabled: false,
  pattern: 'cartoon3d-dot',
  patternEnabled: false,
  patternOpacity: 12,
  watermark: { enabled: true, opacity: 0.2, size: 60 },
}

const formatDate = (value: string) => new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const statusOf = (item: StudentPublicationRecord) => item.withdrawn_at ? 'Ditarik' : item.read_at ? 'Dibaca' : 'Terkirim'

export default function KelolaDokumenPage() {
  const db = useMemo(() => createClient(), [])
  const [items, setItems] = useState<StudentPublicationRecord[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [school, setSchool] = useState<any>({})
  const [signatories, setSignatories] = useState<any[]>([])
  const [preset, setPreset] = useState<VisualPreset>(fallbackPreset)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [number, setNumber] = useState('')
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10))
  const [issuePlace, setIssuePlace] = useState('Getasan')
  const [design, setDesign] = useState<'report' | 'certificate' | 'award'>('report')
  const [recipientIds, setRecipientIds] = useState<string[]>([])
  const [signatoryId, setSignatoryId] = useState('')
  const [editing, setEditing] = useState<StudentPublicationRecord | null>(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const [pub, student, schoolResult, signatoryResult, visual] = await Promise.all([
      db.from('student_publications').select('*').order('published_at', { ascending: false }).limit(300),
      db.from('profiles').select('id,full_name,username,class_code').eq('role', 'student').order('full_name'),
      db.from('school_document_settings').select('*').limit(1).maybeSingle(),
      db.from('teacher_signatories').select('*'),
      db.rpc('get_school_document_visual_settings'),
    ])
    if (pub.error) setMessage(pub.error.message)
    else setItems((pub.data || []) as StudentPublicationRecord[])
    if (!student.error) setStudents(student.data || [])
    if (schoolResult.data) {
      setSchool(schoolResult.data)
      setIssuePlace(schoolResult.data.issue_place || 'Getasan')
    }
    if (!signatoryResult.error) setSignatories((signatoryResult.data || []).filter((x: any) => x.active !== false && x.is_active !== false))
    const globalPreset = visual.data?.settings?.defaults
    if (globalPreset) setPreset(globalPreset as VisualPreset)
    setLoading(false)
  }, [db])

  useEffect(() => { void load() }, [load])

  const filtered = items.filter(item => {
    const target = (item.title + ' ' + (item.document_data?.recipient?.full_name || '')).toLowerCase()
    return target.includes(search.toLowerCase())
  })

  const sendAnnouncement = async () => {
    if (!title.trim() || !body.trim() || recipientIds.length === 0) {
      setMessage('Judul, isi pengumuman, dan minimal satu penerima wajib diisi.')
      return
    }
    setSaving(true); setMessage('')
    try {
      const chosenSignatory = signatories.find(x => x.id === signatoryId)
      const visualPreset = preset
      const schoolInfo = {
        name: school.school_name || school.name || 'SD NEGERI GETASAN',
        address: school.school_address || school.address || 'Jl. P. Diponegoro Km 6, Desa Getasan, Kab. Semarang, Jawa Tengah (50774)',
        issue_place: issuePlace,
        issue_date: issueDate,
        academic_year: school.academic_year || '2026/2027',
        learning_period: school.learning_period || 'Semester Ganjil',
      }
      const recipients = students.filter(student => recipientIds.includes(student.id))
      const documents: PreparedStudentDocument[] = recipients.map(student => ({
        student: { student_id: student.id, full_name: student.full_name || 'Siswa', username: student.username || null, class_code: student.class_code || null },
        type: 'announcement',
        title: title.trim(),
        school: schoolInfo,
        visual: { preset_source: design, preset: visualPreset },
        signatories: chosenSignatory ? [{ role: chosenSignatory.role || chosenSignatory.position || 'Penandatangan', full_name: chosenSignatory.full_name || chosenSignatory.name, nip: chosenSignatory.nip || null }] : [],
        content: { number: number.trim() || null, date: issueDate, place: issuePlace, body: body.trim() },
      }))
      await sendStudentPublications(documents)
      setMessage('Pengumuman berhasil dikirim ke ' + recipients.length + ' siswa.')
      setTitle(''); setBody(''); setNumber(''); setRecipientIds([])
      await load()
    } catch (error: any) {
      setMessage(error?.message || 'Pengiriman pengumuman gagal.')
    } finally { setSaving(false) }
  }

  const saveEdit = async () => {
    if (!editing || !title.trim() || !body.trim()) return
    setSaving(true)
    try {
      const snapshot = { ...editing.document_data, title: title.trim(), content: { ...editing.document_data.content, body: body.trim() } } as StudentPublicationSnapshot
      await updateStudentPublication(editing.id, snapshot)
      setEditing(null); setMessage('Dokumen berhasil diperbarui.'); await load()
    } catch (error: any) { setMessage(error?.message || 'Pembaruan gagal.') }
    finally { setSaving(false) }
  }

  const beginEdit = (item: StudentPublicationRecord) => {
    setEditing(item); setTitle(item.title); setBody(String(item.document_data?.content?.body || ''))
  }

  const withdraw = async (item: StudentPublicationRecord) => {
    if (!window.confirm('Tarik dokumen ini dari riwayat siswa?')) return
    try { await withdrawStudentPublication(item.id); setMessage('Dokumen ditarik dari riwayat siswa.'); await load() }
    catch (error: any) { setMessage(error?.message || 'Gagal menarik dokumen.') }
  }

  const remove = async (item: StudentPublicationRecord) => {
    if (!window.confirm('Hapus permanen dokumen ini? Tindakan tidak dapat dibatalkan.')) return
    try { await deleteStudentPublication(item.id); setMessage('Dokumen dihapus permanen.'); await load() }
    catch (error: any) { setMessage(error?.message || 'Gagal menghapus dokumen.') }
  }

  const printItem = (item: StudentPublicationRecord) => {
    const snapshot = item.document_data
    const win = window.open('', '_blank', 'noopener,noreferrer')
    if (!win) { setMessage('Izinkan pop-up browser untuk mencetak dokumen.'); return }
    const safe = (value: unknown) => String(value ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char))
    const content: any = snapshot.content || {}
    let contentHtml = ''
    if (snapshot.document_type === 'announcement') {
      contentHtml = '<p>' + safe(content.number || '') + '</p><p>' + safe(content.body || '') + '</p>'
    } else if (snapshot.document_type === 'report') {
      const rows = Array.isArray(content.rows) ? content.rows : []
      contentHtml = '<p><b>Nama:</b> ' + safe(snapshot.recipient.full_name) + ' · <b>Kelas:</b> ' + safe(snapshot.recipient.class_code || '—') + '</p><table><thead><tr><th>Paket / Subtes</th><th>Jenis</th><th>Nilai</th><th>Status</th></tr></thead><tbody>' + rows.map((row: any) => '<tr><td>' + safe(row.title) + '<br>' + safe(row.subtest) + '</td><td>' + safe(row.activity_type) + '</td><td>' + safe(row.score) + '</td><td>' + safe(row.status) + '</td></tr>').join('') + '</tbody></table><p><b>Rata-rata: ' + safe(content.average) + ' / 100</b></p><h3>Apresiasi</h3><p>' + safe(content.appreciation) + '</p><h3>Catatan perkembangan</h3><p>' + safe(content.note) + '</p>'
    } else if (snapshot.document_type === 'certificate') {
      contentHtml = '<div class="center"><p>Diberikan kepada</p><h2>' + safe(snapshot.recipient.full_name) + '</h2><p>' + safe(content.exam_title || 'Capaian Akademik') + ' · ' + safe(content.subtest || '') + '</p><h1>' + safe(content.score ?? content.average ?? '') + ' / 100</h1><b>' + safe(content.status || '') + '</b></div>'
    } else if (snapshot.document_type === 'award') {
      const packages = Array.isArray(content.packages) ? content.packages : []
      contentHtml = '<div class="center"><p>Diberikan kepada</p><h2>' + safe(snapshot.recipient.full_name) + '</h2><h1>Rata-rata ' + safe(content.display_average ?? content.average) + '</h1><p>Peringkat global #' + safe(content.global_rank) + ' · kelas #' + safe(content.class_rank) + '</p></div><table><tbody>' + packages.map((row: any) => '<tr><td>' + safe(row.title) + ' · ' + safe(row.subtest) + '</td><td>' + safe(row.score) + '</td></tr>').join('') + '</tbody></table><h3>Apresiasi</h3><p>' + safe(content.appreciation) + '</p><h3>Catatan</h3><p>' + safe(content.note) + '</p>'
    }
    win.document.write(`<!doctype html><html><head><title>${safe(snapshot.title)}</title><style>body{font-family:Arial,sans-serif;margin:36px;color:#172033}header{text-align:center;border-bottom:3px double #334155;padding-bottom:14px;margin-bottom:28px}h1{text-align:center;font-size:22px}p{line-height:1.65;white-space:pre-wrap}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:12px}.center{text-align:center}.meta{color:#475569;text-align:center}footer{margin-top:60px;text-align:right}</style></head><body><header><h2>${safe(snapshot.school.name)}</h2><div>${safe(snapshot.school.address)}</div></header><h1>${safe(snapshot.title)}</h1><div class="meta">${safe(snapshot.content.number || '')} · ${safe(snapshot.school.issue_place)}, ${safe(snapshot.school.issue_date)}</div>${contentHtml}<footer>${snapshot.signatories.map(s => '<p>'+safe(s.role)+'<br><br><br><b>'+safe(s.full_name)+'</b><br>'+safe(s.nip || '')+'</p>').join('')}</footer><script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  return <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
    <header><h1 className="text-2xl font-black text-slate-900">Kelola Dokumen</h1><p className="mt-1 text-sm text-slate-600">Publikasi rapor, sertifikat, penghargaan, dan pengumuman pribadi siswa.</p></header>
    <section className="rounded-2xl border bg-white p-4 shadow-sm space-y-3">
      <h2 className="text-lg font-bold text-slate-900">{editing ? 'Perbarui Dokumen' : 'Buat Pengumuman'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">Judul<input value={title} onChange={e=>setTitle(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal" /></label>
        <label className="text-sm font-semibold">Nomor (opsional)<input value={number} onChange={e=>setNumber(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal" /></label>
        <label className="text-sm font-semibold">Tanggal<input type="date" value={issueDate} onChange={e=>setIssueDate(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal" /></label>
        <label className="text-sm font-semibold">Tempat<input value={issuePlace} onChange={e=>setIssuePlace(e.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal" /></label>
        {!editing && <label className="text-sm font-semibold">Desain dokumen<select value={design} onChange={e=>setDesign(e.target.value as any)} className="mt-1 w-full rounded-lg border p-2"><option value="report">Raport</option><option value="certificate">Sertifikat</option><option value="award">Penghargaan</option></select></label>}
        {!editing && <label className="text-sm font-semibold">Penandatangan (opsional)<select value={signatoryId} onChange={e=>setSignatoryId(e.target.value)} className="mt-1 w-full rounded-lg border p-2"><option value="">Tanpa tanda tangan</option>{signatories.map((s:any)=><option key={s.id} value={s.id}>{s.full_name || s.name} · {s.role || s.position}</option>)}</select></label>}
      </div>
      <label className="block text-sm font-semibold">Isi pengumuman<textarea rows={5} value={body} onChange={e=>setBody(e.target.value)} className="mt-1 w-full rounded-lg border p-3 font-normal" /></label>
      {!editing && <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm">Penerima ({recipientIds.length} dipilih)</b><button type="button" onClick={()=>setRecipientIds(recipientIds.length===students.length?[]:students.map(s=>s.id))} className="text-xs font-bold text-indigo-700">{recipientIds.length===students.length?'Batalkan semua':'Pilih semua siswa'}</button></div><div className="max-h-52 overflow-auto rounded-lg border p-2 grid gap-1 sm:grid-cols-2">{students.map(s=><label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={recipientIds.includes(s.id)} onChange={e=>setRecipientIds(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id))}/><span>{s.full_name} <small className="text-slate-500">{s.class_code||''}</small></span></label>)}</div></div>}
      <div className="flex flex-wrap gap-2"><button disabled={saving} onClick={()=>void (editing?saveEdit():sendAnnouncement())} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving?'Menyimpan…':editing?'Simpan Perubahan':'Kirim Pengumuman'}</button>{editing&&<button onClick={()=>{setEditing(null);setTitle('');setBody('')}} className="rounded-lg border px-4 py-2 text-sm font-semibold">Batal</button>}</div>
    </section>
    {message&&<p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{message}</p>}
    <section className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="text-lg font-bold">Dokumen terkirim</h2><input placeholder="Cari judul atau siswa…" value={search} onChange={e=>setSearch(e.target.value)} className="rounded-lg border px-3 py-2 text-sm"/></div>
      {loading?<p className="py-6 text-sm text-slate-500">Memuat dokumen…</p>:<div className="mt-3 divide-y">{filtered.map(item=><article key={item.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"><div><b className="text-sm">{item.title}</b><p className="text-xs text-slate-500">{item.document_data?.recipient?.full_name} · {item.type} · {formatDate(item.published_at)} · {statusOf(item)}</p></div><div className="flex flex-wrap gap-2"><button onClick={()=>printItem(item)} className="rounded border px-3 py-1.5 text-xs font-semibold">Lihat / Cetak</button>{item.type==='announcement'&&!item.withdrawn_at&&<button onClick={()=>beginEdit(item)} className="rounded border px-3 py-1.5 text-xs font-semibold">Ubah</button>}{!item.withdrawn_at&&<button onClick={()=>void withdraw(item)} className="rounded border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800">Tarik</button>}<button onClick={()=>void remove(item)} className="rounded border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700">Hapus</button></div></article>)}</div>}
    </section>
  </main>
}
