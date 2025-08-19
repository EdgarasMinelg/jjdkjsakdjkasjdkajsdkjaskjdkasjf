import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Minus, AlertCircle, Upload } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import * as XLSX from 'xlsx';
import Papa from 'papaparse'; // (Retained for XLSX spec upload if needed)

// -----------------------------------------------------------------
// Types and Interfaces

interface SORCode {
  // Temporary client ID used for form handling only.
  // It will be replaced by the real specification id after insertion.
  id: string;
  code: string;
  location: string;
  notes: string;
  description: string;
  quantity: number;
  lithuanianDescription: string;
  duration: number; // stored in minutes
  typeOfWorks: string;
  unit: string;
  rate: number;
  discount: number;
  total: number;
}

interface JobFormData {
  address: string;
  jobNumber: string;
  keysafeCode: string;
  surveyor: string;
  type: 'VOID' | 'ELECTRIC' | 'OTHER_WORKS';
  additionalInfo: string;
  startDate: string;
  endDate: string;
  discountRate: number;
  sorCodes: SORCode[];
  // <-- removed team field
}

// Schedule Long row type from Supabase
interface ScheduleLongRow {
  sor_code: string;
  short_description: string;
  unit: string;
  price: number;
  full_description: string;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

type ScheduleRow = any[]; // Only used in spec upload for Excel header parsing

// Helper to calculate totals
const calculateTotals = (sorCodes: SORCode[]) => {
  const subtotal = sorCodes.reduce((sum, code) => sum + code.total, 0);
  const vat = subtotal * 0.2; // 20% VAT
  const grandTotal = subtotal + vat;
  return {
    subtotal: subtotal.toFixed(2),
    vat: vat.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  };
};

// -----------------------------------------------------------------
// Component

export function NewJobPage() {
  const navigate = useNavigate();

  // ---------------- State ----------------
  const [formData, setFormData] = useState<JobFormData>({
    address: '',
    jobNumber: '',
    keysafeCode: '',
    surveyor: '',
    type: 'VOID',
    additionalInfo: '',
    startDate: '',
    endDate: '',
    discountRate: 6.5,
    sorCodes: [],
  });
  const [totals, setTotals] = useState({
    subtotal: '0.00',
    vat: '0.00',
    grandTotal: '0.00',
  });

  // Modals and form errors
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showSpecUploadModal, setShowSpecUploadModal] = useState(false);
  const [showRemoveConfirmModal, setShowRemoveConfirmModal] = useState(false);
  const [sorCodeToRemove, setSorCodeToRemove] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof JobFormData, string>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // schedule_long data from Supabase
  const [scheduleData, setScheduleData] = useState<ScheduleLongRow[]>([]);

  // ---------------- Effects ----------------
  useEffect(() => {
    loadScheduleLong();
  }, []);

  useEffect(() => {
    setTotals(calculateTotals(formData.sorCodes));
  }, [formData.sorCodes]);

  // ---------------- Load schedule_long ----------------
  async function loadScheduleLong() {
    try {
      let allData: ScheduleLongRow[] = [];
      let start = 0;
      const chunkSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('schedule_long')
          .select('*')
          .order('sor_code', { ascending: true })
          .range(start, start + chunkSize - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;

        allData = allData.concat(data);
        start += chunkSize;

        if (data.length < chunkSize) break;
      }
      console.log('Total schedule_long rows fetched:', allData.length);
      setScheduleData(allData);
    } catch (err) {
      console.error('Error loading schedule data:', err);
      toast.error('Failed to load schedule data');
    }
  }

  // ---------------- Validate Form ----------------
  function validateForm() {
    const errors: Partial<Record<keyof JobFormData, string>> = {};
    if (!formData.address) errors.address = 'Address is required';
    if (!formData.jobNumber) errors.jobNumber = 'Job number is required';
    if (!formData.surveyor) errors.surveyor = 'Surveyor is required';
    if (!formData.startDate) errors.startDate = 'Start date is required';
    if (!formData.endDate) errors.endDate = 'End date is required';

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  // ---------------- handleChange ----------------
  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;

    if (name === 'discountRate') {
      const newRate = parseFloat(value) || 0;
      setFormData((prev) => ({
        ...prev,
        discountRate: newRate,
        sorCodes: prev.sorCodes.map((code) => {
          const newDiscount = (code.rate * newRate) / 100;
          const newTotal = code.quantity * (code.rate + newDiscount);
          return { ...code, discount: newDiscount, total: newTotal };
        }),
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }

    if (formErrors[name as keyof JobFormData]) {
      setFormErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }

  // ---------------- handleSubmit ----------------
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (validateForm()) {
      setShowConfirmModal(true);
    }
  }

  // ---------------- createJobStorageFolders ----------------
  // Updated: Only create the root job folder with a single .keep file.
  async function createJobStorageFolders(jobData: any) {
    try {
      const date = new Date(formData.startDate);
      const year = date.getFullYear();
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const basePath = `${year}/${month}/${formData.type}/${jobData.id}`;
      const bucket = 'job-images';

      const dummyFile = new Blob([''], { type: 'text/plain' });
      const path = `${basePath}/.keep`;

      const { error } = await supabase.storage.from(bucket).upload(path, dummyFile, { upsert: true });
      if (error) {
        console.error('Error creating job root folder:', error);
      }
    } catch (err) {
      console.error('Error creating storage folder:', err);
    }
  }

  // ---------------- handleConfirmSubmit ----------------
  async function handleConfirmSubmit() {
    try {
      setIsSubmitting(true);
      const totalDuration = formData.sorCodes.reduce((sum, code) => sum + code.duration, 0);

      // 1) Insert into jobs
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .insert({
          job_number: formData.jobNumber,
          type: formData.type,
          address: formData.address,
          start_date: formData.startDate,
          end_date: formData.endDate,
          trukme: totalDuration,
          price: parseFloat(totals.subtotal),
          vat: parseFloat(totals.vat),
          grand_total: parseFloat(totals.grandTotal),
          status: 'pending',
          keysafe_code: formData.keysafeCode,
          additional_info: formData.additionalInfo || null,
          surveyor: formData.surveyor
        })
        .select()
        .single();
      if (jobError) throw jobError;

      // 2) Insert SOR codes into specification with .select() to retrieve real IDs
      const { data: specData, error: specError } = await supabase
        .from('specification')
        .insert(
          formData.sorCodes.map((code, index) => ({
            job_id: jobData.id,
            sor_code: code.code,
            location: code.location,
            notes: code.notes,
            description: code.description,
            quantity: code.quantity,
            liet_aprasymas: code.lithuanianDescription,
            trukme: code.duration,
            type_of_works: code.typeOfWorks,
            unit: code.unit,
            rate: code.rate,
            discount: code.discount,
            total: code.total,
            code_number: index + 1,
          }))
        )
        .select();
      if (specError) throw specError;

      // 3) Insert into liveboard (no team)
      const { error: liveboardError } = await supabase
        .from('liveboard')
        .insert({
          job_id: jobData.id,
          team_id: null,
          status: 'pending',
        });
      if (liveboardError) throw liveboardError;

      // 4) Create storage folder at the job root using the real job ID
      await createJobStorageFolders(jobData);

      toast.success('Job created successfully!');
      navigate('/manager/jobs');
    } catch (error) {
      console.error('Error creating job:', error);
      toast.error('Failed to create job');
    } finally {
      setIsSubmitting(false);
      setShowConfirmModal(false);
    }
  }

  // ---------------- SOR Code Helpers ----------------
  function addSORCode() {
    // Generate a temporary ID for client use only.
    const newCode: SORCode = {
      id: Date.now().toString(), // temporary
      code: '',
      location: '',
      notes: '',
      description: '',
      quantity: 0,
      lithuanianDescription: '',
      duration: 0,
      typeOfWorks: '',
      unit: '',
      rate: 0,
      discount: 0,
      total: 0,
    };
    setFormData((prev) => ({
      ...prev,
      sorCodes: [...prev.sorCodes, newCode],
    }));
  }

  function promptRemoveSORCode(id: string) {
    setSorCodeToRemove(id);
    setShowRemoveConfirmModal(true);
  }

  function confirmRemoveSORCode() {
    if (sorCodeToRemove) {
      setFormData((prev) => ({
        ...prev,
        sorCodes: prev.sorCodes.filter((code) => code.id !== sorCodeToRemove),
      }));
      setShowRemoveConfirmModal(false);
      setSorCodeToRemove(null);
    }
  }

  function updateSORCode(id: string, field: keyof SORCode, value: string | number) {
    setFormData((prev) => ({
      ...prev,
      sorCodes: prev.sorCodes.map((code) => {
        if (code.id === id) {
          const updatedCode = { ...code, [field]: value };
          if (field === 'quantity' || field === 'rate' || field === 'discount') {
            const quantity = field === 'quantity' ? Number(value) : code.quantity;
            const rate = field === 'rate' ? Number(value) : code.rate;
            const discount = field === 'discount' ? Number(value) : code.discount;
            updatedCode.total = quantity * (rate + discount);
          }
          return updatedCode;
        }
        return code;
      }),
    }));
  }

  function normalizeSorCode(sorCode: string) {
    return /^\d{5}$/.test(sorCode) ? '0' + sorCode : sorCode;
  }

  function findScheduleRow(sorCode: string): ScheduleLongRow | undefined {
    const input = sorCode.toLowerCase().trim();
    let matchedRow = scheduleData.find(
      (row) => row.sor_code.trim().toLowerCase() === input
    );
    if (!matchedRow) {
      matchedRow = scheduleData.find(
        (row) => row.sor_code.trim().toLowerCase() === input + 'v'
      );
    }
    return matchedRow;
  }

  function handleSorCodeChange(id: string, rawCode: string) {
    const code = normalizeSorCode(rawCode.trim());
    const matched = findScheduleRow(code);
    if (!matched) {
      toast.error(`SOR Code "${rawCode}" not found in schedule!`);
      return;
    }
    setFormData((prev) => ({
      ...prev,
      sorCodes: prev.sorCodes.map((sor) => {
        if (sor.id === id) {
          const rate = matched.price || 0;
          const discount = (rate * prev.discountRate) / 100;
          const quantity = sor.quantity || 0;
          const total = quantity * (rate + discount);
          return {
            ...sor,
            code,
            description: matched.full_description || '',
            unit: matched.unit || '',
            rate,
            discount,
            duration: Number(matched.time) || 0,
            typeOfWorks: matched.type_of_works || '',
            lithuanianDescription: matched.lithuanian_description || '',
            total,
          };
        }
        return sor;
      }),
    }));
  }

  // ---------------- handleSpecUpload (Excel) ----------------
  function handleSpecUpload(file: File) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = new Uint8Array(e.target?.result as ArrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as string[][];

      if (rows.length < 2) {
        toast.error('Excel file seems empty');
        return;
      }

      const headers = rows[0].map((h) => h.toString().trim().toLowerCase());
      const required = ['sor code', 'location', 'notes', 'qt'];

      for (let i = 0; i < required.length; i++) {
        if (!headers[i] || headers[i] !== required[i]) {
          toast.error(`Invalid header in column ${i + 1}`);
          return;
        }
      }

      const hasDiscountColumn = headers.includes('discount');
      const newSorCodes: SORCode[] = [];
      const skippedCodes: string[] = [];

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (row.length < 4) continue;

        let sorCode = normalizeSorCode(row[0]?.toString().trim() || '');
        const matched = findScheduleRow(sorCode);
        if (!matched) {
          skippedCodes.push(sorCode);
          continue;
        }

        const rate = matched.price || 0;
        const quantity = parseFloat(row[3]) || 0;
        const discount = hasDiscountColumn
          ? parseFloat(row[headers.indexOf('discount')]) || 0
          : (rate * formData.discountRate) / 100;
        const total = quantity * (rate + discount);

        newSorCodes.push({
          id: Date.now().toString() + '-' + i, // temporary id; will be replaced by real DB id after insert
          code: sorCode,
          location: row[1]?.toString().trim() || '',
          notes: row[2]?.toString().trim() || '',
          description: matched.full_description || '',
          quantity,
          lithuanianDescription: matched.lithuanian_description || '',
          duration: Number(matched.time) || 0,
          typeOfWorks: matched.type_of_works || '',
          unit: matched.unit || '',
          rate,
          discount,
          total,
        });
      }

      setFormData((prev) => ({
        ...prev,
        sorCodes: [...prev.sorCodes, ...newSorCodes],
      }));

      if (skippedCodes.length > 0) {
        toast.error(`Some SOR codes were not found: ${skippedCodes.join(', ')}`);
      } else {
        toast.success('Specification uploaded successfully!');
      }

      setShowSpecUploadModal(false);
    };

    reader.onerror = () => {
      toast.error('Error reading file');
    };

    reader.readAsArrayBuffer(file);
  }

  // ---------------- Render JSX ----------------
  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center space-x-4">
        <Button
          variant="ghost"
          onClick={() => navigate('/manager/jobs')}
          leftIcon={<ArrowLeft size={20} />}
        >
          Go Back
        </Button>
        <h1 className="text-2xl font-bold">Create New Job</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Job Information */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-semibold">Job Information</h2>
            <div className="space-y-2">
              <label htmlFor="jobNumber" className="block text-sm">
                Job Number
              </label>
              <input
                id="jobNumber"
                name="jobNumber"
                type="text"
                className={`input ${formErrors.jobNumber ? 'border-red-500' : ''}`}
                value={formData.jobNumber}
                onChange={handleChange}
              />
              {formErrors.jobNumber && (
                <p className="text-sm text-red-500">{formErrors.jobNumber}</p>
              )}
            </div>
            <div className="space-y-2">
              <label htmlFor="address" className="block text-sm">
                Address
              </label>
              <input
                id="address"
                name="address"
                type="text"
                className={`input ${formErrors.address ? 'border-red-500' : ''}`}
                value={formData.address}
                onChange={handleChange}
              />
              {formErrors.address && (
                <p className="text-sm text-red-500">{formErrors.address}</p>
              )}
            </div>
            <div className="space-y-2">
              <label htmlFor="keysafeCode" className="block text-sm">
                Keysafe Code
              </label>
              <input
                id="keysafeCode"
                name="keysafeCode"
                type="text"
                className="input"
                value={formData.keysafeCode}
                onChange={handleChange}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="surveyor" className="block text-sm">
                Surveyor
              </label>
              <input
                id="surveyor"
                name="surveyor"
                type="text"
                className={`input ${formErrors.surveyor ? 'border-red-500' : ''}`}
                value={formData.surveyor}
                onChange={handleChange}
              />
              {formErrors.surveyor && (
                <p className="text-sm text-red-500">{formErrors.surveyor}</p>
              )}
            </div>
            <div className="space-y-2">
              <label htmlFor="type" className="block text-sm">
                Type
              </label>
              <select
                id="type"
                name="type"
                className="input"
                value={formData.type}
                onChange={handleChange}
              >
                <option value="VOID">VOID</option>
                <option value="ELECTRIC">ELECTRIC</option>
                <option value="OTHER_WORKS">OTHER WORKS</option>
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="additionalInfo" className="block text-sm">
                Additional Information
              </label>
              <textarea
                id="additionalInfo"
                name="additionalInfo"
                className="input min-h-[100px]"
                value={formData.additionalInfo}
                onChange={handleChange}
              />
            </div>
          </div>

          {/* Dates & Summary */}
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-lg p-6 space-y-4">
              <h2 className="text-xl font-semibold">Job Dates</h2>
              <div className="space-y-2">
                <label htmlFor="startDate" className="block text-sm">
                  Start Date
                </label>
                <input
                  id="startDate"
                  name="startDate"
                  type="date"
                  className={`input ${formErrors.startDate ? 'border-red-500' : ''}`}
                  value={formData.startDate}
                  onChange={handleChange}
                />
                {formErrors.startDate && (
                  <p className="text-sm text-red-500">{formErrors.startDate}</p>
                )}
              </div>
              <div className="space-y-2">
                <label htmlFor="endDate" className="block text-sm">
                  End Date
                </label>
                <input
                  id="endDate"
                  name="endDate"
                  type="date"
                  className={`input ${formErrors.endDate ? 'border-red-500' : ''}`}
                  value={formData.endDate}
                  onChange={handleChange}
                />
                {formErrors.endDate && (
                  <p className="text-sm text-red-500">{formErrors.endDate}</p>
                )}
              </div>
            </div>
            <div className="bg-card border border-border rounded-lg p-6 space-y-4">
              <h2 className="text-xl font-semibold">Summary</h2>
              <div className="space-y-2">
                <label className="block text-sm">Total Sum</label>
                <input
                  type="text"
                  className="input bg-muted/50"
                  value={`£${totals.subtotal}`}
                  disabled
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm">VAT @ 20%</label>
                <input
                  type="text"
                  className="input bg-muted/50"
                  value={`£${totals.vat}`}
                  disabled
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm">Grand Total</label>
                <input
                  type="text"
                  className="input bg-muted/50"
                  value={`£${totals.grandTotal}`}
                  disabled
                />
              </div>
            </div>
          </div>
        </div>

        {/* SOR Codes Section */}
        <div className="bg-card border border-border rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">SOR Codes</h2>
            <div className="space-x-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowSpecUploadModal(true)}
                leftIcon={<Upload size={16} />}
              >
                Upload Spec
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={addSORCode}
                leftIcon={<Plus size={16} />}
              >
                Add SOR Code
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="discountRate" className="block text-sm">
              Default Discount Rate (%)
            </label>
            <input
              id="discountRate"
              name="discountRate"
              type="number"
              step="0.1"
              min="0"
              max="100"
              className="input w-48"
              value={formData.discountRate}
              onChange={handleChange}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="p-2 min-w-[120px]">SOR Code</th>
                  <th className="p-2 min-w-[150px]">Location</th>
                  <th className="p-2 min-w-[150px]">Notes</th>
                  <th className="p-2 min-w-[200px]">Description</th>
                  <th className="p-2 min-w-[80px]">QT</th>
                  <th className="p-2 min-w-[200px]">Lietuviskas Aprasymas</th>
                  <th className="p-2 min-w-[80px]">Trukme</th>
                  <th className="p-2 min-w-[150px]">Type of Works</th>
                  <th className="p-2 min-w-[80px]">Unit</th>
                  <th className="p-2 min-w-[140px]">Rate (£)</th>
                  <th className="p-2 min-w-[140px]">Discount (£)</th>
                  <th className="p-2 min-w-[140px]">Total (£)</th>
                  <th className="p-2 min-w-[100px]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {formData.sorCodes.map((code) => (
                  <tr key={code.id} className="border-b border-border">
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.code}
                        onChange={(e) => {
                          const newVal = e.target.value;
                          updateSORCode(code.id, 'code', newVal);
                          if (newVal.trim()) {
                            handleSorCodeChange(code.id, newVal);
                          }
                        }}
                        title={code.code}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.location}
                        onChange={(e) => updateSORCode(code.id, 'location', e.target.value)}
                        title={code.location}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.notes}
                        onChange={(e) => updateSORCode(code.id, 'notes', e.target.value)}
                        title={code.notes}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.description}
                        onChange={(e) => updateSORCode(code.id, 'description', e.target.value)}
                        title={code.description}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        className="input w-full"
                        value={code.quantity}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          updateSORCode(code.id, 'quantity', val);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.lithuanianDescription}
                        onChange={(e) => updateSORCode(code.id, 'lithuanianDescription', e.target.value)}
                        title={code.lithuanianDescription}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        className="input w-full"
                        value={code.duration}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          updateSORCode(code.id, 'duration', val);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.typeOfWorks}
                        onChange={(e) => updateSORCode(code.id, 'typeOfWorks', e.target.value)}
                        title={code.typeOfWorks}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input w-full"
                        value={code.unit}
                        onChange={(e) => updateSORCode(code.id, 'unit', e.target.value)}
                        title={code.unit}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        className="input w-full"
                        value={code.rate}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          updateSORCode(code.id, 'rate', val);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        className="input w-full"
                        value={code.discount}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          updateSORCode(code.id, 'discount', val);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        className="input bg-muted/50 w-full"
                        value={`£${code.total.toFixed(2)}`}
                        disabled
                      />
                    </td>
                    <td className="p-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => promptRemoveSORCode(code.id)}
                        leftIcon={<Minus size={16} />}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Buttons */}
        <div className="flex justify-end space-x-4">
          <Button variant="ghost" onClick={() => navigate('/manager/jobs')} type="button">
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Create Job
          </Button>
        </div>
      </form>

      {/* Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Job Creation"
      >
        <div className="space-y-4">
          <div className="flex items-start space-x-3 text-primary">
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <p>Please review all the details before confirming.</p>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Job Summary:</p>
            <ul className="text-sm space-y-1">
              <li>Job Number: {formData.jobNumber}</li>
              <li>Address: {formData.address}</li>
              <li>Type: {formData.type}</li>
              <li>Total Amount: £{totals.grandTotal}</li>
              <li>
                Total Duration: {formData.sorCodes.reduce((sum, code) => sum + code.duration, 0)} minutes
              </li>
            </ul>
          </div>
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              variant="ghost"
              onClick={() => setShowConfirmModal(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating...' : 'Confirm & Create'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Upload Spec Modal */}
      <Modal
        isOpen={showSpecUploadModal}
        onClose={() => setShowSpecUploadModal(false)}
        title="Upload Specification Excel File"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Select an Excel file (<code>.xlsx</code>) with columns:
            <br />
            <strong>SOR Code, Location, Notes, QT</strong> (in that order).
          </p>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleSpecUpload(e.target.files[0]);
              }
            }}
          />
          <div className="flex justify-end pt-4">
            <Button variant="ghost" onClick={() => setShowSpecUploadModal(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* Remove SOR Code Confirmation Modal */}
      <Modal
        isOpen={showRemoveConfirmModal}
        onClose={() => setShowRemoveConfirmModal(false)}
        title="Remove SOR Code"
      >
        <div className="space-y-4">
          <div className="flex items-start space-x-3 text-primary">
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <p>Are you sure you want to remove this SOR code?</p>
          </div>
          <div className="flex justify-end space-x-2 pt-4">
            <Button variant="ghost" onClick={() => setShowRemoveConfirmModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={confirmRemoveSORCode}>
              Yes, Remove
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default NewJobPage;
