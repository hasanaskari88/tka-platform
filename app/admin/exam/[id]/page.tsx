'use client'

import { useEffect, useState, Suspense } from 'react'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { mutateAdminQuestions } from '@/lib/admin-questions-client'
import Navbar from '@/components/Navbar'
import MathRenderer from '@/components/MathRenderer'
import RichTextEditor from '@/components/editor/RichTextEditor'
import BulkUploadModal from '@/components/BulkUploadModal'
import Link from 'next/link'

const DEFAULT_KEYS = ['A', 'B', 'C', 'D']

// Helper Normalisasi Opsi PG/PG Kompleks (Selalu 4 Opsi A, B, C, D)
function getNormalizedOptions(rawOptions: any) {
  const optsArray = Array.isArray(rawOptions) ? rawOptions : []
  return DEFAULT_KEYS.map((key, index) => {
    const found =
      optsArray.find((o: any) => typeof o === 'object' && o?.key === key) ||
      optsArray[index]

    if (typeof found === 'string' || typeof found === 'number') {
      return { key, text: String(found), image_url: '' }
    } else if (found && typeof found === 'object') {
      return {
        key: found.key || key,
        text: found.text !== undefined && found.text !== null ? String(found.text) : '',
        image_url: found.image_url ? String(found.image_url) : '',
      }
    }
    return { key, text: '', image_url: '' }
  })
}

// Helper Normalisasi Pernyataan Matriks
function getNormalizedStatements(rawOptions: any, correctAnswers: any) {
  const stArray = Array.isArray(rawOptions) ? rawOptions : []
  if (stArray.length === 0) {
    return [
      { id: '1', text: 'Pernyataan 1', image_url: '', correct_val: 'Benar' },
      { id: '2', text: 'Pernyataan 2', image_url: '', correct_val: 'Salah' },
    ]
  }
  return stArray.map((st: any, idx: number) => {
    const stId = String(st.id || idx + 1)
    let cVal = 'Benar'
    if (correctAnswers && typeof correctAnswers === 'object' && correctAnswers[stId]) {
      cVal = String(correctAnswers[stId])
    } else if (st.correct_val) {
      cVal = String(st.correct_val)
    }
    return {
      id: stId,
      text: typeof st === 'string' ? st : String(st.text || ''),
      image_url: st.image_url ? String(st.image_url) : '',
      correct_val: cVal,
    }
  })
}

function hasRichContent(value: string) {
  const html = String(value || '')
  const text = html
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .trim()

  return text.length > 0 || /<img\b/i.test(html) || /data-type=["'](?:inline|block)-math["']/i.test(html)
}

type DocxSettings = {
  schoolName: string
  schoolAddress: string
  title: string
  instructions: string
  orientation: string
  includeAnswerKey: boolean
  includeExplanations: boolean
  logoSizeMm: number
  headerFontSize: number
  identityFontSize: number
  questionFontSize: number
  lineHeight: number
  questionSpacingMm: number
  columnGapMm: number
  twoColumns: boolean
  className: string
  phase: string
}
type DocxQuestion = { id: string; question_text?: string | null; image_url?: string | null; options?: any; question_type?: string | null; correct_option?: string | null; correct_answer?: string | null; correct_answers?: any; explanation?: string | null }
const docxEncoder = new TextEncoder()
function docxEsc(v: unknown) { return String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;') }
function docxMath(v: string) { return v.replace(/\$\$?|\\\(|\\\)|\\\[|\\\]/g,'').replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,'($1)/($2)').replace(/\\sqrt\s*\{([^{}]*)\}/g,'√($1)').replace(/\\times\b/g,'×').replace(/\\cdot\b/g,'·').replace(/\\div\b/g,'÷').replace(/\\pi\b/g,'π').replace(/\\leq?\b/g,'≤').replace(/\\geq?\b/g,'≥').replace(/\\neq\b/g,'≠').replace(/\\pm\b/g,'±').replace(/\^\{([^{}]*)\}/g,'^$1').replace(/_\{([^{}]*)\}/g,'_$1').replace(/\\text\s*\{([^{}]*)\}/g,'$1').replace(/[{}]/g,'') }
function docxCrc(bytes: Uint8Array) { let c=0xffffffff; for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0)} return (c^0xffffffff)>>>0 }
function docxZip(entries: {name:string;data:Uint8Array}[]) {
 const u16=(n:number)=>new Uint8Array([n&255,n>>>8&255]),u32=(n:number)=>new Uint8Array([n&255,n>>>8&255,n>>>16&255,n>>>24&255])
 const join=(parts:Uint8Array[])=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length}return out}
 const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0
 for(const e of entries){const name=docxEncoder.encode(e.name),data=e.data,crc=docxCrc(data);const file=join([u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data]);local.push(file);central.push(join([u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]));offset+=file.length}
 const dir=join(central),end=join([u32(0x06054b50),u16(0),u16(0),u16(entries.length),u16(entries.length),u32(dir.length),u32(offset),u16(0)]);return join([...local,dir,end])
}
function docxP(value:string,bold=false,center=false,size=22){return '<w:p><w:pPr>'+(center?'<w:jc w:val="center"/>':'')+'<w:spacing w:before="0" w:after="100" w:line="276" w:lineRule="auto"/></w:pPr><w:r><w:rPr>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Georgia"/></w:rPr><w:t xml:space="preserve">'+docxEsc(value)+'</w:t></w:r></w:p>'}
function getGoogleDriveImageProxyUrl(src: string) {
 if (!src) return src
 // HTML yang disimpan dari editor terkadang masih membawa entity &amp; dari clipboard Word.
 const normalizedSrc = String(src).trim().replace(/&amp;/gi, '&').replace(/&#0*38;/gi, '&')
 try {
  const url = new URL(normalizedSrc, window.location.origin)
  const host = url.hostname.toLowerCase()

  // Gambar hasil salin dari artikel Waterpedia perlu diambil melalui server
  // agar ekspor DOCX tidak terkena pembatasan CORS browser.
  if (host === 'waterpedia.co.id' || host === 'www.waterpedia.co.id') {
   return '/api/external-image?url=' + encodeURIComponent(url.toString())
  }

  if (host !== 'drive.google.com' && host !== 'www.drive.google.com') return normalizedSrc

  // Mendukung URL thumbnail (hasil import Word), /file/d/, dan /uc?id=.
  let fileId = url.searchParams.get('id')
  if (!fileId) {
   const match = url.pathname.match(/\/(?:file\/d|thumbnail|uc)\/([a-zA-Z0-9_-]+)/)
   fileId = match?.[1] || null
  }
  if (!fileId || !/^[a-zA-Z0-9_-]{10,200}$/.test(fileId)) return normalizedSrc

  return '/api/google-drive/image?id=' + encodeURIComponent(fileId)
 } catch {
  return normalizedSrc
 }
}
function rewriteGoogleDriveImageUrls(html: string) {
 return String(html || '').replace(/(<img\b[^>]*\bsrc\s*=\s*)(["'])(.*?)\2/gi,(_match,prefix,quote,src)=>prefix+quote+getGoogleDriveImageProxyUrl(src)+quote)
}
function getGoogleDriveImageDisplayUrl(src: string) {
 if (!src) return src
 const normalizedSrc = String(src).trim().replace(/&amp;/gi, '&').replace(/&#0*38;/gi, '&')
 try {
  const url = new URL(normalizedSrc, window.location.origin)
  const host = url.hostname.toLowerCase()
  if (host !== 'drive.google.com' && host !== 'www.drive.google.com') return normalizedSrc
  let fileId = url.searchParams.get('id')
  if (!fileId) {
   const match = url.pathname.match(/\/(?:file\/d|thumbnail|uc)\/([a-zA-Z0-9_-]+)/)
   fileId = match?.[1] || null
  }
  if (!fileId || !/^[a-zA-Z0-9_-]{10,200}$/.test(fileId)) return normalizedSrc
  // URL publik dimuat langsung oleh browser, tanpa proxy OAuth admin.
  return 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(fileId)
 } catch {
  return normalizedSrc
 }
}
function rewriteGoogleDriveImageUrlsForDisplay(html: string) {
 return String(html || '').replace(/(<img\b[^>]*\bsrc\s*=\s*)(["'])(.*?)\2/gi,(_match,prefix,quote,src)=>prefix+quote+getGoogleDriveImageDisplayUrl(src)+quote)
}

async function exportQuestionPaperDocx(settings:DocxSettings,questions:DocxQuestion[],examTitle:string,subtest:string,duration:number|null) {
 const media:{name:string;data:Uint8Array}[]=[],rels:string[]=[],types=new Set<string>()
 let imageNo=0,drawNo=0
 const questionSize=Math.max(14,Math.round((settings.questionFontSize||10)*2))
 const headerSize=Math.max(12,Math.round((settings.headerFontSize||9)*2))
 const identitySize=Math.max(12,Math.round((settings.identityFontSize||8)*2))

 // Semua gambar dinormalisasi menjadi PNG agar WebP dan format lain yang didukung browser
 // tetap dapat disematkan dengan konsisten oleh Microsoft Word.
 const loadPng = async (src:string,alt:string) => {
  if (!src) throw new Error('sumber gambar kosong')
  let response:Response
  const imageRequestUrl = getGoogleDriveImageProxyUrl(src)
  try {
   response=await fetch(imageRequestUrl,{
    method:'GET',
    credentials:'same-origin',
    cache:'no-store',
    headers:{Accept:'image/png,image/jpeg,image/webp,image/gif,image/bmp,*/*;q=0.8'},
   })
  } catch (error:any) {
   // Sertakan alamat proxy internal agar kegagalan jaringan mudah dilacak,
   // tanpa membocorkan URL sumber lengkap atau parameter rahasia.
   const safePath = (() => { try { return new URL(imageRequestUrl, window.location.origin).pathname } catch { return 'alamat gambar tidak valid' } })()
   throw new Error('tidak dapat mengambil file melalui '+safePath+' ('+(error?.message||'koneksi/CORS')+')')
  }
  if (!response.ok) {
   let detail=''
   try { const data=await response.clone().json(); detail=data?.error||'' } catch {}
   throw new Error('server mengembalikan HTTP '+response.status+(detail?' — '+detail:''))
  }
  const sourceBlob=await response.blob()
  if (!sourceBlob.size) throw new Error('file gambar kosong')
  let bitmap:ImageBitmap|undefined
  let objectUrl=''
  try {
   if (typeof createImageBitmap==='function') bitmap=await createImageBitmap(sourceBlob)
   else {
    objectUrl=URL.createObjectURL(sourceBlob)
    const image=new Image()
    image.src=objectUrl
    await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error('browser tidak dapat membaca format gambar'));})
    const canvas=document.createElement('canvas')
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new Error('canvas gambar tidak tersedia')
    ctx.drawImage(image,0,0)
    const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('konversi PNG gagal')),'image/png'))
    return {blob:png,width:canvas.width,height:canvas.height}
   }
   const canvas=document.createElement('canvas')
   canvas.width=bitmap.width;canvas.height=bitmap.height
   const ctx=canvas.getContext('2d')
   if(!ctx)throw new Error('canvas gambar tidak tersedia')
   ctx.drawImage(bitmap,0,0)
   const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('konversi PNG gagal')),'image/png'))
   return {blob:png,width:canvas.width,height:canvas.height}
  } catch(error:any) {
   throw new Error((error?.message||'format gambar tidak dapat dibaca')+' ['+alt+']')
  } finally {
   bitmap?.close()
   if(objectUrl)URL.revokeObjectURL(objectUrl)
  }
 }

 const addImage=async(src:string,alt:string,maxWidthMm=70,maxHeightMm=45)=>{
  let loaded:{blob:Blob;width:number;height:number}
  try { loaded=await loadPng(src,alt) }
  catch(error:any) { throw new Error('Gambar "'+alt+'" gagal disematkan: '+(error?.message||'penyebab tidak diketahui')) }
  const name='image'+(++imageNo)+'.png',rid='rId'+(imageNo+1)
  const bytes=new Uint8Array(await loaded.blob.arrayBuffer())
  media.push({name:'word/media/'+name,data:bytes})
  rels.push('<Relationship Id="'+rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/'+name+'"/>')
  types.add('<Default Extension="png" ContentType="image/png"/>')
  const scale=Math.min(maxWidthMm/loaded.width,maxHeightMm/loaded.height)
  const w=Math.max(1,Math.round(loaded.width*scale*36000)),h=Math.max(1,Math.round(loaded.height*scale*36000))
  const id=++drawNo
  return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+w+'" cy="'+h+'"/><wp:docPr id="'+id+'" name="'+docxEsc(alt)+'"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
 }

 const rich=async(html:string)=>{
  if(!html)return ''
  const root=document.createElement('div')
  root.innerHTML=rewriteGoogleDriveImageUrls(html)
  const out:string[]=[]
  const inline=async(node:Node):Promise<string>=>{
   if(node.nodeType===Node.TEXT_NODE){
    const text=docxMath(node.textContent||'')
    if(!text)return ''
    const rtl=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(text)
    return '<w:r><w:rPr><w:sz w:val="'+questionSize+'"/><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Georgia"/>'+(rtl?'<w:rtl/>':'')+'</w:rPr><w:t xml:space="preserve">'+docxEsc(text)+'</w:t></w:r>'
   }
   if(!(node instanceof HTMLElement))return ''
   const tag=node.tagName.toLowerCase()
   if(tag==='br')return '<w:r><w:br/></w:r>'
   if(tag==='img')return addImage(node.getAttribute('src')||'',node.getAttribute('alt')||'gambar')
   if(node.classList.contains('katex-mathml'))return ''
   const inner=(await Promise.all(Array.from(node.childNodes).map(inline))).join('')
   if(tag==='strong'||tag==='b')return inner.replace(/<w:rPr>/g,'<w:rPr><w:b/>')
   if(tag==='em'||tag==='i')return inner.replace(/<w:rPr>/g,'<w:rPr><w:i/>')
   if(tag==='u')return inner.replace(/<w:rPr>/g,'<w:rPr><w:u w:val="single"/>')
   return inner
  }
  for(const node of Array.from(root.childNodes)){
   if(node instanceof HTMLElement&&node.tagName.toLowerCase()==='table'){
    const rows:string[]=[]
    for(const tr of Array.from(node.querySelectorAll('tr'))){
     const cells:string[]=[]
     for(const cell of Array.from(tr.children)){
      const runs=(await Promise.all(Array.from(cell.childNodes).map(inline))).join('')
      cells.push('<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>'+runs+'</w:p></w:tc>')
     }
     rows.push('<w:tr>'+cells.join('')+'</w:tr>')
    }
    out.push('<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>'+rows.join('')+'</w:tbl>')
   } else {
    const runs=await inline(node)
    if(runs)out.push('<w:p><w:pPr><w:spacing w:after="'+Math.round((settings.questionSpacingMm||3)*56.7)+'"/></w:pPr>'+runs+'</w:p>')
   }
  }
  return out.join('')
 }

 const logoRun=await addImage('/logo-sd-getasan.png','Logo SD Negeri Getasan',settings.logoSizeMm||14,settings.logoSizeMm||14)
 const logoCell='<w:tc><w:tcPr><w:tcW w:w="1300" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+logoRun+'</w:p></w:tc>'
 const schoolLines=[
  'PEMERINTAH KABUPATEN SEMARANG',
  'DINAS PENDIDIKAN, KEBUDAYAAN, KEPEMUDAAN DAN OLAHRAGA',
  settings.schoolName||'SD NEGERI GETASAN',
  settings.schoolAddress||'Jl. P. Diponegoro Km 6, Getasan, Kab. Semarang (50774) | Email: sdnegerigetasan@gmail.com'
 ]
 const schoolCell='<w:tc><w:tcPr><w:tcW w:w="8060" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'+schoolLines.map((line,index)=>docxP(line,index<3,true,index===2?headerSize+2:index===3?Math.max(12,headerSize-2):headerSize)).join('')+'</w:tc>'
 const schoolHeader='<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="1300"/><w:gridCol w:w="8060"/></w:tblGrid><w:tr>'+logoCell+schoolCell+'</w:tr></w:tbl><w:p><w:pPr><w:pBdr><w:bottom w:val="double" w:sz="12" w:space="5" w:color="111827"/></w:pBdr><w:spacing w:after="120"/></w:pPr><w:r><w:t></w:t></w:r></w:p>'

 const infoCell=(value:string)=>'<w:tc><w:tcPr><w:tcW w:w="3120" w:type="dxa"/><w:tcMar><w:top w:w="55" w:type="dxa"/><w:bottom w:w="55" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tcMar></w:tcPr>'+docxP(value,false,false,identitySize)+'</w:tc>'
 const classPhase=[settings.className,settings.phase].filter(Boolean).join(' / ')
 const identityTable='<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3120"/><w:gridCol w:w="3120"/><w:gridCol w:w="3120"/></w:tblGrid><w:tr>'+infoCell('MATA PELAJARAN: '+(subtest||'MATEMATIKA'))+infoCell('NAMA UJIAN: '+(examTitle||''))+infoCell('ALOKASI WAKTU: '+(duration||'—')+' Menit')+'</w:tr><w:tr>'+infoCell('JUMLAH SOAL: '+questions.length+' Butir')+infoCell('NAMA: ........................................')+infoCell('KELAS/FASE: '+(classPhase||'........................'))+'</w:tr></w:tbl>'
 const instructionTable='<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:color="9CA3AF"/><w:left w:val="single" w:sz="6" w:color="9CA3AF"/><w:bottom w:val="single" w:sz="6" w:color="9CA3AF"/><w:right w:val="single" w:sz="6" w:color="9CA3AF"/></w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/></w:tcPr>'+docxP('PETUNJUK: '+(settings.instructions||'Bacalah setiap soal dengan teliti.'),false,false,identitySize)+'</w:tc></w:tr></w:tbl>'

 const body:string[]=[schoolHeader,docxP(settings.title||examTitle||'Naskah Soal',true,true,headerSize+2),docxP((subtest||'Mata Pelajaran')+' · '+questions.length+' Soal · Waktu '+(duration||'—')+' menit',false,true,identitySize),identityTable,instructionTable]
 for(let i=0;i<questions.length;i++){
  const q=questions[i],type=q.question_type||'multiple_choice',options=Array.isArray(q.options)?q.options:[]
  body.push(docxP((i+1)+'.',true,false,questionSize))
  body.push(await rich(q.question_text||''))
  if(q.image_url)body.push('<w:p>'+await addImage(q.image_url,'ilustrasi soal')+'</w:p>')
  if(type==='true_false_matrix'){
   const rows:string[]=[]
   for(const [index,opt] of options.entries()){
    const key=String(opt.key??opt.id??index+1),label=await rich(opt.text||''),image=opt.image_url?'<w:p>'+await addImage(opt.image_url,'gambar pernyataan '+key)+'</w:p>':''
    rows.push('<w:tr><w:tc><w:tcPr><w:tcW w:w="7000" w:type="dxa"/></w:tcPr>'+label+image+'</w:tc><w:tc>'+docxP('Benar')+'</w:tc><w:tc>'+docxP('Salah')+'</w:tc></w:tr>')
   }
   body.push('<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>'+rows.join('')+'</w:tbl>')
  } else if(options.length){
   for(const [index,opt] of options.entries()){
    const key=String(opt.key??String.fromCharCode(65+index)),value=typeof opt==='string'?opt:opt.text||opt.title||''
    body.push(docxP(key+'. ',true,false,questionSize)+await rich(value))
    if(typeof opt==='object'&&opt.image_url)body.push('<w:p>'+await addImage(opt.image_url,'gambar pilihan '+key)+'</w:p>')
   }
  } else if(type==='essay'){
   body.push(docxP('................................................................................................................'))
   body.push(docxP('................................................................................................................'))
   body.push(docxP('................................................................................................................'))
  }
  if(settings.includeAnswerKey){
   const answers=q.correct_answers,key=type==='true_false_matrix'&&answers&&typeof answers==='object'?Object.entries(answers).map(([k,v])=>k+': '+String(v)).join('; '):Array.isArray(answers)?answers.join(', '):String(q.correct_answer||q.correct_option||'')
   body.push(docxP('Kunci: '+(key||'Belum diisi'),true,false,18))
   if(settings.includeExplanations&&q.explanation){body.push(docxP('Pembahasan:',true,false,18));body.push(await rich(q.explanation))}
  }
  body.push(docxP(''))
 }
 body.push('<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="9CA3AF"/></w:pBdr><w:spacing w:before="240" w:after="0"/></w:pPr><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="6B7280"/><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/></w:rPr><w:t xml:space="preserve">'+docxEsc((settings.schoolName||'')+' · '+(examTitle||''))+'</w:t></w:r></w:p>')
 const pw=settings.orientation==='landscape'?16838:11906,ph=settings.orientation==='landscape'?11906:16838
 const doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body.join('')+'<w:sectPr><w:pgSz w:w="'+pw+'" w:h="'+ph+'"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="500" w:footer="500"/></w:sectPr></w:body></w:document>'
 const ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Array.from(types).join('')+'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
 const root='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
 const dr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+rels.join('')+'</Relationships>'
 const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="'+questionSize+'"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>'
 const entries=[{name:'[Content_Types].xml',data:docxEncoder.encode(ct)},{name:'_rels/.rels',data:docxEncoder.encode(root)},{name:'word/document.xml',data:docxEncoder.encode(doc)},{name:'word/styles.xml',data:docxEncoder.encode(styles)},{name:'word/_rels/document.xml.rels',data:docxEncoder.encode(dr)},...media]
 const blob=new Blob([docxZip(entries).buffer as ArrayBuffer],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),base=(settings.title||examTitle||'Naskah-Soal').replace(/[\\/:*?"<>|]+/g,'-').trim()||'Naskah-Soal',url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download=base+'.docx';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}


function QuestionManagerContent() {
  const params = useParams()
  const examId = params?.id as string

  const [exam, setExam] = useState<any>(null)
  const [questions, setQuestions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Mode Navigasi Tab: 'form' (Input/Edit) atau 'list' (Daftar Soal)
  const [activeTab, setActiveTab] = useState<'form' | 'list'>('list')

  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false)
  const [inlineQuickEditId, setInlineQuickEditId] = useState<string | null>(null)
  const [quickEditQuestion, setQuickEditQuestion] = useState<any>(null)
  const [quickEditData, setQuickEditData] = useState<any>(null)
  const [quickEditSaving, setQuickEditSaving] = useState(false)
  const [quickEditUploading, setQuickEditUploading] = useState<string | null>(null)
  const [isBankImportModalOpen, setIsBankImportModalOpen] = useState(false)
  const [importSourceExams, setImportSourceExams] = useState<any[]>([])
  const [selectedImportExamId, setSelectedImportExamId] = useState('')
  const [importCandidateQuestions, setImportCandidateQuestions] = useState<any[]>([])
  const [selectedImportQuestionIds, setSelectedImportQuestionIds] = useState<string[]>([])
  const [importSearchTerm, setImportSearchTerm] = useState('')
  const [loadingImportSources, setLoadingImportSources] = useState(false)
  const [loadingImportQuestions, setLoadingImportQuestions] = useState(false)
  const [importingSelectedQuestions, setImportingSelectedQuestions] = useState(false)
  const [isDocxExporting, setIsDocxExporting] = useState(false)
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)

  // Checklist Seleksi Massal & Sorting/Filter
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<string>('manual')
  const [filterType, setFilterType] = useState<string>('ALL')
  const [orderSavingId, setOrderSavingId] = useState<string | null>(null)
  const [questionTypeOrder, setQuestionTypeOrder] = useState<string[]>([
    'multiple_choice', 'complex_multiple_choice', 'true_false_matrix', 'essay',
  ])

  // State Form Soal
  const [questionType, setQuestionType] = useState<
    'multiple_choice' | 'complex_multiple_choice' | 'true_false_matrix' | 'essay'
  >('multiple_choice')
  const [questionText, setQuestionText] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [maxScore, setMaxScore] = useState(1.0)
  const [explanation, setExplanation] = useState('')

  // State Opsi PG & PG Kompleks
  const [options, setOptions] = useState([
    { key: 'A', text: '', image_url: '' },
    { key: 'B', text: '', image_url: '' },
    { key: 'C', text: '', image_url: '' },
    { key: 'D', text: '', image_url: '' },
  ])

  // State Kunci Jawaban
  const [correctSingleOption, setCorrectSingleOption] = useState('A')
  const [correctComplexOptions, setCorrectComplexOptions] = useState<string[]>([])

  // State Matriks Benar-Salah
  const [statements, setStatements] = useState([
    { id: '1', text: 'Pernyataan 1', image_url: '', correct_val: 'Benar' },
    { id: '2', text: 'Pernyataan 2', image_url: '', correct_val: 'Salah' },
  ])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  // Pengaturan dan pratinjau dokumen cetak.
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [printSettings, setPrintSettings] = useState({
    className: '',
    phase: '',
    twoColumns: true,
    includeAnswerKey: true,
    includeExplanations: true,
    logoSizeMm: 14,
    headerFontSize: 9,
    identityFontSize: 8,
    questionFontSize: 10,
    lineHeight: 1,
    questionSpacingMm: 3,
    columnGapMm: 5,
  })

  const loadData = async () => {
    if (!examId) return
    const supabase = createClient()

    const { data: examData } = await supabase
      .from('exams')
      .select('*')
      .eq('id', examId)
      .single()

    const questionResponse = await fetch(`/api/admin/exam/questions?examId=${encodeURIComponent(examId)}`, {
      method: 'GET',
      cache: 'no-store',
    })
    const questionPayload = await questionResponse.json().catch(() => null)
    if (!questionResponse.ok) {
      console.error('[Admin exam] Gagal memuat soal:', questionPayload?.error)
      setLoading(false)
      return
    }
    const questionData: any[] = Array.isArray(questionPayload?.questions) ? questionPayload.questions : []
    questionData.sort((a, b) => {
      const orderA = Number(a.sort_order ?? Number.MAX_SAFE_INTEGER)
      const orderB = Number(b.sort_order ?? Number.MAX_SAFE_INTEGER)
      return orderA - orderB || String(a.created_at || '').localeCompare(String(b.created_at || ''))
    })

    if (examData) setExam(examData)
    setQuestions(questionData)

    const { data: typeOrderData, error: typeOrderError } = await supabase.rpc('get_cbt_question_type_order')
    if (!typeOrderError && Array.isArray(typeOrderData)) {
      setQuestionTypeOrder(typeOrderData.map((item: any) => String(item.question_type)))
    } else if (typeOrderError) {
      console.error('Gagal memuat urutan jenis soal global:', typeOrderError)
    }

    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [examId])

  // 1. 📊 FUNGSI EXPORT KE EXCEL (.XLSX) — mengikuti 16 kolom template impor
  const handleExportExcel = async () => {
    if (questions.length === 0) {
      alert('Belum ada soal untuk diekspor!')
      return
    }

    try {
      const XLSX = await import('xlsx')
      const headers = [
        'question_type', 'question_text', 'image_url', 'indicator',
        'cognitive_level', 'max_score', 'option_A', 'option_B',
        'option_C', 'option_D', 'correct_option', 'statement_1',
        'statement_1_key', 'statement_2', 'statement_2_key', 'explanation',
      ]

      const excelRows = questions.map((q) => {
        const type = String(q.question_type || 'multiple_choice').toLowerCase()
        const options = Array.isArray(q.options) ? q.options : []
        const row: Record<string, any> = {
          question_type: type,
          question_text: q.question_text || '',
          image_url: q.image_url || '',
          indicator: q.indicator || '',
          cognitive_level: q.cognitive_level || 'MOTS',
          max_score: q.max_score ?? 1,
          option_A: '',
          option_B: '',
          option_C: '',
          option_D: '',
          correct_option: '',
          statement_1: '',
          statement_1_key: '',
          statement_2: '',
          statement_2_key: '',
          explanation: q.explanation || '',
        }

        if (type === 'true_false_matrix') {
          const matrixAnswers = q.correct_answers && typeof q.correct_answers === 'object'
            ? q.correct_answers
            : {}
          options.slice(0, 2).forEach((option: any, index: number) => {
            const statementId = String(option.id ?? index + 1)
            row[`statement_${index + 1}`] = option.text || ''
            row[`statement_${index + 1}_key`] =
              matrixAnswers[statementId] ?? matrixAnswers[String(index + 1)] ?? ''
          })
          row.correct_option = 'MATRIX'
        } else {
          options.forEach((option: any, index: number) => {
            const key = String(option.key || String.fromCharCode(65 + index)).toUpperCase()
            if (['A', 'B', 'C', 'D'].includes(key)) {
              row[`option_${key}`] = option.text || ''
            }
          })

          if (type === 'essay') {
            row.correct_option = 'ESSAY'
          } else if (Array.isArray(q.correct_answers) && q.correct_answers.length > 0) {
            row.correct_option = q.correct_answers.join(',')
          } else if (q.correct_option !== undefined && q.correct_option !== null) {
            row.correct_option = typeof q.correct_option === 'object'
              ? JSON.stringify(q.correct_option)
              : String(q.correct_option)
          }
        }

        return row
      })

      const worksheet = XLSX.utils.json_to_sheet(excelRows, { header: headers })
      worksheet['!cols'] = [
        { wch: 22 }, { wch: 45 }, { wch: 30 }, { wch: 35 },
        { wch: 15 }, { wch: 10 }, { wch: 18 }, { wch: 18 },
        { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 40 },
        { wch: 15 }, { wch: 40 }, { wch: 15 }, { wch: 45 },
      ]

      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Soal TKA')
      const fileName = `Soal_${(exam?.title || 'Ujian').replace(/\s+/g, '_')}.xlsx`
      XLSX.writeFile(workbook, fileName)
    } catch (err) {
      console.error('Gagal mengekspor soal ke Excel:', err)
      alert('Gagal mengekspor ke Excel. Silakan coba lagi.')
    }
  }
  // 2. 🖨️ FUNGSI EXPORT / CETAK PDF (A4 2 KOLOM)
  const handleExportPDF = () => {
    if (questions.length === 0) {
      alert('Belum ada soal untuk dicetak!')
      return
    }
    setShowPrintPreview(true)
  }

  const handlePrintNow = async () => {
    const printDocument = document.querySelector('.print-document')
    const images = Array.from(printDocument?.querySelectorAll('img') || [])
    await Promise.all(images.map((image) => image.decode().catch(() => undefined)))
    window.print()
  }

  // HANDLER CHECKLIST & BATCH SELECTION
  const handleToggleSelectAll = (targetQuestions: any[]) => {
    if (selectedIds.length === targetQuestions.length && targetQuestions.length > 0) {
      setSelectedIds([])
    } else {
      setSelectedIds(targetQuestions.map((q) => q.id))
    }
  }

  const handleToggleSelectOne = (qId: string) => {
    if (selectedIds.includes(qId)) {
      setSelectedIds(selectedIds.filter((id) => id !== qId))
    } else {
      setSelectedIds([...selectedIds, qId])
    }
  }

  // HANDLER HAPUS TERPILIH & HAPUS SEMUA
  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return
    const confirmDelete = confirm(
      `Apakah Anda yakin ingin menghapus ${selectedIds.length} soal yang dipilih?\n\n⚠️ Soal yang dihapus tidak dapat dikembalikan!`
    )
    if (!confirmDelete) return

    try {
      await mutateAdminQuestions({ action: 'delete', examId, questionIds: selectedIds })
    } catch (error: any) {
      alert(`Gagal menghapus soal terpilih: ${error.message}`)
      return
    }
    {
      alert(`✅ Berhasil menghapus ${selectedIds.length} soal terpilih!`)
      setSelectedIds([])
      loadData()
    }
  }

  const handleDeleteAllQuestions = async () => {
    if (questions.length === 0) return
    const confirmDelete = confirm(
      `⚠️ PERINGATAN BATCH DELETE!\n\nApakah Anda yakin ingin MENGHAPUS SEMUA (${questions.length}) soal pada ujian ini?\n\nTindakan ini bersifat permanen!`
    )
    if (!confirmDelete) return

    try {
      await mutateAdminQuestions({ action: 'delete', examId, deleteExam: true })
    } catch (error: any) {
      alert(`Gagal menghapus seluruh soal: ${error.message}`)
      return
    }
    {
      alert(`🗑️ Seluruh soal pada ujian ini berhasil dihapus!`)
      setSelectedIds([])
      loadData()
    }
  }

  const handleMoveQuestion = async (questionId: string, direction: 'up' | 'down') => {
    if (sortBy !== 'manual' || orderSavingId) return

    setOrderSavingId(questionId)
    try {
      const { error } = await createClient().rpc('move_question_order', {
        p_exam_id: examId,
        p_question_id: questionId,
        p_direction: direction,
      })

      if (error) alert(`Gagal mengubah urutan soal: ${error.message}`)
      else await loadData()
    } finally {
      setOrderSavingId(null)
    }
  }

  // LOGIKA FILTERING & SORTING DAFTAR SOAL
  const filteredAndSortedQuestions = [...questions]
    .filter((q) => {
      if (filterType === 'ALL') return true
      const qType = q.question_type || 'multiple_choice'
      return qType === filterType
    })
    .sort((a, b) => {
      if (sortBy === 'manual') {
        const typeA = a.question_type || 'multiple_choice'
        const typeB = b.question_type || 'multiple_choice'
        const typeIndexA = questionTypeOrder.indexOf(typeA)
        const typeIndexB = questionTypeOrder.indexOf(typeB)
        const rankA = typeIndexA < 0 ? Number.MAX_SAFE_INTEGER : typeIndexA
        const rankB = typeIndexB < 0 ? Number.MAX_SAFE_INTEGER : typeIndexB
        if (rankA !== rankB) return rankA - rankB

        const scoreA = Number(a.max_score ?? 1)
        const scoreB = Number(b.max_score ?? 1)
        if (scoreA !== scoreB) return scoreA - scoreB

        const orderA = Number(a.sort_order) || Number.MAX_SAFE_INTEGER
        const orderB = Number(b.sort_order) || Number.MAX_SAFE_INTEGER
        return orderA - orderB || new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      }
      if (sortBy === 'created_asc') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      }
      if (sortBy === 'created_desc') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
      if (sortBy === 'score_desc') {
        return (Number(b.max_score) || 1) - (Number(a.max_score) || 1)
      }
      if (sortBy === 'score_asc') {
        return (Number(a.max_score) || 1) - (Number(b.max_score) || 1)
      }
      if (sortBy === 'type') {
        return (a.question_type || '').localeCompare(b.question_type || '')
      }
      return 0
    })

  const handleOptionChange = (
    idx: number,
    field: 'text' | 'image_url',
    value: string
  ) => {
    const updated = [...options]
    updated[idx][field] = value || ''
    setOptions(updated)
  }

  const handleComplexToggle = (key: string) => {
    if (correctComplexOptions.includes(key)) {
      setCorrectComplexOptions(correctComplexOptions.filter((k) => k !== key))
    } else {
      setCorrectComplexOptions([...correctComplexOptions, key])
    }
  }

  const handleStatementChange = (
    idx: number,
    field: 'text' | 'correct_val' | 'image_url',
    val: string
  ) => {
    const updated = [...statements]
    updated[idx][field] = val || ''
    setStatements(updated)
  }

  const addStatement = () => {
    const newId = String(Date.now())
    setStatements([
      ...statements,
      {
        id: newId,
        text: `Pernyataan ${statements.length + 1}`,
        image_url: '',
        correct_val: 'Benar',
      },
    ])
  }

  const removeStatement = (idx: number) => {
    if (statements.length <= 1) {
      alert('Minimal harus ada 1 pernyataan!')
      return
    }
    setStatements(statements.filter((_, i) => i !== idx))
  }

  const resetForm = () => {
    setEditingQuestionId(null)
    setQuestionType('multiple_choice')
    setQuestionText('')
    setImageUrl('')
    setMaxScore(1.0)
    setExplanation('')
    setOptions([
      { key: 'A', text: '', image_url: '' },
      { key: 'B', text: '', image_url: '' },
      { key: 'C', text: '', image_url: '' },
      { key: 'D', text: '', image_url: '' },
    ])
    setCorrectSingleOption('A')
    setCorrectComplexOptions([])
    setStatements([
      { id: '1', text: 'Pernyataan 1', image_url: '', correct_val: 'Benar' },
      { id: '2', text: 'Pernyataan 2', image_url: '', correct_val: 'Salah' },
    ])
  }

  const handleEditClick = (q: any) => {
    setEditingQuestionId(q.id)
    const type = q.question_type || 'multiple_choice'
    setQuestionType(type)
    setQuestionText(q.question_text || '')
    setImageUrl(q.image_url || '')
    setMaxScore(Number(q.max_score) || 1.0)
    setExplanation(q.explanation || '')

    setOptions(getNormalizedOptions(q.options))
    setStatements(getNormalizedStatements(q.options, q.correct_answers))

    if (type === 'multiple_choice') {
      const keyVal = q.correct_option || (Array.isArray(q.correct_answers) ? q.correct_answers[0] : 'A')
      setCorrectSingleOption(String(keyVal).trim().toUpperCase())
    } else if (type === 'complex_multiple_choice') {
      if (Array.isArray(q.correct_answers)) {
        setCorrectComplexOptions(q.correct_answers.map(String))
      } else if (q.correct_option) {
        setCorrectComplexOptions(String(q.correct_option).split(',').map((s) => s.trim()))
      } else {
        setCorrectComplexOptions(['A'])
      }
    }

    setActiveTab('form')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleOpenQuickEdit = (question: any) => {
    const options = Array.isArray(question.options) ? JSON.parse(JSON.stringify(question.options)) : []
    const type = question.question_type || 'multiple_choice'
    const correctAnswers = question.correct_answers
    const selectedKeys = Array.isArray(correctAnswers)
      ? correctAnswers.map(String)
      : String(question.correct_option || '').split(',').map((value: string) => value.trim()).filter(Boolean)

    setQuickEditQuestion(question)
    setQuickEditData({
      question_text: question.question_text || '',
      image_url: question.image_url || '',
      options,
      correct_option: question.correct_option || 'A',
      selected_keys: selectedKeys,
      matrix_answers: correctAnswers && !Array.isArray(correctAnswers) ? { ...correctAnswers } : {},
      explanation: question.explanation || '',
      max_score: question.max_score ?? 1,
      indicator: question.indicator || '',
      cognitive_level: question.cognitive_level || 'MOTS',
      question_type: type,
    })
    setInlineQuickEditId(question.id)
  }

  const handleQuickEditImageUpload = async (file: File, fieldKey: string, onUploaded: (url: string) => void) => {
    if (!file) return
    setQuickEditUploading(fieldKey)
    try {
      const formData = new FormData()
      formData.append('file', file, file.name || 'gambar-soal')
      const response = await fetch('/api/google-drive/upload', { method: 'POST', body: formData })
      const result = await response.json()
      if (!response.ok || !result.success || !result.file?.imageUrl) throw new Error(result.error || 'Gagal mengunggah gambar ke Google Drive.')
      onUploaded(result.file.imageUrl)
    } catch (error: any) {
      alert(error?.message || 'Gagal mengunggah gambar.')
    } finally {
      setQuickEditUploading(null)
    }
  }

  const updateQuickEditOptionImage = (index: number, imageUrl: string) => {
    setQuickEditData((current: any) => ({
      ...current,
      options: current.options.map((item: any, itemIndex: number) => {
        if (itemIndex !== index) return item
        const base = item && typeof item === 'object' ? item : { key: String.fromCharCode(65 + index), text: String(item ?? '') }
        return { ...base, image_url: imageUrl }
      }),
    }))
  }

  const handleSaveQuickEdit = async () => {
    if (!quickEditQuestion || !quickEditData || quickEditSaving) return
    const plainText = String(quickEditData.question_text || '').replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').trim()
    if (!plainText && !/<img\b/i.test(quickEditData.question_text || '')) {
      alert('Teks pertanyaan wajib diisi.')
      return
    }
    const score = Number(quickEditData.max_score)
    if (!Number.isFinite(score) || score <= 0) {
      alert('Skor maksimum harus berupa angka lebih dari 0.')
      return
    }

    const type = quickEditData.question_type
    const payload: any = {
      question_text: quickEditData.question_text,
      image_url: String(quickEditData.image_url || '').trim() || null,
      explanation: quickEditData.explanation || null,
      max_score: score,
      indicator: String(quickEditData.indicator || '').trim() || null,
      cognitive_level: quickEditData.cognitive_level || 'MOTS',
    }

    if (['multiple_choice', 'complex_multiple_choice', 'true_false_matrix'].includes(type)) {
      payload.options = quickEditData.options
    }
    if (type === 'multiple_choice') {
      payload.correct_option = quickEditData.correct_option
      payload.correct_answers = [quickEditData.correct_option]
    } else if (type === 'complex_multiple_choice') {
      const keys = quickEditData.selected_keys || []
      if (keys.length === 0) {
        alert('Pilih minimal satu kunci jawaban benar.')
        return
      }
      payload.correct_option = keys.join(',')
      payload.correct_answers = keys
    } else if (type === 'true_false_matrix') {
      const answers = quickEditData.matrix_answers || {}
      const missing = quickEditData.options.filter((option: any, index: number) => !answers[String(option.id ?? index + 1)])
      if (missing.length > 0) {
        alert('Tentukan Benar atau Salah untuk setiap pernyataan pada matriks.')
        return
      }
      payload.correct_answers = answers
      payload.correct_option = 'MATRIX'
    }

    setQuickEditSaving(true)
    try {
      const supabase = createClient()
      const targetMode = exam?.target_mode || 'BOTH'
      let examAnswerCount = 0
      let practiceAnswerCount = 0

      if (targetMode !== 'PRACTICE_ONLY') {
        const { count, error } = await supabase
          .from('answers')
          .select('id', { count: 'exact', head: true })
          .eq('question_id', quickEditQuestion.id)
        if (error) throw new Error(`Tidak dapat memeriksa riwayat ujian: ${error.message}`)
        examAnswerCount = count || 0
      }

      if (targetMode !== 'EXAM_ONLY') {
        const { count, error } = await supabase
          .from('practice_attempt_answers')
          .select('id', { count: 'exact', head: true })
          .eq('question_id', quickEditQuestion.id)
        if (error) throw new Error(`Tidak dapat memeriksa riwayat latihan: ${error.message}`)
        practiceAnswerCount = count || 0
      }

      const totalHistoricalAnswers = examAnswerCount + practiceAnswerCount
      if (totalHistoricalAnswers > 0) {
        const historySummary = [
          examAnswerCount > 0 ? `${examAnswerCount} jawaban ujian` : '',
          practiceAnswerCount > 0 ? `${practiceAnswerCount} jawaban latihan` : '',
        ].filter(Boolean).join(' dan ')
        const proceed = confirm(
          `Soal ini sudah memiliki ${historySummary}.\\n\\n` +
          'Perubahan isi, kunci, atau skor tidak menghapus jawaban dan nilai tersimpan, tetapi dapat memengaruhi penilaian jika jawaban dihitung ulang di kemudian hari. Lanjutkan?'
        )
        if (!proceed) return
      }

      await mutateAdminQuestions({ action: 'update', examId, questionId: quickEditQuestion.id, patch: payload })

      alert('Quick Edit berhasil disimpan. Jawaban dan nilai historis tidak diubah.')
      setInlineQuickEditId(null)
      setQuickEditQuestion(null)
      setQuickEditData(null)
      await loadData()
    } catch (error: any) {
      alert(error?.message || 'Terjadi kesalahan saat menyimpan Quick Edit.')
    } finally {
      setQuickEditSaving(false)
    }
  }


  const handleDuplicateQuestion = async (question: any) => {
    if (!confirm('Duplikasi soal ini? Salinan baru akan dibuat dengan ID baru dan soal asli tetap utuh.')) return
    const columns = ['question_text','image_url','options','correct_option','explanation','difficulty','question_type','max_score','correct_answers','indicator','cognitive_level','target_x','target_y','maze_width','maze_height','start_x','start_y','obstacles','answer_mode','correct_answer']
    const copy: Record<string, any> = { exam_id: examId }
    columns.forEach((column) => { if (question[column] !== undefined) copy[column] = question[column] })
    try {
      await mutateAdminQuestions({ action: 'insert', examId, questions: [copy] })
      alert('Soal berhasil diduplikasi. Salinan baru ditambahkan tanpa mengubah soal asli.')
      await loadData()
      setActiveTab('list')
    } catch (error: any) { alert(`Gagal menduplikasi soal: ${error.message}`) }
  }

  // 🟢 3. IMPORT TERPILIH: PILIH PAKET SUMBER, PRATINJAU, DAN PILIH SOAL
  const normalizeQuestionText = (value: string) =>
    String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()

  const handleOpenBankImport = async () => {
    setIsBankImportModalOpen(true)
    setImportSearchTerm('')
    setSelectedImportExamId('')
    setImportCandidateQuestions([])
    setSelectedImportQuestionIds([])
    setLoadingImportSources(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from('exams')
      .select('id,title,subtest,target_mode,activity_type')
      .neq('id', examId)
      .order('created_at', { ascending: false })

    if (error) {
      alert(`Gagal memuat paket sumber: ${error.message}`)
      setImportSourceExams([])
    } else {
      const currentIsPractice = exam?.target_mode === 'PRACTICE_ONLY'
      const compatible = (data || []).filter((item: any) => {
        const isQuiz = !item.activity_type || item.activity_type === 'QUIZ'
        const sameSystem = currentIsPractice
          ? item.target_mode === 'PRACTICE_ONLY'
          : item.target_mode !== 'PRACTICE_ONLY'
        return isQuiz && sameSystem
      })
      setImportSourceExams(compatible)
    }
    setLoadingImportSources(false)
  }

  const handleSelectImportSource = async (sourceExamId: string) => {
    setSelectedImportExamId(sourceExamId)
    setSelectedImportQuestionIds([])
    setImportCandidateQuestions([])
    if (!sourceExamId) return

    setLoadingImportQuestions(true)
    try {
      const response = await fetch(`/api/admin/exam/questions?examId=${encodeURIComponent(sourceExamId)}`, {
        method: 'GET',
        cache: 'no-store',
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || 'Gagal memuat soal sumber.')
      const collected: any[] = Array.isArray(payload?.questions) ? payload.questions : []
      collected.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
      setImportCandidateQuestions(collected)
    } catch (error: any) {
      alert(`Gagal memuat soal sumber: ${error?.message || 'Kesalahan tidak diketahui'}`)
    } finally {
      setLoadingImportQuestions(false)
    }
  }

  const handleImportSelectedQuestions = async () => {
    const selected = importCandidateQuestions.filter((question) => selectedImportQuestionIds.includes(question.id))
    if (selected.length === 0) {
      alert('Pilih minimal satu soal yang akan diimpor.')
      return
    }

    const existingTexts = new Set(questions.map((question) => normalizeQuestionText(question.question_text)))
    const duplicateCount = selected.filter((question) => existingTexts.has(normalizeQuestionText(question.question_text))).length
    const toInsert = selected.filter((question) => !existingTexts.has(normalizeQuestionText(question.question_text)))

    if (toInsert.length === 0) {
      alert('Semua soal yang dipilih sudah terdeteksi ada di paket tujuan. Tidak ada soal yang ditambahkan.')
      return
    }

    const confirmation = confirm(
      `Impor ${toInsert.length} soal terpilih ke paket ini?\\n` +
      (duplicateCount > 0 ? `${duplicateCount} soal yang terdeteksi duplikat akan dilewati.\\n` : '') +
      'Soal lama tidak dihapus. Setiap soal baru akan memiliki ID sendiri.'
    )
    if (!confirmation) return

    setImportingSelectedQuestions(true)
    const supabase = createClient()
    const questionColumns = [
      'question_text', 'image_url', 'options', 'correct_option', 'explanation', 'difficulty',
      'question_type', 'max_score', 'correct_answers', 'indicator', 'cognitive_level',
      'target_x', 'target_y', 'maze_width', 'maze_height', 'start_x', 'start_y',
      'obstacles', 'answer_mode', 'correct_answer',
    ]
    const rows = toInsert.map((question) => {
      const copy: Record<string, any> = { exam_id: examId }
      questionColumns.forEach((column) => { copy[column] = question[column] })
      return copy
    })

    let error: any = null
    try { await mutateAdminQuestions({ action: 'insert', examId, questions: rows }) }
    catch (caught: any) { error = caught }
    if (error) {
      alert(`Gagal mengimpor soal: ${error.message}`)
    } else {
      alert(`Berhasil mengimpor ${rows.length} soal. ${duplicateCount} soal duplikat dilewati.`)
      setIsBankImportModalOpen(false)
      setSelectedImportQuestionIds([])
      await loadData()
    }
    setImportingSelectedQuestions(false)
  }


  const handleExportDocx = async () => {
    if (isDocxExporting || !questions.length) return
    setIsDocxExporting(true)
    try { await exportQuestionPaperDocx({ schoolName: 'SD NEGERI GETASAN', schoolAddress: 'Jl. P. Diponegoro Km 6, Getasan, Kab. Semarang (50774) | Email: sdnegerigetasan@gmail.com', title: exam?.title || 'Naskah Soal', instructions: 'Pilihlah satu atau beberapa jawaban yang paling tepat pada lembar jawaban yang telah disediakan!', orientation: 'portrait', includeAnswerKey: printSettings.includeAnswerKey, includeExplanations: printSettings.includeExplanations, logoSizeMm: printSettings.logoSizeMm, headerFontSize: printSettings.headerFontSize, identityFontSize: printSettings.identityFontSize, questionFontSize: printSettings.questionFontSize, lineHeight: printSettings.lineHeight, questionSpacingMm: printSettings.questionSpacingMm, columnGapMm: printSettings.columnGapMm, twoColumns: printSettings.twoColumns, className: printSettings.className, phase: printSettings.phase }, questions, exam?.title || 'Naskah Soal', exam?.subtest || 'Mata Pelajaran', exam?.duration_minutes || null) }
    catch (error: any) { alert(error?.message || 'Gagal membuat file Word.') }
    finally { setIsDocxExporting(false) }
  }

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)

    if (!hasRichContent(questionText)) {
      setMsg('Error: Teks soal wajib diisi.')
      return
    }

    if (
      (questionType === 'multiple_choice' || questionType === 'complex_multiple_choice') &&
      options.some((option) => !hasRichContent(option.text))
    ) {
      setMsg('Error: Teks semua pilihan jawaban A–D wajib diisi.')
      return
    }

    if (
      questionType === 'true_false_matrix' &&
      statements.some((statement) => !hasRichContent(statement.text))
    ) {
      setMsg('Error: Teks setiap pernyataan wajib diisi.')
      return
    }

    setIsSubmitting(true)
    const supabase = createClient()

    let payload: any = {
      exam_id: examId,
      question_type: questionType,
      question_text: questionText,
      image_url: imageUrl.trim() || null,
      max_score: Number(maxScore),
      explanation: hasRichContent(explanation) ? explanation : null,
    }

    if (questionType === 'multiple_choice') {
      payload.options = options
      payload.correct_option = correctSingleOption
      payload.correct_answers = [correctSingleOption]
    } else if (questionType === 'complex_multiple_choice') {
      if (correctComplexOptions.length === 0) {
        setMsg('Error: Pilih minimal 1 kunci jawaban untuk PG Kompleks.')
        setIsSubmitting(false)
        return
      }
      payload.options = options
      payload.correct_option = correctComplexOptions.join(',')
      payload.correct_answers = correctComplexOptions
    } else if (questionType === 'true_false_matrix') {
      if (statements.length === 0) {
        setMsg('Error: Tambahkan minimal 1 pernyataan untuk Matriks.')
        setIsSubmitting(false)
        return
      }
      payload.options = statements
      const answerObj: { [key: string]: string } = {}
      statements.forEach((st) => {
        answerObj[st.id] = st.correct_val
      })
      payload.correct_answers = answerObj
      payload.correct_option = 'MATRIX'
    } else if (questionType === 'essay') {
      payload.options = []
      payload.correct_option = 'ESSAY'
      payload.correct_answers = null
    }

    let error: any = null

    try {
      if (editingQuestionId) {
        await mutateAdminQuestions({ action: 'update', examId, questionId: editingQuestionId, patch: payload })
      } else {
        await mutateAdminQuestions({ action: 'insert', examId, questions: [payload] })
      }
    } catch (caught: any) { error = caught }

    if (error) {
      setMsg(`Error: ${error.message}`)
    } else {
      setMsg(
        editingQuestionId
          ? 'Soal berhasil diperbarui!'
          : 'Soal baru berhasil ditambahkan!'
      )
      resetForm()
      loadData()
      setActiveTab('list')
    }    setIsSubmitting(false)
  }

  const handleDeleteQuestion = async (qId: string) => {
    if (!confirm('Hapus butir soal ini?')) return
    try {
      await mutateAdminQuestions({ action: 'delete', examId, questionIds: [qId] })
      setSelectedIds((prev) => prev.filter((id) => id !== qId))
      loadData()
    } catch (error: any) { alert(`Gagal menghapus soal: ${error.message}`) }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 font-sans">
        <Navbar />
        <main className="p-8 text-center text-slate-600 font-medium">
          Memuat data soal admin...
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      {/* ATURAN STYLESHEET KHUSUS TAMPILAN CETAK PDF (A4 2 KOLOM + HALAMAN TERPISAH KUNCI & PEMBAHASAN) */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 10mm 13mm 10mm;
          }
          body {
            background-color: white !important;
            color: black !important;
            font-family: 'Times New Roman', Times, serif, sans-serif;
          }
          nav,
          header,
          .no-print,
          .print-preview-controls {
            display: none !important;
          }
          .print-preview-overlay {
            position: static !important;
            display: block !important;
            padding: 0 !important;
            background: transparent !important;
          }
          .print-preview-panel {
            width: auto !important;
            max-width: none !important;
            max-height: none !important;
            overflow: visible !important;
            border: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
          .print-document {
            display: block !important;
            color: black !important;
            background: white !important;
            padding: 0 !important;
          }
          .soal-two-columns {
            column-count: 2;
            column-rule: 1px solid #cbd5e1;
          }
          .soal-one-column {
            column-count: 1;
          }
          .soal-item-print {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .page-break-before {
            break-before: page;
            page-break-before: always;
            column-count: 1 !important;
          }
        }
        @media screen {
          .print-preview-overlay {
            position: fixed;
            inset: 0;
            z-index: 100;
            display: flex;
            justify-content: center;
            align-items: flex-start;
            overflow-y: auto;
            padding: 24px;
            background: rgba(15, 23, 42, 0.78);
          }
          .print-preview-panel {
            width: min(1180px, 100%);
            max-height: calc(100vh - 48px);
            overflow: auto;
            padding: 24px;
            border-radius: 16px;
            background: white;
            box-shadow: 0 24px 80px rgba(0, 0, 0, 0.3);
          }
          .print-document {
            display: block;
            color: black;
            background: white;
            padding: 8px;
          }
          .soal-two-columns {
            column-count: 2;
            column-gap: 20px;
            column-rule: 1px solid #cbd5e1;
          }
          .soal-one-column {
            column-count: 1;
          }
          .soal-item-print { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {/* BILAH UTAMA (NAVBAR SCREEN BIASA) */}
      <div className="no-print">
        <Navbar />
      </div>

      {/* PENGATURAN DAN PRATINJAU CETAK */}
      {showPrintPreview && (
        <div className="print-preview-overlay">
          <div className="print-preview-panel">
            <div className="print-preview-controls no-print mb-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Pengaturan & Pratinjau Cetak</h2>
                  <p className="text-xs text-slate-500">Periksa tampilan naskah sebelum mencetak atau menyimpan sebagai PDF.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrintPreview(false)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Tutup Pratinjau
                </button>
              </div>

              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="space-y-1 text-xs font-semibold text-slate-700">Kelas
                    <input type="text" value={printSettings.className} onChange={(e) => setPrintSettings((p) => ({ ...p, className: e.target.value }))} placeholder="Contoh: 2A" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">Fase
                    <input type="text" value={printSettings.phase} onChange={(e) => setPrintSettings((p) => ({ ...p, phase: e.target.value }))} placeholder="Contoh: A" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">Tata letak soal
                    <select value={printSettings.twoColumns ? '2' : '1'} onChange={(e) => setPrintSettings((p) => ({ ...p, twoColumns: e.target.value === '2' }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      <option value="2">Dua kolom</option><option value="1">Satu kolom</option>
                    </select>
                  </label>
                </div>
                <div>
                  <p className="mb-2 text-xs font-bold text-slate-700">Ukuran dan kerapatan cetak</p>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {([
                      ['logoSizeMm', 'Ukuran logo (mm)', 8, 30, 1],
                      ['headerFontSize', 'Font kop (pt)', 7, 16, 0.5],
                      ['identityFontSize', 'Font identitas (pt)', 6, 14, 0.5],
                      ['questionFontSize', 'Font soal (pt)', 8, 16, 0.5],
                      ['lineHeight', 'Spasi baris', 1, 1.6, 0.05],
                      ['questionSpacingMm', 'Jarak soal (mm)', 0, 12, 1],
                      ['columnGapMm', 'Jarak kolom (mm)', 3, 15, 1],
                    ] as const).map(([key, label, min, max, step]) => (
                      <label key={key} className="space-y-1 text-xs font-semibold text-slate-700">{label}
                        <input type="number" min={min} max={max} step={step} value={printSettings[key]} onChange={(e) => setPrintSettings((p) => ({ ...p, [key]: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal" />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={printSettings.includeAnswerKey} onChange={(e) => setPrintSettings((p) => ({ ...p, includeAnswerKey: e.target.checked }))} className="h-4 w-4" />Sertakan kunci jawaban</label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={printSettings.includeExplanations} disabled={!printSettings.includeAnswerKey} onChange={(e) => setPrintSettings((p) => ({ ...p, includeExplanations: e.target.checked }))} className="h-4 w-4" />Sertakan pembahasan</label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPrintPreview(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button type="button" disabled={isDocxExporting} onClick={handleExportDocx} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">{isDocxExporting ? 'Membuat Word…' : 'Unduh DOCX (Word)'}</button>
                <button
                  type="button"
                  onClick={handlePrintNow}
                  className="rounded-lg bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                >
                  Cetak / Simpan PDF
                </button>
              </div>
            </div>

            {/* DOKUMEN YANG SAMA DIPAKAI UNTUK PRATINJAU DAN HASIL CETAK */}
            <div className="print-document text-black p-1 font-serif" style={{ fontSize: `${printSettings.questionFontSize}pt`, lineHeight: printSettings.lineHeight }}>
        <div className="border-b-2 border-double border-black pb-1.5 mb-2 text-center">
          <div className="flex items-center justify-center gap-2">
            <img src="/logo-sd-getasan.png" alt="Logo SD Negeri Getasan" style={{ width: `${printSettings.logoSizeMm}mm`, height: `${printSettings.logoSizeMm}mm` }} className="shrink-0 object-contain" />
            <div className="text-center" style={{ fontSize: `${printSettings.headerFontSize}pt`, lineHeight: 1.1 }}>
              <p className="font-bold uppercase">PEMERINTAH KABUPATEN SEMARANG</p>
              <p className="font-bold uppercase">DINAS PENDIDIKAN, KEBUDAYAAN, KEPEMUDAAN DAN OLAHRAGA</p>
              <h1 className="font-black uppercase">SD NEGERI GETASAN</h1>
              <p className="italic" style={{ fontSize: `${Math.max(6, printSettings.headerFontSize - 1)}pt` }}>Jl. P. Diponegoro Km 6, Getasan, Kab. Semarang (50774) | Email: sdnegerigetasan@gmail.com</p>
            </div>
          </div>
        </div>
        <div className="mb-2 bg-white border-b border-black pb-1" style={{ fontSize: `${printSettings.identityFontSize}pt` }}>
          <div className="grid grid-cols-3 gap-x-3 gap-y-1">
            <p><b>MATA PELAJARAN:</b> {exam?.subtest || 'MATEMATIKA'}</p>
            <p><b>NAMA UJIAN:</b> {exam?.title}</p>
            <p><b>ALOKASI WAKTU:</b> {exam?.duration_minutes} Menit</p>
            <p><b>JUMLAH SOAL:</b> {questions.length} Butir</p>
            <p className="whitespace-nowrap"><b>NAMA:</b> <span className="inline-block w-24 border-b border-black">&nbsp;</span></p>
            <p className="whitespace-nowrap"><b>KELAS/FASE:</b> <span className="inline-block min-w-12 border-b border-black text-center">{[printSettings.className, printSettings.phase].filter(Boolean).join(' / ') || '\u00a0'}</span></p>
          </div>
        </div>

        {/* PETUNJUK PENGERJAAN */}
        <p className="text-[11px] italic border-b border-black pb-2 mb-3">
          <b>PETUNJUK:</b> Pilihlah satu atau beberapa jawaban yang paling tepat pada lembar jawaban yang telah disediakan!
        </p>

        {/* NASKAH SOAL 2 KOLOM */}
        <div className={`${printSettings.twoColumns ? 'soal-two-columns' : 'soal-one-column'}`} style={{ columnGap: `${printSettings.columnGapMm}mm`, fontSize: `${printSettings.questionFontSize}pt`, lineHeight: printSettings.lineHeight }}>
          {questions.map((q, idx) => (
            <div key={q.id} className="soal-item-print" style={{ marginBottom: `${printSettings.questionSpacingMm}mm` }}>
              <div className="flex items-start space-x-1">
                <span className="font-bold shrink-0">{idx + 1}.</span>
                <div className="space-y-1 w-full">
                  <div className="font-medium text-justify">
                    <MathRenderer content={rewriteGoogleDriveImageUrlsForDisplay(q.question_text || '')} />
                  </div>

                  {/* GAMBAR SOAL JIKA ADA */}
                  {q.image_url && (
                    <img
                      src={getGoogleDriveImageDisplayUrl(q.image_url)}
                      alt="Gambar Soal"
                      className="max-h-36 object-contain rounded my-1 border border-slate-300"
                    />
                  )}

                  {/* OPTION PILIHAN GANDA */}
                  {Array.isArray(q.options) && q.question_type !== 'true_false_matrix' && (
                    <div className="space-y-1 pt-1 pl-1">
                      {q.options.map((opt: any) => (
                        <div key={opt.key} className="flex items-start space-x-1.5">
                          <span className="font-bold">{opt.key}.</span>
                          <span>
                            <MathRenderer content={rewriteGoogleDriveImageUrlsForDisplay(opt.text || '')} />
                            {opt.image_url && (
                              <img src={getGoogleDriveImageDisplayUrl(opt.image_url)} alt={`Gambar pilihan ${opt.key || ''}`} className="mt-1 max-h-28 object-contain" />
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* PERNYATAAN BENAR/SALAH MATRIKS */}
                  {q.question_type === 'true_false_matrix' && Array.isArray(q.options) && (
                    <table className="w-full border-collapse border border-black mt-1" style={{ fontSize: `${printSettings.questionFontSize}pt`, lineHeight: printSettings.lineHeight }}>
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-black p-1 text-left">Pernyataan</th>
                          <th className="border border-black p-1 text-center w-12">Benar</th>
                          <th className="border border-black p-1 text-center w-12">Salah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {q.options.map((st: any) => (
                          <tr key={st.id}>
                            <td className="border border-black p-1">
                              <MathRenderer content={rewriteGoogleDriveImageUrlsForDisplay(st.text || '')} />
                              {st.image_url && (
                                <img src={getGoogleDriveImageDisplayUrl(st.image_url)} alt="Gambar pernyataan" className="mt-1 max-h-28 object-contain" />
                              )}
                            </td>
                            <td className="border border-black p-1 text-center">◯</td>
                            <td className="border border-black p-1 text-center">◯</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="py-2 text-center font-bold" style={{ fontSize: `${printSettings.identityFontSize}pt` }}>☺ Selamat Mengerjakan, Semoga Sukses ☺</div>

        {/* LEMBAR KUNCI JAWABAN DAN PEMBAHASAN (OPSIONAL) */}
        {printSettings.includeAnswerKey && (
        <div className="page-break-before pt-4">
          <div className="text-center border-b-2 border-black pb-2 mb-4">
            <h2 className="text-base font-bold uppercase">
              🔑 KUNCI JAWABAN & PEMBAHASAN SOAL
            </h2>
            <p className="text-xs">
              <b>PAKET UJIAN:</b> {exam?.title} ({exam?.subtest || 'UMUM'})
            </p>
          </div>

          <table className="w-full text-xs border-collapse border border-black">
            <thead>
              <tr className="bg-slate-200">
                <th className="border border-black p-2 w-12 text-center">No</th>
                <th className="border border-black p-2 w-28 text-center">Kunci Jawaban</th>
                {printSettings.includeExplanations && (
                  <th className="border border-black p-2 text-left">Pembahasan & Solusi</th>
                )}
              </tr>
            </thead>
            <tbody>
              {questions.map((q, idx) => {
                let kunciStr = ''
                if (Array.isArray(q.correct_answers)) {
                  kunciStr = q.correct_answers.join(', ')
                } else if (typeof q.correct_option === 'object' && q.correct_option !== null) {
                  kunciStr = Object.entries(q.correct_option)
                    .map(([k, v]) => `#${k}: ${v}`)
                    .join(' | ')
                } else {
                  kunciStr = String(q.correct_option || '-')
                }

                return (
                  <tr key={q.id}>
                    <td className="border border-black p-2 text-center font-bold">
                      {idx + 1}
                    </td>
                    <td className="border border-black p-2 text-center font-bold text-indigo-900">
                      {kunciStr}
                    </td>
                    {printSettings.includeExplanations && (
                      <td className="border border-black p-2 leading-relaxed">
                        {q.explanation ? (
                          <MathRenderer content={rewriteGoogleDriveImageUrlsForDisplay(q.explanation || '')} />
                        ) : (
                          <span className="italic text-slate-500">Tidak ada pembahasan.</span>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )}
            </div>
          </div>
        </div>
      )}

      {/* Halaman Interaktif Web Admin */}
      <main className="no-print p-8 max-w-6xl mx-auto space-y-6">
        {/* HEADER ACTION BAR */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:justify-between md:items-center gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-full uppercase">
                {exam?.subtest || 'SUBTES TKA'}
              </span>
              <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-full">
                🔑 Token Ujian: {exam?.token_code || exam?.token || 'AKTIF'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-800 mt-1">
              ⚙️ Kelola Soal: {exam?.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/exam/${examId}/preview`}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center space-x-1.5"
            >
              <span>👁️</span>
              <span>Preview seperti Siswa</span>
            </Link>

            {/* 📄 1. TOMBOL CETAK FORM LJK */}
            <Link
              href={`/admin/exam/${examId}/ljk-print`}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center space-x-1.5"
            >
              <span>📄</span>
              <span>Cetak Form LJK</span>
            </Link>

            {/* 📷 2. TOMBOL SCAN LJK (OMR) */}
            <Link
              href={`/admin/exam/${examId}/ljk-scanner`}
              className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center space-x-1.5"
            >
              <span>📷</span>
              <span>Scan LJK (OMR)</span>
            </Link>

            {/* TOMBOL EXPORT EXCEL */}
            <button
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center space-x-1.5"
              suppressHydrationWarning
            >
              <span>📊</span>
              <span>Export Excel</span>
            </button>

            {/* TOMBOL EXPORT / CETAK PDF */}
            <button
              onClick={handleExportPDF}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center space-x-1.5"
              suppressHydrationWarning
            >
              <span>🖨️</span>
              <span>Pratinjau & Cetak</span>
            </button>

            {exam?.target_mode !== 'PRACTICE_ONLY' && <button type="button" onClick={handleOpenBankImport} className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold rounded-xl">📥 Import dari Paket Lain</button>}
            {/* IMPORT BULK */}
            <button
              onClick={() => setIsBulkModalOpen(true)}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center space-x-1.5"
              suppressHydrationWarning
            >
              <span>📥</span>
              <span>Import Soal (Bulk)</span>
            </button>

            <Link
              href="/admin"
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium rounded-xl transition-colors"
            >
              ← Dashboard Admin
            </Link>
          </div>
        </div>

        {/* TAB BAR NAVIGASI */}
        <div className="flex border-b border-slate-200 space-x-4">
          <button
            onClick={() => {
              if (activeTab === 'list' && !editingQuestionId) {
                resetForm()
              }
              setActiveTab('form')
            }}
            className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center space-x-2 ${
              activeTab === 'form'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>{editingQuestionId ? '✏️ Edit Soal' : '➕ Tambah Soal Manual'}</span>
          </button>

          <button
            onClick={() => setActiveTab('list')}
            className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center space-x-2 ${
              activeTab === 'list'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>📚 Daftar Soal Aktif ({questions.length})</span>
          </button>
        </div>

        {/* TAB 1: FORM INPUT & EDIT SOAL */}
        {activeTab === 'form' && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-4xl mx-auto space-y-4">
            <div className="flex justify-between items-center pb-2 border-b">
              <h2 className="text-lg font-bold text-slate-800">
                {editingQuestionId ? '✏️ Edit Butir Soal' : '➕ Input Soal Baru'}
              </h2>
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg font-semibold transition-colors"
                  suppressHydrationWarning
                >
                  ✕ Batal Edit
                </button>
              )}
            </div>

            {msg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium ${                  msg.startsWith('Error')
                    ? 'bg-red-50 text-red-600 border border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {msg}
              </div>
            )}

            <form onSubmit={handleSaveQuestion} className="space-y-5" suppressHydrationWarning>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Tipe Soal TKA
                  </label>
                  <select
                    value={questionType}
                    onChange={(e: any) => setQuestionType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  >
                    <option value="multiple_choice">Pilihan Ganda (1 Jawaban Benar)</option>
                    <option value="complex_multiple_choice">Pilihan Ganda Kompleks</option>
                    <option value="true_false_matrix">Matriks (Benar - Salah)</option>
                    <option value="essay">Uraian / Essay (Penilaian Manual Guru)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Bobot Nilai Maksimal
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    value={maxScore}
                    onChange={(e) => setMaxScore(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    suppressHydrationWarning
                  />
                </div>
              </div>

              {/* EDITOR TEKS SOAL RICH TEXT */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Stimulus / Teks Soal
                </label>
                <RichTextEditor
                  content={questionText}
                  onChange={setQuestionText}
                  placeholder="Tuliskan stimulus atau pertanyaan. Gunakan toolbar untuk format teks, rumus, gambar, Arab, dan Aksara Jawa."
                  minHeight={180}
                />
              </div>

              {imageUrl && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-2 text-[11px] font-semibold text-slate-500">
                    Gambar lama yang tersimpan pada soal
                  </p>
                  <img
                    src={imageUrl}
                    alt="Gambar soal lama"
                    className="max-h-40 max-w-full rounded-lg object-contain"
                  />
                  <p className="mt-1 text-[10px] text-slate-500">
                    Gambar ini tetap dipertahankan. Untuk menambahkan gambar baru, gunakan tombol gambar pada editor di atas.
                  </p>
                </div>
              )}

              {/* PILIHAN GANDA BIASA */}
              {questionType === 'multiple_choice' && (
                <div className="space-y-3 pt-3 border-t">
                  <label className="block text-xs font-semibold text-slate-700 uppercase">
                    Pilihan Jawaban & Kunci (Pilih 1 Radio)
                  </label>
                  {options.map((opt, idx) => (
                    <div key={opt.key} className="space-y-1 p-3 border rounded-xl bg-slate-50">
                      <div className="flex items-center space-x-2">
                        <input
                          type="radio"
                          name="correct_single"
                          checked={correctSingleOption === opt.key}
                          onChange={() => setCorrectSingleOption(opt.key)}
                          suppressHydrationWarning
                        />
                        <span className="font-bold text-xs">{opt.key}.</span>
                        <div className="flex-1 min-w-0">
                          <RichTextEditor
                            content={opt.text || ''}
                            onChange={(html) => handleOptionChange(idx, 'text', html)}
                            placeholder={`Teks Jawaban Opsi ${opt.key}`}
                            minHeight={90}
                          />
                        </div>
                      </div>
                      {opt.image_url && (
                        <div className="pl-6">
                          <img
                            src={getGoogleDriveImageDisplayUrl(opt.image_url)}
                            alt={`Gambar lama opsi ${opt.key}`}
                            className="max-h-28 max-w-full rounded-lg object-contain border border-slate-200 bg-white p-1"
                          />
                          <p className="mt-1 text-[10px] text-slate-500">
                            Gambar lama tetap tersimpan. Gunakan tombol gambar pada editor untuk menambahkan gambar.
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* PILIHAN GANDA KOMPLEKS */}
              {questionType === 'complex_multiple_choice' && (
                <div className="space-y-3 pt-3 border-t">
                  <label className="block text-xs font-semibold text-slate-700 uppercase">
                    Pilihan Jawaban & Kunci (Centang Semua Opsi Benar)
                  </label>
                  {options.map((opt, idx) => (
                    <div key={opt.key} className="space-y-1 p-3 border rounded-xl bg-slate-50">
                      <div className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          checked={correctComplexOptions.includes(opt.key)}
                          onChange={() => handleComplexToggle(opt.key)}
                          suppressHydrationWarning
                        />
                        <span className="font-bold text-xs">{opt.key}.</span>
                        <div className="flex-1 min-w-0">
                          <RichTextEditor
                            content={opt.text || ''}
                            onChange={(html) => handleOptionChange(idx, 'text', html)}
                            placeholder={`Teks Jawaban Opsi ${opt.key}`}
                            minHeight={90}
                          />
                        </div>
                      </div>
                      {opt.image_url && (
                        <div className="pl-6">
                          <img
                            src={getGoogleDriveImageDisplayUrl(opt.image_url)}
                            alt={`Gambar lama opsi ${opt.key}`}
                            className="max-h-28 max-w-full rounded-lg object-contain border border-slate-200 bg-white p-1"
                          />
                          <p className="mt-1 text-[10px] text-slate-500">
                            Gambar lama tetap tersimpan. Gunakan tombol gambar pada editor untuk menambahkan gambar.
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* MATRIKS BENAR - SALAH */}
              {questionType === 'true_false_matrix' && (
                <div className="space-y-3 pt-3 border-t">
                  <div className="flex justify-between items-center">
                    <label className="block text-xs font-semibold text-slate-700 uppercase">
                      Daftar Pernyataan & Kunci Jawaban
                    </label>
                    <button
                      type="button"
                      onClick={addStatement}
                      className="px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold rounded-lg hover:bg-indigo-100 transition-colors"
                      suppressHydrationWarning
                    >
                      + Tambah Pernyataan
                    </button>
                  </div>

                  {statements.map((st, idx) => (
                    <div key={st.id || idx} className="space-y-1 p-3 border rounded-xl bg-slate-50">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs w-6 text-center">{idx + 1}.</span>
                        <div className="flex-1 min-w-0">
                          <RichTextEditor
                            content={st.text || ''}
                            onChange={(html) => handleStatementChange(idx, 'text', html)}
                            placeholder={`Pernyataan ${idx + 1}`}
                            minHeight={90}
                          />
                        </div>
                        <select
                          value={st.correct_val}
                          onChange={(e) => handleStatementChange(idx, 'correct_val', e.target.value)}
                          className="px-3 py-1.5 rounded-lg border text-xs font-bold bg-white text-indigo-700"
                          suppressHydrationWarning
                        >
                          <option value="Benar">Benar</option>
                          <option value="Salah">Salah</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeStatement(idx)}
                          className="text-xs text-rose-600 hover:text-rose-800 font-bold px-2 py-1"
                          suppressHydrationWarning
                        >
                          ✕
                        </button>
                      </div>
                      {st.image_url && (
                        <div className="pl-8">
                          <img
                            src={getGoogleDriveImageDisplayUrl(st.image_url)}
                            alt={`Gambar lama pernyataan ${idx + 1}`}
                            className="max-h-28 max-w-full rounded-lg object-contain border border-slate-200 bg-white p-1"
                          />
                          <p className="mt-1 text-[10px] text-slate-500">
                            Gambar lama tetap tersimpan. Gunakan tombol gambar pada editor untuk menambahkan gambar.
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* URAIAN / ESSAY */}
              {questionType === 'essay' && (
                <div className="p-4 bg-amber-50/80 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
                  <p className="font-bold">📝 Catatan Soal Uraian / Essay:</p>
                  <p className="leading-relaxed text-[11px]">
                    Siswa akan menjawab dalam bentuk lembar esai teks bebas. Nilai akhir soal ini akan diberikan atau disesuaikan secara manual oleh Guru/Admin di halaman Rekap Nilai Hasil Ujian.
                  </p>
                </div>
              )}

              <details className="pt-3 border-t group">
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 hover:bg-amber-100">
                  <span>💡 Pembahasan Soal / Pedoman Penskoran (Opsional)</span>
                  <span className="transition-transform group-open:rotate-180">⌄</span>
                </summary>
                <div className="pt-3 space-y-2">
                  <p className="text-[11px] text-slate-500">
                    Buka bagian ini jika soal memerlukan pembahasan atau pedoman penilaian guru.
                  </p>
                  <RichTextEditor
                    content={explanation}
                    onChange={setExplanation}
                    placeholder="Tuliskan pembahasan atau kata kunci rubrik penilaian di sini..."
                    minHeight={130}
                  />
                </div>
              </details>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-3 text-white font-bold rounded-xl text-sm transition-colors disabled:opacity-50 ${
                  editingQuestionId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
                suppressHydrationWarning
              >
                {isSubmitting ? 'Menyimpan...' : editingQuestionId ? 'Simpan Perubahan Soal' : 'Tambah Soal Manual'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: DAFTAR SOAL AKTIF (DENGAN CHECKLIST, SORTING, & HAPUS BATCH) */}
        {activeTab === 'list' && (
          <div className="space-y-4">
            {/* BILAH KONTROL ATAS: CHECKLIST, BATCH DELETE, SORTING & FILTER */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4">
              {/* SELEKSI CHECKLIST MASSAL & HAPUS */}
              <div className="flex items-center flex-wrap gap-2.5 w-full md:w-auto">
                <label className="flex items-center space-x-2 cursor-pointer bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-200 transition-colors">
                  <input
                    type="checkbox"
                    checked={
                      filteredAndSortedQuestions.length > 0 &&
                      selectedIds.length === filteredAndSortedQuestions.length
                    }
                    onChange={() => handleToggleSelectAll(filteredAndSortedQuestions)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                  />
                  <span>Pilih Semua ({filteredAndSortedQuestions.length})</span>
                </label>

                {selectedIds.length > 0 && (
                  <button
                    onClick={handleDeleteSelected}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center space-x-1"
                  >
                    <span>🗑️ Hapus Terpilih ({selectedIds.length})</span>
                  </button>
                )}

                <button
                  onClick={handleDeleteAllQuestions}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition-colors"
                  title="Hapus seluruh soal pada ujian ini"
                >
                  ⚠️ Hapus Semua Soal
                </button>
              </div>

              {/* FITUR SORTING & FILTER TIPE SOAL */}
              <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
                <div className="flex items-center space-x-1">
                  <span className="text-xs font-bold text-slate-500">🔀 Urutkan:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="manual">↕️ Urutan Bank (Manual)</option>
                    <option value="created_asc">🔢 Nomor (Lama → Baru)</option>
                    <option value="created_desc">🔢 Nomor (Baru → Lama)</option>
                    <option value="type">🏷️ Tipe Soal</option>
                    <option value="score_desc">⭐ Bobot (Terbesar)</option>
                    <option value="score_asc">⭐ Bobot (Terkecil)</option>
                  </select>
                </div>

                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="ALL">🌐 Semua Tipe</option>
                  <option value="multiple_choice">🔘 Pilihan Ganda</option>
                  <option value="complex_multiple_choice">☑️ PG Kompleks</option>
                  <option value="true_false_matrix">📊 Matriks</option>
                  <option value="essay">📝 Essay</option>
                </select>

                <button
                  onClick={() => {
                    resetForm()
                    setActiveTab('form')
                  }}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shrink-0"
                >
                  + Tambah Soal
                </button>
              </div>
            </div>

            {/* DAFTAR KARTU SOAL AKTIF DENGAN CHECKLIST */}
            {filteredAndSortedQuestions.length > 0 ? (
              filteredAndSortedQuestions.map((q, idx) => {
                const qType = q.question_type || 'multiple_choice'
                const isChecked = selectedIds.includes(q.id)

                return (
                  <div
                    key={q.id}
                    className={`bg-white p-6 rounded-2xl border shadow-sm space-y-3 transition-all ${
                      isChecked
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/10'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* BARIS HEADER KARTU SOAL DENGAN CHECKBOX */}
                    <div className="flex justify-between items-center border-b pb-2">
                      <div className="flex items-center space-x-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelectOne(q.id)}
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 cursor-pointer"
                        />
                        <span className="font-bold text-indigo-600 text-sm">No. {idx + 1}</span>
                        <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded-full uppercase">
                          {qType === 'complex_multiple_choice'
                            ? 'PG Kompleks'
                            : qType === 'true_false_matrix'
                            ? 'Matriks'
                            : qType === 'essay'
                            ? 'Uraian / Essay'
                            : 'Pilihan Ganda'}
                        </span>
                        <span className="text-xs text-slate-400 font-semibold">
                          (Bobot: {q.max_score || 1} Poin)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {sortBy === 'manual' && (() => {
                          const sameGroup = (item: any) =>
                            (item.question_type || 'multiple_choice') === qType &&
                            Number(item.max_score ?? 1) === Number(q.max_score ?? 1)
                          const previousIndex = filteredAndSortedQuestions.findIndex((item, index) => index < idx && sameGroup(item))
                          const nextIndex = filteredAndSortedQuestions.findIndex((item, index) => index > idx && sameGroup(item))
                          return (
                            <>
                              <button type="button" onClick={() => handleMoveQuestion(q.id, 'up')} disabled={previousIndex < 0 || Boolean(orderSavingId)} title="Naikkan dalam kelompok jenis dan bobot yang sama" className="text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed">{orderSavingId === q.id ? '…' : '↑'}</button>
                              <button type="button" onClick={() => handleMoveQuestion(q.id, 'down')} disabled={nextIndex < 0 || Boolean(orderSavingId)} title="Turunkan dalam kelompok jenis dan bobot yang sama" className="text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed">{orderSavingId === q.id ? '…' : '↓'}</button>
                            </>
                          )
                        })()}
                        <button type="button" onClick={() => handleOpenQuickEdit(q)} disabled={Boolean(inlineQuickEditId)} className="text-xs text-cyan-700 hover:text-cyan-900 font-bold bg-cyan-50 px-3 py-1 rounded-lg border border-cyan-200">⚡ Quick Edit</button>
                        <button type="button" onClick={() => handleDuplicateQuestion(q)} className="text-xs text-emerald-700 hover:text-emerald-900 font-bold bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">⧉ Duplikasi</button>
                        <button
                          onClick={() => handleEditClick(q)}
                          className="text-xs text-amber-600 hover:text-amber-800 font-bold bg-amber-50 px-3 py-1 rounded-lg border border-amber-200"
                          suppressHydrationWarning
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="text-xs text-rose-600 hover:text-rose-800 font-bold px-2 py-1"
                          suppressHydrationWarning
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    {inlineQuickEditId === q.id && quickEditData ? (
                      <div className="mt-3 rounded-xl border border-cyan-200 bg-cyan-50/50 p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div><h3 className="text-sm font-bold text-cyan-900">Quick Edit — langsung pada kartu soal</h3><p className="text-xs text-slate-600">Format, rumus, tabel, dan gambar yang sudah ada dipertahankan. Toolbar disembunyikan.</p></div>
                          <span className="text-xs text-slate-500">Simpan atau batal untuk seluruh perubahan</span>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">Teks pertanyaan</label>
                          <RichTextEditor showToolbar={false} content={quickEditData.question_text} onChange={(html) => setQuickEditData((current: any) => ({ ...current, question_text: html }))} placeholder="Perbaiki teks pertanyaan…" minHeight={100} className="border-slate-300" />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-lg border border-slate-200 bg-white p-3">
                            <label className="mb-2 block text-xs font-bold text-slate-700">Gambar utama soal</label>
                            {quickEditData.image_url ? (
                              <div className="mb-2 space-y-2">
                                <div className="flex items-start gap-3">
                                  <img src={getGoogleDriveImageDisplayUrl(quickEditData.image_url)} alt="Lampiran gambar soal" className="max-h-28 max-w-44 rounded border bg-white object-contain" onError={(e) => { e.currentTarget.style.opacity = '0.35' }} />
                                  <div className="flex flex-wrap gap-2">
                                    <button type="button" onClick={() => { void navigator.clipboard?.writeText(quickEditData.image_url).then(() => alert('URL gambar disalin.')).catch(() => alert('Tidak dapat menyalin otomatis. Salin URL dari kolom di bawah.')) }} className="text-xs font-bold text-cyan-700">Salin URL</button>
                                    <a href={quickEditData.image_url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-blue-700 underline">Buka URL</a>
                                    <button type="button" onClick={() => setQuickEditData((current: any) => ({ ...current, image_url: '' }))} className="text-xs font-bold text-rose-600">Hapus gambar</button>
                                  </div>
                                </div>
                                <input type="url" value={quickEditData.image_url} onChange={(e) => setQuickEditData((current: any) => ({ ...current, image_url: e.target.value }))} placeholder="Tempel URL gambar (https://…)" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800" />
                                <p className="text-[10px] text-slate-500">Jika pratinjau gagal, URL lama tetap tersimpan sampai Anda mengubahnya dan menekan Simpan.</p>
                              </div>
                            ) : (
                              <div className="mb-2 space-y-2">
                                <p className="text-[11px] text-slate-500">Belum ada gambar utama.</p>
                                <input type="url" value={quickEditData.image_url || ''} onChange={(e) => setQuickEditData((current: any) => ({ ...current, image_url: e.target.value }))} placeholder="Tempel URL gambar (https://…)" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800" />
                              </div>
                            )}
                            <label className="inline-flex cursor-pointer items-center rounded-lg bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100">
                              {quickEditUploading === 'main' ? 'Mengunggah…' : quickEditData.image_url ? 'Ganti gambar' : 'Pilih gambar'}
                              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" disabled={Boolean(quickEditUploading)} onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleQuickEditImageUpload(file, 'main', (url) => setQuickEditData((current: any) => ({ ...current, image_url: url }))); e.currentTarget.value = '' }} />
                            </label>
                          </div>
                          <div><label className="mb-1 block text-xs font-bold text-slate-700">Bobot / skor maksimum</label><input type="number" min="0.01" step="0.01" value={quickEditData.max_score} onChange={(e) => setQuickEditData((current: any) => ({ ...current, max_score: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800" /></div>
                        </div>
                        {['multiple_choice', 'complex_multiple_choice', 'true_false_matrix'].includes(quickEditData.question_type) && (
                          <div className="space-y-3">
                            <h4 className="text-xs font-bold text-slate-700">Pilihan / pernyataan</h4>
                            {quickEditData.options.map((option: any, index: number) => {
                              const key = String(option.key ?? option.id ?? String.fromCharCode(65 + index));
                              const label = option.text ?? option.title ?? (typeof option === 'string' ? option : '');
                              return <div key={key} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                <div className="text-xs font-bold text-slate-600">{quickEditData.question_type === 'true_false_matrix' ? 'Pernyataan ' : 'Pilihan '}{key}</div>
                                <RichTextEditor showToolbar={false} content={label} onChange={(html) => setQuickEditData((current: any) => ({ ...current, options: current.options.map((item: any, itemIndex: number) => itemIndex === index ? (typeof item === 'string' ? html : { ...item, text: html }) : item) }))} minHeight={65} placeholder="Isi pilihan/pernyataan…" className="border-slate-300" />
                                <div className="flex flex-wrap items-center gap-2">
                                  {option.image_url && <img src={getGoogleDriveImageDisplayUrl(option.image_url)} alt={`Lampiran ${key}`} className="max-h-20 max-w-32 rounded border object-contain" onError={(e) => { e.currentTarget.style.opacity = '0.35' }} />}
                                  <input type="url" aria-label={`URL gambar ${key}`} value={option.image_url || ''} onChange={(e) => updateQuickEditOptionImage(index, e.target.value)} placeholder="Tempel URL gambar…" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800" />
                                  {option.image_url && <button type="button" onClick={() => { void navigator.clipboard?.writeText(option.image_url).then(() => alert('URL gambar disalin.')).catch(() => alert('Salin URL melalui kolom gambar.')) }} className="text-[11px] font-bold text-cyan-700">Salin</button>}
                                  <label className="inline-flex cursor-pointer items-center rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200">
                                    {quickEditUploading === ('option-' + index) ? 'Mengunggah…' : option.image_url ? 'Ganti gambar' : 'Tambah gambar'}
                                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" disabled={Boolean(quickEditUploading)} onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleQuickEditImageUpload(file, 'option-' + index, (url) => updateQuickEditOptionImage(index, url)); e.currentTarget.value = '' }} />
                                  </label>
                                  {option.image_url && <button type="button" onClick={() => updateQuickEditOptionImage(index, '')} className="text-[11px] font-bold text-rose-600">Hapus gambar</button>}
                                </div>
                                {quickEditData.question_type === 'true_false_matrix' && <select value={quickEditData.matrix_answers[key] || ''} onChange={(e) => setQuickEditData((current: any) => ({ ...current, matrix_answers: { ...current.matrix_answers, [key]: e.target.value } }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"><option value="">Pilih kunci…</option><option value="Benar">Benar</option><option value="Salah">Salah</option></select>}
                              </div>;
                            })}
                          </div>
                        )}
                        {quickEditData.question_type === 'multiple_choice' && <div><label className="mb-1 block text-xs font-bold text-slate-700">Kunci jawaban</label><select value={quickEditData.correct_option} onChange={(e) => setQuickEditData((current: any) => ({ ...current, correct_option: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800">{quickEditData.options.map((option: any, index: number) => { const key = String(option.key ?? String.fromCharCode(65 + index)); return <option key={key} value={key}>Pilihan {key}</option> })}</select></div>}
                        {quickEditData.question_type === 'complex_multiple_choice' && <div className="space-y-2"><label className="block text-xs font-bold text-slate-700">Kunci jawaban (boleh lebih dari satu)</label><div className="flex flex-wrap gap-3">{quickEditData.options.map((option: any, index: number) => { const key = String(option.key ?? String.fromCharCode(65 + index)); return <label key={key} className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={quickEditData.selected_keys.includes(key)} onChange={(e) => setQuickEditData((current: any) => ({ ...current, selected_keys: e.target.checked ? [...current.selected_keys, key] : current.selected_keys.filter((item: string) => item !== key) }))} />{key}</label> })}</div></div>}
                        <div><label className="mb-1 block text-xs font-bold text-slate-700">Pembahasan / penjelasan</label><RichTextEditor showToolbar={false} content={quickEditData.explanation} onChange={(html) => setQuickEditData((current: any) => ({ ...current, explanation: html }))} placeholder="Perbaiki pembahasan…" minHeight={85} className="border-slate-300" /></div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div><label className="mb-1 block text-xs font-bold text-slate-700">Indikator soal</label><input value={quickEditData.indicator} onChange={(e) => setQuickEditData((current: any) => ({ ...current, indicator: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800" /></div>
                          <div><label className="mb-1 block text-xs font-bold text-slate-700">Level kognitif</label><select value={quickEditData.cognitive_level} onChange={(e) => setQuickEditData((current: any) => ({ ...current, cognitive_level: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800">{['LOTS','MOTS','HOTS','C1','C2','C3','C4','C5','C6'].map((level) => <option key={level} value={level}>{level}</option>)}</select></div>
                        </div>
                        <div className="flex flex-wrap justify-end gap-2 border-t border-cyan-200 pt-3">
                          <button type="button" disabled={quickEditSaving} onClick={() => { setInlineQuickEditId(null); setQuickEditQuestion(null); setQuickEditData(null) }} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700">Batal</button>
                          <button type="button" disabled={quickEditSaving} onClick={handleSaveQuickEdit} className="rounded-lg bg-cyan-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{quickEditSaving ? 'Menyimpan…' : 'Simpan perubahan soal'}</button>
                        </div>
                      </div>
                    ) : (
                      <>
                    <div className="text-slate-800 text-sm font-medium">
                      <MathRenderer content={q.question_text} />
                    </div>

                    {q.image_url && (
                      <div className="my-2">
                        <img src={getGoogleDriveImageDisplayUrl(q.image_url)} alt="Gambar Soal" className="max-h-56 rounded-xl border" />
                      </div>
                    )}

                    {/* Pratinjau Opsi PG & PG Kompleks */}
                    {(qType === 'multiple_choice' || qType === 'complex_multiple_choice') &&
                      Array.isArray(q.options) && (
                        <div className="space-y-1.5 pl-3 border-l-2 border-slate-200 text-xs">
                          {q.options.map((opt: any, oIdx: number) => {
                            const optKey = opt.key || String.fromCharCode(65 + oIdx)
                            let isKey = false
                            if (qType === 'multiple_choice') {
                              isKey = String(q.correct_option).trim().toUpperCase() === optKey
                            } else {
                              isKey = Array.isArray(q.correct_answers)
                                ? q.correct_answers.includes(optKey)
                                : String(q.correct_option).includes(optKey)
                            }

                            return (
                              <div
                                key={optKey || oIdx}
                                className={`flex items-start space-x-2 ${
                                  isKey ? 'font-bold text-emerald-700' : 'text-slate-600'
                                }`}
                              >
                                <span className="w-4">{optKey}.</span>
                                <div className="flex-1">
                                  <MathRenderer content={typeof opt === 'string' ? opt : opt.text} />
                                  {opt.image_url && (
                                    <img src={getGoogleDriveImageDisplayUrl(opt.image_url)} alt={`Gambar Opsi ${optKey}`} className="max-h-24 mt-1 rounded border" />
                                  )}
                                </div>
                                {isKey && <span className="text-[10px] bg-emerald-100 px-1.5 py-0.5 rounded font-bold">Kunci</span>}
                              </div>
                            )
                          })}
                        </div>
                      )}

                    {/* Pratinjau Pernyataan Matriks */}
                    {qType === 'true_false_matrix' && Array.isArray(q.options) && (
                      <div className="border rounded-xl overflow-hidden text-xs">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50 border-b font-bold text-slate-700">
                            <tr>
                              <th className="p-2.5">Pernyataan</th>
                              <th className="p-2.5 w-24 text-center border-l">Kunci</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {q.options.map((st: any, sIdx: number) => {
                              const keyVal = q.correct_answers?.[st.id] || st.correct_val || 'Benar'
                              return (
                                <tr key={st.id || sIdx}>
                                  <td className="p-2.5">
                                    <MathRenderer content={typeof st === 'string' ? st : st.text} />
                                    {st.image_url && (
                                      <img src={getGoogleDriveImageDisplayUrl(st.image_url)} alt="Gambar Pernyataan" className="max-h-20 mt-1 rounded border" />
                                    )}
                                  </td>
                                  <td className="p-2.5 text-center border-l font-bold text-indigo-700">
                                    {keyVal}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Pratinjau Essay */}
                    {qType === 'essay' && (
                      <div className="p-3 bg-slate-50 rounded-xl border text-xs text-slate-600 space-y-1">
                        <span className="font-bold text-slate-800 block">Rubrik / Pedoman Guru:</span>
                        {q.explanation ? (
                          <MathRenderer
                            content={q.explanation}
                            className="text-xs leading-relaxed text-slate-700"
                          />
                        ) : (
                          <p className="text-xs italic text-slate-400">
                            Tidak ada pedoman penskoran khusus.
                          </p>
                        )}
                      </div>
                    )}
                      </>
                    )}
                  </div>
                )
              })
            ) : (
              <div className="bg-white p-8 text-center rounded-2xl border border-slate-200 text-slate-500 text-sm">
                Belum ada soal pada ujian ini.
              </div>
            )}
          </div>
        )}
      </main>

      {isBankImportModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-950 border border-slate-800 max-w-4xl w-full rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-3">
              <div>
                <h2 className="text-sm font-black">📥 Pilih Soal dari Paket Lain</h2>
                <p className="text-[11px] text-slate-400 mt-1">Pilih paket sumber, periksa pratinjau, lalu centang soal yang ingin ditambahkan.</p>
              </div>
              <button type="button" onClick={() => setIsBankImportModalOpen(false)} className="text-slate-400 hover:text-white font-bold">✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Paket sumber</label>
                <select value={selectedImportExamId} onChange={(e) => handleSelectImportSource(e.target.value)} className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white">
                  <option value="">Pilih paket sumber…</option>
                  {importSourceExams.map((source) => (
                    <option key={source.id} value={source.id}>{source.title} — {source.subtest || 'Tanpa subtes'}</option>
                  ))}
                </select>
                {loadingImportSources && <p className="text-[11px] text-slate-400 mt-1">Memuat daftar paket…</p>}
                {!loadingImportSources && importSourceExams.length === 0 && <p className="text-[11px] text-amber-300 mt-1">Tidak ada paket Quiz yang sesuai untuk sistem ini.</p>}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Cari soal dalam paket</label>
                <input value={importSearchTerm} onChange={(e) => setImportSearchTerm(e.target.value)} placeholder="Cari teks pertanyaan…" className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white" />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{importCandidateQuestions.length} soal tersedia</span>
              <span>{selectedImportQuestionIds.length} dipilih</span>
            </div>

            <div className="overflow-y-auto min-h-0 flex-1 space-y-2 pr-1">
              {loadingImportQuestions ? (
                <p className="text-center text-xs text-slate-400 py-8">Memuat soal dari paket sumber…</p>
              ) : !selectedImportExamId ? (
                <p className="text-center text-xs text-slate-500 py-8">Pilih paket sumber untuk melihat soal.</p>
              ) : importCandidateQuestions.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-8">Paket sumber belum memiliki soal.</p>
              ) : importCandidateQuestions
                .filter((question) => normalizeQuestionText(question.question_text).includes(importSearchTerm.trim().toLowerCase()))
                .map((question, index) => {
                  const isDuplicate = questions.some((current) => normalizeQuestionText(current.question_text) === normalizeQuestionText(question.question_text))
                  const isChecked = selectedImportQuestionIds.includes(question.id)
                  return (
                    <label key={question.id} className={`block p-3 rounded-xl border ${isDuplicate ? 'border-amber-900/70 bg-amber-950/20 opacity-80' : isChecked ? 'border-cyan-500/60 bg-cyan-950/30' : 'border-slate-800 bg-slate-900/70'} cursor-pointer`}>
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={isChecked} disabled={isDuplicate || importingSelectedQuestions} onChange={(e) => setSelectedImportQuestionIds((current) => e.target.checked ? [...current, question.id] : current.filter((id) => id !== question.id))} className="mt-1 accent-cyan-500" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                            <span className="text-cyan-300">Soal #{index + 1}</span>
                            <span className="text-slate-400">{question.question_type || 'multiple_choice'}</span>
                            {isDuplicate && <span className="text-amber-300">Sudah ada di paket tujuan</span>}
                            {!isDuplicate && <span className="text-emerald-300">Siap diimpor</span>}
                          </div>
                          <div className="text-xs text-slate-100 leading-relaxed"><MathRenderer content={rewriteGoogleDriveImageUrlsForDisplay(question.question_text || '(Pertanyaan kosong)')} className="flow-root" normalizeRotatedImages /></div>
                          {question.image_url && <img src={getGoogleDriveImageDisplayUrl(question.image_url)} alt="Pratinjau gambar soal" className="max-h-24 max-w-full rounded-lg border border-slate-700 object-contain" />}
                          {Array.isArray(question.options) && question.options.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1">
                              {question.options.map((option: any, optionIndex: number) => (
                                <div key={option.key || optionIndex} className="text-[10px] text-slate-400 truncate">{option.key || String.fromCharCode(65 + optionIndex)}. {typeof option === 'string' ? option : option.text || option.title || ''}</div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  )
                })}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 border-t border-slate-800 pt-3">
              <p className="text-[10px] text-slate-500">Soal yang terdeteksi sama berdasarkan teks pertanyaan tidak dapat dipilih ulang.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setIsBankImportModalOpen(false)} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl">Batal</button>
                <button type="button" onClick={handleImportSelectedQuestions} disabled={importingSelectedQuestions || selectedImportQuestionIds.length === 0} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold rounded-xl">{importingSelectedQuestions ? 'Mengimpor…' : `Impor ${selectedImportQuestionIds.length} Soal`}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🖨️ PRATINJAU NASKAH SOAL DAN CETAK / SIMPAN PDF */}


      <BulkUploadModal
        examId={examId}        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        onSuccess={loadData}
      />
    </div>
  )
}

export default function ExamQuestionManagerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans">
          <p className="text-slate-600 font-medium">Memuat manajer soal admin...</p>
        </div>
      }
    >
      <QuestionManagerContent />
    </Suspense>
  )
}