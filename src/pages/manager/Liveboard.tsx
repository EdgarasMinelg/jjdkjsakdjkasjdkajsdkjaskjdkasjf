import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Maximize2, Minimize2, MoreVertical, X, Shield, Activity, TrendingUp, Building2 } from 'lucide-react';

import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { supabase } from '../../lib/supabase';
import { calculateProgress } from '../../lib/calculateProgress';   // 🆕 add
import type { Database } from '../../lib/database.types';

// ────────────────────────────────────────────────────────────
//  Types
// ────────────────────────────────────────────────────────────
type LiveboardEntry = Database['public']['Tables']['liveboard']['Row'] & {
  teams: { team_name: string } | null;
  jobs: {
    address: string;
    end_date: string | null;
    surveyor: string | null;
  } | null;
};

export interface ExtendedLiveboardEntry extends LiveboardEntry {
  assigned_teams?: string[];
  progress: number;
  days: string; // filled from Σ(specification.trukme × quantity)
}

type TeamRow = Database['public']['Tables']['teams']['Row'];

export interface JobSorCode {
  id: string;
  sor_code: string;
  location: string;
  code_number: number;
}

export interface SorCodeAssignment {
  job_id: string;
  team_id: string | null;
  spec_id: string | null;
  teams?: { team_name: string } | null;
  sor_code: string;
}

interface ColumnDef {
  label: string;
  key: string;
  width: string;
  minWidth: string;
}

// ────────────────────────────────────────────────────────────
//  Helpers
// ────────────────────────────────────────────────────────────

/**
 * Σ(trukme × quantity) over all rows for the job where code_omitted ≠ 'O';
 * convert minutes → hours → 8-hour days; 2 decimal places.
 */
async function calculateDaysFromSpecs(jobId: string): Promise<string> {
  const { data, error } = await supabase
    .from('specification')
    .select('trukme, quantity, code_omitted')
    .eq('job_id', jobId);

  if (error) {
    console.error('calculateDaysFromSpecs', error);
    return '0.00';
  }
  if (!data?.length) return '0.00';

  const usable = data.filter(row => row.code_omitted !== 'O');
  if (!usable.length) return '0.00';

  const totalMinutes = usable.reduce(
    (sum, row: { trukme: number | null; quantity: number | null }) =>
      sum + (row.trukme ?? 0) * (row.quantity ?? 0),
    0
  );
  const days = totalMinutes / 60 / 8;
  return days.toFixed(2);
}

// Enhanced Stats Card Component
function StatsCard({
  title,
  value,
  icon,
  trend,
  onClick,
  className = '',
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  trend?: string;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div
      onClick={onClick}
      className={`
        bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 
        rounded-2xl p-6 backdrop-blur-sm cursor-pointer
        hover:shadow-2xl transition-all duration-300
        transform hover:-translate-y-1 ${className}
      `}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-400 text-sm mb-2">{title}</p>
          <h3 className="text-3xl font-bold text-white mb-1">{value}</h3>
          {trend && (
            <div className="flex items-center space-x-1">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <p className="text-emerald-400 text-sm">{trend}</p>
            </div>
          )}
        </div>
        <div className="p-3 rounded-xl bg-primary/20">
          {icon}
        </div>
      </div>
    </div>
  );
}

// Enhanced Modal Component
function EnhancedModal({ isOpen, onClose, title, children }: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-50 p-4">
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-y-auto backdrop-blur-sm">
        <div className="flex items-center justify-between p-6 border-b border-slate-700">
          <h2 className="text-xl font-bold text-white">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-700 rounded-lg transition-colors text-slate-400 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6">
          {children}
        </div>
      </div>
    </div>
  );
}

// Animated Row Component for Full Screen Mode
function AnimatedTableRow({ 
  entry, 
  columns, 
  onAddressClick, 
  onTeamClick, 
  getDaysOnSite, 
  getDiffDays,
  isVisible = true 
}: {
  entry: ExtendedLiveboardEntry;
  columns: ColumnDef[];
  onAddressClick: () => void;
  onTeamClick: () => void;
  getDaysOnSite: (op?: string) => number | null;
  getDiffDays: (tcd?: string) => number | null;
  isVisible?: boolean;
}) {
  const addr = entry.jobs?.address || 'N/A';
  const days = entry.days;
  const op = entry.op_start || 'N/A';
  const onSite = entry.op_start && getDaysOnSite(entry.op_start);
  const el = entry.el_cert || 'N/A';
  const asb = entry.asb || 'N/A';
  const cm = entry.comp_em || 'N/A';
  const st = entry.status || 'N/A';
  const br = entry.brief || 'N/A';
  const sv = entry.jobs?.surveyor || 'N/A';
  const tcd = entry.jobs?.end_date
    ? new Date(entry.jobs.end_date).toISOString().slice(0, 10)
    : 'N/A';
  const diff = entry.jobs?.end_date && getDiffDays(entry.jobs.end_date);
  const prog = entry.progress;
  
  const progClr =
    prog === 100 ? 'text-emerald-400' : prog === 90 ? 'text-amber-400' : 'text-red-400';
  const diffClr =
    diff != null
      ? diff < 0 ? 'text-red-400' : diff <= 3 ? 'text-amber-400' : 'text-emerald-400'
      : '';

  return (
    <tr 
      className={`
        border-b border-slate-800 hover:bg-slate-800/30 transition-all duration-500 text-xs
        ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}
      `}
      style={{
        transform: isVisible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.5s ease-in-out'
      }}
    >
      {/* Teams */}
      <td
        className="p-2 text-center cursor-pointer border-r border-slate-800 truncate text-white hover:text-primary transition-colors"
        onClick={onTeamClick}
        title={entry.assigned_teams?.join(', ') || 'N/A'}
      >
        {entry.assigned_teams?.join(', ') || 'N/A'}
      </td>

      {/* Address */}
      <td className="p-2 text-center border-r border-slate-800">
        <button
          onClick={onAddressClick}
          className="text-primary no-underline cursor-pointer truncate w-full hover:text-primary/80 transition-colors"
          title={addr}
        >
          {addr}
        </button>
      </td>

      {/* Days */}
      <td className="p-2 text-center border-r border-slate-800 text-white">
        {days}
      </td>

      {/* OP START */}
      <td
  className="p-2 text-center border-r border-slate-800 cursor-pointer hover:text-primary/80 transition-colors"
  onClick={() => handleOpenUpdateModal(entry)}
>
        <div className="truncate text-white" title={op}>
          {op}
        </div>
        {onSite != null && (
          <div className="text-xs text-slate-400">({onSite})</div>
        )}
      </td>

      {/* EL CERT */}
      <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={el}
  onClick={() => handleOpenUpdateModal(entry)}
>
        {el}
      </td>

      {/* ASB */}
      <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={asb}
  onClick={() => handleOpenUpdateModal(entry)}
>
        {asb}
      </td>

      {/* COMP EM */}
      <td className="p-2 text-center border-r border-slate-800 truncate text-white" title={cm}>
        {cm}
      </td>

      {/* Status */}
      <td className="p-2 text-center border-r border-slate-800 truncate text-white" title={st}>
        {st}
      </td>

      {/* Brief */}
      <td className="p-2 text-center border-r border-slate-800 truncate text-white" title={br}>
        {br}
      </td>

      {/* Surveyor */}
      <td className="p-2 text-center border-r border-slate-800 truncate text-white" title={sv}>
        {sv}
      </td>

      {/* TCD */}
      <td className="p-2 text-center border-r border-slate-800">
        <div className="truncate text-white" title={tcd}>
          {tcd}
        </div>
        {diff != null && (
          <div className={`${diffClr} text-xs`}>({diff})</div>
        )}
      </td>

      {/* Completion % */}
      <td className={`p-2 text-center border-r border-slate-800 ${progClr} font-medium`}>
        {prog}%
      </td>
    </tr>
  );
}

// ────────────────────────────────────────────────────────────
//  Component
// ────────────────────────────────────────────────────────────
export function Liveboard() {
  const navigate = useNavigate();

  // main state
  const [entries, setEntries] = useState<ExtendedLiveboardEntry[]>([]);
  const [teamsList, setTeamsList] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Animation state for full screen
  const [currentPage, setCurrentPage] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const animationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const itemsPerPage = 8; // Show 8 rows at a time in full screen

  // modal / action state
  const [selectedEntry, setSelectedEntry] =
    useState<ExtendedLiveboardEntry | null>(null);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // update-form state
  const [updatedEntry, setUpdatedEntry] = useState<
    Partial<ExtendedLiveboardEntry>
  >({});
  const [updatedTCD, setUpdatedTCD] = useState<string>('');

  // multi-team / SOR assignment
  const [jobSorCodes, setJobSorCodes] = useState<JobSorCode[]>([]);
  const [teamSorAssignments, setTeamSorAssignments] = useState<
    Record<string, string[]>
  >({});
  const [collapsedTeams, setCollapsedTeams] = useState<
    Record<string, boolean>
  >({});

  // ────────── Filter rows (moved up and memoized) ────────── //
  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const teams = (e.assigned_teams || []).join(' ').toLowerCase();
      const addr = (e.jobs?.address || '').toLowerCase();
      const term = searchTerm.toLowerCase();
      return teams.includes(term) || addr.includes(term);
    });
  }, [entries, searchTerm]);

  // Define responsive columns with optimized widths
  const columns: ColumnDef[] = [
    { label: 'Team(s)', key: 'teams', width: '12%', minWidth: '120px' },
    { label: 'Address', key: 'address', width: '15%', minWidth: '140px' },
    { label: 'Days', key: 'days', width: '6%', minWidth: '60px' },
    { label: 'OP START', key: 'op_start', width: '8%', minWidth: '80px' },
    { label: 'EL CERT', key: 'el_cert', width: '7%', minWidth: '70px' },
    { label: 'ASB', key: 'asb', width: '6%', minWidth: '60px' },
    { label: 'COMP EM', key: 'comp_em', width: '7%', minWidth: '70px' },
    { label: 'Status', key: 'status', width: '8%', minWidth: '80px' },
    { label: 'Brief', key: 'brief', width: '8%', minWidth: '80px' },
    { label: 'Surveyor', key: 'surveyor', width: '8%', minWidth: '80px' },
    { label: 'TCD', key: 'tcd', width: '7%', minWidth: '70px' },
    { label: '%', key: 'completion', width: '5%', minWidth: '50px' },
    ...(isFullScreen ? [] : [{ label: 'Actions', key: 'actions', width: '3%', minWidth: '40px' }])
  ];

  // ────────── Lifecycle ────────── //
  useEffect(() => {
    fetchLiveboardData();
    fetchTeams();
    document.addEventListener('fullscreenchange', handleFullScreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', handleFullScreenChange);
  }, []);

  // ────────── Full Screen Animation Effect ────────── //
  useEffect(() => {
    if (isFullScreen && filteredEntries.length > itemsPerPage) {
      // Start animation cycle
      animationIntervalRef.current = setInterval(() => {
        setIsAnimating(true);
        
        setTimeout(() => {
          setCurrentPage(prev => {
            const totalPages = Math.ceil(filteredEntries.length / itemsPerPage);
            return (prev + 1) % totalPages;
          });
          setIsAnimating(false);
        }, 500); // Half second for fade out, then switch
        
      }, 5000); // Switch every 5 seconds
    } else {
      // Clear animation when not in full screen
      if (animationIntervalRef.current) {
        clearInterval(animationIntervalRef.current);
        animationIntervalRef.current = null;
      }
      setCurrentPage(0);
      setIsAnimating(false);
    }

    return () => {
      if (animationIntervalRef.current) {
        clearInterval(animationIntervalRef.current);
      }
    };
  }, [isFullScreen, filteredEntries.length]);

  // ────────── Fetch data ────────── //
  const fetchLiveboardData = async () => {
    try {
      setLoading(true);

      const { data: lbData, error: lbError } = await supabase
        .from('liveboard')
        .select(`
          id, job_id, team_id, op_start, el_cert, asb, comp_em,
          status, brief, progress, last_updated,
          teams:team_id ( team_name ),
          jobs:job_id ( address, end_date, surveyor )
        `)
        .order('last_updated', { ascending: false });

      if (lbError) throw lbError;

      async function fetchAssignedTeams(jobId: string): Promise<string[]> {
        const { data, error } = await supabase
          .from('sor_code_assignments')
          .select('teams ( team_name )')
          .eq('job_id', jobId);
        if (error || !data) return [];
        return Array.from(
          new Set(
            data
              .map(r => r.teams?.team_name)
              .filter((n): n is string => Boolean(n))
          )
        );
      }

      const final: ExtendedLiveboardEntry[] = await Promise.all(
        (lbData || []).map(async row => {
          const assigned = await fetchAssignedTeams(row.job_id);
          const { completion: progress } = await calculateProgress(row.job_id);
          const days = await calculateDaysFromSpecs(row.job_id);
          return { ...row, assigned_teams: assigned, progress, days };
        })
      );

      setEntries(final);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to fetch liveboard'
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchTeams = async () => {
    try {
      const { data, error } = await supabase.from('teams').select('*');
      if (error) throw error;
      setTeamsList(data || []);
    } catch (err) {
      console.error('Error fetching teams', err);
    }
  };

  // ────────── Full-screen helpers ────────── //
  const handleFullScreenChange = () =>
    setIsFullScreen(Boolean(document.fullscreenElement));
  const toggleFullScreen = async () => {
    const el = document.getElementById('liveboard-table');
    if (!document.fullscreenElement && el) await el.requestFullscreen();
    else await document.exitFullscreen();
  };

  // ────────── Context-menu helpers ────────── //
  const handleActionClick = (entry: ExtendedLiveboardEntry) => {
    setSelectedEntry(entry);
    setShowActionMenu(true);
  };
  const handleViewJobDetails = () => {
    if (selectedEntry?.job_id)
      navigate(`/manager/job-details/${selectedEntry.job_id}`);
    setShowActionMenu(false);
  };
  const handleViewFileGenerator = () => {
    if (selectedEntry?.job_id)
      navigate(`/manager/jobs/${selectedEntry.job_id}/generate-files`);
    setShowActionMenu(false);
  };

  // ────────── Open Update modal ────────── //
  const handleOpenUpdateModal = (entryParam?: ExtendedLiveboardEntry) => {
    const entry = entryParam || selectedEntry;
    if (!entry) return;

    setSelectedEntry(entry);
    setUpdatedEntry({
      ...entry,
      op_start: entry.op_start || '',
      el_cert: entry.el_cert || '',
      asb: entry.asb || '',
      comp_em: entry.comp_em || '',
      status: entry.status || '',
      brief: entry.brief || '',
      surveyor: entry.jobs?.surveyor || '',
    });
    setUpdatedTCD(
      entry.jobs?.end_date
        ? new Date(entry.jobs.end_date).toISOString().slice(0, 10)
        : ''
    );

    loadJobSorCodes(entry.job_id);
    loadTeamSorAssignments(entry.job_id);
    setCollapsedTeams({});
    setShowActionMenu(false);
    setShowUpdateModal(true);
  };

  // ────────── Delete modal helpers ────────── //
  const handleOpenDeleteModal = () => {
    setShowActionMenu(false);
    setShowDeleteModal(true);
  };

  const handleRemoveJob = async () => {
    if (!selectedEntry) return;
    try {
      const { error } = await supabase
        .from('liveboard')
        .delete()
        .eq('id', selectedEntry.id);
      if (error) throw error;
      await fetchLiveboardData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove job');
    } finally {
      setShowDeleteModal(false);
      setSelectedEntry(null);
    }
  };

  // ────────── Spec / SOR helpers ────────── //
  const loadJobSorCodes = async (jobId: string) => {
    const { data, error } = await supabase
      .from('specification')
      .select('id, sor_code, location, code_number, code_omitted')
      .eq('job_id', jobId);
    if (error) console.error(error);
// only keep specs where code_omitted !== 'O'
const usable = (data || []).filter(row => row.code_omitted !== 'O');
setJobSorCodes(usable);
  };

  const loadTeamSorAssignments = async (jobId: string) => {
    const { data, error } = await supabase
      .from('sor_code_assignments')
      .select('team_id, spec_id')
      .eq('job_id', jobId);
    if (error) {
      console.error(error);
      return;
    }
    const map: Record<string, string[]> = {};
    data?.forEach(r => {
      if (!r.team_id || !r.spec_id) return;
      map[r.team_id] ||= [];
      map[r.team_id].push(r.spec_id);
    });
    setTeamSorAssignments(map);
  };

  // ────────── Save changes (modal confirm) ────────── //
  const handleSaveChanges = async () => {
    if (!selectedEntry) return;

    const liveboardId = selectedEntry.id;
    let opStartToUpd = updatedEntry.op_start;

    const anyAssigned = Object.values(teamSorAssignments).some(
      s => s.length > 0
    );
    if ((!selectedEntry.op_start || selectedEntry.op_start === '') && anyAssigned)
      opStartToUpd = new Date().toISOString().slice(0, 10);

    try {
      // 1️⃣ liveboard
      const { error: updErr } = await supabase
        .from('liveboard')
        .update({
          asb: updatedEntry.asb,
          el_cert: updatedEntry.el_cert,
          comp_em: updatedEntry.comp_em,
          status: updatedEntry.status,
          brief: updatedEntry.brief,
          op_start: opStartToUpd,
        })
        .eq('id', liveboardId);
      if (updErr) throw updErr;

      // 2️⃣ jobs (end_date, surveyor, all_teams)
      if (selectedEntry.job_id) {
        const jobId = selectedEntry.job_id;

        const { data: jobData, error: fetchErr } = await supabase
          .from('jobs')
          .select('all_teams')
          .eq('id', jobId)
          .single();
        if (fetchErr) throw fetchErr;

        const existing = jobData?.all_teams
          ? jobData.all_teams.split(',').map(t => t.trim())
          : [];

        const currentTeamIds = Object.entries(teamSorAssignments)
          .filter(([, arr]) => arr.length)
          .map(([id]) => id);
        const currentTeams = teamsList
          .filter(t => currentTeamIds.includes(t.id))
          .map(t => t.team_name);

        const merged = Array.from(new Set([...existing, ...currentTeams]));
        const allTeamsString = merged.join(', ');

        const { error: jobErr } = await supabase
          .from('jobs')
          .update({
            end_date: updatedTCD,
            surveyor: updatedEntry.surveyor,
            all_teams: allTeamsString,
          })
          .eq('id', jobId);
        if (jobErr) throw jobErr;
      }

      // 3️⃣ rebuild SOR → team assignments
      if (selectedEntry.job_id) {
        const jobId = selectedEntry.job_id;

        const { error: delErr } = await supabase
          .from('sor_code_assignments')
          .delete()
          .eq('job_id', jobId);
        if (delErr) throw delErr;

        const toInsert: {
          job_id: string;
          team_id: string;
          spec_id: string;
          sor_code: string;
        }[] = [];

        Object.entries(teamSorAssignments).forEach(([teamId, specIds]) => {
          specIds.forEach(specId => {
            const codeTxt = jobSorCodes.find(c => c.id === specId)?.sor_code || '';
            toInsert.push({ job_id: jobId, team_id: teamId, spec_id: specId, sor_code: codeTxt });
          });
        });

        if (toInsert.length) {
          const { error: insErr } = await supabase
            .from('sor_code_assignments')
            .insert(toInsert);
          if (insErr) throw insErr;
        }
      }

      await fetchLiveboardData();
      setShowUpdateModal(false);
      setSelectedEntry(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    }
  };

  // ────────── Misc helpers ────────── //
  const getDaysOnSite = (op?: string) =>
    op ? Math.floor((Date.now() - +new Date(op)) / 86_400_000) : null;
  const getDiffDays = (tcd?: string) =>
    tcd ? Math.ceil((+new Date(tcd) - Date.now()) / 86_400_000) : null;

  // ────────── Early UI branches ────────── //
  if (loading) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-center h-64">
            <div className="text-center space-y-4">
              <LoadingSpinner size="lg" />
              <p className="text-slate-400">Loading liveboard...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center p-4">
            <p className="text-red-500">Error: {error}</p>
            <Button onClick={fetchLiveboardData} className="mt-4">
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Calculate stats - Updated to 3 fields
  const totalJobs = filteredEntries.length;
  const completedJobs = filteredEntries.filter(e => e.progress === 100).length;
  const inProgressJobs = totalJobs - completedJobs; // All remaining jobs (total - completed)

  // Get current page entries for full screen animation
  const getCurrentPageEntries = () => {
    if (!isFullScreen || filteredEntries.length <= itemsPerPage) {
      return filteredEntries;
    }
    const startIndex = currentPage * itemsPerPage;
    return filteredEntries.slice(startIndex, startIndex + itemsPerPage);
  };

  const currentEntries = getCurrentPageEntries();
  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage);

  // ────────────────────────────────────────────────────────────
  //  Render
  // ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-3 px-6 py-3 bg-slate-800/50 rounded-full border border-slate-700 backdrop-blur-sm">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-slate-300 font-medium">Live Operations Board</span>
          </div>
        </div>

        {/* Stats Overview - Updated to 3 cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatsCard
            title="Total Jobs"
            value={totalJobs.toString()}
            icon={<Building2 className="h-6 w-6 text-primary" />}
          />
          <StatsCard
            title="Completed"
            value={completedJobs.toString()}
            icon={<Activity className="h-6 w-6 text-emerald-400" />}
            trend={totalJobs > 0 ? `${Math.round((completedJobs / totalJobs) * 100)}% complete` : undefined}
          />
          <StatsCard
            title="In Progress"
            value={inProgressJobs.toString()}
            icon={<TrendingUp className="h-6 w-6 text-amber-400" />}
          />
        </div>

        {/* Main Liveboard Section */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl backdrop-blur-sm overflow-hidden">
          {/* Controls */}
          <div className="flex items-center justify-between p-6 border-b border-slate-700">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-primary/20">
                <Activity className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-white">Live Operations</h2>
              {/* Show pagination info in full screen */}
              {isFullScreen && totalPages > 1 && (
                <div className="text-slate-400 text-sm">
                  Page {currentPage + 1} of {totalPages}
                </div>
              )}
            </div>
            <div className="flex items-center space-x-3">
              {!isFullScreen && (
                <div className="relative">
                  <Search
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400"
                    size={16}
                  />
                  <input
                    type="text"
                    placeholder="Search..."
                    className="pl-8 pr-4 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary transition w-48"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
              )}
              <Button
                variant="ghost"
                onClick={toggleFullScreen}
                leftIcon={
                  isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />
                }
                className="text-slate-300 hover:text-white hover:bg-slate-700/50"
              >
                {isFullScreen ? 'Exit' : 'Full Screen'}
              </Button>
            </div>
          </div>

          {/* Table wrapper */}
<div
  id="liveboard-table"
  className="overflow-hidden"
style={{
  /* push content further down in full screen */
  paddingTop:   isFullScreen ? '10vh' : '0',
  maxHeight:    isFullScreen ? '90vh' : '75vh',
  overflowY:    'auto'
}}

>
            <div className="overflow-x-auto">
              <table className="w-full table-fixed min-w-full">
                <thead className="sticky top-0 bg-slate-800/90 backdrop-blur-sm z-10">
                  <tr className="border-b border-slate-700">
                    {columns.map((col, i) => (
                      <th
                        key={col.key}
                        className="p-3 text-xs font-medium text-slate-300 text-center border-r border-slate-700 last:border-r-0"
                        style={{
                          width: col.width,
                          minWidth: col.minWidth,
                        }}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {isFullScreen ? (
                    // Animated rows for full screen
                    currentEntries.map((entry, index) => (
                      <AnimatedTableRow
                        key={entry.id}
                        entry={entry}
                        columns={columns}
                        onAddressClick={() => navigate(`/manager/job-details/${entry.job_id}`)}
                        onTeamClick={() => handleOpenUpdateModal(entry)}
                        getDaysOnSite={getDaysOnSite}
                        getDiffDays={getDiffDays}
                        isVisible={!isAnimating}
                      />
                    ))
                  ) : (
                    // Regular rows for normal view
                    filteredEntries.map(entry => {
                      const addr = entry.jobs?.address || 'N/A';
                      const days = entry.days;
                      const op = entry.op_start || 'N/A';
                      const onSite = entry.op_start && getDaysOnSite(entry.op_start);
                      const el = entry.el_cert || 'N/A';
                      const asb = entry.asb || 'N/A';
                      const cm = entry.comp_em || 'N/A';
                      const st = entry.status || 'N/A';
                      const br = entry.brief || 'N/A';
                      const sv = entry.jobs?.surveyor || 'N/A';
                      const tcd = entry.jobs?.end_date
                        ? new Date(entry.jobs.end_date).toISOString().slice(0, 10)
                        : 'N/A';
                      const diff =
                        entry.jobs?.end_date && getDiffDays(entry.jobs.end_date);
                      const prog = entry.progress;
                      const progClr =
                        prog === 100
                          ? 'text-emerald-400'
                          : prog === 90
                          ? 'text-amber-400'
                          : 'text-red-400';
                      const diffClr =
                        diff != null
                          ? diff < 0
                            ? 'text-red-400'
                            : diff <= 3
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                          : '';

                      return (
                        <tr className="border-b border-slate-800 hover:bg-slate-800/30 transition-colors text-xs" key={entry.id}>
                          {/* Teams */}
                          <td
                            className="p-2 text-center cursor-pointer border-r border-slate-800 truncate text-white hover:text-primary transition-colors"
                            onClick={() => handleOpenUpdateModal(entry)}
                            title={entry.assigned_teams?.join(', ') || 'N/A'}
                          >
                            {entry.assigned_teams?.join(', ') || 'N/A'}
                          </td>

                          {/* Address */}
                          <td className="p-2 text-center border-r border-slate-800">
                            <button
                              onClick={() =>
                                navigate(`/manager/job-details/${entry.job_id}`)
                              }
                              className="text-primary no-underline cursor-pointer truncate w-full hover:text-primary/80 transition-colors"
                              title={addr}
                            >
                              {addr}
                            </button>
                          </td>

                          {/* Days */}
                          <td className="p-2 text-center border-r border-slate-800 text-white">
                            {days}
                          </td>

                          {/* OP START */}
                          <td
  className="p-2 text-center border-r border-slate-800 cursor-pointer hover:text-primary/80 transition-colors"
  onClick={() => handleOpenUpdateModal(entry)}
>
                            <div className="truncate text-white" title={op}>
                              {op}
                            </div>
                            {isFullScreen && onSite != null && (
                              <div className="text-xs text-slate-400">({onSite})</div>
                            )}
                          </td>

                          {/* EL CERT */}
                          <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={el}
  onClick={() => handleOpenUpdateModal(entry)}
>
                            {el}
                          </td>

                          {/* ASB */}
                          <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={asb}
  onClick={() => handleOpenUpdateModal(entry)}
>
                            {asb}
                          </td>

                          {/* COMP EM */}
                          <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={cm}
  onClick={() => handleOpenUpdateModal(entry)}
>
                            {cm}
                          </td>

                          {/* Status */}
                          <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={st}
  onClick={() => handleOpenUpdateModal(entry)}
>
                            {st}
                          </td>

                          {/* Brief */}
                          <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={br}
  onClick={() => handleOpenUpdateModal(entry)}
>
                            {br}
                          </td>

                          {/* Surveyor */}
                          <td
  className="p-2 text-center border-r border-slate-800 truncate text-white cursor-pointer hover:text-primary/80 transition-colors"
  title={sv}
  onClick={() => handleOpenUpdateModal(entry)}
>
                            {sv}
                          </td>

                          {/* TCD */}
                          <td
  className="p-2 text-center border-r border-slate-800 cursor-pointer hover:text-primary/80 transition-colors"
  onClick={() => handleOpenUpdateModal(entry)}
>
                            <div className="truncate text-white" title={tcd}>
                              {tcd}
                            </div>
                            {isFullScreen && diff != null && (
                              <div className={`${diffClr} text-xs`}>({diff})</div>
                            )}
                          </td>

                          {/* Completion % */}
                          <td
                            className={`p-2 text-center border-r border-slate-800 ${progClr} font-medium`}
                          >
                            {prog}%
                          </td>

                          {/* Actions */}
                          {!isFullScreen && (
                            <td className="p-2 text-center relative">
                              <MoreVertical
                                size={14}
                                className="cursor-pointer mx-auto text-slate-400 hover:text-white transition-colors"
                                onClick={() => handleActionClick(entry)}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ────────── Action menu ────────── */}
        {showActionMenu && selectedEntry && (
          <EnhancedModal
            isOpen={showActionMenu}
            onClose={() => setShowActionMenu(false)}
            title="Job Actions"
          >
            <div className="space-y-3">
              <button
                onClick={handleViewJobDetails}
                className="w-full text-left px-4 py-3 hover:bg-slate-700/50 rounded-lg transition-colors text-white"
              >
                View Job Details
              </button>
              <button
                onClick={() => handleOpenUpdateModal()}
                className="w-full text-left px-4 py-3 hover:bg-slate-700/50 rounded-lg transition-colors text-white"
              >
                Update Liveboard
              </button>
              <button
                onClick={handleViewFileGenerator}
                className="w-full text-left px-4 py-3 hover:bg-slate-700/50 rounded-lg transition-colors text-white"
              >
                View File Generator
              </button>
              <button
                onClick={handleOpenDeleteModal}
                className="w-full text-left px-4 py-3 hover:bg-slate-700/50 rounded-lg transition-colors text-red-400"
              >
                Remove Job
              </button>
            </div>
          </EnhancedModal>
        )}

        {/* ────────── Update modal ────────── */}
        {showUpdateModal && selectedEntry && (
          <EnhancedModal
            isOpen={showUpdateModal}
            onClose={() => setShowUpdateModal(false)}
            title="Update Liveboard Entry"
          >
            {/* form grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormRow
                label="OP START"
                type="date"
                value={updatedEntry.op_start || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, op_start: v }))}
              />
              <FormRow
                label="EL CERT"
                type="text"
                value={updatedEntry.el_cert || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, el_cert: v }))}
              />
              <FormRow
                label="ASB"
                type="text"
                value={updatedEntry.asb || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, asb: v }))}
              />
              <FormRow
                label="COMP EM"
                type="text"
                value={updatedEntry.comp_em || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, comp_em: v }))}
              />
              <FormRow
                label="Status"
                type="text"
                value={updatedEntry.status || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, status: v }))}
              />
              <FormRow
                label="Brief"
                type="text"
                value={updatedEntry.brief || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, brief: v }))}
              />
              <FormRow
                label="Surveyor"
                type="text"
                value={updatedEntry.surveyor || ''}
                onChange={v => setUpdatedEntry(e => ({ ...e, surveyor: v }))}
              />
              <FormRow
                label="TCD"
                type="date"
                value={updatedTCD}
                onChange={setUpdatedTCD}
              />
            </div>

            {/* SOR assignments */}
            <div className="mt-6">
              <p className="text-sm text-slate-400 mb-4">
                Click a team to expand/collapse, then select which SOR codes the
                team will handle.
              </p>

              <div className="border border-slate-600 rounded-lg p-4 bg-slate-800/50 max-h-60 overflow-y-auto">
                {teamsList.map(team => {
                  const assigned = teamSorAssignments[team.id] || [];
                  const collapsed = collapsedTeams[team.id] === true;
                  const allSelected =
                    jobSorCodes.length > 0 &&
                    assigned.length === jobSorCodes.length;

                  return (
                    <div
                      key={team.id}
                      className="my-3 p-3 border border-slate-600 rounded-lg bg-slate-700/30"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedTeams(c => ({
                            ...c,
                            [team.id]: !c[team.id],
                          }))
                        }
                        className="w-full flex items-center justify-between font-semibold text-white hover:text-primary transition-colors"
                      >
                        <span>{team.team_name}</span>
                        <span>{collapsed ? '[-]' : '[+]'}</span>
                      </button>

                      {collapsed && (
                        <div className="pl-4 mt-3">
                          {jobSorCodes.length === 0 ? (
                            <p className="text-sm text-slate-400">
                              No SOR codes found for this job.
                            </p>
                          ) : (
                            <>
                              {/* Select all */}
                              <div className="flex items-center space-x-2 py-2">
                                <input
                                  type="checkbox"
                                  checked={allSelected}
                                  onChange={() => {
                                    const current =
                                      teamSorAssignments[team.id] || [];
                                    const all = jobSorCodes.map(c => c.id);
                                    setTeamSorAssignments(prev => ({
                                      ...prev,
                                      [team.id]:
                                        current.length === all.length ? [] : all,
                                    }));
                                  }}
                                  className="h-4 w-4 accent-primary"
                                />
                                <label className="text-white">Select All</label>
                              </div>

                              {[...jobSorCodes]
                                .sort(
                                  (a, b) =>
                                    (a.code_number ?? 0) - (b.code_number ?? 0)
                                )
                                .map(code => (
                                  <div
                                    key={code.id}
                                    className="flex items-center space-x-2 py-1"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={assigned.includes(code.id)}
                                      onChange={() => {
                                        setTeamSorAssignments(prev => {
                                          const cur = prev[team.id] || [];
                                          return {
                                            ...prev,
                                            [team.id]: cur.includes(code.id)
                                              ? cur.filter(i => i !== code.id)
                                              : [...cur, code.id],
                                          };
                                        });
                                      }}
                                      className="h-4 w-4 accent-primary"
                                    />
                                    <label className="text-white text-sm">
                                      {code.code_number} - {code.sor_code} –{' '}
                                      {code.location}
                                    </label>
                                  </div>
                                ))}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end space-x-3 mt-6">
              <Button
                variant="ghost"
                onClick={() => setShowUpdateModal(false)}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveChanges}
              >
                Confirm Changes
              </Button>
            </div>
          </EnhancedModal>
        )}

        {/* ────────── Delete confirm ────────── */}
        {showDeleteModal && selectedEntry && (
          <EnhancedModal
            isOpen={showDeleteModal}
            onClose={() => setShowDeleteModal(false)}
            title="Confirm Removal"
          >
            <div className="space-y-4">
              <p className="text-white">
                Are you sure you want to remove this job from Liveboard?
              </p>
              <div className="flex justify-end space-x-3 pt-4">
                <Button
                  variant="ghost"
                  onClick={() => setShowDeleteModal(false)}
                  className="text-slate-300 hover:text-white"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleRemoveJob}
                  className="bg-red-600 hover:bg-red-700"
                >
                  Confirm
                </Button>
              </div>
            </div>
          </EnhancedModal>
        )}
      </div>
    </div>
  );
}

/* ────────── Tiny FormRow component ────────── */
type FormRowProps = {
  label: string;
  type: 'text' | 'date';
  value: string;
  onChange: (v: string) => void;
};
const FormRow: React.FC<FormRowProps> = ({ label, type, value, onChange }) => (
  <div className="space-y-2">
    <label className="block text-sm font-medium text-white">{label}</label>
    <input
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full p-3 border border-slate-600 rounded-lg bg-slate-800 text-white focus:ring-2 focus:ring-primary focus:border-transparent transition"
    />
  </div>
);

export default Liveboard;