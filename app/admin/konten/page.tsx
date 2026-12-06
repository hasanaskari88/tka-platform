'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import { createClient } from '@/lib/supabase/client'
import { invokeFallbackRead } from '@/lib/supabase/fallback-read'
import RichTextEditor from '@/components/editor/RichTextEditor'
import MathRenderer from '@/components/MathRenderer'
import { readBrowserCache, updateBrowserCacheList } from '@/lib/browser-cache'

type Announcement = { id: string; title: string; content: string; content_html?: string | null; category: string; is_active: boolean; summary_mode?: 'auto' | 'manual'; summary_height_px?: number; summary_repeat?: boolean; created_at: string }
type Material = { id: string; title: string; file_url: string | null; content_html?: string | null; summary_mode?: 'auto' | 'manual'; summary_height_px?: number; summary_repeat?: boolean; status?: string; description: string; subject: string; author_display_name?: string | null; created_at: string }

function legacyTextToHtml(value: string) {
  return String(value || '').split(/\r?\n/).map(line => {
    const safe = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return safe.trim() ? '<p>' + safe + '</p>' : '<p></p>'
  }).join('')
}

function htmlToPlainText(value: string) {
  return String(value || '')
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function getEmbeddablePreviewUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl)
    const driveFile = url.pathname.match(/\/file\/d\/([^/]+)/)
    if (url.hostname === 'drive.google.com' && driveFile?.[1]) {
      return `https://drive.google.com/file/d/${driveFile[1]}/preview`
    }

    const driveId = url.hostname === 'drive.google.com' ? url.searchParams.get('id') : null
    if (driveId) {
      return `https://drive.google.com/file/d/${driveId}/preview`
    }

    const docsFile = url.pathname.match(/\/(document|spreadsheets|presentation|drawings)\/d\/([^/]+)/)
    if (url.hostname === 'docs.google.com' && docsFile?.[1] && docsFile?.[2]) {
      return `https://docs.google.com/${docsFile[1]}/d/${docsFile[2]}/preview`
    }

    return rawUrl
  } catch {
    return rawUrl
  }
}

export default function AdminKontenPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [tab, setTab] = useState<'announcement' | 'material'>('material')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [annId, setAnnId] = useState('')
  const [annTitle, setAnnTitle] = useState('')
  const [annContent, setAnnContent] = useState('')
  const [annContentHtml, setAnnContentHtml] = useState('')
  const [annSummaryMode, setAnnSummaryMode] = useState<'auto'|'manual'>('auto')
  const [annSummaryHeight, setAnnSummaryHeight] = useState(280)
  const [annSummaryRepeat, setAnnSummaryRepeat] = useState(true)
  const [annCategory, setAnnCategory] = useState('Penting')
  const [matId, setMatId] = useState('')
  const [matTitle, setMatTitle] = useState('')
  const [matUrl, setMatUrl] = useState('')
  const [matDesc, setMatDesc] = useState('')
  const [matContentHtml, setMatContentHtml] = useState('')
  const [matSummaryMode, setMatSummaryMode] = useState<'auto'|'manual'>('auto')
  const [matSummaryHeight, setMatSummaryHeight] = useState(280)
  const [matSummaryRepeat, setMatSummaryRepeat] = useState(true)
  const [matSubject, setMatSubject] = useState('Umum')
  const [matAuthor, setMatAuthor] = useState('')
  const [subtests, setSubtests] = useState<string[]>([])
  const [currentAuthor, setCurrentAuthor] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('ALL')
  const [materialSort, setMaterialSort] = useState<'newest' | 'oldest'>('newest')
  const [previewUrl, setPreviewUrl] = useState('')


  const load = async () => {
    setLoading(true); setError('')
    const db = createClient()
    const [a, m, st, auth] = await Promise.all([
      db.from('announcements').select('*').order('created_at', { ascending: false }),
      db.from('study_materials').select('*').order('created_at', { ascending: false }),
      db.from('subtests').select('name').order('name', { ascending: true }),
      db.auth.getUser(),
    ])

    let loadedFromFallback = false
    if (a.error || m.error || st.error || auth.error || !auth.data.user) {
      try {
        const fallback = await invokeFallbackRead<{
          announcements: Announcement[]
          materials: Material[]
          subtests: { name: string }[]
          profile: { full_name: string | null }
        }>(db, 'admin-content')
        setAnnouncements(fallback.announcements || [])
        setMaterials(fallback.materials || [])
        const names = (fallback.subtests || []).map(x => String(x.name || '').trim()).filter(Boolean)
        setSubtests(names)
        setMatSubject(old => old === 'Umum' && names.length ? names[0] : old)
        const name = String(fallback.profile?.full_name || '').trim()
        if (name) {
          setCurrentAuthor(name)
          setMatAuthor(old => old || name)
        }
        loadedFromFallback = true
      } catch (fallbackError) {
        const primaryErrors = [a.error, m.error, st.error, auth.error]
          .filter(Boolean)
          .map((item: any) => item.message)
        setError(
          'Jalur utama gagal memuat sebagian data' +
          (primaryErrors.length ? ': ' + primaryErrors.join(' | ') : '.') +
          ' Jalur alternatif juga belum berhasil: ' +
          (fallbackError instanceof Error ? fallbackError.message : 'coba muat ulang.')
        )
      }
    }

    if (!loadedFromFallback) {
      if (a.error) setError(old => old || 'Pengumuman: ' + a.error.message)
      else setAnnouncements((a.data || []) as Announcement[])
      if (m.error) setError(old => old || 'Materi: ' + m.error.message)
      else setMaterials((m.data || []) as Material[])
      if (st.error) setError(old => old || 'Daftar mata pelajaran/subtes: ' + st.error.message)
      else {
        const names = (st.data || []).map((x: any) => String(x.name || '').trim()).filter(Boolean)
        setSubtests(names)
        setMatSubject(old => old === 'Umum' && names.length ? names[0] : old)
      }

      const user = auth.data.user
      if (user) {
        const { data: primaryProfile, error: profileError } = await db
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle()
        let profile = primaryProfile
        if (profileError) {
          try {
            const fallback = await invokeFallbackRead<{ profile: { full_name: string | null } | null }>(
              db,
              'profile'
            )
            profile = fallback.profile
          } catch {
            setError(old => old || 'Nama profil belum dapat dimuat melalui jalur utama maupun alternatif.')
          }
        }
        const name = String(profile?.full_name || '').trim()
        if (name) {
          setCurrentAuthor(name)
          setMatAuthor(old => old || name)
        }
      }
    }

    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  const syncHomepageListItem = async (kind: 'announcement' | 'material', id: string, db: ReturnType<typeof createClient>) => {
    const config = kind === 'announcement'
      ? { key: 'public:home:announcements:v1', table: 'announcements', select: '*', ttl: 5 * 60 * 1000, limit: 20 }
      : { key: 'public:home:materials:v2', table: 'study_materials', select: '*, author:profiles!study_materials_created_by_fkey(full_name)', ttl: 10 * 60 * 1000, limit: 50 }
    const cached = await readBrowserCache<any[]>(config.key)
    if (!cached) return
    const { data, error } = await db.from(config.table).select(config.select).eq('id', id).maybeSingle()
    if (error) return
    const row: any = data
    const visible = kind === 'announcement' ? row?.is_active === true : row?.status === 'published'
    await updateBrowserCacheList(config.key, id, visible ? row : null, config.ttl, config.limit)
  }

  const resetAnn = () => { setAnnId(''); setAnnTitle(''); setAnnContent(''); setAnnContentHtml(''); setAnnCategory('Penting'); setAnnSummaryMode('auto'); setAnnSummaryHeight(280); setAnnSummaryRepeat(true) }
  const resetMat = () => { setMatId(''); setMatTitle(''); setMatUrl(''); setMatDesc(''); setMatContentHtml(''); setMatSummaryMode('auto'); setMatSummaryHeight(280); setMatSummaryRepeat(true); setMatSubject(subtests[0] || 'Umum'); setMatAuthor(currentAuthor || ''); setPreviewUrl('') }

  const saveAnn = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setError('')
    const db = createClient()
    const plainContent = htmlToPlainText(annContentHtml) || annContent.trim()
    if (!plainContent) { setError('Isi pengumuman belum diisi.'); setSaving(false); return }
    const payload = { title: annTitle.trim(), content: plainContent, content_html: annContentHtml, summary_mode: annSummaryMode, summary_height_px: annSummaryHeight, summary_repeat: annSummaryRepeat, category: annCategory, is_active: true }
    const result = annId ? await db.from('announcements').update(payload).eq('id', annId) : await db.from('announcements').insert(payload).select('id').single()
    if (result.error) setError(result.error.message)
    else { const savedId = annId || result.data?.id; if (savedId) await syncHomepageListItem('announcement', savedId, db); resetAnn(); await load() }
    setSaving(false)
  }
  const saveMat = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setError('')
    const db = createClient()
    const { data: { user } } = await db.auth.getUser()
    if (!user) { setError('Sesi login tidak ditemukan. Silakan login kembali.'); setSaving(false); return }
    const hasDigitalContent = htmlToPlainText(matContentHtml).length > 0
    if (!matUrl.trim() && !hasDigitalContent) { setError('Isi materi digital atau URL file harus diisi.'); setSaving(false); return }
    const payload = { title: matTitle.trim(), file_url: matUrl.trim() || null, description: matDesc.trim(), content_html: matContentHtml || null, summary_mode: matSummaryMode, summary_height_px: matSummaryHeight, summary_repeat: matSummaryRepeat, subject: matSubject, author_display_name: matAuthor.trim() || currentAuthor || null }
    const result = matId ? await db.from('study_materials').update(payload).eq('id', matId) : await db.from('study_materials').insert({ ...payload, created_by: user.id }).select('id').single()
    if (result.error) setError(result.error.message)
    else { const savedId = matId || result.data?.id; if (savedId) await syncHomepageListItem('material', savedId, db); resetMat(); await load() }
    setSaving(false)
  }
  const deleteAnn = async (id: string) => { if (!confirm('Hapus pengumuman ini?')) return; const db = createClient(); const r = await db.from('announcements').delete().eq('id', id); if (r.error) setError(r.error.message); else { await updateBrowserCacheList('public:home:announcements:v1', id, null, 5 * 60 * 1000, 20); await load() } }
  const deleteMat = async (id: string) => { if (!confirm('Hapus materi ini?')) return; const db = createClient(); const r = await db.from('study_materials').delete().eq('id', id); if (r.error) setError(r.error.message); else { await updateBrowserCacheList('public:home:materials:v2', id, null, 10 * 60 * 1000, 50); await load() } }

  const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800'
  const visibleMaterials = materials.filter(m => subjectFilter === 'ALL' || m.subject === subjectFilter).sort((a,b) => {
    const dateA = new Date(a.created_at || 0).getTime()
    const dateB = new Date(b.created_at || 0).getTime()
    return materialSort === 'newest' ? dateB - dateA : dateA - dateB
  })
  return <div className="min-h-screen bg-slate-50"><Navbar /><main className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-widest text-indigo-600">Admin Center</p><h1 className="text-3xl font-black text-slate-900">Pengelolaan Konten</h1><p className="text-sm text-slate-500">Kelola pengumuman dan materi belajar secara terpisah dari bank soal.</p></div><Link href="/admin" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700">← Dashboard Admin</Link></header>
    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    <div className="flex flex-wrap gap-2"><button onClick={()=>setTab('announcement')} className={`rounded-xl px-4 py-2 text-sm font-bold ${tab==='announcement'?'bg-indigo-600 text-white':'bg-white text-slate-700 border'}`}>📢 Pengumuman ({announcements.length})</button><button onClick={()=>setTab('material')} className={`rounded-xl px-4 py-2 text-sm font-bold ${tab==='material'?'bg-indigo-600 text-white':'bg-white text-slate-700 border'}`}>📚 Materi Belajar ({materials.length})</button></div>
    {tab==='announcement' ? <section className="grid gap-5 lg:grid-cols-[360px_1fr]"><form onSubmit={saveAnn} className="h-fit space-y-3 rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-black text-slate-900">{annId?'Edit Pengumuman':'Tambah Pengumuman'}</h2><label className="block text-xs font-semibold text-slate-600">Judul<input required value={annTitle} onChange={e=>setAnnTitle(e.target.value)} className={field}/></label><label className="block text-xs font-semibold text-slate-600">Kategori<select value={annCategory} onChange={e=>setAnnCategory(e.target.value)} className={field}><option>Penting</option><option>Informasi</option><option>Jadwal</option><option>Prestasi</option></select></label><div className="space-y-2"><label className="block text-xs font-semibold text-slate-600">Isi pengumuman</label><RichTextEditor content={annContentHtml} onChange={setAnnContentHtml} placeholder="Tulis pengumuman, sisipkan gambar, tabel, tautan, atau pemisah Baca Selengkapnya..." minHeight={260}/><div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-black text-slate-700">Pengaturan ringkasan / Baca Selengkapnya</p><div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Cara meringkas<select value={annSummaryMode} onChange={e=>setAnnSummaryMode(e.target.value as 'auto'|'manual')} className={field}><option value="auto">Otomatis berdasarkan tinggi</option><option value="manual">Manual dari tombol editor</option></select></label>{annSummaryMode==='auto'&&<label className="text-xs font-semibold text-slate-600">Tinggi ringkasan<select value={annSummaryHeight} onChange={e=>setAnnSummaryHeight(Number(e.target.value))} className={field}><option value={180}>Pendek · 180 px</option><option value={280}>Sedang · 280 px</option><option value={400}>Panjang · 400 px</option></select></label>}</div><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={annSummaryRepeat} onChange={e=>setAnnSummaryRepeat(e.target.checked)}/> Tampilkan kembali bagian ringkasan di halaman detail</label><p className="text-[10px] leading-relaxed text-slate-500">Mode manual: letakkan kursor di tempat pemisah, lalu klik tombol Baca Selengkapnya pada toolbar.</p></div></div><div className="flex gap-2"><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white">{saving?'Menyimpan...':'Simpan Pengumuman'}</button>{annId&&<button type="button" onClick={resetAnn} className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-bold">Batal</button>}</div></form><div className="space-y-3">{announcements.map(a=><article key={a.id} className="rounded-2xl border bg-white p-4 shadow-sm"><div className="flex flex-wrap justify-between gap-2"><div><span className="text-[10px] font-bold uppercase text-indigo-600">{a.category}</span><h3 className="font-black text-slate-900">{a.title}</h3></div><div className="flex gap-2"><button onClick={()=>{setAnnId(a.id);setAnnTitle(a.title);setAnnContent(a.content);setAnnContentHtml(a.content_html || legacyTextToHtml(a.content));setAnnSummaryMode(a.summary_mode || 'auto');setAnnSummaryHeight(a.summary_height_px || 280);setAnnSummaryRepeat(a.summary_repeat !== false);setAnnCategory(a.category||'Penting')}} className="text-xs font-bold text-indigo-600">Edit</button><button onClick={()=>deleteAnn(a.id)} className="text-xs font-bold text-rose-600">Hapus</button></div></div><div className="mt-2 max-h-40 overflow-hidden text-sm text-slate-600"><MathRenderer content={a.content_html || a.content || ''}/></div></article>)}{!loading&&!announcements.length&&<p className="rounded-xl bg-white p-8 text-center text-sm text-slate-400">Belum ada pengumuman.</p>}</div></section> : <section className="grid gap-5 lg:grid-cols-[360px_1fr]"><form onSubmit={saveMat} className="h-fit space-y-3 rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-black text-slate-900">{matId?'Edit Materi':'Tambah Materi'}</h2><label className="block text-xs font-semibold text-slate-600">Judul<input required value={matTitle} onChange={e=>setMatTitle(e.target.value)} className={field}/></label><label className="block text-xs font-semibold text-slate-600">Mata pelajaran / Subtes<select required value={matSubject} onChange={e=>setMatSubject(e.target.value)} className={field}><option value="">Pilih mata pelajaran</option>{subtests.map(name=><option key={name} value={name}>{name}</option>)}{matSubject && !subtests.includes(matSubject) && <option value={matSubject}>{matSubject} (tersimpan sebelumnya)</option>}</select></label><label className="block text-xs font-semibold text-slate-600">URL file (opsional jika memakai materi digital)<input type="url" value={matUrl} onChange={e=>setMatUrl(e.target.value)} className={field}/></label><label className="block text-xs font-semibold text-slate-600">Deskripsi singkat<textarea rows={3} value={matDesc} onChange={e=>setMatDesc(e.target.value)} className={field}/></label><div className="space-y-2"><label className="block text-xs font-semibold text-slate-600">Isi materi digital</label><RichTextEditor content={matContentHtml} onChange={setMatContentHtml} placeholder="Tulis materi lengkap, sisipkan tabel, gambar, kolom melalui tabel, tautan, dan pemisah ringkasan..." minHeight={300}/><div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-black text-slate-700">Pengaturan ringkasan / Baca Selengkapnya</p><div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Cara meringkas<select value={matSummaryMode} onChange={e=>setMatSummaryMode(e.target.value as 'auto'|'manual')} className={field}><option value="auto">Otomatis berdasarkan tinggi</option><option value="manual">Manual dari tombol editor</option></select></label>{matSummaryMode==='auto'&&<label className="text-xs font-semibold text-slate-600">Tinggi ringkasan<select value={matSummaryHeight} onChange={e=>setMatSummaryHeight(Number(e.target.value))} className={field}><option value={180}>Pendek · 180 px</option><option value={280}>Sedang · 280 px</option><option value={400}>Panjang · 400 px</option></select></label>}</div><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={matSummaryRepeat} onChange={e=>setMatSummaryRepeat(e.target.checked)}/> Tampilkan kembali bagian ringkasan di halaman detail</label><p className="text-[10px] leading-relaxed text-slate-500">Mode manual: letakkan kursor di tempat pemisah, lalu klik tombol Baca Selengkapnya pada toolbar.</p></div></div><label className="block text-xs font-semibold text-slate-600">Nama penulis<select value={matAuthor} onChange={e=>setMatAuthor(e.target.value)} className={field}><option value={currentAuthor}>{currentAuthor ? currentAuthor + " (akun saat ini)" : "Nama admin/guru"}</option><option value="TIM Penyusun">TIM Penyusun</option>{matAuthor && matAuthor !== currentAuthor && matAuthor !== "TIM Penyusun" && <option value={matAuthor}>{matAuthor} (penulis tersimpan)</option>}</select><span className="mt-1 block text-[10px] font-normal text-slate-400">Default mengikuti nama lengkap akun yang sedang login.</span></label><div className="flex gap-2"><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white">{saving?'Menyimpan...':'Simpan Materi'}</button>{matId&&<button type="button" onClick={resetMat} className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-bold">Batal</button>}</div></form><div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-3"><div><b className="text-sm text-slate-800">Daftar materi</b><p className="text-[10px] text-slate-400">Gunakan filter mata pelajaran dan urutan waktu publikasi.</p></div><div className="flex flex-wrap gap-2"><select aria-label="Filter mata pelajaran materi" value={subjectFilter} onChange={e=>setSubjectFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"><option value="ALL">Semua mata pelajaran</option>{subtests.map(name=><option key={name} value={name}>{name}</option>)}</select><select aria-label="Urutkan daftar materi" value={materialSort} onChange={e=>setMaterialSort(e.target.value as "newest" | "oldest")} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"><option value="newest">Terbaru</option><option value="oldest">Terlama</option></select></div></div>{visibleMaterials.map(m=><article key={m.id} className="rounded-2xl border bg-white p-4 shadow-sm"><div className="flex flex-wrap justify-between gap-2"><div><span className="text-[10px] font-bold uppercase text-emerald-600">{m.subject}</span><h3 className="font-black text-slate-900">{m.title}</h3><p className="mt-1 text-xs text-slate-500">{m.description}</p>{m.content_html && <div className="mt-2 max-h-32 overflow-hidden text-xs text-slate-600"><MathRenderer content={m.content_html}/></div>}<div className="mt-2 flex flex-wrap gap-3">{m.file_url ? <><button type="button" onClick={()=>setPreviewUrl(getEmbeddablePreviewUrl(m.file_url || ''))} className="text-xs font-bold text-indigo-600 underline">Pratinjau</button><a href={m.file_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-slate-600 underline">Buka di tab baru</a></> : m.content_html ? <Link href={'/materi/' + m.id} target="_blank" className="text-xs font-bold text-indigo-600 underline">Baca materi digital ↗</Link> : <span className="text-xs text-slate-400">Belum ada berkas</span>}</div></div><div className="flex gap-2"><button onClick={()=>{setMatId(m.id);setMatTitle(m.title);setMatUrl(m.file_url || '');setMatDesc(m.description||'');setMatContentHtml(m.content_html || (m.description ? legacyTextToHtml(m.description) : ''));setMatSummaryMode(m.summary_mode || 'auto');setMatSummaryHeight(m.summary_height_px || 280);setMatSummaryRepeat(m.summary_repeat !== false);setMatSubject(m.subject||'Umum');setMatAuthor(m.author_display_name||currentAuthor||'')}} className="text-xs font-bold text-indigo-600">Edit</button><button onClick={()=>deleteMat(m.id)} className="text-xs font-bold text-rose-600">Hapus</button></div></div></article>)}{!loading&&!visibleMaterials.length&&<p className="rounded-xl bg-white p-8 text-center text-sm text-slate-400">Tidak ada materi pada mata pelajaran ini.</p>}</div></section>}
    {previewUrl && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 md:p-6"><div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b px-4 py-3"><div><b className="text-sm text-slate-900">Pratinjau materi</b><p className="max-w-[70vw] truncate text-[10px] text-slate-400">{previewUrl}</p></div><div className="flex gap-2"><a href={previewUrl} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-xs font-bold text-slate-700">Buka tab baru</a><button type="button" onClick={()=>setPreviewUrl('')} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">Tutup</button></div></div><iframe src={previewUrl} title="Pratinjau materi" className="min-h-0 flex-1 bg-slate-100" referrerPolicy="no-referrer" /><p className="border-t px-4 py-2 text-[10px] text-slate-500">Jika penyedia file tidak mengizinkan tampilan di dalam halaman, gunakan tombol Buka tab baru.</p></div></div>}
  </main></div>
}
