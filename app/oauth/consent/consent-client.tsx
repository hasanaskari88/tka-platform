"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"

type ConsentDetails = {
  authorization_id?: string
  redirect_url?: string
  redirect_uri?: string
  scope?: string
  client?: { name?: string }
}

export default function GrisanOAuthConsentClient({ authorizationId }: { authorizationId: string }) {
  const [details, setDetails] = useState<ConsentDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadAuthorization() {
      if (!authorizationId) {
        setError("Permintaan otorisasi tidak lengkap.")
        setLoading(false)
        return
      }

      const supabase = createClient()
      const { data: userData, error: userError } = await supabase.auth.getUser()

      if (!active) return
      if (userError || !userData.user) {
        const returnTo = "/oauth/consent?authorization_id=" + encodeURIComponent(authorizationId)
        window.location.replace("/login?redirect=" + encodeURIComponent(returnTo))
        return
      }

      const { data, error: detailsError } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId)
      if (!active) return

      if (detailsError || !data) {
        setError("Permintaan akses Grisan tidak dapat diverifikasi. Silakan mulai kembali dari website TKA.")
        setLoading(false)
        return
      }

      if (!("authorization_id" in data) && "redirect_url" in data && typeof data.redirect_url === "string") {
        window.location.replace(data.redirect_url)
        return
      }

      setDetails(data as ConsentDetails)
      setLoading(false)
    }

    void loadAuthorization()
    return () => { active = false }
  }, [authorizationId])

  async function decide(approve: boolean) {
    if (!authorizationId || busy) return
    setBusy(true)
    setError(null)

    const supabase = createClient()
    const result = approve
      ? await supabase.auth.oauth.approveAuthorization(authorizationId)
      : await supabase.auth.oauth.denyAuthorization(authorizationId)

    if (result.error || !result.data?.redirect_url) {
      setError("Pilihan belum berhasil diproses. Silakan coba kembali.")
      setBusy(false)
      return
    }

    window.location.assign(result.data.redirect_url)
  }

  if (loading) {
    return <main className="min-h-screen grid place-items-center bg-slate-100 p-4"><p className="text-sm font-semibold text-slate-600">Memeriksa permintaan akses...</p></main>
  }

  return (
    <main className="min-h-screen grid place-items-center bg-slate-100 p-4 font-sans">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Persetujuan akun</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">Masuk ke Grisan Universe</h1>
        {error ? (
          <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
        ) : details ? (
          <>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Grisan Universe meminta izin menggunakan identitas akun TKA Anda agar skor dan riwayat permainan tersimpan pada profil pemain yang sama.
            </p>
            <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm">
              <p><span className="font-semibold text-slate-500">Aplikasi</span><br /><span className="font-bold text-slate-900">{details.client?.name || "Grisan Universe"}</span></p>
              {details.redirect_uri ? <p className="mt-3 break-all"><span className="font-semibold text-slate-500">Alamat kembali</span><br /><span className="text-slate-700">{details.redirect_uri}</span></p> : null}
              {details.scope ? <div className="mt-3"><span className="font-semibold text-slate-500">Data yang diminta</span><ul className="mt-1 list-inside list-disc text-slate-700">{details.scope.split(" ").filter(Boolean).map(scope => <li key={scope}>{scope}</li>)}</ul></div> : null}
            </div>
            <p className="mt-4 text-xs leading-5 text-slate-500">Password TKA tidak dibagikan kepada Grisan. Anda dapat menolak permintaan ini kapan saja.</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" disabled={busy} onClick={() => void decide(false)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Tolak</button>
              <button type="button" disabled={busy} onClick={() => void decide(true)} className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? "Memproses..." : "Izinkan"}</button>
            </div>
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-600">Tidak ada permintaan otorisasi aktif.</p>
        )}
        <p className="mt-6 text-center text-xs text-slate-400">TKA tetap menjadi akun utama Anda.</p>
      </section>
    </main>
  )
}
