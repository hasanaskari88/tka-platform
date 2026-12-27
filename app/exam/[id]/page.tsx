'use client'

import { useEffect, useState, useRef, Suspense } from 'react'
import dynamic from 'next/dynamic'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

import MathRenderer from '@/components/MathRenderer'

type ExamAnswerJson = string | number | boolean | null | { [key: string]: ExamAnswerJson | undefined } | ExamAnswerJson[]
type ExamAnswerDbFields = {
  user_answer: string | null
  selected_option: string | null
  selected_answers: ExamAnswerJson | null
}
type ExamPendingAnswerEdit = {
  answer?: { value: ExamAnswerJson; expected: ExamAnswerDbFields }
  is_flagged?: { value: boolean; expected: boolean }
}
type ExamAnswerPatch = {
  question_id: string
  answer?: ExamAnswerDbFields
  expected_answer?: ExamAnswerDbFields
  is_flagged?: boolean
  expected_is_flagged?: boolean
}

const RichTextEditor = dynamic(
  () => import('@/components/editor/RichTextEditor'),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[240px] rounded-xl border border-slate-300 bg-slate-50 p-4 text-xs text-slate-500">
        Menyiapkan editor jawaban...
      </div>
    ),
  }
)

const PROCTOR_TAB_SWITCH_THRESHOLD_MS = 3_000

function getPlainAnswerText(value: any): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/<br\s*\/?\s*>/gi, ' ').replace(/<\/p\s*>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').replace(/[\u00a0\u200b\uFEFF]/g, ' ').trim()
}

function isQuestionAnswered(question: any, answer: any): boolean {
  const type = question?.question_type || 'multiple_choice'
  if (answer === undefined || answer === null) return false
  if (type === 'essay' || type === 'uraian') return getPlainAnswerText(answer).length > 0
  if (type === 'true_false_matrix') {
    if (typeof answer !== 'object' || Array.isArray(answer)) return false
    const statements = Array.isArray(question?.options) && question.options.length > 0
      ? question.options
      : Array.isArray(question?.statements) && question.statements.length > 0
        ? question.statements
        : Array.isArray(question?.matrix_statements)
          ? question.matrix_statements
          : []
    const isSelected = (value: any) =>
      ['benar', 'salah'].includes(String(value ?? '').trim().toLowerCase())
    if (statements.length > 0) {
      return statements.every((statement: any, index: number) =>
        isSelected(answer[String(statement?.id || index + 1)])
      )
    }
    const values = Object.values(answer)
    return values.length > 0 && values.every(isSelected)
  }
  if (Array.isArray(answer)) return answer.length > 0
  if (typeof answer === 'object') return Object.values(answer).some((value) => String(value ?? '').trim() !== '')
  return String(answer).trim().length > 0
}

function ExamEngineContent() {
  const params = useParams()
  const examId = params?.id as string
  const router = useRouter()
  const searchParams = useSearchParams()
  const explicitStart = searchParams.get('start') === '1'

  const [exam, setExam] = useState<any>(null)
  const [questions, setQuestions] = useState<any[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)

  // State ID Sesi & Status Real-Time (Ongoing / Paused)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [sessionStatus, setSessionStatus] = useState<string>('ongoing')

  // State Jawaban Siswa & Ragu-ragu
  const [userAnswers, setUserAnswers] = useState<{ [key: string]: any }>({})
  const [flaggedQuestions, setFlaggedQuestions] = useState<{ [key: string]: boolean }>({})

  // 🎨 State Mode Tema (Light / Dark) & Ukuran Teks (Normal / Besar / Sangat Besar)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>('normal')

  // State Modal Zoom Gambar (Lightbox)
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null)
  const [zoomScale, setZoomScale] = useState(1)
  const pinchStartRef = useRef<{ distance: number; scale: number } | null>(null)
  const panStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null)
  const imageScrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setZoomScale(1)
    pinchStartRef.current = null
    panStartRef.current = null
  }, [zoomedImageUrl])

  const [timeLeft, setTimeLeft] = useState<number | null>(null)
  const [deadlineAtMs, setDeadlineAtMs] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [authCheckFailed, setAuthCheckFailed] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const [saveConflict, setSaveConflict] = useState(false)
  const [localBackupFailed, setLocalBackupFailed] = useState(false)
  const [isOnline, setIsOnline] = useState(true)
  const [screenWakeLockActive, setScreenWakeLockActive] = useState(false)
  const [forceSubmitDeadline, setForceSubmitDeadline] = useState<string | null>(null)
  const [forceSubmitSeconds, setForceSubmitSeconds] = useState(0)
  const [participantName, setParticipantName] = useState('')
  const [participantIdentifier, setParticipantIdentifier] = useState('')
  const [participantClass, setParticipantClass] = useState('')
  const [showQuestionNav, setShowQuestionNav] = useState(true)
  const [questionNavFilter, setQuestionNavFilter] = useState<'all' | 'incomplete' | 'flagged'>('all')
  const [showSubmitReview, setShowSubmitReview] = useState(false)
  const [proctorViolationCount, setProctorViolationCount] = useState(0)
  const [proctorPauseReason, setProctorPauseReason] = useState<string | null>(null)
  const [proctorPauseUntil, setProctorPauseUntil] = useState<string | null>(null)
  const [proctorNotice, setProctorNotice] = useState<string | null>(null)
  const [screenWakeLockSupported, setScreenWakeLockSupported] = useState(false)
  const wakeLockRequestRef = useRef<(() => void) | null>(null)
  const [proctorChangeNotice, setProctorChangeNotice] = useState<string | null>(null)
  const proctorSettingsVersionRef = useRef(1)
  const [studentNote, setStudentNote] = useState('')
  const [studentNoteLoaded, setStudentNoteLoaded] = useState(false)
  const [studentNoteStatus, setStudentNoteStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const [showStudentNote, setShowStudentNote] = useState(false)
  const proctorQueueRef = useRef<Array<{ sessionId: string; eventId: string; eventType: 'tab_hidden' }>>([])
  const proctorReloadCleanupRef = useRef<Set<string>>(new Set())

  // Ref untuk menghindari stale closure dan submit ganda
  const userAnswersRef = useRef<{ [key: string]: any }>({})
  const questionsRef = useRef<any[]>([])
  const isSubmittingRef = useRef<boolean>(false)
  const sessionIdRef = useRef<string | null>(null)
  const sessionCompletedRef = useRef(false)
  const userIdRef = useRef<string | null>(null)
  const flaggedQuestionsRef = useRef<{ [key: string]: boolean }>({})
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Single-flight worker: pemicu autosave digabung, bukan ditumpuk sebagai Promise.
  const saveWorkerRef = useRef<Promise<void> | null>(null)
  const saveRequestedRef = useRef(false)
  const forceAllRequestedRef = useRef(false)
  const savePausedRef = useRef(false)
  const saveConflictRef = useRef(false)
  const saveRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveRetryAttemptRef = useRef(0)
  const saveRecoveryRunningRef = useRef(false)
  const saveLastErrorRef = useRef<unknown>(null)
  const lastAttemptSnapshotRef = useRef<Record<string, ExamPendingAnswerEdit>>({})
  const dirtyQuestionIdsRef = useRef<Set<string>>(new Set())
  const pendingAnswerEditsRef = useRef<Record<string, ExamPendingAnswerEdit>>({})
  const answerBaselineRef = useRef<Record<string, ExamAnswerDbFields>>({})
  const flagBaselineRef = useRef<Record<string, boolean>>({})
  const serverClockOffsetRef = useRef(0)
  const loadStartedRef = useRef(false)
  const pendingSubmitRecoveryAttemptedRef = useRef(false)

  // Helper Acak Array (Fisher-Yates Shuffle)
  const shuffleArray = (array: any[]) => {
    const arr = [...array]
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }

  // 🟢 Helper parsing fleksibel data JSON string dari Supabase
  const parseJsonIfNeeded = (val: any) => {
    if (val === null || val === undefined) return val
    if (typeof val === 'string') {
      const trimmed = val.trim()
      if (
        (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
        (trimmed.startsWith('{') && trimmed.endsWith('}'))
      ) {
        try {
          return JSON.parse(trimmed)
        } catch (e) {
          return val
        }
      }
    }
    return val
  }

  // Batasi satu permintaan simpan agar antrean tidak tertahan tanpa batas.
  const upsertWithTimeout = async (request: any) => {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 15000)
    try {
      return await request.abortSignal(controller.signal)
    } finally {
      clearTimeout(timeoutId)
    }
  }

  // Autosave hanya mengirim jawaban yang berubah. Submit akhir meminta snapshot lengkap.
  const persistAnswersToSupabase = async (ensureAllRows = false) => {
    const activeSessId = sessionIdRef.current
    const currentQuestions = questionsRef.current
    if (!activeSessId || currentQuestions.length === 0 || sessionCompletedRef.current) return
    const questionsById = new Map(currentQuestions.map((question) => [question.id, question]))
    const pendingSnapshot = JSON.parse(JSON.stringify(pendingAnswerEditsRef.current)) as Record<string, ExamPendingAnswerEdit>
    lastAttemptSnapshotRef.current = pendingSnapshot
    const patches: ExamAnswerPatch[] = Object.entries(pendingSnapshot).map(([questionId, edit]) => {
      const question = questionsById.get(questionId)
      if (!question) throw new Error('Soal ' + questionId + ' tidak ditemukan saat menyimpan jawaban.')
      const patch: ExamAnswerPatch = { question_id: questionId }
      if (Object.prototype.hasOwnProperty.call(edit, 'answer')) {
        patch.answer = serializeAnswerFields(question, edit.answer?.value)
        patch.expected_answer = edit.answer?.expected ?? { user_answer: null, selected_option: null, selected_answers: null }
      }
      if (edit.is_flagged) {
        patch.is_flagged = edit.is_flagged.value
        patch.expected_is_flagged = edit.is_flagged.expected
      }
      return patch
    })
    if (patches.length === 0 && !ensureAllRows) return
    if (sessionIdRef.current !== activeSessId) return
    const supabase = createClient()
    const batches = patches.length > 0
      ? Array.from({ length: Math.ceil(patches.length / 50) }, (_, index) => patches.slice(index * 50, (index + 1) * 50))
      : [[]]
    for (let index = 0; index < batches.length; index++) {
      if (sessionIdRef.current !== activeSessId || sessionCompletedRef.current) return
      const batch = batches[index]
      const { error } = await upsertWithTimeout(supabase.rpc('save_exam_answer_patches', {
        p_session_id: activeSessId,
        p_patches: batch,
        p_ensure_all: ensureAllRows && index === 0,
      }))
      if (error) throw error
      batch.forEach((patch) => {
        const id = patch.question_id
        const sent = pendingSnapshot[id]
        const current = pendingAnswerEditsRef.current[id]
        if (!sent || !current) return
        if (Object.prototype.hasOwnProperty.call(sent, 'answer')) {
          if (patch.answer) answerBaselineRef.current[id] = patch.answer
          if (current && Object.prototype.hasOwnProperty.call(current, 'answer')) {
            if (JSON.stringify(current.answer) === JSON.stringify(sent.answer)) delete current.answer
            else current.answer = { ...current.answer!, expected: patch.answer! }
          }
        }
        if (Object.prototype.hasOwnProperty.call(sent, 'is_flagged')) {
          flagBaselineRef.current[id] = Boolean(patch.is_flagged)
          if (current && Object.prototype.hasOwnProperty.call(current, 'is_flagged')) {
            if (JSON.stringify(current.is_flagged) === JSON.stringify(sent.is_flagged)) delete current.is_flagged
            else current.is_flagged = { ...current.is_flagged!, expected: Boolean(patch.is_flagged) }
          }
        }
        if (Object.keys(current).length === 0) {
          delete pendingAnswerEditsRef.current[id]
          dirtyQuestionIdsRef.current.delete(id)
        }
      })
      persistPendingAnswerEditsToStorage(activeSessId)
    }
    // Reset backoff only after every batch in this persistence attempt completed successfully.
    saveRetryAttemptRef.current = 0
    if (sessionIdRef.current === activeSessId && Object.keys(pendingAnswerEditsRef.current).length === 0) setSaveStatus('saved')
  }

  const stableJsonStringify = (value: any): string => {
    if (value === undefined || value === null) return 'null'
    if (Array.isArray(value)) return '[' + value.map((item) => stableJsonStringify(item)).join(',') + ']'
    if (typeof value === 'object') {
      return '{' + Object.keys(value).sort().map((key) =>
        JSON.stringify(key) + ':' + stableJsonStringify(value[key])
      ).join(',') + '}'
    }
    return JSON.stringify(value)
  }

  const sameAnswerFields = (left: ExamAnswerDbFields, right: ExamAnswerDbFields) =>
    left.user_answer === right.user_answer &&
    left.selected_option === right.selected_option &&
    stableJsonStringify(left.selected_answers) === stableJsonStringify(right.selected_answers)

  // Setelah timeout/konflik, baca nilai server sebelum memutuskan apakah patch aman dikirim ulang.
  const reconcilePendingAnswerEdits = async () => {
    const activeSessId = sessionIdRef.current
    if (!activeSessId) throw new Error('Sesi ujian tidak ditemukan saat memeriksa sinkronisasi.')
    const currentEdits = pendingAnswerEditsRef.current
    const attemptedEdits = lastAttemptSnapshotRef.current
    const questionIds = Array.from(new Set([
      ...Object.keys(currentEdits),
      ...Object.keys(attemptedEdits),
    ]))
    if (questionIds.length === 0) return

    const supabase = createClient()
    const { data, error } = await supabase
      .from('answers')
      .select('question_id, user_answer, selected_option, selected_answers, is_flagged')
      .eq('session_id', activeSessId)
      .in('question_id', questionIds)
    if (error) throw error

    const serverRows = new Map((data || []).map((row: any) => [row.question_id, row]))
    const questionsById = new Map(questionsRef.current.map((question) => [question.id, question]))
    let hasConflict = false

    questionIds.forEach((questionId) => {
      const current = pendingAnswerEditsRef.current[questionId]
      if (!current) return
      const attempted = attemptedEdits[questionId] || current
      const row: any = serverRows.get(questionId)
      const remoteAnswer: ExamAnswerDbFields = {
        user_answer: row?.user_answer ?? null,
        selected_option: row?.selected_option ?? null,
        selected_answers: row?.selected_answers ?? null,
      }

      if (current.answer) {
        const question = questionsById.get(questionId)
        if (!question) {
          hasConflict = true
        } else {
          const sentAnswer = attempted.answer
            ? serializeAnswerFields(question, attempted.answer.value)
            : null
          const currentAnswer = serializeAnswerFields(question, current.answer.value)
          const expectedAnswer = attempted.answer?.expected ?? current.answer.expected

          if (sameAnswerFields(remoteAnswer, currentAnswer)) {
            answerBaselineRef.current[questionId] = remoteAnswer
            delete current.answer
          } else if ((sentAnswer !== null && sameAnswerFields(remoteAnswer, sentAnswer)) || sameAnswerFields(remoteAnswer, expectedAnswer)) {
            answerBaselineRef.current[questionId] = remoteAnswer
            current.answer = { ...current.answer, expected: remoteAnswer }
          } else {
            hasConflict = true
          }
        }
      }

      if (current.is_flagged) {
        const remoteFlag = Boolean(row?.is_flagged)
        const sentFlag = attempted.is_flagged?.value ?? current.is_flagged.value
        const expectedFlag = attempted.is_flagged?.expected ?? current.is_flagged.expected
        if (remoteFlag === current.is_flagged.value) {
          flagBaselineRef.current[questionId] = remoteFlag
          delete current.is_flagged
        } else if (remoteFlag === sentFlag || remoteFlag === expectedFlag) {
          flagBaselineRef.current[questionId] = remoteFlag
          current.is_flagged = { ...current.is_flagged, expected: remoteFlag }
        } else {
          hasConflict = true
        }
      }

      if (Object.keys(current).length === 0) {
        delete pendingAnswerEditsRef.current[questionId]
        dirtyQuestionIdsRef.current.delete(questionId)
      }
    })

    persistPendingAnswerEditsToStorage(activeSessId)
    if (hasConflict) {
      saveConflictRef.current = true
      savePausedRef.current = true
      setSaveConflict(true)
      setSaveStatus('error')
      throw new Error('Ada jawaban yang berubah di server atau perangkat lain. Muat ulang halaman untuk memeriksa jawaban terbaru; cadangan lokal tetap dipertahankan.')
    }
    lastAttemptSnapshotRef.current = {}
  }

  const scheduleAutosaveRecovery = () => {
    if (saveRetryTimerRef.current || saveConflictRef.current || sessionCompletedRef.current) return
    const delays = [5000, 10000, 20000, 40000, 60000]
    const baseDelay = delays[Math.min(saveRetryAttemptRef.current, delays.length - 1)]
    saveRetryAttemptRef.current += 1
    const delay = baseDelay + Math.floor(Math.random() * 1200)
    saveRetryTimerRef.current = setTimeout(() => {
      saveRetryTimerRef.current = null
      void probeAutosaveRecovery().catch((error) => {
        console.warn('Pemeriksaan pemulihan autosave belum berhasil:', error)
      })
    }, delay)
  }

  const probeAutosaveRecovery = async () => {
    if (saveConflictRef.current || sessionCompletedRef.current) {
      throw new Error('Sinkronisasi dijeda untuk mencegah jawaban tertimpa. Muat ulang halaman untuk memeriksa jawaban terbaru.')
    }
    if (saveRecoveryRunningRef.current) return
    if (saveRetryTimerRef.current) {
      clearTimeout(saveRetryTimerRef.current)
      saveRetryTimerRef.current = null
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      savePausedRef.current = true
      scheduleAutosaveRecovery()
      throw new Error('Perangkat sedang offline. Jawaban tetap disimpan di perangkat.')
    }

    saveRecoveryRunningRef.current = true
    try {
      // Jangan membaca baseline ketika RPC lama masih berjalan; tunggu hasilnya dahulu.
      if (saveWorkerRef.current) {
        try { await saveWorkerRef.current } catch { /* hasil gagal akan direkonsiliasi di bawah */ }
      }
      const activeSessId = sessionIdRef.current
      if (!activeSessId) throw new Error('Sesi ujian tidak ditemukan.')
      const supabase = createClient()
      const { data: latestSession, error: sessionError } = await supabase
        .from('exam_sessions')
        .select('id, status, force_submit_state')
        .eq('id', activeSessId)
        .maybeSingle()
      if (sessionError) throw sessionError
      if (!latestSession) throw new Error('Sesi ujian tidak ditemukan di server.')
      if (latestSession.status === 'completed') {
        sessionCompletedRef.current = true
        saveConflictRef.current = true
        savePausedRef.current = true
        setSaveConflict(true)
        throw new Error('Server sudah menutup sesi ujian. Cadangan lokal tidak dihapus; muat ulang halaman untuk memeriksa status dan jawaban.')
      }
      if (latestSession.status !== 'ongoing' && !(latestSession.status === 'paused' && latestSession.force_submit_state === 'requested')) {
        throw new Error('Sesi ujian tidak lagi aktif. Jawaban lokal tetap dipertahankan.')
      }

      await reconcilePendingAnswerEdits()
      savePausedRef.current = false
      saveLastErrorRef.current = null
      // Keep the progressive retry delay until a write is confirmed or reconciliation proves it complete.
      setSaveConflict(false)
      if (Object.keys(pendingAnswerEditsRef.current).length > 0 || forceAllRequestedRef.current) {
        saveRequestedRef.current = true
        setSaveStatus('saving')
        await startAutosaveWorker()
      } else {
        setSaveStatus('saved')
      }
    } catch (error) {
      if (!saveConflictRef.current) {
        savePausedRef.current = true
        saveLastErrorRef.current = error
        scheduleAutosaveRecovery()
      }
      throw error
    } finally {
      saveRecoveryRunningRef.current = false
    }
  }

  const startAutosaveWorker = (): Promise<void> => {
    if (saveWorkerRef.current) return saveWorkerRef.current
    if (savePausedRef.current || saveConflictRef.current) {
      return Promise.reject(saveLastErrorRef.current || new Error('Autosave sedang dijeda untuk melindungi jawaban.'))
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      savePausedRef.current = true
      const error = new Error('Perangkat sedang offline. Jawaban tetap disimpan di perangkat.')
      saveLastErrorRef.current = error
      scheduleAutosaveRecovery()
      return Promise.reject(error)
    }

    const worker = (async () => {
      while (saveRequestedRef.current && !savePausedRef.current && !saveConflictRef.current) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          throw new Error('Koneksi terputus saat menyimpan jawaban.')
        }
        saveRequestedRef.current = false
        const ensureAllRows = forceAllRequestedRef.current
        forceAllRequestedRef.current = false
        await persistAnswersToSupabase(ensureAllRows)
      }
    })()
    saveWorkerRef.current = worker
    void worker.catch((error) => {
      savePausedRef.current = true
      saveLastErrorRef.current = error
      setSaveStatus('error')
      if (!saveConflictRef.current) scheduleAutosaveRecovery()
    }).finally(() => {
      if (saveWorkerRef.current === worker) saveWorkerRef.current = null
      if (saveRequestedRef.current && !savePausedRef.current && !saveConflictRef.current) {
        void startAutosaveWorker().catch(() => undefined)
      }
    })
    return worker
  }

  const queueAutosave = (forceAll = false) => {
    if (forceAll) forceAllRequestedRef.current = true
    saveRequestedRef.current = true
    if (savePausedRef.current || saveConflictRef.current) {
      return Promise.reject(saveLastErrorRef.current || new Error('Autosave dijeda; menunggu pemeriksaan pemulihan.'))
    }
    return startAutosaveWorker()
  }

  const scheduleAutosave = () => {
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current)
    autosaveTimerRef.current = setTimeout(() => {
      autosaveTimerRef.current = null
      setSaveStatus('saving')
      queueAutosave().catch((error) => {
        console.error('Autosave dijeda:', error)
        setSaveStatus('error')
      })
    }, 800)
  }

  const flushAutosave = async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current)
      autosaveTimerRef.current = null
    }
    if (saveConflictRef.current) {
      throw new Error('Ada perubahan jawaban yang perlu diperiksa. Muat ulang halaman sebelum mengirim ujian; cadangan lokal tetap disimpan.')
    }
    forceAllRequestedRef.current = true
    saveRequestedRef.current = true

    if (savePausedRef.current) {
      await probeAutosaveRecovery()
    } else {
      await startAutosaveWorker()
    }
    if (savePausedRef.current || saveConflictRef.current || Object.keys(pendingAnswerEditsRef.current).length > 0) {
      throw saveLastErrorRef.current || new Error('Masih ada jawaban yang belum terkonfirmasi tersimpan. Ujian belum dikirim.')
    }
  }

  function safeLocalStorageGet(key: string): string | null {
    try { return typeof window === 'undefined' ? null : window.localStorage.getItem(key) }
    catch (error) { console.warn('Cadangan lokal tidak dapat dibaca:', error); return null }
  }
  function safeLocalStorageSet(key: string, value: string): boolean {
    try {
      if (typeof window === 'undefined') return false
      window.localStorage.setItem(key, value)
      return true
    } catch (error) {
      console.warn('Cadangan lokal tidak dapat disimpan:', error)
      setLocalBackupFailed(true)
      return false
    }
  }
  function safeLocalStorageRemove(key: string) {
    try { if (typeof window !== 'undefined') window.localStorage.removeItem(key) }
    catch (error) { console.warn('Cadangan lokal tidak dapat dibersihkan:', error) }
  }
  function getSessionLocalKeys(activeSessionId: string | null = sessionIdRef.current) {
    return {
      answers: activeSessionId ? 'cbt_answers_' + examId + '_' + activeSessionId : 'cbt_answers_' + examId,
      flags: activeSessionId ? 'cbt_flags_' + examId + '_' + activeSessionId : 'cbt_flags_' + examId,
      pending: activeSessionId ? 'cbt_pending_edits_' + examId + '_' + activeSessionId : 'cbt_pending_edits_' + examId,
    }
  }
  function hasPendingLocalAnswerJournal(activeExamId: string, activeSessionId: string) {
    try {
      const key = 'cbt_pending_edits_' + activeExamId + '_' + activeSessionId
      const journal = JSON.parse(window.localStorage.getItem(key) || '{}')
      return Object.values(journal || {}).some((edit: any) =>
        edit && (Object.prototype.hasOwnProperty.call(edit, 'answer') || Object.prototype.hasOwnProperty.call(edit, 'is_flagged'))
      )
    } catch {
      // Jika jurnal tidak dapat dibaca, jangan menghapus atau menimpa data lokal.
      return true
    }
  }
  function serializeAnswerFields(question: { question_type?: string }, raw: unknown): ExamAnswerDbFields {
    const multi = question.question_type === 'complex_multiple_choice' || question.question_type === 'true_false_matrix'
    return {
      user_answer: raw === undefined || raw === null ? null : (typeof raw === 'string' ? raw : (JSON.stringify(raw) ?? null)),
      selected_option: question.question_type === 'multiple_choice' && typeof raw === 'string' ? raw : null,
      selected_answers: multi && raw !== undefined && raw !== null ? raw as ExamAnswerJson : null,
    }
  }

  function persistPendingAnswerEditsToStorage(activeSessionId: string | null = sessionIdRef.current) {
    safeLocalStorageSet(getSessionLocalKeys(activeSessionId).pending, JSON.stringify(pendingAnswerEditsRef.current))
  }
  const updateAnswersState = (newAnswersMap: { [key: string]: any }) => {
    const previous = userAnswersRef.current
    const ids = new Set([...Object.keys(previous), ...Object.keys(newAnswersMap)])
    ids.forEach((id) => {
      if (JSON.stringify(previous[id] ?? null) !== JSON.stringify(newAnswersMap[id] ?? null)) {
        const pending = { ...(pendingAnswerEditsRef.current[id] || {}) }
        const question = questionsRef.current.find((item) => item.id === id)
        pending.answer = {
          value: (newAnswersMap[id] === undefined ? null : newAnswersMap[id]) as ExamAnswerJson,
          expected: Object.prototype.hasOwnProperty.call(pending.answer || {}, 'expected')
            ? pending.answer!.expected
            : (answerBaselineRef.current[id] ?? (question ? serializeAnswerFields(question, previous[id]) : {
                user_answer: null, selected_option: null, selected_answers: null,
              })),
        }
        pendingAnswerEditsRef.current[id] = pending
        dirtyQuestionIdsRef.current.add(id)
      }
    })
    setUserAnswers(newAnswersMap)
    userAnswersRef.current = newAnswersMap
    setSaveStatus('saving')
    if (examId) {
      const answersBackupOk = safeLocalStorageSet(getSessionLocalKeys().answers, JSON.stringify(newAnswersMap))
      const pendingBackupOk = safeLocalStorageSet(getSessionLocalKeys().pending, JSON.stringify(pendingAnswerEditsRef.current))
      if (answersBackupOk && pendingBackupOk) setLocalBackupFailed(false)
    }
    scheduleAutosave()
  }
  function clearLocalSubmissionBackup(activeSessionId: string | null) {
    const keys = getSessionLocalKeys(activeSessionId)
    safeLocalStorageRemove(keys.answers)
    safeLocalStorageRemove(keys.flags)
    safeLocalStorageRemove(keys.pending)
    safeLocalStorageRemove('cbt_answers_' + examId)
    safeLocalStorageRemove('cbt_flags_' + examId)
    safeLocalStorageRemove('cbt_start_time_' + examId)
    safeLocalStorageRemove('cbt_pending_submit_' + examId + '_' + (activeSessionId || ''))
  }

  // 1. MEMUAT DATA UJIAN, BUKA/HUBUNGKAN SESI ONGOING SUPABASE, & HITUNG TIMER AKURAT
  const loadExamData = async () => {
    if (!examId) return
    const launchIntentKey = `cbt_launch_intent_${examId}`
    const hasLaunchIntent =
      explicitStart && sessionStorage.getItem(launchIntentKey) === '1'
    // Niat mulai dipertahankan sampai sesi berhasil ditemukan/dibuat.
    // Jika koneksi putus sebelum itu, tombol coba lagi tetap boleh melanjutkan proses.
    setLoading(true)
    setAuthCheckFailed(false)
    setLoadError(null)

    try {
    const supabase = createClient()
    try {
      const timeResponse = await fetch('/api/server-time', { cache: 'no-store' })
      if (timeResponse.ok) {
        const timePayload = await timeResponse.json()
        if (Number.isFinite(Number(timePayload.now))) serverClockOffsetRef.current = Number(timePayload.now) - Date.now()
      }
    } catch (timeError) {
      console.warn('Sinkronisasi jam server belum tersedia, memakai jam perangkat sementara.', timeError)
    }

    let user = null

    try {
      const { data, error } = await supabase.auth.getUser()

      if (error) throw error

      user = data.user
    } catch (error) {
      console.error('Gagal memeriksa login:', error)

      setAuthCheckFailed(true)
      isSubmittingRef.current = false
      setIsSubmitting(false)
      return
    }

    if (!user) {
      alert('Sesi login tidak ditemukan. Silakan login kembali.')

      isSubmittingRef.current = false
      setIsSubmitting(false)
      router.push('/login')
      return
    }

    userIdRef.current = user.id

    // Profil, paket ujian, daftar soal, dan sesi adalah permintaan independen.
    // Jalankan bersamaan untuk mengurangi waktu tunggu jaringan.
    const [
      profileResult,
      examResult,
      questionResult,
      sessionResult,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('full_name, username, class_code')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('exams')
        .select('*')
        .eq('id', examId)
        .single(),
      supabase
        .from('questions')
        .select('id, exam_id, question_text, image_url, options, difficulty, created_at, question_type, max_score, indicator, cognitive_level, target_x, target_y, maze_width, maze_height, start_x, start_y, obstacles, answer_mode, sort_order, review_status')
        .eq('exam_id', examId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('exam_sessions')
        .select('*')
        .eq('exam_id', examId)
        .eq('user_id', user.id)
        .in('status', ['ongoing', 'paused'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    const { data: participantProfile, error: profileError } = profileResult
    if (profileError) {
      console.error('Gagal mengambil profil peserta:', profileError)
    }

    setParticipantName(participantProfile?.full_name || 'Peserta Ujian')
    setParticipantIdentifier(participantProfile?.username || '')
    setParticipantClass(participantProfile?.class_code || '')

    const { data: examData, error: examError } = examResult
    if (examError) {
      throw new Error(`Gagal memuat data ujian: ${examError.message}`)
    }

    if (!examData) {
      alert('Ujian tidak ditemukan!')
      router.push('/')
      return
    }

    const { data: questionData, error: questionError } = questionResult
    if (questionError) {
      throw new Error(`Gagal memuat daftar soal: ${questionError.message}`)
    }

    if (questionData) {
      let processedQuestions = [...questionData]
      const groups = [
        processedQuestions.filter((q) => q.question_type === 'multiple_choice'),
        processedQuestions.filter((q) => q.question_type === 'complex_multiple_choice'),
        processedQuestions.filter((q) => q.question_type === 'true_false_matrix'),
        processedQuestions.filter((q) => q.question_type === 'essay' || q.question_type === 'uraian'),
        processedQuestions.filter((q) => !['multiple_choice', 'complex_multiple_choice', 'true_false_matrix', 'essay', 'uraian'].includes(q.question_type || 'multiple_choice')),
      ]
      processedQuestions = groups.flatMap((group) => examData.shuffle_questions ? shuffleArray(group) : group)

      if (examData.shuffle_options) {
        processedQuestions = processedQuestions.map((q) => {
          if (
            (q.question_type === 'multiple_choice' ||
              q.question_type === 'complex_multiple_choice' ||
              q.question_type === 'true_false_matrix') &&
            Array.isArray(q.options) &&
            q.options.length > 0
          ) {
            return {
              ...q,
              options: shuffleArray(q.options),
            }
          }
          return q
        })
      }

      setQuestions(processedQuestions)
      questionsRef.current = processedQuestions
    }

    setExam(examData)
    proctorSettingsVersionRef.current = Math.max(1, Number(examData.proctor_settings_version) || 1)

    // D. RESTORE JAWABAN DARI LOCALSTORAGE

    // E. 🟢 PROSES SESI REAL-TIME DI SUPABASE (AGAR MUNCUL DI LIVE PROCTORING)
    let currentSessId: string | null = null
    let startTimeIso = ''
    let currentSession: any = null

    const { data: existingSession, error: sessionError } = sessionResult

    if (sessionError) {
      console.error('Gagal memuat sesi:', sessionError)
      throw new Error(`Koneksi belum berhasil memuat sesi ujian: ${sessionError.message}. Jawaban lokal tetap dipertahankan; tekan Coba Periksa Kembali.`)
    }


    if (!existingSession && !hasLaunchIntent) {
      // Refresh/URL lama setelah submit harus kembali ke hasil sesi terakhir,
      // bukan membuka percobaan baru secara diam-diam.
      const { data: lastSession, error: lastSessionError } = await supabase
        .from('exam_sessions')
        .select('id, status')
        .eq('exam_id', examId)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (lastSessionError) {
        throw new Error(`Gagal memeriksa riwayat sesi: ${lastSessionError.message}`)
      }
      if (lastSession?.status === 'completed') {
        if (hasPendingLocalAnswerJournal(examId, lastSession.id)) router.replace('/')
        else router.replace(`/exam/${examId}/summary?session_id=${lastSession.id}`)
      } else {
        router.replace('/')
      }
      return
    }

    if (existingSession) {
      currentSession = existingSession
      currentSessId = existingSession.id
      startTimeIso = existingSession.start_time || startTimeIso
      setSessionStatus(existingSession.status)
    } else {
      // Sesi baru hanya dibuat jika belum ada sesi aktif. Jika dua klik terjadi bersamaan,
      // unique index aktif memastikan permintaan kedua mengambil sesi yang pertama.
      const { data: newSess, error: createError } = await supabase
        .from('exam_sessions')
        .insert({
          exam_id: examId, user_id: user.id, status: 'ongoing',
          paused_duration_seconds: 0, extra_time_seconds: 0,
        }).select('*').single()

      if (createError || !newSess) {
        const { data: racedSession, error: raceLookupError } = await supabase
          .from('exam_sessions').select('*').eq('exam_id', examId).eq('user_id', user.id)
          .in('status', ['ongoing', 'paused']).order('created_at', { ascending: false }).limit(1).maybeSingle()
        if (raceLookupError || !racedSession) {
          console.error('Gagal membuat sesi:', createError, raceLookupError)
          throw new Error(`Sesi ujian belum berhasil dibuat karena koneksi/database belum merespons: ${createError?.message || raceLookupError?.message || 'Data sesi tidak dikembalikan oleh database.'}. Tekan Coba Periksa Kembali; sistem akan mencari sesi yang sama sebelum membuat sesi baru.`)
        }
        currentSession = racedSession
        currentSessId = racedSession.id
        startTimeIso = racedSession.start_time || startTimeIso
        setSessionStatus(racedSession.status)
      } else {
        currentSession = newSess
        currentSessId = newSess.id
        startTimeIso = newSess.start_time || startTimeIso
        setSessionStatus('ongoing')
      }
    }

    if (currentSessId) {
      setSessionId(currentSessId)
      sessionIdRef.current = currentSessId
      sessionCompletedRef.current = false
      setProctorViolationCount(Number(currentSession?.proctor_violation_count) || 0)
      setProctorPauseReason(currentSession?.proctor_pause_reason || null)

    }
    if (!startTimeIso) {
      throw new Error('Database tidak mengembalikan waktu mulai sesi ujian.')
    }

    // Konsumsi niat mulai hanya setelah sesi benar-benar ditemukan/dibuat.
    // Ini mencegah peserta terlempar ke beranda saat koneksi gagal di tengah proses.
    if (currentSessId) sessionStorage.removeItem(launchIntentKey)
    if (explicitStart) router.replace(`/exam/${examId}`)

    // Ensure placeholder rows through the same session-locked RPC as autosave.
    // Completed sessions remain eligible for the existing 24-hour answer-recovery path;
    // ensure-all is intentionally not invoked for completed or ordinary paused sessions.
    const canEnsureAnswerRows = currentSession?.status === 'ongoing'
      || (currentSession?.status === 'paused' && currentSession?.force_submit_state === 'requested')
    if (currentSessId && questionsRef.current.length > 0 && canEnsureAnswerRows) {
      const { error: placeholderError } = await upsertWithTimeout(
        supabase.rpc('save_exam_answer_patches', {
          p_session_id: currentSessId,
          p_patches: [],
          p_ensure_all: true,
        })
      )
      if (placeholderError) throw new Error(`Gagal memastikan baris jawaban awal: ${placeholderError.message}`)
    }

    const sessionLocalKeys = getSessionLocalKeys(currentSessId)
    const legacyAnswersKey = `cbt_answers_${examId}`
    const legacyFlagsKey = `cbt_flags_${examId}`

    if (existingSession && currentSessId) {
      const { data: savedRows, error: savedRowsError } = await supabase
        .from('answers')
        .select('question_id, user_answer, selected_option, selected_answers, is_flagged')
        .eq('session_id', currentSessId)

      if (savedRowsError) {
        // Jangan lanjutkan dengan jawaban kosong: autosave berikutnya bisa menimpa
        // jawaban server yang sebenarnya. Error akan menampilkan opsi coba lagi,
        // sementara cadangan lokal tetap dipertahankan.
        throw new Error(`Gagal memulihkan jawaban dari Supabase: ${savedRowsError.message}`)
      }

      const remoteAnswers: { [key: string]: any } = {}
      const remoteFlags: { [key: string]: boolean } = {}
      const remoteAnswerRowIds = new Set<string>()
      answerBaselineRef.current = {}
      flagBaselineRef.current = {}
      ;(savedRows || []).forEach((row: any) => {
        remoteAnswerRowIds.add(row.question_id)
        answerBaselineRef.current[row.question_id] = {
          user_answer: row.user_answer,
          selected_option: row.selected_option,
          selected_answers: row.selected_answers,
        }
        flagBaselineRef.current[row.question_id] = Boolean(row.is_flagged)
        const q = questionsRef.current.find((item) => item.id === row.question_id)
        if (!q) return
        const type = q.question_type || 'multiple_choice'
        let value: any = row.user_answer
        if (type === 'multiple_choice') value = row.selected_option ?? row.user_answer
        else if (type === 'complex_multiple_choice' || type === 'true_false_matrix') {
          value = row.selected_answers ?? parseJsonIfNeeded(row.user_answer)
        }
        if (value !== null && value !== undefined) remoteAnswers[row.question_id] = parseJsonIfNeeded(value)
        remoteFlags[row.question_id] = Boolean(row.is_flagged)
      })

      let localAnswers: { [key: string]: any } = {}
      let localFlags: { [key: string]: boolean } = {}
      const pendingRaw = safeLocalStorageGet(sessionLocalKeys.pending)
      let hasPendingJournal = pendingRaw !== null && pendingRaw.trim().length > 0
      try {
        const saved = safeLocalStorageGet(sessionLocalKeys.answers) ?? safeLocalStorageGet(legacyAnswersKey)
        if (saved) localAnswers = JSON.parse(saved) || {}
      } catch (error) {
        console.error('Gagal memulihkan jawaban lokal:', error)
        safeLocalStorageRemove(sessionLocalKeys.answers)
        safeLocalStorageRemove(legacyAnswersKey)
      }
      try {
        const saved = safeLocalStorageGet(sessionLocalKeys.flags) ?? safeLocalStorageGet(legacyFlagsKey)
        if (saved) localFlags = JSON.parse(saved) || {}
      } catch (error) {
        console.error('Gagal memulihkan status ragu lokal:', error)
        safeLocalStorageRemove(sessionLocalKeys.flags)
      }
      let restoredPending = {} as Record<string, ExamPendingAnswerEdit>
      if (pendingRaw) {
        try {
          const parsed = JSON.parse(pendingRaw)
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) restoredPending = parsed
        } catch (error) {
          console.error('Jurnal perubahan jawaban lokal rusak:', error)
          safeLocalStorageRemove(sessionLocalKeys.pending)
          hasPendingJournal = false
        }
      }
      const mergedAnswers = { ...remoteAnswers }
      const mergedFlags = { ...remoteFlags }
      if (!hasPendingJournal) {
        Object.entries(localAnswers).forEach(([id, value]) => {
          if (!remoteAnswerRowIds.has(id)) {
            mergedAnswers[id] = value
            restoredPending[id] = { ...(restoredPending[id] || {}), answer: { value: value as ExamAnswerJson, expected: { user_answer: null, selected_option: null, selected_answers: null } } }
          }
        })
        Object.entries(localFlags).forEach(([id, value]) => {
          if (remoteFlags[id] === undefined) {
            mergedFlags[id] = Boolean(value)
            restoredPending[id] = { ...(restoredPending[id] || {}), is_flagged: { value: Boolean(value), expected: Boolean(remoteFlags[id]) } }
          }
        })
      }
      Object.entries(restoredPending).forEach(([id, edit]) => {
        if (!edit || typeof edit !== 'object') return
        if (Object.prototype.hasOwnProperty.call(edit, 'answer')) {
          if (!Object.prototype.hasOwnProperty.call(edit.answer || {}, 'expected')) {
            edit.answer = {
              value: edit.answer?.value ?? null,
              expected: answerBaselineRef.current[id] ?? {
                user_answer: null, selected_option: null, selected_answers: null,
              },
            }
          }
          mergedAnswers[id] = edit.answer?.value ?? null
          dirtyQuestionIdsRef.current.add(id)
        }
        if (Object.prototype.hasOwnProperty.call(edit, 'is_flagged')) {
          const flagEdit = edit.is_flagged as unknown
          if (typeof flagEdit === 'boolean') {
            edit.is_flagged = { value: flagEdit, expected: Boolean(remoteFlags[id]) }
          }
          if (edit.is_flagged) mergedFlags[id] = edit.is_flagged.value
          dirtyQuestionIdsRef.current.add(id)
        }
      })
      pendingAnswerEditsRef.current = restoredPending
      safeLocalStorageSet(sessionLocalKeys.answers, JSON.stringify(mergedAnswers))
      safeLocalStorageSet(sessionLocalKeys.flags, JSON.stringify(mergedFlags))
      persistPendingAnswerEditsToStorage(currentSessId)
      setUserAnswers(mergedAnswers)
      userAnswersRef.current = mergedAnswers
      setFlaggedQuestions(mergedFlags)
      flaggedQuestionsRef.current = mergedFlags
      if (Object.keys(restoredPending).length > 0) scheduleAutosave()
    } else {
      safeLocalStorageRemove(sessionLocalKeys.answers)
      safeLocalStorageRemove(sessionLocalKeys.flags)
      safeLocalStorageRemove(sessionLocalKeys.pending)
      safeLocalStorageRemove(legacyAnswersKey)
      safeLocalStorageRemove(legacyFlagsKey)
      safeLocalStorageRemove('cbt_start_time_' + examId)
      pendingAnswerEditsRef.current = {}
      answerBaselineRef.current = {}
      flagBaselineRef.current = {}
      dirtyQuestionIdsRef.current.clear()
      setUserAnswers({})
      userAnswersRef.current = {}
      setFlaggedQuestions({})
      flaggedQuestionsRef.current = {}
      setCurrentIndex(0)
    }

    // F. PERHITUNGAN TIMER SISA WAKTU BERBASIS TIMESTAMP START_TIME
    const durationSeconds =
      (Number(examData.duration_minutes) || 15) * 60

    const nowMs = Date.now() + serverClockOffsetRef.current
    const startMs = new Date(startTimeIso).getTime()

    const pausedAtMs = currentSession?.paused_at
      ? new Date(currentSession.paused_at).getTime()
      : null

    const accumulatedPause =
      Number(currentSession?.paused_duration_seconds) || 0

    const extraTime =
      Number(currentSession?.extra_time_seconds) || 0

    const currentPauseSeconds = pausedAtMs
      ? Math.max(0, Math.floor((nowMs - pausedAtMs) / 1000))
      : 0

    const elapsedSeconds = Math.max(
      0,
      Math.floor((nowMs - startMs) / 1000) -
        accumulatedPause -
        currentPauseSeconds
    )

    const remainingSeconds = Math.max(
      0,
      durationSeconds + extraTime - elapsedSeconds
    )

    setDeadlineAtMs(startMs + (durationSeconds + accumulatedPause + extraTime) * 1000)
    setTimeLeft(remainingSeconds)
    } catch (error) {
      console.error('Gagal memuat ruang ujian:', error)
      setLoadError(error instanceof Error ? error.message : 'Terjadi kendala saat memuat data ujian.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // Mencegah pembuatan dua sesi jika efek dipanggil ulang saat development/Strict Mode.
    if (loadStartedRef.current) return
    loadStartedRef.current = true
    loadExamData()
  }, [examId, explicitStart])

  // Polling status dan konfigurasi dihentikan saat tab tersembunyi agar
  // halaman CBT yang tidak sedang dilihat tidak terus membaca Supabase.
  // Autosave dan antrean jawaban tetap berjalan dengan alur yang sudah ada.
  useEffect(() => {
    if (!examId || loading) return

    let cancelled = false
    let inFlight = false
    let refreshWhenIdle = false
    let timer: number | null = null
    let retryDelayMs = 15000

    const scheduleNext = (delay: number) => {
      if (cancelled || document.visibilityState !== 'visible') return
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = null
        void checkSessionStatus()
      }, delay)
    }

    const checkSessionStatus = async () => {
      if (cancelled || sessionCompletedRef.current || inFlight || document.visibilityState !== 'visible') return
      const currentId = sessionIdRef.current
      const currentUserId = userIdRef.current
      if (!currentId || !currentUserId) {
        scheduleNext(15000)
        return
      }

      inFlight = true
      let nextDelay = 15000
      const controller = new AbortController()
      const timeoutId = window.setTimeout(() => controller.abort(), 10000)

      try {
        const supabase = createClient()
        const { data: activeSession, error } = await supabase
          .from('exam_sessions')
          .select('id, status, start_time, paused_at, paused_duration_seconds, extra_time_seconds, force_submit_state, force_submit_deadline_at, proctor_violation_count, proctor_pause_reason, proctor_auto_pause_until')
          .eq('id', currentId)
          .eq('user_id', currentUserId)
          .abortSignal(controller.signal)
          .maybeSingle()

        if (error) {
          console.error('Gagal memeriksa status sesi:', error)
          nextDelay = retryDelayMs
          retryDelayMs = Math.min(retryDelayMs * 2, 120000)
          return
        }

        retryDelayMs = 15000

        // Hasil kosong belum cukup untuk memastikan sesi dihapus.
        // Pertahankan cadangan jawaban; polling berikutnya akan memeriksa kembali.
        if (!activeSession) {
          setSessionStatus('missing')
          console.warn('Sesi CBT belum ditemukan. Jawaban lokal tetap dipertahankan.')
          return
        }

        const effectivePausedDurationSeconds = Number(activeSession.paused_duration_seconds) || 0

        setSessionStatus(activeSession.status)
        setProctorViolationCount(Number(activeSession.proctor_violation_count) || 0)
        setProctorPauseReason(activeSession.proctor_pause_reason || null)
        setProctorPauseUntil(activeSession.proctor_auto_pause_until || null)
        if (activeSession.start_time && exam?.duration_minutes) {
          setDeadlineAtMs(new Date(activeSession.start_time).getTime() + (Number(exam.duration_minutes) * 60 + effectivePausedDurationSeconds + (Number(activeSession.extra_time_seconds) || 0)) * 1000)
        }

        if (activeSession.status === 'completed') {
          sessionCompletedRef.current = true
          setSaveStatus('saved')
          isSubmittingRef.current = false
          setIsSubmitting(false)
          const hasInMemoryPendingEdits = Object.keys(pendingAnswerEditsRef.current || {}).length > 0
          if (hasInMemoryPendingEdits || hasPendingLocalAnswerJournal(examId, activeSession.id)) router.replace('/')
          else router.replace(`/exam/${examId}/summary?session_id=${activeSession.id}`)
          return
        }
      } catch (error) {
        console.error('Koneksi pemeriksaan status sesi terputus:', error)
        nextDelay = retryDelayMs
        retryDelayMs = Math.min(retryDelayMs * 2, 120000)
      } finally {
        window.clearTimeout(timeoutId)
        inFlight = false
        if (!cancelled && !sessionCompletedRef.current) {
          if (refreshWhenIdle && document.visibilityState === 'visible') {
            refreshWhenIdle = false
            scheduleNext(0)
          } else {
            scheduleNext(nextDelay)
          }
        }
      }
    }

    const handleVisibilityChange = () => {
      if (cancelled || sessionCompletedRef.current) return
      if (document.visibilityState !== 'visible') {
        if (timer !== null) window.clearTimeout(timer)
        timer = null
        return
      }
      if (inFlight) {
        refreshWhenIdle = true
        return
      }
      refreshWhenIdle = false
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      void checkSessionStatus()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (document.visibilityState === 'visible') void checkSessionStatus()
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [examId, loading, sessionId, router, exam])

  // Ambil konfigurasi pengawasan langsung dari Supabase Browser Client.
  // Tidak melewati route API server tambahan untuk polling peserta.
  useEffect(() => {
    if (!examId || loading || !sessionId || !['ongoing', 'paused'].includes(sessionStatus)) return

    let inFlight = false
    let cancelled = false
    let refreshWhenIdle = false
    let configInterval: number | null = null

    const checkProctorConfig = async () => {
      if (inFlight || cancelled || !navigator.onLine || document.visibilityState !== 'visible') return
      const currentId = sessionIdRef.current
      if (!currentId || currentId !== sessionId) return

      inFlight = true
      try {
        const supabase = createClient()
        const { data: latestExam, error } = await supabase
          .from('exams')
          .select('proctor_enabled, proctor_require_fullscreen, proctor_max_violations, proctor_scope, proctor_violation_action, proctor_settings_version')
          .eq('id', examId)
          .eq('is_published', true)
          .maybeSingle()

        if (error) throw error
        if (!latestExam || cancelled || sessionIdRef.current !== currentId) return

        const nextVersion = Math.max(1, Number(latestExam.proctor_settings_version) || 1)
        if (nextVersion > proctorSettingsVersionRef.current) {
          proctorSettingsVersionRef.current = nextVersion
          setExam((current: any) => current ? ({
            ...current,
            proctor_enabled: Boolean(latestExam.proctor_enabled),
            proctor_require_fullscreen: Boolean(latestExam.proctor_require_fullscreen),
            proctor_max_violations: Number(latestExam.proctor_max_violations) || 3,
            proctor_scope: latestExam.proctor_scope === 'ALL' ? 'ALL' : 'MAIN_ONLY',
            proctor_violation_action: latestExam.proctor_violation_action === 'RECORD_ONLY' ? 'RECORD_ONLY' : 'PAUSE_5M',
            proctor_settings_version: nextVersion,
          }) : current)
          setProctorChangeNotice('Pengaturan pengawasan telah diperbarui oleh guru dan kini berlaku.')
        }
      } catch (error) {
        if (!cancelled) console.warn('Pembaruan pengawasan belum dapat diperiksa langsung:', error)
      } finally {
        inFlight = false
        if (refreshWhenIdle && !cancelled && document.visibilityState === 'visible') {
          refreshWhenIdle = false
          void checkProctorConfig()
        }
      }
    }

    const startConfigInterval = () => {
      if (configInterval === null) {
        configInterval = window.setInterval(() => { void checkProctorConfig() }, 60000)
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        if (configInterval !== null) window.clearInterval(configInterval)
        configInterval = null
        return
      }
      if (inFlight) refreshWhenIdle = true
      else {
        refreshWhenIdle = false
        void checkProctorConfig()
      }
      startConfigInterval()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (document.visibilityState === 'visible') {
      void checkProctorConfig()
      startConfigInterval()
    }
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (configInterval !== null) window.clearInterval(configInterval)
    }
  }, [examId, loading, sessionId, sessionStatus])

  // Polling konfigurasi tunggal di atas memakai Browser Client; endpoint API lama sudah dihapus.

  useEffect(() => {
    if (!forceSubmitDeadline) return
    const tick = () => setForceSubmitSeconds(Math.max(0, Math.ceil((new Date(forceSubmitDeadline).getTime() - (Date.now() + serverClockOffsetRef.current)) / 1000)))
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [forceSubmitDeadline])

  // Minta browser mempertahankan layar tetap menyala selama sesi ujian aktif.
  // Fitur ini hanya membantu mencegah screen timeout; tidak memblokir perpindahan aplikasi.
  useEffect(() => {
    if (loading || !sessionId || sessionStatus !== 'ongoing' || isSubmitting) {
      setScreenWakeLockActive(false)
      return
    }

    type WakeLockHandle = {
      released: boolean
      release: () => Promise<void>
      addEventListener: (type: 'release', listener: () => void) => void
    }
    type WakeLockNavigator = Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockHandle> }
    }

    const wakeLockApi = (navigator as WakeLockNavigator).wakeLock
    if (!wakeLockApi) {
      setScreenWakeLockSupported(false)
      setScreenWakeLockActive(false)
      wakeLockRequestRef.current = null
      return
    }
    setScreenWakeLockSupported(true)

    let wakeLock: WakeLockHandle | null = null
    let requesting = false
    let disposed = false

    const acquireWakeLock = async () => {
      if (disposed || requesting || document.visibilityState !== 'visible') return
      if (wakeLock && !wakeLock.released) return

      requesting = true
      try {
        const lock = await wakeLockApi.request('screen')
        if (disposed) {
          await lock.release().catch(() => undefined)
          return
        }
        wakeLock = lock
        setScreenWakeLockActive(true)
        lock.addEventListener('release', () => {
          if (wakeLock === lock) wakeLock = null
          if (!disposed) setScreenWakeLockActive(false)
        })
      } catch (error) {
        // Browser/OS boleh menolak permintaan, misalnya karena hemat daya atau baterai rendah.
        setScreenWakeLockActive(false)
        console.info('Screen Wake Lock tidak tersedia saat ini:', error)
      } finally {
        requesting = false
      }
    }

    wakeLockRequestRef.current = () => { void acquireWakeLock() }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock()
      } else {
        // Browser otomatis melepas wake lock ketika halaman menjadi tersembunyi.
        wakeLock = null
        setScreenWakeLockActive(false)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pageshow', acquireWakeLock)
    void acquireWakeLock()

    return () => {
      disposed = true
      wakeLockRequestRef.current = null
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pageshow', acquireWakeLock)
      const activeLock = wakeLock
      wakeLock = null
      if (activeLock && !activeLock.released) {
        void activeLock.release().catch(() => undefined)
      }
      setScreenWakeLockActive(false)
    }
  }, [loading, sessionId, sessionStatus, isSubmitting])

  // Pantau koneksi. Saat tersambung kembali, kirim ulang snapshot jawaban sesi aktif.
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      if (sessionIdRef.current && !isSubmittingRef.current) {
        setSaveStatus('saving')
        void probeAutosaveRecovery().catch((error) => {
          console.warn('Pemeriksaan pemulihan autosave gagal:', error)
          setSaveStatus('error')
        })
      }
    }
    const handleOffline = () => {
      setIsOnline(false)
      savePausedRef.current = true
    }

    setIsOnline(typeof navigator === 'undefined' ? true : navigator.onLine)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      if (saveRetryTimerRef.current) {
        clearTimeout(saveRetryTimerRef.current)
        saveRetryTimerRef.current = null
      }
    }
  }, [])


  // Muat catatan pribadi yang terikat pada sesi siswa; tidak pernah mengambil catatan siswa lain.
  useEffect(() => {
    if (!sessionId) return
    let active = true
    setStudentNoteLoaded(false)
    fetch(`/api/exam/session-note?sessionId=${encodeURIComponent(sessionId)}`, { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Catatan gagal dimuat.')
        if (active) {
          setStudentNote(typeof payload.note?.content === 'string' ? payload.note.content : '')
          setStudentNoteStatus('saved')
          setStudentNoteLoaded(true)
        }
      })
      .catch((error) => {
        console.error('Gagal memuat catatan pribadi:', error)
        if (active) {
          setStudentNoteStatus('error')
          setStudentNoteLoaded(false)
        }
      })
    return () => { active = false }
  }, [sessionId])

  // Simpan otomatis setelah siswa berhenti mengetik selama 700 ms.
  useEffect(() => {
    if (!sessionId || !studentNoteLoaded || studentNoteStatus === 'error' || !['ongoing', 'paused'].includes(sessionStatus)) return
    setStudentNoteStatus('saving')
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/exam/session-note', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, content: studentNote }),
        })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Catatan gagal disimpan.')
        setStudentNoteStatus('saved')
      } catch (error) {
        console.error('Gagal menyimpan catatan pribadi:', error)
        setStudentNoteStatus('error')
      }
    }, 700)
    return () => window.clearTimeout(timer)
  }, [sessionId, studentNote, studentNoteLoaded, sessionStatus])

  // Antrean pengawasan lokal: retry memakai ID tetap agar server tidak menghitung ganda.
  useEffect(() => {
    if (!exam?.proctor_enabled || !sessionId || !['ongoing', 'paused'].includes(sessionStatus)) return
    const storageKey = `tka:proctor-events:${sessionId}`
    let flushing = false
    let cancelled = false
    let retryDelayMs = 15000
    let retryTimer: number | null = null

    const persistQueue = () => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(proctorQueueRef.current))
        return true
      } catch (error) {
        console.warn('Antrean pengawasan tidak dapat disimpan di perangkat:', error)
        return false
      }
    }

    proctorQueueRef.current = proctorQueueRef.current.filter((item) => item.sessionId === sessionId)
    const navigationEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    const isFirstReloadForSession = navigationEntry?.type === 'reload' && !proctorReloadCleanupRef.current.has(sessionId)
    if (isFirstReloadForSession) {
      // Hapus antrean tab_hidden versi lama yang mungkin berasal dari refresh palsu.
      proctorReloadCleanupRef.current.add(sessionId)
      proctorQueueRef.current = []
      try { sessionStorage.removeItem(storageKey) } catch {}
    } else if (proctorQueueRef.current.length === 0) {
      try {
        const saved = sessionStorage.getItem(storageKey)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) {
            proctorQueueRef.current = parsed.filter((item) =>
              item && item.sessionId === sessionId && typeof item.eventId === 'string' &&
              item.eventType === 'tab_hidden'
            ).slice(0, 50)
          }
        }
      } catch (error) {
        console.warn('Antrean pengawasan sebelumnya tidak dapat dibaca:', error)
      }
    }

    const flushQueue = async () => {
      if (flushing || !navigator.onLine || proctorQueueRef.current.length === 0) return
      flushing = true
      try {
        while (navigator.onLine && proctorQueueRef.current.length > 0) {
          const item = proctorQueueRef.current[0]
          const requestController = new AbortController()
          const requestTimeout = window.setTimeout(() => requestController.abort(), 10000)
          let response: Response
          try {
            response = await fetch('/api/exam/proctor-event', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: item.sessionId, eventType: item.eventType, eventId: item.eventId }),
              keepalive: true,
              signal: requestController.signal,
            })
          } finally {
            window.clearTimeout(requestTimeout)
          }
          const payload = await response.json()
          if (!response.ok) throw new Error(payload.error || 'Pelanggaran belum dapat dicatat.')

          // Server sudah menjawab: aman menghapus item. Respons yang hilang akan
          // diulang dengan ID sama dan dikenali sebagai duplikat oleh database.
          proctorQueueRef.current = proctorQueueRef.current.filter((queued) => queued.eventId !== item.eventId)
          persistQueue()
          retryDelayMs = 15000
          if (retryTimer) {
            clearTimeout(retryTimer)
            retryTimer = null
          }
          if (sessionIdRef.current === item.sessionId && Number.isFinite(Number(payload.violation_count))) {
            setProctorViolationCount(Number(payload.violation_count))
          }
          if (payload.accepted && !payload.duplicate) {
            const label = item.eventType === 'tab_hidden' ? 'berpindah tab' : 'keluar dari Full Screen'
            setProctorNotice(`Terdeteksi ${label}. Peringatan ${payload.violation_count} dari ${payload.max_violations}.`)
          }
          if (sessionIdRef.current === item.sessionId && (payload.paused || payload.status === 'paused')) {
            setSessionStatus('paused')
            setProctorPauseUntil(payload.pause_until || null)
            setProctorNotice(payload.pause_until
              ? 'Batas pelanggaran tercapai. Ujian dijeda otomatis selama 5 menit.'
              : 'Batas pelanggaran tercapai. Ujian dijeda dan menunggu izin admin.')
          }
        }
        if (proctorQueueRef.current.length === 0) {
          try { sessionStorage.removeItem(storageKey) } catch {}
        }
      } catch (error) {
        console.error('Gagal mengirim catatan pengawasan; antrean dipertahankan:', error)
        setProctorNotice('Catatan pengawasan menunggu koneksi. Ujian dan jawaban tetap berjalan; sistem akan mencoba mengirim ulang.')
        if (!cancelled && retryTimer === null) {
          const delay = retryDelayMs
          retryDelayMs = Math.min(retryDelayMs * 2, 120000)
          retryTimer = window.setTimeout(() => {
            retryTimer = null
            void flushQueue()
          }, delay)
        }
      } finally {
        flushing = false
      }
    }

    const enqueueProctorEvent = (eventType: 'tab_hidden') => {
      if (proctorQueueRef.current.length >= 50) {
        setProctorNotice('Antrean pengawasan penuh. Pastikan koneksi internet tersedia dan hubungi pengawas.')
        return
      }
      proctorQueueRef.current.push({ sessionId, eventId: crypto.randomUUID(), eventType })
      const saved = persistQueue()
      if (!saved) {
        setProctorNotice('Catatan pengawasan sedang dikirim. Jangan tutup halaman sebelum koneksi pulih.')
      } else if (!navigator.onLine) {
        setProctorNotice('Koneksi terputus. Catatan pengawasan disimpan sementara dan akan dikirim saat internet pulih.')
      }
      void flushQueue()
    }

    // Pelanggaran dicatat saat dokumen yang sama kembali terlihat, bukan saat refresh.
    // Toleransi 10 detik mengurangi false positive akibat jeda perangkat/jaringan.
    let hiddenAt: number | null = null
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (hiddenAt === null) hiddenAt = Date.now()
        return
      }
      if (hiddenAt !== null) {
        const hiddenDuration = Date.now() - hiddenAt
        hiddenAt = null
        if (hiddenDuration >= PROCTOR_TAB_SWITCH_THRESHOLD_MS) enqueueProctorEvent('tab_hidden')
      }
      void flushQueue()
    }
    const handleOnline = () => {
      if (retryTimer) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      retryDelayMs = 15000
      void flushQueue()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('online', handleOnline)
    void flushQueue()

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('online', handleOnline)
      cancelled = true
      if (retryTimer) window.clearTimeout(retryTimer)
    }
  }, [exam?.proctor_enabled, sessionId, sessionStatus])

  // Pesan pengawasan biasa bersifat sementara; layar jeda tetap memakai overlay tersendiri.
  useEffect(() => {
    if (!proctorNotice || sessionStatus !== 'ongoing') return
    const timeout = window.setTimeout(() => setProctorNotice(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [proctorNotice, sessionStatus])

  // Full Screen bersifat opsional dan tidak pernah dicatat sebagai pelanggaran.
  // Pengawasan dan jeda otomatis hanya dipicu oleh perpindahan tab/aplikasi.

    // 🟢 PROTEKSI RELOAD & BACK BROWSER
  useEffect(() => {
    if (loading || sessionStatus !== 'ongoing') return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isSubmittingRef.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [loading, sessionStatus])

  // Hitung mundur selalu dari deadline server, bukan mengurangi angka lokal.
  useEffect(() => {
    if (deadlineAtMs === null || sessionStatus === 'paused' || sessionStatus === 'missing' || sessionStatus === 'completed') return
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((deadlineAtMs - (Date.now() + serverClockOffsetRef.current)) / 1000))
      setTimeLeft(remaining)
    }
    updateRemaining()
    const timer = setInterval(updateRemaining, 1000)
    document.addEventListener('visibilitychange', updateRemaining)
    window.addEventListener('focus', updateRemaining)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', updateRemaining)
      window.removeEventListener('focus', updateRemaining)
    }
  }, [deadlineAtMs, sessionStatus])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }

  // Handler Jawaban Pilihan Ganda Biasa
  const handleSelectSingleOption = (questionId: string, optKey: string) => {
    const updated = { ...userAnswersRef.current, [questionId]: optKey }
    updateAnswersState(updated)
  }

  // Handler Jawaban PG Kompleks (Multiple Checkbox)
  const handleToggleComplexOption = (questionId: string, optKey: string) => {
    const currentAns = Array.isArray(userAnswersRef.current[questionId])
      ? userAnswersRef.current[questionId]
      : []
    let updatedList: string[] = []
    if (currentAns.includes(optKey)) {
      updatedList = currentAns.filter((k: string) => k !== optKey)
    } else {
      updatedList = [...currentAns, optKey]
    }
    const updated = { ...userAnswersRef.current, [questionId]: updatedList }
    updateAnswersState(updated)
  }

  // Handler Jawaban Matriks Benar-Salah
  const handleSelectMatrixValue = (
    questionId: string,
    statementId: string,
    val: 'Benar' | 'Salah'
  ) => {
    const currentMatrix =
      typeof userAnswersRef.current[questionId] === 'object' &&
      !Array.isArray(userAnswersRef.current[questionId])
        ? userAnswersRef.current[questionId]
        : {}
    const updatedMatrix = { ...currentMatrix, [statementId]: val }
    const updated = { ...userAnswersRef.current, [questionId]: updatedMatrix }
    updateAnswersState(updated)
  }

  // Handler Jawaban Essay
  const handleEssayChange = (questionId: string, html: string) => {
    const normalizedHtml = getPlainAnswerText(html).length > 0 ? html : ''
    const updated = { ...userAnswersRef.current, [questionId]: normalizedHtml }
    updateAnswersState(updated)
  }

  // Handler Ragu-Ragu
  const handleToggleFlag = (questionId: string) => {
    const previousFlag = Boolean(flaggedQuestionsRef.current[questionId])
    const updated = {
      ...flaggedQuestionsRef.current,
      [questionId]: !previousFlag,
    }
    flaggedQuestionsRef.current = updated
    dirtyQuestionIdsRef.current.add(questionId)
    setFlaggedQuestions(updated)
    setSaveStatus('saving')
    const pending = { ...(pendingAnswerEditsRef.current[questionId] || {}) }
    pending.is_flagged = {
      value: Boolean(updated[questionId]),
      expected: Object.prototype.hasOwnProperty.call(pending.is_flagged || {}, 'expected')
        ? (pending.is_flagged?.expected ?? (flagBaselineRef.current[questionId] ?? previousFlag))
        : (flagBaselineRef.current[questionId] ?? previousFlag),
    }
    pendingAnswerEditsRef.current[questionId] = pending
    if (examId) {
      safeLocalStorageSet(getSessionLocalKeys().flags, JSON.stringify(updated))
      persistPendingAnswerEditsToStorage()
    }
    scheduleAutosave()
  }

  const retrySaveAnswers = async () => {
    if (!sessionIdRef.current || isSubmittingRef.current) return
    if (saveConflictRef.current) {
      alert('Ada perubahan jawaban dari server atau perangkat lain. Halaman akan dimuat ulang agar jawaban terbaru dapat diperiksa; cadangan lokal tetap dipertahankan.')
      window.location.reload()
      return
    }
    setSaveStatus('saving')
    try {
      await probeAutosaveRecovery()
      if (Object.keys(pendingAnswerEditsRef.current).length > 0) throw new Error('Masih ada jawaban yang belum tersinkron.')
      setSaveStatus('saved')
      setLocalBackupFailed(false)
    } catch (error) {
      console.error('Pemeriksaan dan pemulihan autosave gagal:', error)
      setSaveStatus('error')
      alert('Jawaban belum terkonfirmasi tersimpan di server. Jangan tutup halaman; jawaban tetap dicadangkan di perangkat. Sistem akan mencoba pemeriksaan pemulihan secara bertahap.')
    }
  }

  const openSubmitReview = () => {
    if (!sessionIdRef.current) { alert('Sesi ujian tidak ditemukan. Silakan muat ulang halaman.'); return }
    setShowSubmitReview(true)
  }

  // 🟢 SELAYAKAN UJIAN, POPULASI NILAI PRESISI, & SIMPAN HASIL KE DATABASE
    const handleFinishExam = async (autoFinish = false, reviewConfirmed = false) => {
    if (isSubmittingRef.current) return

    if (sessionStatus === 'completed') return

    if (!sessionIdRef.current) {
      alert('Sesi ujian tidak ditemukan. Silakan muat ulang halaman.')
      return
    }
    if (!autoFinish && !reviewConfirmed) {
      await openSubmitReview()
      return
    }
    if (reviewConfirmed) setShowSubmitReview(false)

    const submitIntentKey = `cbt_pending_submit_${examId}_${sessionIdRef.current}`
    // Persist the student's explicit submit intent before the first network request.
    try {
      safeLocalStorageSet(submitIntentKey, JSON.stringify({
        sessionId: sessionIdRef.current,
        requestedAt: new Date().toISOString(),
      }))
    } catch (storageError) {
      console.error('Niat pengumpulan belum dapat disimpan di perangkat:', storageError)
      alert('Penyimpanan perangkat tidak tersedia. Jangan tutup halaman; periksa izin penyimpanan browser sebelum mengumpulkan.')
      return
    }

    isSubmittingRef.current = true
    setIsSubmitting(true)

    const supabase = createClient()

    let user: any = null

    try {
      const { data, error } = await supabase.auth.getUser()

      if (error) throw error

      user = data.user
    } catch (error) {
      console.error('Gagal memeriksa login:', error)

      alert('Belum dapat memverifikasi sesi login karena terjadi kendala. Ini belum membuktikan akun Anda keluar. Jawaban lokal tetap disimpan; periksa koneksi lalu coba lagi.')

      isSubmittingRef.current = false
      setIsSubmitting(false)
      return
    }

    const activeSessId = sessionIdRef.current || sessionId

    try {
      if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.')
      if (!activeSessId) throw new Error('Sesi ujian tidak ditemukan. Silakan muat ulang halaman.')

      // Periksa status di server sebelum autosave terakhir. Jika permintaan submit
      // sebelumnya sebenarnya berhasil tetapi responsnya terputus, jangan tulis ulang
      // jawaban; cukup bersihkan backup dan arahkan peserta ke ringkasan.
      const { data: latestSession, error: latestSessionError } = await supabase
        .from('exam_sessions')
        .select('id, status, force_submit_state')
        .eq('id', activeSessId)
        .eq('exam_id', examId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (latestSessionError) throw new Error(`Gagal memeriksa status sesi: ${latestSessionError.message}`)
      if (!latestSession) throw new Error('Sesi ujian tidak ditemukan. Cadangan jawaban lokal tetap dipertahankan.')
      if (latestSession.status === 'completed') {
        sessionCompletedRef.current = true
        if (Object.keys(pendingAnswerEditsRef.current).length > 0) {
          setSessionStatus('completed')
          setSaveStatus('error')
          isSubmittingRef.current = false
          setIsSubmitting(false)
          alert('Server sudah menutup ujian, tetapi masih ada perubahan jawaban di perangkat yang belum terkonfirmasi tersimpan. Cadangan lokal TIDAK dihapus. Jangan tutup halaman; segera minta bantuan pengawas.')
          return
        }
        clearLocalSubmissionBackup(activeSessId)
        router.replace(`/exam/${examId}/summary?session_id=${activeSessId}`)
        return
      }
      if (latestSession.status !== 'ongoing' && !(latestSession.status === 'paused' && latestSession.force_submit_state === 'requested')) {
        throw new Error('Sesi ujian tidak lagi aktif. Muat ulang halaman untuk memeriksa status terbaru.')
      }

      setSaveStatus('saving')
      await flushAutosave()

      // Force-submit timeout dapat menyelesaikan sesi ketika antrean autosave berjalan.
      // Periksa ulang status database sebelum meminta server menilai dan menutup sesi.
      const { data: postFlushSession, error: postFlushError } = await supabase
        .from('exam_sessions')
        .select('id, status, force_submit_state')
        .eq('id', activeSessId)
        .eq('exam_id', examId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (postFlushError) throw new Error(`Gagal memeriksa status sesi setelah penyimpanan: ${postFlushError.message}`)
      if (!postFlushSession) throw new Error('Sesi ujian tidak ditemukan setelah penyimpanan.')
      if (postFlushSession.status === 'completed') {
        sessionCompletedRef.current = true
        setSessionStatus('completed')
        isSubmittingRef.current = false
        setIsSubmitting(false)
        if (Object.keys(pendingAnswerEditsRef.current).length > 0) {
          setSaveStatus('error')
          alert('Server sudah menutup ujian, tetapi masih ada perubahan jawaban di perangkat yang belum terkonfirmasi tersimpan. Cadangan lokal TIDAK dihapus. Jangan tutup halaman; segera minta bantuan pengawas.')
          return
        }
        setSaveStatus('saved')
        clearLocalSubmissionBackup(activeSessId)
        router.replace(`/exam/${examId}/summary?session_id=${activeSessId}`)
        return
      }
      if (postFlushSession.status !== 'ongoing' && !(postFlushSession.status === 'paused' && postFlushSession.force_submit_state === 'requested')) {
        throw new Error('Status sesi berubah sebelum ujian dapat dikumpulkan. Muat ulang halaman untuk memeriksa status terbaru.')
      }
    } catch (error) {
      console.error('Verifikasi sesi atau autosave terakhir gagal:', error)
      setSaveStatus('error')
      alert(`${error instanceof Error ? error.message : 'Jawaban terakhir gagal disimpan.'}\\n\\nUjian belum dikirim. Cadangan jawaban lokal tetap disimpan; silakan coba lagi.`)
      isSubmittingRef.current = false
      setIsSubmitting(false)
      return
    }
    try {
      // Snapshot jawaban sudah disinkronkan melalui flushAutosave(true).
      // Penilaian dan perubahan status dilakukan atomik di server memakai kunci privat.
      const response = await fetch('/api/exam/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: activeSessId }),
        cache: 'no-store',
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || payload.completed !== true) {
        throw new Error(payload.error || 'Server belum mengonfirmasi penyelesaian ujian.')
      }

      sessionCompletedRef.current = true
      setSessionStatus('completed')
      setSaveStatus('saved')
      clearLocalSubmissionBackup(activeSessId)
      router.push(`/exam/${examId}/summary?session_id=${activeSessId}`)
    } catch (error) {
      console.error('Gagal menyelesaikan ujian:', error)
      setSaveStatus('error')
      const message = error instanceof Error
        ? error.message
        : 'Terjadi kesalahan yang tidak diketahui.'
      alert(
        `${message}\\n\\nJawaban yang sudah tersimpan tidak dihapus. Silakan coba selesaikan ujian kembali atau hubungi proktor.`
      )
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }

  }

  // Resume a previously requested submission after reload or reconnection.
  // Only one automatic recovery attempt is made per online period; the student
  // can still retry manually if the server remains unavailable.
  useEffect(() => {
    if (!sessionId || loading || !isOnline || sessionCompletedRef.current) {
      if (!isOnline) pendingSubmitRecoveryAttemptedRef.current = false
      return
    }

    const pendingKey = `cbt_pending_submit_${examId}_${sessionId}`
    const pendingRaw = safeLocalStorageGet(pendingKey)
    if (!pendingRaw || pendingSubmitRecoveryAttemptedRef.current) return

    try {
      const pending = JSON.parse(pendingRaw)
      if (pending?.sessionId !== sessionId) return
    } catch {
      console.error('Penanda pengumpulan tertunda tidak dapat dibaca.')
      return
    }

    pendingSubmitRecoveryAttemptedRef.current = true
    const timer = window.setTimeout(() => {
      if (!isSubmittingRef.current && !sessionCompletedRef.current) {
        void handleFinishExam(true)
      }
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [examId, sessionId, loading, isOnline, sessionStatus])

  // Jika halaman dibuka kembali setelah batas waktu, kirim sesi yang masih aktif
  // menggunakan jawaban hasil pemulihan Supabase + localStorage.
  useEffect(() => {
    // Jika waktu habis saat offline atau foto masih diunggah, tunggu hingga aman submit.
    if (
      loading ||
      !isOnline ||
      timeLeft !== 0 ||
      sessionStatus !== 'ongoing' ||
      !sessionId
    ) return
    handleFinishExam(true)
  }, [loading, isOnline, timeLeft, sessionStatus, sessionId])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center font-sans">
        <p className="font-semibold text-sm">Memuat ruang ujian CBT...</p>
      </div>
    )
  }

  if (authCheckFailed || loadError) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="text-4xl mb-4">⚠️</div>
        <h2 className="text-xl font-bold">Ruang ujian belum dapat dimuat</h2>
        <p className="text-sm text-slate-300 max-w-lg mt-3">
          {authCheckFailed
            ? 'Pemeriksaan sesi login mengalami kendala. Ini belum berarti akun Anda logout. Periksa koneksi internet, lalu coba kembali.'
            : loadError || 'Terjadi kendala saat memuat data ujian.'}
        </p>
        <p className="text-xs text-slate-400 max-w-lg mt-2">Cadangan jawaban di perangkat tidak dihapus.</p>
        <button type="button" onClick={() => loadExamData()} className="mt-6 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">
          Coba Periksa Kembali
        </button>
      </div>
    )
  }

  const currentQuestion = questions[currentIndex]
  const qType = currentQuestion?.question_type || 'multiple_choice'

  const matrixStatements =
    Array.isArray(currentQuestion?.options) && currentQuestion.options.length > 0
      ? currentQuestion.options
      : Array.isArray(currentQuestion?.statements)
      ? currentQuestion.statements
      : Array.isArray(currentQuestion?.matrix_statements)
      ? currentQuestion.matrix_statements
      : []

  // 🎨 HELPER PEMETAAN TEMA & UKURAN TEKS DINAMIS
  const isDark = theme === 'dark'

  const textClass =
    fontSize === 'xlarge'
      ? 'text-lg leading-relaxed'
      : fontSize === 'large'
      ? 'text-base leading-relaxed'
      : 'text-sm leading-relaxed'

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {forceSubmitDeadline && sessionStatus !== 'completed' && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-400 bg-white p-5 text-center text-slate-900 shadow-2xl">
            <div className="mb-2 text-3xl">📢</div><h2 className="text-lg font-black">Guru meminta ujian dikumpulkan</h2>
            <p className="mt-2 text-sm text-slate-600">Tekan tombol di bawah untuk mengirim jawaban terakhir. Jika tidak direspons, sistem akan mengumpulkan jawaban yang sudah tersimpan setelah waktu habis.</p>
            <div className="my-4 text-3xl font-black tabular-nums text-rose-600">{String(Math.floor(forceSubmitSeconds / 60)).padStart(2, '0')}:{String(forceSubmitSeconds % 60).padStart(2, '0')}</div>
            <button type="button" onClick={() => handleFinishExam(true)} disabled={isSubmitting || !isOnline || forceSubmitSeconds <= 0} className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white disabled:opacity-50">Kumpulkan Sekarang</button>
            <p className="mt-2 text-[11px] text-slate-500">Perangkat offline tidak dapat menerima perintah; server akan menutup sesi setelah batas waktu.</p>
          </div>
        </div>
      )}
      {/* HEADER CBT SISWA — ringkas dan tidak sticky pada semua ukuran layar */}
      <header className="relative z-10 bg-slate-900 text-white px-3 sm:px-6 py-2 sm:py-3 shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[9px] sm:text-[10px] bg-indigo-500 px-2 py-0.5 rounded font-bold uppercase">
              {exam?.subtest || 'TKA'}
            </span>
            <h1 className="truncate text-sm sm:text-base font-bold mt-0.5">{exam?.title}</h1>
          </div>

          {/* Timer selalu terlihat, tetapi tidak mengambil satu baris sendiri di HP. */}
          <div className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-1 text-right">
            <span className="block text-[9px] text-slate-400 font-bold uppercase">Sisa waktu</span>
            <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-amber-400">
              ⏱ {timeLeft !== null ? formatTime(timeLeft) : '00:00'}
            </span>
          </div>
        </div>

        {/* Pengaturan dasar langsung terlihat dengan label ringkas. */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 p-1">
            <button type="button" onClick={() => setFontSize('normal')} aria-pressed={fontSize === 'normal'} aria-label="Ukuran huruf normal" className={`min-h-8 min-w-8 rounded-md px-2 text-xs font-bold ${fontSize === 'normal' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>A</button>
            <button type="button" onClick={() => setFontSize('large')} aria-pressed={fontSize === 'large'} aria-label="Perbesar huruf" className={`min-h-8 min-w-9 rounded-md px-2 text-xs font-bold ${fontSize === 'large' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>A+</button>
            <button type="button" onClick={() => setFontSize('xlarge')} aria-pressed={fontSize === 'xlarge'} aria-label="Perbesar huruf maksimal" className={`min-h-8 min-w-10 rounded-md px-2 text-xs font-bold ${fontSize === 'xlarge' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>A++</button>
          </div>
          <button type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'} className="min-h-8 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700">
            {isDark ? '☀ Terang' : '🌙 Gelap'}
          </button>
          <div className="hidden md:flex flex-col items-end leading-tight">
            <span className="text-[9px] text-slate-400 font-semibold uppercase">Peserta</span>
            <span className="max-w-[190px] truncate text-[11px] font-semibold text-white" title={participantName}>{participantName || 'Memuat identitas...'}</span>
            {participantIdentifier && <span className="max-w-[190px] truncate text-[9px] text-slate-400" title={`Username: ${participantIdentifier}`}>@{participantIdentifier}</span>}
            {participantClass && <span className="max-w-[190px] truncate text-[9px] text-slate-400" title={`Kelas: ${participantClass}`}>Kelas {participantClass}</span>}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQuestionNav((visible) => !visible)}
            className="min-h-9 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
            title={showQuestionNav ? 'Sembunyikan navigasi nomor soal' : 'Tampilkan navigasi nomor soal'}
            aria-label={showQuestionNav ? 'Sembunyikan navigasi nomor soal' : 'Tampilkan navigasi nomor soal'}
          >
            {showQuestionNav ? 'Sembunyikan Nomor' : 'Tampilkan Nomor'}
          </button>

          <button
            type="button"
            onClick={() => setShowStudentNote((visible) => !visible)}
            className="min-h-9 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
          >
            {showStudentNote ? 'Tutup Catatan' : '📝 Catatan Pribadi'}
          </button>

          <button
            type="button"
            onClick={() => saveConflict ? window.location.reload() : timeLeft === 0 ? handleFinishExam(true) : saveStatus === 'error' ? retrySaveAnswers() : openSubmitReview()}
            disabled={isSubmitting || sessionStatus !== 'ongoing' || !isOnline}
            className="min-h-9 flex-1 sm:flex-none rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            suppressHydrationWarning
          >
            {isSubmitting ? 'Menyimpan...' : saveConflict ? 'Muat Ulang & Periksa' : timeLeft === 0 ? 'Kirim Ulang Jawaban' : saveStatus === 'error' ? 'Periksa & Coba Simpan' : 'Selesaikan Ujian ✓'}
          </button>

          <div className="w-full text-[10px] font-bold sm:w-auto sm:ml-auto" aria-live="polite">
            {localBackupFailed ? <span className="text-rose-300">⚠ Cadangan perangkat gagal! Jangan tutup halaman; sambungkan internet dan periksa penyimpanan browser.</span> : !isOnline ? <span className="text-rose-300">⚠ Offline — perubahan dicadangkan di perangkat, belum tersinkron ke server.</span> : saveConflict ? <span className="text-rose-300">⚠ Ada perubahan jawaban yang perlu diperiksa. Muat ulang halaman; cadangan lokal dipertahankan.</span> : saveStatus === 'saving' ? <span className="text-amber-300">⏳ Menyimpan / memulihkan sinkronisasi jawaban…</span> : saveStatus === 'error' ? <span className="text-rose-300">⚠ Sinkronisasi dijeda sementara. Jawaban dicadangkan; sistem memeriksa server bertahap.</span> : <span className="text-emerald-300">✓ Semua perubahan tersimpan</span>}
          </div>
        </div>
      </header>

      {showStudentNote && (
        <section className={`mx-auto mt-3 w-full max-w-7xl px-3 sm:px-6`}>
          <div className={`rounded-xl border p-3 shadow-sm ${isDark ? 'border-slate-700 bg-slate-900' : 'border-sky-200 bg-white'}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h2 className={`text-sm font-black ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>📝 Catatan Pribadi</h2>
                <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Catatan ini bukan jawaban soal dan dapat dilihat pengawas ujian.</p>
              </div>
              <span className={`shrink-0 text-[10px] font-bold ${studentNoteStatus === 'error' ? 'text-rose-500' : studentNoteStatus === 'saving' ? 'text-amber-500' : 'text-emerald-600'}`}>
                {studentNoteStatus === 'error' ? 'Gagal memuat/menyimpan' : !studentNoteLoaded ? 'Memuat…' : studentNoteStatus === 'saving' ? 'Menyimpan…' : 'Tersimpan'}
              </span>
            </div>
            <textarea
              value={studentNote}
              onChange={(event) => { setStudentNote(event.target.value.slice(0, 10000)); setStudentNoteStatus('saving') }}
              disabled={!studentNoteLoaded || !['ongoing', 'paused'].includes(sessionStatus)}
              rows={4}
              maxLength={10000}
              placeholder="Tulis catatan atau pengingat pribadi di sini…"
              className={`w-full rounded-lg border p-3 text-sm outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-60 ${isDark ? 'border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500' : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400'}`}
            />
            <div className={`mt-1 text-right text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{studentNote.length}/10.000 karakter</div>
          </div>
        </section>
      )}

      {/* BODY KONTEN SOAL & NAVIGASI */}
      <div className={`flex-1 max-w-7xl w-full mx-auto p-2.5 sm:p-6 grid grid-cols-1 ${showQuestionNav ? 'lg:grid-cols-4' : 'lg:grid-cols-1'} gap-3 sm:gap-6`}>
        {/* LEMBAR SOAL */}
        <div
          className={`${showQuestionNav ? 'lg:col-span-3' : 'lg:col-span-1'} p-3.5 sm:p-6 rounded-xl sm:rounded-2xl border shadow-sm flex flex-col justify-between space-y-4 sm:space-y-6 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          {currentQuestion ? (
            <div
              className="space-y-4 select-none"
              onContextMenu={(event) => {
                const target = event.target as HTMLElement
                if (target.closest('[contenteditable="true"], input, textarea, select')) return
                event.preventDefault()
              }}
              onCopy={(event) => {
                const target = event.target as HTMLElement
                if (target.closest('[contenteditable="true"], input, textarea, select')) return
                event.preventDefault()
              }}
            >
              <div
                className={`flex justify-between items-center border-b pb-3 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center space-x-2">
                  <span className={`font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'} text-sm`}>
                    Soal Nomor {currentIndex + 1} dari {questions.length}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                      isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {qType === 'complex_multiple_choice'
                      ? 'PG Kompleks'
                      : qType === 'true_false_matrix'
                      ? 'Matriks'
                      : qType === 'essay' || qType === 'uraian'
                      ? 'Uraian / Essay'
                      : 'Pilihan Ganda'}
                  </span>
                </div>

                <button
                  onClick={() => handleToggleFlag(currentQuestion.id)}
                  disabled={isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    flaggedQuestions[currentQuestion.id]
                      ? 'bg-amber-500 text-white'
                      : isDark
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                  suppressHydrationWarning
                >
                  🚩 {flaggedQuestions[currentQuestion.id] ? 'Ragu-Ragu' : 'Tandai Ragu'}
                </button>
              </div>

              {/* TEKS SOAL & GAMBAR (DINAMIS SESUAI UKURAN FONT) */}
              <div
                className={`font-semibold ${textClass} ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                <MathRenderer content={currentQuestion.question_text || ''} />
              </div>

              {currentQuestion.image_url && (
                <div className="my-2">
                  <img
                    src={currentQuestion.image_url}
                    alt="Gambar Soal"
                    onClick={() => setZoomedImageUrl(currentQuestion.image_url)}
                    className="max-h-60 rounded-xl border cursor-zoom-in hover:opacity-90 transition-opacity border-slate-700"
                  />
                </div>
              )}

              {/* 1. PILIHAN GANDA BIASA */}
              {qType === 'multiple_choice' && Array.isArray(currentQuestion.options) && (
                <div className="space-y-2 pt-2">
                  {currentQuestion.options.map((opt: any, oIdx: number) => {
                    const optKey = opt.key || String.fromCharCode(65 + oIdx)
                    const displayLabel = String.fromCharCode(65 + oIdx)
                    const isSelected = userAnswers[currentQuestion.id] === optKey

                    return (
                      <button
                        key={optKey || oIdx}
                        onClick={() => handleSelectSingleOption(currentQuestion.id, optKey)}
                        disabled={isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
                        className={`w-full min-h-14 text-left p-3.5 rounded-xl border flex items-center space-x-3 transition-all ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-950/70 ring-2 ring-indigo-500 text-indigo-200 font-bold'
                            : isDark
                            ? 'border-slate-800 bg-slate-800/80 hover:bg-slate-800 text-slate-200 font-medium'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-800 font-medium'
                        }`}
                        suppressHydrationWarning
                      >
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : isDark
                              ? 'bg-slate-700 text-slate-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {displayLabel}
                        </span>
                        <div className={`flex-1 font-semibold ${textClass}`}>
                          <MathRenderer content={typeof opt === 'string' ? opt : (opt.text || opt.title || '')} />
                          {opt.image_url && (
                            <img
                              src={opt.image_url}
                              alt={`Opsi ${displayLabel}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                setZoomedImageUrl(opt.image_url)
                              }}
                              className="max-h-24 mt-2 rounded border cursor-zoom-in hover:opacity-90 transition-opacity border-slate-700"
                            />
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* 2. PILIHAN GANDA KOMPLEKS (CHECKBOX) */}
              {qType === 'complex_multiple_choice' && Array.isArray(currentQuestion.options) && (
                <div className="space-y-2 pt-2">
                  <p
                    className={`text-xs font-semibold p-2.5 rounded-xl border ${
                      isDark
                        ? 'bg-indigo-950/50 text-indigo-300 border-indigo-800'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-100'
                    }`}
                  >
                    ℹ️ Pilih satu atau beberapa jawaban yang Anda anggap benar.
                  </p>
                  {currentQuestion.options.map((opt: any, oIdx: number) => {
                    const optKey = opt.key || String.fromCharCode(65 + oIdx)
                    const displayLabel = String.fromCharCode(65 + oIdx)
                    const currentAns = Array.isArray(userAnswers[currentQuestion.id])
                      ? userAnswers[currentQuestion.id]
                      : []
                    const isSelected = currentAns.includes(optKey)

                    return (
                      <button
                        key={optKey || oIdx}
                        onClick={() => handleToggleComplexOption(currentQuestion.id, optKey)}
                        disabled={isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
                        className={`w-full min-h-14 text-left p-3.5 rounded-xl border flex items-center space-x-3 transition-all ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-950/70 ring-2 ring-indigo-500 text-indigo-200 font-bold'
                            : isDark
                            ? 'border-slate-800 bg-slate-800/80 hover:bg-slate-800 text-slate-200 font-medium'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-800 font-medium'
                        }`}
                        suppressHydrationWarning
                      >
                        <input
                          type="checkbox"
                          readOnly
                          checked={isSelected}
                          className="w-4 h-4 text-indigo-600 rounded"
                        />
                        <span className="font-bold text-xs shrink-0">{displayLabel}.</span>
                        <div className={`flex-1 font-semibold ${textClass}`}>
                          <MathRenderer content={typeof opt === 'string' ? opt : (opt.text || opt.title || '')} />
                          {opt.image_url && (
                            <img
                              src={opt.image_url}
                              alt={`Opsi ${displayLabel}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                setZoomedImageUrl(opt.image_url)
                              }}
                              className="max-h-24 mt-2 rounded border cursor-zoom-in hover:opacity-90 transition-opacity border-slate-700"
                            />
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* 3. MATRIKS BENAR - SALAH */}
              {qType === 'true_false_matrix' && (
                <div className="space-y-3 pt-2">
                  <p
                    className={`text-xs font-semibold p-2.5 rounded-xl border ${
                      isDark
                        ? 'bg-indigo-950/50 text-indigo-300 border-indigo-800'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-100'
                    }`}
                  >
                    ℹ️ Tentukan pilihan Benar atau Salah untuk setiap baris pernyataan di bawah ini.
                  </p>
                  <div
                    className={`border rounded-xl overflow-hidden shadow-xs ${
                      isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-300 bg-white'
                    }`}
                  >
                    <table className="w-full min-w-[320px] text-left border-collapse">
                      <thead
                        className={`font-bold border-b ${
                          isDark
                            ? 'bg-slate-800/90 text-slate-100 border-slate-700'
                            : 'bg-slate-100 text-slate-800 border-slate-300'
                        }`}
                      >
                        <tr>
                          <th className="p-2 sm:p-3 font-extrabold text-xs">Pernyataan</th>
                          <th className="p-2 sm:p-3 w-28 sm:w-36 text-center border-l font-extrabold text-xs">
                            Pilihan Jawaban
                          </th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                        {matrixStatements.map((st: any, sIdx: number) => {
                          const stId = String(st.id || sIdx + 1)
                          const currentMatrix =
                            typeof userAnswers[currentQuestion.id] === 'object'
                              ? userAnswers[currentQuestion.id]
                              : {}
                          const selectedVal = currentMatrix?.[stId]

                          const statementText =
                            typeof st === 'string'
                              ? st
                              : st?.text ||
                                st?.statement ||
                                st?.statement_text ||
                                st?.title ||
                                st?.content ||
                                st?.label ||
                                ''

                          return (
                            <tr
                              key={stId || sIdx}
                              className={`transition-colors ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}
                            >
                              <td className="p-2 sm:p-3">
                                <div className="flex items-start space-x-2">
                                  <span className="font-bold text-xs shrink-0">{sIdx + 1}.</span>
                                  <div className={`flex-1 font-semibold ${textClass}`}>
                                    <MathRenderer content={statementText} />
                                    {st.image_url && (
                                      <img
                                        src={st.image_url}
                                        alt={`Gambar Pernyataan ${sIdx + 1}`}
                                        onClick={() => setZoomedImageUrl(st.image_url)}
                                        className="max-h-24 mt-1.5 rounded border cursor-zoom-in hover:opacity-90 transition-opacity border-slate-700"
                                      />
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className={`p-2 sm:p-3 border-l ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                                <div className="flex justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectMatrixValue(currentQuestion.id, stId, 'Benar')
                                    }
                                    disabled={isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
                                    className={`min-h-11 min-w-16 px-3 py-2 rounded-lg font-bold text-xs transition-all ${
                                      selectedVal === 'Benar'
                                        ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400'
                                        : isDark
                                        ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    }`}
                                    suppressHydrationWarning
                                  >
                                    Benar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectMatrixValue(currentQuestion.id, stId, 'Salah')
                                    }
                                    disabled={isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
                                    className={`min-h-11 min-w-16 px-3 py-2 rounded-lg font-bold text-xs transition-all ${
                                      selectedVal === 'Salah'
                                        ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-400'
                                        : isDark
                                        ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    }`}
                                    suppressHydrationWarning
                                  >
                                    Salah
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. URAIAN / ESSAY */}
              {(qType === 'essay' || qType === 'uraian') && (
                <div className="space-y-3 pt-3">
                  <label className="block text-sm font-bold uppercase tracking-wide">
                    Lembar Jawaban Essay Anda
                  </label>
                  <RichTextEditor
                    content={typeof userAnswers[currentQuestion.id] === 'string' ? userAnswers[currentQuestion.id] : ''}
                    onChange={(html) => handleEssayChange(currentQuestion.id, html)}
                    placeholder="Tuliskan jawaban lengkap Anda di sini..."
                    editable={!isSubmitting && timeLeft !== 0 && sessionStatus === 'ongoing'}
                    toolbarMode="essay"
                    showJavaneseLatinConversion={false}
                    minHeight={240}
                    className="w-full shadow-sm select-text"
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="text-slate-500 text-center py-10">Belum ada soal pada ujian ini.</p>
          )}

          {/* NAVIGASI SEBELUMNYA / SELANJUTNYA */}
          <div
            className={`grid grid-cols-2 gap-2 pt-4 border-t ${
              isDark ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <button
              disabled={currentIndex === 0 || isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
              onClick={() => setCurrentIndex((prev) => prev - 1)}
              className={`w-full min-h-11 px-3 py-2 text-xs font-bold rounded-xl transition-colors disabled:opacity-40 ${
                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
              suppressHydrationWarning
            >
              ← Sebelumnya
            </button>

            <button
              disabled={currentIndex === questions.length - 1 || isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
              onClick={() => setCurrentIndex((prev) => prev + 1)}
              className="w-full min-h-11 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-40"
              suppressHydrationWarning
            >
              Selanjutnya →
            </button>
          </div>
        </div>

        {/* SIDEBAR NAVIGASI NOMOR SOAL */}
        {showQuestionNav && <div
          className={`p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border shadow-sm space-y-3 sm:space-y-4 h-fit ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3
            className={`text-xs font-bold uppercase border-b pb-2 ${
              isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-700'
            }`}
          >
            🧭 Navigasi Nomor Soal
          </h3>

          <div className={'mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold ' + (isDark ? 'text-slate-400' : 'text-slate-500')}>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-500" />Dijawab {questions.filter((q) => isQuestionAnswered(q, userAnswers[q.id])).length}</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm border border-slate-400" />Belum lengkap {questions.filter((q) => !isQuestionAnswered(q, userAnswers[q.id])).length}</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-500" />Ragu-ragu {questions.filter((q) => flaggedQuestions[q.id]).length}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { value: 'all', label: 'Semua' },
              { value: 'incomplete', label: 'Belum lengkap' },
              { value: 'flagged', label: 'Ragu-ragu' },
            ] as const).map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setQuestionNavFilter(filter.value)}
                aria-pressed={questionNavFilter === filter.value}
                className={'min-h-10 rounded-lg border px-1.5 sm:px-2 py-2 text-[10px] font-bold transition-colors ' + (
                  questionNavFilter === filter.value
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              const incomplete = questions
                .map((q, idx) => ({ q, idx }))
                .filter(({ q }) => !isQuestionAnswered(q, userAnswers[q.id]))
              const next = incomplete.find(({ idx }) => idx > currentIndex) || incomplete[0]
              if (next) setCurrentIndex(next.idx)
            }}
            disabled={
              questions.every((q) => isQuestionAnswered(q, userAnswers[q.id])) ||
              isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'
            }
            className="w-full min-h-11 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Cari soal belum lengkap berikutnya →
          </button>
          <div className="grid grid-cols-6 sm:grid-cols-5 gap-1.5">
            {questions.map((q, idx) => {
              const isAnswered = isQuestionAnswered(q, userAnswers[q.id])
              const isFlagged = !!flaggedQuestions[q.id]
              const isCurrent = idx === currentIndex
              const shouldShow =
                questionNavFilter === 'all' ||
                (questionNavFilter === 'incomplete' && !isAnswered) ||
                (questionNavFilter === 'flagged' && isFlagged)
              if (!shouldShow) return null
              let btnClass = isFlagged
                ? 'bg-amber-400 text-amber-950 border-amber-500'
                : isAnswered
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : isDark
                    ? 'bg-slate-800 text-slate-300 border-slate-700'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
              if (isCurrent) btnClass += ' ring-2 ring-indigo-600 ring-offset-1 z-10 font-extrabold'
              else btnClass += ' font-semibold'
              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentIndex(idx)}
                  disabled={isSubmitting || timeLeft === 0 || sessionStatus !== 'ongoing'}
                  aria-label={'Soal ' + (idx + 1) + ', ' + (isAnswered ? 'sudah dijawab' : 'belum dijawab') + (isFlagged ? ', ragu-ragu' : '')}
                  className={'relative min-h-10 rounded-md text-xs font-mono transition-all border flex items-center justify-center ' + btnClass}
                  suppressHydrationWarning
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>
          {questions.filter((q) => {
            const answered = isQuestionAnswered(q, userAnswers[q.id])
            return questionNavFilter === 'all' ||
              (questionNavFilter === 'incomplete' && !answered) ||
              (questionNavFilter === 'flagged' && !!flaggedQuestions[q.id])
          }).length === 0 && (
            <p className={'rounded-lg px-3 py-4 text-center text-[11px] ' + (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-50 text-slate-500')}>
              {questionNavFilter === 'incomplete' ? 'Semua soal sudah lengkap.' : 'Belum ada soal yang ditandai ragu-ragu.'}
            </p>
          )}
        </div>}
      </div>

      {/* TINJAUAN SINGKAT SEBELUM MENGUMPULKAN UJIAN */}
      {showSubmitReview && (() => {
        const unansweredQuestions = questions.filter((q) =>
          !isQuestionAnswered(q, userAnswers[q.id])
        )
        const flaggedCount = questions.filter((q) => Boolean(flaggedQuestions[q.id])).length
        const answeredCount = questions.length - unansweredQuestions.length
        return (
          <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="submit-review-title">
            <div className={'w-full max-w-md rounded-xl border p-4 shadow-2xl ' + (isDark ? 'border-slate-700 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-900')}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="submit-review-title" className="text-sm font-extrabold">Periksa sebelum mengumpulkan</h2>
                  <p className={'mt-1 text-[11px] ' + (isDark ? 'text-slate-400' : 'text-slate-500')}>Pastikan tidak ada jawaban yang terlewat.</p>
                </div>
                <button type="button" onClick={() => setShowSubmitReview(false)} className={'rounded-md px-2 py-1 text-xs font-bold ' + (isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600')} aria-label="Tutup tinjauan">✕</button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-emerald-500/10 px-2 py-2"><div className="text-lg font-black text-emerald-600">{answeredCount}</div><div className="text-[10px] font-semibold">Dijawab</div></div>
                <div className="rounded-lg bg-rose-500/10 px-2 py-2"><div className="text-lg font-black text-rose-600">{unansweredQuestions.length}</div><div className="text-[10px] font-semibold">Belum lengkap</div></div>
                <div className="rounded-lg bg-amber-500/10 px-2 py-2"><div className="text-lg font-black text-amber-600">{flaggedCount}</div><div className="text-[10px] font-semibold">Ragu-ragu</div></div>
              </div>
              {unansweredQuestions.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-[11px] font-bold">Soal yang belum lengkap — tekan nomor untuk memeriksa:</p>
                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                    {unansweredQuestions.map((q) => {
                      const index = questions.findIndex((item) => item.id === q.id)
                      return <button key={q.id} type="button" onClick={() => { setCurrentIndex(index); setShowSubmitReview(false) }} className="h-7 min-w-7 rounded-md border border-rose-300 bg-rose-50 px-2 text-xs font-bold text-rose-700 hover:bg-rose-100">{index + 1}</button>
                    })}
                  </div>
                </div>
              )}
              {unansweredQuestions.length === 0 && flaggedCount === 0 && <p className="mt-3 text-xs font-semibold text-emerald-700">Semua soal sudah dijawab dan tidak ada yang ditandai ragu-ragu.</p>}
              <p className={'mt-3 text-[11px] leading-relaxed ' + (isDark ? 'text-slate-400' : 'text-slate-500')}>Setelah dikumpulkan, jawaban tidak dapat diubah lagi.</p>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setShowSubmitReview(false)} className={'flex-1 rounded-lg border px-3 py-2.5 text-xs font-bold ' + (isDark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-300 bg-white text-slate-700')}>Kembali periksa</button>
                <button type="button" onClick={() => handleFinishExam(false, true)} disabled={isSubmitting} className="flex-1 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">Kumpulkan ujian</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* 🔒 OVERLAY LAYAR DIPAUSE / DIHENTIKAN SEMENTARA OLEH PENGAWAS */}
      {sessionStatus === 'missing' && (
        <div className="fixed inset-0 z-50 bg-slate-900/95 backdrop-blur-md flex flex-col items-center justify-center text-white p-6 text-center font-sans">
          <div className="text-4xl mb-4">⚠️</div>
          <h2 className="text-2xl font-black">Status sesi belum dapat dipastikan</h2>
          <p className="text-slate-300 text-sm max-w-lg mt-3 leading-relaxed">Jawaban di perangkat tetap dipertahankan. Sistem sedang mencoba memeriksa sesi kembali. Jangan tutup atau muat ulang halaman. Jika status ini tidak berubah, hubungi pengawas ujian.</p>
        </div>
      )}

      

      {proctorChangeNotice && (
        <div role="status" aria-live="polite" className="fixed top-4 left-4 right-4 z-[90] mx-auto max-w-xl rounded-xl border border-sky-300 bg-sky-50 p-3 text-center text-xs font-bold text-sky-950 shadow-xl">
          <div>{proctorChangeNotice}</div>
          <button type="button" onClick={() => setProctorChangeNotice(null)} className="mt-2 rounded-lg border border-sky-300 px-3 py-1.5 text-[11px] font-black hover:bg-sky-100">Mengerti</button>
        </div>
      )}

      {sessionStatus === 'ongoing' && (screenWakeLockSupported || exam?.proctor_enabled) && (
        <div className="fixed bottom-2 left-1/2 z-[60] flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center justify-center gap-2 rounded-full border border-slate-300/80 bg-white/95 px-3 py-1.5 text-[10px] font-bold text-slate-700 shadow-md backdrop-blur-sm" role="status" aria-live="polite">
          {screenWakeLockActive ? (
            <span className="whitespace-nowrap text-emerald-700">☀️ Layar aktif</span>
          ) : screenWakeLockSupported ? (
            <button type="button" onClick={() => wakeLockRequestRef.current?.()} className="whitespace-nowrap text-slate-700 underline decoration-dotted underline-offset-2">☀️ Aktifkan layar</button>
          ) : null}
          {screenWakeLockSupported && exam?.proctor_enabled && <span className="text-slate-300">·</span>}
          {exam?.proctor_enabled && (
            <span className="whitespace-nowrap text-amber-800">⚠️ Pelanggaran {proctorViolationCount}/{exam.proctor_max_violations || 3}</span>
          )}
        </div>
      )}

      {exam?.proctor_enabled && proctorNotice && sessionStatus === 'ongoing' && (
        <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-12 left-1/2 z-[65] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 truncate rounded-full border border-amber-300 bg-amber-50/95 px-3 py-1.5 text-[10px] font-bold text-amber-900 shadow-sm">
          {proctorNotice.toLowerCase().includes('koneksi') || proctorNotice.toLowerCase().includes('antrean')
            ? '⌛ Catatan menunggu koneksi'
            : proctorNotice.includes('Batas pelanggaran')
              ? '⏸ Jeda otomatis aktif'
              : '⚠️ Catatan pengawasan diperbarui'}
        </div>
      )}

            {sessionStatus === 'paused' && (
        <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-md flex flex-col items-center justify-center text-white p-6 text-center font-sans">
          <div className="w-20 h-20 bg-amber-500/20 border-2 border-amber-400 rounded-full flex items-center justify-center text-4xl animate-bounce mb-4">
            ⏸️
          </div>
          <h2 className="text-2xl font-black">{proctorPauseReason ? 'Ujian Dijeda Otomatis' : 'Ujian Dipause oleh Pengawas'}</h2>
          <p className="text-slate-300 text-xs max-w-md mt-2 leading-relaxed">
            {proctorPauseReason || 'Pengawas sedang menghentikan sementara aktivitas ujian Anda.'}
            <br />
            {proctorViolationCount > 0 && <span className="font-bold text-amber-300">Catatan pelanggaran: {proctorViolationCount} kali. </span>}
            <strong>Jawaban Anda telah tersimpan aman.</strong>{' '}
            {proctorPauseUntil
              ? <>Sistem akan melanjutkan ujian otomatis setelah jeda lima menit, sekitar {new Date(proctorPauseUntil).toLocaleTimeString('id-ID')}.</>
              : 'Silakan tunggu hingga pengawas melanjutkan ujian.'}
          </p>
          <div className="mt-6 px-4 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-amber-300 animate-pulse">
            ⏳ Menunggu Pengawas Membuka Kuncian...
          </div>
        </div>
      )}

      {/* MODAL ZOOM GAMBAR: pinch, tombol zoom, dan area geser saat gambar diperbesar */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/95 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => { setZoomedImageUrl(null); setZoomScale(1); pinchStartRef.current = null }}
        >
          <div
            className="relative w-full max-w-5xl h-[92dvh] bg-slate-950 rounded-2xl shadow-2xl overflow-hidden"
            style={{ touchAction: 'none' }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              if (e.touches.length === 1 && zoomScale > 1) {
                panStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, scrollLeft: imageScrollRef.current?.scrollLeft || 0, scrollTop: imageScrollRef.current?.scrollTop || 0 }
              }
              if (e.touches.length === 2) {
                panStartRef.current = null
                const dx = e.touches[0].clientX - e.touches[1].clientX
                const dy = e.touches[0].clientY - e.touches[1].clientY
                pinchStartRef.current = { distance: Math.hypot(dx, dy), scale: zoomScale }
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && pinchStartRef.current) {
                e.preventDefault()
                const dx = e.touches[0].clientX - e.touches[1].clientX
                const dy = e.touches[0].clientY - e.touches[1].clientY
                const distance = Math.hypot(dx, dy)
                const nextScale = pinchStartRef.current.scale * distance / Math.max(1, pinchStartRef.current.distance)
                setZoomScale(Math.min(5, Math.max(1, nextScale)))
              } else if (e.touches.length === 1 && panStartRef.current && zoomScale > 1) {
                e.preventDefault()
                const element = imageScrollRef.current
                if (element) {
                  element.scrollLeft = panStartRef.current.scrollLeft - (e.touches[0].clientX - panStartRef.current.x)
                  element.scrollTop = panStartRef.current.scrollTop - (e.touches[0].clientY - panStartRef.current.y)
                }
              }
            }}
            onTouchEnd={(e) => {
              if (e.touches.length < 2) pinchStartRef.current = null
              if (e.touches.length === 0) panStartRef.current = null
            }}
          >
            <div className="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl bg-slate-800/95 p-1 shadow-lg">
              <button type="button" onClick={() => setZoomScale((scale) => Math.max(1, scale - 0.25))} className="h-9 w-9 rounded-lg text-lg font-black text-white hover:bg-slate-700" aria-label="Perkecil gambar">−</button>
              <span className="min-w-14 text-center text-xs font-bold tabular-nums text-white">{Math.round(zoomScale * 100)}%</span>
              <button type="button" onClick={() => setZoomScale((scale) => Math.min(5, scale + 0.25))} className="h-9 w-9 rounded-lg text-lg font-black text-white hover:bg-slate-700" aria-label="Perbesar gambar">+</button>
              <button type="button" onClick={() => setZoomScale(1)} className="rounded-lg px-2 py-2 text-[10px] font-bold text-sky-300 hover:bg-slate-700">Reset</button>
            </div>
            <button
              type="button"
              onClick={() => { setZoomedImageUrl(null); setZoomScale(1); pinchStartRef.current = null }}
              className="absolute right-3 top-3 z-20 h-9 w-9 rounded-full bg-slate-700 text-white font-bold hover:bg-slate-600"
              title="Tutup Gambar"
            >✕</button>
            <div ref={imageScrollRef} className="absolute inset-0 overflow-auto pt-16 pb-14">
              <div className="flex min-h-full min-w-full items-center justify-center p-3">
                <img
                  src={zoomedImageUrl}
                  alt="Gambar Diperbesar"
                  draggable={false}
                  style={{
                    width: zoomScale > 1 ? `${zoomScale * 100}%` : 'auto',
                    height: 'auto',
                    maxWidth: zoomScale > 1 ? 'none' : '100%',
                    maxHeight: zoomScale > 1 ? 'none' : 'calc(92dvh - 8rem)',
                    objectFit: 'contain',
                    touchAction: 'none',
                  }}
                  className="shrink-0 select-none rounded-xl"
                />
              </div>
            </div>
            <div className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-slate-800/95 px-3 py-1.5 text-center text-[10px] text-white whitespace-nowrap">
              Cubit dua jari atau gunakan + / − · Geser untuk melihat bagian gambar
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default function ExamEnginePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center font-sans">
          <p className="font-semibold text-sm">Memuat ruang ujian CBT...</p>
        </div>
      }
    >
      <ExamEngineContent />
    </Suspense>
  )
}
