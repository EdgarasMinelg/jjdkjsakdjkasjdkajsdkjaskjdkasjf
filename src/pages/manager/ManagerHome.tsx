// src/pages/manager/ManagerHome.tsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Calendar,
  CalendarCheck,
  Download,
  Clock,
  AlertTriangle,
  CheckCircle,
  BarChart3,
  Zap,
  Target,
  Building2,
  Shield,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { calculateProgress } from '../../lib/calculateProgress';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { CleaningStatus } from '../../lib/constants';

// -----------------------------
// Types
// -----------------------------
interface BriefAddress {
  id: string;
  address: string;
  created_at: string;
}

interface BriefEntry {
  teamName: string;
  jobAddresses: BriefAddress[];
}

interface CompletionData {
  jobId: string;
  address: string;
  completion: number;
  checkedPercent: number;
  surveyor: string | null;
  endDate: string;
  endStatus: CleaningStatus;
}

interface UpcomingJob {
  id: string;
  address: string;
  team_name: string | null;
  end_date: string;
}

// -----------------------------
// DailyBriefWidget
// -----------------------------
function DailyBriefWidget({
  date,
  briefs,
  completionData,
}: {
  date: Date;
  briefs: BriefEntry[];
  completionData: CompletionData[];
}) {
  const navigate = useNavigate();

  const handleDownload = () => {
    const content = briefs
      .map(
        (brief) =>
          `${brief.teamName}\n${brief.jobAddresses
            .map((j) => j.address)
            .join('\n')}`
      )
      .join('\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-brief-${date.toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center space-x-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/20">
              <Calendar className="h-6 w-6 text-primary" />
            </div>
            <h2 className="text-2xl font-bold text-white">Daily Brief</h2>
          </div>
          <p className="text-slate-400">
            {date.toLocaleDateString('en-GB', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={handleDownload}
          leftIcon={<Download size={18} />}
          className="text-primary hover:bg-primary/10 border border-primary/20"
        >
          Export
        </Button>
      </div>

      {briefs.length === 0 ? (
        <div className="text-center py-12">
          <Building2 className="h-12 w-12 text-slate-600 mx-auto mb-4" />
          <p className="text-slate-400">No active teams today</p>
        </div>
      ) : (
        <div className="space-y-6">
          {briefs.map((brief, bi) => (
            <div
              key={bi}
              className="bg-slate-800/50 rounded-xl p-4 border border-slate-700"
            >
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-2 rounded-lg bg-primary/20">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-lg font-semibold text-white">
                  {brief.teamName}
                </h3>
                <span className="px-3 py-1 bg-slate-700 rounded-full text-xs text-slate-300">
                  {brief.jobAddresses.length} jobs
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm table-fixed">
                  <colgroup>
                    <col style={{ width: '40%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-slate-700">
                      {['Address', '💯%', '✅%', '👤', '📅', '🧹'].map((h) => (
                        <th
                          key={h}
                          className="px-3 py-2 text-slate-300 font-medium text-left"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {brief.jobAddresses.map((job, ji) => {
                      const entry = completionData.find(
                        (c) => c.jobId === job.id
                      );
                      const completion = entry?.completion ?? 0;
                      const checkedPercent = entry?.checkedPercent ?? 0;
                      const surveyor = entry?.surveyor ?? '';
                      const endDate = entry?.endDate
                        ? new Date(entry.endDate).toLocaleDateString('en-GB')
                        : '';
                      const endStatus: CleaningStatus =
                        (entry as any)?.endStatus ?? 'Cleaning In Progress';

                      const broomColour = (() => {
                        switch (endStatus) {
                          case 'Cleaned':
                            return 'text-emerald-400';
                          case 'Cleaning In Progress':
                            return 'text-amber-400';
                          case 'To Be Cleaned':
                            return 'text-yellow-400';
                          case 'To Be Cleaned (B/W)':
                            return 'text-sky-400';
                          default:
                            return 'text-red-400';
                        }
                      })();

                      const compColor =
                        completion === 100
                          ? 'text-emerald-400'
                          : completion === 90
                          ? 'text-yellow-400'
                          : 'text-red-400';

                      const checkColor =
                        checkedPercent === 100
                          ? 'text-emerald-400'
                          : 'text-red-400';

                      return (
                        <tr
                          key={ji}
                          onClick={() =>
                            navigate(`/manager/job-details/${job.id}`)
                          }
                          className="cursor-pointer hover:bg-slate-700/50 transition-colors border-b border-slate-800"
                        >
                          <td className="px-3 py-3 text-primary font-medium">
                            {job.address}
                          </td>
                          <td className={`px-3 py-3 font-bold ${compColor}`}>
                            {completion}%
                          </td>
                          <td className={`px-3 py-3 font-bold ${checkColor}`}>
                            {checkedPercent}%
                          </td>
                          <td className="px-3 py-3 text-white">
                            {surveyor}
                          </td>
                          <td className="px-3 py-3 text-slate-400">
                            {endDate}
                          </td>
                          <td className={`px-3 py-3 font-medium ${broomColour}`}>
                            {endStatus}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// -----------------------------
// UpcomingEndDatesWidget
// -----------------------------
function UpcomingEndDatesWidget({
  jobs,
  onJobClick,
}: {
  jobs: UpcomingJob[];
  onJobClick?: (jobId: string) => void;
}) {
  const sorted = [...jobs].sort(
    (a, b) => new Date(a.end_date).getTime() - new Date(b.end_date).getTime()
  );

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
      <div className="flex items-center space-x-3 mb-6">
        <div className="p-2 rounded-lg bg-primary/20">
          <CalendarCheck className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-xl font-bold text-white">Upcoming Deadlines</h2>
      </div>

      <div className="space-y-3">
        {sorted.length === 0 ? (
          <div className="text-center py-8">
            <Target className="h-10 w-10 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">No upcoming deadlines</p>
          </div>
        ) : (
          sorted.map((job, i) => {
            const daysUntil = Math.ceil(
              (new Date(job.end_date).getTime() - Date.now()) /
                (1000 * 60 * 60 * 24)
            );
            const isUrgent = daysUntil <= 3;
            const isOverdue = daysUntil < 0;

            return (
              <div
                key={i}
                onClick={() => onJobClick?.(job.id)}
                className={`
                  p-4 rounded-xl border cursor-pointer transition-all duration-200
                  hover:scale-[1.02] hover:shadow-lg
                  ${
                    isOverdue
                      ? 'bg-red-900/20 border-red-500/30 hover:border-red-500/50'
                      : isUrgent
                      ? 'bg-amber-900/20 border-amber-500/30 hover:border-amber-500/50'
                      : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
                  }
                `}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-white truncate mb-1">
                      {job.address}
                    </h3>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-400">
                        {job.team_name || 'Unassigned'}
                      </span>
                      <div className="flex items-center space-x-2">
                        <span
                          className={`font-medium ${
                            isOverdue
                              ? 'text-red-400'
                              : isUrgent
                              ? 'text-amber-400'
                              : 'text-primary'
                          }`}
                        >
                          {new Date(job.end_date).toLocaleDateString(
                            'en-GB'
                          )}
                        </span>
                        {(isOverdue || isUrgent) && (
                          <AlertTriangle
                            className={`h-4 w-4 ${
                              isOverdue ? 'text-red-400' : 'text-amber-400'
                            }`}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// -----------------------------
// MonthlyJobCountWidget
// -----------------------------
function MonthlyJobCountWidget({
  year,
  month,
}: {
  year: string;
  month: string;
}) {
  const [jobCounts, setJobCounts] = useState<Record<string, number>>({});
  const [loadingCounts, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data: types, error } = await supabase
          .storage
          .from('job-images')
          .list(`${year}/${month}/`);
        if (error) throw error;

        const counts: Record<string, number> = {};
        for (const t of types || []) {
          const { data: sub, error: subErr } = await supabase
            .storage
            .from('job-images')
            .list(`${year}/${month}/${t.name}/`);
          counts[t.name] = subErr ? 0 : sub?.length ?? 0;
        }
        setJobCounts(counts);
      } catch {
        toast.error('Failed to load monthly counts');
      } finally {
        setLoading(false);
      }
    })();
  }, [year, month]);

  const totalJobs = Object.values(jobCounts).reduce((sum, c) => sum + c, 0);

  return (
    <div>
      {loadingCounts ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner size="md" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-center p-4 bg-slate-800/50 rounded-xl border border-slate-700">
            <div className="text-3xl font-bold text-primary mb-1">
              {totalJobs}
            </div>
            <div className="text-sm text-slate-400">Total Jobs</div>
          </div>
          <div className="space-y-3">
            {Object.entries(jobCounts).map(([type, count]) => (
              <div
                key={type}
                className="flex items-center justify-between p-3 bg-slate-800/30 rounded-lg"
              >
                <span className="font-medium text-white">{type}</span>
                <span className="px-3 py-1 bg-primary/20 text-primary rounded-full text-sm font-bold">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------
// ManagerHome
// -----------------------------
export function ManagerHome() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [upcomingJobs, setUpcomingJobs] = useState<UpcomingJob[]>([]);
  const [dailyBriefs, setDailyBriefs] = useState<BriefEntry[]>([]);
  const [pendingExtras, setPending] = useState<
    { jobId: string; address: string; codeCount: number }[]
  >([]);
  const [completionData, setCompletion] = useState<CompletionData[]>([]);

  // “Show more” state
  const [showAllPendingExtras, setShowAllPendingExtras] = useState(false);
  const [showAllCleaningAllocations, setShowAllCleaningAllocations] = useState(false);

  // Items needing allocation
  const toBeAllocated = completionData.filter(
    (c) =>
      c.endStatus === 'To Be Cleaned' ||
      c.endStatus === 'To Be Cleaned (B/W)'
  );

  // Year & month selectors
  const today = new Date();
  const [selectedYear, setYear] = useState(today.getFullYear().toString());
  const [selectedMonth, setMonth] = useState(
    ('0' + (today.getMonth() + 1)).slice(-2)
  );
  const yearOptions = ['2023','2024','2025','2026','2027','2028','2029','2030'];
  const monthOptions = [
    { value: '01', label: 'January' }, { value: '02', label: 'February' },
    { value: '03', label: 'March' },   { value: '04', label: 'April'   },
    { value: '05', label: 'May'   },   { value: '06', label: 'June'    },
    { value: '07', label: 'July'  },   { value: '08', label: 'August'  },
    { value: '09', label: 'September'},{ value: '10', label: 'October' },
    { value: '11', label: 'November' },{ value: '12', label: 'December'}
  ];

  // Fetchers
  async function fetchUpcomingJobs() {
    try {
      const { data } = await supabase
        .from('liveboard')
        .select(`job_id,
          jobs(id,address,end_date,
            jobs_teams(teams(team_name))
          )`)
        .order('end_date', { foreignTable: 'jobs', ascending: true })
        .limit(5);
      setUpcomingJobs(
        (data || []).map((r) => ({
          id: r.job_id,
          address: r.jobs.address,
          team_name: r.jobs_teams?.[0]?.teams?.team_name ?? null,
          end_date: r.jobs.end_date,
        }))
      );
    } catch {
      toast.error('Failed to load upcoming jobs');
    }
  }

  async function fetchDailyBriefs() {
    try {
      const PAGE = 1000;
      let from = 0;
      let all: any[] = [];
      while (true) {
        const { data } = await supabase
          .from('sor_code_assignments')
          .select(`job_id,teams(team_name),jobs(address,status,created_at)`)
          .not('jobs.status','eq','completed')
          .order('created_at',{ foreignTable:'jobs', ascending:false })
          .range(from, from + PAGE - 1);
        if (!data?.length) break;
        all.push(...data);
        if (data.length < PAGE) break;
        from += PAGE;
      }
      const m = new Map<string, BriefAddress[]>();
      all.forEach((r) => {
        const team = r.teams?.team_name ?? 'Unknown Team';
        const entry: BriefAddress = {
          id: r.job_id,
          address: r.jobs?.address || '',
          created_at: r.jobs?.created_at || '',
        };
        if (!m.has(team)) m.set(team, []);
        m.get(team)!.push(entry);
      });
      const briefs = Array.from(m.entries())
        .map(([team, addrs]) => {
          const unique = addrs.filter(
            (a, i) => addrs.findIndex((x) => x.id === a.id) === i
          );
          unique.sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
          );
          return { teamName: team, jobAddresses: unique };
        })
        .sort((a, b) => a.teamName.localeCompare(b.teamName));
      setDailyBriefs(briefs);
    } catch {
      toast.error('Failed to load daily briefs');
    }
  }

  async function fetchPendingExtras() {
    try {
      const { data } = await supabase
        .from('extra_work_submissions')
        .select(`job_id,jobs!extra_work_submissions_job_id_fkey(address)`)
        .ilike('status','pending');
      const m = new Map<string, { address: string; count: number }>();
      data?.forEach((i) => {
        const id = i.job_id;
        const addr = i.jobs?.address || 'Unknown';
        if (!m.has(id)) m.set(id, { address: addr, count: 1 });
        else m.get(id)!.count++;
      });
      setPending(
        Array.from(m.entries()).map(([jobId, { address, count }]) => ({
          jobId,
          address,
          codeCount: count,
        }))
      );
    } catch {
      toast.error('Failed to load pending extras');
    }
  }

  async function fetchJobCompletions() {
    try {
      const { data: activeRows } = await supabase
        .from('liveboard')
        .select('job_id');
      const activeIds = (activeRows ?? []).map((r) => r.job_id);
      if (!activeIds.length) {
        setCompletion([]);
        return;
      }
      const { data: jobs } = await supabase
        .from('jobs')
        .select('id,address,surveyor,end_date,endjobstatus')
        .in('id', activeIds);
      if (!jobs) return;

      const arr = await Promise.all(
        jobs.map(async (job) => {
          const { completion, checkedPercent } = await calculateProgress(
            job.id
          );
          return {
            jobId: job.id,
            address: job.address,
            completion,
            checkedPercent,
            surveyor: job.surveyor,
            endDate: job.end_date,
            endStatus: job.endjobstatus as CleaningStatus,
          };
        })
      );
      setCompletion(arr);
    } catch {
      toast.error('Failed to load job metrics');
    }
  }

  useEffect(() => {
    Promise.all([
      fetchUpcomingJobs(),
      fetchDailyBriefs(),
      fetchPendingExtras(),
      fetchJobCompletions(),
    ]).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className="text-slate-400">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-3 px-6 py-3 bg-slate-800/50 rounded-full border border-slate-700 backdrop-blur-sm">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-slate-300 font-medium">RSC HQ</span>
          </div>
        </div>

        {/* Top Alerts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Awaiting Approval */}
          <div className="bg-gradient-to-br from-amber-900/20 to-amber-800/10 border border-amber-500/30 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-2 rounded-lg bg-amber-500/20">
                <Clock className="h-6 w-6 text-amber-400" />
              </div>
              <h2 className="text-xl font-bold text-white">Awaiting Approval</h2>
              <span className="px-3 py-1 bg-amber-500/20 text-amber-400 rounded-full text-sm font-bold">
                {pendingExtras.length}
              </span>
            </div>
            {pendingExtras.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
                <p className="text-slate-400">All extras approved</p>
              </div>
            ) : (
              <div className="space-y-3">
                {(showAllPendingExtras
                  ? pendingExtras
                  : pendingExtras.slice(0, 3)
                ).map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => navigate(`/manager/job-details/${item.jobId}`)}
                    className="p-4 bg-slate-800/50 rounded-xl hover:bg-slate-700/50 transition-colors cursor-pointer border border-slate-700"
                  >
                    <p className="font-medium text-white mb-1">{item.address}</p>
                    <p className="text-sm text-amber-400">
                      {item.codeCount} pending extra{item.codeCount !== 1 ? 's' : ''}
                    </p>
                  </div>
                ))}
                {!showAllPendingExtras && pendingExtras.length > 3 && (
                  <p
                    className="text-center text-slate-400 text-sm cursor-pointer"
                    onClick={() => setShowAllPendingExtras(true)}
                  >
                    +{pendingExtras.length - 3} more items
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Cleaning To Be Allocated */}
          <div className="bg-gradient-to-br from-blue-900/20 to-blue-800/10 border border-blue-500/30 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-2 rounded-lg bg-blue-500/20">
                <Zap className="h-6 w-6 text-blue-400" />
              </div>
              <h2 className="text-xl font-bold text-white">
                Cleaning To Be Allocated
              </h2>
            </div>
            {toBeAllocated.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
                <p className="text-slate-400">Nothing waiting</p>
              </div>
            ) : (
              <div className="space-y-3">
                {(showAllCleaningAllocations
                  ? toBeAllocated
                  : toBeAllocated.slice(0, 3)
                ).map((c, idx) => (
                  <div
                    key={idx}
                    onClick={() => navigate(`/manager/job-details/${c.jobId}`)}
                    className="p-4 bg-slate-800/50 rounded-xl hover:bg-slate-700/50 transition-colors cursor-pointer border border-slate-700"
                  >
                    <p className="font-medium text-white mb-1">{c.address}</p>
                    <p className="text-sm text-blue-400">{c.endStatus}</p>
                  </div>
                ))}
                {!showAllCleaningAllocations && toBeAllocated.length > 3 && (
                  <p
                    className="text-center text-slate-400 text-sm cursor-pointer"
                    onClick={() => setShowAllCleaningAllocations(true)}
                  >
                    +{toBeAllocated.length - 3} more items
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Daily Brief */}
        <DailyBriefWidget
          date={new Date()}
          briefs={dailyBriefs}
          completionData={completionData}
        />

        {/* Bottom Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upcoming Deadlines */}
          <UpcomingEndDatesWidget
            jobs={upcomingJobs}
            onJobClick={(id) => navigate(`/manager/job-details/${id}`)}
          />

          {/* Period Analysis */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-2 rounded-lg bg-primary/20">
                <BarChart3 className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-xl font-bold text-white">Period Analysis</h2>
            </div>

            <div className="flex space-x-3 mb-4">
              <select
                value={selectedYear}
                onChange={(e) => setYear(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-primary transition"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                value={selectedMonth}
                onChange={(e) => setMonth(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-primary transition"
              >
                {monthOptions.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <MonthlyJobCountWidget year={selectedYear} month={selectedMonth} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default ManagerHome;
