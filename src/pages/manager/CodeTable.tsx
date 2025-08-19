import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, Shield, Database, Activity, TrendingUp, Building2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

// ────────────────────────────────────────────────────────────
// Types and Interfaces
// ────────────────────────────────────────────────────────────
interface SORCode {
  sor_code: string;
  short_description: string;
  unit: string;
  price: number;
  full_description: string;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

interface CodeFormData {
  sor_code: string;
  short_description: string;
  unit: string;
  price: number;
  full_description: string;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

// ────────────────────────────────────────────────────────────
// Enhanced Components
// ────────────────────────────────────────────────────────────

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
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto backdrop-blur-sm">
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

// Enhanced Form Input Component
function FormInput({ label, type = "text", value, onChange, placeholder, required = false, multiline = false }: {
  label: string;
  type?: string;
  value: string | number;
  onChange: (value: string | number) => void;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
}) {
  const inputClasses = "w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary focus:border-transparent transition";
  
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-white">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          rows={4}
          className={`${inputClasses} resize-none`}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(type === 'number' ? parseFloat(e.target.value) || 0 : e.target.value)}
          placeholder={placeholder}
          required={required}
          step={type === 'number' ? '0.01' : undefined}
          className={inputClasses}
        />
      )}
    </div>
  );
}

// Enhanced SOR Code Card Component
function SORCodeCard({ code, onEdit, onDelete }: {
  code: SORCode;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl p-6 backdrop-blur-sm hover:shadow-xl transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-primary/20 flex-shrink-0">
            <Database className="h-6 w-6 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-white truncate mb-1">
              {code.sor_code}
            </h3>
            <p className="text-slate-400 text-sm break-words mb-2">
              {code.short_description}
            </p>
            <div className="flex items-center space-x-4 text-xs text-slate-500">
              <span>Unit: {code.unit}</span>
              <span>Time: {code.time}min</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Price</span>
          <span className="text-emerald-400 text-sm font-bold">
            £{code.price.toFixed(2)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 text-sm">Type of Works</span>
          <span className="px-3 py-1 bg-slate-700 rounded-full text-xs text-slate-300 truncate max-w-[150px]">
            {code.type_of_works}
          </span>
        </div>

        {code.full_description && (
          <div className="space-y-1">
            <span className="text-slate-400 text-sm">Description</span>
            <p className="text-white text-sm bg-slate-800/50 rounded-lg p-3 line-clamp-3">
              {code.full_description}
            </p>
          </div>
        )}
      </div>

      <div className="flex space-x-2 pt-4 border-t border-slate-700">
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="flex-1 text-slate-300 hover:text-white hover:bg-slate-700/50"
          leftIcon={<Edit2 size={16} />}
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

// ────────────────────────────────────────────────────────────
// Helper Functions
// ────────────────────────────────────────────────────────────
const emptyFormData: CodeFormData = {
  sor_code: '',
  short_description: '',
  unit: '',
  price: 0,
  full_description: '',
  time: '',
  type_of_works: '',
  lithuanian_description: '',
};

function getPaginationRange(currentPage: number, totalPages: number): (number | string)[] {
  const delta = 1;
  const range: (number | string)[] = [];

  range.push(1);

  const left = Math.max(2, currentPage - delta);
  const right = Math.min(totalPages - 1, currentPage + delta);

  if (left > 2) {
    range.push('...');
  }

  for (let i = left; i <= right; i++) {
    range.push(i);
  }

  if (right < totalPages - 1) {
    range.push('...');
  }

  if (totalPages > 1) {
    range.push(totalPages);
  }

  return range;
}

// ────────────────────────────────────────────────────────────
// Main Component
// ────────────────────────────────────────────────────────────
export function CodeTable() {
  // State management
  const [codes, setCodes] = useState<SORCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Selected code for editing/deletion
  const [selectedCode, setSelectedCode] = useState<SORCode | null>(null);
  const [formData, setFormData] = useState<CodeFormData>(emptyFormData);

  const rowsPerPage = viewMode === 'cards' ? 12 : 20;

  // ────────── Lifecycle ────────── //
  useEffect(() => {
    fetchCodes();
    setupRealtimeSubscription();

    return () => {
      supabase.removeAllChannels();
    };
  }, []);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('schedule_long_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_long' }, () => {
        fetchCodes();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  // ────────── Data Fetching ────────── //
  const fetchCodes = async () => {
    try {
      setLoading(true);

      let allData: SORCode[] = [];
      let start = 0;
      const chunkSize = 1000;

      while (true) {
        const { data, error } = await supabase
          .from('schedule_long')
          .select('*')
          .order('sor_code', { ascending: true })
          .range(start, start + chunkSize - 1);

        if (error) throw error;

        if (!data || data.length === 0) {
          break;
        }

        allData = [...allData, ...data];
        start += chunkSize;

        if (data.length < chunkSize) {
          break;
        }
      }

      console.log('Total fetched codes:', allData.length);
      setCodes(allData);
    } catch (err) {
      console.error('Error fetching codes:', err);
      toast.error('Failed to fetch SOR codes');
    } finally {
      setLoading(false);
    }
  };

  // ────────── CRUD Operations ────────── //
  const handleAddCode = async () => {
    try {
      const { error } = await supabase.from('schedule_long').insert([formData]);
      if (error) throw error;

      toast.success('SOR code added successfully');
      setShowAddModal(false);
      setFormData(emptyFormData);
    } catch (err) {
      console.error('Error adding code:', err);
      toast.error('Failed to add SOR code');
    }
  };

  const handleEditCode = async () => {
    if (!selectedCode) return;

    try {
      const { error } = await supabase
        .from('schedule_long')
        .update({
          short_description: formData.short_description,
          unit: formData.unit,
          price: formData.price,
          full_description: formData.full_description,
          time: formData.time,
          type_of_works: formData.type_of_works,
          lithuanian_description: formData.lithuanian_description,
        })
        .eq('sor_code', selectedCode.sor_code);

      if (error) throw error;

      toast.success('SOR code updated successfully');
      setShowEditModal(false);
      setSelectedCode(null);
      setFormData(emptyFormData);
    } catch (err) {
      console.error('Error updating code:', err);
      toast.error('Failed to update SOR code');
    }
  };

  const handleDeleteCode = async () => {
    if (!selectedCode) return;

    try {
      const { error } = await supabase
        .from('schedule_long')
        .delete()
        .eq('sor_code', selectedCode.sor_code);

      if (error) throw error;

      toast.success('SOR code deleted successfully');
      setShowDeleteModal(false);
      setSelectedCode(null);
    } catch (err) {
      console.error('Error deleting code:', err);
      toast.error('Failed to delete SOR code');
    }
  };

  // ────────── Modal Handlers ────────── //
  const openAddModal = () => {
    setFormData(emptyFormData);
    setShowAddModal(true);
  };

  const openEditModal = (code: SORCode) => {
    setSelectedCode(code);
    setFormData(code);
    setShowEditModal(true);
  };

  const openDeleteModal = (code: SORCode) => {
    setSelectedCode(code);
    setShowDeleteModal(true);
  };

  // ────────── Filtering and Pagination ────────── //
  const filteredCodes = codes.filter((code) => {
    const lowerSearch = searchTerm.trim().toLowerCase();
    const sorCode = code.sor_code.trim().toLowerCase();
    const shortDesc = code.short_description.trim().toLowerCase();
    const typeOfWorks = code.type_of_works.trim().toLowerCase();

    return sorCode.includes(lowerSearch) || 
           shortDesc.includes(lowerSearch) || 
           typeOfWorks.includes(lowerSearch);
  });

  const totalPages = Math.ceil(filteredCodes.length / rowsPerPage);
  const paginatedCodes = filteredCodes.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  // ────────── Stats Calculation ────────── //
  const totalCodes = codes.length;
  const uniqueTypes = new Set(codes.map(c => c.type_of_works)).size;
  const avgPrice = codes.length > 0 ? codes.reduce((sum, c) => sum + c.price, 0) / codes.length : 0;

  // ────────── Early Return for Loading ────────── //
  if (loading) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-center h-64">
            <div className="text-center space-y-4">
              <LoadingSpinner size="lg" />
              <p className="text-slate-400">Loading SOR codes...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ────────── Main Render ────────── //
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-3 px-6 py-3 bg-slate-800/50 rounded-full border border-slate-700 backdrop-blur-sm">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-slate-300 font-medium">SOR Code Management</span>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatsCard
            title="Total Codes"
            value={totalCodes.toString()}
            icon={<Database className="h-6 w-6 text-primary" />}
          />
          <StatsCard
            title="Work Types"
            value={uniqueTypes.toString()}
            icon={<Building2 className="h-6 w-6 text-emerald-400" />}
          />
          <StatsCard
            title="Average Price"
            value={`£${avgPrice.toFixed(2)}`}
            icon={<Activity className="h-6 w-6 text-amber-400" />}
          />
        </div>

        {/* Main Content Section */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 rounded-2xl backdrop-blur-sm overflow-hidden">
          {/* Controls */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between p-6 border-b border-slate-700 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-primary/20">
                <Database className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-white">SOR Code Database</h2>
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
                  placeholder="Search codes..."
                  className="pl-10 pr-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:ring-2 focus:ring-primary transition w-full sm:w-80"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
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

              {/* Add Button */}
              <Button
                variant="primary"
                onClick={openAddModal}
                leftIcon={<Plus size={18} />}
                className="bg-primary hover:bg-primary/90 w-full sm:w-auto"
              >
                Add New Code
              </Button>
            </div>
          </div>

          {/* Content */}
          <div className="p-6">
            {viewMode === 'cards' ? (
              /* Cards View */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {paginatedCodes.map((code) => (
                  <SORCodeCard
                    key={code.sor_code}
                    code={code}
                    onEdit={() => openEditModal(code)}
                    onDelete={() => openDeleteModal(code)}
                  />
                ))}
              </div>
            ) : (
              /* Table View */
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-800/50 border-b border-slate-700">
                      <th className="text-left p-4 font-medium text-slate-300">SOR Code</th>
                      <th className="text-left p-4 font-medium text-slate-300">Short Description</th>
                      <th className="text-left p-4 font-medium text-slate-300">Unit</th>
                      <th className="text-left p-4 font-medium text-slate-300">Price</th>
                      <th className="text-left p-4 font-medium text-slate-300">Time (min)</th>
                      <th className="text-left p-4 font-medium text-slate-300">Type of Works</th>
                      <th className="text-left p-4 font-medium text-slate-300">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedCodes.map((code) => (
                      <tr
                        key={code.sor_code}
                        className="border-b border-slate-800 hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="p-4 text-white font-medium">{code.sor_code}</td>
                        <td className="p-4 text-slate-300 max-w-xs truncate">{code.short_description}</td>
                        <td className="p-4 text-slate-300">{code.unit}</td>
                        <td className="p-4 text-emerald-400 font-medium">£{code.price.toFixed(2)}</td>
                        <td className="p-4 text-slate-300">{code.time}</td>
                        <td className="p-4 text-slate-300 max-w-xs truncate">{code.type_of_works}</td>
                        <td className="p-4">
                          <div className="flex items-center space-x-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(code)}
                              className="text-slate-400 hover:text-white"
                            >
                              <Edit2 size={16} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openDeleteModal(code)}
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
            {paginatedCodes.length === 0 && (
              <div className="text-center py-12">
                <Database className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-white mb-2">No codes found</h3>
                <p className="text-slate-400 mb-6">
                  {searchTerm ? 'Try adjusting your search terms' : 'Get started by adding your first SOR code'}
                </p>
                {!searchTerm && (
                  <Button
                    variant="primary"
                    onClick={openAddModal}
                    leftIcon={<Plus size={18} />}
                  >
                    Add First Code
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center space-x-2 p-6 border-t border-slate-700">
              {getPaginationRange(currentPage, totalPages).map((page, idx) => {
                if (page === '...') {
                  return (
                    <span key={`ellipsis-${idx}`} className="px-2 flex items-center text-slate-400">
                      ...
                    </span>
                  );
                }
                const pageNum = page as number;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-4 py-2 rounded-lg transition-colors ${
                      currentPage === pageNum
                        ? 'bg-primary text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Add/Edit Modal */}
        <EnhancedModal
          isOpen={showAddModal || showEditModal}
          onClose={() => {
            setShowAddModal(false);
            setShowEditModal(false);
            setSelectedCode(null);
            setFormData(emptyFormData);
          }}
          title={showEditModal ? 'Edit SOR Code' : 'Add New SOR Code'}
        >
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormInput
                label="SOR Code"
                value={formData.sor_code}
                onChange={(value) => setFormData({ ...formData, sor_code: value as string })}
                placeholder="Enter SOR code"
                required
              />

              <FormInput
                label="Short Description"
                value={formData.short_description}
                onChange={(value) => setFormData({ ...formData, short_description: value as string })}
                placeholder="Brief description"
                required
              />

              <FormInput
                label="Unit"
                value={formData.unit}
                onChange={(value) => setFormData({ ...formData, unit: value as string })}
                placeholder="e.g., m², nr, m"
                required
              />

              <FormInput
                label="Price (£)"
                type="number"
                value={formData.price}
                onChange={(value) => setFormData({ ...formData, price: value as number })}
                placeholder="0.00"
                required
              />

              <FormInput
                label="Time (minutes)"
                value={formData.time}
                onChange={(value) => setFormData({ ...formData, time: value as string })}
                placeholder="Duration in minutes"
                required
              />

              <FormInput
                label="Type of Works"
                value={formData.type_of_works}
                onChange={(value) => setFormData({ ...formData, type_of_works: value as string })}
                placeholder="Category of work"
                required
              />
            </div>

            <FormInput
              label="Full Description"
              value={formData.full_description}
              onChange={(value) => setFormData({ ...formData, full_description: value as string })}
              placeholder="Detailed description of the work"
              multiline
            />

            <FormInput
              label="Lithuanian Description"
              value={formData.lithuanian_description}
              onChange={(value) => setFormData({ ...formData, lithuanian_description: value as string })}
              placeholder="Lithuanian translation"
              multiline
            />

            <div className="flex justify-end space-x-3 pt-6">
              <Button
                variant="ghost"
                onClick={() => {
                  setShowAddModal(false);
                  setShowEditModal(false);
                  setSelectedCode(null);
                  setFormData(emptyFormData);
                }}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={showEditModal ? handleEditCode : handleAddCode}
              >
                {showEditModal ? 'Save Changes' : 'Add Code'}
              </Button>
            </div>
          </div>
        </EnhancedModal>

        {/* Delete Confirmation Modal */}
        <EnhancedModal
          isOpen={showDeleteModal}
          onClose={() => {
            setShowDeleteModal(false);
            setSelectedCode(null);
          }}
          title="Confirm Deletion"
        >
          <div className="space-y-4">
            <div className="flex items-start space-x-3 text-amber-400">
              <Trash2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-white font-medium mb-2">
                  Are you sure you want to delete this SOR code?
                </p>
                <p className="text-slate-400 text-sm">
                  This action cannot be undone. The code "{selectedCode?.sor_code}" will be permanently removed from the system.
                </p>
              </div>
            </div>
            
            {selectedCode && (
              <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                <h4 className="text-white font-medium mb-2">Code Details:</h4>
                <div className="space-y-1 text-sm">
                  <p className="text-slate-300">
                    <span className="text-slate-400">Code:</span> {selectedCode.sor_code}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Description:</span> {selectedCode.short_description}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Price:</span> £{selectedCode.price.toFixed(2)}
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-end space-x-3 pt-4">
              <Button
                variant="ghost"
                onClick={() => {
                  setShowDeleteModal(false);
                  setSelectedCode(null);
                }}
                className="text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleDeleteCode}
                className="bg-red-600 hover:bg-red-700"
                leftIcon={<Trash2 size={16} />}
              >
                Delete Code
              </Button>
            </div>
          </div>
        </EnhancedModal>
      </div>
    </div>
  );
}

export default CodeTable;