import type { VisualPreset } from '@/components/admin/DocumentVisualSettings'
import { requirePublicationInsert, requirePublicationMutation, requirePublicationBulkMutation } from './mutation-result'
import { createClient } from '@/lib/supabase/client'
import {
  prepareStudentPublication,
  toPublicationInsert,
  type PreparedStudentDocument,
  type PublicationJson,
  type StudentPublicationInsert,
  type StudentPublicationRecord,
  type StudentPublicationSnapshot,
} from './types'

/**
 * Siapkan satu payload per siswa. Fungsi ini tidak menghitung nilai atau isi
 * dokumen; ia hanya membungkus hasil final generator menjadi snapshot.
 */
export function buildPublicationRows<TContent extends Record<string, PublicationJson>>(
  documents: PreparedStudentDocument<TContent>[],
): StudentPublicationInsert[] {
  if (documents.length === 0) throw new Error('Pilih minimal satu siswa untuk menerima dokumen.')

  const seenRecipients = new Set<string>()
  return documents.map((document) => {
    const studentId = document.student.student_id
    if (seenRecipients.has(studentId)) {
      throw new Error('Daftar penerima memuat siswa yang sama lebih dari satu kali.')
    }
    seenRecipients.add(studentId)
    const row = toPublicationInsert(prepareStudentPublication(document))
    return { ...row, student_id: document.delivery_recipient_id || studentId }
  })
}

export async function sendStudentPublications(
  documents: PreparedStudentDocument[],
  delivery: { sendToStudents?: boolean; teacherRecipientId?: string | null } = {},
): Promise<StudentPublicationRecord[]> {
  const rows = buildPublicationRows(documents)
  const sendToStudents = delivery.sendToStudents !== false
  const teacherRecipientId = delivery.teacherRecipientId || null
  if (!sendToStudents && !teacherRecipientId) throw new Error('Pilih minimal satu tujuan pengiriman.')
  const insertTargets = [...(sendToStudents ? rows : []), ...(teacherRecipientId ? rows.map(row => ({ ...row, student_id: teacherRecipientId })) : [])]
  const db = createClient()
  const { data: authData, error: authError } = await db.auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Sesi guru/admin berakhir. Silakan masuk kembali.')

  const insertRows = insertTargets.map((row) => ({
    ...row,
    published_by: authData.user.id,
  }))

  const { data, error } = await db
    .from('student_publications')
    .insert(insertRows)
    .select('id,student_id,type,title,document_data,published_by,published_at,read_at,updated_at,withdrawn_at')

  if (error) throw error
  return requirePublicationInsert(data, insertRows.length) as StudentPublicationRecord[]
}

export async function updateStudentPublication(
  publicationId: string,
  snapshot: StudentPublicationSnapshot,
): Promise<void> {
  const db = createClient()
  const { data, error } = await db
    .from('student_publications')
    .update({
      title: snapshot.title,
      document_data: snapshot,
      updated_at: new Date().toISOString(),
    })
    .eq('id', publicationId)
    .is('withdrawn_at', null)
    .select('id')
    .maybeSingle()

  if (error) throw error
  requirePublicationMutation(data, 'diperbarui')
}

export async function withdrawStudentPublication(publicationId: string): Promise<void> {
  const db = createClient()
  const { data, error } = await db
    .from('student_publications')
    .update({ withdrawn_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', publicationId)
    .is('withdrawn_at', null)
    .select('id')
    .maybeSingle()

  if (error) throw error
  requirePublicationMutation(data, 'ditarik')
}

export async function deleteStudentPublication(publicationId: string): Promise<void> {
  const db = createClient()
  const { data, error } = await db
    .from('student_publications')
    .delete()
    .eq('id', publicationId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  requirePublicationMutation(data, 'dihapus')
}

/** Operasi massal menggunakan tabel publikasi yang sama, tanpa tabel/RPC tambahan. */
export async function withdrawStudentPublications(publicationIds: string[]): Promise<void> {
  const ids = [...new Set(publicationIds.filter(Boolean))]
  if (!ids.length) return
  const db = createClient()
  const { data, error } = await db.from('student_publications')
    .update({ withdrawn_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .in('id', ids).is('withdrawn_at', null).select('id')
  if (error) throw error
  requirePublicationBulkMutation(data, ids.length, 'ditarik')
}

export async function deleteStudentPublications(publicationIds: string[]): Promise<void> {
  const ids = [...new Set(publicationIds.filter(Boolean))]
  if (!ids.length) return
  const db = createClient()
  const { data, error } = await db.from('student_publications').delete().in('id', ids).select('id')
  if (error) throw error
  requirePublicationBulkMutation(data, ids.length, 'dihapus')
}

/**
 * RPC memverifikasi auth.uid() terhadap pemilik publikasi di database.
 * Siswa tidak diberi hak UPDATE langsung pada tabel publikasi.
 */
export async function markStudentPublicationRead(publicationId: string): Promise<void> {
  const db = createClient()
  const { error } = await db.rpc('mark_student_publication_read', {
    p_publication_id: publicationId,
  })
  if (error) throw error
}

/** Tipe visual untuk membantu generator memilih preset yang akan disnapshot. */
export type PublicationVisual = {
  preset_source: 'report' | 'certificate' | 'award'
  preset: VisualPreset
}
