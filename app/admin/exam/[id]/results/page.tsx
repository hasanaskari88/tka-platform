'use client'

import { useEffect, useState, useRef, Suspense } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import MathRenderer from '@/components/MathRenderer'
import RichTextEditor from '@/components/editor/RichTextEditor'
import Link from 'next/link'
import * as XLSX from 'xlsx'
import { sendStudentPublications } from '@/lib/publications/service'
import { buildAnswerImageCursorFilter, buildExamSessionCursorFilter, fetchAllAnswerImagesByCursor, fetchAllByExamSessionCursor, fetchRowsInChunks } from '@/lib/exams/paginate-exam-results'

// 🖼️ KOMPONEN SMART LOGO BERBASIS REACT STATE
function SmartLogo({
  candidates,
  alt,
  fallbackText,
  className = 'w-16 h-16 object-contain shrink-0',
  fallbackClassName = 'w-16 h-16 bg-indigo-700 text-white font-black text-xl flex items-center justify-center rounded-2xl shrink-0',
}: {
  candidates: string[]
  alt: string
  fallbackText: string
  className?: string
  fallbackClassName?: string
}) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [failedAll, setFailedAll] = useState(false)

  const handleImgError = () => {
    if (currentIndex < candidates.length - 1) {
      setCurrentIndex((prev) => prev + 1)
    } else {
      setFailedAll(true)
    }
  }

  if (failedAll) {
    return <div className={fallbackClassName}>{fallbackText}</div>
  }

  return (
    <img
      src={candidates[currentIndex]}
      alt={alt}
      className={className}
      onError={handleImgError}
    />
  )
}

// Jawaban dianggap terkirim jika ada isi selain markup kosong/spasi.
// Tanda baca dan teks tidak lazim tetap dihitung sebagai jawaban.
function hasSubmittedAnswer(value: any): boolean {
  if (value === null || value === undefined) return false
  if (Array.isArray(value)) return value.some((item) => hasSubmittedAnswer(item))
  if (typeof value === 'object') return Object.values(value).some((item) => hasSubmittedAnswer(item))
  const text = String(value)
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<\/p>|<\/div>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/[\u00a0\u200B-\u200D\uFEFF]/g, '')
    .trim()
  return text.length > 0
}

function normalizeGradingAnswerContent(value: any): string {
  const raw = Array.isArray(value) ? value.join(', ') : String(value ?? '')
  if (!raw.trim()) return ''

  // Konten HTML dari editor siswa dipertahankan agar formatnya dapat dibaca Tiptap.
  // Jawaban teks lama dibungkus sebagai paragraf dan di-escape agar tidak dianggap markup.
  if (/<[a-z][^>]*>/i.test(raw)) return raw

  const escaped = raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\r\n?/g, '\n')
    .replace(/\n/g, '<br>')

  return '<p>' + escaped + '</p>'
}

function evaluateAnswer(q: any, rawAns: any) {
  if (rawAns === null || rawAns === undefined || rawAns === '') {
    return { isCorrect: false, isUnanswered: true, isEssay: q.question_type === 'essay' || q.question_type === 'uraian', ratio: 0, userChoices: [], displayVal: 'Kosong' }
  }

  let parsed = rawAns
  if (typeof rawAns === 'string') {
    const trimmed = rawAns.trim()
    if (
      (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"'))
    ) {
      try {
        parsed = JSON.parse(trimmed)
      } catch (e) {
        parsed = trimmed
      }
    }
  }

  const qType = q.question_type || 'multiple_choice'

  if (qType === 'essay' || qType === 'uraian') {
    const textAns = typeof parsed === 'string' ? parsed.trim() : String(parsed || '').trim()
    // Keberadaan jawaban ditentukan dari konten yang benar-benar dikirim,
    // bukan penilaian semantik. Tanda baca tetap dihitung sebagai jawaban.
    const isAnswered = hasSubmittedAnswer(parsed)
    return {
      isCorrect: false,
      isUnanswered: !isAnswered,
      isEssay: true,
      ratio: 0,
      userChoices: isAnswered ? [textAns] : [],
      displayVal: isAnswered ? textAns : 'Kosong'
    }
  }

  if (qType === 'multiple_choice') {
    const correctOpt = String(q.correct_option ?? q.correct_answer ?? q.correct_key ?? q.answer ?? '').trim().toUpperCase()
    const userChoice = String(parsed || '').trim().toUpperCase()
    const isCorrect = userChoice !== '' && userChoice === correctOpt
    return {
      isCorrect,
      isUnanswered: !userChoice,
      isEssay: false,
      ratio: isCorrect ? 1 : 0,
      userChoices: userChoice ? [userChoice] : [],
      displayVal: userChoice || 'Kosong'
    }
  }

  if (qType === 'complex_multiple_choice') {
    let correctKeys: string[] = []
    if (Array.isArray(q.correct_answers)) {
      correctKeys = q.correct_answers.map((k: any) => String(k).trim().toUpperCase())
    } else if (q.correct_option || q.correct_answer) {
      const str = String(q.correct_option ?? q.correct_answer)
      correctKeys = str.split(',').map((k) => k.trim().toUpperCase()).filter(Boolean)
    }

    let userKeys: string[] = []
    if (Array.isArray(parsed)) {
      userKeys = parsed.map((k: any) => String(k).trim().toUpperCase())
    } else if (typeof parsed === 'string' && parsed) {
      userKeys = parsed.split(',').map((k) => k.trim().toUpperCase()).filter(Boolean)
    }

    if (userKeys.length === 0) {
      return { isCorrect: false, isUnanswered: true, isEssay: false, ratio: 0, userChoices: [], displayVal: 'Kosong' }
    }

    const correctUserChoices = userKeys.filter((k) => correctKeys.includes(k)).length
    const wrongUserChoices = userKeys.filter((k) => !correctKeys.includes(k)).length
    const ratio =
      correctKeys.length > 0
        ? Math.max(0, correctUserChoices - wrongUserChoices) / correctKeys.length
        : 0

    return {
      isCorrect: ratio === 1,
      isUnanswered: false,
      isEssay: false,
      ratio,
      userChoices: userKeys,
      displayVal: userKeys.join(', ')
    }
  }

  if (qType === 'true_false_matrix') {
    const correctObj: { [key: string]: string } = q.correct_answers || {}
    const userObj = typeof parsed === 'object' && !Array.isArray(parsed) && parsed !== null ? parsed : {}

    const statementIds = Object.keys(correctObj)
    if (statementIds.length === 0) return { isCorrect: false, isUnanswered: true, isEssay: false, ratio: 0, userChoices: [], displayVal: 'Kosong' }

    let correctRows = 0
    let attemptedRows = 0
    statementIds.forEach((sId) => {
      if (userObj[sId]) attemptedRows++
      if (String(userObj[sId]).trim().toLowerCase() === String(correctObj[sId]).trim().toLowerCase()) {
        correctRows++
      }
    })

    if (attemptedRows === 0) return { isCorrect: false, isUnanswered: true, isEssay: false, ratio: 0, userChoices: [], displayVal: 'Kosong' }

    const ratio = correctRows / statementIds.length
    return {
      isCorrect: ratio === 1,
      isUnanswered: false,
      isEssay: false,
      ratio,
      userChoices: Object.values(userObj).map((v: any) => String(v).trim()),
      displayVal: `Benar ${correctRows}/${statementIds.length}`
    }
  }

  return { isCorrect: false, isUnanswered: true, isEssay: false, ratio: 0, userChoices: [], displayVal: 'Kosong' }
}

// 🟢 INTERFACE PENGATURAN DOKUMEN & TANDA TANGAN
interface DocumentSettings {
  schoolName: string
  schoolAddress: string
  certificateTitle: string
  issuePlace: string
  issueDate: string
  kkmTarget: number
  signatoryType: 'both' | 'principal_only' | 'teacher_only'
  includeParentSign: boolean
  principalName: string
  principalNip: string
  teacherName: string
  teacherNip: string
}

function ExamResultsContent() {
  const params = useParams()
  const examId = params?.id as string
  const searchParams = useSearchParams()
  const autoOpenedSession = useRef<string | null>(null)
  const answerPhotoLoadRef = useRef<string | null>(null)

  const [exam, setExam] = useState<any>(null)
  const [questions, setQuestions] = useState<any[]>([])
  const [sessions, setSessions] = useState<any[]>([])
  const [itemAnalysisList, setItemAnalysisList] = useState<any[]>([])
  const [showItemAnalysis, setShowItemAnalysis] = useState(false)
  const [showItemAnswerKey, setShowItemAnswerKey] = useState(false)
  const [showParticipantList, setShowParticipantList] = useState(true)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const refreshInFlightRef = useRef(false)
  const lastAnswerSyncAtRef = useRef<string | null>(null)
  const profileCacheRef = useRef<Map<string, any>>(new Map())
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'completed' | 'ongoing' | 'paused'>('ALL')

  // State Tab Utama
  const [mainActiveTab, setMainActiveTab] = useState<
      'recap' | 'grading' | 'settings'
    >('recap')
    
    const [gradingSelectedSession, setGradingSelectedSession] = useState<any | null>(null)
  const [previewDocType, setPreviewDocType] = useState<'raport' | 'certificate'>('raport')

  // Filter Kelas & Bulk Modal
  const [filterClass, setFilterClass] = useState('ALL')
  const [assignedClassCodes, setAssignedClassCodes] = useState<string[]>([])
  const classFilterInitializedRef = useRef(false)
  const [showBulkRaporModal, setShowBulkRaporModal] = useState<boolean>(false)
  const [showBulkCertModal, setShowBulkCertModal] = useState<boolean>(false) // 👈 TAMBAHKAN BARIS INI

  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([])
  const [isDeleting, setIsDeleting] = useState(false)

  const [sortByStudent, setSortByStudent] = useState<'score' | 'name' | 'class' | 'date' | 'status' | 'duration' | 'progress' | 'correct'>('score')
  const [sortOrderStudent, setSortOrderStudent] = useState<'asc' | 'desc'>('desc')

  const [sortByItem, setSortByItem] = useState<'no' | 'accuracy'>('no')
  const [sortOrderItem, setSortOrderItem] = useState<'asc' | 'desc'>('asc')

  // State Modal Review & Penilaian Guru (Essay + Bonus + Override)
  const [selectedSessionForDetail, setSelectedSessionForDetail] = useState<any | null>(null)
  // Mode tampilan penilaian manual
  const [gradingMode, setGradingMode] = useState<'student' | 'question'>('student')
    // Filter jenis soal pada Mode per Peserta
  const [gradingQuestionFilter, setGradingQuestionFilter] = useState<
    'all' | 'essay' | 'multiple_choice' | 'complex_multiple_choice' | 'true_false_matrix'
  >('essay')
  const [gradingStatusFilter, setGradingStatusFilter] = useState<
  'all' | 'wrong' | 'low' | 'ungraded' | 'maximum'
  >('all')
    // Posisi peserta yang sedang dinilai
  const [gradingSessionIndex, setGradingSessionIndex] = useState(0)
    // Posisi soal uraian yang sedang dinilai pada Mode per Soal
  const [gradingQuestionIndex, setGradingQuestionIndex] = useState(0)
  
// STATE KHUSUS MODE PENILAIAN PER SOAL
const [questionScores, setQuestionScores] = useState<Record<string, number>>({})
const [questionBonuses, setQuestionBonuses] = useState<Record<string, boolean>>({})
const [questionBonusAmount, setQuestionBonusAmount] = useState<number>(1)
const [questionGradingHasChanges, setQuestionGradingHasChanges] = useState(false)
const [questionBonusSettingsChanged, setQuestionBonusSettingsChanged] = useState(false)
const questionGradingTopRef = useRef<HTMLDivElement | null>(null)
const [isSavingQuestionScores, setIsSavingQuestionScores] = useState(false)

  // Panel pengaturan nilai akhir
  const [showScoreSettings, setShowScoreSettings] = useState(false)
  const [sessionAnswersMap, setSessionAnswersMap] = useState<{ [qId: string]: any }>({})
  const [sessionAnswerPhotos, setSessionAnswerPhotos] = useState<Record<string, { id: string; signedUrl: string; created_at: string }[]>>({})
  const [essayScores, setEssayScores] = useState<{ [qId: string]: number }>({})
  const [essayScoreTouched, setEssayScoreTouched] = useState<Record<string, boolean>>({})
  const [confirmDefaultEssayScore, setConfirmDefaultEssayScore] = useState<boolean>(false)
  const [essayBonuses, setEssayBonuses] = useState<{ [qId: string]: boolean }>({})
  const [aiEssaySuggestions, setAiEssaySuggestions] = useState<Record<string, { suggestedScore: number; maxScore: number; provider: string; feedback: string; strengths: string; improvements: string; error?: string }>>({})
  const [aiEssayLoading, setAiEssayLoading] = useState<Record<string, boolean>>({})
  const [bonusPoints, setBonusPoints] = useState<number>(0)
  const [isOverrideScore, setIsOverrideScore] = useState<boolean>(false)
  const [customFinalScore, setCustomFinalScore] = useState<number>(0)
  const [isSavingScore, setIsSavingScore] = useState<boolean>(false)
  const [gradingHasChanges, setGradingHasChanges] = useState(false)

  // State Cetak Sertifikat Single
  const [showPrintCertModal, setShowPrintCertModal] = useState<boolean>(false)
  const [publicationBusy, setPublicationBusy] = useState(false)
  const [publicationMessage, setPublicationMessage] = useState('')

  // 🟢 STATE PENGATURAN DOKUMEN & TANDA TANGAN
  const [docSettings, setDocSettings] = useState<DocumentSettings>({
    schoolName: 'SD NEGERI GETASAN',
    schoolAddress: 'Jl. P. Diponegoro Km 6, Desa Getasan, Kab. Semarang (50774)',
    certificateTitle: 'SERTIFIKAT CAPAIAN AKADEMIK',
    issuePlace: 'Getasan',
    issueDate: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }),
    kkmTarget: 70,
    signatoryType: 'both',
    includeParentSign: true,
    principalName: 'GIYANTO, S.Pd.',
    principalNip: '19670715 199903 1 006',
    teacherName: 'Hasan Askari, S.Pd.',
    teacherNip: '19880520 201201 1 002',
  })

  const SD_LOGO_CANDIDATES = [
    '/logo-sd-getasan.png',
    '/logo-sd-getasan.PNG',
    '/logo-sd-getasan.jpg',
    '/logo-sd-getasan.jpeg',
    '/logo-sd.png',
  ]

  const TKA_LOGO_CANDIDATES = [
    '/logo-tka.png',
    '/logo-tka.PNG',
    '/logo-tka.jpg',
    '/logo-tka.jpeg',
    '/logo-kemendikbud.png',
  ]

  // =========================================================================
  // 📌 FUNGSI UTAMA: LOAD DATA (MENGAMBIL & MENGOLAH DATA DARI SUPABASE)
  // =========================================================================
  const loadData = async (refreshOnly = false) => {
    // -----------------------------------------------------------------------
    // 🔹 SEKSI 1: VALIDASI KONEKSI & INISIALISASI SUPABASE
    // -----------------------------------------------------------------------
    if (!examId) return // Pembatalan jika ID Ujian tidak ditemukan di URL
    const syncStartedAt = new Date().toISOString()
    const supabase = createClient() // Inisialisasi client Supabase

    if (!refreshOnly) {
      // Penugasan wali kelas hanya menentukan filter prioritas awal.
      // Ini TIDAK membatasi akses: semua kelas tetap tersedia di pilihan filter.
      const { data: authData } = await supabase.auth.getUser()
      let currentTeacherClasses: string[] = []
  
      if (authData.user) {
        const { data: assignmentRows, error: assignmentError } = await supabase
          .from('teacher_signatories')
          .select('class_code')
          .eq('user_id', authData.user.id)
          .eq('position', 'class_teacher')
          .eq('is_active', true)
  
        if (!assignmentError) {
          currentTeacherClasses = Array.from(
            new Set(
              (assignmentRows || [])
                .map((row: any) => String(row.class_code || '').trim())
                .filter(Boolean)
            )
          )
        }
      }
  
      setAssignedClassCodes(currentTeacherClasses)
  
      // Satu kelas: pilih otomatis. Beberapa kelas: prioritaskan seluruh kelas tugas.
      // Akun tanpa penugasan tetap memulai dari semua kelas.
      if (!classFilterInitializedRef.current) {
        if (currentTeacherClasses.length === 1) {
          setFilterClass(currentTeacherClasses[0])
        } else if (currentTeacherClasses.length > 1) {
          setFilterClass('ASSIGNED')
        }
        classFilterInitializedRef.current = true
      }
  
    }

    // -----------------------------------------------------------------------
    // 🔹 SEKSI 2: QUERY DATA UTAMA DARI DATABASE (PARALEL/BERURUTAN)
    // -----------------------------------------------------------------------
    // 1. Ambil Informasi/Metadata Ujian (Judul, Subtes, dll)
    let examData: any = exam
    let questionData: any[] = questions

    if (!refreshOnly) {
      const { data: initialExamData, error: examError } = await supabase
        .from('exams')
        .select('*')
        .eq('id', examId)
        .single()
      if (examError) throw new Error(`Gagal memuat metadata ujian: ${examError.message}`)
      examData = initialExamData

      // Soal dan metadata relatif tetap; hanya dimuat pada pembukaan halaman.
      const questionResponse = await fetch(`/api/admin/exam/questions?examId=${encodeURIComponent(examId)}`, {
        method: 'GET',
        cache: 'no-store',
      })
      const questionPayload = await questionResponse.json().catch(() => null)
      if (!questionResponse.ok) {
        throw new Error(questionPayload?.error || 'Gagal memuat soal dan kunci jawaban.')
      }
      questionData = Array.isArray(questionPayload?.questions)
        ? questionPayload.questions
        : []
    }

    // 3. Ambil Sesi Pengerjaan Siswa (Diurutkan dari siswa yang terbaru selesai)
    const sessionData = await fetchAllByExamSessionCursor(async (cursor, pageSize) => {
      let query = supabase
        .from('exam_sessions')
        .select('id, user_id, status, score, start_time, end_time, submitted_at, completed_at, paused_at, paused_duration_seconds, bonus_points, score_override, sitting_label, recovery_review_required, created_at')
        .eq('exam_id', examId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(pageSize)

      const cursorFilter = buildExamSessionCursorFilter(cursor)
      if (cursorFilter) query = query.or(cursorFilter)

      return query
    }, 500).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`Gagal memuat sesi peserta: ${message}`)
    })

    // Profil dibatasi hanya untuk peserta pada paket ujian ini, bukan seluruh tabel profiles.
    const sessionIds = (sessionData || []).map((s) => s.id)
    const participantIds = Array.from(new Set(
      (sessionData || []).map((s) => s.user_id).filter(Boolean)
    ))
    // Pada reload, profil yang sudah tersimpan di cache tidak diminta ulang.
    // Hanya peserta baru yang profilnya belum tersedia yang perlu diambil.
    const profileIdsToFetch = refreshOnly
      ? participantIds.filter((userId) => !profileCacheRef.current.has(userId))
      : participantIds
    let profileData: any[] = []
    if (profileIdsToFetch.length > 0) {
      profileData = await fetchRowsInChunks(
        profileIdsToFetch,
        (profileChunk) => supabase
          .from('profiles')
          .select('id, full_name, username, class_code')
          .in('id', profileChunk),
        200
      ).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(`Gagal memuat profil peserta: ${message}`)
      })
    }

    // 5. Muat jawaban dengan batas halaman. Saat reload, ambil hanya baris baru/berubah
    // berdasarkan updated_at; jawaban sesi baru tetap dimuat lengkap.
    const answerData: any[] = []
    const answerPageSize = 500
    const previousSessionIds = new Set(sessions.map((s) => s.id))
    const mergedAnswers = new Map<string, any>()

    if (refreshOnly) {
      sessions.forEach((session) => {
        (session.rawAnswers || []).forEach((answer: any) => {
          if (sessionIds.includes(session.id)) {
            mergedAnswers.set(`${answer.session_id}:${answer.question_id}`, answer)
          }
        })
      })
    }

    const overlapFrom = lastAnswerSyncAtRef.current
      ? new Date(new Date(lastAnswerSyncAtRef.current).getTime() - 2000).toISOString()
      : null

    for (const sessionId of sessionIds) {
      const isNewSession = !refreshOnly || !previousSessionIds.has(sessionId)
      let answerOffset = 0
      let hasMoreAnswers = true

      while (hasMoreAnswers) {
        let answerQuery = supabase
          .from('answers')
          .select('id, session_id, question_id, user_answer, selected_answers, selected_option, teacher_score, teacher_bonus, updated_at')
          .eq('session_id', sessionId)
          .order('question_id', { ascending: true })
          .range(answerOffset, answerOffset + answerPageSize - 1)

        if (refreshOnly && !isNewSession && overlapFrom) {
          answerQuery = answerQuery.gte('updated_at', overlapFrom)
        }

        const { data: answerPage, error: answerPageError } = await answerQuery
        if (answerPageError) {
          throw new Error(
            `Gagal memuat jawaban peserta (sesi ${sessionId}, baris mulai ${answerOffset}): ${answerPageError.message}`
          )
        }

        const currentPage = answerPage || []
        currentPage.forEach((answer: any) => {
          mergedAnswers.set(`${answer.session_id}:${answer.question_id}`, answer)
        })
        hasMoreAnswers = currentPage.length === answerPageSize
        answerOffset += answerPageSize
      }
    }

    answerData.push(...mergedAnswers.values())

    console.info(
      refreshOnly
        ? `[Hasil Ujian] Reload selektif: ${answerData.length} jawaban tersinkron untuk ${sessionIds.length} sesi.`
        : `[Hasil Ujian] Berhasil memuat ${answerData.length} jawaban dari ${sessionIds.length} sesi.`
    )

    // -----------------------------------------------------------------------
    // 🔹 SEKSI 3: PEMBUATAN STRUKTUR PETA MEMORI (MAP LOOKUP O(1))
    // -----------------------------------------------------------------------
    // Memetakan Data Profil berdasarkan `user_id` agar pencarian data siswa cepat
    const profileMap = profileCacheRef.current
    profileData.forEach((p) => profileMap.set(p.id, p))

    // Memetakan Rincian Jawaban berdasarkan `session_id` pengerjaan
    const answerMap = new Map<string, any[]>()
    if (answerData) {
      answerData.forEach((ans) => {
        if (!answerMap.has(ans.session_id)) {
          answerMap.set(ans.session_id, [])
        }
        answerMap.get(ans.session_id)?.push(ans)
      })
    }

    // -----------------------------------------------------------------------
    // 🔹 SEKSI 4: PEMROSESAN NILAI & PERHITUNGAN SESI SISWA (PROCESSED SESSIONS)
    // -----------------------------------------------------------------------
    const processedSessions = (sessionData || []).map((session) => {
      // a. Ambil profil siswa (Gunakan Fallback default jika siswa anonim/tamu)
      const student = profileMap.get(session.user_id) || {
        full_name: 'Siswa / Tamu',
        username: 'guest',
        class_code: '-',
      }

      // b. Ambil rincian jawaban siswa untuk sesi ini
      const userAnswers = answerMap.get(session.id) || []
      const totalQ = questionData ? questionData.length : 0

      let correctCount = 0
      let totalPointsEarned = 0
      let totalMaxPoints = 0
      let autoPointsEarned = 0
      let autoMaxPoints = 0
      let pendingEssayCount = 0

      // Essay yang belum dinilai dikeluarkan sepenuhnya dari nilai sementara.
      // Nilai sementara hanya memakai bobot soal non-essay.
      if (questionData && questionData.length > 0) {
        questionData.forEach((q) => {
          const qMaxScore = Number(q.max_score) || 1
          totalMaxPoints += qMaxScore

          const ans = userAnswers.find((a) => a.question_id === q.id)
          const rawChoice = ans ? (ans.user_answer ?? ans.selected_answers ?? ans.selected_option) : null
          const evalRes = evaluateAnswer(q, rawChoice)
          const qType = q.question_type || 'multiple_choice'

          if (qType === 'essay' || qType === 'uraian') {
            const hasEssayAnswer = !evalRes.isUnanswered
            if (hasEssayAnswer && (ans?.teacher_score === null || ans?.teacher_score === undefined)) {
              pendingEssayCount += 1
              return
            }
            const essayScore = ans?.teacher_score !== undefined && ans?.teacher_score !== null
              ? Number(ans.teacher_score)
              : 0
            const essayPoints = Math.min(qMaxScore, Math.max(0, essayScore + (Number(ans?.teacher_bonus) || 0)))
            totalPointsEarned += essayPoints
            if (essayScore > 0) correctCount += 1
          } else {
            autoMaxPoints += qMaxScore
            const autoPoints = (Number(evalRes.ratio) || 0) * qMaxScore
            autoPointsEarned += autoPoints
            totalPointsEarned += autoPoints
            if (evalRes.isCorrect) correctCount += 1
          }
        })
      }

      const isProvisional = pendingEssayCount > 0
      const temporaryScore = autoMaxPoints > 0
        ? Math.round((autoPointsEarned / autoMaxPoints) * 100)
        : 0
      const calculatedFinalScore = totalMaxPoints > 0
        ? Math.round((totalPointsEarned / totalMaxPoints) * 100)
        : 0
      const finalScore =
        session.score_override !== undefined && session.score_override !== null
          ? Number(session.score_override)
          : Math.min(100, Math.max(0, (isProvisional ? temporaryScore : calculatedFinalScore) + (Number(session.bonus_points) || 0)))

      const finishTime = session.end_time || session.submitted_at || session.completed_at || null
      const startTime = session.start_time || null
      const startTimeMs = startTime ? new Date(startTime).getTime() : NaN
      const finishTimeMs = finishTime ? new Date(finishTime).getTime() : Date.now()
      const pausedAtMs = session.status === 'paused' && session.paused_at
        ? new Date(session.paused_at).getTime()
        : NaN
      const totalPausedSeconds =
        (Number(session.paused_duration_seconds) || 0) +
        (Number.isFinite(pausedAtMs) ? Math.max(0, (Date.now() - pausedAtMs) / 1000) : 0)
      const durationSeconds = Number.isFinite(startTimeMs)
        ? Math.max(0, Math.floor((finishTimeMs - startTimeMs) / 1000 - totalPausedSeconds))
        : null
      const formatDuration = (seconds: number | null) => {
        if (seconds === null) return '-'
        const hours = Math.floor(seconds / 3600)
        const minutes = Math.floor((seconds % 3600) / 60)
        const remainingSeconds = seconds % 60
        if (hours > 0) return `${hours}j ${minutes}m`
        if (minutes > 0) return `${minutes}m ${remainingSeconds}dtk`
        return `${remainingSeconds}dtk`
      }
      const answeredCount = (questionData || []).filter((q) => {
        const answer = userAnswers.find((a) => a.question_id === q.id)
        const rawAnswer = answer
          ? (answer.user_answer ?? answer.selected_answers ?? answer.selected_option)
          : null
        return !evaluateAnswer(q, rawAnswer).isUnanswered
      }).length

      // f. Kembalikan objek data siswa yang rapi untuk tabel rekapitulasi
      return {
        id: session.id,
        user_id: session.user_id,
        // Data pengaturan nilai yang tersimpan
        bonus_points: Number(session.bonus_points) || 0,
        score_override: session.score_override ?? null,
        recovery_review_required: Boolean(session.recovery_review_required),

        full_name: student.full_name,
        username: student.username,
        class_code: student.class_code || '-',
        status: session.status || 'ongoing',
        sitting_label: session.sitting_label ?? null,
        completed_at: finishTime,
        start_time: startTime,
        duration_seconds: durationSeconds,
        duration_label: formatDuration(durationSeconds),
        answered_count: answeredCount,
        correct_count: correctCount,
        total_questions: totalQ,
        earned_score: Math.round(finalScore),
        accuracy_percentage: Math.round(finalScore),
        is_provisional: isProvisional,
        temporary_score: Math.min(100, Math.max(0, temporaryScore + (Number(session.bonus_points) || 0))),
        final_score: isProvisional
          ? null
          : Math.min(100, Math.max(0, calculatedFinalScore + (Number(session.bonus_points) || 0))),
        pending_essay_count: pendingEssayCount,
        stored_score: Number(session.score) || 0,
        rawAnswers: userAnswers,
      }
    })

    const totalParticipants = processedSessions.length

    // -----------------------------------------------------------------------
    // 🔹 SEKSI 5: ANALISIS BUTIR SOAL, SEBARAN OPSI & DAYA BEDA (ITEM ANALYSIS)
    // -----------------------------------------------------------------------
    const analysisList = (questionData || []).map((q, qIdx) => {
      // 1. Urutkan siswa dari nilai tertinggi ke terendah untuk membagi Kelompok Atas & Bawah (27%)
      const sortedByScoreDesc = [...processedSessions].sort((a, b) => b.earned_score - a.earned_score)
      const N = sortedByScoreDesc.length
      const groupSize = Math.max(1, Math.floor(N * 0.27))
      const upperGroup = sortedByScoreDesc.slice(0, groupSize)
      const lowerGroup = sortedByScoreDesc.slice(Math.max(0, N - groupSize))

      let upperCorrect = 0
      let lowerCorrect = 0

      // Hitung berapa banyak siswa kelompok atas & bawah yang menjawab soal ini dengan benar
      if (answerData) {
        answerData.forEach((ans) => {
          if (ans.question_id === q.id) {
            const rawChoice = ans.user_answer ?? ans.selected_answers ?? ans.selected_option
            const { isCorrect } = evaluateAnswer(q, rawChoice)

            if (isCorrect) {
              if (upperGroup.some((s) => s.id === ans.session_id)) upperCorrect++
              if (lowerGroup.some((s) => s.id === ans.session_id)) lowerCorrect++
            }
          }
        })
      }

      // Rumus Indeks Daya Beda D = (UpperCorrect - LowerCorrect) / N_kelompok
      const discriminationIndexVal = groupSize > 0 ? (upperCorrect - lowerCorrect) / groupSize : 0
      const discriminationPercent = Math.round(discriminationIndexVal * 100)

      // 2. Hitung Sebaran Opsi Jawaban (A, B, C, D, Kosong) & Pengecoh Utama (Distraktor)
      let correctAnswersCount = 0
      let answeredCount = 0
      const optionCounts: { [key: string]: number } = { A: 0, B: 0, C: 0, D: 0, Kosong: 0 }

      let correctOptDisplay = ''
      if (q.question_type === 'complex_multiple_choice') {
        correctOptDisplay = Array.isArray(q.correct_answers) ? q.correct_answers.join(',') : String(q.correct_option ?? q.correct_answer ?? '').trim().toUpperCase()
      } else if (q.question_type === 'true_false_matrix') {
        correctOptDisplay = 'Matriks'
      } else if (q.question_type === 'essay' || q.question_type === 'uraian') {
        correctOptDisplay = 'ESSAY'
      } else {
        correctOptDisplay = String(q.correct_option ?? q.correct_answer ?? 'A').trim().toUpperCase()
      }

      if (answerData) {
        answerData.forEach((ans) => {
          if (ans.question_id === q.id) {
            const rawChoice = ans.user_answer ?? ans.selected_answers ?? ans.selected_option
            const { isCorrect, isUnanswered, userChoices } = evaluateAnswer(q, rawChoice)

            if (isCorrect) correctAnswersCount += 1
            if (!isUnanswered) answeredCount += 1

            if (userChoices.length > 0) {
              userChoices.forEach((choice) => {
                const upperChoice = String(choice).toUpperCase()
                if (['A', 'B', 'C', 'D'].includes(upperChoice)) {
                  optionCounts[upperChoice] = (optionCounts[upperChoice] || 0) + 1
                } else if (['BENAR', 'SALAH'].includes(upperChoice)) {
                  optionCounts[upperChoice] = (optionCounts[upperChoice] || 0) + 1
                }
              })
            } else {
              optionCounts['Kosong'] = (optionCounts['Kosong'] || 0) + 1
            }
          }
        })
      }

      const wrongAnswersCount = totalParticipants - correctAnswersCount
      const accuracyRate = totalParticipants > 0 ? Math.round((correctAnswersCount / totalParticipants) * 100) : 0

      // Cari opsi jawaban mana selain kunci yang paling banyak dipilih siswa (Distraktor Terkuat)
      let topDistractorKey = '-'
      let maxDistractorCount = 0

      Object.keys(optionCounts).forEach((optKey) => {
        if (!correctOptDisplay.includes(optKey) && optKey !== 'Kosong') {
          if (optionCounts[optKey] > maxDistractorCount) {
            maxDistractorCount = optionCounts[optKey]
            topDistractorKey = optKey
          }
        }
      })

      // 3. Klasifikasi Tingkat Kesulitan Soal Berdasarkan Persentase Akurasi Jawaban Benar
      let difficultyLabel = 'Sedang'
      let difficultyBadge = 'bg-amber-50 text-amber-700 border-amber-200'

      if (q.question_type === 'essay' || q.question_type === 'uraian') {
        difficultyLabel = 'Soal Essay'
        difficultyBadge = 'bg-indigo-50 text-indigo-700 border-indigo-200'
      } else if (accuracyRate >= 80) {
        difficultyLabel = 'Sangat Mudah'
        difficultyBadge = 'bg-emerald-50 text-emerald-700 border-emerald-200'
      } else if (accuracyRate >= 60) {
        difficultyLabel = 'Mudah'
        difficultyBadge = 'bg-teal-50 text-teal-700 border-teal-200'
      } else if (accuracyRate >= 40) {
        difficultyLabel = 'Sedang'
        difficultyBadge = 'bg-amber-50 text-amber-700 border-amber-200'
      } else {
        difficultyLabel = 'Sulit / Perlu Evaluasi'
        difficultyBadge = 'bg-rose-50 text-rose-700 border-rose-200'
      }

      return {
        question_no: qIdx + 1,
        question_id: q.id,
        question_type: q.question_type || 'multiple_choice',
        question_text: q.question_text || '',
        correct_option: correctOptDisplay,
        max_score: q.max_score || 1,
        correct_count: correctAnswersCount,
        answeredCount,
        wrong_count: wrongAnswersCount,
        accuracy_rate: accuracyRate,
        discriminationPercent,
        optionCounts,
        topDistractorKey: maxDistractorCount > 0 ? topDistractorKey : 'Tidak ada',
        maxDistractorCount,
        difficultyLabel,
        difficultyBadge,
      }
    })

    // -----------------------------------------------------------------------
    // 🔹 SEKSI 6: UPDATE STATE REACT HINGGA MEMATIKAN SPINNER LOADING
    // -----------------------------------------------------------------------
    if (examData) setExam(examData)
    if (questionData) setQuestions(questionData)
    setSessions(processedSessions)
    setItemAnalysisList(analysisList)
    lastAnswerSyncAtRef.current = syncStartedAt
    setLoading(false) // Mematikan status loading pada antarmuka
    setRefreshing(false)
  }

  // Reload manual: sesi diperiksa ulang, jawaban hanya mengambil perubahan sejak sinkronisasi terakhir.
  // Soal/metadata tidak diunduh ulang. Satu proses reload aktif pada satu waktu.
  const refreshData = async () => {
    if (refreshInFlightRef.current) return
    refreshInFlightRef.current = true
    setRefreshing(true)
    try {
      await loadData(true)
    } catch (error) {
      console.error('[Hasil Ujian] Reload selektif gagal:', error)
      window.alert(error instanceof Error ? error.message : 'Gagal memperbarui data hasil ujian.')
    } finally {
      refreshInFlightRef.current = false
      setRefreshing(false)
    }
  }

  // -------------------------------------------------------------------------
  // 🔹 SEKSI 7: TRIGGER AUTOMATIS SAAT HALAMAN DIBUKA / EXAM ID BERUBAH
  // -------------------------------------------------------------------------
  useEffect(() => {
    loadData().catch((error) => {
      console.error('[Hasil Ujian] Gagal memuat data:', error)
      setLoading(false)
      window.alert(error instanceof Error ? error.message : 'Gagal memuat data hasil ujian.')
    })
  }, [examId])

  // Nilai sementara hanya memakai soal non-essay. Essay tidak masuk
  // pembilang maupun penyebut sampai guru menetapkan nilai.
  const calculateTemporaryScore = (
    answersMap: { [qId: string]: any },
    bonus: number = 0
  ) => {
    let earned = 0
    let maximum = 0
    questions.forEach((q) => {
      const type = q.question_type || 'multiple_choice'
      if (type === 'essay' || type === 'uraian') return
      const qMax = Number(q.max_score) || 1
      maximum += qMax
      const result = evaluateAnswer(q, answersMap[q.id])
      earned += (Number(result.ratio) || 0) * qMax
    })
    const base = maximum > 0 ? Math.round((earned / maximum) * 100) : 0
    return Math.min(100, Math.max(0, base + bonus))
  }

  // Nilai final menghitung seluruh bobot soal setelah essay dinilai.
  const calculateAutoScore = (
    answersMap: { [qId: string]: any },
    currentEssayScores: { [qId: string]: number },
    bonus: number = 0,
    currentEssayBonuses: { [qId: string]: number | boolean } = {}
  ) => {
    let totalPoints = 0
    let maxPoints = 0
    questions.forEach((q) => {
      const qMax = Number(q.max_score) || 1
      maxPoints += qMax
      const type = q.question_type || 'multiple_choice'
      if (type === 'essay' || type === 'uraian') {
        const manualScore = currentEssayScores[q.id] !== undefined ? Number(currentEssayScores[q.id]) : 0
        const bonusValue = currentEssayBonuses[q.id] ? 1 : 0
        totalPoints += Math.min(qMax, Math.max(0, manualScore) + bonusValue)
      } else {
        const result = evaluateAnswer(q, answersMap[q.id])
        totalPoints += (Number(result.ratio) || 0) * qMax
      }
    })
    const base = maxPoints > 0 ? Math.round((totalPoints / maxPoints) * 100) : 0
    return Math.min(100, Math.max(0, base + bonus))
  }

const essayQuestions = questions.filter((q) => {
  const type = q.question_type || 'multiple_choice'
  return type === 'essay' || type === 'uraian'
})


const getFilteredGradingQuestions = () => {
  return questions.filter((q) => {
    const type = q.question_type || 'multiple_choice'
    const isEssay = type === 'essay' || type === 'uraian'
    const qMax = Number(q.max_score) || 1

    // FILTER JENIS SOAL
    if (gradingQuestionFilter === 'essay' && !isEssay) return false

    if (
      gradingQuestionFilter !== 'all' &&
      gradingQuestionFilter !== 'essay' &&
      type !== gradingQuestionFilter
    ) {
      return false
    }

    // CARI NILAI YANG SUDAH TERSIMPAN
    const savedAnswer = selectedSessionForDetail?.rawAnswers?.find(
      (ans: any) => String(ans.question_id) === String(q.id)
    )

    const hasSavedScore =
      savedAnswer?.teacher_score !== null &&
      savedAnswer?.teacher_score !== undefined

    // STATUS ESSAY
    if (isEssay) {
      if (gradingStatusFilter === 'ungraded') return !hasSavedScore
      if (gradingStatusFilter === 'all') return true
      if (!hasSavedScore) return false

      const score = Number(savedAnswer.teacher_score)

      if (gradingStatusFilter === 'wrong') return score === 0
      if (gradingStatusFilter === 'low') return score > 0 && score < qMax
      if (gradingStatusFilter === 'maximum') return score >= qMax

      return true
    }

    // STATUS SOAL OTOMATIS
    const rawAns = sessionAnswersMap[q.id]
    const evalRes = evaluateAnswer(q, rawAns)
    const ratio = Number(evalRes.ratio) || 0
    
    if (gradingStatusFilter === 'ungraded') return false
    
    // Jawaban kosong tidak dimasukkan ke kategori salah
    if (evalRes.isUnanswered) return false
    
    // Salah sepenuhnya
    if (gradingStatusFilter === 'wrong') {
      return ratio === 0
    }
    
    // Benar sebagian
    if (gradingStatusFilter === 'low') {
      return ratio > 0 && ratio < 1
    }
    
    // Benar sepenuhnya
    if (gradingStatusFilter === 'maximum') {
      return ratio >= 1
    }

    return true
  })
}


  const handleOpenDetailModal = async (session: any) => {
    setEssayScoreTouched({})
    setConfirmDefaultEssayScore(false)
    answerPhotoLoadRef.current = session.id
    setSessionAnswerPhotos({})
    const map: { [key: string]: any } = {}
    const answerScoreMap: { [key: string]: number } = {}

    if (Array.isArray(session.rawAnswers)) {
      session.rawAnswers.forEach((ans: any) => {
        map[ans.question_id] = ans.user_answer ?? ans.selected_answers ?? ans.selected_option
        if (ans.teacher_score !== undefined && ans.teacher_score !== null) {
          answerScoreMap[ans.question_id] = Number(ans.teacher_score)
        }
      })
    }
    setSessionAnswersMap(map)

    const initialEssayScores: { [key: string]: number } = {}
    const initialEssayBonuses: { [key: string]: boolean } = {}
    questions.forEach((q) => {
      const qType = q.question_type || 'multiple_choice'
      if (qType !== 'essay' && qType !== 'uraian') return

      const savedScore = answerScoreMap[q.id]
      const rawAnswer = map[q.id]
      const hasAnswer = hasSubmittedAnswer(rawAnswer)

      // Jawaban essay yang belum dinilai bernilai 0 dalam nilai sementara.
      // Nilai 1 hanya diberikan jika guru mengaktifkan opsi penetapan otomatis.
      initialEssayScores[q.id] = savedScore !== undefined ? savedScore : 0
      const savedAnswer = (session.rawAnswers || []).find((ans: any) => String(ans.question_id) === String(q.id))
      initialEssayBonuses[q.id] = Number(savedAnswer?.teacher_bonus) > 0
    })

    setEssayScores(initialEssayScores)
    setEssayBonuses(initialEssayBonuses)
    const savedBonus = Number(session.bonus_points) || 0
    const overrideActive = session.score_override !== null && session.score_override !== undefined
    setBonusPoints(savedBonus)
    setIsOverrideScore(overrideActive)
    const autoCalculated = calculateAutoScore(map, initialEssayScores, savedBonus, initialEssayBonuses)
    setCustomFinalScore(overrideActive ? Number(session.score_override) : autoCalculated)

    const currentIndex = gradingSortedSessions.findIndex((s) => s.id === session.id)
    if (currentIndex >= 0) setGradingSessionIndex(currentIndex)
    setSelectedSessionForDetail(session)

    try {
      const supabase = createClient()
      const rows = await fetchAllAnswerImagesByCursor(async (cursor, pageSize) => {
        let query = supabase
          .from('answer_images')
          .select('id, question_id, storage_path, created_at')
          .eq('session_id', session.id)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .limit(pageSize)

        const cursorFilter = buildAnswerImageCursorFilter(cursor)
        if (cursorFilter) query = query.or(cursorFilter)
        return query
      }, 500)
      if (answerPhotoLoadRef.current !== session.id) return

      const grouped: Record<string, { id: string; signedUrl: string; created_at: string }[]> = {}
      for (let offset = 0; offset < rows.length; offset += 100) {
        const photoBatch = rows.slice(offset, offset + 100)
        const { data: signedRows, error: signedError } = await supabase.storage
          .from('student-answer-photos')
          .createSignedUrls(photoBatch.map((row: any) => row.storage_path), 60 * 60)
        if (signedError) throw signedError
        if (answerPhotoLoadRef.current !== session.id) return

        photoBatch.forEach((row: any, index: number) => {
          const signedUrl = signedRows?.[index]?.signedUrl
          if (!signedUrl) return
          if (!grouped[row.question_id]) grouped[row.question_id] = []
          grouped[row.question_id].push({ id: row.id, signedUrl, created_at: row.created_at })
        })
      }
      setSessionAnswerPhotos(grouped)

      // Foto jawaban tanpa nilai guru tetap menunggu penilaian dan bernilai 0 sementara.
      // Jangan mengisi nilai pratinjau 1 secara otomatis.
      setEssayScores(initialEssayScores)
      if (!overrideActive) {
        setCustomFinalScore(calculateAutoScore(map, initialEssayScores, savedBonus, initialEssayBonuses))
      }
    } catch (error) {
      console.error('Gagal memuat foto jawaban siswa:', error)
    }
  }

  useEffect(() => {
    if (!loading && searchParams.get('tab') === 'grading') {
      setMainActiveTab('grading')
      setGradingQuestionFilter('essay')
    }

    const targetSessionId = searchParams.get('sessionId')
    if (loading || !targetSessionId || autoOpenedSession.current === targetSessionId) return
    const targetSession = sessions.find((session) => session.id === targetSessionId)
    if (!targetSession) return
    autoOpenedSession.current = targetSessionId
    setMainActiveTab('grading')
    setGradingQuestionFilter('essay')
    handleOpenDetailModal(targetSession)
  }, [loading, sessions, questions, searchParams])

const goToGradingSession = (nextIndex: number) => {
  if (nextIndex < 0 || nextIndex >= gradingSortedSessions.length) return

  if (gradingHasChanges) {
    const confirmLeave = window.confirm(
      'Ada perubahan nilai yang belum disimpan. Jika berpindah peserta sekarang, perubahan tersebut akan hilang. Apakah Anda yakin ingin melanjutkan?'
    )

    if (!confirmLeave) return
  }

  const nextSession = gradingSortedSessions[nextIndex]

  setGradingHasChanges(false)
  setGradingSessionIndex(nextIndex)
  handleOpenDetailModal(nextSession)
}
  
  const handleEssayScoreChange = (qId: string, value: number, maxScore: number) => {
    const val = Math.max(0, Math.min(value, maxScore))
    const updatedEssayScores = { ...essayScores, [qId]: val }
    setEssayScores(updatedEssayScores)
    setEssayScoreTouched((current) => ({ ...current, [qId]: true }))
    setGradingHasChanges(true)

    if (!isOverrideScore) {
      const autoCalculated = calculateAutoScore(sessionAnswersMap, updatedEssayScores, bonusPoints, essayBonuses)
      setCustomFinalScore(autoCalculated)
    }
  }

  const requestAiEssaySuggestion = async (question: any, rawAnswer: any, maxScore: number) => {
    const questionId = String(question.id)
    setAiEssayLoading((current) => ({ ...current, [questionId]: true }))
    setAiEssaySuggestions((current) => ({ ...current, [questionId]: { ...(current[questionId] || { suggestedScore: 0, maxScore, provider: '', feedback: '', strengths: '', improvements: '' }), error: undefined } }))

    try {
      const answerText = typeof rawAnswer === 'string' ? rawAnswer : JSON.stringify(rawAnswer ?? '')
      const response = await fetch('/api/admin/ai/grade-essay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.question_text,
          answer: answerText,
          rubric: question.explanation || '',
          maxScore,
        }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'AI belum berhasil menilai jawaban.')
      setAiEssaySuggestions((current) => ({
        ...current,
        [questionId]: {
          suggestedScore: payload.suggestedScore,
          maxScore: payload.maxScore,
          provider: payload.provider,
          feedback: payload.feedback || '',
          strengths: payload.strengths || '',
          improvements: payload.improvements || '',
        },
      }))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal meminta saran skor AI.'
      setAiEssaySuggestions((current) => ({
        ...current,
        [questionId]: {
          ...(current[questionId] || { suggestedScore: 0, maxScore, provider: '', feedback: '', strengths: '', improvements: '' }),
          error: message,
        },
      }))
    } finally {
      setAiEssayLoading((current) => ({ ...current, [questionId]: false }))
    }
  }

  const handleBonusChange = (bonusVal: number) => {
    const val = Number(bonusVal) || 0
    setBonusPoints(val)
    setGradingHasChanges(true)
    if (!isOverrideScore) {
      const autoCalculated = calculateAutoScore(sessionAnswersMap, essayScores, val, essayBonuses)
      setCustomFinalScore(autoCalculated)
    }
  }

  const handleOverrideToggle = (checked: boolean) => {
    setIsOverrideScore(checked)
    setGradingHasChanges(true)
    if (!checked) {
      const autoCalculated = calculateAutoScore(sessionAnswersMap, essayScores, bonusPoints, essayBonuses)
      setCustomFinalScore(autoCalculated)
    }
  }

  
const handleSaveAssessment = async () => {
  if (!selectedSessionForDetail) return
  setGradingHasChanges(false)
  setIsSavingScore(true)

  const supabase = createClient()
  const requestedScore = Math.max(0, Math.min(100, Number(customFinalScore) || 0))
  const persistedEssayScores: Record<string, number> = {}
  const pendingAnsweredEssayIds: string[] = []
  const updatedAnswerRows: Record<string, any> = {}

  try {
    for (const q of essayQuestions) {
      const qId = String(q.id)
      const existingAnswer = (selectedSessionForDetail.rawAnswers || []).find(
        (answer: any) => String(answer.question_id) === qId
      )
      const existingScore = existingAnswer?.teacher_score
      const hasAnswer =
        hasSubmittedAnswer(sessionAnswersMap[qId]) ||
        (sessionAnswerPhotos[qId]?.length || 0) > 0
      const wasEdited = essayScoreTouched[qId] === true
      const shouldSetDefault =
        confirmDefaultEssayScore &&
        hasAnswer &&
        (existingScore === null || existingScore === undefined) &&
        !wasEdited

      let scoreToPersist: number | null =
        existingScore !== null && existingScore !== undefined
          ? Number(existingScore)
          : null

      if (wasEdited) {
        scoreToPersist = Math.max(0, Math.min(Number(q.max_score) || 1, Number(essayScores[qId]) || 0))
      } else if (shouldSetDefault) {
        scoreToPersist = 1
      }

      if (scoreToPersist !== null) {
        persistedEssayScores[qId] = scoreToPersist
      } else if (hasAnswer) {
        pendingAnsweredEssayIds.push(qId)
      }

      const bonusValue = essayBonuses[qId] ? 1 : 0
      const bonusChanged = Number(existingAnswer?.teacher_bonus || 0) !== bonusValue
      if (wasEdited || shouldSetDefault || bonusChanged) {
        const { error: answerError } = await supabase
          .from('answers')
          .upsert(
            {
              session_id: selectedSessionForDetail.id,
              question_id: qId,
              teacher_score: scoreToPersist,
              teacher_bonus: bonusValue,
            },
            { onConflict: 'session_id,question_id' }
          )
        if (answerError) throw answerError
        updatedAnswerRows[qId] = {
          ...existingAnswer,
          session_id: selectedSessionForDetail.id,
          question_id: qId,
          teacher_score: scoreToPersist,
          teacher_bonus: bonusValue,
        }
      } else if (existingAnswer) {
        updatedAnswerRows[qId] = existingAnswer
      }
    }

    const hasPendingAnsweredEssay = pendingAnsweredEssayIds.length > 0
    const temporaryScore = calculateTemporaryScore(sessionAnswersMap, bonusPoints)
    const calculatedFinalScore = calculateAutoScore(
      sessionAnswersMap,
      persistedEssayScores,
      bonusPoints,
      essayBonuses
    )
    // Saat essay masih menunggu, simpan nilai sementara dari soal non-essay.
    // Nilai final baru menjadi nilai resmi setelah seluruh essay terjawab dinilai.
    const newScore = isOverrideScore
      ? requestedScore
      : hasPendingAnsweredEssay
        ? temporaryScore
        : calculatedFinalScore

    const { error: sessionError } = await supabase
      .from('exam_sessions')
      .update({
        score: newScore,
        bonus_points: bonusPoints,
        score_override: isOverrideScore ? newScore : null
      })
      .eq('id', selectedSessionForDetail.id)
    if (sessionError) throw sessionError

    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== selectedSessionForDetail.id) return session
        const retainedRows = (session.rawAnswers || []).filter(
          (answer: any) => !Object.prototype.hasOwnProperty.call(updatedAnswerRows, String(answer.question_id))
        )
        return {
          ...session,
          score: newScore,
          stored_score: newScore,
          earned_score: newScore,
          accuracy_percentage: newScore,
          is_provisional: hasPendingAnsweredEssay && !isOverrideScore,
          temporary_score: temporaryScore,
          final_score: hasPendingAnsweredEssay && !isOverrideScore ? null : (isOverrideScore ? newScore : Math.min(100, Math.max(0, calculatedFinalScore))),
          pending_essay_count: pendingAnsweredEssayIds.length,
          bonus_points: bonusPoints,
          score_override: isOverrideScore ? newScore : null,
          rawAnswers: [...retainedRows, ...Object.values(updatedAnswerRows)],
        }
      })
    )

    alert(
      hasPendingAnsweredEssay && !isOverrideScore
        ? `✅ Nilai sementara ${selectedSessionForDetail.full_name} tersimpan: ${newScore}. Masih ada ${pendingAnsweredEssayIds.length} essay menunggu penilaian.`
        : `✅ Nilai final ${selectedSessionForDetail.full_name} berhasil diperbarui menjadi ${newScore}!`
    )
    setGradingHasChanges(false)
    setSelectedSessionForDetail(null)
  } catch (e: any) {
    alert(`Gagal menyimpan nilai: ${e.message}`)
  } finally {
    setIsSavingScore(false)
  }
}

// menampilkan nilai dan jawaban seluruh peserta
const getQuestionGradingData = () => {
  const currentQuestion = essayQuestions[gradingQuestionIndex]

  if (!currentQuestion) return []

  const rows = sortedSessions.map((session) => {
    const answer = (session.rawAnswers || []).find(
      (ans: any) => String(ans.question_id) === String(currentQuestion.id)
    )
    const rawAnswer = answer
      ? answer.user_answer ?? answer.selected_answers ?? answer.selected_option
      : null
    const hasAnswer = hasSubmittedAnswer(rawAnswer)
    const savedScore =
      answer?.teacher_score !== null && answer?.teacher_score !== undefined
        ? Number(answer.teacher_score)
        : null

    return {
      sessionId: session.id,
      fullName: session.full_name,
      classCode: session.class_code,
      answerId: answer?.id ?? null,
      answerText: hasAnswer
        ? Array.isArray(rawAnswer) ? rawAnswer.join(', ') : String(rawAnswer)
        : '',
      hasAnswer,
      score: savedScore,
      teacherBonus: Number(answer?.teacher_bonus) > 0,
      maxScore: Number(currentQuestion.max_score) || 1,
    }
  })

  // Jawaban belum dinilai di atas, lalu sudah dinilai, kemudian belum menjawab.
  // Jika status sama, urutan peserta sebelumnya tetap dipertahankan.
  return rows.sort((a, b) => {
    const rankA = !a.hasAnswer ? 2 : a.score === null ? 0 : 1
    const rankB = !b.hasAnswer ? 2 : b.score === null ? 0 : 1
    return rankA - rankB
  })
}

const goToGradingQuestion = (nextIndex: number) => {
  if (isSavingQuestionScores || nextIndex < 0 || nextIndex >= essayQuestions.length || nextIndex === gradingQuestionIndex) return

  if (questionGradingHasChanges) {
    const confirmLeave = window.confirm(
      'Ada perubahan penilaian yang belum disimpan. Jika berpindah soal, perubahan tersebut akan dibuang. Apakah Anda yakin ingin melanjutkan?'
    )
    if (!confirmLeave) return
  }

  setQuestionScores({})
  setQuestionBonuses({})
  setQuestionGradingHasChanges(false)
  setQuestionBonusSettingsChanged(false)
  setGradingQuestionIndex(nextIndex)
}

const handleSaveAllQuestionScores = async () => {
  const currentQuestion = essayQuestions[gradingQuestionIndex]

  if (!currentQuestion) {
    alert('Tidak ada soal essay atau uraian yang dipilih.')
    return
  }

  if (!questionGradingHasChanges) {
    alert('Belum ada perubahan nilai yang perlu disimpan.')
    return
  }

  const hasBonusChanges = questionBonusSettingsChanged
  const changedScoreSessions = bonusScopeSessions.filter((session) =>
    Object.prototype.hasOwnProperty.call(
      questionScores,
      `${session.id}_${currentQuestion.id}`
    )
  )
  const affectedSessions = hasBonusChanges
    ? bonusScopeSessions
    : changedScoreSessions

  if (affectedSessions.length === 0) {
    alert('Tidak ada perubahan yang dapat disimpan pada cakupan peserta ini.')
    return
  }

  const gradingScopeLabel =
    filterClass === 'ALL'
      ? 'semua kelas'
      : filterClass === 'ASSIGNED'
        ? `kelas yang Anda ampu (${assignedClassCodes.join(', ')})`
        : `kelas ${filterClass}`

  const saveDescription = hasBonusChanges
    ? `pengaturan bonus untuk ${bonusScopeSessions.length} peserta pada ${gradingScopeLabel} dan nilai manual untuk ${changedScoreSessions.length} peserta`
    : `nilai manual untuk ${changedScoreSessions.length} peserta`

  if (!window.confirm(`Simpan ${saveDescription}?\n\nHanya perubahan yang diperlukan yang akan diproses.`)) return

  setIsSavingQuestionScores(true)
  const supabase = createClient()
  const maxScore = Number(currentQuestion.max_score) || 1
  const bonusValue = Math.min(maxScore, Math.max(0, Number(questionBonusAmount) || 0))

  try {
    // Siapkan perubahan jawaban dalam satu permintaan batch.
    // Bonus global tetap mencakup semua peserta, termasuk yang belum menjawab.
    const answerUpdates = affectedSessions.map((session) => {
      const answer = (session.rawAnswers || []).find(
        (ans: any) => String(ans.question_id) === String(currentQuestion.id)
      )
      const scoreKey = `${session.id}_${currentQuestion.id}`
      const hasScoreChange = Object.prototype.hasOwnProperty.call(questionScores, scoreKey)
      const manualScore = questionScores[scoreKey] ??
        (answer?.teacher_score !== null && answer?.teacher_score !== undefined
          ? Number(answer.teacher_score)
          : 0)
      const update: Record<string, any> = {
        session_id: session.id,
        question_id: currentQuestion.id,
      }

      // Kolom dalam setiap baris batch dibuat seragam agar nilai lama
      // tidak tertimpa NULL ketika hanya bonus atau hanya skor yang berubah.
      update.teacher_score = hasScoreChange
        ? Math.max(0, Math.min(maxScore, Number(manualScore) || 0))
        : (answer?.teacher_score ?? null)

      if (hasBonusChanges) {
        const applyQuestionBonus =
          questionBonuses[scoreKey] ?? (Number(answer?.teacher_bonus) > 0)
        update.teacher_bonus = applyQuestionBonus ? bonusValue : 0
      }

      return update
    })

    if (answerUpdates.length > 0) {
      const { error: answerError } = await supabase
        .from('answers')
        .upsert(answerUpdates, { onConflict: 'session_id,question_id' })
      if (answerError) throw answerError
    }

    // Hitung ulang hanya sesi yang terdampak. Soal lain memakai nilai tersimpan.
    const sessionScoreUpdates = affectedSessions.map((session) => {
      const currentAnswer = (session.rawAnswers || []).find(
        (ans: any) => String(ans.question_id) === String(currentQuestion.id)
      )
      const scoreKey = `${session.id}_${currentQuestion.id}`
      const currentManualScore = questionScores[scoreKey] ??
        (currentAnswer?.teacher_score !== null && currentAnswer?.teacher_score !== undefined
          ? Number(currentAnswer.teacher_score)
          : 0)
      const safeCurrentScore = Math.max(0, Math.min(maxScore, Number(currentManualScore) || 0))
      const applyQuestionBonus =
        questionBonuses[scoreKey] ?? (Number(currentAnswer?.teacher_bonus) > 0)
      const currentBonus = hasBonusChanges
        ? (applyQuestionBonus ? bonusValue : 0)
        : Number(currentAnswer?.teacher_bonus) || 0

      const currentEssayScores: Record<string, number> = {}
      const currentEssayBonuses: Record<string, number> = {}
      const answersMap: Record<string, any> = {}

      ;(session.rawAnswers || []).forEach((ans: any) => {
        answersMap[ans.question_id] =
          ans.user_answer ?? ans.selected_answers ?? ans.selected_option
      })

      essayQuestions.forEach((question) => {
        const savedAnswer = (session.rawAnswers || []).find(
          (ans: any) => String(ans.question_id) === String(question.id)
        )
        if (String(question.id) === String(currentQuestion.id)) {
          // Nilai manual guru tetap berlaku meskipun jawaban siswa kosong.
          currentEssayScores[question.id] = safeCurrentScore
          currentEssayBonuses[question.id] = currentBonus
        } else {
          currentEssayScores[question.id] =
            savedAnswer?.teacher_score !== null && savedAnswer?.teacher_score !== undefined
              ? Number(savedAnswer.teacher_score)
              : 0
          currentEssayBonuses[question.id] = Number(savedAnswer?.teacher_bonus) || 0
        }
      })

      const calculatedScore = calculateAutoScore(
        answersMap,
        currentEssayScores,
        Number(session.bonus_points) || 0,
        currentEssayBonuses
      )
      const finalScore =
        session.score_override !== null && session.score_override !== undefined
          ? Number(session.score_override)
          : calculatedScore

      return { session, finalScore, safeCurrentScore, currentBonus }
    })

    // Perbarui nilai akhir secara paralel dalam kelompok kecil.
    for (let index = 0; index < sessionScoreUpdates.length; index += 10) {
      const batch = sessionScoreUpdates.slice(index, index + 10)
      const results = await Promise.all(batch.map(async ({ session, finalScore }) => {
        const { error } = await supabase
          .from('exam_sessions')
          .update({ score: finalScore })
          .eq('id', session.id)
        return error
      }))
      const failedUpdate = results.find((error) => error)
      if (failedUpdate) throw failedUpdate
    }

    // Perbarui tampilan lokal tanpa memuat ulang semua data ujian.
    const updatedById: Record<string, any> = {}
    sessionScoreUpdates.forEach(({ session, finalScore, safeCurrentScore, currentBonus }) => {
      const existingAnswers = [...(session.rawAnswers || [])]
      const answerIndex = existingAnswers.findIndex(
        (ans: any) => String(ans.question_id) === String(currentQuestion.id)
      )
      const existingAnswer = answerIndex >= 0 ? existingAnswers[answerIndex] : {
        session_id: session.id,
        question_id: currentQuestion.id,
      }
      const updatedAnswer = {
        ...existingAnswer,
        ...(Object.prototype.hasOwnProperty.call(questionScores, `${session.id}_${currentQuestion.id}`)
          ? { teacher_score: safeCurrentScore }
          : {}),
        ...(hasBonusChanges ? { teacher_bonus: currentBonus } : {}),
      }
      if (answerIndex >= 0) existingAnswers[answerIndex] = updatedAnswer
      else if (hasBonusChanges) existingAnswers.push(updatedAnswer)

      updatedById[session.id] = {
        score: finalScore,
        earned_score: Math.round(finalScore),
        accuracy_percentage: Math.round(finalScore),
        final_score: Math.round(finalScore),
        rawAnswers: existingAnswers,
      }
    })

    setSessions((previous) => previous.map((session) => {
      const updated = updatedById[session.id]
      return updated ? { ...session, ...updated } : session
    }))

    setQuestionScores({})
    setQuestionBonuses({})
    setQuestionGradingHasChanges(false)
    setQuestionBonusSettingsChanged(false)
    alert(`Berhasil menyimpan penilaian. ${changedScoreSessions.length} nilai peserta diperbarui${hasBonusChanges ? ` dan bonus diterapkan pada ${bonusScopeSessions.length} peserta` : ''}.`)
  } catch (error: any) {
    alert(`Gagal menyimpan nilai: ${error.message}`)
  } finally {
    setIsSavingQuestionScores(false)
  }
}

  
  const sendCurrentExamCertificate = async () => {
    const student = selectedSessionForDetail
    if (!student?.user_id) { setPublicationMessage('Siswa ini tidak memiliki akun untuk menerima dokumen.'); return }
    setPublicationBusy(true); setPublicationMessage('')
    try {
      const officials = []
      if (docSettings.signatoryType === 'both' || docSettings.signatoryType === 'teacher_only') {
        officials.push({ role: 'Guru / Wali Kelas ' + (student.class_code || ''), full_name: docSettings.teacherName, nip: docSettings.teacherNip || null })
      }
      if (docSettings.signatoryType === 'both' || docSettings.signatoryType === 'principal_only') {
        officials.push({ role: 'Kepala Sekolah', full_name: docSettings.principalName, nip: docSettings.principalNip || null })
      }
      await sendStudentPublications([{
        student: { student_id: student.user_id, full_name: student.full_name || 'Siswa', username: student.username || null, class_code: student.class_code || null },
        type: 'certificate',
        title: docSettings.certificateTitle + ' - ' + (student.full_name || 'Siswa'),
        school: { name: docSettings.schoolName, address: docSettings.schoolAddress, issue_place: docSettings.issuePlace, issue_date: docSettings.issueDate, academic_year: '', learning_period: '' },
        visual: { preset_source: 'certificate', preset: { leftLogo: '/logo-sd-getasan.png', rightLogo: 'none', theme: 'candy', themeEnabled: false, pattern: 'cartoon3d-dot', patternEnabled: false, patternOpacity: 12, watermark: { enabled: true, opacity: 0.04, size: 60 } } },
        signatories: officials,
        content: { exam_title: exam?.title || 'Ujian', subtest: exam?.subtest || 'Umum', score: student.earned_score, kkm: docSettings.kkmTarget, status: student.earned_score >= docSettings.kkmTarget ? 'TUNTAS' : 'BELUM TUNTAS', completed_at: student.completed_at || null, certificate_title: docSettings.certificateTitle },
      }])
      setPublicationMessage('Sertifikat berhasil dikirim ke ' + (student.full_name || 'siswa') + '.')
    } catch (error: any) {
      setPublicationMessage(error?.message || 'Pengiriman sertifikat gagal.')
    } finally { setPublicationBusy(false) }
  }

  const handlePrint = () => {
    window.print()
  }

  // 🗑️ METODE HAPUS SATUAN PER SISWA
  const handleDeleteSession = async (sessionId: string, studentName: string) => {
    if (!confirm(`Apakah Anda yakin ingin mereset/menghapus hasil ujian siswa "${studentName}"?`)) return
    setIsDeleting(true)
    const supabase = createClient()
    await supabase.from('answers').delete().eq('session_id', sessionId)
    await supabase.from('exam_sessions').delete().eq('id', sessionId)
    setSelectedSessionIds((prev) => prev.filter((id) => id !== sessionId))
    setIsDeleting(false)
    refreshData()
  }

  // 🗑️ METODE HAPUS TERPILIH (BULK DELETE)
  const handleDeleteSelected = async () => {
    if (selectedSessionIds.length === 0) return
    if (!confirm(`Apakah Anda yakin ingin menghapus ${selectedSessionIds.length} hasil ujian terpilih?`)) return
    setIsDeleting(true)
    const supabase = createClient()
    await supabase.from('answers').delete().in('session_id', selectedSessionIds)
    await supabase.from('exam_sessions').delete().in('id', selectedSessionIds)
    setSelectedSessionIds([])
    setIsDeleting(false)
    refreshData()
  }

  // 🗑️ METODE HAPUS SEMUA (RESET TOTAL)
  const handleDeleteAll = async () => {
    if (sessions.length === 0) return
    if (!confirm(`⚠️ PERINGATAN BERSAMA:\nHapus SELURUH (${sessions.length}) hasil pengerjaan siswa?`)) return
    setIsDeleting(true)
    const supabase = createClient()
    const allSessionIds = sessions.map((s) => s.id)
    if (allSessionIds.length > 0) {
      await supabase.from('answers').delete().in('session_id', allSessionIds)
      await supabase.from('exam_sessions').delete().eq('exam_id', examId)
    }
    setSelectedSessionIds([])
    setIsDeleting(false)
    refreshData()
  }

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedSessionIds(sortedSessions.map((s) => s.id))
    } else {
      setSelectedSessionIds([])
    }
  }

  const handleSelectSession = (id: string) => {
    setSelectedSessionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const filteredSessions = sessions.filter((s) => {
    const term = searchTerm.toLowerCase()
    const matchSearch =
      s.full_name.toLowerCase().includes(term) ||
      s.username.toLowerCase().includes(term) ||
      s.class_code.toLowerCase().includes(term)
    const matchClass =
      filterClass === 'ALL' ||
      (filterClass === 'ASSIGNED'
        ? assignedClassCodes.includes(s.class_code)
        : s.class_code === filterClass)
    const matchStatus = filterStatus === 'ALL' || s.status === filterStatus
    return matchSearch && matchClass && matchStatus
  })

  const uniqueClasses = Array.from(new Set(sessions.map((s) => s.class_code)))

  // Cakupan bonus mengikuti pilihan kelas saja, tidak terpengaruh pencarian nama atau filter status.
  const bonusScopeSessions = sessions.filter((session) =>
    filterClass === 'ALL' ||
    (filterClass === 'ASSIGNED'
      ? assignedClassCodes.includes(session.class_code)
      : session.class_code === filterClass)
  )

  const sortedSessions = [...filteredSessions].sort((a, b) => {
    let valA: any = a.earned_score
    let valB: any = b.earned_score

    if (sortByStudent === 'name') {
      valA = a.full_name.toLowerCase()
      valB = b.full_name.toLowerCase()
    } else if (sortByStudent === 'class') {
      valA = a.class_code.toLowerCase()
      valB = b.class_code.toLowerCase()
    } else if (sortByStudent === 'date') {
      valA = new Date(a.completed_at || 0).getTime()
      valB = new Date(b.completed_at || 0).getTime()
    } else if (sortByStudent === 'status') {
      const statusOrder: Record<string, number> = { completed: 3, ongoing: 2, paused: 1 }
      valA = statusOrder[a.status] || 0
      valB = statusOrder[b.status] || 0
    } else if (sortByStudent === 'duration') {
      valA = Number(a.duration_seconds) || 0
      valB = Number(b.duration_seconds) || 0
    } else if (sortByStudent === 'progress') {
      valA = a.total_questions > 0 ? a.answered_count / a.total_questions : 0
      valB = b.total_questions > 0 ? b.answered_count / b.total_questions : 0
    } else if (sortByStudent === 'correct') {
      valA = Number(a.correct_count) || 0
      valB = Number(b.correct_count) || 0
    }

    if (valA < valB) return sortOrderStudent === 'asc' ? -1 : 1
    if (valA > valB) return sortOrderStudent === 'asc' ? 1 : -1
    return 0
  })

  const handleStudentSort = (field: 'name' | 'class' | 'status' | 'duration' | 'progress' | 'correct' | 'score') => {
    if (sortByStudent === field) {
      setSortOrderStudent((current) => current === 'asc' ? 'desc' : 'asc')
    } else {
      setSortByStudent(field)
      setSortOrderStudent(field === 'name' || field === 'class' ? 'asc' : 'desc')
    }
  }

  const studentSortLabel = (field: string, label: string) => (
    <button
      type="button"
      onClick={() => handleStudentSort(field as 'name' | 'class' | 'status' | 'duration' | 'progress' | 'correct' | 'score')}
      className="inline-flex items-center justify-center gap-1 hover:text-indigo-700 transition-colors"
      title={`Urutkan berdasarkan ${label}`}
    >
      {label}
      <span className={sortByStudent === field ? 'text-indigo-600' : 'text-slate-400'}>
        {sortByStudent === field ? (sortOrderStudent === 'asc' ? '↑' : '↓') : '↕'}
      </span>
    </button>
  )

  const gradingSortedSessions = [...sortedSessions].sort((a, b) => {
    const pendingCount = (session: any) =>
      essayQuestions.filter((q) => {
        const answer = (session.rawAnswers || []).find(
          (item: any) => String(item.question_id) === String(q.id)
        )
        const rawAnswer = answer
          ? answer.user_answer ?? answer.selected_answers ?? answer.selected_option
          : null
        return hasSubmittedAnswer(rawAnswer) &&
          (answer?.teacher_score === null || answer?.teacher_score === undefined)
      }).length

    // Peserta dengan jawaban belum dinilai paling atas.
    return pendingCount(b) - pendingCount(a)
  })

  const sortedItems = [...itemAnalysisList].sort((a, b) => {
    if (sortByItem === 'accuracy') {
      return sortOrderItem === 'asc' ? a.accuracy_rate - b.accuracy_rate : b.accuracy_rate - a.accuracy_rate
    }
    return sortOrderItem === 'asc' ? a.question_no - b.question_no : b.question_no - a.question_no
  })

  const totalParticipants = sessions.length
  const totalScores = sessions.map((s) => s.earned_score)
  const averageScore = totalParticipants > 0 ? (totalScores.reduce((a, b) => a + b, 0) / totalParticipants).toFixed(1) : '0'
  const highestScore = totalParticipants > 0 ? Math.max(...totalScores) : 0
  const lowestScore = totalParticipants > 0 ? Math.min(...totalScores) : 0

  const handleExportToExcel = async () => {
    if (sessions.length === 0) return alert('Belum ada data pengerjaan siswa.')

    const workbook = XLSX.utils.book_new()
    // Foto jawaban ikut dicantumkan sebagai tautan bertanda tangan sementara.
    // URL berlaku 1 jam; file asli tetap tersimpan di bucket privat.
    const answerPhotoMap = new Map<string, string[]>()
    let photoExportWarning = false
    try {
      const supabase = createClient()
      const sessionIds = sortedSessions.map((student) => student.id)
      const photoRows: any[] = []
      for (let offset = 0; offset < sessionIds.length; offset += 50) {
        const sessionBatch = sessionIds.slice(offset, offset + 50)
        const data = await fetchAllAnswerImagesByCursor(async (cursor, pageSize) => {
          let query = supabase
            .from('answer_images')
            .select('id, session_id, question_id, storage_path, created_at')
            .in('session_id', sessionBatch)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .limit(pageSize)

          const cursorFilter = buildAnswerImageCursorFilter(cursor)
          if (cursorFilter) query = query.or(cursorFilter)
          return query
        }, 500)
        photoRows.push(...data)
      }
      for (let offset = 0; offset < photoRows.length; offset += 100) {
        const photoBatch = photoRows.slice(offset, offset + 100)
        const { data: signedRows, error } = await supabase.storage
          .from('student-answer-photos')
          .createSignedUrls(photoBatch.map((photo) => photo.storage_path), 60 * 60)
        if (error) throw error
        photoBatch.forEach((photo, index) => {
          const url = signedRows?.[index]?.signedUrl
          if (!url) return
          const key = `${photo.session_id}:${photo.question_id}`
          answerPhotoMap.set(key, [...(answerPhotoMap.get(key) || []), url])
        })
      }
    } catch (photoError) {
      photoExportWarning = true
      console.warn('[Export Excel] Tautan foto jawaban tidak berhasil dimuat:', photoError)
    }

    const cleanText = (value: any) => {
      if (value === null || value === undefined || value === '') return ''
      if (Array.isArray(value)) return value.map((item) => String(item)).join(', ')
      if (typeof value === 'object') return JSON.stringify(value)
      return String(value).replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim()
    }
    const getRawAnswer = (answer: any) =>
      answer ? answer.user_answer ?? answer.selected_answers ?? answer.selected_option ?? null : null
    const getAnswerLabel = (answer: any) => {
      const raw = getRawAnswer(answer)
      return raw === null || raw === undefined || raw === '' ? '' : cleanText(raw)
    }
    const getQuestionTypeLabel = (question: any) => {
      const type = question.question_type || 'multiple_choice'
      if (type === 'essay' || type === 'uraian') return type === 'essay' ? 'Essay' : 'Uraian'
      if (type === 'complex_multiple_choice') return 'Pilihan Ganda Kompleks'
      if (type === 'true_false_matrix') return 'Matriks Benar/Salah'
      return 'Pilihan Ganda'
    }
    const formatDate = (value: any) =>
      value ? new Date(value).toLocaleString('id-ID') : '-'

    // 1. Ringkasan peserta: mempertahankan nilai yang dipakai pada halaman,
    // termasuk status sementara/final, bonus, dan override.
    const studentData = sortedSessions.map((student, idx) => ({
      No: idx + 1,
      'Nama Lengkap Siswa': student.full_name,
      Username: student.username,
      'Kode Kelas': student.class_code,
      'Sesi Ujian': student.sitting_label || 'Data lama',
      Status: student.status === 'completed' ? 'Selesai' : student.status === 'paused' ? 'Dijeda' : 'Sedang Dikerjakan',
      'Status Pemeriksaan': student.recovery_review_required ? 'Perlu diperiksa guru (jawaban dipulihkan)' : 'Normal',
      'Waktu Mulai': formatDate(student.start_time),
      'Waktu Selesai': formatDate(student.completed_at),
      'Durasi Pengerjaan': student.duration_label || '-',
      'Jumlah Dijawab': student.answered_count,
      'Jumlah Soal': student.total_questions,
      'Jawaban Benar': student.correct_count,
      'Nilai Ditampilkan': student.earned_score,
      'Jenis Nilai': student.is_provisional ? 'Sementara' : 'Final',
      'Nilai Sementara': student.temporary_score,
      'Nilai Final Terhitung': student.final_score ?? '',
      'Soal Uraian Menunggu Penilaian': student.pending_essay_count,
      'Bonus Umum': student.bonus_points,
      'Override Nilai': student.score_override ?? '',
      'Nilai Tersimpan di Sesi': student.stored_score,
    }))
    const wsStudents = XLSX.utils.json_to_sheet(studentData)
    wsStudents['!cols'] = [
      { wch: 6 }, { wch: 28 }, { wch: 18 }, { wch: 12 }, { wch: 16 },
      { wch: 20 }, { wch: 38 }, { wch: 20 }, { wch: 20 }, { wch: 18 },
      { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 14 },
      { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 16 }, { wch: 18 },
    ]
    XLSX.utils.book_append_sheet(workbook, wsStudents, 'Rekap Nilai Siswa')

    const scoreValues = sortedSessions.map((student) => Number(student.earned_score) || 0)
    const statisticsData = [
      { Informasi: 'Nama Paket Ujian', Nilai: exam?.title || 'Ujian' },
      { Informasi: 'Jumlah Peserta', Nilai: sortedSessions.length },
      { Informasi: 'Jumlah Soal', Nilai: questions.length },
      { Informasi: 'Jumlah Soal Essay/Uraian', Nilai: questions.filter((question) => ['essay', 'uraian'].includes(question.question_type || '')).length },
      { Informasi: 'Peserta Selesai', Nilai: sortedSessions.filter((student) => student.status === 'completed').length },
      { Informasi: 'Peserta Dijeda', Nilai: sortedSessions.filter((student) => student.status === 'paused').length },
      { Informasi: 'Peserta Sedang Mengerjakan', Nilai: sortedSessions.filter((student) => student.status !== 'completed' && student.status !== 'paused').length },
      { Informasi: 'Nilai Sementara', Nilai: sortedSessions.filter((student) => student.is_provisional).length },
      { Informasi: 'Nilai Final', Nilai: sortedSessions.filter((student) => !student.is_provisional).length },
      { Informasi: 'Rata-rata Nilai Ditampilkan', Nilai: scoreValues.length ? Math.round((scoreValues.reduce((sum, score) => sum + score, 0) / scoreValues.length) * 10) / 10 : 0 },
      { Informasi: 'Nilai Tertinggi', Nilai: scoreValues.length ? Math.max(...scoreValues) : 0 },
      { Informasi: 'Nilai Terendah', Nilai: scoreValues.length ? Math.min(...scoreValues) : 0 },
      { Informasi: 'Foto Jawaban Terlampir', Nilai: Array.from(answerPhotoMap.values()).reduce((sum, urls) => sum + urls.length, 0) },
    ]
    const wsStatistics = XLSX.utils.json_to_sheet(statisticsData)
    wsStatistics['!cols'] = [{ wch: 36 }, { wch: 48 }]
    XLSX.utils.book_append_sheet(workbook, wsStatistics, 'Statistik Ujian')

    // 2. Rincian seluruh jawaban: satu baris untuk setiap peserta x soal,
    // sehingga jawaban kosong pun tetap tercatat dan mudah ditelusuri.
    const answerData = sortedSessions.flatMap((student) =>
      questions.map((question, qIdx) => {
        const answer = (student.rawAnswers || []).find(
          (row: any) => String(row.question_id) === String(question.id)
        )
        const rawAnswer = getRawAnswer(answer)
        const evaluation = evaluateAnswer(question, rawAnswer)
        const type = question.question_type || 'multiple_choice'
        const isEssay = type === 'essay' || type === 'uraian'
        const teacherScore = answer?.teacher_score
        const teacherBonus = Number(answer?.teacher_bonus) || 0
        const photoUrls = answerPhotoMap.get(`${student.id}:${question.id}`) || []
        const isUnanswered = evaluation.isUnanswered && photoUrls.length === 0
        const answerStatus = isUnanswered
          ? 'Kosong'
          : evaluation.isUnanswered && photoUrls.length > 0
            ? 'Jawaban berupa foto'
          : isEssay
            ? teacherScore === null || teacherScore === undefined ? 'Menunggu penilaian' : 'Sudah dinilai'
            : evaluation.isCorrect ? 'Benar' : 'Salah'

        return {
          'Nama Lengkap Siswa': student.full_name,
          Username: student.username,
          'Kode Kelas': student.class_code,
          'Sesi Ujian': student.sitting_label || 'Data lama',
          'No Soal': qIdx + 1,
          'ID Soal': question.id,
          'Jenis Soal': getQuestionTypeLabel(question),
          'Teks Soal': cleanText(question.question_text),
          'Jawaban Siswa': getAnswerLabel(answer) || (photoUrls.length ? 'Jawaban dikirim melalui foto' : ''),
          'Status Jawaban': answerStatus,
          'Kunci Jawaban': cleanText(
            question.question_type === 'complex_multiple_choice'
              ? question.correct_answers ?? question.correct_option ?? question.correct_answer
              : question.question_type === 'true_false_matrix'
                ? question.correct_answers ?? question.correct_answer ?? 'Matriks'
                : question.correct_option ?? question.correct_answer
          ),
          'Skor Maksimal': Number(question.max_score) || 1,
          'Nilai Guru': teacherScore ?? '',
          'Bonus Jawaban': teacherBonus,
          'Jumlah Foto Jawaban': photoUrls.length,
          'Tautan Foto Jawaban (berlaku 1 jam)': photoUrls.join(' | '),
          'Nilai Otomatis (Rasio)': isEssay ? '' : Math.round((Number(evaluation.ratio) || 0) * (Number(question.max_score) || 1) * 100) / 100,
          'Poin Diperoleh': isEssay
            ? Math.min(Number(question.max_score) || 1, Math.max(0, Number(teacherScore) || 0) + teacherBonus)
            : Math.round((Number(evaluation.ratio) || 0) * (Number(question.max_score) || 1) * 100) / 100,
          'Benar Menurut Sistem': isEssay ? '' : evaluation.isCorrect ? 'Ya' : isUnanswered ? 'Kosong' : 'Tidak',
          'Waktu Pembaruan Jawaban': formatDate(answer?.updated_at),
        }
      })
    )
    const wsAnswers = XLSX.utils.json_to_sheet(answerData)
    wsAnswers['!cols'] = [
      { wch: 26 }, { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 9 },
      { wch: 28 }, { wch: 24 }, { wch: 48 }, { wch: 42 }, { wch: 22 },
      { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
      { wch: 48 }, { wch: 20 }, { wch: 14 }, { wch: 20 }, { wch: 24 },
    ]
    XLSX.utils.book_append_sheet(workbook, wsAnswers, 'Rincian Jawaban')

    // 3. Penilaian manual: hanya soal essay/uraian, satu baris per peserta x soal.
    // Nilai 0, bonus, dan jawaban kosong tetap dipertahankan sebagai data yang sah.
    const manualQuestions = questions.filter((question) => {
      const type = question.question_type || 'multiple_choice'
      return type === 'essay' || type === 'uraian'
    })
    const manualData = sortedSessions.flatMap((student) =>
      manualQuestions.map((question, index) => {
        const answer = (student.rawAnswers || []).find(
          (row: any) => String(row.question_id) === String(question.id)
        )
        const rawAnswer = getRawAnswer(answer)
        const score = answer?.teacher_score
        const bonus = Number(answer?.teacher_bonus) || 0
        const photoUrls = answerPhotoMap.get(`${student.id}:${question.id}`) || []
        const hasAnswer = !evaluateAnswer(question, rawAnswer).isUnanswered || photoUrls.length > 0
        return {
          'Nama Lengkap Siswa': student.full_name,
          Username: student.username,
          'Kode Kelas': student.class_code,
          'No Soal Uraian': index + 1,
          'Jenis Soal': getQuestionTypeLabel(question),
          'Teks Soal': cleanText(question.question_text),
          'Jawaban Siswa': getAnswerLabel(answer) || (photoUrls.length ? 'Jawaban dikirim melalui foto' : ''),
          'Status Jawaban': hasAnswer ? 'Sudah menjawab' : 'Kosong',
          'Status Penilaian': !hasAnswer
            ? 'Tidak ada jawaban'
            : score === null || score === undefined ? 'Belum dinilai' : 'Sudah dinilai',
          'Nilai Guru': score ?? '',
          'Bonus Jawaban': bonus,
          'Poin Diperoleh': Math.min(Number(question.max_score) || 1, Math.max(0, Number(score) || 0) + bonus),
          'Jumlah Foto Jawaban': photoUrls.length,
          'Tautan Foto Jawaban (berlaku 1 jam)': photoUrls.join(' | '),
          'Skor Maksimal': Number(question.max_score) || 1,
          'Nilai Sementara Peserta': student.temporary_score,
          'Nilai Ditampilkan Peserta': student.earned_score,
          'Status Nilai Peserta': student.is_provisional ? 'Sementara' : 'Final',
          'Sisa Uraian Belum Dinilai': student.pending_essay_count,
          'Bonus Umum Peserta': student.bonus_points,
          'Override Nilai Peserta': student.score_override ?? '',
        }
      })
    )
    const wsManual = XLSX.utils.json_to_sheet(
      manualData.length ? manualData : [{ Keterangan: 'Paket ini tidak memiliki soal essay/uraian.' }]
    )
    wsManual['!cols'] = [
      { wch: 26 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 18 },
      { wch: 48 }, { wch: 42 }, { wch: 18 }, { wch: 20 }, { wch: 14 },
      { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 48 }, { wch: 16 },
      { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 18 },
    ]
    XLSX.utils.book_append_sheet(workbook, wsManual, 'Penilaian Manual')

    // 4. Analisis butir dan sebaran pilihan jawaban.
    const itemData = sortedItems.map((item) => ({
      'No Soal': item.question_no,
      'Jenis Soal': getQuestionTypeLabel(questions.find((q) => String(q.id) === String(item.question_id)) || {}),
      'Teks Soal': cleanText(item.question_text),
      'Kunci Jawaban': item.correct_option,
      'Jumlah Benar': item.correct_count,
      'Jumlah Salah': item.wrong_count,
      'Jumlah Menjawab': item.answeredCount,
      'Jumlah Kosong': Math.max(0, sessions.length - item.answeredCount),
      'Pilihan A': item.optionCounts?.A || 0,
      'Pilihan B': item.optionCounts?.B || 0,
      'Pilihan C': item.optionCounts?.C || 0,
      'Pilihan D': item.optionCounts?.D || 0,
      'Benar': item.optionCounts?.BENAR || 0,
      'Salah': item.optionCounts?.SALAH || 0,
      'Akurasi (%)': item.accuracy_rate,
      'Daya Beda (%)': item.discriminationPercent,
      'Pengecoh Utama': item.topDistractorKey !== 'Tidak ada' ? `Opsi ${item.topDistractorKey}` : '-',
      'Jumlah Pengecoh Utama': item.maxDistractorCount || 0,
      'Kategori Kesulitan': item.difficultyLabel,
    }))
    const wsItems = XLSX.utils.json_to_sheet(itemData)
    wsItems['!cols'] = [
      { wch: 9 }, { wch: 24 }, { wch: 48 }, { wch: 22 }, { wch: 14 },
      { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 12 },
      { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 },
      { wch: 14 }, { wch: 20 }, { wch: 20 }, { wch: 20 },
    ]
    XLSX.utils.book_append_sheet(workbook, wsItems, 'Analisis Butir')

    const cleanTitle = (exam?.title || 'Ujian').replace(/[^a-zA-Z0-9]/g, '_')
    XLSX.writeFile(workbook, `Rekap_Lengkap_${cleanTitle}.xlsx`)
    if (photoExportWarning) {
      alert('File Excel berhasil dibuat, tetapi tautan foto jawaban tidak berhasil dimuat. Rincian teks dan nilai tetap diekspor.')
    }
  }

  // 🟢 KOMPONEN BLOK TANDA TANGAN KEKINIAN & ADAPTIF
  const DynamicSignatureBlock = ({ studentClass }: { studentClass?: string }) => {
    const showParent = docSettings.includeParentSign
    const type = docSettings.signatoryType

    let gridColsClass = 'grid-cols-3'
    if (showParent) {
      gridColsClass = type === 'both' ? 'grid-cols-3' : 'grid-cols-2'
    } else {
      gridColsClass = type === 'both' ? 'grid-cols-2' : 'grid-cols-1 font-sans text-center'
    }

    return (
      <div className={`grid ${gridColsClass} gap-6 text-center text-xs pt-8 border-t-2 border-slate-200`}>
        {showParent && (
          <div className="space-y-1">
            <p className="text-slate-500 font-medium">Orang Tua / Wali Murid,</p>
            <div className="h-16"></div>
            <p className="font-bold text-slate-800 border-b-2 border-slate-400 inline-block px-4 pb-0.5">
              ( .................................... )
            </p>
          </div>
        )}

        {(type === 'both' || type === 'teacher_only') && (
          <div className="space-y-0.5">
            <p className="text-slate-500 font-medium">Guru / Wali Kelas {studentClass || ''},</p>
            <div className="h-16"></div>
            <p className="font-bold text-slate-900 underline decoration-indigo-600 decoration-2">{docSettings.teacherName}</p>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">NIP. {docSettings.teacherNip}</p>
          </div>
        )}

        {(type === 'both' || type === 'principal_only') && (
          <div className="space-y-0.5">
            <p className="text-slate-500 font-medium">{docSettings.issuePlace}, {docSettings.issueDate}</p>
            <p className="text-slate-700 font-bold uppercase tracking-wider text-[11px]">Kepala Sekolah,</p>
            <div className="h-14"></div>
            <p className="font-bold text-slate-900 underline decoration-amber-600 decoration-2">{docSettings.principalName}</p>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">NIP. {docSettings.principalNip}</p>
          </div>
        )}
      </div>
    )
  }

  const dummyStudent = {
    full_name: 'Cristiano Ronaldo (Contoh Siswa)',
    username: 'cr7',
    class_code: '6A',
    earned_score: 95,
    correct_count: 19,
    total_questions: 20,
    completed_at: new Date().toISOString(),
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 font-sans">
        <Navbar />
        <main className="p-8 text-center text-slate-600 font-medium">
          Memuat rekap nilai dan analisis butir soal...
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-area, #printable-area * {
            visibility: visible !important;
          }
          #printable-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print, .no-print * {
            display: none !important;
          }
        }
      `}</style>

      <div className="no-print">
        <Navbar />
      </div>

      <main className="p-8 max-w-7xl mx-auto space-y-6 no-print">
        {/* HEADER HALAMAN */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b pb-4 border-slate-200 gap-3">
          <div>
            <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-full uppercase">
              {exam?.subtest}
            </span>
            <h1 className="text-2xl font-bold text-slate-800 mt-1">
              📊 Rekapitulasi & Desain Dokumen: {exam?.title}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola hasil ujian siswa, sesuaikan format penandatanganan dokumen, dan cetak sertifikat & rapor berdesain kekinian.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={refreshData}
              disabled={refreshing || loading}
              title="Perbarui sesi peserta dan jawaban yang berubah tanpa memuat ulang soal"
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {refreshing ? 'Memperbarui...' : '↻ Muat Ulang'}
            </button>
            <button
              onClick={handleExportToExcel}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm flex items-center space-x-1.5"
            >
              <span>📊 Export (.xlsx)</span>
            </button>
            <Link
              href={`/admin/exam/${examId}/monitor`}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
            >
              <span>🔐 Riwayat Pengawasan</span>
            </Link>
            <Link
              href={`/admin/exam/${examId}/analysis`}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm flex items-center space-x-1.5"
            >
              <span>🎯 Analisis Soal Detail</span>
            </Link>
            <Link
              href="/admin/bank-soal"
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium rounded-lg transition-colors"
            >
              ← Kembali
            </Link>
            
          </div>
        </div>
        
        {/* TAB NAVIGASI UTAMA ADMIN */}
        <div className="flex flex-wrap gap-2 bg-slate-200 p-1.5 rounded-xl border border-slate-300 w-fit">
          <button
            onClick={() => setMainActiveTab('recap')}
            className={`px-5 py-2 rounded-lg text-xs font-bold transition-all ${
              mainActiveTab === 'recap'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📊 Data & Analisis Nilai ({sortedSessions.length})
          </button>
        
          <button
            onClick={() => setMainActiveTab('grading')}
            className={`px-5 py-2 rounded-lg text-xs font-bold transition-all ${
              mainActiveTab === 'grading'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📝 Penilaian Manual
          </button>
        
          <button
            onClick={() => setMainActiveTab('settings')}
            className={`px-5 py-2 rounded-lg text-xs font-bold transition-all ${
              mainActiveTab === 'settings'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ⚙️ Desain Penandatanganan & Live Preview
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: DATA REKAPITULASI & ANALISIS BUTIR                                 */}
        {/* ========================================================================= */}
        {mainActiveTab === 'recap' && (
          <div className="space-y-8">
            {/* STATISTIK RINGKAS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase block">👥 Total Peserta</span>
                <span className="text-2xl font-extrabold text-slate-800">{totalParticipants} Siswa</span>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase block">📈 Rata-Rata Nilai</span>
                <span className="text-2xl font-extrabold text-indigo-600">{averageScore}</span>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase block">🏆 Nilai Tertinggi</span>
                <span className="text-2xl font-extrabold text-emerald-600">{highestScore}</span>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase block">📉 Nilai Terendah</span>
                <span className="text-2xl font-extrabold text-rose-600">{lowestScore}</span>
              </div>
            </div>

            {/* TABEL ANALISIS SOAL */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <button type="button" onClick={() => setShowItemAnalysis((value) => !value)} aria-expanded={showItemAnalysis} className="w-full p-4 flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-left hover:bg-slate-50 transition-colors">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <span>🎯</span>
                  <span>Analisis Butir Soal, Sebaran Opsi & Daya Beda ($D$)</span>
                  <span className="text-xs font-semibold text-slate-400">({itemAnalysisList.length} soal)</span>
                </h2>
                <span className="text-xs font-semibold text-indigo-600 flex items-center gap-2">{showItemAnalysis ? 'Tutup analisis' : 'Lihat analisis'} <span className={`transition-transform ${showItemAnalysis ? 'rotate-180' : ''}`}>⌄</span></span>
              </button>
              {showItemAnalysis && <div className="p-5 pt-0 space-y-3">
              <div className="border-b pb-3 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                <div className="flex items-center space-x-2 shrink-0">
                  <span className="text-xs font-semibold text-slate-600">Urutkan:</span>
                  <select
                    value={sortByItem}
                    onChange={(e: any) => setSortByItem(e.target.value)}
                    className="px-2.5 py-1 border rounded-lg text-xs font-semibold text-slate-700"
                  >
                    <option value="no">Berdasarkan Nomor Soal</option>
                    <option value="accuracy">Berdasarkan Akurasi</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setShowItemAnswerKey((value) => !value)}
                  aria-pressed={showItemAnswerKey}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${showItemAnswerKey ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  {showItemAnswerKey ? 'Sembunyikan Kunci Jawaban' : 'Tampilkan Kunci Jawaban'}
                </button>
              </div>

              <div className="overflow-x-auto pt-2">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b">
                    <tr>
                      <th className="p-3 text-center w-12">No</th>
                      <th className="p-3">Pertanyaan / Soal</th>
{showItemAnswerKey && <th className="p-3 text-center">Kunci</th>}
                      <th className="p-3 text-center w-48">Sebaran Opsi Jawaban</th>
                      <th className="p-3 text-center">Pengecoh Utama</th>
                      <th className="p-3 text-center w-32">Daya Beda ($D$)</th>
                      <th className="p-3 text-center w-36">Tingkat Akurasi</th>
                      <th className="p-3 text-center">Kesulitan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedItems.map((item) => (
                      <tr key={item.question_id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3 text-center font-bold text-slate-700">{item.question_no}</td>
                        <td className="p-3 max-w-xs">
                          <div className="line-clamp-2 text-slate-800 font-medium">
                            <MathRenderer content={item.question_text} />
                          </div>
                        </td>
{showItemAnswerKey && (
                          <td className="p-3 text-center font-bold text-indigo-700">
                            <span className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 rounded-lg">
                              {item.correct_option}
                            </span>
                          </td>
                        )}
                        <td className="p-3 text-center">
                          <div className="flex justify-center items-center space-x-1 font-mono text-[11px]">
                            {['A', 'B', 'C', 'D'].map((optKey) => {
                              const isCorrectKey = item.correct_option.includes(optKey)
                              const count = item.optionCounts?.[optKey] ?? 0
                              let pillStyle = 'bg-slate-100 text-slate-600 border-slate-200'
                              if (showItemAnswerKey && isCorrectKey) pillStyle = 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
                              else if (optKey === item.topDistractorKey && count > 0) pillStyle = 'bg-rose-100 text-rose-800 border-rose-300 font-bold'
                              return (
                                <span key={optKey} className={`px-2 py-0.5 rounded border ${pillStyle}`}>
                                  {optKey}:{count}
                                </span>
                              )
                            })}
                          </div>
                        </td>
                        <td className="p-3 text-center font-bold">
                          {item.topDistractorKey !== 'Tidak ada' ? (
                            <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[11px]">
                              Opsi {item.topDistractorKey} ({item.maxDistractorCount})
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px] font-normal">-</span>
                          )}
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-indigo-700">
                          {item.discriminationPercent}%
                        </td>
                        <td className="p-3 text-center">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span>{item.accuracy_rate}%</span>
                            </div>
                            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                              <div className="h-full bg-emerald-500" style={{ width: `${item.accuracy_rate}%` }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${item.difficultyBadge}`}>
                            {item.difficultyLabel}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </div>}
            </div>

            {/* TABEL DAFTAR PESERTA & KONTROL HAPUS */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <button type="button" onClick={() => setShowParticipantList((value) => !value)} aria-expanded={showParticipantList} className="w-full p-4 flex flex-col md:flex-row justify-between items-center gap-3 text-left hover:bg-slate-50 transition-colors">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <span>📋</span>
                  <span>Daftar Nilai Peserta Ujian ({sortedSessions.length})</span>
                </h2>
                <span className="text-xs font-semibold text-indigo-600 flex items-center gap-2">{showParticipantList ? 'Tutup daftar' : 'Lihat daftar'} <span className={`transition-transform ${showParticipantList ? 'rotate-180' : ''}`}>⌄</span></span>
              </button>
              {showParticipantList && <div className="p-5 pt-0 space-y-3">
              <div className="border-b pb-3 flex flex-col md:flex-row justify-between items-center gap-3">

                <div className="flex flex-wrap items-center gap-2">
                  {/* Tombol Hapus Terpilih / Bulk Delete */}
                  {selectedSessionIds.length > 0 && (
                    <button
                      onClick={handleDeleteSelected}
                      disabled={isDeleting}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
                    >
                      {isDeleting ? 'Menghapus...' : `🗑️ Hapus Terpilih (${selectedSessionIds.length})`}
                    </button>
                  )}

                  {/* Tombol Reset Semua */}
                  <button
                    onClick={handleDeleteAll}
                    disabled={isDeleting || sessions.length === 0}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-lg transition-colors"
                  >
                    🗑️ Reset Semua
                  </button>

                  <input
                    type="text"
                    placeholder="🔍 Cari nama/kelas..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="px-3 py-1.5 border rounded-lg text-xs w-44"
                  />

                  <select
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="px-3 py-1.5 border rounded-lg text-xs font-bold text-slate-700 bg-slate-50"
                  >
                    <option value="ALL">Semua Kelas ({uniqueClasses.length})</option>
                    {uniqueClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
                    className="px-3 py-1.5 border rounded-lg text-xs font-bold text-slate-700 bg-slate-50"
                    aria-label="Filter status pengerjaan"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="completed">Selesai</option>
                    <option value="ongoing">Sedang Dikerjakan</option>
                    <option value="paused">Dijeda</option>
                  </select>

                  <button
                      onClick={() => setShowBulkRaporModal(true)}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm"
                    >
                      🖨️ Cetak Rapor Massal
                    </button>

                    {/* 🟢 TOMBOL BARU DI SAMPING CETAK RAPOR MASSAL */}
                    <button
                      onClick={() => setShowBulkCertModal(true)}
                      className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-sm"
                    >
                      📜 Cetak Sertifikat Massal
                    </button>
                </div>
              </div>

              <div className="overflow-x-auto pt-1">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b">
                    <tr>
                      <th className="p-3 text-center w-10">
                        <input
                          type="checkbox"
                          onChange={handleSelectAll}
                          checked={sortedSessions.length > 0 && selectedSessionIds.length === sortedSessions.length}
                          className="rounded text-indigo-600"
                        />
                      </th>
                      <th className="p-3 text-center w-12">No</th>
                      <th className="p-3">{studentSortLabel('name', 'Nama Siswa & Username')}</th>
                      <th className="p-3 text-center">{studentSortLabel('class', 'Kelas')}</th>
                      <th className="p-3 text-center">{studentSortLabel('status', 'Status & Progres')}</th>
                      <th className="p-3 text-center">{studentSortLabel('duration', 'Waktu Pengerjaan')}</th>
                      <th className="p-3 text-center">{studentSortLabel('correct', 'Benar / Total')}</th>
                      <th className="p-3 text-center">{studentSortLabel('score', 'Nilai Akhir')}</th>
                      <th className="p-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedSessions.map((session, idx) => {
                      const isSelected = selectedSessionIds.includes(session.id)
                      return (
                        <tr key={session.id} className={`transition-colors ${isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}`}>
                          <td className="p-3 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectSession(session.id)}
                              className="rounded text-indigo-600"
                            />
                          </td>
                          <td className="p-3 text-center font-bold text-slate-400">{idx + 1}</td>
                          <td className="p-3">
                            <div className="font-bold text-slate-800">{session.full_name}</div>
                            <div className="text-slate-400">@{session.username}</div>
                            {session.recovery_review_required && <span className="mt-1 inline-flex rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">Perlu diperiksa guru · jawaban dipulihkan</span>}
                            <span className={`inline-flex mt-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              session.sitting_label
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-slate-50 text-slate-400 border-slate-200'
                            }`}>
                              {session.sitting_label || 'Data lama'}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-semibold">
                              {session.class_code}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border ${
                                session.status === 'completed'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : session.status === 'paused'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}>
                                {session.status === 'completed'
                                  ? 'Selesai'
                                  : session.status === 'paused'
                                  ? 'Dijeda'
                                  : 'Sedang Dikerjakan'}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                {session.answered_count} / {session.total_questions} dijawab
                              </span>
                            </div>
                          </td>
                          <td className="p-3 text-center text-slate-600 min-w-[150px]">
                            <div className="space-y-1">
                              <div className="text-[10px] text-slate-500"><span className="font-semibold">Mulai:</span>{' '}{session.start_time ? new Date(session.start_time).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</div>
                              <div className="text-[10px] text-slate-500"><span className="font-semibold">Selesai:</span>{' '}{session.completed_at ? new Date(session.completed_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : 'Belum selesai'}</div>
                              <span className="inline-flex px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-bold">Durasi: {session.duration_label || '—'}</span>
                            </div>
                          </td>
                          <td className="p-3 text-center font-bold text-slate-700">
                            {session.correct_count} / {session.total_questions}
                          </td>
                          <td className="p-3 text-center">
                            <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg font-bold">
                              {session.earned_score} / 100
                              <span className="ml-1 block text-[9px] font-semibold text-slate-500">
                                {session.is_provisional ? 'Nilai sementara' : 'Nilai final'}
                              </span>
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex justify-center items-center space-x-1.5">
                              <button
                                onClick={() => handleOpenDetailModal(session)}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold rounded transition-colors"
                              >
                                👁️ Detail & Nilai
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedSessionForDetail(session)
                                  setShowPrintCertModal(true)
                                }}
                                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold rounded transition-colors"
                              >
                                📜 Cetak
                              </button>
                              {/* 🗑️ Tombol Hapus / Reset Hasil Ujian Siswa */}
                              <button
                                onClick={() => handleDeleteSession(session.id, session.full_name)}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded transition-colors"
                                title="Reset / Hapus Hasil Ujian Siswa Ini"
                              >
                                🗑️ Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </div>}
            </div>
          </div>
        )}
        
        {/* TAB 2: RUANG PENILAIAN MANUAL */}
        {mainActiveTab === 'grading' && (
          <div className="space-y-5">
        
            {/* HEADER */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800">
                    📝 Ruang Penilaian Manual
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Pilih peserta untuk memeriksa jawaban dan memberikan nilai secara manual.
                  </p>
                </div>
        
                <div className="bg-indigo-50 border border-indigo-100 rounded-xl px-4 py-3">
                  <span className="text-xs text-indigo-500 font-bold block">
                    TOTAL PESERTA
                  </span>
                  <span className="text-2xl font-black text-indigo-700">
                    {sortedSessions.length}
                  </span>
                </div>
              </div>
            </div>

            {/* FILTER KELAS DAN PENGURUTAN KHUSUS RUANG PENILAIAN */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block">
                  <span className="block text-xs font-bold text-slate-600 mb-2">
                    FILTER KELAS
                  </span>
                  <select
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl bg-white text-sm font-semibold"
                  >
                    <option value="ALL">Semua Kelas</option>
                    {assignedClassCodes.length > 1 && (
                      <option value="ASSIGNED">Kelas Prioritas Saya ({assignedClassCodes.join(', ')})</option>
                    )}
                    {uniqueClasses
                      .filter((classCode) => classCode && classCode !== '-')
                      .sort((a, b) => a.localeCompare(b, 'id'))
                      .map((classCode) => (
                        <option key={classCode} value={classCode}>
                          Kelas {classCode}
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-bold text-slate-600 mb-2">
                    URUTKAN PESERTA
                  </span>
                  <select
                    value={sortByStudent}
                    onChange={(e) => setSortByStudent(e.target.value as typeof sortByStudent)}
                    className="w-full p-3 border border-slate-300 rounded-xl bg-white text-sm font-semibold"
                  >
                    <option value="name">Nama A–Z / Z–A</option>
                    <option value="class">Kelas</option>
                    <option value="score">Nilai</option>
                    <option value="date">Waktu pengerjaan</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-bold text-slate-600 mb-2">
                    ARAH PENGURUTAN
                  </span>
                  <select
                    value={sortOrderStudent}
                    onChange={(e) => setSortOrderStudent(e.target.value as 'asc' | 'desc')}
                    className="w-full p-3 border border-slate-300 rounded-xl bg-white text-sm font-semibold"
                  >
                    <option value="asc">Menaik (A–Z / kecil–besar)</option>
                    <option value="desc">Menurun (Z–A / besar–kecil)</option>
                  </select>
                </label>
              </div>
              <p className="text-xs text-slate-500 mt-3">
                {assignedClassCodes.length > 0
                  ? `Filter awal memprioritaskan kelas tugas: ${assignedClassCodes.join(', ')}. Anda tetap dapat memilih kelas lain atau Semua Kelas.`
                  : 'Tidak ada penugasan wali kelas aktif. Semua kelas ditampilkan secara default.'}
                {' '}Filter ini hanya mengatur tampilan, bukan membatasi hak akses atau kolaborasi.
              </p>
            </div>

            {/* PILIHAN MODE PENILAIAN */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-800 mb-3">
                Pilih Cara Penilaian
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  onClick={() => setGradingMode('student')}
                  className={`p-4 rounded-xl border-2 text-left transition-all ${
                    gradingMode === 'student'
                      ? 'border-indigo-500 bg-indigo-50'
                      : 'border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="text-lg mb-1">👤</div>
                  <div className="font-bold text-sm text-slate-800">
                    Mode per Peserta
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Memeriksa seluruh jawaban uraian satu peserta sekaligus.
                  </p>
                  {gradingMode === 'student' && (
                    <span className="text-[10px] text-indigo-700 font-bold mt-2 block">
                      ✓ MODE AKTIF
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setGradingMode('question')}
                  className={`p-4 rounded-xl border-2 text-left transition-all ${
                    gradingMode === 'question'
                      ? 'border-indigo-500 bg-indigo-50'
                      : 'border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="text-lg mb-1">📝</div>
                  <div className="font-bold text-sm text-slate-800">
                    Mode per Soal
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Memeriksa jawaban semua peserta untuk satu nomor soal.
                  </p>
                  {gradingMode === 'question' && (
                    <span className="text-[10px] text-indigo-700 font-bold mt-2 block">
                      ✓ MODE AKTIF
                    </span>
                  )}
                </button>
              </div>
            </div>
           {/* DAFTAR PESERTA - HANYA TAMPIL PADA MODE PER PESERTA */}
            {gradingMode === 'student' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100">
                  <h3 className="font-bold text-slate-800">
                    📋 Daftar Peserta Ujian
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Klik tombol Buka Penilaian untuk memeriksa jawaban peserta.
                  </p>
                </div>
            
                {sortedSessions.length === 0 ? (
                  <div className="p-10 text-center text-slate-400">
                    Belum ada peserta yang menyelesaikan ujian.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                        <tr>
                          <th className="p-4 text-center w-14">No</th>
                          <th className="p-4">Nama Peserta</th>
                          <th className="p-4 text-center">Kelas</th>
                          <th className="p-4 text-center">Soal Uraian</th>
                          <th className="p-4 text-center">Nilai Saat Ini</th>
                          <th className="p-4 text-center">Aksi</th>
                        </tr>
                      </thead>
            
                      <tbody className="divide-y divide-slate-100">
                        {gradingSortedSessions.map((session, idx) => {
                          const essayQuestions = questions.filter((q) => {
                            const type = q.question_type || 'multiple_choice'
                            return type === 'essay' || type === 'uraian'
                          })
            
                          const rawAnswers = Array.isArray(session.rawAnswers)
                            ? session.rawAnswers
                            : []
            
                          const answeredEssays = essayQuestions.filter((q) => {
                            const ans = rawAnswers.find(
                              (a: any) => a.question_id === q.id
                            )
            
                            const answer = ans?.user_answer ??
                              ans?.selected_answers ??
                              ans?.selected_option
            
                            return hasSubmittedAnswer(answer)
                          }).length
            
                          const pendingEssays = essayQuestions.filter((q) => {
                            const ans = rawAnswers.find(
                              (a: any) => a.question_id === q.id
                            )
            
                            const answer = ans?.user_answer ??
                              ans?.selected_answers ??
                              ans?.selected_option
            
                            return hasSubmittedAnswer(answer) &&
                              (ans?.teacher_score === null || ans?.teacher_score === undefined)
                          }).length
            
                          return (
                            <tr key={session.id} className="hover:bg-slate-50">
                              <td className="p-4 text-center text-slate-400 font-bold">
                                {idx + 1}
                              </td>
            
                              <td className="p-4">
                                <div className="font-bold text-slate-800">
                                  {session.full_name}
                                </div>
                                <div className="text-xs text-slate-400">
                                  @{session.username}
                                </div>
                              </td>
            
                              <td className="p-4 text-center">
                                <span className="px-3 py-1 bg-slate-100 rounded-lg text-xs font-bold text-slate-600">
                                  {session.class_code}
                                </span>
                              </td>
            
                              <td className="p-4 text-center">
                                <div className="font-bold text-slate-700">
                                  {answeredEssays} / {essayQuestions.length}
                                </div>
                                {pendingEssays > 0 ? (
                                  <span className="text-[10px] text-amber-600 font-bold">
                                    {pendingEssays} belum dinilai
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-emerald-600 font-bold">
                                    Tidak ada penilaian tertunda
                                  </span>
                                )}
                              </td>
            
                              <td className="p-4 text-center">
                                <span className="font-black text-indigo-700">
                                  {session.earned_score ?? 0}
                                </span>
                                <span className="text-xs text-slate-400"> / 100</span>
                              </td>
            
                              <td className="p-4 text-center">
                                <button
                                  onClick={() => handleOpenDetailModal(session)}
                                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
                                >
                                  📝 Buka Penilaian
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
            
            {/* MODE PENILAIAN PER SOAL */}
            {gradingMode === 'question' && (
              <div ref={questionGradingTopRef} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden scroll-mt-4">
            
                {/* HEADER MODE PER SOAL */}
                <div className="p-5 border-b border-slate-200">
                  <h3 className="font-bold text-lg text-slate-800">
                    📝 Penilaian Berdasarkan Nomor Soal
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Pilih satu soal untuk memeriksa jawaban seluruh peserta.
                  </p>
            
                  <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => goToGradingQuestion(gradingQuestionIndex - 1)}
                        disabled={gradingQuestionIndex <= 0}
                        className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold disabled:opacity-30"
                      >
                        ← Soal Sebelumnya
                      </button>
            
                      <button
                        type="button"
                        onClick={() => goToGradingQuestion(gradingQuestionIndex + 1)}
                        disabled={gradingQuestionIndex >= essayQuestions.length - 1}
                        className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-30"
                      >
                        Soal Berikutnya →
                      </button>
                    </div>
            
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-2 rounded-lg">
                      Soal {essayQuestions.length > 0 ? gradingQuestionIndex + 1 : 0}
                      {' / '}
                      {essayQuestions.length}
                    </span>
                  </div>
                </div>
            
                {/* PILIH NOMOR SOAL */}
                <div className="p-5 bg-slate-50 border-b border-slate-200">
                  <label className="block text-xs font-bold text-slate-600 mb-2">
                    Pilih Soal yang Akan Dinilai
                  </label>
            
                  <select
                    value={gradingQuestionIndex}
                    onChange={(e) => goToGradingQuestion(Number(e.target.value))}
                    disabled={essayQuestions.length === 0}
                    className="w-full md:w-96 p-3 border border-slate-300 rounded-xl bg-white text-sm font-semibold"
                  >
                    {essayQuestions.map((q, index) => (
                      <option key={q.id} value={index}>
                        Soal {index + 1} — {q.question_type === 'uraian' ? 'Uraian' : 'Essay'}
                      </option>
                    ))}
                  </select>
                </div>
            
                {/* DETAIL SOAL */}
                {essayQuestions.length === 0 ? (
                  <div className="p-10 text-center text-slate-400">
                    Belum ada soal Essay atau Uraian.
                  </div>
                ) : (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Soal #{gradingQuestionIndex + 1}
                      </span>
                      <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-lg">
                        Maksimal {Number(essayQuestions[gradingQuestionIndex]?.max_score) || 1} poin
                      </span>
                    </div>
            
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 leading-relaxed">
                      <MathRenderer
                        content={essayQuestions[gradingQuestionIndex]?.question_text || ''}
                      />
                    </div>
            
                    <details className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                      <summary className="cursor-pointer font-bold text-emerald-800 text-xs">
                        🔑 Lihat Kunci Jawaban
                      </summary>
                      <div className="mt-3 text-sm text-slate-700">
                        Penilaian berdasarkan rubrik atau pedoman guru.
                      </div>
                    </details>
            
                    <details className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                      <summary className="cursor-pointer font-bold text-blue-800 text-xs">
                        📖 Lihat Pembahasan / Rubrik
                      </summary>
                      <div className="mt-3 text-sm text-slate-700">
                        {essayQuestions[gradingQuestionIndex]?.explanation ? (
                          <MathRenderer
                            content={essayQuestions[gradingQuestionIndex].explanation}
                            className="w-full max-w-none text-slate-700"
                          />
                        ) : (
                          'Belum ada pembahasan atau rubrik penilaian.'
                        )}
                      </div>
                    </details>
            
                               {/* DAFTAR JAWABAN SELURUH PESERTA */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="p-4 bg-slate-50 border-b border-slate-200">
                        <h4 className="font-bold text-slate-800">
                          Jawaban Seluruh Peserta
                        </h4>
                        <p className="text-xs text-slate-500 mt-1">
                          Periksa jawaban dan berikan nilai untuk setiap peserta.
                        </p>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {getQuestionGradingData().map((item, idx) => {
                          const scoreKey = `${item.sessionId}_${essayQuestions[gradingQuestionIndex].id}`

                          const currentScore =
                            questionScores[scoreKey] ?? item.score ?? 0
                          return (
                            <div
                              key={item.sessionId}
                              className="p-4 grid grid-cols-1 md:grid-cols-[1fr_180px] gap-4"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                  <span className="text-xs text-slate-400 font-bold">
                                    {idx + 1}.
                                  </span>

                                  <span className="font-bold text-sm text-slate-800">
                                    {item.fullName}
                                  </span>

                                  <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-full">
                                    {item.classCode || 'Tanpa kelas'}
                                  </span>
                                </div>

                                {item.hasAnswer ? (
                                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                                    <p className="text-xs font-bold text-slate-500 mb-1">
                                      JAWABAN PESERTA
                                    </p>

                                    <RichTextEditor
                                      content={normalizeGradingAnswerContent(item.answerText)}
                                      editable={false}
                                      minHeight={72}
                                      className="border-slate-200 shadow-none"
                                    />
                                  </div>
                                ) : (
                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                                    <p className="text-sm text-amber-700">
                                      Belum menjawab soal ini.
                                    </p>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-col justify-center">
                                <label className="text-xs font-bold text-slate-500 mb-2">
                                  NILAI PESERTA
                                </label>

                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min="0"
                                    max={item.maxScore}
                                    step="0.5"
                                    value={currentScore}
                                    onChange={(e) => {
                                      const value = e.target.value
                                      const numericValue =
                                        value === '' ? 0 : Number(value)

                                      setQuestionScores((prev) => ({
                                        ...prev,
                                        [scoreKey]: Math.max(
                                          0,
                                          Math.min(item.maxScore, numericValue)
                                        )
                                      }))

                                      setQuestionGradingHasChanges(true)
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-center font-bold text-lg disabled:bg-slate-100 disabled:text-slate-400"
                                  />

                                  <span className="text-sm text-slate-500 whitespace-nowrap">
                                    / {item.maxScore}
                                  </span>
                                </div>


                              </div>
                            </div>
                          )
                        })}

                        {getQuestionGradingData().length === 0 && (
                          <div className="p-8 text-center text-sm text-slate-500">
                            Belum ada peserta yang dapat ditampilkan.
                          </div>
                        )}
                      </div>

                      {/* TOMBOL SIMPAN SEMUA NILAI */}
                      <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div className="flex-1 min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-3">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={
                                bonusScopeSessions.length > 0 &&
                                bonusScopeSessions.every((session) => {
                                  const answer = (session.rawAnswers || []).find(
                                    (ans: any) => String(ans.question_id) === String(essayQuestions[gradingQuestionIndex]?.id)
                                  )
                                  const key = `${session.id}_${essayQuestions[gradingQuestionIndex]?.id}`
                                  return questionBonuses[key] ?? (Number(answer?.teacher_bonus) > 0)
                                })
                              }
                              onChange={(e) => {
                                const enabled = e.target.checked
                                const questionId = essayQuestions[gradingQuestionIndex]?.id
                                if (!questionId) return
                                setQuestionBonuses((prev) => {
                                  const next = { ...prev }
                                  bonusScopeSessions.forEach((session) => {
                                    next[`${session.id}_${questionId}`] = enabled
                                  })
                                  return next
                                })
                                setQuestionBonusSettingsChanged(true)
                                setQuestionGradingHasChanges(true)
                              }}
                              disabled={bonusScopeSessions.length === 0 || isSavingQuestionScores}
                              className="mt-0.5 h-5 w-5 shrink-0 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                            />
                            <div className="min-w-0 flex-1">
                              <label className="block cursor-pointer text-sm font-bold text-amber-900">
                                🎁 Terapkan bonus untuk semua peserta pada soal ini
                              </label>
                              <p className="mt-1 text-xs text-amber-800">
                                Cakupan: {filterClass === 'ALL' ? 'semua kelas' : filterClass === 'ASSIGNED' ? `kelas prioritas (${assignedClassCodes.join(', ')})` : `kelas ${filterClass}`} · {bonusScopeSessions.length} peserta.
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-900">
                                Jumlah bonus:
                                <input
                                  type="number"
                                  min="0"
                                  max={Number(essayQuestions[gradingQuestionIndex]?.max_score) || 1}
                                  step="0.5"
                                  value={questionBonusAmount}
                                  onChange={(e) => {
                                    const max = Number(essayQuestions[gradingQuestionIndex]?.max_score) || 1
                                    const value = e.target.value === '' ? 0 : Number(e.target.value)
                                    setQuestionBonusAmount(Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0)))
                                    setQuestionBonusSettingsChanged(true)
                                    setQuestionGradingHasChanges(true)
                                  }}
                                  disabled={isSavingQuestionScores}
                                  className="w-20 rounded-lg border border-amber-300 bg-white px-2 py-1 text-center font-bold text-amber-900"
                                />
                                <span>poin (maks. {Number(essayQuestions[gradingQuestionIndex]?.max_score) || 1})</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveAllQuestionScores}
                          disabled={
                            isSavingQuestionScores ||
                            !questionGradingHasChanges ||
                            essayQuestions.length === 0
                          }
                          className="px-5 py-3 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-sm hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition"
                        >
                          {isSavingQuestionScores ? (
                            'Menyimpan Nilai...'
                          ) : (
                            '💾 Simpan Semua Nilai'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {gradingMode === 'question' && essayQuestions.length > 0 && (
              <div className="fixed bottom-4 right-4 z-50 flex flex-row items-center gap-2 sm:bottom-6 sm:right-6" aria-label="Navigasi penilaian per soal">
                <button
                  type="button"
                  onClick={handleSaveAllQuestionScores}
                  disabled={isSavingQuestionScores || !questionGradingHasChanges}
                  title="Simpan perubahan penilaian"
                  aria-label="Simpan perubahan penilaian"
                  className="flex h-11 items-center justify-center gap-2 rounded-full bg-indigo-600 px-4 text-sm font-bold text-white shadow-lg ring-2 ring-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  {isSavingQuestionScores ? '…' : '💾 Simpan'}
                </button>
                <button
                  type="button"
                  onClick={() => questionGradingTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  title="Kembali ke atas"
                  aria-label="Kembali ke atas"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl font-bold text-white shadow-lg ring-2 ring-white transition hover:bg-slate-700"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => goToGradingQuestion(gradingQuestionIndex - 1)}
                  disabled={gradingQuestionIndex <= 0 || isSavingQuestionScores}
                  title="Soal sebelumnya"
                  aria-label="Soal sebelumnya"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl font-bold text-slate-800 shadow-lg ring-2 ring-white transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => goToGradingQuestion(gradingQuestionIndex + 1)}
                  disabled={gradingQuestionIndex >= essayQuestions.length - 1 || isSavingQuestionScores}
                  title="Soal berikutnya"
                  aria-label="Soal berikutnya"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl font-bold text-slate-800 shadow-lg ring-2 ring-white transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ›
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PENGATURAN KOP, TANDA TANGAN & LIVE PREVIEW REAL-TIME */}
        {mainActiveTab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 font-sans">
              <h2 className="text-sm font-bold text-slate-800 uppercase border-b pb-2">
                ⚙️ Form Pengaturan Penandatanganan & Kop Dokumen
              </h2>

              <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-indigo-900 uppercase">
                  ✍️ OPSI PENANDATANGAN DOKUMEN:
                </label>
                <div className="space-y-1.5 text-xs font-medium">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      name="signatoryType"
                      value="both"
                      checked={docSettings.signatoryType === 'both'}
                      onChange={() => setDocSettings({ ...docSettings, signatoryType: 'both' })}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Keduanya (Guru Kelas & Kepala Sekolah)</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      name="signatoryType"
                      value="principal_only"
                      checked={docSettings.signatoryType === 'principal_only'}
                      onChange={() => setDocSettings({ ...docSettings, signatoryType: 'principal_only' })}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Hanya Kepala Sekolah</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      name="signatoryType"
                      value="teacher_only"
                      checked={docSettings.signatoryType === 'teacher_only'}
                      onChange={() => setDocSettings({ ...docSettings, signatoryType: 'teacher_only' })}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Hanya Guru Kelas / Wali Kelas</span>
                  </label>
                </div>

                <div className="pt-2 border-t border-indigo-200">
                  <label className="flex items-center space-x-2 text-xs font-bold text-indigo-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={docSettings.includeParentSign}
                      onChange={(e) => setDocSettings({ ...docSettings, includeParentSign: e.target.checked })}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Sertakan Kolom Tanda Tangan Orang Tua / Wali Murid</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">NAMA SEKOLAH / INSTANSI</label>
                <input
                  type="text"
                  value={docSettings.schoolName}
                  onChange={(e) => setDocSettings({ ...docSettings, schoolName: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">ALAMAT SEKOLAH / KOP</label>
                <input
                  type="text"
                  value={docSettings.schoolAddress}
                  onChange={(e) => setDocSettings({ ...docSettings, schoolAddress: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">KOTA PENERBITAN</label>
                  <input
                    type="text"
                    value={docSettings.issuePlace}
                    onChange={(e) => setDocSettings({ ...docSettings, issuePlace: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">TARGET KKM</label>
                  <input
                    type="number"
                    value={docSettings.kkmTarget}
                    onChange={(e) => setDocSettings({ ...docSettings, kkmTarget: Number(e.target.value) })}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs font-bold text-center"
                  />
                </div>
              </div>

              {(docSettings.signatoryType === 'both' || docSettings.signatoryType === 'principal_only') && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <span className="text-xs font-bold text-indigo-700 block">👤 DATA KEPALA SEKOLAH</span>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500">NAMA KEPALA SEKOLAH</label>
                    <input
                      type="text"
                      value={docSettings.principalName}
                      onChange={(e) => setDocSettings({ ...docSettings, principalName: e.target.value })}
                      className="w-full p-1.5 border border-slate-300 rounded text-xs font-semibold bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500">NIP KEPALA SEKOLAH</label>
                    <input
                      type="text"
                      value={docSettings.principalNip}
                      onChange={(e) => setDocSettings({ ...docSettings, principalNip: e.target.value })}
                      className="w-full p-1.5 border border-slate-300 rounded text-xs font-mono bg-white"
                    />
                  </div>
                </div>
              )}

              {(docSettings.signatoryType === 'both' || docSettings.signatoryType === 'teacher_only') && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <span className="text-xs font-bold text-indigo-700 block">👤 DATA GURU / WALI KELAS</span>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500">NAMA GURU KELAS</label>
                    <input
                      type="text"
                      value={docSettings.teacherName}
                      onChange={(e) => setDocSettings({ ...docSettings, teacherName: e.target.value })}
                      className="w-full p-1.5 border border-slate-300 rounded text-xs font-semibold bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500">NIP GURU KELAS</label>
                    <input
                      type="text"
                      value={docSettings.teacherNip}
                      onChange={(e) => setDocSettings({ ...docSettings, teacherNip: e.target.value })}
                      className="w-full p-1.5 border border-slate-300 rounded text-xs font-mono bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* LIVE PREVIEW REAL-TIME */}
            <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 flex flex-col">
              <div className="flex justify-between items-center border-b pb-3">
                <span className="text-xs font-bold text-emerald-700 uppercase flex items-center space-x-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Live Preview Real-Time Layout</span>
                </span>

                <div className="flex space-x-1 bg-slate-100 p-1 rounded-lg text-xs font-bold">
                  <button
                    onClick={() => setPreviewDocType('raport')}
                    className={`px-3 py-1 rounded-md transition-all ${
                      previewDocType === 'raport' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    👁️ Preview Rapor
                  </button>
                  <button
                    onClick={() => setPreviewDocType('certificate')}
                    className={`px-3 py-1 rounded-md transition-all ${
                      previewDocType === 'certificate' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    👁️ Preview Sertifikat
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-slate-100 p-4 rounded-xl overflow-y-auto max-h-[650px] flex justify-center border">
                {previewDocType === 'raport' ? (
                  <div className="w-full bg-white p-6 shadow-md rounded-xl border border-slate-200 text-slate-900 font-sans text-xs space-y-4">
                    <div className="border-b-2 border-indigo-600 pb-3 flex items-center justify-between text-center">
                      <SmartLogo candidates={SD_LOGO_CANDIDATES} alt="Logo SD" fallbackText="SD" className="w-12 h-12 object-contain" />
                      <div className="flex-1 px-3">
                        <span className="bg-indigo-600 text-white rounded-full px-3 py-0.5 text-[10px] font-bold tracking-widest uppercase inline-block mb-1">
                          Laporan Capaian CBT
                        </span>
                        <h2 className="text-base font-black uppercase text-slate-900 tracking-wide">{docSettings.schoolName}</h2>
                        <p className="text-[10px] text-slate-500">{docSettings.schoolAddress}</p>
                      </div>
                      <SmartLogo candidates={TKA_LOGO_CANDIDATES} alt="Logo TKA" fallbackText="TKA" className="w-12 h-12 object-contain" />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs border border-slate-200 rounded-xl p-3 bg-slate-50">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Nama Peserta</span>
                        <strong className="text-slate-900">{dummyStudent.full_name}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Kelas / Rombel</span>
                        <strong className="text-slate-900">{dummyStudent.class_code}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Nama Ujian</span>
                        <strong>{exam?.title || 'Simulasi TKA'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Subtes / Topik</span>
                        <strong className="uppercase">{exam?.subtest || 'TKA'}</strong>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <table className="w-full border-collapse text-xs text-center">
                        <thead className="bg-slate-900 text-white font-bold">
                          <tr>
                            <th className="p-2.5 text-left pl-3">Subtes</th>
                            <th className="p-2.5 w-16">KKM</th>
                            <th className="p-2.5 w-24">Skor Siswa</th>
                            <th className="p-2.5 w-28">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="bg-white border-t border-slate-200">
                            <td className="p-2.5 text-left pl-3 font-bold uppercase text-slate-800">{exam?.subtest || 'TKA'}</td>
                            <td className="p-2.5 font-semibold text-slate-600">{docSettings.kkmTarget}</td>
                            <td className="p-2.5 font-black text-indigo-700 text-sm">{dummyStudent.earned_score}</td>
                            <td className="p-2.5">
                              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full font-bold text-[10px]">
                                ✓ TUNTAS KKM
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <DynamicSignatureBlock studentClass={dummyStudent.class_code} />
                  </div>
                ) : (
                  <div className="w-full bg-gradient-to-br from-amber-50/80 via-white to-slate-50 p-6 shadow-xl rounded-xl border-4 border-indigo-950 relative overflow-hidden font-serif text-center flex flex-col justify-between">
                    <img
                      src="/logo-sd-getasan.png"
                      alt="Watermark"
                      onError={(e: any) => {
                        e.target.src = 'https://upload.wikimedia.org/wikipedia/commons/9/9c/Logo_TUT_WURI_HANDAYANI.svg'
                      }}
                      className="absolute inset-0 m-auto w-56 h-56 opacity-[0.04] object-contain pointer-events-none"
                    />

                    <div className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-amber-500 m-2"></div>
                    <div className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-amber-500 m-2"></div>
                    <div className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-amber-500 m-2"></div>
                    <div className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-amber-500 m-2"></div>

                    <div className="relative z-10 space-y-2">
                      <SmartLogo candidates={SD_LOGO_CANDIDATES} alt="Logo SD" fallbackText="SD" className="w-10 h-10 mx-auto object-contain mb-1" />
                      <h2 className="text-[11px] font-sans font-extrabold uppercase tracking-widest text-indigo-950">
                        {docSettings.schoolName}
                      </h2>
                      <h1 className="text-lg font-black tracking-widest text-slate-900 uppercase my-1 border-b-2 border-amber-500 inline-block px-6 pb-1">
                        {docSettings.certificateTitle}
                      </h1>
                      <p className="text-[10px] font-sans text-slate-500 uppercase tracking-wider">Diberikan Secara Resmi Kepada:</p>
                      
                      <h3 className="text-base font-black text-indigo-900 underline decoration-amber-500 decoration-2 tracking-wide py-0.5">
                        {dummyStudent.full_name}
                      </h3>
                      
                      <p className="text-[10px] font-sans text-slate-700 max-w-sm mx-auto leading-relaxed">
                        Telah menyelesaikan Ujian <strong>{exam?.title}</strong> dengan Capaian Skor Akhir:
                      </p>

                      <div className="my-2">
                        <div className="inline-flex items-center justify-center bg-gradient-to-r from-amber-500 to-amber-600 text-white font-sans font-black text-lg px-6 py-1.5 rounded-full shadow-md border-2 border-amber-300">
                          {dummyStudent.earned_score} <span className="text-xs font-normal text-amber-100 ml-1">/ 100</span>
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 mt-4">
                      <DynamicSignatureBlock studentClass={dummyStudent.class_code} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 📝 MODAL REVIEW & PENILAIAN GURU (INPUT ESSAY MANUAL + BONUS + OVERRIDE) */}
      {selectedSessionForDetail && !showPrintCertModal && (
        <div className="fixed inset-0 bg-slate-100 z-50 flex items-stretch justify-stretch">
        <div className="bg-white w-full h-full flex flex-col overflow-hidden">
            <div className="px-2.5 py-2 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-x-3 gap-y-1 shrink-0">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="hidden sm:inline-flex shrink-0 text-[9px] bg-indigo-500 px-1.5 py-0.5 rounded font-bold uppercase">PENILAIAN</span>
                <h3 className="min-w-0 truncate text-xs sm:text-sm font-bold">
                  📝 Lembar Jawaban: {selectedSessionForDetail.full_name}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={() => goToGradingSession(gradingSessionIndex - 1)} disabled={gradingSessionIndex <= 0} aria-label="Peserta sebelumnya" className="rounded-md bg-slate-700 px-2 py-1 text-[10px] font-semibold hover:bg-slate-600 disabled:opacity-30">← Sebelumnya</button>
                <span className="whitespace-nowrap text-[10px] text-slate-300">Peserta {gradingSessionIndex + 1}/{gradingSortedSessions.length}</span>
                <button type="button" onClick={() => goToGradingSession(gradingSessionIndex + 1)} disabled={gradingSessionIndex >= gradingSortedSessions.length - 1} aria-label="Peserta berikutnya" className="rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-semibold hover:bg-indigo-500 disabled:opacity-30">Berikutnya →</button>
                <button onClick={() => {
                  if (gradingHasChanges) {
                    const confirmLeave = window.confirm('Ada perubahan nilai yang belum disimpan. Yakin ingin menutup penilaian?')
                    if (!confirmLeave) return
                  }
                  setGradingHasChanges(false)
                  setSelectedSessionForDetail(null)
                }} aria-label="Tutup penilaian" className="ml-1 px-1 text-white font-bold text-base hover:text-rose-300">✕</button>
              </div>
            </div>

            
          <div className="p-2 md:p-3 overflow-y-auto space-y-3 flex-1 text-sm">
          {/* FILTER JENIS SOAL */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="font-bold text-slate-700 text-xs">
                  🔎 Filter Jenis Soal
                </span>
                <span className="text-[10px] text-slate-500">
                  Pilih jenis soal yang ingin dinilai
                </span>
              </div>
          
              <div className="flex flex-wrap gap-2">
                {[
                  { value: 'all', label: 'Semua Soal' },
                  { value: 'essay', label: 'Essay / Uraian' },
                  { value: 'multiple_choice', label: 'Pilihan Ganda' },
                  { value: 'complex_multiple_choice', label: 'PG Kompleks' },
                  { value: 'true_false_matrix', label: 'Matriks Benar-Salah' }
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setGradingQuestionFilter(item.value as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                      gradingQuestionFilter === item.value
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-indigo-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                 <div className="flex flex-wrap items-center gap-2 mt-3">
                <label className="text-xs font-bold text-slate-700">
                  Status Nilai:
                </label>
                 <select
                  value={gradingStatusFilter}
                  onChange={(e) =>
                    setGradingStatusFilter(e.target.value as any)
                  }
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Semua Status</option>
                  <option value="ungraded">Belum Dinilai</option>
                  <option value="wrong">Salah / Nilai 0</option>
                  <option value="low">Nilai Kurang</option>
                  <option value="maximum">Nilai Maksimal</option>
                </select>
              </div>
              </div>
          
             

              <div className="mt-2 text-[10px] text-slate-500">
                Menampilkan {getFilteredGradingQuestions().length} dari {questions.length} soal
              </div>
            </div>

              {getFilteredGradingQuestions().map((q, idx) => {
                const rawAns = sessionAnswersMap[q.id]
                const evalRes = evaluateAnswer(q, rawAns)
                const qMax = Number(q.max_score) || 1
                const isEssay = q.question_type === 'essay' || q.question_type === 'uraian'

                return (
                  <div key={q.id} className="p-3 md:p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-3">
                    <div className="flex justify-between items-center border-b pb-2">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-800">Soal #{idx + 1}</span>
                        <span className="px-2 py-0.5 bg-slate-200 text-slate-700 text-[10px] font-bold rounded uppercase">
                          {isEssay ? 'Uraian / Essay' : q.question_type === 'complex_multiple_choice' ? 'PG Kompleks' : q.question_type === 'true_false_matrix' ? 'Matriks' : 'Pilihan Ganda'}
                        </span>
                      </div>

                      {isEssay ? (
                        <span className="text-indigo-700 font-bold bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 text-xs">
                          📝 Perlu Penilaian Guru (Maks: {qMax} Poin)
                        </span>
                      ) : evalRes.isCorrect ? (
                        <span className="text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 text-xs">
                          ✅ Benar (+{qMax})
                        </span>
                      ) : (
                        <span className="text-rose-600 font-bold bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 text-xs">
                          ❌ Salah (0)
                        </span>
                      )}
                    </div>

                    <div className="text-slate-800 font-medium text-base leading-relaxed">
                      <MathRenderer content={q.question_text} />
                    </div>
                    {/* DROPDOWN KUNCI JAWABAN DAN PEMBAHASAN */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    
                      {/* DROPDOWN KUNCI JAWABAN */}
                      <details className="group bg-emerald-50 border border-emerald-200 rounded-xl overflow-hidden">
                        <summary className="cursor-pointer list-none flex items-center justify-between p-3 font-bold text-emerald-800 text-xs">
                          <span>🔑 Lihat Kunci Jawaban</span>
                          <span className="transition-transform group-open:rotate-180">▼</span>
                        </summary>
                    
                        <div className="px-4 pb-4 pt-1 text-sm text-slate-700 space-y-2">
                    
                          {isEssay ? (
                            <p>Penilaian berdasarkan rubrik atau pedoman guru.</p>
                          ) : q.question_type === 'true_false_matrix' ? (
                            <div className="space-y-2">
                              {Object.entries(q.correct_answers || {}).map(
                                ([statementId, answer]: [string, any]) => {
                                  const statement = Array.isArray(q.options)
                                    ? q.options.find(
                                        (item: any) =>
                                          String(item.id) === String(statementId)
                                      )
                                    : null
                    
                                  return (
                                    <div key={statementId}>
                                      <span className="font-semibold">
                                        {statement?.text || statementId}:
                                      </span>{' '}
                                      <span className="font-bold text-emerald-700">
                                        {String(answer)}
                                      </span>
                                    </div>
                                  )
                                }
                              )}
                            </div>
                          ) : q.question_type === 'complex_multiple_choice' ? (
                            <div className="font-bold text-emerald-700">
                              {Array.isArray(q.correct_answers)
                                ? q.correct_answers.join(', ')
                                : String(q.correct_answers || q.correct_option || '-')}
                            </div>
                          ) : (
                            <div className="font-bold text-emerald-700">
                              {q.correct_option || '-'}
                            </div>
                          )}
                    
                        </div>
                      </details>
                    
                      {/* DROPDOWN PEMBAHASAN */}
                      <details className="group bg-blue-50 border border-blue-200 rounded-xl overflow-hidden">
                        <summary className="cursor-pointer list-none flex items-center justify-between p-3 font-bold text-blue-800 text-xs">
                          <span>📖 Lihat Pembahasan / Rubrik</span>
                          <span className="transition-transform group-open:rotate-180">▼</span>
                        </summary>
                    
                        <div className="px-4 pb-4 pt-1 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {q.explanation ? (
                            <MathRenderer content={q.explanation} />
                          ) : (
                            <span className="text-slate-400 italic">
                              Belum ada pembahasan atau rubrik penilaian.
                            </span>
                          )}
                        </div>
                      </details>
                    
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200 font-semibold text-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Jawaban Siswa:</span>
                      {isEssay ? (
                        <div className="text-slate-900 bg-slate-50 p-4 rounded-lg border border-slate-200 text-sm leading-relaxed min-h-[60px]">
                          <MathRenderer content={evalRes.displayVal === 'Kosong' && sessionAnswerPhotos[q.id]?.length ? 'Jawaban dikirim melalui foto.' : evalRes.displayVal} />
                        </div>
                      ) : (
                        <span>{evalRes.displayVal}</span>
                      )}
                      {isEssay && sessionAnswerPhotos[q.id]?.length > 0 && (
                        <div className="mt-3 space-y-2">
                          <p className="text-xs font-bold text-sky-800">📷 Foto jawaban siswa ({sessionAnswerPhotos[q.id].length})</p>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {sessionAnswerPhotos[q.id].map((photo, photoIndex) => (
                              <a key={photo.id} href={photo.signedUrl} target="_blank" rel="noreferrer" className="block rounded-lg border border-sky-200 bg-sky-50 p-1.5">
                                <img src={photo.signedUrl} alt={`Foto jawaban siswa ${photoIndex + 1}`} className="h-40 w-full rounded object-contain bg-white" />
                                <span className="block text-center text-[10px] font-semibold text-sky-800">Buka foto {photoIndex + 1}</span>
                              </a>
                            ))}
                          </div>
                          <p className="text-[10px] text-amber-700">Foto dapat diperiksa dan dinilai manual. Bantuan AI saat ini menilai teks yang diketik, belum membaca tulisan tangan pada foto.</p>
                        </div>
                      )}
                    </div>

                    {/* Input Penilaian Manual Khusus Soal Essay (Default Skor = 3) */}
                    {isEssay && (
                      <div className="space-y-3 pt-2 border-t border-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-indigo-50/50 px-2.5 py-2">
                          <div className="min-w-0">
                            <span className="font-bold text-indigo-950 text-[11px] block">✏️ Nilai Essay</span>
                            <span className="text-[9px] text-slate-500">Guru menentukan nilai (0–{qMax})</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={qMax}
                              step={0.5}
                              value={essayScores[q.id] ?? 0}
                              onChange={(e) => handleEssayScoreChange(q.id, Number(e.target.value), qMax)}
                              aria-label={`Nilai essay maksimal ${qMax}`}
                              className="w-16 rounded-lg border-2 border-indigo-400 bg-white p-1.5 text-center text-sm font-black text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                            />
                            <span className="font-bold text-indigo-900 text-[11px]">/ {qMax}</span>
                            <button
                              type="button"
                              onClick={() => requestAiEssaySuggestion(q, rawAns, qMax)}
                              disabled={aiEssayLoading[q.id] || evalRes.isUnanswered}
                              title="AI memberi saran dan alasan, tidak otomatis menyimpan atau menetapkan nilai"
                              className="rounded-lg bg-violet-700 px-2.5 py-2 text-[10px] font-bold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {aiEssayLoading[q.id] ? 'Menilai…' : '✨ Saran AI'}
                            </button>
                          </div>
                        </div>

                        {aiEssaySuggestions[q.id]?.error && (
                          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{aiEssaySuggestions[q.id].error}</p>
                        )}
                        {aiEssaySuggestions[q.id] && !aiEssaySuggestions[q.id].error && (
                            <div className="rounded-lg border border-violet-200 bg-white p-3 space-y-2 text-xs text-slate-700">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-bold text-violet-900">Saran AI: {aiEssaySuggestions[q.id].suggestedScore} / {qMax} poin · {aiEssaySuggestions[q.id].provider}</p>
                                <button
                                  type="button"
                                  onClick={() => handleEssayScoreChange(q.id, aiEssaySuggestions[q.id].suggestedScore, qMax)}
                                  className="rounded-lg border border-violet-300 px-3 py-1.5 font-bold text-violet-800 hover:bg-violet-50"
                                >
                                  Gunakan skor saran
                                </button>
                              </div>
                              {aiEssaySuggestions[q.id].strengths && <p><strong>Yang sudah baik:</strong> {aiEssaySuggestions[q.id].strengths}</p>}
                              {aiEssaySuggestions[q.id].improvements && <p><strong>Yang perlu diperbaiki:</strong> {aiEssaySuggestions[q.id].improvements}</p>}
                              {aiEssaySuggestions[q.id].feedback && <p><strong>Catatan:</strong> {aiEssaySuggestions[q.id].feedback}</p>}
                            </div>
                          )}
                        </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* PANEL CONTROL NILAI BONUS & OVERRIDE */}
            <div className="px-3 py-1.5 border-t bg-slate-100 space-y-1 font-sans text-xs shrink-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center gap-1.5">
                  <label className="text-[10px] font-bold text-slate-700">🎁 Bonus:</label>
                  <input type="number" min={0} max={100} value={bonusPoints} onChange={(e) => handleBonusChange(Number(e.target.value))} disabled={isOverrideScore} aria-label="Nilai bonus tambahan" className="w-14 rounded border px-1.5 py-1 text-center text-xs font-bold text-indigo-700 disabled:bg-slate-100 disabled:text-slate-400" />
                  <span className="text-[10px] text-slate-500">poin</span>
                </div>
                {gradingMode === 'student' && (
                  <label title="Jika tidak dicentang, nilai 1 hanya pratinjau dan essay tetap menunggu penilaian guru." className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-900 cursor-pointer select-none">
                    <input type="checkbox" checked={confirmDefaultEssayScore} onChange={(e) => setConfirmDefaultEssayScore(e.target.checked)} className="h-3.5 w-3.5 rounded" />
                    <span>Tetapkan nilai 1 otomatis</span>
                  </label>
                )}
                <label className="ml-auto flex items-center gap-1.5 text-[10px] font-bold text-indigo-900 cursor-pointer select-none">
                  <input type="checkbox" checked={isOverrideScore} onChange={(e) => handleOverrideToggle(e.target.checked)} className="h-3.5 w-3.5 rounded text-indigo-600 focus:ring-indigo-500" />
                  <span>⚙️ Override total</span>
                </label>
              </div>
              <div className="flex justify-between items-center gap-2">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-slate-700">Nilai Akhir Terhitung:</span>
                  {isOverrideScore ? (
                    <div className="flex items-center space-x-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={customFinalScore}
                        onChange={(e) => {
                            setCustomFinalScore(Number(e.target.value))
                            setGradingHasChanges(true)
                          }}
                        className="w-24 px-3 py-1 border-2 border-amber-500 rounded-lg font-black text-sm text-amber-700 bg-amber-50 text-center focus:outline-none"
                      />
                      <span className="text-slate-500 font-bold">/ 100 (Manual)</span>
                    </div>
                  ) : (
                    <span className="px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg font-black text-sm">
                      {customFinalScore} / 100{' '}
                      <span className="text-[10px] font-normal text-slate-500">
                        (Otomatis {bonusPoints > 0 ? `+ Bonus ${bonusPoints}` : ''})
                      </span>
                    </span>
                  )}
                </div>

                <button
                  onClick={handleSaveAssessment}
                  disabled={isSavingScore}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50"
                >
                  {isSavingScore ? 'Menyimpan...' : '💾 Simpan Nilai'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 📜 MODAL CETAK SERTIFIKAT SINGLE */}
      {showPrintCertModal && selectedSessionForDetail && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center no-print">
              <div><span className="font-bold text-sm">📜 Pratinjau Sertifikat Kelulusan Siswa</span>{publicationMessage && <p className="mt-1 text-[11px] text-amber-200">{publicationMessage}</p>}</div>
              <div className="flex items-center space-x-2">
                <button onClick={() => void sendCurrentExamCertificate()} disabled={publicationBusy} className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg disabled:opacity-50">
                  {publicationBusy ? 'Mengirim…' : 'Kirim ke Siswa'}
                </button>
                <button onClick={handlePrint} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg">
                  🖨️ Cetak / Simpan PDF
                </button>
                <button onClick={() => setShowPrintCertModal(false)} className="px-3 py-1.5 bg-slate-700 text-white font-bold text-xs rounded-lg">
                  Tutup
                </button>
              </div>
            </div>

            <div id="printable-area" className="p-10 font-serif text-slate-900 bg-gradient-to-br from-amber-50/80 via-white to-slate-50 border-[12px] border-double border-indigo-950 rounded-xl relative m-4 text-center">
              <img
                src="/logo-sd-getasan.png"
                alt="Watermark"
                onError={(e: any) => {
                  e.target.src = 'https://upload.wikimedia.org/wikipedia/commons/9/9c/Logo_TUT_WURI_HANDAYANI.svg'
                }}
                className="absolute inset-0 m-auto w-72 h-72 opacity-[0.04] object-contain pointer-events-none"
              />

              <div className="relative z-10 space-y-3">
                <SmartLogo candidates={SD_LOGO_CANDIDATES} alt="Logo SD" fallbackText="SD" className="w-14 h-14 mx-auto object-contain" />
                <h2 className="text-xs font-sans font-black uppercase text-indigo-950 tracking-widest">{docSettings.schoolName}</h2>
                <h1 className="text-2xl font-black tracking-widest text-slate-900 uppercase border-b-2 border-amber-500 pb-1 inline-block px-8 my-2">
                  {docSettings.certificateTitle}
                </h1>
                <p className="text-xs font-sans text-slate-500 uppercase tracking-widest">Diberikan secara resmi kepada:</p>
                
                <h2 className="text-2xl font-black text-indigo-900 underline decoration-amber-500 decoration-2 uppercase my-2">
                  {selectedSessionForDetail.full_name}
                </h2>
                
                <p className="text-xs font-sans text-slate-700 max-w-xl mx-auto leading-relaxed">
                  Telah menyelesaikan Ujian <strong>"{exam?.title}"</strong> Subtes <strong className="uppercase">{exam?.subtest}</strong> dengan Raihan Capaian Skor Resmi:
                </p>

                <div className="my-3">
                  <div className="inline-flex items-center justify-center bg-gradient-to-r from-amber-500 to-amber-600 text-white font-sans font-black text-2xl px-8 py-2 rounded-full shadow-lg border-2 border-amber-300">
                    {selectedSessionForDetail.earned_score} <span className="text-xs font-normal text-amber-100 ml-1">/ 100</span>
                  </div>
                </div>

                <div className="pt-6">
                  <DynamicSignatureBlock studentClass={selectedSessionForDetail.class_code} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 📑 MODAL CETAK RAPOR MASSAL KELAS */}
      {showBulkRaporModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center no-print">
              <span className="font-bold text-sm">🖨️ Cetak Kolektif Rapor Ujian ({sortedSessions.length} Siswa)</span>
              <div className="flex items-center space-x-2">
                <button onClick={handlePrint} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg">
                  🖨️ Cetak / Simpan PDF Satu Kelas
                </button>
                <button onClick={() => setShowBulkRaporModal(false)} className="px-3 py-1.5 bg-slate-700 text-white font-bold text-xs rounded-lg">
                  Tutup
                </button>
              </div>
            </div>

            <div id="printable-area" className="p-8 overflow-y-auto font-sans text-slate-900 bg-white space-y-12">
              {sortedSessions.map((student, studentIndex) => (
                <div key={student.id} className={studentIndex < sortedSessions.length - 1 ? 'page-break pb-12 border-b-2 border-dashed border-slate-300' : ''}>
                  <div className="border-b-2 border-indigo-600 pb-3 mb-4 flex items-center justify-between text-center">
                    <SmartLogo candidates={SD_LOGO_CANDIDATES} alt="Logo SD" fallbackText="SD" className="w-14 h-14 object-contain" />
                    <div className="flex-1 px-4">
                      <span className="bg-indigo-600 text-white rounded-full px-3 py-0.5 text-[10px] font-bold tracking-widest uppercase inline-block mb-1">
                        Laporan Capaian CBT
                      </span>
                      <h2 className="text-base font-black uppercase text-slate-900 tracking-wide">{docSettings.schoolName}</h2>
                      <p className="text-xs text-slate-500">{docSettings.schoolAddress}</p>
                    </div>
                    <SmartLogo candidates={TKA_LOGO_CANDIDATES} alt="Logo TKA" fallbackText="TKA" className="w-14 h-14 object-contain" />
                  </div>

                  <div className="text-center mb-4">
                    <h3 className="text-sm font-black uppercase text-indigo-900 tracking-wider">RAPOR CAPAIAN SIMULASI TKA</h3>
                    <p className="text-xs font-semibold text-slate-500">Paket Ujian: {exam?.title} | Subtes: {exam?.subtest}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs font-medium border border-slate-200 rounded-xl p-3.5 mb-4 bg-slate-50">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Nama Peserta</span>
                      <strong className="text-slate-900">{student.full_name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Kelas / Rombel</span>
                      <strong className="text-slate-900">{student.class_code}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Username</span>
                      <strong>@{student.username}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Tanggal Cetak</span>
                      <strong>{docSettings.issueDate}</strong>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 overflow-hidden mb-6">
                    <table className="w-full border-collapse text-xs text-center">
                      <thead className="bg-slate-900 text-white font-bold">
                        <tr>
                          <th className="p-2.5 text-left pl-3">Nama Ujian</th>
                          <th className="p-2.5 w-28">Subtes</th>
                          <th className="p-2.5 w-20">KKM</th>
                          <th className="p-2.5 w-28">Skor Siswa</th>
                          <th className="p-2.5 w-32">Status Ketuntasan</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="bg-white border-t border-slate-200">
                          <td className="p-2.5 text-left pl-3 font-bold">{exam?.title}</td>
                          <td className="p-2.5 uppercase font-semibold text-slate-700">{exam?.subtest}</td>
                          <td className="p-2.5 font-semibold text-slate-600">{docSettings.kkmTarget}</td>
                          <td className="p-2.5 font-black text-indigo-700 text-sm">{student.earned_score}</td>
                          <td className="p-2.5 font-bold">
                            {student.earned_score >= docSettings.kkmTarget ? (
                              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[10px]">✓ TUNTAS</span>
                            ) : (
                              <span className="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-full text-[10px]">✕ BELUM TUNTAS</span>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <DynamicSignatureBlock studentClass={student.class_code} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* 📜 MODAL CETAK SERTIFIKAT MASSAL KELAS */}
      {showBulkCertModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center no-print">
              <span className="font-bold text-sm">📜 Cetak Kolektif Sertifikat ({sortedSessions.length} Siswa)</span>
              <div className="flex items-center space-x-2">
                <button onClick={handlePrint} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg">
                  🖨️ Cetak / Simpan PDF Satu Kelas
                </button>
                <button onClick={() => setShowBulkCertModal(false)} className="px-3 py-1.5 bg-slate-700 text-white font-bold text-xs rounded-lg">
                  Tutup
                </button>
              </div>
            </div>

            <div id="printable-area" className="p-8 overflow-y-auto bg-white space-y-12">
              {sortedSessions.map((student, studentIndex) => (
                <div key={student.id} className={studentIndex < sortedSessions.length - 1 ? 'page-break border-b-2 border-dashed border-slate-300 pb-12' : ''}>
                  <div className="p-10 font-serif text-slate-900 bg-gradient-to-br from-amber-50/80 via-white to-slate-50 border-[12px] border-double border-indigo-950 rounded-xl relative text-center min-h-[600px] flex flex-col justify-between">
                    <img
                      src="/logo-sd-getasan.png"
                      alt="Watermark"
                      onError={(e: any) => {
                        e.target.src = 'https://upload.wikimedia.org/wikipedia/commons/9/9c/Logo_TUT_WURI_HANDAYANI.svg'
                      }}
                      className="absolute inset-0 m-auto w-72 h-72 opacity-[0.04] object-contain pointer-events-none"
                    />

                    <div className="relative z-10 space-y-3">
                      <SmartLogo candidates={SD_LOGO_CANDIDATES} alt="Logo SD" fallbackText="SD" className="w-14 h-14 mx-auto object-contain" />
                      <h2 className="text-xs font-sans font-black uppercase text-indigo-950 tracking-widest">{docSettings.schoolName}</h2>
                      <h1 className="text-2xl font-black tracking-widest text-slate-900 uppercase border-b-2 border-amber-500 pb-1 inline-block px-8 my-2">
                        {docSettings.certificateTitle}
                      </h1>
                      <p className="text-xs font-sans text-slate-500 uppercase tracking-widest">Diberikan secara resmi kepada:</p>
                      
                      <h2 className="text-2xl font-black text-indigo-900 underline decoration-amber-500 decoration-2 uppercase my-2">
                        {student.full_name}
                      </h2>
                      
                      <p className="text-xs font-sans text-slate-700 max-w-xl mx-auto leading-relaxed">
                        Telah menyelesaikan Ujian <strong>"{exam?.title}"</strong> Subtes <strong className="uppercase">{exam?.subtest}</strong> dengan Raihan Capaian Skor Resmi:
                      </p>

                      <div className="my-3">
                        <div className="inline-flex items-center justify-center bg-gradient-to-r from-amber-500 to-amber-600 text-white font-sans font-black text-2xl px-8 py-2 rounded-full shadow-lg border-2 border-amber-300">
                          {student.earned_score} <span className="text-xs font-normal text-amber-100 ml-1">/ 100</span>
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 pt-6">
                      <DynamicSignatureBlock studentClass={student.class_code} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ExamResultsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center font-semibold text-slate-500">Memuat rekapitulasi nilai...</div>}>
      <ExamResultsContent />
    </Suspense>
  )
}
