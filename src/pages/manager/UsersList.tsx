import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  MoreVertical,
  Trash2,
  Edit,
  UserPlus,
  UserMinus,
  AlertCircle,
  Users,
  Shield,
  Car,
  Crown,
  Settings,
  Eye,
  ChevronRight,
  Building2,
  Activity,
  TrendingUp,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase, supabaseAdmin } from '../../lib/supabase';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import type { Database } from '../../lib/database.types';

type User = Database['public']['Tables']['users']['Row'];
type Team = Database['public']['Tables']['teams']['Row'];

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

// Enhanced User Card Component
function UserCard({ user, teams, onEdit, onDelete }: {
  user: User;
  teams: Team[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const team = teams.find((t) => t.id === user.team_id);
  const isManager = user.role === 'manager';

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm hover:shadow-xl transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className={`
            p-3 rounded-xl flex-shrink-0 ${isManager ? 'bg-amber-500/20' : 'bg-blue-500/20'}
          `}>
            {isManager ? (
              <Crown className="h-6 w-6 text-amber-400" />
            ) : (
              <Users className="h-6 w-6 text-blue-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-white truncate">{user.name || 'N/A'}</h3>
            <p className="text-slate-400 text-sm break-words">{user.email}</p>
          </div>
        </div>
        
        <div className="relative flex-shrink-0">
          <Button
            variant="ghost"
            className="opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={(e) => {
              e.stopPropagation();
              // Handle dropdown menu
            }}
          >
            <MoreVertical size={18} className="text-slate-400" />
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Role</span>
          <span className={`
            px-3 py-1 rounded-full text-xs font-medium
            ${isManager 
              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' 
              : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
            }
          `}>
            {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Team</span>
          <span className="text-white text-sm truncate ml-2">
            {team ? team.team_name : 'Not Assigned'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Joined</span>
          <span className="text-slate-400 text-sm">
            {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
          </span>
        </div>
      </div>

      <div className="flex space-x-2 mt-6 pt-4 border-t border-slate-700">
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="flex-1 text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<Edit size={16} />}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="flex-1 text-red-400 hover:text-red-300 hover:bg-red-500/10"
          leftIcon={<Trash2 size={16} />}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

// Enhanced Team Card Component
function TeamCard({ team, users, onEdit, onDelete }: {
  team: Team;
  users: User[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const teamUsers = users.filter((user) => user.team_id === team.id);

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm hover:shadow-xl transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-primary/20 flex-shrink-0">
            <Building2 className="h-6 w-6 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-white truncate">{team.team_name}</h3>
            <p className="text-slate-400 text-sm break-words">
              {team.vehicle_number_plate ? `Vehicle: ${team.vehicle_number_plate}` : 'No vehicle assigned'}
            </p>
          </div>
        </div>
        
        <div className="relative flex-shrink-0">
          <Button
            variant="ghost"
            className="opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={(e) => {
              e.stopPropagation();
              // Handle dropdown menu
            }}
          >
            <MoreVertical size={18} className="text-slate-400" />
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Members</span>
          <span className="px-3 py-1 bg-slate-700 rounded-full text-xs text-slate-300">
            {teamUsers.length} operative{teamUsers.length !== 1 ? 's' : ''}
          </span>
        </div>

        {teamUsers.length > 0 && (
          <div className="space-y-2">
            <span className="text-slate-400 text-sm">Team Members:</span>
            <div className="space-y-1">
              {teamUsers.slice(0, 3).map((user) => (
                <div key={user.id} className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-primary rounded-full flex-shrink-0"></div>
                  <span className="text-white text-sm truncate">{user.name || user.email}</span>
                </div>
              ))}
              {teamUsers.length > 3 && (
                <p className="text-slate-400 text-xs ml-4">
                  +{teamUsers.length - 3} more members
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex space-x-2 mt-6 pt-4 border-t border-slate-700">
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="flex-1 text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<Edit size={16} />}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="flex-1 text-red-400 hover:text-red-300 hover:bg-red-500/10"
          leftIcon={<Trash2 size={16} />}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

// Enhanced Form Components
function FormInput({ label, type = "text", value, onChange, placeholder, required = false }: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-white">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary focus:border-transparent transition"
      />
    </div>
  );
}

function FormSelect({ label, value, onChange, options, required = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-white">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-primary focus:border-transparent transition"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function UsersList() {
  const [users, setUsers] = useState<User[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // View mode state
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Modals / UI states
  const [showAddUser, setShowAddUser] = useState(false);
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [showEditUser, setShowEditUser] = useState<User | null>(null);
  const [showEditTeam, setShowEditTeam] = useState<Team | null>(null);

  // Form states
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'operative' as 'manager' | 'operative',
  });

  const [teamForm, setTeamForm] = useState({
    name: '',
    vehiclePlate: '',
    operativeIds: [] as string[],
  });

  // Bulk selection
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);

  // Messages
  const [searchTerm, setSearchTerm] = useState('');
  const [teamSearchTerm, setTeamSearchTerm] = useState('');
  const [showSuccessMessage, setShowSuccessMessage] = useState<string | null>(null);
  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);

  // Pagination state for Users
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = viewMode === 'cards' ? 8 : 12;

  useEffect(() => {
    fetchUsers();
    fetchTeams();
    setupRealtimeSubscription();

    return () => {
      supabase.removeAllChannels();
    };
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, viewMode]);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('users_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => {
        fetchUsers();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;

      setUsers(data || []);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      showError('Failed to fetch users');
      setLoading(false);
    }
  };

  const fetchTeams = async () => {
    try {
      const { data, error } = await supabase.from('teams').select('*').order('team_name');
      if (error) throw error;
      setTeams(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      showError('Failed to fetch teams');
    }
  };

  const resetUserForm = () => {
    setUserForm({
      name: '',
      email: '',
      password: '',
      role: 'operative',
    });
  };

  const resetTeamForm = () => {
    setTeamForm({
      name: '',
      vehiclePlate: '',
      operativeIds: [],
    });
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: userForm.email,
        password: userForm.password,
        email_confirm: true,
        user_metadata: { role: userForm.role },
      });
      if (authError) throw authError;
      if (!authData.user) throw new Error('No user returned from auth signup');

      const { error: dbError } = await supabase.from('users').insert({
        id: authData.user.id,
        name: userForm.name,
        email: userForm.email,
        role: userForm.role,
      });
      if (dbError) throw dbError;

      await fetchUsers();
      setShowAddUser(false);
      resetUserForm();
      showMessage('User added successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add user');
    }
  };

  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditUser) return;
    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: userForm.name,
          email: userForm.email,
          role: userForm.role,
        })
        .eq('id', showEditUser.id);
      if (error) throw error;

      await fetchUsers();
      setShowEditUser(null);
      resetUserForm();
      showMessage('User updated successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update user');
    }
  };

  const handleRemoveUser = async (userId: string) => {
    try {
      const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (error) throw error;

      await fetchUsers();
      showMessage('User removed successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to remove user');
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data: createdTeam, error: teamError } = await supabase
        .from('teams')
        .insert({
          team_name: teamForm.name,
          vehicle_number_plate: teamForm.vehiclePlate,
        })
        .select()
        .single();
      if (teamError) throw teamError;

      if (createdTeam && teamForm.operativeIds.length > 0) {
        const { error: updateError } = await supabase
          .from('users')
          .update({ team_id: createdTeam.id })
          .in('id', teamForm.operativeIds);
        if (updateError) throw updateError;
      }

      await Promise.all([fetchUsers(), fetchTeams()]);
      setShowAddTeam(false);
      resetTeamForm();
      showMessage('Team created successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to create team');
    }
  };

  const handleEditTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditTeam) return;
    try {
      const { error: updateTeamError } = await supabase
        .from('teams')
        .update({
          team_name: teamForm.name,
          vehicle_number_plate: teamForm.vehiclePlate,
        })
        .eq('id', showEditTeam.id);
      if (updateTeamError) throw updateTeamError;

      const { error: clearError } = await supabase
        .from('users')
        .update({ team_id: null })
        .eq('team_id', showEditTeam.id);
      if (clearError) throw clearError;

      if (teamForm.operativeIds.length > 0) {
        const { error: assignError } = await supabase
          .from('users')
          .update({ team_id: showEditTeam.id })
          .in('id', teamForm.operativeIds);
        if (assignError) throw assignError;
      }

      await Promise.all([fetchUsers(), fetchTeams()]);
      setShowEditTeam(null);
      resetTeamForm();
      showMessage('Team updated successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update team');
    }
  };

  const handleRemoveTeam = async (teamId: string) => {
    try {
      await supabase.from('users').update({ team_id: null }).eq('team_id', teamId);
      const { error } = await supabase.from('teams').delete().eq('id', teamId);
      if (error) throw error;

      await Promise.all([fetchUsers(), fetchTeams()]);
      showMessage('Team removed successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to remove team');
    }
  };

  const handleBulkAssign = async (teamId: string | null) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({ team_id: teamId })
        .in('id', selectedUsers);
      if (error) throw error;

      await fetchUsers();
      setSelectedUsers([]);
      setShowBulkAssignModal(false);

      if (teamId) {
        showMessage('Users assigned to team successfully!');
      } else {
        showMessage('Users removed from team successfully!');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to assign/remove users');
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

  const openEditUser = (user: User) => {
    setUserForm({
      name: user.name || '',
      email: user.email,
      password: '',
      role: user.role as 'manager' | 'operative',
    });
    setShowEditUser(user);
  };

  const openEditTeam = (team: Team) => {
    setTeamForm({
      name: team.team_name,
      vehiclePlate: team.vehicle_number_plate || '',
      operativeIds: users
        .filter((u) => u.team_id === team.id)
        .map((u) => u.id),
    });
    setShowEditTeam(team);
  };

  // Filter users by search term
  const filteredUsers = users.filter((user) => {
    const term = searchTerm.toLowerCase();
    return (
      user.name?.toLowerCase().includes(term) ||
      user.email.toLowerCase().includes(term)
    );
  });

  // Sort filtered users by role so that managers appear first, then operatives
  const sortedUsers = [...filteredUsers].sort((a, b) => {
    if (a.role === b.role) return 0;
    return a.role === 'manager' ? -1 : 1;
  });

  // Pagination calculations
  const totalPages = Math.ceil(sortedUsers.length / rowsPerPage);
  const indexOfLastUser = currentPage * rowsPerPage;
  const indexOfFirstUser = indexOfLastUser - rowsPerPage;
  const currentUsers = sortedUsers.slice(indexOfFirstUser, indexOfLastUser);

  // Filter teams by name or vehicle plate
  const filteredTeams = teams.filter((team) => {
    const term = teamSearchTerm.toLowerCase();
    return (
      team.team_name.toLowerCase().includes(term) ||
      team.vehicle_number_plate?.toLowerCase().includes(term)
    );
  });

  // Operatives only for bulk selection
  const availableOperatives = users.filter((user) => user.role === 'operative');

  // Calculate stats (removed unassigned)
  const totalUsers = users.length;
  const totalManagers = users.filter(u => u.role === 'manager').length;
  const totalOperatives = users.filter(u => u.role === 'operative').length;
  const totalTeams = teams.length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className="text-slate-400">Loading users...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center p-4">
        <p className="text-red-500">Error: {error}</p>
        <Button onClick={fetchUsers} className="mt-4">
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
              <AlertCircle size={20} />
              <span>{showErrorMessage}</span>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-3 px-6 py-3 bg-slate-800/50 rounded-full border border-slate-700 backdrop-blur-sm">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-slate-300 font-medium">User Management</span>
          </div>
        </div>

        {/* Stats Overview (removed Unassigned) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatsCard
            title="Total Users"
            value={totalUsers.toString()}
            icon={<Users className="h-6 w-6 text-primary" />}
          />
          <StatsCard
            title="Managers"
            value={totalManagers.toString()}
            icon={<Crown className="h-6 w-6 text-amber-400" />}
          />
          <StatsCard
            title="Operatives"
            value={totalOperatives.toString()}
            icon={<Activity className="h-6 w-6 text-blue-400" />}
          />
          <StatsCard
            title="Teams"
            value={totalTeams.toString()}
            icon={<Building2 className="h-6 w-6 text-emerald-400" />}
          />
        </div>

        {/* Users Section */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-lg bg-primary/20">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <h2 className="text-2xl font-bold text-white">Users</h2>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 w-full lg:w-auto">
                <div className="relative w-full sm:w-auto">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />
                  <input
                    type="text"
                    placeholder="Search users..."
                    className="pl-10 pr-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary transition w-full sm:w-80"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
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
                  onClick={() => {
                    resetUserForm();
                    setShowAddUser(true);
                  }}
                  leftIcon={<Plus size={18} />}
                  className="bg-primary hover:bg-primary/90 w-full sm:w-auto"
                >
                  Add User
                </Button>
              </div>
            </div>

            {/* Users Content */}
            {viewMode === 'cards' ? (
              /* Cards View */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {currentUsers.map((user) => (
                  <UserCard
                    key={user.id}
                    user={user}
                    teams={teams}
                    onEdit={() => openEditUser(user)}
                    onDelete={() => handleRemoveUser(user.id)}
                  />
                ))}
              </div>
            ) : (
              /* Table View */
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-800/50 border-b border-slate-700">
                      <th className="text-left p-4 font-medium text-slate-300">Name</th>
                      <th className="text-left p-4 font-medium text-slate-300">Email</th>
                      <th className="text-left p-4 font-medium text-slate-300">Role</th>
                      <th className="text-left p-4 font-medium text-slate-300">Team</th>
                      <th className="text-left p-4 font-medium text-slate-300">Joined</th>
                      <th className="text-left p-4 font-medium text-slate-300">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentUsers.map((user) => {
                      const team = teams.find((t) => t.id === user.team_id);
                      const isManager = user.role === 'manager';
                      return (
                        <tr
                          key={user.id}
                          className="border-b border-slate-800 hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="p-4 text-white font-medium">{user.name || 'N/A'}</td>
                          <td className="p-4 text-slate-300">{user.email}</td>
                          <td className="p-4">
                            <span className={`
                              px-3 py-1 rounded-full text-xs font-medium
                              ${isManager 
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' 
                                : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              }
                            `}>
                              {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                            </span>
                          </td>
                          <td className="p-4 text-slate-300">{team ? team.team_name : 'Not Assigned'}</td>
                          <td className="p-4 text-slate-300">
                            {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
                          </td>
                          <td className="p-4">
                            <div className="flex items-center space-x-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditUser(user)}
                                className="text-slate-400 hover:text-white"
                              >
                                <Edit size={16} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveUser(user.id)}
                                className="text-red-400 hover:text-red-300"
                              >
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Empty State */}
            {currentUsers.length === 0 && (
              <div className="text-center py-12">
                <Users className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-white mb-2">No users found</h3>
                <p className="text-slate-400 mb-6">
                  {searchTerm ? 'Try adjusting your search terms' : 'Get started by adding your first user'}
                </p>
                {!searchTerm && (
                  <Button
                    variant="primary"
                    onClick={() => {
                      resetUserForm();
                      setShowAddUser(true);
                    }}
                    leftIcon={<Plus size={18} />}
                  >
                    Add First User
                  </Button>
                )}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center mt-8 space-x-2">
                {Array.from({ length: totalPages }, (_, index) => (
                  <button
                    key={index + 1}
                    className={`px-4 py-2 rounded-lg transition-colors ${
                      currentPage === index + 1
                        ? 'bg-primary text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                    onClick={() => setCurrentPage(index + 1)}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            )}

            {/* Bulk Actions */}
            {selectedUsers.length > 0 && (
              <div className="mt-6 p-4 bg-slate-800/50 rounded-xl border border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-white">{selectedUsers.length} users selected</span>
                  <div className="space-x-2">
                    <Button
                      variant="secondary"
                      onClick={() => setShowBulkAssignModal(true)}
                      leftIcon={<UserPlus size={16} />}
                    >
                      Assign to Team
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => handleBulkAssign(null)}
                      leftIcon={<UserMinus size={16} />}
                    >
                      Remove from Team
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Teams Section */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-lg bg-primary/20">
                  <Building2 className="h-6 w-6 text-primary" />
                </div>
                <h2 className="text-2xl font-bold text-white">Teams</h2>
              </div>
              <div className="flex items-center space-x-4">
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />
                  <input
                    type="text"
                    placeholder="Search teams..."
                    className="pl-10 pr-4 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary transition"
                    value={teamSearchTerm}
                    onChange={(e) => setTeamSearchTerm(e.target.value)}
                  />
                </div>
                <Button
                  variant="primary"
                  onClick={() => {
                    resetTeamForm();
                    setShowAddTeam(true);
                  }}
                  leftIcon={<Plus size={18} />}
                  className="bg-primary hover:bg-primary/90"
                >
                  Create Team
                </Button>
              </div>
            </div>

            {/* Teams Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTeams.map((team) => (
                <TeamCard
                  key={team.id}
                  team={team}
                  users={users}
                  onEdit={() => openEditTeam(team)}
                  onDelete={() => handleRemoveTeam(team.id)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Enhanced Modals */}
        
        {/* Add User Modal */}
        <EnhancedModal
          isOpen={showAddUser}
          onClose={() => {
            setShowAddUser(false);
            resetUserForm();
          }}
          title="Add New User"
        >
          <form onSubmit={handleAddUser} className="space-y-4">
            <FormInput
              label="Name"
              value={userForm.name}
              onChange={(value) => setUserForm({ ...userForm, name: value })}
              placeholder="Enter full name"
              required
            />
            <FormInput
              label="Email"
              type="email"
              value={userForm.email}
              onChange={(value) => setUserForm({ ...userForm, email: value })}
              placeholder="Enter email address"
              required
            />
            <FormInput
              label="Password"
              type="password"
              value={userForm.password}
              onChange={(value) => setUserForm({ ...userForm, password: value })}
              placeholder="Enter password"
              required
            />
            <FormSelect
              label="Role"
              value={userForm.role}
              onChange={(value) => setUserForm({ ...userForm, role: value as 'manager' | 'operative' })}
              options={[
                { value: 'operative', label: 'Operative' },
                { value: 'manager', label: 'Manager' },
              ]}
              required
            />
            <div className="flex justify-end space-x-3 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowAddUser(false);
                  resetUserForm();
                }}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Add User
              </Button>
            </div>
          </form>
        </EnhancedModal>

        {/* Edit User Modal */}
        <EnhancedModal
          isOpen={!!showEditUser}
          onClose={() => {
            setShowEditUser(null);
            resetUserForm();
          }}
          title="Edit User"
        >
          <form onSubmit={handleEditUser} className="space-y-4">
            <FormInput
              label="Name"
              value={userForm.name}
              onChange={(value) => setUserForm({ ...userForm, name: value })}
              placeholder="Enter full name"
              required
            />
            <FormInput
              label="Email"
              type="email"
              value={userForm.email}
              onChange={(value) => setUserForm({ ...userForm, email: value })}
              placeholder="Enter email address"
              required
            />
            <FormSelect
              label="Role"
              value={userForm.role}
              onChange={(value) => setUserForm({ ...userForm, role: value as 'manager' | 'operative' })}
              options={[
                { value: 'operative', label: 'Operative' },
                { value: 'manager', label: 'Manager' },
              ]}
              required
            />
            <div className="flex justify-end space-x-3 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowEditUser(null);
                  resetUserForm();
                }}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Changes
              </Button>
            </div>
          </form>
        </EnhancedModal>

        {/* Add Team Modal */}
        <EnhancedModal
          isOpen={showAddTeam}
          onClose={() => {
            setShowAddTeam(false);
            resetTeamForm();
          }}
          title="Create New Team"
        >
          <form onSubmit={handleAddTeam} className="space-y-4">
            <FormInput
              label="Team Name"
              value={teamForm.name}
              onChange={(value) => setTeamForm({ ...teamForm, name: value })}
              placeholder="Enter team name"
              required
            />
            <FormInput
              label="Vehicle Number Plate"
              value={teamForm.vehiclePlate}
              onChange={(value) => setTeamForm({ ...teamForm, vehiclePlate: value })}
              placeholder="Enter vehicle plate"
            />
            <div className="space-y-2">
              <label className="block text-sm font-medium text-white">
                Assign Operatives
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto bg-slate-800 rounded-lg p-3">
                {availableOperatives.map((operative) => (
                  <label key={operative.id} className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teamForm.operativeIds.includes(operative.id)}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...teamForm.operativeIds, operative.id]
                          : teamForm.operativeIds.filter((id) => id !== operative.id);
                        setTeamForm({ ...teamForm, operativeIds: ids });
                      }}
                      className="rounded border-slate-600 bg-slate-700 text-primary focus:ring-primary"
                    />
                    <span className="text-white text-sm">{operative.name || operative.email}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end space-x-3 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowAddTeam(false);
                  resetTeamForm();
                }}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Create Team
              </Button>
            </div>
          </form>
        </EnhancedModal>

        {/* Edit Team Modal */}
        <EnhancedModal
          isOpen={!!showEditTeam}
          onClose={() => {
            setShowEditTeam(null);
            resetTeamForm();
          }}
          title="Edit Team"
        >
          <form onSubmit={handleEditTeam} className="space-y-4">
            <FormInput
              label="Team Name"
              value={teamForm.name}
              onChange={(value) => setTeamForm({ ...teamForm, name: value })}
              placeholder="Enter team name"
              required
            />
            <FormInput
              label="Vehicle Number Plate"
              value={teamForm.vehiclePlate}
              onChange={(value) => setTeamForm({ ...teamForm, vehiclePlate: value })}
              placeholder="Enter vehicle plate"
            />
            <div className="space-y-2">
              <label className="block text-sm font-medium text-white">
                Assign Operatives
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto bg-slate-800 rounded-lg p-3">
                {availableOperatives.map((operative) => (
                  <label key={operative.id} className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teamForm.operativeIds.includes(operative.id)}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...teamForm.operativeIds, operative.id]
                          : teamForm.operativeIds.filter((id) => id !== operative.id);
                        setTeamForm({ ...teamForm, operativeIds: ids });
                      }}
                      className="rounded border-slate-600 bg-slate-700 text-primary focus:ring-primary"
                    />
                    <span className="text-white text-sm">{operative.name || operative.email}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end space-x-3 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowEditTeam(null);
                  resetTeamForm();
                }}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Changes
              </Button>
            </div>
          </form>
        </EnhancedModal>

        {/* Bulk Assign Modal */}
        <EnhancedModal
          isOpen={showBulkAssignModal}
          onClose={() => setShowBulkAssignModal(false)}
          title="Assign Users to Team"
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-400">
              Select a team to assign {selectedUsers.length} users to:
            </p>
            <div className="space-y-2">
              {teams.map((team) => (
                <button
                  key={team.id}
                  className="w-full p-4 text-left rounded-lg border border-slate-700 hover:border-primary/50 transition-colors bg-slate-800/50 hover:bg-slate-700/50"
                  onClick={() => handleBulkAssign(team.id)}
                >
                  <p className="font-medium text-white">{team.team_name}</p>
                  <p className="text-sm text-slate-400">
                    Current Operatives: {users.filter((u) => u.team_id === team.id).length}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </EnhancedModal>
      </div>
    </div>
  );
}