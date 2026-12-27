type PublicationMutationRow = { id: string }

export function requirePublicationMutation<T extends PublicationMutationRow>(
  row: T | null,
  action: string,
): T {
  if (!row?.id) {
    throw new Error(`Dokumen tidak ditemukan atau tidak dapat ${action}. Muat ulang daftar dokumen lalu coba kembali.`)
  }
  return row
}

export function requirePublicationBulkMutation<T extends PublicationMutationRow>(
  rows: T[] | null,
  expectedCount: number,
  action: string,
): T[] {
  const affected = Array.isArray(rows) ? rows : []
  if (!Number.isInteger(expectedCount) || expectedCount < 1 || affected.length !== expectedCount) {
    throw new Error(
      `Operasi dokumen hanya berhasil pada ${affected.length} dari ${expectedCount} dokumen yang dipilih. Muat ulang daftar untuk melihat status terbaru.`,
    )
  }
  return affected
}


export function requirePublicationInsert<T extends PublicationMutationRow>(
  rows: T[] | null,
  expectedCount: number,
): T[] {
  const inserted = Array.isArray(rows) ? rows : []
  if (!Number.isInteger(expectedCount) || expectedCount < 1 || inserted.length !== expectedCount) {
    throw new Error(
      `Pengiriman dokumen hanya berhasil pada ${inserted.length} dari ${expectedCount} penerima. Periksa daftar dokumen sebelum mencoba kembali.`,
    )
  }
  return inserted
}
