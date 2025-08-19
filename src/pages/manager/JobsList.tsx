import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Trash2, 
  Edit, 
  Plus, 
  FileSpreadsheet, 
  Calendar,
  MapPin,
  Users,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertTriangle,
  Building2,
  Shield,
  Activity,
  Target,
  X,
  Eye,
  Filter,
  SortAsc,
  SortDesc,
  CalendarDays
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { supabase } from '../../lib/supabase';
import type { Database } from '../../lib/database.types';
import { toast } from 'react-hot-toast';

// Extended type: we include sor_code_assignments for multi-team
type Job = Database['public']['Tables']['jobs']['Row'] & {
  team_name?: string; // We'll store the comma-separated team names
  sor_code_assignments?: Array<{
    teams?: {
      team_name?: string;
    } | null;
  }>;
};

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

// Enhanced Job Card Component
function JobCard({ job, onEdit, onDelete, onView, onFileGenerator }: {
  job: Job;
  onEdit: () => void;
  onDelete: () => void;
  onView: () => void;
  onFileGenerator: () => void;
}) {
  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'completed':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'pending':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      default:
        return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: 'GBP',
    }).format(amount);
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm hover:shadow-xl transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-primary/20 flex-shrink-0">
            <Building2 className="h-6 w-6 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-white truncate mb-1">
              {job.job_number}
            </h3>
            <div className="flex items-center space-x-2 text-slate-400 text-sm mb-2">
              <MapPin className="h-4 w-4 flex-shrink-0" />
              <span className="break-words">{job.address}</span>
            </div>
            <div className="flex items-center space-x-2 text-slate-400 text-sm">
              <Calendar className="h-4 w-4 flex-shrink-0" />
              <span>{new Date(job.start_date).toLocaleDateString('en-GB')} - {new Date(job.end_date).toLocaleDateString('en-GB')}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Type</span>
          <span className="px-3 py-1 bg-slate-700 rounded-full text-xs text-slate-300 font-medium">
            {job.type}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Status</span>
          <span className={`
            px-3 py-1 rounded-full text-xs font-medium border
            ${getStatusColor(job.status || 'pending')}
          `}>
            {job.status || 'Pending'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Team</span>
          <span className="text-white text-sm truncate ml-2">
            {job.team_name || 'Unassigned'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Grand Total</span>
          <span className="text-emerald-400 text-sm font-bold">
            {formatCurrency(job.grand_total)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-4 border-t border-slate-700">
        <Button
          variant="ghost"
          size="sm"
          onClick={onView}
          className="text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<Eye size={16} />}
        >
          View
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onFileGenerator}
          className="text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<FileSpreadsheet size={16} />}
        >
          Files
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<Edit size={16} />}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
          leftIcon={<Trash2 size={16} />}
        >
          Delete
        </Button>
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
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl w-full max-w-md backdrop-blur-sm">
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

export function JobsList() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<keyof Job>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showSuccessMessage, setShowSuccessMessage] = useState<string | null>(null);
  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const itemsPerPage = viewMode === 'cards' ? 12 : 20;

  useEffect(() => {
    fetchJobs();
    setupRealtimeSubscription();

    return () => {
      supabase.removeAllChannels();
    };
  }, []);

  // Reset current page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterType, filterStatus]);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('jobs_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => {
        fetchJobs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  // Fetch jobs, including their assigned teams via sor_code_assignments
  const fetchJobs = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: jobsData, error: jobsError } = await supabase
        .from('jobs')
        .select('*')
        .order('created_at', { ascending: false });

      if (jobsError) throw jobsError;

      const transformedJobs = (jobsData || []).map((job) => ({
        ...job,
        team_name: job.all_teams?.trim() ? job.all_teams : 'Unassigned',
      }));

      setJobs(transformedJobs);
    } catch (err) {
      console.error('Error fetching jobs:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch jobs');
      showError('Failed to fetch jobs');
    } finally {
      setLoading(false);
    }
  };

  const handleAddNewJob = () => {
    try {
      navigate('/manager/jobs/new');
    } catch (error) {
      console.error('Navigation error:', error);
      showError('Failed to navigate to job creation page');
    }
  };

  const handleDeleteJob = async () => {
    if (!selectedJob) return;

    try {
      const { error } = await supabase
        .from('jobs')
        .delete()
        .eq('id', selectedJob.id);

      if (error) throw error;

      showMessage('Job deleted successfully');
      setShowDeleteConfirmModal(false);
      setSelectedJob(null);
      fetchJobs();
    } catch (err) {
      console.error('Error deleting job:', err);
      showError('Failed to delete job');
    }
  };

  const showMessage = (message: string) => {
    setShowSuccessMessage(message);
    setTimeout(() => setShowSuccessMessage(null), 3000);
  };

  const showError = (message: string) => {
    setShowErrorMessage(message);
    setTimeout(() => setShowErrorMessage(null), 3000);
  };

  // Filter and sort logic
  const filteredJobs = jobs.filter((job) => {
    const matchesSearch = 
      job.job_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      job.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (job.team_name && job.team_name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesType = filterType === 'all' || job.type === filterType;
    const matchesStatus = filterStatus === 'all' || job.status === filterStatus;

    return matchesSearch && matchesType && matchesStatus;
  });

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    const aValue = a[sortBy];
    const bValue = b[sortBy];

    let comparison = 0;
    if (typeof aValue === 'string' && typeof bValue === 'string') {
      comparison = aValue.localeCompare(bValue);
    } else if (typeof aValue === 'number' && typeof bValue === 'number') {
      comparison = aValue - bValue;
    } else if (aValue instanceof Date && bValue instanceof Date) {
      comparison = aValue.getTime() - bValue.getTime();
    }

    return sortOrder === 'desc' ? -comparison : comparison;
  });

  const totalPages = Math.ceil(sortedJobs.length / itemsPerPage);
  const paginatedJobs = sortedJobs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSort = (field: keyof Job) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Get unique types and statuses for filters
  const uniqueTypes = Array.from(new Set(jobs.map(job => job.type)));
  const uniqueStatuses = Array.from(new Set(jobs.map(job => job.status || 'pending')));

  // Calculate stats
  const totalJobs = jobs.length;
  const completedJobs = jobs.filter(job => job.status === 'completed').length;
  const pendingJobs = jobs.filter(job => !job.status || job.status === 'pending').length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className="text-slate-400">Loading jobs...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center p-4">
        <p className="text-red-500">Error: {error}</p>
        <Button onClick={fetchJobs} className="mt-4">
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Success/Error Messages */}
        {showSuccessMessage && (
          <div className="fixed top-4 right-4 bg-emerald-500/10 text-emerald-400 p-4 rounded-lg shadow-lg z-50 animate-fade-in border border-emerald-500/30">
            {showSuccessMessage}
          </div>
        )}
        {showErrorMessage && (
          <div className="fixed top-4 right-4 bg-red-500/10 text-red-400 p-4 rounded-lg shadow-lg z-50 animate-fade-in border border-red-500/30">
            <div className="flex items-center space-x-2">
              <AlertTriangle size={20} />
              <span>{showErrorMessage}</span>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-3 px-6 py-3 bg-slate-800/50 rounded-full border border-slate-700 backdrop-blur-sm">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-slate-300 font-medium">Job Management</span>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatsCard
            title="Total Jobs"
            value={totalJobs.toString()}
            icon={<Building2 className="h-6 w-6 text-primary" />}
          />
          <StatsCard
            title="Completed"
            value={completedJobs.toString()}
            icon={<CheckCircle className="h-6 w-6 text-emerald-400" />}
            trend={totalJobs > 0 ? `${Math.round((completedJobs / totalJobs) * 100)}% complete` : undefined}
          />
          <StatsCard
            title="Pending"
            value={pendingJobs.toString()}
            icon={<Clock className="h-6 w-6 text-blue-400" />}
          />
        </div>

        {/* All Jobs Section */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
          {/* Controls */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-primary/20">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-white">All Jobs</h2>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 w-full lg:w-auto">
              {/* Search */}
              <div className="relative w-full sm:w-auto">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  type="text"
                  placeholder="Search jobs..."
                  className="pl-10 pr-4 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary transition w-full sm:w-64"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              {/* Filters */}
              <div className="flex space-x-2 w-full sm:w-auto">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-primary transition flex-1 sm:flex-none"
                >
                  <option value="all">All Types</option>
                  {uniqueTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-primary transition flex-1 sm:flex-none"
                >
                  <option value="all">All Status</option>
                  {uniqueStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              {/* View Toggle */}
              <div className="flex bg-slate-800 rounded-lg p-1 border border-slate-600">
                <button
                  onClick={() => setViewMode('cards')}
                  className={`px-4 py-2 rounded-md text-sm transition-colors ${
                    viewMode === 'cards'
                      ? 'bg-primary text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cards
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`px-4 py-2 rounded-md text-sm transition-colors ${
                    viewMode === 'table'
                      ? 'bg-primary text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Table
                </button>
              </div>

              <Button
                variant="primary"
                onClick={handleAddNewJob}
                leftIcon={<Plus size={18} />}
                className="bg-primary hover:bg-primary/90 w-full sm:w-auto"
              >
                Add New Job
              </Button>
            </div>
          </div>

          {/* Sort Controls */}
          <div className="flex flex-wrap items-center gap-2 mb-6 p-4 bg-slate-800/50 rounded-xl border border-slate-700">
            <span className="text-slate-400 text-sm mr-2">Sort by:</span>
            {[
              { key: 'job_number', label: 'Job Number' },
              { key: 'address', label: 'Address' },
              { key: 'type', label: 'Type' },
              { key: 'start_date', label: 'Start Date' },
              { key: 'grand_total', label: 'Total Value' },
              { key: 'created_at', label: 'Created' },
            ].map(({ key, label }) => (
              <button
                key={key}
                onClick={() => handleSort(key as keyof Job)}
                className={`
                  flex items-center space-x-1 px-3 py-1 rounded-lg text-sm transition-colors
                  ${sortBy === key 
                    ? 'bg-primary/20 text-primary border border-primary/30' 
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }
                `}
              >
                <span>{label}</span>
                {sortBy === key && (
                  sortOrder === 'asc' ? <SortAsc size={14} /> : <SortDesc size={14} />
                )}
              </button>
            ))}
          </div>

          {/* Content */}
          {viewMode === 'cards' ? (
            /* Cards View */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {paginatedJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onEdit={() => navigate(`/manager/job-details/${job.id}`)}
                  onDelete={() => {
                    setSelectedJob(job);
                    setShowDeleteConfirmModal(true);
                  }}
                  onView={() => navigate(`/manager/job-details/${job.id}`)}
                  onFileGenerator={() => navigate(`/manager/jobs/${job.id}/generate-files`)}
                />
              ))}
            </div>
          ) : (
            /* Table View */
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-800/50 border-b border-slate-700">
                    <th className="text-left p-4 font-medium text-slate-300">Job Number</th>
                    <th className="text-left p-4 font-medium text-slate-300">Address</th>
                    <th className="text-left p-4 font-medium text-slate-300">Type</th>
                    <th className="text-left p-4 font-medium text-slate-300">Status</th>
                    <th className="text-left p-4 font-medium text-slate-300">Team</th>
                    <th className="text-left p-4 font-medium text-slate-300">Start Date</th>
                    <th className="text-left p-4 font-medium text-slate-300">End Date</th>
                    <th className="text-left p-4 font-medium text-slate-300">Total</th>
                    <th className="text-left p-4 font-medium text-slate-300">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedJobs.map((job) => (
                    <tr
                      key={job.id}
                      className="border-b border-slate-800 hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="p-4 text-white font-medium">{job.job_number}</td>
                      <td className="p-4 text-slate-300 max-w-xs truncate">{job.address}</td>
                      <td className="p-4">
                        <span className="px-3 py-1 bg-slate-700 rounded-full text-xs text-slate-300 font-medium">
                          {job.type}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`
                          px-3 py-1 rounded-full text-xs font-medium border
                          ${job.status === 'completed' 
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                            : 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                          }
                        `}>
                          {job.status || 'Pending'}
                        </span>
                      </td>
                      <td className="p-4 text-slate-300 max-w-xs truncate">{job.team_name || 'Unassigned'}</td>
                      <td className="p-4 text-slate-300">{new Date(job.start_date).toLocaleDateString('en-GB')}</td>
                      <td className="p-4 text-slate-300">{new Date(job.end_date).toLocaleDateString('en-GB')}</td>
                      <td className="p-4 text-emerald-400 font-medium">
                        {new Intl.NumberFormat('en-GB', {
                          style: 'currency',
                          currency: 'GBP',
                        }).format(job.grand_total)}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/manager/job-details/${job.id}`)}
                            className="text-slate-400 hover:text-white"
                          >
                            <Eye size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/manager/jobs/${job.id}/generate-files`)}
                            className="text-slate-400 hover:text-white"
                          >
                            <FileSpreadsheet size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/manager/job-details/${job.id}`)}
                            className="text-slate-400 hover:text-white"
                          >
                            <Edit size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedJob(job);
                              setShowDeleteConfirmModal(true);
                            }}
                            className="text-red-400 hover:text-red-300"
                          >
                            <Trash2 size={16} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Empty State */}
          {paginatedJobs.length === 0 && (
            <div className="text-center py-12">
              <Building2 className="h-16 w-16 text-slate-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-white mb-2">No jobs found</h3>
              <p className="text-slate-400 mb-6">
                {searchTerm || filterType !== 'all' || filterStatus !== 'all'
                  ? 'Try adjusting your search or filters'
                  : 'Get started by creating your first job'
                }
              </p>
              {!searchTerm && filterType === 'all' && filterStatus === 'all' && (
                <Button
                  variant="primary"
                  onClick={handleAddNewJob}
                  leftIcon={<Plus size={18} />}
                >
                  Create First Job
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center mt-8 space-x-2">
              <Button
                variant="ghost"
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="text-slate-300"
              >
                Previous
              </Button>
              
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }

                return (
                  <button
                    key={pageNum}
                    className={`px-4 py-2 rounded-lg transition-colors ${
                      currentPage === pageNum
                        ? 'bg-primary text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                    onClick={() => setCurrentPage(pageNum)}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <Button
                variant="ghost"
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="text-slate-300"
              >
                Next
              </Button>
            </div>
          )}
        </div>

        {/* Enhanced Delete Confirmation Modal */}
        <EnhancedModal
          isOpen={showDeleteConfirmModal}
          onClose={() => setShowDeleteConfirmModal(false)}
          title={`Confirm Deletion - ${selectedJob?.job_number}`}
        >
          <div className="space-y-4">
            <div className="flex items-start space-x-3 text-amber-400">
              <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-white font-medium mb-2">
                  Are you sure you want to delete this job?
                </p>
                <p className="text-slate-400 text-sm">
                  This action cannot be undone. All associated data including specifications, 
                  assignments, and progress will be permanently removed.
                </p>
              </div>
            </div>
            
            {selectedJob && (
              <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                <h4 className="text-white font-medium mb-2">Job Details:</h4>
                <div className="space-y-1 text-sm">
                  <p className="text-slate-300">
                    <span className="text-slate-400">Job Number:</span> {selectedJob.job_number}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Address:</span> {selectedJob.address}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Total Value:</span> {new Intl.NumberFormat('en-GB', {
                      style: 'currency',
                      currency: 'GBP',
                    }).format(selectedJob.grand_total)}
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-end space-x-3 pt-4">
              <Button
                variant="ghost"
                onClick={() => setShowDeleteConfirmModal(false)}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleDeleteJob}
                className="bg-red-600 hover:bg-red-700"
                leftIcon={<Trash2 size={16} />}
              >
                Delete Job
              </Button>
            </div>
          </div>
        </EnhancedModal>
      </div>
    </div>
  );
}