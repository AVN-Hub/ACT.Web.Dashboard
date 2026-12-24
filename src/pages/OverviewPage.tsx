import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckSquare,
  Layers,
  RefreshCw,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  AdminPage,
  AttendanceRecord,
  Batch,
  ClassRecord,
  DailySchedule,
  FeeRecord,
  NotificationRecord,
  TestRecord,
  UserProfile,
} from '../types/database';
import { Badge, Button, Card, PageLoader } from '../components/ui';
import { useTheme } from '../context/ThemeContext';
import {
  formatCurrency,
  formatMonthDay,
  formatRelativeTime,
  getIstDateOffset,
  getIstDateString,
  normalizePhoneKey,
} from '../lib/utils';

const PIE_COLORS = ['#8E7CF0', '#8AC985', '#FCD574', '#FFAEC6', '#60A5FA', '#FB923C'];

export const OverviewPage: React.FC<{ onNavigate: (p: AdminPage) => void }> = ({ onNavigate }) => {
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [tests, setTests] = useState<TestRecord[]>([]);
  const [schedules, setSchedules] = useState<DailySchedule[]>([]);
  const [recentNotifs, setRecentNotifs] = useState<NotificationRecord[]>([]);

  const today = getIstDateString();
  const fourteenDaysAgo = getIstDateOffset(-13);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, bRes, cRes, aRes, fRes, tRes, scRes, nRes] = await Promise.all([
        supabase.from('users').select('*').eq('role', 'student').eq('is_active', true),
        supabase.from('batches').select('*').order('name'),
        supabase.from('classes').select('*').order('name'),
        supabase.from('attendance').select('*').gte('date', fourteenDaysAgo).lte('date', today),
        supabase.from('fees').select('*').order('due_date', { ascending: false }).limit(1000),
        supabase.from('tests').select('*').order('test_date', { ascending: false }).limit(8),
        supabase.from('daily_schedules').select('*').eq('date', today),
        supabase.from('notifications').select('*').is('student_id', null).order('created_at', { ascending: false }).limit(6),
      ]);
      setStudents((sRes.data as UserProfile[]) ?? []);
      setBatches((bRes.data as Batch[]) ?? []);
      setClasses((cRes.data as ClassRecord[]) ?? []);
      setAttendance((aRes.data as AttendanceRecord[]) ?? []);
      setFees((fRes.data as FeeRecord[]) ?? []);
      setTests((tRes.data as TestRecord[]) ?? []);
      setSchedules((scRes.data as DailySchedule[]) ?? []);
      setRecentNotifs((nRes.data as NotificationRecord[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, [fourteenDaysAgo, today]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageLoader label="Loading analytics overview..." />;

  // KPI calculations
  const parentPhones = new Set(
    students.map((s) => normalizePhoneKey(s.phone) || `single:${s.id}`)
  );
  const activeStudentIds = new Set(students.map((s) => s.id));
  const todayAtt = attendance.filter((a) => a.date === today);
  const todayPresent = todayAtt.filter((a) => a.status === 'present').length;
  const attRate = todayAtt.length > 0 ? Math.round((todayPresent / todayAtt.length) * 100) : 0;

  const activeFees = fees.filter((f) => activeStudentIds.has(f.student_id));
  const pendingFees = activeFees.filter((f) => f.status === 'pending');
  const paidFees = activeFees.filter((f) => f.status === 'paid');
  const pendingTotal = pendingFees.reduce((s, f) => s + Number(f.amount), 0);
  const paidTotal = paidFees.reduce((s, f) => s + Number(f.amount), 0);
  const overdueCount = pendingFees.filter((f) => f.due_date < today).length;
  const scheduleExceptions = schedules.filter((s) => s.status !== 'normal');

  // 14-day Attendance Trend
  const attTrend: { date: string; Present: number; Absent: number }[] = [];
  for (let i = -13; i <= 0; i++) {
    const d = getIstDateOffset(i);
    const dayRows = attendance.filter((a) => a.date === d);
    attTrend.push({
      date: formatMonthDay(d),
      Present: dayRows.filter((a) => a.status === 'present').length,
      Absent: dayRows.filter((a) => a.status === 'absent').length,
    });
  }

  // Fee Breakdown by period label (top 6)
  const feeGroup = new Map<string, { label: string; Paid: number; Pending: number }>();
  for (const f of activeFees) {
    const key = f.period_label;
    const prev = feeGroup.get(key) ?? { label: key, Paid: 0, Pending: 0 };
    if (f.status === 'paid') prev.Paid += Number(f.amount);
    else prev.Pending += Number(f.amount);
    feeGroup.set(key, prev);
  }
  const feeChartData = Array.from(feeGroup.values()).slice(0, 6).reverse();

  // Class Distribution Pie
  const classCountMap = new Map<string, number>();
  for (const s of students) {
    const k = s.class_name ? `Class ${s.class_name}` : 'Unassigned';
    classCountMap.set(k, (classCountMap.get(k) ?? 0) + 1);
  }
  const pieData = Array.from(classCountMap.entries()).map(([name, value]) => ({ name, value }));

  // Test Stats Chart
  const testChartData = [...tests]
    .reverse()
    .map((t) => ({
      name: `${t.subject} (${t.class_name})`,
      Avg: Number(t.section_avg ?? 0),
      High: Number(t.section_high ?? 0),
      Low: Number(t.section_low ?? 0),
    }));

  const gridColor = isDark ? '#323443' : '#E5E6EE';
  const tickColor = isDark ? '#888B9F' : '#717488';
  const tooltipStyle = {
    backgroundColor: isDark ? '#23242E' : '#FFFFFF',
    borderColor: isDark ? '#404356' : '#E5E6EE',
    borderRadius: 12,
    color: isDark ? '#F8F8FA' : '#1A1B23',
    fontSize: 12,
  };

  const kpis = [
    {
      label: 'Active Students',
      value: students.length,
      sub: `${parentPhones.size} parent families`,
      icon: Users,
      pastel: 'bg-[#8E7CF0] text-[#15161E]',
      onClick: () => onNavigate('parents'),
    },
    {
      label: "Today's Attendance",
      value: todayAtt.length > 0 ? `${attRate}%` : '—',
      sub: `${todayPresent} present / ${todayAtt.length} marked`,
      icon: CheckSquare,
      pastel: 'bg-[#8AC985] text-[#15161E]',
      onClick: () => onNavigate('attendance'),
    },
    {
      label: 'Pending Fees',
      value: formatCurrency(pendingTotal),
      sub: `${pendingFees.length} entries · ${overdueCount} overdue`,
      icon: AlertTriangle,
      pastel: 'bg-[#FFAEC6] text-[#15161E]',
      onClick: () => onNavigate('fees'),
    },
    {
      label: 'Collected Fees',
      value: formatCurrency(paidTotal),
      sub: `${paidFees.length} paid receipts`,
      icon: Wallet,
      pastel: 'bg-[#FCD574] text-[#15161E]',
      onClick: () => onNavigate('fees'),
    },
    {
      label: 'Classes & Batches',
      value: `${classes.length} / ${batches.length}`,
      sub: `${scheduleExceptions.length} schedule change(s) today`,
      icon: Layers,
      pastel: 'bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-color)]',
      onClick: () => onNavigate('settings'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">Center Performance & Analytics</h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Real-time snapshot of attendance, fee collections, student strength, and test scores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => onNavigate('attendance')}>
            <CheckSquare className="h-3.5 w-3.5" />
            Take Attendance
          </Button>
          <Button variant="butter" size="sm" onClick={() => onNavigate('notices')}>
            Post Notice
          </Button>
        </div>
      </div>

      {/* KPI Pastel Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              onClick={k.onClick}
              className={`group rounded-2xl p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg ${k.pastel}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold opacity-75">{k.label}</span>
                <Icon className="h-4 w-4 opacity-80" />
              </div>
              <p className="tabular-nums mt-3 text-2xl font-black tracking-tight">{k.value}</p>
              <p className="mt-1 flex items-center justify-between text-[11px] font-semibold opacity-75">
                <span className="truncate">{k.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:opacity-100" />
              </p>
            </button>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">14-Day Attendance Trend</h3>
              <p className="text-xs text-[var(--text-muted)]">Present vs Absent marks across all sessions</p>
            </div>
            <Badge label="Last 14 days" tone="sage" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={attTrend}>
                <defs>
                  <linearGradient id="presentFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8AC985" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8AC985" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="absentFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FFAEC6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#FFAEC6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="date" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="Present" stroke="#8AC985" strokeWidth={2.5} fill="url(#presentFill)" />
                <Area type="monotone" dataKey="Absent" stroke="#FFAEC6" strokeWidth={2.5} fill="url(#absentFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold">Students by Class</h3>
            <p className="text-xs text-[var(--text-muted)]">Active enrollment breakdown</p>
          </div>
          {pieData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[var(--text-muted)]">No students yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {pieData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">Fee Collection vs Pending</h3>
              <p className="text-xs text-[var(--text-muted)]">Grouped by billing period (₹)</p>
            </div>
            <Badge label="INR" tone="butter" />
          </div>
          {feeChartData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[var(--text-muted)]">No fee records yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={feeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(val: number) => formatCurrency(val)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Paid" fill="#8AC985" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="Pending" fill="#FFAEC6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">Recent Test Score Stats</h3>
              <p className="text-xs text-[var(--text-muted)]">Average, Highest & Lowest per test</p>
            </div>
            <Trophy className="h-4 w-4 text-[#FCD574]" />
          </div>
          {testChartData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[var(--text-muted)]">No published tests yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={testChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Avg" fill="#8E7CF0" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="High" fill="#8AC985" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Low" fill="#FCD574" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Bottom: Today's schedule exceptions + recent activity */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <CalendarClock className="h-4 w-4 text-[#8E7CF0]" />
              Today&apos;s Schedule Exceptions
            </h3>
            <button
              onClick={() => onNavigate('schedule')}
              className="text-xs font-bold text-[#5E4ED8] hover:underline dark:text-[#9D8CF7]"
            >
              Manage ›
            </button>
          </div>
          {scheduleExceptions.length === 0 ? (
            <p className="rounded-xl bg-[#EAF6E9] px-4 py-3 text-xs font-semibold text-[#2E7330] dark:bg-[#203122] dark:text-[#8AC985]">
              All batches are running on their regular schedule today.
            </p>
          ) : (
            <div className="space-y-2.5">
              {scheduleExceptions.map((sc) => {
                const batchName = batches.find((b) => b.id === sc.batch_id)?.name ?? 'Batch';
                return (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-alt)] px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-bold">
                        {batchName} ({sc.session})
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {sc.custom_message || 'Timing updated'}
                      </p>
                    </div>
                    <Badge
                      label={sc.status === 'cancelled' ? 'Cancelled' : 'Rescheduled'}
                      tone={sc.status === 'cancelled' ? 'blush' : 'butter'}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Admin Activity</h3>
            <button
              onClick={() => onNavigate('notifications')}
              className="text-xs font-bold text-[#5E4ED8] hover:underline dark:text-[#9D8CF7]"
            >
              View inbox ›
            </button>
          </div>
          {recentNotifs.length === 0 ? (
            <p className="py-4 text-xs text-[var(--text-muted)]">No activity logged yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-color)]">
              {recentNotifs.map((n) => (
                <div key={n.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{n.title}</p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">{n.body}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                    {formatRelativeTime(n.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
