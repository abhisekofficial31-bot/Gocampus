// Nearby Peers: partner availability, GPS heartbeat, nearby counts for students, and the admin tools.
const router = require('express').Router();
const User = require('../models/User');
const Task = require('../models/Task');
const PeerAvailability = require('../models/PeerAvailability');
const AvailabilityHistory = require('../models/AvailabilityHistory');
const AdminAuditLog = require('../models/AdminAuditLog');
const { protect, isAdmin } = require('../middleware/auth');
const { isPremium, active: premiumActive } = require('../utils/premium');
const { ratingsFor } = require('../utils/stats');
const P = require('../utils/peers');

router.use(protect);
const bad = (res, message, status = 400, code) => res.status(status).json({ message, ...(code ? { code } : {}) });
const point = (b) => ({ lat: Number(b.lat), lng: Number(b.lng), accuracy: b.accuracy == null ? 0 : Number(b.accuracy) });
const mine = async (id) => P.ensure(id);

const view = (d) => ({
  online: d.online, status: d.status, suspended: d.suspended, suspendedReason: d.suspended ? d.suspendedReason : '',
  lastSeen: d.lastSeen || null, onlineSince: d.onlineSince || null,
});

// ---------- partner: my switch ----------
router.get('/me', async (req, res, next) => {
  try {
    const u = await User.findById(req.user._id).select('upiId premiumUntil locationPermission').lean();
    const d = await PeerAvailability.findOne({ user: req.user._id });
    if (d) await P.refresh(req.user._id);
    const now = d ? await PeerAvailability.findOne({ user: req.user._id }).lean() : null;
    res.json({
      eligible: premiumActive(u) && !!u.upiId, needs: { premium: !premiumActive(u), upi: !u.upiId },
      permission: u.locationPermission, heartbeatSeconds: Math.round(P.HEARTBEAT_MS / 1000),
      ...(now ? view(now) : { online: false, status: 'OFFLINE', suspended: false, suspendedReason: '' }),
    });
  } catch (e) { next(e); }
});

// the phone tells us whether the person allowed location (never the position itself)
router.post('/permission', async (req, res, next) => {
  try {
    const state = req.body.state;
    if (!['granted', 'denied'].includes(state)) return bad(res, 'State must be granted or denied');
    await User.updateOne({ _id: req.user._id }, { $set: { locationPermission: state, locationPermissionAt: new Date() } });
    if (state === 'denied') {
      const d = await PeerAvailability.findOne({ user: req.user._id });
      if (d?.online) { await PeerAvailability.updateOne({ _id: d._id }, { $set: { online: false } }); await P.refresh(req.user._id); }
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/availability', async (req, res, next) => {
  try {
    const goOnline = req.body.online === true;
    if (typeof req.body.online !== 'boolean') return bad(res, 'online must be true or false');
    const d = await mine(req.user._id);
    if (d.suspended) return bad(res, 'Your delivery access is paused by an admin.', 403, 'suspended');
    // flipping the switch again and again is not allowed
    const flips = await AvailabilityHistory.countDocuments({ user: req.user._id, at: { $gt: new Date(Date.now() - 3600000) } });
    if (flips >= 40) return bad(res, 'You changed your availability too many times. Try again later.', 429);
    if (!goOnline) {
      await PeerAvailability.updateOne({ _id: d._id }, { $set: { online: false } });
      return res.json(view(await P.refresh(req.user._id) || d));
    }
    const u = await User.findById(req.user._id).select('upiId premiumUntil').lean();
    if (!premiumActive(u)) return bad(res, 'Going online needs Gigs Premium', 402, 'premium');
    if (!u.upiId) return bad(res, 'Add your UPI ID in your profile first', 403, 'upi');
    const { lat, lng, accuracy } = point(req.body);
    if (!P.validPoint(lat, lng)) return bad(res, 'Allow location so nearby students can find you.', 422, 'location');
    if (accuracy > P.MAX_ACCURACY) return bad(res, 'Your GPS is not accurate enough yet. Step outside and try again.', 422, 'accuracy');
    const now = new Date();
    await PeerAvailability.updateOne({ _id: d._id }, { $set: {
      online: true, onlineSince: d.onlineSince || now, lastSeen: now, locAt: now, accuracy, loc: { type: 'Point', coordinates: [lng, lat] },
    } });
    await User.updateOne({ _id: req.user._id }, { $set: { locationPermission: 'granted', locationPermissionAt: now } });
    res.json(view(await P.refresh(req.user._id)));
  } catch (e) { next(e); }
});

// heartbeat and new position, every 20 to 30 seconds while online
router.post('/location', async (req, res, next) => {
  try {
    const d = await PeerAvailability.findOne({ user: req.user._id });
    if (!d || !d.online || d.suspended) return bad(res, 'You are not online', 409, 'offline');
    const { lat, lng, accuracy } = point(req.body);
    if (!P.validPoint(lat, lng)) return bad(res, 'That position is not valid', 422);
    const now = new Date();
    if (d.lastSeen && now - new Date(d.lastSeen) < P.MIN_UPDATE_MS) return bad(res, 'Updates are coming too fast', 429);
    if (accuracy > P.MAX_ACCURACY) { await PeerAvailability.updateOne({ _id: d._id }, { $set: { lastSeen: now } }); return bad(res, 'GPS is not accurate enough', 422, 'accuracy'); }
    // a jump that no person could make is fake GPS: keep the old position and count it
    if (d.loc?.coordinates?.length === 2 && d.locAt) {
      const secs = Math.max((now - new Date(d.locAt)) / 1000, 1);
      const metres = P.distance(d.loc.coordinates[1], d.loc.coordinates[0], lat, lng);
      if (metres / secs > P.maxSpeed && metres > 300) {
        const flags = (d.gpsFlags || 0) + 1;
        await PeerAvailability.updateOne({ _id: d._id }, { $set: { gpsFlags: flags, flagged: flags >= 3 || d.flagged, lastSeen: now } });
        return bad(res, 'That position jumped too far. Ignored.', 422, 'jump');
      }
    }
    await PeerAvailability.updateOne({ _id: d._id }, { $set: { lastSeen: now, locAt: now, accuracy, loc: { type: 'Point', coordinates: [lng, lat] } } });
    res.json(view(await P.refresh(req.user._id)));
  } catch (e) { next(e); }
});

// ---------- students: only counts and approximate distances ----------
async function around(me, lat, lng) {
  await P.sweep();
  const since = new Date(Date.now() - P.HEARTBEAT_MS), locSince = new Date(Date.now() - P.LOCATION_MAX_AGE_MS);
  const rows = await PeerAvailability.find({ status: 'AVAILABLE', user: { $ne: me._id }, lastSeen: { $gt: since }, locAt: { $gt: locSince } }).select('user loc').lean();
  const found = [];
  for (const r of rows) {
    if (r.loc?.coordinates?.length !== 2) continue;
    const m = P.distance(lat, lng, r.loc.coordinates[1], r.loc.coordinates[0]);
    if (m <= P.RADII[P.RADII.length - 1]) found.push({ user: r.user, m });
  }
  // people who blocked each other never see one another
  const hidden = new Set((me.blocked || []).map(String));
  const blockers = found.length ? await User.find({ _id: { $in: found.map((f) => f.user) }, blocked: me._id }).select('_id').lean() : [];
  for (const b of blockers) hidden.add(String(b._id));
  return found.filter((f) => !hidden.has(String(f.user))).sort((a, b) => a.m - b.m);
}
const near = (m) => (m <= 500 ? 'within 500 m' : m <= 1000 ? 'within 1 km' : m <= 3000 ? 'within 3 km' : 'within 5 km');
const rounded = (m) => (m < 1000 ? `${Math.max(100, Math.round(m / 100) * 100)} m` : `${(Math.round(m / 100) / 10).toFixed(1)} km`);

router.get('/nearby', async (req, res, next) => {
  try {
    const { lat, lng } = point(req.query);
    if (!P.validPoint(lat, lng)) return bad(res, 'We need your location to show helpers near you.', 422, 'location');
    const me = await User.findById(req.user._id).select('blocked').lean();
    const list = await around(me, lat, lng);
    const counts = Object.fromEntries(P.RADII.map((r) => [`m${r}`, list.filter((f) => f.m <= r).length]));
    const top = list.slice(0, 30);
    const ids = top.map((f) => String(f.user));
    const [users, rating] = await Promise.all([
      ids.length ? User.find({ _id: { $in: ids } }).select('name college premiumUntil upiId').lean() : [],
      ratingsFor(ids),
    ]);
    const byId = new Map(users.map((u) => [String(u._id), u]));
    res.json({
      total: list.length, counts,
      peers: top.map((f) => {
        const u = byId.get(String(f.user));
        return { id: f.user, name: u?.name || 'Student', college: u?.college || '', verified: premiumActive(u) && !!u?.upiId, distance: rounded(f.m), band: near(f.m), status: 'AVAILABLE', rating: rating(f.user) };
      }),
    });
  } catch (e) { next(e); }
});

// ---------- admin ----------
const admin = (req, res, next) => (isAdmin(req.user) ? next() : bad(res, 'Admins only', 403));
const audit = (req, action, target = null, reason = '') => AdminAuditLog.create({ admin: req.user._id, adminEmail: req.user.email, action, target, reason: String(reason).slice(0, 200), ip: req.ip });
const cleanReason = (b) => (typeof b.reason === 'string' ? b.reason.trim().slice(0, 200) : '');

async function partnerIds() {
  const docs = await PeerAvailability.find({}).select('user').lean();
  const prem = await User.find({ premiumUntil: { $gt: new Date() } }).select('_id').lean();
  return [...new Set([...docs.map((d) => String(d.user)), ...prem.map((u) => String(u._id))])];
}

router.get('/admin/stats', admin, async (req, res, next) => {
  try {
    await P.sweep();
    const [students, ids, docs, granted, denied] = await Promise.all([
      User.countDocuments({}), partnerIds(), PeerAvailability.find({}).select('status').lean(),
      User.countDocuments({ locationPermission: 'granted' }), User.countDocuments({ locationPermission: 'denied' }),
    ]);
    const n = (s) => docs.filter((d) => d.status === s).length;
    const online = n('AVAILABLE'), busy = n('BUSY'), suspended = n('SUSPENDED');
    res.json({
      students, partners: ids.length, online, busy, suspended, offline: ids.length - online - busy - suspended,
      active: online + busy, locationGranted: granted, locationDenied: denied, locationNotGranted: students - granted,
    });
  } catch (e) { next(e); }
});

router.get('/admin/list', admin, async (req, res, next) => {
  try {
    await P.sweep();
    const q = req.query;
    const ids = await partnerIds();
    const docs = await PeerAvailability.find({ user: { $in: ids } }).lean();
    const have = new Set(docs.map((d) => String(d.user)));
    const users = await User.find({ _id: { $in: ids } }).select('name email college locationPermission locationPermissionAt updatedAt').lean();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const blank = { online: false, status: 'OFFLINE', suspended: false };
    let rows = ids.map((id) => ({ ...(docs.find((d) => String(d.user) === id) || { ...blank, user: id }), registeredOnly: !have.has(id) }));
    const now = Date.now();
    const status = typeof q.status === 'string' ? q.status.toUpperCase() : '';
    if (['AVAILABLE', 'BUSY', 'OFFLINE', 'SUSPENDED'].includes(status)) rows = rows.filter((r) => r.status === status);
    const college = typeof q.college === 'string' ? q.college.trim().toLowerCase() : '';
    if (college) rows = rows.filter((r) => (byId.get(String(r.user))?.college || '').toLowerCase().includes(college));
    const search = typeof q.q === 'string' ? q.q.trim().toLowerCase() : '';
    if (search) rows = rows.filter((r) => { const u = byId.get(String(r.user)); return `${u?.name} ${u?.email}`.toLowerCase().includes(search); });
    const minOnline = Number(q.onlineMinutes);
    if (minOnline > 0) rows = rows.filter((r) => r.onlineSince && (now - new Date(r.onlineSince)) / 60000 >= minOnline);
    const staleMin = Number(q.staleMinutes);
    if (staleMin > 0) rows = rows.filter((r) => r.lastSeen && (now - new Date(r.lastSeen)) / 60000 >= staleMin);
    const ref = { lat: Number(q.refLat), lng: Number(q.refLng) };
    const hasRef = P.validPoint(ref.lat, ref.lng);
    rows.sort((a, b) => (new Date(b.lastSeen || 0)) - (new Date(a.lastSeen || 0)));
    res.json({
      total: rows.length,
      partners: rows.slice(0, 200).map((r) => {
        const u = byId.get(String(r.user)) || {};
        const hasLoc = r.loc?.coordinates?.length === 2;
        return {
          id: r.user, name: u.name || 'Deleted user', email: u.email || '', college: u.college || '',
          registered: true, status: r.status, online: !!r.online, flagged: !!r.flagged, gpsFlags: r.gpsFlags || 0,
          lastActive: r.lastSeen || null, lastLocationAt: r.locAt || null, onlineSince: r.onlineSince || null,
          permission: u.locationPermission || 'unknown', trackingOn: !!(r.online && hasLoc),
          // only a rough distance from the chosen reference point, never the position
          distanceKm: hasRef && hasLoc ? Math.round(P.distance(ref.lat, ref.lng, r.loc.coordinates[1], r.loc.coordinates[0]) / 100) / 10 : null,
        };
      }),
    });
  } catch (e) { next(e); }
});

router.get('/admin/partner/:id', admin, async (req, res, next) => {
  try {
    const u = await User.findById(req.params.id).select('name email college phone locationPermission locationPermissionAt').lean();
    if (!u) return bad(res, 'No such user', 404);
    const [d, history, tasks] = await Promise.all([
      PeerAvailability.findOne({ user: u._id }).lean(),
      AvailabilityHistory.find({ user: u._id }).sort({ at: -1 }).limit(40).lean(),
      Task.find({ acceptedBy: u._id }).sort({ createdAt: -1 }).limit(20).select('title location budget status completedAt').lean(),
    ]);
    await audit(req, 'view_partner', u._id);
    res.json({
      user: { id: u._id, name: u.name, email: u.email, college: u.college, permission: u.locationPermission, permissionAt: u.locationPermissionAt },
      availability: d ? { status: d.status, online: d.online, suspended: d.suspended, suspendedReason: d.suspendedReason, flagged: d.flagged, flagNote: d.flagNote, gpsFlags: d.gpsFlags, lastSeen: d.lastSeen, locAt: d.locAt, accuracy: d.accuracy } : null,
      history: history.map((h) => ({ status: h.status, reason: h.reason, at: h.at })),
      deliveries: tasks, active: tasks.filter((t) => t.status === 'accepted'),
    });
  } catch (e) { next(e); }
});

// the exact position, only with a written reason, and always logged
router.post('/admin/partner/:id/precise', admin, async (req, res, next) => {
  try {
    const reason = cleanReason(req.body);
    if (reason.length < 5) return bad(res, 'Write why you need the exact position (at least 5 characters).');
    const d = await PeerAvailability.findOne({ user: req.params.id }).lean();
    await audit(req, 'view_precise_location', req.params.id, reason);
    if (!d?.loc?.coordinates?.length) return res.json({ available: false });
    res.json({ available: true, lat: d.loc.coordinates[1], lng: d.loc.coordinates[0], at: d.locAt });
  } catch (e) { next(e); }
});

const change = (fn, action) => async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('_id').lean();
    if (!user) return bad(res, 'No such user', 404);
    const reason = cleanReason(req.body);
    if (['suspend', 'flag_gps'].includes(action) && reason.length < 3) return bad(res, 'Write a short reason.');
    const d = await P.ensure(user._id);
    await PeerAvailability.updateOne({ _id: d._id }, { $set: fn(reason) });
    await audit(req, action, user._id, reason);
    const out = await P.refresh(user._id);
    res.json({ status: out.status, flagged: out.flagged, suspended: out.suspended });
  } catch (e) { next(e); }
};
router.post('/admin/partner/:id/suspend', admin, change((reason) => ({ suspended: true, suspendedReason: reason, online: false }), 'suspend'));
router.post('/admin/partner/:id/reactivate', admin, change(() => ({ suspended: false, suspendedReason: '' }), 'reactivate'));
router.post('/admin/partner/:id/flag', admin, change((reason) => ({ flagged: true, flagNote: reason }), 'flag_gps'));
router.post('/admin/partner/:id/unflag', admin, change(() => ({ flagged: false, flagNote: '', gpsFlags: 0 }), 'unflag_gps'));

// live map for admins: exact positions of partners who are online or on a delivery. Looking is logged (once per 5 minutes, not on every refresh).
router.get('/admin/map', admin, async (req, res, next) => {
  try {
    await P.sweep();
    const recent = await AdminAuditLog.findOne({ admin: req.user._id, action: 'view_live_map', at: { $gt: new Date(Date.now() - 300000) } }).select('_id').lean();
    if (!recent) await audit(req, 'view_live_map');
    const rows = await PeerAvailability.find({ status: { $in: ['AVAILABLE', 'BUSY'] } }).select('user status loc locAt').lean();
    const live = rows.filter((r) => r.loc?.coordinates?.length === 2);
    const users = live.length ? await User.find({ _id: { $in: live.map((r) => r.user) } }).select('name').lean() : [];
    const name = new Map(users.map((u) => [String(u._id), u.name]));
    res.json({ points: live.map((r) => ({ id: r.user, name: name.get(String(r.user)) || 'Student', status: r.status, lat: r.loc.coordinates[1], lng: r.loc.coordinates[0], at: r.locAt })) });
  } catch (e) { next(e); }
});

router.get('/admin/audit', admin, async (req, res, next) => {
  try {
    const rows = await AdminAuditLog.find({}).sort({ at: -1 }).limit(60).lean();
    res.json({ logs: rows.map((r) => ({ id: r._id, admin: r.adminEmail, action: r.action, target: r.target, reason: r.reason, at: r.at })) });
  } catch (e) { next(e); }
});

module.exports = router;
