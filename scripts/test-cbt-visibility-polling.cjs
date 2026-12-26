const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '../app/exam/[id]/page.tsx'), 'utf8')
const statusStart = source.indexOf('// Polling status dan konfigurasi dihentikan')
const proctorStart = source.indexOf('// Ambil konfigurasi pengawasan langsung', statusStart)
const proctorEnd = source.indexOf('// Polling konfigurasi tunggal di atas', proctorStart)

assert.notEqual(statusStart, -1, 'status polling block must exist')
assert.notEqual(proctorStart, -1, 'proctor polling block must exist')
assert.notEqual(proctorEnd, -1, 'proctor polling block must have a stable end marker')

const statusBlock = source.slice(statusStart, proctorStart)
const proctorBlock = source.slice(proctorStart, proctorEnd)

for (const [pattern, message] of [
  [/document\.visibilityState !== 'visible'/, 'status polling must not query while hidden'],
  [/document\.addEventListener\('visibilitychange', handleVisibilityChange\)/, 'status polling must react to visibility changes'],
  [/document\.removeEventListener\('visibilitychange', handleVisibilityChange\)/, 'status polling must clean up its listener'],
  [/if \(inFlight\)\s*\{\s*refreshWhenIdle = true/, 'status polling must refresh once after an in-flight request when tab becomes visible'],
  [/\.abortSignal\(controller\.signal\)/, 'status query must retain its abort timeout'],
  [/Math\.min\(retryDelayMs \* 2, 120000\)/, 'status query must retain bounded retry backoff'],
  [/sessionCompletedRef\.current = true/, 'completed-session handling must remain intact'],
  [/if \(cancelled \|\| sessionCompletedRef\.current \|\| inFlight \|\| document\.visibilityState !== 'visible'\) return/, 'completed sessions must not start another status request'],
]) assert.match(statusBlock, pattern, message)
assert.match(statusBlock, /refreshWhenIdle = false\s*if \(timer !== null\)/, 'status polling must clear stale refresh requests before starting a visible refresh')
assert.match(statusBlock, /const handleVisibilityChange = \(\) => \{\s*if \(cancelled \|\| sessionCompletedRef\.current\) return/, 'completed sessions must ignore later visibility events')

for (const [pattern, message] of [
  [/document\.visibilityState !== 'visible'/, 'proctor config must not query while hidden'],
  [/document\.addEventListener\('visibilitychange', handleVisibilityChange\)/, 'proctor config must react to visibility changes'],
  [/document\.removeEventListener\('visibilitychange', handleVisibilityChange\)/, 'proctor config must clean up its listener'],
  [/window\.setInterval\(\(\) => \{ void checkProctorConfig\(\) \}, 60000\)/, 'proctor config interval must remain 60 seconds while visible'],
  [/proctor_settings_version/, 'proctor settings version reconciliation must remain intact'],
]) assert.match(proctorBlock, pattern, message)
assert.match(proctorBlock, /else \{\s*refreshWhenIdle = false\s*void checkProctorConfig\(\)/, 'proctor polling must clear stale refresh requests before a visible refresh')

// Guard the unrelated student-data write cadence: this batch must not alter autosave.
assert.match(source, /\}, 800\)/, 'answer autosave debounce must remain 800ms')
assert.match(source, /\}, 700\)/, 'student note debounce must remain 700ms')
assert.match(source, /setTimeout\(\(\) => controller\.abort\(\), 15000\)/, 'answer save timeout must remain 15 seconds')

console.log('CBT visibility polling regression checks passed.')
