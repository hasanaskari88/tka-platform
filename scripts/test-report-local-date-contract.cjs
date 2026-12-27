const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

const page = readFileSync('app/admin/raport/page.tsx', 'utf8')
assert.match(page, /issueDate:formatLocalDateInputValue\(new Date\(\)\)/)
assert.match(page, /settings\.issueDate\|\|formatLocalDateInputValue\(new Date\(\)\)/)
assert.doesNotMatch(page, /issueDate:new Date\(\)\.toISOString\(\)\.slice\(0,10\)/)
assert.doesNotMatch(page, /settings\.issueDate\|\|new Date\(\)\.toISOString\(\)\.slice\(0,10\)/)

console.log('Report local-date source contract: PASS')
