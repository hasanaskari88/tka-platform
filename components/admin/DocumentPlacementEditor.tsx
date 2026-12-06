'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getPublicationAssetPlacement, type PublicationAssetLayout } from '@/lib/publications/layout'

type Asset = { path: string; sourcePath?: string }
type Signatory = { id: string; full_name: string; position: 'class_teacher' | 'principal'; class_code: string | null }
type Props = { documentType: string; layout: PublicationAssetLayout; assets: { stamp?: Asset | null; signatures?: Record<string, Asset> }; signatories: Signatory[]; onChange: (next: PublicationAssetLayout) => void }
const slotFor = (person: Signatory) => person.position === 'principal' ? 'principal' : 'class_teacher_' + person.id

export default function DocumentPlacementEditor({ documentType, layout, assets, signatories, onChange }: Props) {
  const db = useMemo(() => createClient(), [])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string[]>([])
  const [includeStamp, setIncludeStamp] = useState(Boolean(assets.stamp?.path))
  const [active, setActive] = useState('')
  const label = documentType === 'report' ? 'Raport' : documentType === 'certificate' ? 'Sertifikat' : documentType === 'award' ? 'Penghargaan' : 'Pengumuman'
  const available = useMemo(() => signatories, [signatories])
  const availableKey = available.map(person => person.id).join('|')
  const ordered = useMemo(() => [...available].sort((a, b) => a.position === b.position ? a.full_name.localeCompare(b.full_name) : a.position === 'principal' ? -1 : 1), [available])

  useEffect(() => {
    let alive = true
    const entries: Array<[string, string]> = [...available.map(person => [slotFor(person), assets.signatures?.[slotFor(person)]?.path || ''] as [string, string]), ['__stamp__', assets.stamp?.path || '']]
    void Promise.all(entries.map(async ([key, path]) => {
      if (!path) return [key, ''] as const
      const { data, error } = await db.storage.from('school-document-assets').createSignedUrl(path, 3600)
      return [key, error ? '' : data?.signedUrl || ''] as const
    })).then(rows => { if (alive) setUrls(Object.fromEntries(rows)) })
    return () => { alive = false }
  }, [db, assets.stamp?.path, assets.signatures, availableKey])

  useEffect(() => {
    setSelected(current => {
      const stillAvailable = current.filter(id => available.some(person => person.id === id))
      return stillAvailable.length ? stillAvailable : available.map(person => person.id)
    })
  }, [availableKey])

  const selectedPeople = ordered.filter(person => selected.includes(person.id))
  const stampTarget = selectedPeople.find(person => person.position === 'principal') || selectedPeople.find(person => person.position === 'class_teacher')
  const activePlacement = active && active !== '__stamp__' ? layout.signaturePlacements?.[active] : undefined
  const updateAtPointer = (key: string, event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = Math.max(-100, Math.min(100, ((event.clientX - bounds.left - bounds.width / 2) / bounds.width) * 100))
    const y = Math.max(-100, Math.min(100, ((event.clientY - bounds.top - bounds.height / 2) / bounds.height) * 100))
    if (key === '__stamp__') onChange({ ...layout, stampXPercent: Math.round(x), stampYPercent: Math.round(y) })
    else onChange({ ...layout, signaturePlacements: { ...(layout.signaturePlacements || {}), [key]: { ...(layout.signaturePlacements?.[key] || {}), xPercent: Math.round(x), yPercent: Math.round(y) } } })
  }
  const startDrag = (key: string, event: React.PointerEvent<HTMLDivElement>) => {
    setActive(key)
    event.currentTarget.setPointerCapture(event.pointerId)
    updateAtPointer(key, event)
  }
  const updateWidth = (value: number) => {
    if (active === '__stamp__') onChange({ ...layout, stampWidth: value })
    else if (active) onChange({ ...layout, signaturePlacements: { ...(layout.signaturePlacements || {}), [active]: { ...(layout.signaturePlacements?.[active] || {}), widthPercent: value } } })
  }
  const width = active === '__stamp__' ? layout.stampWidth ?? 54 : active ? activePlacement?.widthPercent ?? layout.signatureWidthPercent ?? 72 : 0

  return <div className="mt-3 grid gap-4 rounded-xl border p-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,.8fr)]">
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><b className="text-xs">{label} · Pratinjau area tanda tangan</b><span className="text-[10px] text-slate-500">Pilih elemen, lalu seret untuk mengatur posisi</span></div>
      <div className="relative mx-auto flex aspect-[.72] w-full max-w-[390px] flex-col overflow-hidden rounded-md border border-slate-300 bg-white p-4 text-slate-800 shadow-sm">
        <div className="border-b-2 border-double border-slate-700 pb-3 text-center"><div className="text-[7px] font-bold">PEMERINTAH KABUPATEN SEMARANG</div><div className="text-[7px] font-bold">DINAS PENDIDIKAN · KORWIL GETASAN</div><div className="mt-1 text-[10px] font-black">SD NEGERI GETASAN</div><div className="text-[6px]">Identitas dan alamat sekolah</div></div>
        <div className="flex-1 py-5 text-center"><div className="text-[8px] font-bold uppercase tracking-widest">{label}</div><div className="mt-2 text-sm font-black">DOKUMEN PESERTA DIDIK</div><div className="mx-auto mt-2 h-1 w-12 bg-amber-400"/><div className="mx-auto mt-6 max-w-[85%] space-y-2"><div className="h-2 rounded bg-slate-100"/><div className="h-2 w-4/5 rounded bg-slate-100"/><div className="h-2 w-3/4 rounded bg-slate-100"/></div></div>
        <div className="mt-auto grid grid-cols-2 gap-2 border-t border-dashed border-slate-300 pt-2">
          {selectedPeople.map(person => {
            const slot = slotFor(person)
            const isStampTarget = stampTarget?.id === person.id
            return <div key={person.id} className="min-w-0 text-center text-[7px]">
              <p className="font-semibold">{person.position === 'principal' ? 'Mengetahui,' : 'Getasan, tanggal terbit'}</p>
              <p>{person.position === 'principal' ? 'Kepala Sekolah' : 'Guru / Wali Kelas ' + (person.class_code || '')}</p>
              <div className="relative mx-auto h-[82px] w-full overflow-visible">
                {urls[slot] && <div className={'absolute inset-0 touch-none ' + (active === slot ? 'cursor-move ring-1 ring-indigo-400' : '')} onPointerDown={event => startDrag(slot,event)} onPointerMove={event => { if(active===slot&&event.buttons===1) updateAtPointer(slot,event) }} onPointerUp={event => { if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}>
                  <img src={urls[slot]} alt="" draggable={false} className="pointer-events-none absolute" style={getPublicationAssetPlacement(layout,'signature',slot)}/>
                </div>}
                {includeStamp && isStampTarget && urls.__stamp__ && <div className={'absolute inset-0 touch-none ' + (active === '__stamp__' ? 'cursor-move ring-1 ring-rose-400' : '')} onPointerDown={event => startDrag('__stamp__',event)} onPointerMove={event => { if(active==='__stamp__'&&event.buttons===1) updateAtPointer('__stamp__',event) }} onPointerUp={event => { if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}>
                  <img src={urls.__stamp__} alt="" draggable={false} className="pointer-events-none absolute" style={getPublicationAssetPlacement(layout,'stamp')}/>
                </div>}
              </div>
              <b className="block truncate">{person.full_name}</b><span>NIP</span>
            </div>
          })}
          {!selectedPeople.length && <div className="col-span-2 py-8 text-center text-[8px] text-slate-400">Belum ada penandatangan dipilih</div>}
        </div>
      </div>
    </div>
    <div className="space-y-3">
      <div className="rounded-lg bg-slate-50 p-3"><b className="text-xs">Checklist simulasi</b>
        <label className="mt-2 block text-[11px] font-semibold">Pilihan penandatangan<select className="mt-1 w-full rounded border bg-white p-2" value={selected.length===0?'none':selected.length===ordered.length?'both':selectedPeople.some(p=>p.position==='principal')?'principal':'teacher'} onChange={event=>{const value=event.target.value;setSelected(value==='none'?[]:value==='principal'?ordered.filter(p=>p.position==='principal').map(p=>p.id):value==='teacher'?ordered.filter(p=>p.position==='class_teacher').slice(0,1).map(p=>p.id):[...ordered.filter(p=>p.position==='principal').map(p=>p.id),...ordered.filter(p=>p.position==='class_teacher').slice(0,1).map(p=>p.id)])}}><option value="teacher">Guru saja</option><option value="principal">Kepala Sekolah saja</option><option value="both">Guru + Kepala Sekolah</option><option value="none">Tanpa tanda tangan</option></select></label><div className="mt-2 space-y-2">{ordered.map(person => <label key={person.id} className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={selected.includes(person.id)} onChange={event => setSelected(current => event.target.checked ? [...current,person.id] : current.filter(id=>id!==person.id))}/><span>{person.full_name} · {person.position === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas ' + (person.class_code || '')}</span></label>)}</div>
        <label className="mt-3 flex items-center gap-2 border-t pt-3 text-[11px] font-semibold"><input type="checkbox" checked={includeStamp} disabled={!assets.stamp?.path} onChange={event => setIncludeStamp(event.target.checked)}/> Simulasikan stempel sekolah</label>
        <p className="mt-2 text-[10px] text-slate-500">Identitas penandatangan tetap tampil meskipun gambar tanda tangan belum diunggah. Pilihan ini hanya untuk pratinjau, tidak mengubah snapshot dokumen yang sudah terkirim.</p>
      </div>
      <div className="rounded-lg border p-3"><b className="text-xs">Elemen aktif</b><div className="mt-2 space-y-2">
        {selectedPeople.map(person => { const slot=slotFor(person); return <label key={slot} className="flex items-center gap-2 text-[11px]"><input type="radio" name={'drag-'+documentType} checked={active===slot} onChange={()=>setActive(slot)}/>{person.full_name} · Tanda tangan</label> })}
        {includeStamp && assets.stamp?.path && stampTarget && <label className="flex items-center gap-2 text-[11px]"><input type="radio" name={'drag-'+documentType} checked={active==='__stamp__'} onChange={()=>setActive('__stamp__')}/> Stempel sekolah</label>}
      </div><p className="mt-2 text-[10px] text-slate-500">Posisi dan ukuran tiap tanda tangan disimpan terpisah. Stempel tidak mengubah susunan teks.</p></div>
      {active && <div className="space-y-2 rounded-lg bg-slate-50 p-3"><b className="text-xs">Ukuran {active==='__stamp__'?'stempel':'tanda tangan'}</b><label className="block text-[11px]">Lebar · {width}%<input className="w-full" type="range" min={active==='__stamp__'?25:30} max={active==='__stamp__'?140:100} value={width} onChange={event=>updateWidth(Number(event.target.value))}/></label></div>}
    </div>
  </div>
}
