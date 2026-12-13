// End-to-end test of Demo Mode against a RUNNING server and database.
// Two guests use plain HTTP, exactly like two separate browsers would.
//
//   1) start the API (npm run dev:server)   2) node server/scripts/demo.test.js
//
// Set API=http://localhost:5000/api to point somewhere else (e.g. your deployed backend).
const API = process.env.API || 'http://localhost:5000/api';
let passed = 0, failed = 0;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data, raw: JSON.stringify(data) };
}
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name} ${extra}`); }
}

(async () => {
  console.log(`Testing ${API}\n`);
  const stamp = Date.now();

  // Real registered user (to check isolation both ways)
  const real = await call('POST', '/auth/register', { body: { name: 'Real User', email: `real${stamp}@test.edu`, password: 'secret123', acceptTerms: true } });
  const realToken = real.data.token;
  const realTask = await call('POST', '/tasks', { token: realToken, body: { title: `REAL-TASK-${stamp}`, location: 'Library', budget: 50 } });
  check('setup: real user can post a real task', realTask.status === 201);

  const a = (await call('POST', '/demo/session')).data;
  const b = (await call('POST', '/demo/session')).data;
  const c = (await call('POST', '/demo/session')).data;
  check('guests get unique identities', a.guest.id !== b.guest.id && a.token !== b.token);

  // 1. Guest A posts
  const post = await call('POST', '/demo/jobs', { token: a.token, body: { item: `Notebook ${stamp}`, pickup: 'Stationery shop', dropoff: 'Block A', description: 'A4 ruled', amount: 30, urgency: 'high' } });
  const jobId = post.data.job && post.data.job._id;
  check('1. Guest A posts a demo job (status pending)', post.status === 201 && post.data.job.status === 'pending');
  check('   no OTP exists when the job is posted', !('otp' in post.data.job) || post.data.job.otp == null);

  // 2. Guest B sees it
  const listB = await call('GET', '/demo/jobs', { token: b.token });
  check("2. Guest B can see Guest A's job", listB.data.jobs.some((j) => j._id === jobId));
  check('   public listing leaks no OTP and no owner id', !/otp|ownerGuestId|partnerGuestId/i.test(JSON.stringify(listB.data.jobs.find((j) => j._id === jobId))));
  const listA = await call('GET', '/demo/jobs', { token: a.token });
  check("   Guest A does not see own job in 'available'", !listA.data.jobs.some((j) => j._id === jobId));

  // owner cannot accept own job
  const selfAccept = await call('PATCH', `/demo/jobs/${jobId}/accept`, { token: a.token });
  check('   owner cannot accept their own job', selfAccept.status === 409);

  // verify-otp before acceptance must not work
  const early = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: b.token, body: { otp: '123456' } });
  check('   cannot verify OTP before acceptance', early.status === 403);

  // 3. + 10. Race: B and C accept at the same moment
  const [accB, accC] = await Promise.all([
    call('PATCH', `/demo/jobs/${jobId}/accept`, { token: b.token }),
    call('PATCH', `/demo/jobs/${jobId}/accept`, { token: c.token }),
  ]);
  const winners = [accB, accC].filter((r) => r.status === 200).length;
  check('3/10. exactly one guest wins a simultaneous accept', winners === 1, `(B:${accB.status} C:${accC.status})`);
  const partner = accB.status === 200 ? b : c;
  const loser = accB.status === 200 ? c : b;
  const accPartner = accB.status === 200 ? accB : accC;

  // 4/5. OTP only for owner
  const mineA = await call('GET', '/demo/jobs/mine', { token: a.token });
  const ownerView = mineA.data.posted.find((j) => j._id === jobId);
  check('4/5. owner sees status accepted and a 6-digit OTP', ownerView.status === 'accepted' && /^\d{6}$/.test(ownerView.otp), JSON.stringify(ownerView));
  const otp = ownerView.otp;

  // 6. partner cannot see OTP
  const mineP = await call('GET', '/demo/jobs/mine', { token: partner.token });
  const partnerView = mineP.data.accepted.find((j) => j._id === jobId);
  check('6. partner response contains no OTP', partnerView && !partnerView.otp && !accPartner.raw.includes(otp) && !mineP.raw.includes(otp));
  check('   partner is told an OTP is required', partnerView.otpRequired === true);
  const asLoser = await call('GET', '/demo/jobs/mine', { token: loser.token });
  check('   the other guest sees nothing of this job', !asLoser.raw.includes(jobId));

  // owner cannot verify; stranger cannot verify
  const ownerVerify = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: a.token, body: { otp } });
  check('   owner cannot complete the job themselves', ownerVerify.status === 403);
  const strangerVerify = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: loser.token, body: { otp } });
  check('   unrelated guest cannot complete the job', strangerVerify.status === 403);

  // 7. wrong OTP
  const wrong = otp === '000000' ? '111111' : '000000';
  const bad = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp: wrong } });
  check('7. wrong OTP is rejected', bad.status === 400);
  const stillActive = (await call('GET', '/demo/jobs/mine', { token: a.token })).data.posted.find((j) => j._id === jobId);
  check('   job stays accepted after a wrong OTP', stillActive.status === 'accepted');

  // lock-out after 5 wrong attempts, then new OTP
  for (let i = 0; i < 4; i++) await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp: wrong } });
  const locked = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp } });
  check('   after 5 wrong attempts even the right OTP is refused', locked.status === 429);
  const newOtp = await call('PATCH', `/demo/jobs/${jobId}/new-otp`, { token: a.token });
  check('   only the owner can issue a new OTP', newOtp.status === 200 && /^\d{6}$/.test(newOtp.data.job.otp));
  const partnerNewOtp = await call('PATCH', `/demo/jobs/${jobId}/new-otp`, { token: partner.token });
  check('   partner cannot issue a new OTP', partnerNewOtp.status === 409);
  const otp2 = newOtp.data.job.otp;

  // 8. correct OTP
  const [ok1, ok2] = await Promise.all([
    call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp: otp2 } }),
    call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp: otp2 } }),
  ]);
  check('8. correct OTP completes the job (double submit completes once)', [ok1, ok2].filter((r) => r.status === 200 && r.data.completed).length === 1, `(${ok1.status}/${ok2.status})`);

  // 9. both dashboards show completed
  const finalA = (await call('GET', '/demo/jobs/mine', { token: a.token })).data.posted.find((j) => j._id === jobId);
  const finalP = (await call('GET', '/demo/jobs/mine', { token: partner.token })).data.accepted.find((j) => j._id === jobId);
  check('9. both dashboards show Completed', finalA.status === 'completed' && finalP.status === 'completed');
  check('   no OTP is shown once completed', !finalA.otp);
  const reuse = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp: otp2 } });
  check('   a completed job cannot be completed again', reuse.status === 409);
  const reaccept = await call('PATCH', `/demo/jobs/${jobId}/accept`, { token: loser.token });
  check('10. a completed/accepted job cannot be accepted again', reaccept.status === 409);

  // 11/12. isolation
  const demoAll = await call('GET', '/demo/jobs', { token: loser.token });
  check('11. guests cannot see real users’ tasks', !demoAll.raw.includes(`REAL-TASK-${stamp}`));
  const realList = await call('GET', '/tasks', { token: realToken });
  check('12. registered users cannot see demo jobs', !realList.raw.includes(`Notebook ${stamp}`));
  const guestOnReal = await call('GET', '/tasks', { token: a.token });
  check('   a guest token is rejected by real-user routes', guestOnReal.status === 401);
  const realOnDemo = await call('GET', '/demo/jobs', { token: realToken });
  check('   a real-user token is rejected by demo routes', realOnDemo.status === 401);
  const noToken = await call('GET', '/demo/jobs');
  check('   demo routes need a guest session', noToken.status === 401);

  // 13. persistence: data comes from the database on every request
  const again = await call('GET', '/demo/jobs/mine', { token: a.token });
  check('13. state survives a fresh request (read from MongoDB)', again.data.posted.some((j) => j._id === jobId && j.status === 'completed'));

  // validation
  const badJob = await call('POST', '/demo/jobs', { token: a.token, body: { item: '', pickup: 'x', dropoff: 'y', amount: -5 } });
  check('   invalid job is rejected', badJob.status === 400);
  const badOtpFmt = await call('POST', `/demo/jobs/${jobId}/verify-otp`, { token: partner.token, body: { otp: 'abc' } });
  check('   malformed OTP is rejected', badOtpFmt.status === 400);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
