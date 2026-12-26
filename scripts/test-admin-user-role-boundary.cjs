const fs = require('node:fs')
const assert = require('node:assert/strict')

const ui = fs.readFileSync('app/admin/users/page.tsx', 'utf8')
const api = fs.readFileSync('app/api/admin/users/route.ts', 'utf8')

const postStart = api.indexOf('export async function POST')
const deleteStart = api.indexOf('// DELETE:')
const putStart = api.indexOf('export async function PUT')

assert.notEqual(postStart, -1, 'Admin account creation POST route must exist')
assert.notEqual(deleteStart, -1, 'DELETE route boundary must exist')
assert.notEqual(putStart, -1, 'User update PUT route must exist')

const post = api.slice(postStart, deleteStart)
const put = api.slice(putStart)

// Role remains available only on the trusted admin account-creation route.
assert.match(post, /authorizeMutation\(req\)/, 'POST must require trusted-admin authorization')
assert.match(post, /const role = body\.role/, 'Admin creation must retain its explicit role input')
assert.match(post, /role !== 'student'.*role !== 'admin'.*role !== 'teacher'/s, 'POST must validate the supported roles')

// Ordinary edit UI and API must not expose or mutate role.
assert.doesNotMatch(ui, /editRole/, 'Edit modal must not keep an editable role state')
assert.match(ui, /userRole/, 'Trusted admin create form must retain role selection')
assert.match(ui, /role: userRole/, 'Trusted admin create request must still send its selected role')
assert.match(ui, /filterRole/, 'User list role filtering must remain available')
assert.doesNotMatch(put, /body\.role/, 'PUT must ignore role supplied by the browser')
assert.doesNotMatch(put, /\brole\s*:/, 'PUT must not write a role column')

console.log('Batch 24 role-boundary contract: PASS (admin create role retained; edit role removed)')
