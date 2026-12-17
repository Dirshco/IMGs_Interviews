// IMG Interview Prep — full backend (BrainTrain-style): accounts, Postgres DB (Neon free)
// with SQLite fallback for local dev,
// free + paid tiers, Stripe subscriptions, tier-gated AI proxy, aggregate analytics.
// Node 22+. Production: DATABASE_URL=postgres://... (Neon) via `pg`. Local dev: no
// DATABASE_URL -> built-in node:sqlite file. Secrets ONLY via env vars.
//
// Env: PORT, DATABASE_URL (Neon Postgres; preferred), DATABASE_FILE (SQLite fallback),
// ANTHROPIC_API_KEY, ANTHROPIC_MODEL,
// ANTHROPIC_BASE_URL, ALLOWED_ORIGIN=https://dirshco.github.io,
// STRIPE_SECRET_KEY, STRIPE_PRICE_STARTER, STRIPE_PRICE_PREMIUM,
// STRIPE_WEBHOOK_SECRET, PUBLIC_APP_URL=https://dirshco.github.io/IMGs_Interviews/
// Tiers (daily AI analyses): guest 2 (per IP), free account 5, starter 30, premium 150.
// Proposed pricing for Nadir's approval (NOT created in Stripe): Starter $9.99/mo, Premium $19.99/mo.
const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 8787;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001';
const ANTHROPIC_BASE = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');
const ORIGINS = (process.env.ALLOWED_ORIGIN || 'https://dirshco.github.io').split(',').map(s => s.trim());
const APP_URL = process.env.PUBLIC_APP_URL || 'https://dirshco.github.io/IMGs_Interviews/';
const LIMITS = { guest: 2, free: 5, starter: 30, premium: 150 };
const PRICES = { starter: process.env.STRIPE_PRICE_STARTER, premium: process.env.STRIPE_PRICE_PREMIUM };

// ---- Database layer: Postgres (Neon) when DATABASE_URL set, else SQLite ----
const USE_PG = !!process.env.DATABASE_URL;
let pgPool = null, sqliteDb = null;
if (USE_PG) {
  const { Pool } = require('pg');
  pgPool = new Pool({ connectionString: process.env.DATABASE_URL,
    ssl: /sslmode=require|neon\.tech/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
    max: 5 });
} else {
  const { DatabaseSync } = require('node:sqlite');
  sqliteDb = new DatabaseSync(process.env.DATABASE_FILE || __dirname + '/imgprep.db');
}
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free', stripe_customer_id TEXT, stripe_subscription_id TEXT,
  plan_expires_at BIGINT, created_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS user_data(user_id INTEGER PRIMARY KEY, progress_json TEXT, history_json TEXT, updated_at BIGINT);
CREATE TABLE IF NOT EXISTS ai_usage(day TEXT NOT NULL, subject TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,subject));
CREATE TABLE IF NOT EXISTS counters(day TEXT NOT NULL, event TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,event));
CREATE TABLE IF NOT EXISTS teams(id SERIAL PRIMARY KEY, name TEXT NOT NULL, code TEXT UNIQUE NOT NULL, owner_id INTEGER NOT NULL, created_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS team_members(team_id INTEGER NOT NULL, user_id INTEGER NOT NULL, role TEXT NOT NULL DEFAULT 'member',
  share_progress INTEGER NOT NULL DEFAULT 1, joined_at BIGINT NOT NULL, PRIMARY KEY(team_id,user_id));
CREATE TABLE IF NOT EXISTS team_feedback(id SERIAL PRIMARY KEY, team_id INTEGER NOT NULL, from_user INTEGER NOT NULL,
  to_user INTEGER, question TEXT, answer TEXT, feedback TEXT NOT NULL, created_at BIGINT NOT NULL);
`;
async function initDb() {
  const schema = USE_PG ? SCHEMA : SCHEMA.replace(/SERIAL/g, 'INTEGER');
  if (USE_PG) await pgPool.query(schema); else sqliteDb.exec(schema);
}
// q(): run SQL with ? placeholders on either engine; returns array of rows.
async function q(sql, params = []) {
  if (USE_PG) {
    let i = 0;
    const text = sql.replace(/\?/g, () => '$' + (++i));
    const r = await pgPool.query(text, params);
    return r.rows;
  }
  const stmt = sqliteDb.prepare(sql);
  return /^\s*(select|insert)/i.test(sql) && /returning/i.test(sql) || /^\s*select/i.test(sql)
    ? stmt.all(...params) : (stmt.run(...params), []);
}
const one = async (sql, params) => (await q(sql, params))[0] || null;

const today = () => new Date().toISOString().slice(0, 10);
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const hashPass = p => { const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex'); };
const checkPass = (p, stored) => { const [salt, h] = String(stored).split(':');
  return !!h && crypto.timingSafeEqual(Buffer.from(crypto.scryptSync(p, salt, 64).toString('hex')), Buffer.from(h)); };

function cors(req, res) {
  const origin = req.headers.origin || '';
  res.setHeader('Access-Control-Allow-Origin', ORIGINS.includes('*') ? '*' : (ORIGINS.includes(origin) ? origin : ORIGINS[0]));
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
}
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise((resolve, reject) => { let b = '';
  req.on('data', c => { b += c; if (b.length > 1000000) reject(new Error('too large')); });
  req.on('end', () => resolve(b)); req.on('error', reject); });
const parse = async req => { try { return JSON.parse(await readBody(req) || '{}'); } catch (e) { return {}; } };

async function currentUser(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const row = await one(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?`, [sha(m[1]), Date.now()]);
  if (!row) return null;
  if (row.plan !== 'free' && row.plan_expires_at && row.plan_expires_at < Date.now()) row.plan = 'free';
  return row;
}
const publicUser = u => ({ id: u.id, email: u.email, plan: u.plan, dailyLimit: LIMITS[u.plan] || LIMITS.free });
async function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await q('INSERT INTO sessions VALUES(?,?,?)', [sha(token), userId, Date.now() + 30 * 24 * 3600 * 1000]);
  return token;
}
async function takeQuota(subject, limit) {
  const d = today();
  const row = await one('SELECT count FROM ai_usage WHERE day=? AND subject=?', [d, subject]);
  const count = row ? row.count : 0;
  if (count >= limit) return { ok: false, remaining: 0 };
  await q(`INSERT INTO ai_usage VALUES(?,?,1) ON CONFLICT(day,subject) DO UPDATE SET count=ai_usage.count+1`, [d, subject]);
  return { ok: true, remaining: limit - count - 1 };
}
async function refund(subject) { await q('UPDATE ai_usage SET count=CASE WHEN count>0 THEN count-1 ELSE 0 END WHERE day=? AND subject=?', [today(), subject]); }

async function stripe(path, params) {
  const r = await fetch('https://api.stripe.com/v1' + path, { method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((out.error && out.error.message) || 'Stripe error');
  return out;
}
const billingConfigured = () => !!(process.env.STRIPE_SECRET_KEY && PRICES.starter && PRICES.premium);

async function handleAnalyse(req, res) {
  if (!process.env.ANTHROPIC_API_KEY) return json(res, 503, { error: 'AI not configured yet on server.' });
  const { system, user, max_tokens } = await parse(req);
  if (typeof user !== 'string' || user.length < 20 || user.length > 20000) return json(res, 400, { error: 'Invalid request.' });
  const u = await currentUser(req);
  const plan = u ? u.plan : 'guest';
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const subject = u ? 'user:' + u.id : 'ip:' + sha(ip); // IP hashed, never stored raw
  const quota = await takeQuota(subject, LIMITS[plan]);
  if (!quota.ok) return json(res, 429, { error: plan === 'premium' ? 'Daily limit reached.' :
    'Daily AI limit reached for the ' + plan + ' plan. Upgrade or come back tomorrow.', remaining: 0, plan });
  try {
    const r = await fetch(ANTHROPIC_BASE + '/v1/messages', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL,
        max_tokens: Math.min(Math.max(parseInt(max_tokens || '1200', 10) || 1200, 200), 1500),
        system: typeof system === 'string' ? system.slice(0, 6000) : undefined,
        messages: [{ role: 'user', content: user }] }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) { await refund(subject); return json(res, 502, { error: (out.error && out.error.message) || 'AI service error' }); }
    return json(res, 200, { text: (out.content || []).map(c => c.text || '').join(''), remaining: quota.remaining, plan });
  } catch (e) { await refund(subject); return json(res, 502, { error: 'AI service unreachable' }); }
}

async function handleWebhook(req, res) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json(res, 501, { error: 'Webhook not configured.' });
  const raw = await readBody(req);
  const parts = Object.fromEntries((req.headers['stripe-signature'] || '').split(',').map(p => p.split('=')));
  const expected = crypto.createHmac('sha256', secret).update(parts.t + '.' + raw).digest('hex');
  if (!parts.v1 || parts.v1.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1)))
    return json(res, 400, { error: 'Bad signature' });
  let event; try { event = JSON.parse(raw); } catch (e) { return json(res, 400, { error: 'Bad JSON' }); }
  const obj = (event.data && event.data.object) || {};
  // Webhook is the ONLY writer of plan changes (BrainTrain pattern).
  if (event.type === 'checkout.session.completed' && obj.metadata && obj.metadata.user_id) {
    await q('UPDATE users SET plan=?, stripe_customer_id=?, stripe_subscription_id=? WHERE id=?',
      [obj.metadata.plan || 'starter', obj.customer || null, obj.subscription || null, parseInt(obj.metadata.user_id, 10)]);
  }
  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
    const active = ['active', 'trialing'].includes(obj.status);
    const plan = obj.metadata && obj.metadata.plan;
    await q('UPDATE users SET plan=?, plan_expires_at=? WHERE stripe_subscription_id=?',
      [active && plan ? plan : 'free', obj.current_period_end ? obj.current_period_end * 1000 : null, obj.id]);
  }
  return json(res, 200, { received: true });
}

const EVENTS = new Set(['page_view','analyse_start','analyse_success','analyse_error','flashcard_open','scenario_open','mock_start','upgrade_click','signup']);
const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, 'http://x'); const p = url.pathname;
  try {
    if (p === '/health') return json(res, 200, { ok: true, db: USE_PG ? 'postgres' : 'sqlite', aiConfigured: !!process.env.ANTHROPIC_API_KEY, billingConfigured: billingConfigured() });
    if (p === '/api/plans') return json(res, 200, { plans: [
      { id: 'free', name: 'Free', priceMonthly: 0, dailyAi: LIMITS.free },
      { id: 'starter', name: 'Starter', priceMonthly: 9.99, dailyAi: LIMITS.starter },
      { id: 'premium', name: 'Premium', priceMonthly: 19.99, dailyAi: LIMITS.premium } ] });
    if (p === '/api/auth/register' && req.method === 'POST') {
      const { email, password } = await parse(req);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '') || String(password || '').length < 8)
        return json(res, 400, { error: 'Valid email and password (8+ chars) required.' });
      try {
        const ins = await one('INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?) RETURNING id',
          [email.toLowerCase(), hashPass(password), Date.now()]);
        const u = await one('SELECT * FROM users WHERE id=?', [ins.id]);
        return json(res, 200, { token: await newSession(u.id), user: publicUser(u) });
      } catch (e) { return json(res, 409, { error: 'Account already exists — log in instead.' }); }
    }
    if (p === '/api/auth/login' && req.method === 'POST') {
      const { email, password } = await parse(req);
      const u = await one('SELECT * FROM users WHERE email=?', [String(email || '').toLowerCase()]);
      if (!u || !checkPass(String(password || ''), u.pass_hash)) return json(res, 401, { error: 'Invalid email or password.' });
      return json(res, 200, { token: await newSession(u.id), user: publicUser(u) });
    }
    if (p === '/api/me') { const u = await currentUser(req);
      return u ? json(res, 200, { user: publicUser(u) }) : json(res, 401, { error: 'Not logged in.' }); }
    if (p === '/api/data' && req.method === 'GET') { const u = await currentUser(req); if (!u) return json(res, 401, { error: 'Not logged in.' });
      const row = await one('SELECT progress_json,history_json,updated_at FROM user_data WHERE user_id=?', [u.id]);
      return json(res, 200, { progress: row ? JSON.parse(row.progress_json || 'null') : null,
        history: row ? JSON.parse(row.history_json || 'null') : null, updatedAt: row ? row.updated_at : null }); }
    if (p === '/api/data' && req.method === 'PUT') { const u = await currentUser(req); if (!u) return json(res, 401, { error: 'Not logged in.' });
      const { progress, history } = await parse(req);
      await q(`INSERT INTO user_data VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
        progress_json=EXCLUDED.progress_json, history_json=EXCLUDED.history_json, updated_at=EXCLUDED.updated_at`,
        [u.id, JSON.stringify(progress ?? null), JSON.stringify(history ?? null), Date.now()]);
      return json(res, 200, { ok: true }); }
    if (p === '/api/analyse' && req.method === 'POST') return handleAnalyse(req, res);
    if (p === '/api/checkout' && req.method === 'POST') {
      const u = await currentUser(req); if (!u) return json(res, 401, { error: 'Log in first, then upgrade.' });
      if (!billingConfigured()) return json(res, 501, { error: 'Paid plans not configured yet.' });
      const { plan } = await parse(req);
      if (!PRICES[plan]) return json(res, 400, { error: 'Choose starter or premium.' });
      const session = await stripe('/checkout/sessions', {
        mode: 'subscription', 'line_items[0][price]': PRICES[plan], 'line_items[0][quantity]': '1',
        customer_email: u.email, 'metadata[user_id]': String(u.id), 'metadata[plan]': plan,
        'subscription_data[metadata][user_id]': String(u.id), 'subscription_data[metadata][plan]': plan,
        success_url: APP_URL + '?upgraded=' + plan, cancel_url: APP_URL + '?upgrade=cancelled' });
      return json(res, 200, { url: session.url });
    }
    if (p === '/api/billing/portal' && req.method === 'POST') {
      const u = await currentUser(req); if (!u || !u.stripe_customer_id) return json(res, 400, { error: 'No billing account yet.' });
      if (!process.env.STRIPE_SECRET_KEY) return json(res, 501, { error: 'Billing not configured.' });
      const session = await stripe('/billing_portal/sessions', { customer: u.stripe_customer_id, return_url: APP_URL });
      return json(res, 200, { url: session.url });
    }
    if (p === '/api/stripe/webhook' && req.method === 'POST') return handleWebhook(req, res);

    // ---- Teams / study pairs ----
    if (p.startsWith('/api/teams')) {
      const u = await currentUser(req); if (!u) return json(res, 401, { error: 'Log in first to use teams.' });
      const memberOf = tid => one('SELECT * FROM team_members WHERE team_id=? AND user_id=?', [tid, u.id]);
      const teamView = t => ({ id: t.id, name: t.name, code: t.code,
        inviteLink: APP_URL + '?team=' + t.code, ownerId: t.owner_id });
      if (p === '/api/teams' && req.method === 'POST') {
        const { name } = await parse(req);
        const code = crypto.randomBytes(4).toString('hex').toUpperCase();
        const ins = await one('INSERT INTO teams(name,code,owner_id,created_at) VALUES(?,?,?,?) RETURNING id',
          [String(name || 'Study Team').slice(0, 60), code, u.id, Date.now()]);
        await q('INSERT INTO team_members VALUES(?,?,?,?,?)', [ins.id, u.id, 'owner', 1, Date.now()]);
        return json(res, 200, { team: teamView(await one('SELECT * FROM teams WHERE id=?', [ins.id])) });
      }
      if (p === '/api/teams/join' && req.method === 'POST') {
        const { code } = await parse(req);
        const t = await one('SELECT * FROM teams WHERE code=?', [String(code || '').trim().toUpperCase()]);
        if (!t) return json(res, 404, { error: 'Team code not found.' });
        const count = parseInt((await one('SELECT COUNT(*) AS c FROM team_members WHERE team_id=?', [t.id])).c, 10);
        if (count >= 8 && !(await memberOf(t.id))) return json(res, 400, { error: 'Team is full (max 8).' });
        await q('INSERT INTO team_members VALUES(?,?,?,?,?) ON CONFLICT(team_id,user_id) DO NOTHING', [t.id, u.id, 'member', 1, Date.now()]);
        return json(res, 200, { team: teamView(t) });
      }
      if (p === '/api/teams' && req.method === 'GET') {
        const rows = await q(`SELECT t.* FROM teams t JOIN team_members m ON m.team_id=t.id WHERE m.user_id=?`, [u.id]);
        return json(res, 200, { teams: rows.map(teamView) });
      }
      const m = /^\/api\/teams\/(\d+)\/(members|leave|privacy|feedback)$/.exec(p);
      if (m) {
        const tid = parseInt(m[1], 10), action = m[2];
        if (!(await memberOf(tid))) return json(res, 403, { error: 'Not a member of this team.' });
        if (action === 'leave' && req.method === 'POST') {
          await q('DELETE FROM team_members WHERE team_id=? AND user_id=?', [tid, u.id]);
          return json(res, 200, { ok: true });
        }
        if (action === 'privacy' && req.method === 'POST') {
          const { shareProgress } = await parse(req);
          await q('UPDATE team_members SET share_progress=? WHERE team_id=? AND user_id=?',
            [shareProgress ? 1 : 0, tid, u.id]);
          return json(res, 200, { ok: true, shareProgress: !!shareProgress });
        }
        if (action === 'members' && req.method === 'GET') {
          // Leaderboard: XP/streak/answers only for members who share progress (self always visible).
          const rows = await q(`SELECT u.id,u.email,m.role,m.share_progress,d.progress_json
            FROM team_members m JOIN users u ON u.id=m.user_id
            LEFT JOIN user_data d ON d.user_id=u.id WHERE m.team_id=?`, [tid]);
          const members = rows.map(r => {
            const share = r.share_progress || r.id === u.id;
            let game = null;
            if (share && r.progress_json) { try {
              const snap = JSON.parse(r.progress_json);
              game = JSON.parse(snap.imgPrepGamification || 'null');
            } catch (e) {} }
            return { id: r.id, email: r.email, role: r.role, sharing: !!r.share_progress,
              xp: game ? game.xp : null, streak: game ? game.streak : null,
              answers: game ? game.answers : null, badges: game ? (game.badges || []).length : null };
          }).sort((a, b) => (b.xp || 0) - (a.xp || 0));
          const teamXp = members.reduce((sum, x) => sum + (x.xp || 0), 0);
          return json(res, 200, { members, teamXp,
            teamChallenge: { goal: 500, label: 'Team goal: 500 XP together this week', progress: Math.min(teamXp, 500) } });
        }
        if (action === 'feedback' && req.method === 'POST') {
          const { toUserId, question, answer, feedback } = await parse(req);
          if (!String(feedback || '').trim()) return json(res, 400, { error: 'Feedback text required.' });
          await q('INSERT INTO team_feedback(team_id,from_user,to_user,question,answer,feedback,created_at) VALUES(?,?,?,?,?,?,?)',
            [tid, u.id, toUserId || null, String(question || '').slice(0, 500),
              String(answer || '').slice(0, 5000), String(feedback).slice(0, 3000), Date.now()]);
          return json(res, 200, { ok: true });
        }
        if (action === 'feedback' && req.method === 'GET') {
          const rows = await q(`SELECT f.*, u.email AS from_email FROM team_feedback f
            JOIN users u ON u.id=f.from_user WHERE f.team_id=? ORDER BY f.created_at DESC LIMIT 50`, [tid]);
          return json(res, 200, { feedback: rows });
        }
      }
      return json(res, 404, { error: 'Not found' });
    }
    if (p === '/api/event' && req.method === 'POST') {
      const { event } = await parse(req);
      if (EVENTS.has(event)) await q(`INSERT INTO counters VALUES(?,?,1)
        ON CONFLICT(day,event) DO UPDATE SET count=counters.count+1`, [today(), event]);
      return json(res, 200, { ok: true }); // aggregate only: no IP/user/answer stored
    }
    if (p === '/api/stats') {
      const rows = await q('SELECT day,event,count FROM counters ORDER BY day');
      return json(res, 200, { counters: rows });
    }
    return json(res, 404, { error: 'Not found' });
  } catch (e) { console.error(e.message); return json(res, 500, { error: 'Server error' }); }
});
if (require.main === module) initDb()
  .then(() => server.listen(PORT, () => console.log('IMG Interview Prep backend on :' + PORT + ' db=' + (USE_PG ? 'postgres' : 'sqlite'))))
  .catch(e => { console.error('DB init failed:', e.message); process.exit(1); });
module.exports = server;
