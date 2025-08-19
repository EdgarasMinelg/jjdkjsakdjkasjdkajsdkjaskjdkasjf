// src/pages/operative/JobExtras.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Camera,
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast, Toaster } from 'react-hot-toast';
import { Modal } from '../../components/ui/Modal';

/** ─────────────── Types ─────────────── */
interface Job {
  id: string;
  job_number: string;
  address: string;
  type: string;
  start_date: string;
}

interface SORCode {
  sor_code: string;
  description: string;
  unit: string;
}

interface Subcategory2 { name: string; sorCodes: SORCode[] }
interface Subcategory1 { name: string; subcategories2: Subcategory2[] }
interface Category      { name: string; subcategories1: Subcategory1[] }
interface LocationData  { id: string; name: string; categories: Category[] }

interface SelectedExtra {
  location: string;
  category: string;
  subcategory1: string;
  subcategory2: string;
  sorCode: string;
  description: string;
  unit: string;
  quantity: number;
  notes: string;
  pictures: File[];
}

interface ExtraSubmission {
  id: string;
  sor_code: string;
  location: string;
  category: string;
  note: string | null;
  status: string;
}

/** ─────────────── Component ─────────────── */
export function ManagerExtraSubmit() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate  = useNavigate();
  const wizardRef = useRef<HTMLDivElement>(null);

  /** Job info */
  const [jobDetails, setJobDetails] = useState<Job|null>(null);
  const [loadingJob,  setLoadingJob]  = useState(true);
  const [errorJob,    setErrorJob]    = useState<string|null>(null);

  /** Catalog */
  const [locations,            setLocations]            = useState<LocationData[]>([]);
  const [selectedLocation,     setSelectedLocation]     = useState<string|null>(null);
  const [selectedCategory,     setSelectedCategory]     = useState<string|null>(null);
  const [selectedSubcategory1, setSelectedSubcategory1] = useState<string|null>(null);
  const [selectedSubcategory2, setSelectedSubcategory2] = useState<string|null>(null);

  /** Draft extra */
  const [draftExtra, setDraftExtra] = useState<SelectedExtra|null>(null);

  /** Submission state */
  const [isSubmitting, setIsSubmitting] = useState(false);

  /** Submitted extras */
  const [submittedExtras, setSubmittedExtras] = useState<ExtraSubmission[]>([]);
  const [loadingExtras,   setLoadingExtras]   = useState(true);
  const [errorExtras,     setErrorExtras]     = useState<string|null>(null);

  /** Wizard step */
  const [activeStep, setActiveStep] = useState(0);

  /** Upload modal */
  const [showUploadModal, setShowUploadModal]   = useState(false);
  const [selectedImageFile, setSelectedImageFile] = useState<File|null>(null);
  const openUploadModal = () => setShowUploadModal(true);
  const cancelUpload    = () => { setShowUploadModal(false); setSelectedImageFile(null); };
  const confirmUpload   = () => {
    if (!draftExtra || !selectedImageFile) return;
    setDraftExtra({
      ...draftExtra,
      pictures: [...draftExtra.pictures, selectedImageFile],
    });
    cancelUpload();
  };

  /** Fetch job & catalog */
  useEffect(() => {
    if (!jobId) {
      setErrorJob('No job ID provided.');
      setLoadingJob(false);
      return;
    }
    fetchJobDetails(jobId);
    fetchExtraWorkCatalog();
  }, [jobId]);

  /** Fetch submitted extras once jobDetails arrives */
  useEffect(() => {
    if (jobDetails) fetchSubmittedExtras();
  }, [jobDetails]);

  async function fetchJobDetails(id: string) {
    setLoadingJob(true);
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, job_number, address, type, start_date')
        .eq('id', id)
        .single();
      if (error || !data) throw error || new Error('Job not found');
      setJobDetails(data);
    } catch (e) {
      console.error(e);
      setErrorJob('Failed to load job details.');
    } finally {
      setLoadingJob(false);
    }
  }

  async function fetchExtraWorkCatalog() {
    try {
      const pageSize = 1000;
      let from = 0, to = pageSize - 1;
      let allRows: any[] = [];
      while (true) {
        const { data, error } = await supabase
          .from('extra_work_catalog')
          .select('*')
          .range(from, to);
        if (error) throw error;
        if (!data?.length) break;
        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
        to   += pageSize;
      }

      type CatLvl = Record<string,{ subcat1: Record<string,{ subcat2: Record<string,SORCode[]> }> }>;
      const locMap: Record<string,{ name: string; categories: CatLvl }> = {};

      allRows.forEach(r => {
        const loc = r.location.trim();
        const cat = r.category.trim();
        const s1  = (r.subcategory1||'').trim();
        const s2  = (r.subcategory2||'').trim();
        const code: SORCode = {
          sor_code:   r.sor_code,
          description:r.description,
          unit:       r.unit,
        };
        if (!locMap[loc]) locMap[loc] = { name: loc, categories: {} };
        if (!locMap[loc].categories[cat]) locMap[loc].categories[cat] = { subcat1: {} };
        if (!locMap[loc].categories[cat].subcat1[s1]) locMap[loc].categories[cat].subcat1[s1] = { subcat2: {} };
        if (!locMap[loc].categories[cat].subcat1[s1].subcat2[s2])
          locMap[loc].categories[cat].subcat1[s1].subcat2[s2] = [];
        locMap[loc].categories[cat].subcat1[s1].subcat2[s2].push(code);
      });

      const locs: LocationData[] = Object.entries(locMap).map(([key,{name,categories}]) => ({
        id: key.toLowerCase().replace(/\s+/g,''), name,
        categories: Object.entries(categories).map(([catName,catBucket]) => ({
          name: catName,
          subcategories1: Object.entries(catBucket.subcat1).map(([s1Name,s1Bucket]) => ({
            name: s1Name,
            subcategories2: Object.entries(s1Bucket.subcat2).map(([s2Name,sorCodes]) => ({
              name: s2Name,
              sorCodes,
            })),
          })),
        })),
      }));

      setLocations(locs);
    } catch (e) {
      console.error(e);
      toast.error('Failed to load extra works catalog.');
    }
  }

  async function fetchSubmittedExtras() {
    setLoadingExtras(true);
    try {
      const { data, error } = await supabase
        .from('extra_work_submissions')
        .select('id, sor_code, location, category, note, status')
        .eq('job_id', jobDetails!.id)
        .order('submitted_at', { ascending: false });
      if (error) throw error;
      setSubmittedExtras(data || []);
    } catch (e) {
      console.error(e);
      setErrorExtras('Failed to load submitted extras.');
    } finally {
      setLoadingExtras(false);
    }
  }

  /** Wizard nav helpers */
  const handleNextStep = () => {
    if (activeStep < steps.length - 1) setActiveStep(s => s + 1);
  };
  const handlePrevStep = () => {
    if (activeStep > 0) setActiveStep(s => s - 1);
  };

  /** Build draftExtra from SOR selection */
  function selectSORCode(sor: SORCode) {
    if (!selectedLocation || !selectedCategory || selectedSubcategory1 == null || selectedSubcategory2 == null) return;
    const locName = locations.find(l => l.id === selectedLocation)!.name;
    setDraftExtra({
      location: locName,
      category: selectedCategory,
      subcategory1: selectedSubcategory1,
      subcategory2: selectedSubcategory2,
      sorCode: sor.sor_code,
      description: sor.description,
      unit: sor.unit,
      quantity: 0,
      notes: '',
      pictures: [],
    });
  }

  function updateDraft(fields: Partial<SelectedExtra>) {
    if (!draftExtra) return;
    setDraftExtra({ ...draftExtra, ...fields });
  }

  const isDraftValid = draftExtra
    && draftExtra.quantity > 0
    && draftExtra.notes.trim() !== ''
    && draftExtra.pictures.length > 0;

  /** Submit extra */
  async function handleSubmitExtra() {
    if (!jobDetails || !draftExtra) return;
    setIsSubmitting(true);
    const tid = toast.loading('Submitting extra…');
    try {
      const { data: auth } = await supabase.auth.getUser();
      const operativeId = auth?.user?.id;
      if (!operativeId) throw new Error('Not authenticated');

      const insertObj = {
        job_id:      jobDetails.id,
        operative_id:operativeId,
        location:    draftExtra.location,
        category:    draftExtra.category,
        sor_code:    draftExtra.sorCode,
        description: draftExtra.description,
        quantity:    draftExtra.quantity,
        unit:        draftExtra.unit,
        note:        draftExtra.notes.trim(),
        status:      'pending',
        submitted_at: new Date().toISOString(),
      };

      const { data: row, error } = await supabase
        .from('extra_work_submissions')
        .insert(insertObj)
        .select()
        .single();

      if (error || !row) throw error || new Error('Insert failed');

      // upload pictures
      const year  = new Date(jobDetails.start_date).getFullYear().toString();
      const month = String(new Date(jobDetails.start_date).getMonth() + 1).padStart(2, '0');
      for (let i = 0; i < draftExtra.pictures.length; i++) {
        const file = draftExtra.pictures[i];
        const ext  = file.name.split('.').pop() || 'jpg';
        const path = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/extra-work/${row.id}/before-${i+1}.${ext}`;
// 1️⃣ upload to storage
const { error: uploadError } = await supabase
  .storage
  .from('job-images')
  .upload(path, file);
if (uploadError) console.error('Upload error:', uploadError);

// 2️⃣ record attachment
const { error: attachError } = await supabase
  .from('extra_work_attachments')
  .insert({ submission_id: row.id, image_url: path });
if (attachError) console.error('Attachment insert error:', attachError);
      }

      setSubmittedExtras(prev => [
        { id: row.id, sor_code: row.sor_code, location: row.location, category: row.category, note: row.note, status: row.status },
        ...prev
      ]);

      // reset wizard
      setDraftExtra(null);
      setSelectedLocation(null);
      setSelectedCategory(null);
      setSelectedSubcategory1(null);
      setSelectedSubcategory2(null);
      setActiveStep(0);

      toast.success('Extra submitted!', { id: tid });
    } catch (e) {
      console.error(e);
      toast.error('Failed to submit extra.', { id: tid });
    } finally {
      setIsSubmitting(false);
    }
  }

  /** Optional custom sort order for locations */
  const LOCATION_ORDER = [
    'GENERAL','FRONT GARDEN','REAR GARDEN','HALLWAY','KITCHEN',
    'BATHROOM','SHOWER ROOM','WC','LIVING ROOM','DINING ROOM',
    'BEDROOM','BEDROOM 2','BEDROOM 3',
  ];

  /** ─────────────── Six Wizard Steps ─────────────── */
  const steps = [
    <div key="step1" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 1: Select Location</h2>
      {locations.length === 0 ? (
        <p className="text-sm text-muted-foreground">Loading locations…</p>
      ) : (
        <div className="flex flex-col space-y-2">
          {locations
            .slice()
            .sort((a,b) => LOCATION_ORDER.indexOf(a.name) - LOCATION_ORDER.indexOf(b.name))
            .map(loc => (
              <button
                key={loc.id}
                className={`p-4 rounded-lg border ${
                  selectedLocation === loc.id
                    ? 'border-primary bg-primary/10'
                    : 'border-border hover:border-primary/50'
                }`}
                onClick={() => {
                  setSelectedLocation(loc.id);
                  setSelectedCategory(null);
                  setSelectedSubcategory1(null);
                  setSelectedSubcategory2(null);
                  setDraftExtra(null);
                  handleNextStep();
                }}
              >
                {loc.name}
              </button>
            ))}
        </div>
      )}
    </div>,

    <div key="step2" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 2: Select Category</h2>
      {selectedLocation && (
        <p className="text-sm text-muted-foreground">
          {locations.find(l => l.id === selectedLocation)?.name}
        </p>
      )}
      <div className="flex flex-col space-y-2">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.slice()
          .sort((a,b) => a.name.localeCompare(b.name))
          .map(cat => (
            <button
              key={cat.name}
              className={`p-4 rounded-lg border ${
                selectedCategory === cat.name
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => {
                setSelectedCategory(cat.name);
                setSelectedSubcategory1(null);
                setSelectedSubcategory2(null);
                setDraftExtra(null);

                // skip to SOR if no subcategories
                const onlyEmpty = cat.subcategories1.length === 1 && cat.subcategories1[0].name === '';
                if (onlyEmpty) {
                  setSelectedSubcategory1('');
                  setSelectedSubcategory2('');
                  setActiveStep(4);
                } else {
                  handleNextStep();
                }
              }}
            >
              {cat.name}
            </button>
          ))}
      </div>
    </div>,

    <div key="step3" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 3: Select Subcategory 1</h2>
      {selectedLocation && selectedCategory && (
        <p className="text-sm text-muted-foreground">
          {locations.find(l => l.id === selectedLocation)?.name} – {selectedCategory}
        </p>
      )}
      <div className="flex flex-col space-y-2">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.find(c => c.name === selectedCategory)
          ?.subcategories1.slice()
          .sort((a,b) => a.name.localeCompare(b.name))
          .map(sub1 => (
            <button
              key={sub1.name}
              className={`p-4 rounded-lg border ${
                selectedSubcategory1 === sub1.name
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => {
                setSelectedSubcategory1(sub1.name);
                setSelectedSubcategory2(null);
                setDraftExtra(null);

                const onlyEmpty = sub1.subcategories2.length === 1 && sub1.subcategories2[0].name === '';
                if (onlyEmpty) {
                  setSelectedSubcategory2('');
                  setActiveStep(4);
                } else {
                  handleNextStep();
                }
              }}
            >
              {sub1.name}
            </button>
          ))}
      </div>
    </div>,

    <div key="step4" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 4: Select Subcategory 2</h2>
      {selectedLocation && selectedCategory && selectedSubcategory1 && (
        <p className="text-sm text-muted-foreground">
          {locations.find(l => l.id === selectedLocation)?.name} – {selectedCategory} – {selectedSubcategory1}
        </p>
      )}
      <div className="flex flex-col space-y-2">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.find(c => c.name === selectedCategory)
          ?.subcategories1.find(s1 => s1.name === selectedSubcategory1)
          ?.subcategories2.slice()
          .sort((a,b) => a.name.localeCompare(b.name))
          .map(sub2 => (
            <button
              key={sub2.name}
              className={`p-4 rounded-lg border ${
                selectedSubcategory2 === sub2.name
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => {
                setSelectedSubcategory2(sub2.name);
                setDraftExtra(null);
                handleNextStep();
              }}
            >
              {sub2.name}
            </button>
          ))}
      </div>
    </div>,

    <div key="step5" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 5: Select Extra Work (SOR)</h2>
      {selectedLocation && selectedCategory && selectedSubcategory1 && selectedSubcategory2 && (
        <p className="text-sm text-muted-foreground">
          {locations.find(l => l.id === selectedLocation)?.name}
          {' – '}{selectedCategory}
          {' – '}{selectedSubcategory1}
          {' – '}{selectedSubcategory2}
        </p>
      )}
      <div className="space-y-4">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.find(c => c.name === selectedCategory)
          ?.subcategories1.find(s1 => s1.name === selectedSubcategory1)
          ?.subcategories2.find(s2 => s2.name === selectedSubcategory2)
          ?.sorCodes.map(sor => (
            <div
              key={sor.sor_code}
              className="flex items-center justify-between p-4 rounded-lg bg-muted/30"
            >
              <div>
                <p className="font-medium">{sor.sor_code}</p>
                <p className="text-sm text-muted-foreground">{sor.description}</p>
                <p className="text-sm text-muted-foreground">Unit: {sor.unit}</p>
              </div>
              <Button
                leftIcon={<Plus size={16} />}
                onClick={() => {
                  selectSORCode(sor);
                  handleNextStep();
                }}
              >
                Select
              </Button>
            </div>
          ))}
      </div>
    </div>,

    <div key="step6" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 6: Enter Extra Details</h2>
      {draftExtra && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p>
              <strong>
                {draftExtra.location} – {draftExtra.category} – {draftExtra.subcategory1} – {draftExtra.subcategory2} – {draftExtra.sorCode}
              </strong>
            </p>
            <p className="text-sm text-muted-foreground">{draftExtra.description}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-sm">Quantity</label>
              <input
                type="number"
                min={1}
                step="any"
                value={draftExtra.quantity || ''}
                onChange={e => updateDraft({ quantity: parseFloat(e.target.value) || 0 })}
                className="input"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm">Notes</label>
              <input
                type="text"
                value={draftExtra.notes}
                onChange={e => updateDraft({ notes: e.target.value })}
                className="input"
                placeholder="Enter any notes..."
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-sm">
              Pictures ({draftExtra.pictures.length} selected)
            </label>
            <Button variant="secondary" leftIcon={<Camera size={16} />} onClick={openUploadModal}>
              Add Pictures
            </Button>
            {draftExtra.pictures.length > 0 && (
              <ul className="list-disc list-inside space-y-1 mt-2">
                {draftExtra.pictures.map((pic, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    {pic.name}
                    <button
                      className="text-red-500 hover:text-red-300"
                      onClick={() =>
                        updateDraft({ pictures: draftExtra.pictures.filter((_, idx) => idx !== i) })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>,
  ];

  /** ─────────────── Render ─────────────── */
  if (loadingJob)             return <p className="text-center mt-8">Loading job details…</p>;
  if (errorJob || !jobDetails) return <p className="text-center text-red-500 mt-8">{errorJob || 'Job not found.'}</p>;

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 px-4 sm:px-0">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex items-center space-x-4">
        <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ArrowLeft size={20} />}>
          Go Back
        </Button>
        <h1 className="text-2xl font-bold">Send Extras</h1>
      </div>

      {/* Job summary */}
      <div className="bg-card border border-primary/50 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-semibold">Job Information</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Job Number</p>
            <p className="font-medium">{jobDetails.job_number}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Address</p>
            <p className="font-medium break-words">{jobDetails.address}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Type</p>
            <p className="font-medium">{jobDetails.type}</p>
          </div>
        </div>
      </div>

      {/* Wizard */}
      <div ref={wizardRef} className="bg-card border border-border rounded-lg p-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeStep}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {steps[activeStep]}
          </motion.div>
        </AnimatePresence>

        <div className="flex justify-between mt-6">
          <Button variant="ghost" onClick={handlePrevStep} disabled={activeStep === 0} leftIcon={<ChevronLeft size={16} />}>
            Previous
          </Button>
          {activeStep < steps.length - 1 ? (
            <Button variant="ghost" onClick={handleNextStep} rightIcon={<ChevronRight size={16} />}>
              Next
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleSubmitExtra}
              disabled={!isDraftValid || isSubmitting}
              leftIcon={!isSubmitting ? <Check size={16} /> : undefined}
            >
              {isSubmitting ? 'Submitting…' : 'Submit Extra'}
            </Button>
          )}
        </div>
      </div>

      {/* Submitted extras */}
      <div className="bg-card border border-border rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-semibold">Submitted Extras</h2>
        {loadingExtras ? (
          <p>Loading…</p>
        ) : errorExtras ? (
          <p className="text-red-500">{errorExtras}</p>
        ) : submittedExtras.length === 0 ? (
          <p className="text-sm text-muted-foreground">No extras submitted yet.</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="p-2">SOR</th>
                <th className="p-2">Loc</th>
                <th className="p-2">Category</th>
                <th className="p-2">Note</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {submittedExtras.map(ex => (
                <tr key={ex.id} className="border-t">
                  <td className="p-2">{ex.sor_code}</td>
                  <td className="p-2">{ex.location}</td>
                  <td className="p-2">{ex.category}</td>
                  <td className="p-2">{ex.note || '-'}</td>
                  <td className="p-2">
                    {['Approved','approved'].includes(ex.status) ? (
                      <span className="flex items-center text-green-600">
                        <Check size={16} className="mr-1" />Approved
                      </span>
                    ) : ['Rejected','rejected'].includes(ex.status) ? (
                      <span className="flex items-center text-red-600">
                        <Check size={16} className="mr-1" />Rejected
                      </span>
                    ) : (
                      <span className="flex items-center text-yellow-500">
                        <Clock size={16} className="mr-1" />Pending
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Image Upload Modal */}
      {showUploadModal && (
        <Modal isOpen onClose={cancelUpload} title="Upload Image">
          <div className="space-y-4">
            <input
              type="file"
              accept="image/*"
              className="input w-full"
              onChange={e => setSelectedImageFile(e.target.files?.[0] || null)}
            />
            <div className="flex justify-end space-x-2 pt-4">
              <Button variant="ghost" onClick={cancelUpload}>Cancel</Button>
              <Button onClick={confirmUpload} disabled={!selectedImageFile}>Upload</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default ManagerExtraSubmit;


