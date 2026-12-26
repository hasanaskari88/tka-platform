const fs = require('node:fs')
const assert = require('node:assert/strict')

const selfRoute = fs.readFileSync('app/api/profile/password/route.ts', 'utf8')
const adminRoute = fs.readFileSync('app/api/admin/users/route.ts', 'utf8')
const profilePage = fs.readFileSync('app/profile/page.tsx', 'utf8')
const syncModule = fs.readFileSync('lib/server/password-sync.ts', 'utf8')

const selfAuthLookup = selfRoute.indexOf('supabase.auth.getUser()')
const selfSyncCall = selfRoute.indexOf('syncPasswordAndCredential({')
const selfAuthAdapter = selfRoute.indexOf('supabase.auth.updateUser({ password: nextPassword })')
const selfProfileAdapter = selfRoute.indexOf('.update({ plain_password: nextPassword })')

assert.notEqual(selfAuthLookup, -1, 'Self-service route must verify the signed-in user')
assert.notEqual(selfSyncCall, -1, 'Self-service route must use the shared password sync orchestration')
assert.notEqual(selfAuthAdapter, -1, 'Self-service route must pass the session Auth password updater')
assert.notEqual(selfProfileAdapter, -1, 'Self-service route must pass the student-card credential updater')
assert.ok(selfAuthLookup < selfSyncCall, 'Session identity must be verified before password mutation')
assert.ok(selfAuthAdapter < selfProfileAdapter, 'Auth updater must be wired before profile updater')
assert.doesNotMatch(selfRoute, /body\.userId|body\.id/, 'Self-service route must not accept a target user ID')
assert.match(selfRoute, /rejectCrossOriginMutation/, 'Self-service route must validate request origin')
assert.match(selfRoute, /partial:\s*true/, 'Partial credential sync failure must be reported explicitly')
assert.doesNotMatch(selfRoute, /console\.(?:log|error)\(\s*(?:password|newPassword)/i, 'Password values must never be logged')

const selfProfileLookup = selfRoute.indexOf(".select('id')")
assert.ok(selfProfileLookup < selfSyncCall, 'Profile existence must be checked before Auth mutation')
assert.match(selfRoute, /password\.length < 6/, 'Self-service password must retain the six-character minimum')
assert.match(selfRoute, /createServiceRoleClient/, 'Student-card credential writes must use a server-side service-role client')

assert.match(syncModule, /await updateAuthPassword\(password\)/, 'Shared orchestration must update Auth first')
assert.match(syncModule, /await updateProfilePassword\(password\)/, 'Shared orchestration must update the profile after Auth')
assert.ok(
  syncModule.indexOf('await updateAuthPassword(password)') < syncModule.indexOf('await updateProfilePassword(password)'),
  'Auth mutation must precede student-card credential mutation'
)
assert.match(syncModule, /stage: 'auth_failed'/, 'Auth failures must be distinguishable')
assert.match(syncModule, /stage: 'profile_partial'/, 'Profile failures must be distinguishable as partial')
assert.match(syncModule, /catch \(error\)/g, 'Thrown Auth and database errors must be caught by stage')

const adminAuthAdapter = adminRoute.indexOf('auth.admin.updateUserById(userId')
const adminProfileAdapter = adminRoute.indexOf('.update(updates)')
const adminSyncCall = adminRoute.indexOf('syncPasswordAndCredential({')
const adminProfileCallback = adminRoute.indexOf('updateProfilePassword: async () =>')
assert.notEqual(adminSyncCall, -1, 'Admin password changes must use shared password sync orchestration')
assert.notEqual(adminAuthAdapter, -1, 'Admin route must retain Auth password update')
assert.notEqual(adminProfileAdapter, -1, 'Admin route must retain student-card credential update')
assert.ok(adminSyncCall < adminAuthAdapter, 'Admin Auth updater must be passed into the shared orchestration')
assert.ok(adminAuthAdapter < adminProfileCallback, 'Admin Auth callback must be declared before the profile callback')
assert.match(adminRoute, /if \(newPassword\) updates\.plain_password = normalizedPassword/, 'Admin profile update must include plain_password when password changes')
assert.match(adminRoute, /partial:\s*true/, 'Admin route must report partial sync failure')
assert.match(adminRoute, /authorizeMutation\(req\)/, 'Admin route must retain trusted-admin authorization')
assert.match(adminRoute, /const role = body\.role/, 'Admin account creation must retain role selection')
assert.doesNotMatch(adminRoute.slice(adminRoute.indexOf('export async function PUT')), /body\.role/, 'Admin edit PUT must not accept role changes')

assert.match(profilePage, /fetch\('\/api\/profile\/password'/, 'Profile form must use the session-bound password endpoint')
assert.doesNotMatch(profilePage, /supabase\.auth\.updateUser/, 'Profile form must not bypass server-side credential sync')

console.log('Batch 25 password synchronization route contract: PASS')
