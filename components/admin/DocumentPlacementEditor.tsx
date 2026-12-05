'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getPublicationAssetPlacement } from '@/lib/publications/layout'

type Asset = { path: string; sourcePath?: string }
type Layout = { stampX?: number; stampY?: number; stampWidth?: number; stampXPercent?: number; stampYPercent?: number; signatureXPercent?: number; signatureYPercent?: number; signatureWidthPercent?: number }
type Signatory = { id: string; full_name: string; position: 'class_teacher' | 'principal'; class_code: string | null }
type Props = { documentType: string; layout: Layout; assets: { stamp?: Asset | null; signatures?: Record<string, Asset> }; signatories: Signatory[]; onChange: (next: Layout) => void }
const slotFor = (person: Signatory) => person.position === 'principal' ? 'principal' : 'class_teacher_' + person.id

export default function DocumentPlacementEditor({ documentType, layout, assets, signatories, onChange }: Props) {
  const db = useMemo(() => createClient(), [])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string[]>([])
  const [includeStamp, setIncludeStamp] = useState(Boolean(assets.stamp?.path))
  const [active, setActive] = useState('')
  const label = documentType === 'report' ? 'Raport' : documentType === 'certificate' ? 'Sertifikat' : documentType === 'award' ? 'Penghargaan' : 'Pengumuman'
  const available = useMemo(() => signatories.filter(person => Boolean(assets.signatures?.[slotFor(person)]?.path)), [signatories, assets.signatures])
  const availableKey = available.map(person => person.id).join('|')

  useEffect(() => {
    let alive = true
    const entries: Array<[string, string]> = [
      ...available.map(person => [slotFor(person), assets.signatures?.[slotFor(person)]?.path || ''] as [string, string]),
      ['__stamp__', assets.stamp?.path || ''],
    ]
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

  useEffect(() => {
    if (active && active !== '__stamp__' && !selected.includes(active)) setActive('')
    if (active === '__stamp__' && !includeStamp) setActive('')
  }, [active, selected, includeStamp])

  const selectedPeople = selected.map(id => signatories.find(person => person.id === id)).filter((person): person is Signatory => Boolean(person))
  const stampTarget = selectedPeople.find(person => person.position === 'principal') || selectedPeople.find(person => person.position === 'class_teacher')
  const updatePosition = (kind: 'stamp' | 'signature', event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = Math.max(-45, Math.min(45, ((event.clientX - bounds.left - bounds.width / 2) / bounds.width) * 100))
    const y = Math.max(-45, Math.min(45, ((event.clientY - bounds.top - bounds.height / 2) / bounds.height) * 100))
    onChange(kind === 'stamp'
      ? { ...layout, stampXPercent: Math.round(x), stampYPercent: Math.round(y) }
      : { ...layout, signatureXPercent: Math.round(x), signatureYPercent: Math.round(y) })
  }
  const toggle = (id: string, checked: boolean) => setSelected(current => checked ? [...current, id] : current.filter(value => value !== id))
  const signatureStyle = getPublicationAssetPlacement(layout, 'signature')
  const stampStyle = getPublicationAssetPlacement(layout, 'stamp')
  const startDrag = (kind: 'stamp' | 'signature', key: string, event: React.PointerEvent<HTMLDivElement>) => {
    setActive(key)
    event.currentTarget.setPointerCapture(event.pointerId)
    updatePosition(kind, event)
  }
  return <div className="mt-3 grid gap-4 rounded-xl border p-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,.8fr)]">
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><b className="text-xs">{label} · Pratinjau penandatangan</b><span className="text-[10px] text-slate-500">Centang penandatangan untuk melihat kombinasinya</span></div>
      <div className="relative mx-auto aspect-[.72] w-full max-w-[390px] overflow-hidden rounded-md border border-slate-300 bg-white p-4 text-slate-800 shadow-sm">
        <div className="border-b-2 border-double border-slate-700 pb-3 text-center"><div className="text-[7px] font-bold">PEMERINTAH KABUPATEN SEMARANG</div><div className="text-[7px] font-bold">DINAS PENDIDIKAN · KORWIL GETASAN</div><div className="mt-1 text-[10px] font-black">SD NEGERI GETASAN</div><div className="text-[6px]">Identitas dan alamat sekolah</div></div>
        <div className="py-5 text-center"><div className="text-[8px] font-bold uppercase tracking-widest">{label}</div><div className="mt-2 text-sm font-black">DOKUMEN PESERTA DIDIK</div><div className="mx-auto mt-2 h-1 w-12 bg-amber-400"/></div>
        <div className="space-y-2 text-[7px] text-slate-500"><div className="h-2 w-4/5 rounded bg-slate-100"/><div className="h-2 w-full rounded bg-slate-100"/><div className="h-2 w-3/4 rounded bg-slate-100"/><div className="mt-4 h-16 rounded border border-slate-100 bg-slate-50"/></div>
        <div className="absolute inset-x-3 bottom-3 flex items-end justify-end gap-2">
          {selectedPeople.map(person => {
            const slot = slotFor(person)
            const isStampTarget = stampTarget?.id === person.id
            return <div key={person.id} className="relative flex h-[78px] min-w-0 flex-1 flex-col items-center justify-end border-t border-dashed border-slate-400 px-1 text-center">
              <span className="absolute top-0 text-[6px] text-slate-500">{person.position === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas ' + (person.class_code || '')}</span>
              <div className="relative h-[52px] w-full">
                {urls[slot] && <div className={`absolute inset-0 touch-none ${active === slot ? 'cursor-move ring-1 ring-indigo-400' : ''}`} style={{pointerEvents:active === slot?'auto':'none'}} onPointerDown={event => startDrag('signature', slot, event)} onPointerMove={event => {if(active===slot&&event.buttons===1)updatePosition('signature',event)}} onPointerUp={event => {if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)}}>
                  <img src={urls[slot]} alt={person.full_name} draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain" style={signatureStyle}/>
                </div>}
                {includeStamp && isStampTarget && urls.__stamp__ && <div className={`absolute inset-0 touch-none ${active === '__stamp__' ? 'cursor-move ring-1 ring-rose-400' : ''}`} style={{pointerEvents:active==='__stamp__'?'auto':'none'}} onPointerDown={event => startDrag('stamp', '__stamp__', event)} onPointerMove={event => {if(active==='__stamp__'&&event.buttons===1)updatePosition('stamp',event)}} onPointerUp={event => {if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)}}>
                  <img src={urls.__stamp__} alt="Stempel sekolah" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain" style={stampStyle}/>
                </div>}
              </div>
              <b className="max-w-full truncate text-[6px]">{person.full_name}</b>
            </div>
          })}
          {!selectedPeople.length && <div className="w-full border-t border-dashed py-5 text-center text-[8px] text-slate-400">Belum ada penandatangan dipilih</div>}
        </div>
      </div>
    </div>
    <div className="space-y-3">
      <div className="rounded-lg bg-slate-50 p-3"><b className="text-xs">Checklist kombinasi pratinjau</b>
        <div className="mt-2 space-y-2">{signatories.map(person => {
          const slot = slotFor(person), hasAsset = Boolean(assets.signatures?.[slot]?.path)
          return <label key={person.id} className="flex items-center gap-2 text-[11px]">
            <input type="checkbox" checked={selected.includes(person.id)} disabled={!hasAsset} onChange={event => toggle(person.id, event.target.checked)}/>
            <span className={hasAsset ? 'text-slate-700' : 'text-slate-400'}>{person.full_name} · {person.position === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas ' + (person.class_code || '')}{!hasAsset ? ' (tanda tangan belum diunggah)' : ''}</span>
          </label>
        })}</div>
        <label className="mt-3 flex items-center gap-2 border-t pt-3 text-[11px] font-semibold"><input type="checkbox" checked={includeStamp} disabled={!assets.stamp?.path} onChange={event => setIncludeStamp(event.target.checked)}/> Sertakan stempel sekolah</label>
        <p className="mt-2 text-[10px] text-slate-500">Coba Guru + Stempel, Kepala Sekolah + Stempel, atau Guru + Kepala Sekolah + Stempel.</p>
      </div>
      <div className="rounded-lg border p-3"><b className="text-xs">Pilih elemen yang akan digeser</b>
        <div className="mt-2 space-y-2">
          {selectedPeople.map(person => {const slot=slotFor(person);return <label key={slot} className="flex items-center gap-2 text-[11px]"><input type="radio" name={`drag-${documentType}`} checked={active===slot} onChange={()=>setActive(slot)}/>{person.full_name} · Tanda tangan</label>})}
          {includeStamp && assets.stamp?.path && <label className="flex items-center gap-2 text-[11px]"><input type="radio" name={`drag-${documentType}`} checked={active==='__stamp__'} onChange={()=>setActive('__stamp__')}/> Stempel sekolah</label>}
        </div>
        <p className="mt-2 text-[10px] text-slate-500">Pilih radio, lalu seret elemen yang aktif pada pratinjau. Posisi dan ukuran disimpan per jenis dokumen.</p>
      </div>
      <div className="space-y-2 rounded-lg bg-slate-50 p-3"><b className="text-xs">Ukuran aset</b>
        <label className="block text-[11px]">Lebar stempel · {layout.stampWidth || 34}%<input className="w-full" type="range" min="18" max="55" value={layout.stampWidth || 34} onChange={event => onChange({...layout,stampWidth:Number(event.target.value)})}/></label>
        <label className="block text-[11px]">Lebar tanda tangan · {layout.signatureWidthPercent || 72}%<input className="w-full" type="range" min="30" max="100" value={layout.signatureWidthPercent || 72} onChange={event => onChange({...layout,signatureWidthPercent:Number(event.target.value)})}/></label>
      </div>
    </div>
  </div>
}
