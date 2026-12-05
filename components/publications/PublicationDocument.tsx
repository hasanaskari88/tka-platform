'use client'

import type { StudentPublicationSnapshot } from '@/lib/publications/types'
import { DOCUMENT_PATTERN_REGISTRY, DOCUMENT_THEME_TOKENS } from '@/components/admin/document-visual-system'

export default function PublicationDocument({ snapshot }: { snapshot: StudentPublicationSnapshot }) {
  const preset=snapshot.visual.preset
  const theme=DOCUMENT_THEME_TOKENS[preset.themeEnabled?preset.theme:'school']||DOCUMENT_THEME_TOKENS.school
  const pattern=DOCUMENT_PATTERN_REGISTRY[preset.pattern]
  const content:any=snapshot.content||{}
  return <article className="publication-paper relative isolate overflow-hidden bg-white p-5 text-slate-900 sm:p-8" style={{['--pub-accent' as any]:theme.accent,['--pub-soft' as any]:theme.accentSoft,['--pub-ink' as any]:theme.ink,['--pub-gold' as any]:theme.gold,['--pub-border' as any]:theme.border,background:preset.themeEnabled?theme.paper:'#fff'}}>
    {preset.patternEnabled&&pattern&&<div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-0" style={{backgroundImage:`url(${pattern.asset})`,backgroundSize:pattern.tile,opacity:preset.patternOpacity/100}}/>}
    {preset.watermark.enabled&&<img src="/logo-sd-getasan.png" alt="" aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-0 max-h-[70%] -translate-x-1/2 -translate-y-1/2 object-contain grayscale" style={{width:`${preset.watermark.size}%`,opacity:preset.watermark.opacity}}/>}
    <div className="relative z-10">
      <header className="grid grid-cols-[56px_minmax(0,1fr)_56px] items-center gap-3 border-b-4 border-double pb-3" style={{borderColor:theme.ink}}>
        <div className="flex justify-center">{preset.leftLogo!=='none'&&<img src={preset.leftLogo} alt="Logo kiri" className="h-14 w-14 object-contain"/>}</div>
        <div className="text-center leading-tight"><p className="text-[9px] font-bold uppercase tracking-wide">Pemerintah Kabupaten Semarang</p><p className="text-[9px] font-bold uppercase">Dinas Pendidikan Kebudayaan Kepemudaan dan Olah Raga</p><p className="text-[9px] font-bold uppercase">Korwil Biddik Kecamatan Getasan</p><h2 className="mt-1 text-sm font-black uppercase sm:text-base">{snapshot.school.name}</h2><p className="mt-1 text-[9px]">{snapshot.school.address}</p></div>
        <div className="flex justify-center">{preset.rightLogo!=='none'&&<img src={preset.rightLogo} alt="Logo kanan" className="h-14 w-14 object-contain"/>}</div>
      </header>
      <div className="py-6 text-center"><p className="text-xs font-bold uppercase tracking-[.18em]" style={{color:theme.accent}}>{snapshot.document_type==='announcement'?'Pemberitahuan resmi sekolah':'Dokumen peserta didik'}</p><h1 className="mt-2 text-xl font-black uppercase sm:text-2xl" style={{color:theme.ink}}>{snapshot.title}</h1><div className="mx-auto mt-2 h-1 w-20 rounded-full" style={{background:theme.gold}}/>{content.number&&<p className="mt-3 text-xs">Nomor: {String(content.number)}</p>}</div>
      {snapshot.document_type==='announcement'?<div className="min-h-40 whitespace-pre-wrap text-sm leading-8 sm:text-base">{String(content.body||'')}</div>:
       snapshot.document_type==='report'?<div className="space-y-4 text-sm"><p>Nama: <b>{snapshot.recipient.full_name}</b> · Kelas: <b>{snapshot.recipient.class_code||'—'}</b></p><table className="w-full border-collapse text-xs"><thead><tr><th className="border p-2 text-left">Paket / Subtes</th><th className="border p-2">Jenis</th><th className="border p-2">Nilai</th><th className="border p-2">Status</th></tr></thead><tbody>{(Array.isArray(content.rows)?content.rows:[]).map((r:any,i:number)=><tr key={i}><td className="border p-2">{String(r.title||'')}<br/>{String(r.subtest||'')}</td><td className="border p-2 text-center">{String(r.activity_type||'')}</td><td className="border p-2 text-center">{String(r.score??'')}</td><td className="border p-2 text-center">{String(r.status||'')}</td></tr>)}</tbody></table><p className="text-right font-bold">Rata-rata: {String(content.average??'—')} / 100</p><div><b>Apresiasi</b><p className="whitespace-pre-wrap">{String(content.appreciation||'')}</p><b>Catatan perkembangan</b><p className="whitespace-pre-wrap">{String(content.note||'')}</p></div></div>:
       snapshot.document_type==='certificate'?<div className="py-6 text-center"><p>Diberikan kepada</p><h2 className="my-5 text-2xl font-black">{snapshot.recipient.full_name}</h2><p>{String(content.exam_title||'Capaian Akademik')} · {String(content.subtest||'')}</p><p className="my-5 text-4xl font-black" style={{color:theme.accent}}>{String(content.score??content.average??'—')} / 100</p><b>{String(content.status||'')}</b></div>:
       <div className="space-y-3 py-5 text-center"><p>Diberikan kepada</p><h2 className="text-2xl font-black">{snapshot.recipient.full_name}</h2><p>Rata-rata nilai</p><p className="text-4xl font-black" style={{color:theme.accent}}>{String(content.display_average??content.average??'—')}</p><p>Peringkat global #{String(content.global_rank??'—')} · kelas #{String(content.class_rank??'—')}</p><p className="whitespace-pre-wrap">{String(content.appreciation||'')}</p><p className="whitespace-pre-wrap">{String(content.note||'')}</p></div>}
      <div className="mt-8 flex justify-end"><div className="min-w-48 text-right text-sm"><p>{snapshot.school.issue_place}, {snapshot.school.issue_date}</p>{snapshot.signatories.map((s,i)=><div key={i} className="mt-4"><p>{s.role}</p><div className="h-12"/><b>{s.full_name}</b>{s.nip&&<p>{s.nip}</p>}</div>)}</div></div>
    </div>
  </article>
}
