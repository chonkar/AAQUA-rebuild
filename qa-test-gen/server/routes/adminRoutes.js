import express from 'express';
import { authenticateToken, requireAdminEmail } from '../middleware/auth.js';
import UserActivity from '../models/UserActivity.js';
import { Sequelize } from 'sequelize';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Summary stats
router.get('/summary', authenticateToken, requireAdminEmail(), async (req, res) => {
    try {
        // Total active users (count distinct email)
        const totalUsers = await UserActivity.count({
            distinct: true,
            col: 'email'
        });

        // Total activities
        const totalActivities = await UserActivity.count();

        // Top users (limit 10)
        const topUsers = await UserActivity.findAll({
            attributes: [
                'email',
                'username',
                'name',
                [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
                [Sequelize.fn('MAX', Sequelize.col('created_at')), 'last_active']
            ],
            group: ['email', 'username', 'name'],
            order: [[Sequelize.literal('count'), 'DESC']],
            limit: 10,
            raw: true
        });

        // Activity trends over last N days (default 7, supports 5-90 via ?days=) grouped by local day & user
        const rawDays = parseInt(req.query.days, 10);
        const days = Number.isFinite(rawDays) ? Math.min(90, Math.max(1, rawDays)) : 7;

        let tz = 'UTC';
        if (req.query.tz && typeof req.query.tz === 'string') {
            const candidate = req.query.tz.trim();
            try {
                Intl.DateTimeFormat(undefined, { timeZone: candidate });
                tz = candidate;
            } catch {
                tz = 'UTC';
            }
        }

        // Fetch (days + 1) days back in UTC so any local timezone's full window is completely covered
        const sinceDate = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);

        const queryDailyUserTrend = async (targetTz) => {
            const [rows] = await UserActivity.sequelize.query(
                `SELECT
                    to_char(created_at AT TIME ZONE :tz, 'YYYY-MM-DD') AS "dateKey",
                    COALESCE(NULLIF(LOWER(email), ''), NULLIF(LOWER(username), ''), user_id) AS email,
                    MAX(username) AS username,
                    MAX(name) AS name,
                    COUNT(*)::int AS count
                FROM public.user_activity
                WHERE created_at >= :since
                GROUP BY 1, 2
                ORDER BY 1 ASC, 5 DESC`,
                { replacements: { tz: targetTz, since: sinceDate } }
            );
            return rows;
        };

        let dailyUserTrend = [];
        try {
            dailyUserTrend = await queryDailyUserTrend(tz);
        } catch (tzErr) {
            console.warn(`[adminRoutes] Timezone "${tz}" unsupported by Postgres, falling back to UTC:`, tzErr.message);
            tz = 'UTC';
            dailyUserTrend = await queryDailyUserTrend('UTC');
        }

        // Derive per-day totals + distinct active user counts for the trend chart
        const dayTotalsMap = new Map();
        for (const row of dailyUserTrend) {
            const count = parseInt(row.count, 10) || 0;
            if (!dayTotalsMap.has(row.dateKey)) {
                dayTotalsMap.set(row.dateKey, {
                    date: row.dateKey,
                    dateKey: row.dateKey,
                    count: 0,
                    uniqueUsers: 0
                });
            }
            const entry = dayTotalsMap.get(row.dateKey);
            entry.count += count;
            entry.uniqueUsers += 1;
        }
        const activityTrend = Array.from(dayTotalsMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));

        res.json({
            totalUsers,
            totalActivities,
            topUsers,
            activityTrend,
            dailyUserTrend,
            days,
            timezone: tz
        });
    } catch (error) {
        console.error('[adminRoutes] Failed to fetch usage summary:', error);
        res.status(500).json({ error: 'Failed to fetch usage summary: ' + error.message });
    }
});

// All registered users with login status (Logged in vs Not logged in yet)
router.get('/users-status', authenticateToken, requireAdminEmail(), async (req, res) => {
    try {
        const usersMap = new Map();

        // 1. Query Keycloak user_entity if table exists
        try {
            const sql = `
                SELECT 
                    k.id,
                    k.email,
                    k.username,
                    k.first_name,
                    k.last_name,
                    k.enabled,
                    k.email_verified,
                    COUNT(a.id)::int AS activity_count,
                    MIN(a.created_at) AS first_login,
                    MAX(a.created_at) AS last_login,
                    CASE 
                        WHEN COUNT(a.id) > 0 THEN 'LOGGED_IN' 
                        ELSE 'NOT_LOGGED_IN' 
                    END AS login_status
                FROM keycloak.user_entity k
                LEFT JOIN public.user_activity a 
                    ON LOWER(k.email) = LOWER(a.email) 
                    OR LOWER(k.username) = LOWER(a.username)
                WHERE k.username != 'superadmin'
                GROUP BY k.id, k.email, k.username, k.first_name, k.last_name, k.enabled, k.email_verified
                ORDER BY login_status ASC, last_login DESC NULLS LAST, k.username ASC;
            `;
            const [rows] = await UserActivity.sequelize.query(sql);
            if (rows && rows.length > 0) {
                rows.forEach(r => {
                    const key = (r.email || r.username).toLowerCase();
                    usersMap.set(key, {
                        id: r.id,
                        email: r.email,
                        username: r.username,
                        fullName: r.first_name && r.last_name ? `${r.first_name} ${r.last_name}` : (r.first_name || r.username),
                        role: 'user',
                        activityCount: parseInt(r.activity_count, 10) || 0,
                        firstLogin: r.first_login,
                        lastLogin: r.last_login,
                        status: r.login_status
                    });
                });
            }
        } catch (dbErr) {
            console.warn('[adminRoutes] keycloak.user_entity query note:', dbErr.message);
        }

        // 2. Read template CSV to ensure all imported users are accounted for
        const csvPath = path.resolve(__dirname, '../../scripts/users-template.csv');
        if (fs.existsSync(csvPath)) {
            try {
                const content = fs.readFileSync(csvPath, 'utf8');
                const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
                for (let i = 1; i < lines.length; i++) {
                    const parts = lines[i].split(',');
                    const username = parts[0]?.trim();
                    const email = parts[1]?.trim();
                    const fullName = parts[2]?.trim();
                    const role = parts[4]?.trim() || 'user';
                    if (!email) continue;
                    const key = email.toLowerCase();

                    if (!usersMap.has(key)) {
                        usersMap.set(key, {
                            id: null,
                            email,
                            username: username || email.split('@')[0],
                            fullName: fullName || username,
                            role,
                            activityCount: 0,
                            firstLogin: null,
                            lastLogin: null,
                            status: 'NOT_LOGGED_IN'
                        });
                    }
                }
            } catch (csvErr) {
                console.warn('[adminRoutes] users-template.csv parse note:', csvErr.message);
            }
        }

        // 3. Ensure admins exist
        const admins = [
            { email: 'kavita.chonkar@aaseya.com', username: 'kavita.chonkar', fullName: 'Kavita Chonkar', role: 'admin' },
            { email: 'jain.sanjay@aaseya.com', username: 'sanjay.jain', fullName: 'Sanjay Jain', role: 'admin' },
        ];
        for (const adm of admins) {
            const key = adm.email.toLowerCase();
            if (!usersMap.has(key)) {
                usersMap.set(key, {
                    id: null,
                    email: adm.email,
                    username: adm.username,
                    fullName: adm.fullName,
                    role: adm.role,
                    activityCount: 0,
                    firstLogin: null,
                    lastLogin: null,
                    status: 'NOT_LOGGED_IN'
                });
            } else {
                usersMap.get(key).role = adm.role;
            }
        }

        // 4. Cross-check against user_activity for all users
        try {
            const [allActivities] = await UserActivity.sequelize.query(`
                SELECT LOWER(email) as email, COUNT(*) as count, MIN(created_at) as first_login, MAX(created_at) as last_login
                FROM public.user_activity
                GROUP BY LOWER(email);
            `);
            const actMap = new Map();
            allActivities.forEach(a => {
                actMap.set(a.email, {
                    count: parseInt(a.count, 10),
                    firstLogin: a.first_login,
                    lastLogin: a.last_login
                });
            });

            for (const [key, user] of usersMap.entries()) {
                if (actMap.has(key)) {
                    const act = actMap.get(key);
                    user.activityCount = act.count;
                    user.firstLogin = act.firstLogin;
                    user.lastLogin = act.lastLogin;
                    user.status = 'LOGGED_IN';
                }
            }
        } catch (actErr) {
            console.warn('[adminRoutes] user_activity cross-check note:', actErr.message);
        }

        const allUsers = Array.from(usersMap.values()).sort((a, b) => {
            if (a.status !== b.status) {
                return a.status === 'LOGGED_IN' ? -1 : 1;
            }
            if (a.lastLogin && b.lastLogin) {
                return new Date(b.lastLogin) - new Date(a.lastLogin);
            }
            return a.fullName.localeCompare(b.fullName);
        });

        const loggedInUsers = allUsers.filter(u => u.status === 'LOGGED_IN');
        const notLoggedInUsers = allUsers.filter(u => u.status === 'NOT_LOGGED_IN');

        res.json({
            totalUsers: allUsers.length,
            loggedInCount: loggedInUsers.length,
            notLoggedInCount: notLoggedInUsers.length,
            users: allUsers,
            loggedInUsers,
            notLoggedInUsers
        });
    } catch (error) {
        console.error('[adminRoutes] Failed to fetch users status:', error);
        res.status(500).json({ error: 'Failed to fetch users status: ' + error.message });
    }
});

// Paginated activity log
router.get('/logs', authenticateToken, requireAdminEmail(), async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 1;
        const limit = parseInt(req.query.limit, 10) || 20;
        const offset = (page - 1) * limit;
        const search = req.query.search || '';

        const whereClause = {};
        if (search) {
            whereClause[Sequelize.Op.or] = [
                { email: { [Sequelize.Op.iLike]: `%${search}%` } },
                { username: { [Sequelize.Op.iLike]: `%${search}%` } },
                { name: { [Sequelize.Op.iLike]: `%${search}%` } },
                { action: { [Sequelize.Op.iLike]: `%${search}%` } }
            ];
        }

        const { count, rows } = await UserActivity.findAndCountAll({
            where: whereClause,
            order: [['created_at', 'DESC']],
            limit,
            offset
        });

        res.json({
            logs: rows,
            total: count,
            page,
            totalPages: Math.ceil(count / limit)
        });
    } catch (error) {
        console.error('[adminRoutes] Failed to fetch logs:', error);
        res.status(500).json({ error: 'Failed to fetch logs: ' + error.message });
    }
});

export default router;
