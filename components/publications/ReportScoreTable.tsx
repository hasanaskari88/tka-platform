'use client'

type ReportScoreRow = {
  title?: string | null
  subtest?: string | null
  activity_type?: string | null
  score?: string | number | null
  status?: string | null
}

export default function ReportScoreTable({
  rows,
  layout = 'single',
}: {
  rows: ReportScoreRow[]
  layout?: 'single' | 'double'
}) {
  const splitAt = Math.ceil(rows.length / 2)
  const columns = layout === 'double' ? [rows.slice(0, splitAt), rows.slice(splitAt)] : [rows]
  const renderTable = (items: ReportScoreRow[], offset: number) => (
    <table className="w-full table-fixed border-collapse text-[10px] leading-snug">
      <colgroup>
        <col style={{ width: '7%' }} />
        <col style={{ width: '43%' }} />
        <col style={{ width: '16%' }} />
        <col style={{ width: '14%' }} />
        <col style={{ width: '20%' }} />
      </colgroup>
      <thead>
        <tr className="bg-slate-100">
          <th className="border border-slate-400 p-1 text-center">No.</th>
          <th className="border border-slate-400 p-1 text-left">Paket / Subtes</th>
          <th className="border border-slate-400 p-1 text-center">Jenis</th>
          <th className="border border-slate-400 p-1 text-center">Nilai</th>
          <th className="border border-slate-400 p-1 text-center">Status</th>
        </tr>
      </thead>
      <tbody>
        {items.map((row, index) => (
          <tr key={offset + index}>
            <td className="border border-slate-400 p-1 text-center">{offset + index + 1}</td>
            <td className="break-words border border-slate-400 p-1">
              <div>{String(row.title || '')}</div>
              <div className="mt-0.5 text-[9px] text-slate-600">{String(row.subtest || 'Umum')}</div>
            </td>
            <td className="break-words border border-slate-400 p-1 text-center">{String(row.activity_type || '')}</td>
            <td className="border border-slate-400 p-1 text-center font-bold">{String(row.score ?? '')}</td>
            <td className="break-words border border-slate-400 p-1 text-center">{String(row.status || '')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  return layout === 'double'
    ? <div className="grid grid-cols-2 items-start gap-2">{columns.map((items, index) => <div key={index} className="min-w-0">{renderTable(items, index === 0 ? 0 : splitAt)}</div>)}</div>
    : renderTable(rows, 0)
}
