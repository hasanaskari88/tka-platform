'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getPublicationAssetPlacement } from '@/lib/publications/layout'

type Asset = { path: string; sourcePath?: string }
type Layout = { stampX?: number; stampY?: number; stampWidth?: number; stampXPercent?: number; stampYPercent?: number; signatureXPercent?: number; signatureYPercent?: number; signatureWidthPercent?: number }
type Signatory = { full_name: string; position: 'class_teacher' | 'principal'; class_code: string | null }
type Props = { documentType: string; layout: Layout; assets: { stamp?: Asset | null; signatures?: Record<string, Asset> }; signatories: Signatory[]; onChange: (next: Layout) => void }
const slotFor = (person: Signatory) => person.position === 'principal' ? 'principal' : 'class_teacher_' + String(person.class_code || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')

export default function DocumentPlacementEditor({ documentType, layout, assets, signatories, onChange }: Props) {
  const db = useMemo(() => createClient(), [])
  const stageRef = useRef<HTMLDivElement>(null)
  const [stampUrl, setStampUrl] = useState('')
  const [signatureUrl, setSignatureUrl] = useState('')
  const [dragging, setDragging] = useState<'stamp' | 'signature' | null>(null)
  const firstSignature = signatories.map(person => assets.signatures?.[slotFor(person)]).find(Boolean)
  useEffect(() => {
    let active = true
    const load = async (path?: string) => {
      if (!path) return ''
      const { data, error } = await db.storage.from('school-document-assets').createSignedUrl(path, 3600)
      return error ? '' : data?.signedUrl || ''
    }
    void Promise.all([load(assets.stamp?.path), load(firstSignature?.path)]).then(([stamp, signature]) => { if (active) { setStampUrl(stamp); setSignatureUrl(signature) } })
    return () => { active = false }
  }, [db, assets.stamp?.path, firstSignature?.path])
  const move = (kind: 'stamp' | 'signature', event: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return
    const bounds = stageRef.current.getBoundingClientRect()
    const area = { left: bounds.left + bounds.width * .43, top: bounds.top + bounds.height * .72, width: bounds.width * .48, height: bounds.height * .19 }
    const x = Math.max(-45, Math.min(45, ((event.clientX - (area.left + area.width / 2)) / area.width) * 100))
    const y = Math.max(-45, Math.min(45, ((event.clientY - (area.top + area.height / 2)) / area.height) * 100))
    onChange(kind === 'stamp' ? { ...layout, stampXPercent: Math.round(x), stampYPercent: Math.round(y) } : { ...layout, signatureXPercent: Math.round(x), signatureYPercent: Math.round(y) })
  }
  const stampStyle = getPublicationAssetPlacement(layout, 'stamp')
  const signatureStyle = getPublicationAssetPlacement(layout, 'signature')
  const label = documentType === 'report' ? 'Raport' : documentType === 'certificate' ? 'Sertifikat' : documentType === 'award' ? 'Penghargaan' : 'Pengumuman'
  return <div className="mt-3 grid gap-4 rounded-xl border p-3 lg:grid-cols-[minmax(0,1fr)_minmax(220px,.8fr)]">
    <div><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><b className="text-xs">{label} · Pratinjau posisi aset</b><span className="text-[10px] text-slate-500">Tarik gambar untuk menggeser</span></div>
      <div ref={stageRef} className="relative mx-auto aspect-[.72] w-full max-w-[330px] overflow-hidden rounded-md border border-slate-300 bg-white p-4 text-slate-800 shadow-sm">
        <div className="border-b-2 border-double border-slate-700 pb-3 text-center"><div className="text-[7px] font-bold">PEMERINTAH KABUPATEN SEMARANG</div><div className="text-[7px] font-bold">DINAS PENDIDIKAN · KORWIL GETASAN</div><div className="mt-1 text-[10px] font-black">SD NEGERI GETASAN</div><div className="text-[6px]">Identitas dan alamat sekolah</div></div>
        <div className="py-5 text-center"><div className="text-[8px] font-bold uppercase tracking-widest">{label}</div><div className="mt-2 text-sm font-black">DOKUMEN PESERTA DIDIK</div><div className="mx-auto mt-2 h-1 w-12 bg-amber-400"/></div>
        <div className="space-y-2 text-[7px] text-slate-500"><div className="h-2 w-4/5 rounded bg-slate-100"/><div className="h-2 w-full rounded bg-slate-100"/><div className="h-2 w-3/4 rounded bg-slate-100"/><div className="mt-4 h-16 rounded border border-slate-100 bg-slate-50"/></div>
        <div className="absolute bottom-[7%] right-[5%] h-[19%] w-[48%] border-t border-dashed border-slate-400">
          <div className="absolute inset-x-0 top-1 text-center text-[7px] text-slate-500">Tempat, tanggal</div><div className="absolute inset-x-0 bottom-0 text-center text-[7px] font-bold">{signatories[0]?.full_name || 'Nama penandatangan'}</div>
          <div className="absolute inset-0">
            {signatureUrl ? <div className="absolute inset-0 cursor-move touch-none" onPointerDown={e=>{setDragging('signature');e.currentTarget.setPointerCapture(e.pointerId);move('signature',e)}} onPointerMove={e=>{if(dragging==='signature')move('signature',e)}} onPointerUp={()=>setDragging(null)} onPointerCancel={()=>setDragging(null)}><img src={signatureUrl} alt="Pratinjau tanda tangan" style={signatureStyle}/></div> : <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[7px] text-slate-400">Belum ada gambar tanda tangan</span>}
            {stampUrl ? <div className="absolute inset-0 cursor-move touch-none" onPointerDown={e=>{setDragging('stamp');e.currentTarget.setPointerCapture(e.pointerId);move('stamp',e)}} onPointerMove={e=>{if(dragging==='stamp')move('stamp',e)}} onPointerUp={()=>setDragging(null)} onPointerCancel={()=>setDragging(null)}><img src={stampUrl} alt="Pratinjau stempel" style={stampStyle}/></div> : <span className="absolute right-1 top-1 text-[7px] text-slate-400">Belum ada stempel</span>}
          </div>
        </div>
      </div>
    </div>
    <div className="space-y-3"><p className="text-[11px] leading-relaxed text-slate-600">Atur posisi pada contoh kertas dengan menyeret gambar, lalu gunakan penggeser untuk penyesuaian halus. Pengaturan disimpan per jenis dokumen.</p>
      <div className="space-y-2 rounded-lg bg-slate-50 p-3"><b className="text-xs">Stempel</b>
        <label className="block text-[11px]">Geser horizontal · {layout.stampXPercent ?? 0}%<input className="w-full" type="range" min="-45" max="45" value={layout.stampXPercent ?? 0} onChange={e=>onChange({...layout,stampXPercent:Number(e.target.value)})}/></label>
        <label className="block text-[11px]">Geser vertikal · {layout.stampYPercent ?? 0}%<input className="w-full" type="range" min="-45" max="45" value={layout.stampYPercent ?? 0} onChange={e=>onChange({...layout,stampYPercent:Number(e.target.value)})}/></label>
        <label className="block text-[11px]">Ukuran · {layout.stampWidth || 34}%<input className="w-full" type="range" min="18" max="55" value={layout.stampWidth || 34} onChange={e=>onChange({...layout,stampWidth:Number(e.target.value)})}/></label>
      </div>
      <div className="space-y-2 rounded-lg bg-slate-50 p-3"><b className="text-xs">Tanda tangan</b>
        <label className="block text-[11px]">Geser horizontal · {layout.signatureXPercent ?? 0}%<input className="w-full" type="range" min="-45" max="45" value={layout.signatureXPercent ?? 0} onChange={e=>onChange({...layout,signatureXPercent:Number(e.target.value)})}/></label>
        <label className="block text-[11px]">Geser vertikal · {layout.signatureYPercent ?? 0}%<input className="w-full" type="range" min="-45" max="45" value={layout.signatureYPercent ?? 0} onChange={e=>onChange({...layout,signatureYPercent:Number(e.target.value)})}/></label>
        <label className="block text-[11px]">Ukuran · {layout.signatureWidthPercent || 72}%<input className="w-full" type="range" min="30" max="100" value={layout.signatureWidthPercent || 72} onChange={e=>onChange({...layout,signatureWidthPercent:Number(e.target.value)})}/></label>
      </div>
    </div>
  </div>
}
