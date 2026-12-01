import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from 'react-oidc-context';
import { Users, Activity, RefreshCw, Search, ChevronLeft, ChevronRight, UserCheck, UserX, Clock, Download, CheckCircle2, BarChart3, Table2 } from 'lucide-react';

const USER_TREND_COLORS = [
    '#8b5cf6', // violet
    '#38bdf8', // sky blue
    '#10b981', // emerald
    '#f59e0b', // amber
    '#ec4899', // pink
    '#6366f1', // indigo
    '#14b8a6', // teal
    '#f97316', // orange
];

const toLocalDateKey = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const UsageDashboard = () => {
    const auth = useAuth();
    const token = auth.user?.access_token || '';

    // Summary state
    const [summary, setSummary] = useState(null);
    const [summaryLoading, setSummaryLoading] = useState(true);
    const [summaryError, setSummaryError] = useState(null);

    // Daily user-wise trend controls
    const [trendView, setTrendView] = useState('users'); // 'users' | 'actions' | 'table'
    const [trendDays, setTrendDays] = useState(7); // 5 | 7 | 14 | 30
    const [selectedTrendUser, setSelectedTrendUser] = useState('all');
    const [hoveredDayKey, setHoveredDayKey] = useState(null);

    // Logs state
    const [logs, setLogs] = useState([]);
    const [logsTotal, setLogsTotal] = useState(0);
    const [logsPage, setLogsPage] = useState(1);
    const [logsTotalPages, setLogsTotalPages] = useState(1);
    const [logsLoading, setLogsLoading] = useState(true);
    const [logsError, setLogsError] = useState(null);

    // User Login Status state (Production / Roster Directory)
    const [usersStatus, setUsersStatus] = useState(null);
    const [usersStatusLoading, setUsersStatusLoading] = useState(true);
    const [usersStatusError, setUsersStatusError] = useState(null);
    const [userFilter, setUserFilter] = useState('all'); // 'all' | 'logged_in' | 'not_logged_in'
    const [userSearch, setUserSearch] = useState('');

    // Filter/Search state
    const [searchVal, setSearchVal] = useState('');
    const [activeSearch, setActiveSearch] = useState('');

    const API_PREFIX = import.meta.env.BASE_URL.replace(/\/$/, '');

    const fetchSummary = async (daysOverride = trendDays) => {
        setSummaryLoading(true);
        setSummaryError(null);
        try {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
            const res = await fetch(`${API_PREFIX}/api/admin/usage/summary?days=${daysOverride}&tz=${encodeURIComponent(tz)}`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (!res.ok) throw new Error(`Status ${res.status}: Failed to fetch summary stats.`);
            const data = await res.json();
            setSummary(data);
        } catch (err) {
            console.error('[UsageDashboard] Summary error:', err);
            setSummaryError(err.message);
        } finally {
            setSummaryLoading(false);
        }
    };

    const fetchUsersStatus = async () => {
        setUsersStatusLoading(true);
        setUsersStatusError(null);
        try {
            const res = await fetch(`${API_PREFIX}/api/admin/usage/users-status`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (!res.ok) throw new Error(`Status ${res.status}: Failed to fetch users login audit.`);
            const data = await res.json();
            setUsersStatus(data);
        } catch (err) {
            console.error('[UsageDashboard] Users status error:', err);
            setUsersStatusError(err.message);
        } finally {
            setUsersStatusLoading(false);
        }
    };

    const fetchLogs = async (page = 1, search = '') => {
        setLogsLoading(true);
        setLogsError(null);
        try {
            const queryParams = new URLSearchParams({
                page: page.toString(),
                limit: '15',
                search: search
            });
            const res = await fetch(`${API_PREFIX}/api/admin/usage/logs?${queryParams.toString()}`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (!res.ok) throw new Error(`Status ${res.status}: Failed to fetch logs.`);
            const data = await res.json();
            setLogs(data.logs || []);
            setLogsTotal(data.total || 0);
            setLogsPage(data.page || 1);
            setLogsTotalPages(data.totalPages || 1);
        } catch (err) {
            console.error('[UsageDashboard] Logs error:', err);
            setLogsError(err.message);
        } finally {
            setLogsLoading(false);
        }
    };

    const handleRefreshAll = () => {
        fetchSummary(trendDays);
        fetchLogs(logsPage, activeSearch);
        fetchUsersStatus();
    };

    const handleTrendDaysChange = (newDays) => {
        setTrendDays(newDays);
        setHoveredDayKey(null);
        if (token) {
            fetchSummary(newDays);
        }
    };

    useEffect(() => {
        if (token) {
            fetchSummary(trendDays);
            fetchLogs(1, '');
            fetchUsersStatus();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setActiveSearch(searchVal);
        setLogsPage(1);
        fetchLogs(1, searchVal);
    };

    const handleSearchClear = () => {
        setSearchVal('');
        setActiveSearch('');
        setLogsPage(1);
        fetchLogs(1, '');
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= logsTotalPages) {
            setLogsPage(newPage);
            fetchLogs(newPage, activeSearch);
        }
    };

    const filteredUsers = useMemo(() => {
        if (!usersStatus?.users) return [];
        return usersStatus.users.filter(u => {
            if (userFilter === 'logged_in' && u.status !== 'LOGGED_IN') return false;
            if (userFilter === 'not_logged_in' && u.status !== 'NOT_LOGGED_IN') return false;
            if (userSearch.trim()) {
                const q = userSearch.toLowerCase();
                const matchName = (u.fullName || '').toLowerCase().includes(q);
                const matchEmail = (u.email || '').toLowerCase().includes(q);
                const matchUser = (u.username || '').toLowerCase().includes(q);
                if (!matchName && !matchEmail && !matchUser) return false;
            }
            return true;
        });
    }, [usersStatus, userFilter, userSearch]);

    const handleExportUsersCsv = () => {
        if (!usersStatus?.users || usersStatus.users.length === 0) return;
        const headers = ['Full Name', 'Email', 'Username', 'Role', 'Status', 'Activity Count', 'First Login', 'Last Active'];
        const csvRows = [headers.join(',')];
        usersStatus.users.forEach(u => {
            csvRows.push([
                `"${(u.fullName || '').replace(/"/g, '""')}"`,
                `"${(u.email || '').replace(/"/g, '""')}"`,
                `"${(u.username || '').replace(/"/g, '""')}"`,
                `"${(u.role || '').replace(/"/g, '""')}"`,
                `"${u.status === 'LOGGED_IN' ? 'Logged In' : 'Not Logged In Yet'}"`,
                u.activityCount || 0,
                `"${u.firstLogin ? new Date(u.firstLogin).toISOString() : ''}"`,
                `"${u.lastLogin ? new Date(u.lastLogin).toISOString() : ''}"`
            ].join(','));
        });
        const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `aaqua_users_login_audit_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Format dates cleanly
    const formatTimestamp = (dateStr) => {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '—';
        return d.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    };

    // Build structured N-day user-wise trend dataset
    const dailyTrendData = useMemo(() => {
        const days = [];
        for (let i = trendDays - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            days.push({
                date: d,
                dateKey: toLocalDateKey(d),
                shortLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
                fullLabel: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
            });
        }
        const dayKeySet = new Set(days.map(d => d.dateKey));

        const rawRows = summary?.dailyUserTrend || [];
        const userMap = new Map();

        rawRows.forEach(row => {
            if (!row?.dateKey || !dayKeySet.has(row.dateKey)) return;
            const email = (row.email || row.username || 'unknown').toLowerCase();
            const displayName = row.name || row.username || row.email || 'Unknown User';
            const count = parseInt(row.count, 10) || 0;
            if (!userMap.has(email)) {
                userMap.set(email, {
                    email,
                    username: row.username || '',
                    displayName,
                    total: 0,
                    activeDays: 0,
                    byDay: {}
                });
            }
            const userEntry = userMap.get(email);
            if (!userEntry.byDay[row.dateKey]) {
                userEntry.activeDays += 1;
            }
            userEntry.byDay[row.dateKey] = (userEntry.byDay[row.dateKey] || 0) + count;
            userEntry.total += count;
        });

        const users = Array.from(userMap.values())
            .sort((a, b) => b.total - a.total)
            .map((u, idx) => ({
                ...u,
                color: USER_TREND_COLORS[idx % USER_TREND_COLORS.length]
            }));

        const maxLegendUsers = 7;
        const chartUserList = users.slice(0, maxLegendUsers);
        const hasOtherUsers = users.length > maxLegendUsers;

        const dayColumns = days.map(day => {
            const activeEntries = users
                .filter(u => (u.byDay[day.dateKey] || 0) > 0)
                .map(u => ({
                    email: u.email,
                    displayName: u.displayName,
                    color: u.color,
                    count: u.byDay[day.dateKey]
                }))
                .sort((a, b) => b.count - a.count);

            const filteredEntries = selectedTrendUser === 'all'
                ? activeEntries
                : activeEntries.filter(e => e.email === selectedTrendUser);

            // Build stacked bar segments (group tail users into "Others" only for chart stacking)
            let segments = [];
            if (selectedTrendUser !== 'all') {
                segments = filteredEntries;
            } else {
                const topEmails = new Set(chartUserList.map(u => u.email));
                const mainSegments = activeEntries.filter(e => topEmails.has(e.email));
                const otherEntries = activeEntries.filter(e => !topEmails.has(e.email));
                const otherCount = otherEntries.reduce((acc, e) => acc + e.count, 0);
                segments = otherEntries.length > 0
                    ? [...mainSegments, { email: '__others__', displayName: `${otherEntries.length} other users`, color: '#64748b', count: otherCount, userCount: otherEntries.length }]
                    : mainSegments;
            }

            const totalCount = filteredEntries.reduce((sum, e) => sum + e.count, 0);
            const activeUserCount = filteredEntries.length;

            return {
                ...day,
                totalCount,
                activeUserCount,
                userEntries: filteredEntries,
                segments
            };
        });

        const totalWeekActions = dayColumns.reduce((sum, d) => sum + d.totalCount, 0);

        return {
            days,
            users,
            chartUserList,
            hasOtherUsers,
            dayColumns,
            totalWeekActions
        };
    }, [summary, selectedTrendUser, trendDays]);

    const handleExportDailyTrendCsv = () => {
        if (!dailyTrendData.users.length) return;
        const headers = ['User', 'Email', ...dailyTrendData.days.map(d => d.dateKey), `${trendDays}-Day Total`];
        const rows = [headers.join(',')];

        dailyTrendData.users.forEach(u => {
            rows.push([
                `"${(u.displayName || '').replace(/"/g, '""')}"`,
                `"${(u.email || '').replace(/"/g, '""')}"`,
                ...dailyTrendData.days.map(d => u.byDay[d.dateKey] || 0),
                u.total
            ].join(','));
        });

        rows.push([
            '"People Logged In / Day"',
            '""',
            ...dailyTrendData.dayColumns.map(d => d.activeUserCount),
            dailyTrendData.users.length
        ].join(','));

        rows.push([
            '"Total Actions / Day"',
            '""',
            ...dailyTrendData.dayColumns.map(d => d.totalCount),
            dailyTrendData.totalWeekActions
        ].join(','));

        const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `aaqua_daily_user_usage_${trendDays}d_${toLocalDateKey(new Date())}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Render stacked user-wise bar chart using SVG ('users' = daily people logged in, 'actions' = daily interactions)
    const renderTrendChart = () => {
        if (!summary) return null;

        const { dayColumns, chartUserList, hasOtherUsers, users } = dailyTrendData;
        const isPeopleMode = trendView === 'users';
        const numDays = Math.max(dayColumns.length, 1);

        const maxVal = isPeopleMode
            ? Math.max(...dayColumns.map(t => t.activeUserCount), 3)
            : (Math.max(...dayColumns.map(t => t.totalCount), 5) || 5);

        const chartHeight = 155;
        const topPadding = 32;
        const chartWidth = 560;
        const paddingLeft = 42;
        const paddingRight = 20;
        const availableWidth = chartWidth - paddingLeft - paddingRight;
        const slotWidth = availableWidth / numDays;
        const barWidth = Math.min(36, Math.max(10, Math.floor(slotWidth * 0.56)));
        const labelStep = numDays <= 10 ? 1 : numDays <= 16 ? 2 : 5;

        const hoveredDay = hoveredDayKey ? dayColumns.find(d => d.dateKey === hoveredDayKey) : null;

        return (
            <div style={{ width: '100%', position: 'relative' }}>
                <div className="chart-container-inner" style={{ maxWidth: '620px', margin: '0 auto', width: '100%' }}>
                    <svg viewBox="0 0 560 245" className="trend-svg" style={{ width: '100%', height: 'auto', display: 'block' }}>
                        {/* Y Axis Grid Lines */}
                        {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
                            const yVal = chartHeight * (1 - pct) + topPadding;
                            const rawLabel = maxVal * pct;
                            const labelVal = isPeopleMode
                                ? (Number.isInteger(rawLabel) ? rawLabel : Math.round(rawLabel * 10) / 10)
                                : Math.round(rawLabel);
                            return (
                                <g key={i} className="grid-line-group">
                                    <line x1={paddingLeft} y1={yVal} x2={chartWidth - paddingRight} y2={yVal} className="grid-line" />
                                    <text x={paddingLeft - 10} y={yVal + 4} textAnchor="end" className="grid-label">{labelVal}</text>
                                </g>
                            );
                        })}

                        {/* Stacked Bars */}
                        {dayColumns.map((day, idx) => {
                            const x = paddingLeft + idx * slotWidth + (slotWidth - barWidth) / 2;
                            const isHovered = hoveredDayKey === day.dateKey;
                            let currentY = chartHeight + topPadding;

                            const barMetricVal = isPeopleMode ? day.activeUserCount : day.totalCount;
                            const totalHeight = (barMetricVal / maxVal) * chartHeight;
                            const topY = chartHeight + topPadding - totalHeight;
                            const showXLabel = idx % labelStep === 0 || idx === numDays - 1;

                            return (
                                <g
                                    key={day.dateKey}
                                    className="chart-bar-group"
                                    onMouseEnter={() => setHoveredDayKey(day.dateKey)}
                                    onMouseLeave={() => setHoveredDayKey(null)}
                                    style={{ cursor: 'pointer' }}
                                >
                                    {/* Invisible full-height hover column target */}
                                    <rect
                                        x={paddingLeft + idx * slotWidth}
                                        y={topPadding - 10}
                                        width={slotWidth}
                                        height={chartHeight + 55}
                                        fill={isHovered ? 'rgba(255, 255, 255, 0.04)' : 'transparent'}
                                        rx="4"
                                    />

                                    {day.segments.length === 0 ? (
                                        <rect
                                            x={x}
                                            y={chartHeight + topPadding - 2}
                                            width={barWidth}
                                            height={2}
                                            rx="2"
                                            fill="rgba(148, 163, 184, 0.25)"
                                        />
                                    ) : (
                                        day.segments.map((seg, sIdx) => {
                                            const segVal = isPeopleMode ? (seg.userCount || 1) : seg.count;
                                            const segH = Math.max((segVal / maxVal) * chartHeight, 2);
                                            currentY -= segH;
                                            const isTop = sIdx === day.segments.length - 1;
                                            return (
                                                <rect
                                                    key={seg.email}
                                                    x={x}
                                                    y={currentY}
                                                    width={barWidth}
                                                    height={segH}
                                                    rx={isTop ? 3 : 0}
                                                    fill={seg.color}
                                                    opacity={isHovered ? 1 : 0.88}
                                                    stroke="rgba(15, 23, 42, 0.35)"
                                                    strokeWidth="0.75"
                                                />
                                            );
                                        })
                                    )}

                                    {barMetricVal > 0 && (numDays <= 14 || isHovered) && (
                                        <text
                                            x={x + barWidth / 2}
                                            y={topY - 7}
                                            textAnchor="middle"
                                            className="bar-value-always"
                                        >
                                            {barMetricVal}
                                        </text>
                                    )}

                                    {showXLabel && (
                                        <text x={x + barWidth / 2} y={chartHeight + topPadding + 18} textAnchor="middle" className="bar-label">
                                            {day.shortLabel}
                                        </text>
                                    )}
                                    {numDays <= 10 && (
                                        <text
                                            x={x + barWidth / 2}
                                            y={chartHeight + topPadding + 33}
                                            textAnchor="middle"
                                            className={day.activeUserCount > 0 ? 'bar-users-label active' : 'bar-users-label'}
                                        >
                                            {isPeopleMode
                                                ? `${day.totalCount} ops`
                                                : `${day.activeUserCount} ${day.activeUserCount === 1 ? 'user' : 'users'}`}
                                        </text>
                                    )}
                                </g>
                            );
                        })}
                    </svg>
                </div>

                {/* Hover breakdown banner */}
                <div className="trend-hover-summary">
                    {hoveredDay ? (
                        <div className="hover-detail-row">
                            <span className="hover-detail-date">{hoveredDay.fullLabel}:</span>
                            <strong>{hoveredDay.activeUserCount} {hoveredDay.activeUserCount === 1 ? 'person' : 'people'} logged in</strong>
                            <span>({hoveredDay.totalCount} actions)</span>
                            {hoveredDay.userEntries.length > 0 && (
                                <span className="hover-user-chips">
                                    {hoveredDay.userEntries.map(u => (
                                        <span key={u.email} className="hover-user-chip">
                                            <span className="legend-dot" style={{ background: u.color }} />
                                            {u.displayName}: <strong>{u.count}</strong>
                                        </span>
                                    ))}
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="hover-hint-text">
                            Hover over any day bar to see who logged in that day, or click a user below to filter.
                        </span>
                    )}
                </div>

                {/* Interactive User Color Legend */}
                {users.length > 0 && (
                    <div className="trend-legend">
                        {chartUserList.map(u => {
                            const active = selectedTrendUser === u.email;
                            return (
                                <button
                                    key={u.email}
                                    type="button"
                                    className={`legend-chip ${active ? 'active' : ''}`}
                                    onClick={() => setSelectedTrendUser(active ? 'all' : u.email)}
                                    title={`${u.email} — Active ${u.activeDays} day(s), ${u.total} actions. Click to filter chart`}
                                >
                                    <span className="legend-dot" style={{ background: u.color }} />
                                    <span className="legend-name">{u.displayName}</span>
                                    <span className="legend-count">
                                        {isPeopleMode ? `${u.activeDays}d` : u.total}
                                    </span>
                                </button>
                            );
                        })}
                        {hasOtherUsers && selectedTrendUser === 'all' && (
                            <span className="legend-chip static">
                                <span className="legend-dot" style={{ background: '#64748b' }} />
                                <span className="legend-name">+{users.length - chartUserList.length} others (see Table)</span>
                            </span>
                        )}
                    </div>
                )}
            </div>
        );
    };

    const renderDailyUserTable = () => {
        const { days, users, dayColumns, totalWeekActions } = dailyTrendData;
        const visibleUsers = selectedTrendUser === 'all'
            ? users
            : users.filter(u => u.email === selectedTrendUser);

        if (visibleUsers.length === 0) {
            return <p className="no-data-text" style={{ textAlign: 'center', margin: '2rem 0' }}>No user interactions recorded in the last {trendDays} days.</p>;
        }

        return (
            <div className="table-wrapper" style={{ width: '100%' }}>
                <table className="audit-table daily-matrix-table">
                    <thead>
                        <tr>
                            <th>User</th>
                            {days.map(d => (
                                <th key={d.dateKey} style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{d.shortLabel}</th>
                            ))}
                            <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{trendDays}d Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visibleUsers.map(u => (
                            <tr key={u.email} className="log-row">
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <span className="legend-dot" style={{ background: u.color, flexShrink: 0 }} />
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontWeight: 600, fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }} title={u.email}>
                                                {u.displayName}
                                            </div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }}>
                                                {u.email}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                {days.map(d => {
                                    const count = u.byDay[d.dateKey] || 0;
                                    return (
                                        <td key={d.dateKey} style={{ textAlign: 'center' }}>
                                            {count > 0 ? (
                                                <span className="activity-count-pill" style={{ fontWeight: 700 }}>{count}</span>
                                            ) : (
                                                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>—</span>
                                            )}
                                        </td>
                                    );
                                })}
                                <td style={{ textAlign: 'right', fontWeight: 700 }}>
                                    {u.total}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="matrix-summary-row">
                            <td><strong>People Active / Day</strong></td>
                            {dayColumns.map(d => (
                                <td key={d.dateKey} style={{ textAlign: 'center', fontWeight: 700, color: d.activeUserCount > 0 ? '#10b981' : 'var(--text-muted)' }}>
                                    {d.activeUserCount}
                                </td>
                            ))}
                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#10b981' }}>
                                {visibleUsers.length} unique
                            </td>
                        </tr>
                        <tr className="matrix-summary-row">
                            <td><strong>Total Interactions</strong></td>
                            {dayColumns.map(d => (
                                <td key={d.dateKey} style={{ textAlign: 'center', fontWeight: 700 }}>
                                    {d.totalCount}
                                </td>
                            ))}
                            <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                {totalWeekActions}
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        );
    };

    return (
        <div className="usage-dashboard-page animate-fade-in">
            <div className="page-header-row">
                <div>
                    <h2>Application Usage Intelligence</h2>
                    <p className="subtitle">Real-time system active user counts, activities trend, and operational audit trail logs.</p>
                </div>
                <div className="header-actions">
                    <button className="btn btn-secondary" onClick={handleRefreshAll} disabled={summaryLoading || logsLoading}>
                        <RefreshCw className={summaryLoading || logsLoading ? 'spin' : ''} size={16} />
                        <span>Sync Dashboard</span>
                    </button>
                </div>
            </div>

            {/* Aggregated Stats Cards */}
            <div className="stats-cards-grid">
                <div className="metric-card glass-panel">
                    <div className="card-icon-wrapper purple">
                        <Users size={24} />
                    </div>
                    <div className="card-info">
                        <span className="card-title">Total Registered</span>
                        <h3 className="card-value">
                            {usersStatusLoading ? '...' : (usersStatus?.totalUsers ?? 46)}
                        </h3>
                        <span className="card-subtext">Total accounts in production roster</span>
                    </div>
                </div>

                <div className="metric-card glass-panel">
                    <div className="card-icon-wrapper green">
                        <UserCheck size={24} />
                    </div>
                    <div className="card-info">
                        <span className="card-title">Logged In</span>
                        <h3 className="card-value text-green">
                            {usersStatusLoading ? '...' : (usersStatus?.loggedInCount ?? 0)}
                        </h3>
                        <span className="card-subtext">Active accounts that authenticated</span>
                    </div>
                </div>

                <div className="metric-card glass-panel">
                    <div className="card-icon-wrapper amber">
                        <UserX size={24} />
                    </div>
                    <div className="card-info">
                        <span className="card-title">Not Logged In Yet</span>
                        <h3 className="card-value text-amber">
                            {usersStatusLoading ? '...' : (usersStatus?.notLoggedInCount ?? 0)}
                        </h3>
                        <span className="card-subtext">Pending first sign-in on platform</span>
                    </div>
                </div>

                <div className="metric-card glass-panel">
                    <div className="card-icon-wrapper blue">
                        <Activity size={24} />
                    </div>
                    <div className="card-info">
                        <span className="card-title">System Operations</span>
                        <h3 className="card-value">
                            {summaryLoading ? '...' : summary?.totalActivities ?? 0}
                        </h3>
                        <span className="card-subtext">Total requests captured by audit trail</span>
                    </div>
                </div>
            </div>

            {/* Visual Analytics Rows */}
            <div className="analytics-grid">
                {/* Daily Activity & Logins Chart */}
                <div className="analytics-card glass-panel flex-grow-2">
                    <div className="analytics-card-header trend-header-row">
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                <h4 style={{ margin: 0 }}>Daily Logins & Usage Trend ({trendDays} Days)</h4>
                                {!summaryLoading && dailyTrendData.users.length > 0 && (
                                    <span className="status-badge-custom logged-in" style={{ fontSize: '0.72rem', padding: '0.15rem 0.55rem' }}>
                                        {dailyTrendData.users.length} active {dailyTrendData.users.length === 1 ? 'person' : 'people'}
                                    </span>
                                )}
                            </div>
                            <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                See how many people logged in each day and each person&apos;s daily usage.
                            </p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {/* Day window selector: 5, 7, 14, 30 days */}
                            <div className="filter-pill-group">
                                {[5, 7, 14, 30].map(d => (
                                    <button
                                        key={d}
                                        type="button"
                                        className={`filter-pill ${trendDays === d ? 'active' : ''}`}
                                        onClick={() => handleTrendDaysChange(d)}
                                        style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }}
                                        title={`Show last ${d} days`}
                                    >
                                        {d}D
                                    </button>
                                ))}
                            </div>

                            {dailyTrendData.users.length > 0 && (
                                <select
                                    className="trend-user-select"
                                    value={selectedTrendUser}
                                    onChange={(e) => setSelectedTrendUser(e.target.value)}
                                    title={`Filter ${trendDays}-day trend by user`}
                                >
                                    <option value="all">All Users ({dailyTrendData.users.length})</option>
                                    {dailyTrendData.users.map(u => (
                                        <option key={u.email} value={u.email}>
                                            {u.displayName} ({u.total})
                                        </option>
                                    ))}
                                </select>
                            )}

                            <div className="filter-pill-group">
                                <button
                                    type="button"
                                    className={`filter-pill ${trendView === 'users' ? 'active' : ''}`}
                                    onClick={() => setTrendView('users')}
                                    title="Daily count of people logged in"
                                >
                                    <Users size={13} />
                                    <span>People Logged In</span>
                                </button>
                                <button
                                    type="button"
                                    className={`filter-pill ${trendView === 'actions' ? 'active' : ''}`}
                                    onClick={() => setTrendView('actions')}
                                    title="Stacked daily interactions by user"
                                >
                                    <BarChart3 size={13} />
                                    <span>Interactions</span>
                                </button>
                                <button
                                    type="button"
                                    className={`filter-pill ${trendView === 'table' ? 'active' : ''}`}
                                    onClick={() => setTrendView('table')}
                                    title="User-by-day numbers table"
                                >
                                    <Table2 size={13} />
                                    <span>User × Day</span>
                                </button>
                            </div>

                            {dailyTrendData.users.length > 0 && (
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleExportDailyTrendCsv}
                                    title={`Export ${trendDays}-day user-wise usage as CSV`}
                                    style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                                >
                                    <Download size={13} />
                                    <span>CSV</span>
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="analytics-card-body chart-body" style={{ justifyContent: trendView === 'table' ? 'flex-start' : 'center' }}>
                        {summaryLoading ? (
                            <div className="loading-state-mini">
                                <RefreshCw className="spin" size={24} />
                                <p>Loading activity trends...</p>
                            </div>
                        ) : summaryError ? (
                            <div className="error-state-mini">
                                <p>{summaryError}</p>
                            </div>
                        ) : trendView === 'table' ? (
                            renderDailyUserTable()
                        ) : (
                            renderTrendChart()
                        )}
                    </div>
                </div>

                {/* Top Active Users */}
                <div className="analytics-card glass-panel flex-grow-1">
                    <div className="analytics-card-header">
                        <h4>Top Active Accounts</h4>
                    </div>
                    <div className="analytics-card-body ranking-body">
                        {summaryLoading ? (
                            <div className="loading-state-mini">
                                <RefreshCw className="spin" size={24} />
                                <p>Loading user rankings...</p>
                            </div>
                        ) : summaryError ? (
                            <div className="error-state-mini">
                                <p>{summaryError}</p>
                            </div>
                        ) : !summary?.topUsers || summary.topUsers.length === 0 ? (
                            <p className="no-data-text">No active users recorded.</p>
                        ) : (
                            <div className="top-users-list">
                                {summary.topUsers.map((user, idx) => (
                                    <div key={idx} className="top-user-item">
                                        <div className="user-rank-badge">{idx + 1}</div>
                                        <div className="user-details">
                                            <span className="user-email-text" title={user.email}>{user.name || user.email}</span>
                                            <span className="user-subtext">{user.name ? `${user.email} • ` : ''}username: {user.username || 'N/A'}</span>
                                        </div>
                                        <div className="user-meta">
                                            <span className="user-count-badge">{user.count} actions</span>
                                            <span className="user-last-active">
                                                Last: {new Date(user.last_active).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* User Directory: Logged In vs Not Logged In Yet */}
            <div className="audit-log-card glass-panel" style={{ marginBottom: '2rem' }}>
                <div className="audit-log-header" style={{ flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                        <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                            <Users size={18} />
                            <span>Production User Directory & Login Audit</span>
                        </h4>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            Full audit of all registered accounts: who has signed in vs. who has not logged in yet.
                        </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        {/* Filter Tabs */}
                        <div className="filter-pill-group">
                            <button 
                                type="button" 
                                className={`filter-pill ${userFilter === 'all' ? 'active' : ''}`}
                                onClick={() => setUserFilter('all')}
                            >
                                All ({usersStatus?.totalUsers ?? 0})
                            </button>
                            <button 
                                type="button" 
                                className={`filter-pill green ${userFilter === 'logged_in' ? 'active' : ''}`}
                                onClick={() => setUserFilter('logged_in')}
                            >
                                <span className="pill-dot green"></span>
                                Logged In ({usersStatus?.loggedInCount ?? 0})
                            </button>
                            <button 
                                type="button" 
                                className={`filter-pill amber ${userFilter === 'not_logged_in' ? 'active' : ''}`}
                                onClick={() => setUserFilter('not_logged_in')}
                            >
                                <span className="pill-dot amber"></span>
                                Not Logged In ({usersStatus?.notLoggedInCount ?? 0})
                            </button>
                        </div>

                        {/* Search Input */}
                        <div className="search-input-wrapper" style={{ width: '220px' }}>
                            <Search size={15} className="search-icon" />
                            <input
                                type="text"
                                className="search-input"
                                placeholder="Filter users..."
                                value={userSearch}
                                onChange={(e) => setUserSearch(e.target.value)}
                            />
                            {userSearch && (
                                <button type="button" className="search-clear-btn" onClick={() => setUserSearch('')}>
                                    &times;
                                </button>
                            )}
                        </div>

                        {/* CSV Export */}
                        <button 
                            type="button" 
                            className="btn btn-secondary" 
                            onClick={handleExportUsersCsv}
                            title="Export complete user directory to CSV"
                            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.85rem', fontSize: '0.85rem' }}
                        >
                            <Download size={15} />
                            <span>Export CSV</span>
                        </button>
                    </div>
                </div>

                <div className="audit-log-body">
                    {usersStatusLoading ? (
                        <div className="loading-state-table">
                            <RefreshCw className="spin" size={32} />
                            <p>Loading production user directory...</p>
                        </div>
                    ) : usersStatusError ? (
                        <div className="error-state-table">
                            <p>Failed to load users audit: {usersStatusError}</p>
                        </div>
                    ) : filteredUsers.length === 0 ? (
                        <div className="empty-state-table">
                            <p>No matching users found for "{userSearch}" in this filter.</p>
                        </div>
                    ) : (
                        <div className="table-wrapper">
                            <table className="audit-table">
                                <thead>
                                    <tr>
                                        <th>User / Name</th>
                                        <th>Email Address</th>
                                        <th>Username</th>
                                        <th>Role</th>
                                        <th>Login Status</th>
                                        <th>Actions</th>
                                        <th>First Login</th>
                                        <th>Last Active</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredUsers.map((u, idx) => (
                                        <tr key={u.id || u.email || idx} className="log-row">
                                            <td className="col-user">
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                                    <div className={`user-avatar-badge ${u.status === 'LOGGED_IN' ? 'active' : 'inactive'}`}>
                                                        {u.fullName ? u.fullName.charAt(0).toUpperCase() : u.username?.charAt(0)?.toUpperCase() || 'U'}
                                                    </div>
                                                    <div>
                                                        <strong style={{ display: 'block', fontSize: '0.9rem' }}>{u.fullName || u.username}</strong>
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ fontSize: '0.88rem' }}>{u.email}</td>
                                            <td style={{ fontSize: '0.85rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{u.username}</td>
                                            <td>
                                                <span className={`role-tag ${u.role === 'admin' ? 'admin' : 'user'}`}>
                                                    {u.role ? u.role.toUpperCase() : 'USER'}
                                                </span>
                                            </td>
                                            <td>
                                                {u.status === 'LOGGED_IN' ? (
                                                    <span className="status-badge-custom logged-in">
                                                        <CheckCircle2 size={13} />
                                                        <span>Logged In</span>
                                                    </span>
                                                ) : (
                                                    <span className="status-badge-custom not-logged-in">
                                                        <Clock size={13} />
                                                        <span>Not Logged In Yet</span>
                                                    </span>
                                                )}
                                            </td>
                                            <td style={{ fontWeight: 600 }}>
                                                {u.activityCount > 0 ? (
                                                    <span className="activity-count-pill">{u.activityCount} ops</span>
                                                ) : (
                                                    <span style={{ color: 'var(--text-secondary)' }}>0</span>
                                                )}
                                            </td>
                                            <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                                {formatTimestamp(u.firstLogin)}
                                            </td>
                                            <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                                {formatTimestamp(u.lastLogin)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Detailed Log Table */}
            <div className="audit-log-card glass-panel">
                <div className="audit-log-header">
                    <h4>Operations Audit Trail Logs</h4>
                    
                    {/* Search Filters */}
                    <form className="log-search-form" onSubmit={handleSearchSubmit}>
                        <div className="search-input-wrapper">
                            <Search size={16} className="search-icon" />
                            <input
                                type="text"
                                className="search-input"
                                placeholder="Search by email, action..."
                                value={searchVal}
                                onChange={(e) => setSearchVal(e.target.value)}
                            />
                            {searchVal && (
                                <button type="button" className="search-clear-btn" onClick={handleSearchClear}>
                                    &times;
                                </button>
                            )}
                        </div>
                        <button type="submit" className="btn btn-primary search-submit-btn">
                            Search
                        </button>
                    </form>
                </div>

                <div className="audit-log-body">
                    {logsLoading ? (
                        <div className="loading-state-table">
                            <RefreshCw className="spin" size={32} />
                            <p>Loading activity logs...</p>
                        </div>
                    ) : logsError ? (
                        <div className="error-state-table">
                            <p>Failed to load logs: {logsError}</p>
                        </div>
                    ) : logs.length === 0 ? (
                        <div className="empty-state-table">
                            <p>No activity logs found. {activeSearch && 'Try adjusting your search criteria.'}</p>
                        </div>
                    ) : (
                        <div className="table-wrapper">
                            <table className="audit-table">
                                <thead>
                                    <tr>
                                        <th>Timestamp</th>
                                        <th>Account User</th>
                                        <th>Action Description</th>
                                        <th>IP Address</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {logs.map((log) => (
                                        <tr key={log.id} className="log-row">
                                            <td className="col-time">{formatTimestamp(log.createdAt || log.created_at)}</td>
                                            <td className="col-user">
                                                <div className="table-user-cell">
                                                    <span className="table-user-email">{log.name || log.email}</span>
                                                    <span className="table-user-name">{log.name ? `${log.email} • ` : ''}username: {log.username || 'N/A'}</span>
                                                </div>
                                            </td>
                                            <td className="col-action">
                                                <span className={`action-badge ${log.action.split(' ')[0].toLowerCase()}`}>
                                                    <span className="action-method">{log.action.split(' ')[0]}</span>
                                                    <span className="action-path">{log.action.substring(log.action.indexOf(' '))}</span>
                                                </span>
                                            </td>
                                            <td className="col-ip">{log.ip_address || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Table Pagination */}
                {!logsLoading && !logsError && logsTotalPages > 1 && (
                    <div className="audit-log-footer">
                        <span className="pagination-info">
                            Showing page <strong>{logsPage}</strong> of <strong>{logsTotalPages}</strong> ({logsTotal} operations total)
                        </span>
                        <div className="pagination-buttons">
                            <button 
                                className="btn btn-secondary btn-pagination" 
                                onClick={() => handlePageChange(logsPage - 1)}
                                disabled={logsPage === 1}
                            >
                                <ChevronLeft size={16} />
                                <span>Prev</span>
                            </button>
                            <button 
                                className="btn btn-secondary btn-pagination" 
                                onClick={() => handlePageChange(logsPage + 1)}
                                disabled={logsPage === logsTotalPages}
                            >
                                <span>Next</span>
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <style>{`
                /* Light Theme Overrides */
                [data-theme='light'] .glass-panel {
                    background: rgba(255, 255, 255, 0.6);
                    box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.05);
                }
                [data-theme='light'] .search-input {
                    background: rgba(255, 255, 255, 0.8);
                }
                [data-theme='light'] .top-user-item {
                    background: rgba(0, 0, 0, 0.02);
                }
                [data-theme='light'] .action-badge {
                    background: rgba(0, 0, 0, 0.03);
                }
                [data-theme='light'] .action-badge.get .action-method { color: #1d4ed8; }
                [data-theme='light'] .action-badge.post .action-method { color: #047857; }
                [data-theme='light'] .action-badge.put .action-method { color: #b45309; }
                [data-theme='light'] .action-badge.delete .action-method { color: #b91c1c; }
                [data-theme='light'] .grid-line {
                    stroke: rgba(0, 0, 0, 0.06);
                }
                [data-theme='light'] .log-row:hover {
                    background: rgba(0, 0, 0, 0.02);
                }
                [data-theme='light'] .card-icon-wrapper.purple { background: rgba(139, 92, 246, 0.1); color: #7c3aed; }
                [data-theme='light'] .card-icon-wrapper.blue { background: rgba(59, 130, 246, 0.1); color: #2563eb; }
                [data-theme='light'] .card-icon-wrapper.green { background: rgba(16, 185, 129, 0.1); color: #059669; }
                [data-theme='light'] .card-icon-wrapper.amber { background: rgba(245, 158, 11, 0.1); color: #d97706; }

                .text-green { color: #10b981; }
                .text-amber { color: #f59e0b; }
                .card-icon-wrapper.amber { background: rgba(245, 158, 11, 0.1); color: #f59e0b; }

                .filter-pill-group {
                    display: flex;
                    align-items: center;
                    background: rgba(0, 0, 0, 0.2);
                    padding: 0.25rem;
                    border-radius: 9999px;
                    border: 1px solid var(--border-color);
                    gap: 0.25rem;
                }
                [data-theme='light'] .filter-pill-group {
                    background: rgba(0, 0, 0, 0.04);
                }
                .filter-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    background: transparent;
                    border: none;
                    color: var(--text-secondary);
                    font-size: 0.8rem;
                    font-weight: 500;
                    padding: 0.35rem 0.75rem;
                    border-radius: 9999px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .filter-pill:hover {
                    color: var(--text-primary);
                    background: rgba(255, 255, 255, 0.05);
                }
                .filter-pill.active {
                    background: var(--accent-primary);
                    color: #fff;
                    font-weight: 600;
                }
                .pill-dot {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                }
                .pill-dot.green { background: #10b981; }
                .pill-dot.amber { background: #f59e0b; }

                .status-badge-custom {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.25rem 0.6rem;
                    border-radius: 9999px;
                    font-size: 0.75rem;
                    font-weight: 600;
                    letter-spacing: 0.02em;
                }
                .status-badge-custom.logged-in {
                    background: rgba(16, 185, 129, 0.12);
                    color: #10b981;
                    border: 1px solid rgba(16, 185, 129, 0.3);
                }
                .status-badge-custom.not-logged-in {
                    background: rgba(245, 158, 11, 0.12);
                    color: #f59e0b;
                    border: 1px solid rgba(245, 158, 11, 0.3);
                }

                .role-tag {
                    display: inline-block;
                    padding: 0.15rem 0.5rem;
                    border-radius: 4px;
                    font-size: 0.7rem;
                    font-weight: 700;
                    letter-spacing: 0.05em;
                }
                .role-tag.admin {
                    background: rgba(139, 92, 246, 0.15);
                    color: #8b5cf6;
                    border: 1px solid rgba(139, 92, 246, 0.3);
                }
                .role-tag.user {
                    background: rgba(100, 116, 139, 0.15);
                    color: var(--text-secondary);
                }

                .user-avatar-badge {
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.8rem;
                    font-weight: 700;
                }
                .user-avatar-badge.active {
                    background: rgba(16, 185, 129, 0.2);
                    color: #10b981;
                    border: 1px solid rgba(16, 185, 129, 0.4);
                }
                .user-avatar-badge.inactive {
                    background: rgba(148, 163, 184, 0.15);
                    color: var(--text-secondary);
                    border: 1px solid rgba(148, 163, 184, 0.3);
                }

                .activity-count-pill {
                    display: inline-block;
                    padding: 0.15rem 0.45rem;
                    background: rgba(59, 130, 246, 0.12);
                    color: #3b82f6;
                    border-radius: 4px;
                    font-size: 0.8rem;
                }

                .usage-dashboard-page {
                    max-width: 1200px;
                    margin: 0 auto;
                    padding: 1rem 0 2rem 0;
                }

                .page-header-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 2rem;
                    gap: 1rem;
                }

                .page-header-row h2 {
                    font-size: 1.75rem;
                    margin-bottom: 0.25rem;
                    font-weight: 700;
                    background: linear-gradient(to right, var(--accent-primary), var(--accent-secondary));
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                }

                .subtitle {
                    color: var(--text-secondary);
                    font-size: 0.95rem;
                }

                .glass-panel {
                    background: rgba(30, 41, 59, 0.4);
                    backdrop-filter: blur(16px);
                    border: 1px solid var(--border-color);
                    border-radius: var(--radius-lg);
                    box-shadow: var(--shadow-lg);
                    transition: all 0.3s;
                }

                .glass-panel:hover {
                    border-color: var(--border-focus);
                    box-shadow: var(--shadow-xl), 0 0 30px rgba(139, 92, 246, 0.05);
                }

                /* Stats Cards styling */
                .stats-cards-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
                    gap: 1.5rem;
                    margin-bottom: 2rem;
                }

                .metric-card {
                    display: flex;
                    align-items: center;
                    padding: 1.75rem;
                    gap: 1.25rem;
                }

                .card-icon-wrapper {
                    width: 54px;
                    height: 54px;
                    border-radius: 14px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }

                .card-icon-wrapper.purple { background: rgba(139, 92, 246, 0.15); color: #a78bfa; }
                .card-icon-wrapper.blue { background: rgba(59, 130, 246, 0.15); color: #60a5fa; }
                .card-icon-wrapper.green { background: rgba(16, 185, 129, 0.15); color: #34d399; }

                .card-info {
                    display: flex;
                    flex-direction: column;
                }

                .card-title {
                    font-size: 0.85rem;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    color: var(--text-muted);
                    font-weight: 700;
                }

                .card-value {
                    font-size: 2rem;
                    font-weight: 800;
                    color: var(--text-primary);
                    margin: 0.15rem 0;
                    line-height: 1.1;
                }

                .card-subtext {
                    font-size: 0.75rem;
                    color: var(--text-secondary);
                }

                /* Analytics layout styling */
                .analytics-grid {
                    display: flex;
                    gap: 1.5rem;
                    margin-bottom: 2rem;
                    flex-wrap: wrap;
                }

                .flex-grow-1 { flex: 1 1 350px; }
                .flex-grow-2 { flex: 2 2 550px; }

                .analytics-card {
                    padding: 1.5rem;
                    display: flex;
                    flex-direction: column;
                }

                .analytics-card-header {
                    margin-bottom: 1.5rem;
                    border-bottom: 1px solid var(--border-color);
                    padding-bottom: 0.75rem;
                }

                .analytics-card-header h4 {
                    font-size: 1.05rem;
                    font-weight: 700;
                    color: var(--text-primary);
                }

                .analytics-card-body {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                }

                /* Visual Chart styles */
                .chart-body {
                    justify-content: center;
                    align-items: center;
                    min-height: 220px;
                }

                .chart-container-inner {
                    width: 100%;
                    overflow-x: auto;
                }

                .trend-svg {
                    width: 100%;
                    min-width: 480px;
                    display: block;
                }

                .grid-line {
                    stroke: rgba(255, 255, 255, 0.04);
                    stroke-width: 1;
                    stroke-dasharray: 4;
                }

                .grid-label {
                    fill: var(--text-muted);
                    font-size: 0.7rem;
                    font-weight: 600;
                }

                .chart-rect {
                    transition: height 0.5s ease-out, y 0.5s ease-out, opacity 0.2s;
                    opacity: 0.85;
                }

                .chart-bar-group:hover .chart-rect {
                    opacity: 1;
                    filter: drop-shadow(0 0 8px var(--accent-glow));
                }

                .bar-value {
                    fill: var(--text-primary);
                    font-size: 0.75rem;
                    font-weight: 700;
                    opacity: 0;
                    transition: opacity 0.2s;
                }

                .chart-bar-group:hover .bar-value {
                    opacity: 1;
                }

                .bar-label {
                    fill: var(--text-secondary);
                    font-size: 0.7rem;
                    font-weight: 600;
                }

                /* Top active users ranking styling */
                .top-users-list {
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                }

                .top-user-item {
                    display: flex;
                    align-items: center;
                    background: rgba(255, 255, 255, 0.02);
                    border: 1px solid var(--border-color);
                    border-radius: var(--radius-sm);
                    padding: 0.75rem 1rem;
                    gap: 0.75rem;
                    transition: border-color 0.2s;
                }

                .top-user-item:hover {
                    border-color: var(--border-focus);
                }

                .user-rank-badge {
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    background: var(--bg-tertiary);
                    border: 1px solid var(--border-color);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.85rem;
                    font-weight: 700;
                    color: var(--accent-secondary);
                }

                .user-details {
                    display: flex;
                    flex-direction: column;
                    flex: 1;
                    min-width: 0;
                }

                .user-email-text {
                    font-size: 0.85rem;
                    font-weight: 600;
                    color: var(--text-primary);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .user-subtext {
                    font-size: 0.7rem;
                    color: var(--text-muted);
                }

                .user-meta {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                    gap: 0.15rem;
                }

                .user-count-badge {
                    font-size: 0.75rem;
                    background: rgba(139, 92, 246, 0.1);
                    color: var(--accent-primary);
                    border: 1px solid rgba(139, 92, 246, 0.2);
                    padding: 2px 8px;
                    border-radius: 99px;
                    font-weight: 600;
                }

                .user-last-active {
                    font-size: 0.65rem;
                    color: var(--text-muted);
                }

                /* Audit logs table styling */
                .audit-log-card {
                    display: flex;
                    flex-direction: column;
                    padding: 1.5rem;
                }

                .audit-log-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 1rem;
                    margin-bottom: 1.5rem;
                    border-bottom: 1px solid var(--border-color);
                    padding-bottom: 1rem;
                }

                .audit-log-header h4 {
                    font-size: 1.15rem;
                    font-weight: 700;
                }

                .log-search-form {
                    display: flex;
                    gap: 0.5rem;
                    align-items: center;
                }

                .search-input-wrapper {
                    position: relative;
                    display: flex;
                    align-items: center;
                }

                .search-icon {
                    position: absolute;
                    left: 10px;
                    color: var(--text-muted);
                    pointer-events: none;
                }

                .search-input {
                    background: rgba(15, 23, 42, 0.4);
                    border: 1px solid var(--border-color);
                    color: var(--text-primary);
                    padding: 0.5rem 2rem 0.5rem 2.25rem;
                    border-radius: var(--radius-sm);
                    font-size: 0.85rem;
                    outline: none;
                    width: 220px;
                    transition: all 0.2s;
                }

                .search-input:focus {
                    border-color: var(--border-focus);
                    box-shadow: 0 0 8px rgba(139, 92, 246, 0.2);
                }

                .search-clear-btn {
                    position: absolute;
                    right: 8px;
                    background: none;
                    border: none;
                    color: var(--text-muted);
                    font-size: 1.1rem;
                    cursor: pointer;
                }

                .search-clear-btn:hover {
                    color: var(--text-primary);
                }

                .search-submit-btn {
                    padding: 0.5rem 1rem;
                    font-size: 0.85rem;
                }

                .table-wrapper {
                    width: 100%;
                    overflow-x: auto;
                }

                .audit-table {
                    width: 100%;
                    border-collapse: collapse;
                    text-align: left;
                    font-size: 0.9rem;
                }

                .audit-table th {
                    border-bottom: 2px solid var(--border-color);
                    padding: 0.75rem 1rem;
                    color: var(--text-muted);
                    font-weight: 700;
                    text-transform: uppercase;
                    font-size: 0.75rem;
                    letter-spacing: 0.5px;
                }

                .audit-table td {
                    padding: 0.85rem 1rem;
                    border-bottom: 1px solid var(--border-color);
                    vertical-align: middle;
                }

                .log-row {
                    transition: background 0.15s;
                }

                .log-row:hover {
                    background: rgba(255, 255, 255, 0.01);
                }

                .col-time {
                    white-space: nowrap;
                    font-family: monospace;
                    font-size: 0.8rem;
                    color: var(--text-secondary);
                }

                .table-user-cell {
                    display: flex;
                    flex-direction: column;
                }

                .table-user-email {
                    font-weight: 600;
                    color: var(--text-primary);
                }

                .table-user-name {
                    font-size: 0.75rem;
                    color: var(--text-muted);
                }

                .col-action {
                    font-family: monospace;
                }

                .action-badge {
                    display: inline-flex;
                    align-items: center;
                    border-radius: 6px;
                    padding: 3px 8px;
                    font-size: 0.75rem;
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid var(--border-color);
                    max-width: 500px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .action-method {
                    font-weight: 700;
                    margin-right: 6px;
                    text-transform: uppercase;
                }

                /* Method colorings */
                .action-badge.get .action-method { color: #60a5fa; }
                .action-badge.post .action-method { color: #34d399; }
                .action-badge.put .action-method { color: #fbbf24; }
                .action-badge.delete .action-method { color: #f87171; }

                .action-path {
                    color: var(--text-secondary);
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .col-ip {
                    font-family: monospace;
                    font-size: 0.8rem;
                    color: var(--text-muted);
                }

                /* Pagination Footer styles */
                .audit-log-footer {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-top: 1.5rem;
                    padding-top: 1rem;
                    border-top: 1px solid var(--border-color);
                    flex-wrap: wrap;
                    gap: 1rem;
                }

                .pagination-info {
                    font-size: 0.8rem;
                    color: var(--text-secondary);
                }

                .pagination-buttons {
                    display: flex;
                    gap: 0.5rem;
                }

                .btn-pagination {
                    padding: 0.45rem 1rem;
                    font-size: 0.8rem;
                }

                /* Mini States */
                .loading-state-mini, .error-state-mini, .loading-state-table, .error-state-table, .empty-state-table {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    padding: 2.5rem;
                    text-align: center;
                    color: var(--text-secondary);
                }

                .loading-state-table, .error-state-table, .empty-state-table {
                    min-height: 200px;
                }

                .empty-chart {
                    height: 100%;
                    min-height: 180px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: var(--text-muted);
                    font-size: 0.85rem;
                }

                .no-data-text {
                    color: var(--text-secondary);
                    font-size: 0.85rem;
                }

                .trend-header-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    flex-wrap: wrap;
                    gap: 0.75rem;
                }

                .trend-user-select {
                    background: rgba(15, 23, 42, 0.55);
                    border: 1px solid var(--border-color);
                    color: var(--text-primary);
                    padding: 0.35rem 0.6rem;
                    border-radius: var(--radius-sm);
                    font-size: 0.78rem;
                    outline: none;
                    max-width: 190px;
                    cursor: pointer;
                }

                [data-theme='light'] .trend-user-select {
                    background: rgba(255, 255, 255, 0.9);
                }

                .bar-value-always {
                    fill: var(--text-primary);
                    font-size: 0.7rem;
                    font-weight: 700;
                }

                .bar-users-label {
                    fill: var(--text-muted);
                    font-size: 0.62rem;
                    font-weight: 500;
                }

                .bar-users-label.active {
                    fill: #34d399;
                    font-weight: 600;
                }

                [data-theme='light'] .bar-users-label.active {
                    fill: #059669;
                }

                .trend-hover-summary {
                    margin-top: 0.5rem;
                    padding: 0.6rem 0.85rem;
                    border-radius: var(--radius-sm);
                    background: rgba(15, 23, 42, 0.35);
                    border: 1px solid var(--border-color);
                    min-height: 40px;
                    display: flex;
                    align-items: center;
                    font-size: 0.78rem;
                    color: var(--text-secondary);
                }

                [data-theme='light'] .trend-hover-summary {
                    background: rgba(0, 0, 0, 0.03);
                }

                .hover-detail-row {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 0.45rem;
                    width: 100%;
                }

                .hover-detail-date {
                    font-weight: 700;
                    color: var(--text-primary);
                }

                .hover-user-chips {
                    display: inline-flex;
                    flex-wrap: wrap;
                    gap: 0.4rem;
                    margin-left: 0.25rem;
                }

                .hover-user-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 0.12rem 0.45rem;
                    border-radius: 9999px;
                    background: rgba(255, 255, 255, 0.05);
                    border: 1px solid var(--border-color);
                    font-size: 0.72rem;
                    color: var(--text-primary);
                }

                .hover-hint-text {
                    color: var(--text-muted);
                    font-size: 0.76rem;
                }

                .trend-legend {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 0.45rem;
                    margin-top: 0.75rem;
                }

                .legend-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.25rem 0.6rem;
                    border-radius: 9999px;
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid var(--border-color);
                    color: var(--text-secondary);
                    font-size: 0.75rem;
                    cursor: pointer;
                    transition: all 0.2s;
                }

                .legend-chip:hover {
                    border-color: var(--border-focus);
                    color: var(--text-primary);
                }

                .legend-chip.active {
                    background: rgba(139, 92, 246, 0.16);
                    border-color: var(--accent-primary);
                    color: var(--text-primary);
                    font-weight: 600;
                }

                .legend-chip.static {
                    cursor: default;
                }

                .legend-dot {
                    width: 8px;
                    height: 8px;
                    border-radius: 50%;
                    display: inline-block;
                }

                .legend-name {
                    max-width: 140px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .legend-count {
                    font-weight: 700;
                    color: var(--text-primary);
                }

                .daily-matrix-table th,
                .daily-matrix-table td {
                    padding: 0.55rem 0.5rem;
                    font-size: 0.8rem;
                }

                .matrix-summary-row td {
                    border-top: 2px solid var(--border-color);
                    border-bottom: none;
                    background: rgba(255, 255, 255, 0.02);
                    padding-top: 0.65rem;
                    padding-bottom: 0.65rem;
                }

                .spin {
                    animation: spin 1s linear infinite;
                }
                @keyframes spin {
                    100% { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
};

export default UsageDashboard;
