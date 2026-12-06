import type { VisualPreset } from '@/components/admin/DocumentVisualSettings'

export type PublicationType = 'report' | 'certificate' | 'award' | 'announcement'
export type PublicationPresetSource = 'report' | 'certificate' | 'award'

export type PublicationJson =
  | string
  | number
  | boolean
  | null
  | PublicationJson[]
  | { [key: string]: PublicationJson }

export type PublicationRecipient = {
  student_id: string
  full_name: string
  username: string | null
  class_code: string | null
}

export type PublicationSchool = {
  name: string
  address: string
  issue_place: string
  issue_date: string
  academic_year: string
  learning_period: string
}

export type PublicationSignatory = {
  id?: string
  role: string
  full_name: string
  nip: string | null
}

export type PublicationAsset = { path: string }
export type PublicationSignaturePlacement = { xPercent?: number; yPercent?: number; widthPercent?: number }
export type PublicationDocumentLayout = { stampX?: number; stampY?: number; stampWidth?: number; stampXPercent?: number; stampYPercent?: number; signatureXPercent?: number; signatureYPercent?: number; signatureWidthPercent?: number; signaturePlacements?: Record<string, PublicationSignaturePlacement> }
export type PublicationAssets = { stamp?: PublicationAsset | null; signatures?: Record<string, PublicationAsset>; layouts?: Record<string, PublicationDocumentLayout> }

export type StudentPublicationSnapshot<TContent extends Record<string, PublicationJson> = Record<string, PublicationJson>> = {
  schema_version: 1
  assets?: PublicationAssets
  document_type: PublicationType
  title: string
  recipient: PublicationRecipient
  school: PublicationSchool
  visual: {
    preset_source: PublicationPresetSource
    preset: VisualPreset
  }
  signatories: PublicationSignatory[]
  include_parent_sign?: boolean
  content: TContent
}

export type PreparedStudentDocument<TContent extends Record<string, PublicationJson> = Record<string, PublicationJson>> = {
  student: PublicationRecipient
  type: PublicationType
  title: string
  school: PublicationSchool
  visual: {
    preset_source: PublicationPresetSource
    preset: VisualPreset
  }
  signatories: PublicationSignatory[]
  include_parent_sign?: boolean
  assets?: PublicationAssets
  content: TContent
  /** ID akun penerima publikasi; isi snapshot.recipient tetap identitas siswa pada dokumen. */
  delivery_recipient_id?: string
}

export type StudentPublicationInsert = {
  student_id: string
  type: PublicationType
  title: string
  document_data: StudentPublicationSnapshot
}

export type StudentPublicationRecord = {
  id: string
  student_id: string
  type: PublicationType
  title: string
  document_data: StudentPublicationSnapshot
  published_by: string | null
  published_at: string
  read_at: string | null
  updated_at: string
  withdrawn_at: string | null
}

export type PublicationStatus = 'terkirim' | 'dibaca' | 'ditarik'

export function getPublicationStatus(record: Pick<StudentPublicationRecord, 'read_at' | 'withdrawn_at'>): PublicationStatus {
  if (record.withdrawn_at) return 'ditarik'
  if (record.read_at) return 'dibaca'
  return 'terkirim'
}

/**
 * Membentuk snapshot final dari data generator yang sudah dihitung.
 * Pratinjau, cetak, dan pengiriman harus memakai hasil fungsi ini yang sama.
 */
export function prepareStudentPublication<TContent extends Record<string, PublicationJson>>(
  document: PreparedStudentDocument<TContent>,
): StudentPublicationSnapshot<TContent> {
  if (!document.student.student_id) throw new Error('Penerima dokumen belum dipilih.')
  if (!document.title.trim()) throw new Error('Judul dokumen wajib diisi.')
  if (!document.school.name.trim()) throw new Error('Identitas sekolah belum tersedia.')

  return {
    schema_version: 1,
    document_type: document.type,
    title: document.title.trim(),
    recipient: { ...document.student },
    school: { ...document.school },
    visual: {
      preset_source: document.visual.preset_source,
      preset: {
        ...document.visual.preset,
        watermark: { ...document.visual.preset.watermark },
      },
    },
    signatories: document.signatories.map((item) => ({ ...item })),
    ...(document.include_parent_sign ? { include_parent_sign: true } : {}),
    ...(document.assets ? { assets: document.assets } : {}),
    content: document.content,
  }
}

export function toPublicationInsert(
  snapshot: StudentPublicationSnapshot,
): StudentPublicationInsert {
  return {
    student_id: snapshot.recipient.student_id,
    type: snapshot.document_type,
    title: snapshot.title,
    document_data: snapshot,
  }
}
