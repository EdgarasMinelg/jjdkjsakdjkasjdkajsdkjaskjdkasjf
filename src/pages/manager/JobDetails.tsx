import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCcw,
  Plus,
  X,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Download,
  File as FileGeneratorIcon,
  CheckCircle,
  Image as ImageIcon,
  File as FileIcon,
  Eye,
  Upload,
  Copy,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import Papa from 'papaparse';
import * as XLSX from 'xlsx'; // used in spec upload
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import * as exifr from 'exifr';   // <-- ①  add at the top of the file
import { jsPDF } from "jspdf";
import autoTable from 'jspdf-autotable';
import type { JobSorCode } from '../manager/Liveboard';


import type { Database } from '../../lib/database.types';

// -----------------------------
// Types
// -----------------------------
type Specification = Database['public']['Tables']['specification']['Row'] & {
  code_omitted?: OmitState            // ← add
   };
type Job = Database['public']['Tables']['jobs']['Row'] & {
  jobs_teams?: Array<{ teams: { team_name: string } | null }> | null;
  completionjobdate?: string | null;
};

interface ScheduleLongRow {
  sor_code: string;
  full_description: string;
  unit: string;
  price: number;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

/* ───── add right after “ScheduleLongRow” interface ───── */
type OmitState = 'N' | 'O';          // N = normal,  O = omitted


interface SorModalForm {
  id?: string;
  sor_code: string;
  location: string;
  notes: string;
  manager_note: string;
  quantity: number;
  discountRate: number;
  rate: number;
  discount: number;
  total: number;
  description: string;
  type_of_works: string;
  unit: string;
  trukme: number;
  liet_aprasymas: string;
}

interface FileWithPreview {
  id: string;
  name: string;
  customName: string;
  type: string;
  size: number;
  uploadedAt: Date;
  url: string;
  file?: File;
  isUploading?: boolean;
}

interface ExtraWorkSubmission {
  id: string;
  job_id: string;
  operative_id?: string;
  team_id?: string | null;
  sor_code: string;
  quantity: number;
  location: string;
  note: string;
  submitted_at: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approved_at?: string;
  reason?: string;
  /** foreign-key when this submission comes from “Amend → Replace” */
  original_spec_id?: string | null;
}

interface ExtraWorkAttachment {
  id: string;
  submission_id: string;
  image_url: string;
  uploaded_at: string;
}

interface ExtraWorkItem extends ExtraWorkSubmission {
  attachments: ExtraWorkAttachment[];
  schedule?: ScheduleLongRow; // from schedule_long
  discount: number;           // computed 6.5% of price
  total: number;              // computed quantity * (price + discount)
}

// -----------------------------
// Helpers
// -----------------------------



// pad a 4-digit code up to 5 digits — leave 5-digit codes alone
const normalizeSorCode = (code: string) => {
  const t = code.trim();
  return /^\d{4}$/.test(t) ? '0' + t : t;
};


const findScheduleRow = (
  sorCode: string,
  scheduleData: ScheduleLongRow[]
): ScheduleLongRow | undefined => {
  const input = sorCode.toLowerCase().trim();
  let matched = scheduleData.find(
    (r) => r.sor_code.trim().toLowerCase() === input
  );
  if (!matched)
    matched = scheduleData.find(
      (r) => r.sor_code.trim().toLowerCase() === input + 'v'
    );
  return matched;
};


const initialSorForm: SorModalForm = {
  sor_code: '',
  location: '',
  notes: '',
  manager_note: '',
  quantity: 0,
  discountRate: 6.5,
  rate: 0,
  discount: 0,
  total: 0,
  description: '',
  type_of_works: '',
  unit: '',
  trukme: 0,
  liet_aprasymas: '',
};

// -----------------------------
// Upload Modal
// -----------------------------
const UploadModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onUpload: (file: File, customName: string) => Promise<void>;
  selectedFile: File | null;
}> = ({ isOpen, onClose, onUpload, selectedFile }) => {
  const [customName, setCustomName] = useState(selectedFile?.name || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (selectedFile) setCustomName(selectedFile.name);
  }, [selectedFile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !customName.trim()) return;
    setIsSubmitting(true);
    try {
      await onUpload(selectedFile, customName.trim());
      onClose();
    } catch {
      toast.error('Upload failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Upload File">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-medium">File Name</label>
        <input
          type="text"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          className="input w-full"
          required
        />
        {selectedFile && (
          <div className="bg-muted/30 p-4 rounded-lg">
            <p className="text-sm">Selected: {selectedFile.name}</p>
            <p className="text-sm">
              {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
            </p>
          </div>
        )}
        <div className="flex justify-end space-x-2">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting || !customName.trim()}>
            {isSubmitting ? 'Uploading…' : 'Upload'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};



// -----------------------------
// Preview Modal
// -----------------------------
const PreviewModal: React.FC<{
  file: FileWithPreview | null;
  onClose: () => void;
}> = ({ file, onClose }) => {
  if (!file) return null;
  return (
    <Modal isOpen={!!file} onClose={onClose} title={file.customName}>
      <div
        className="cursor-pointer"
        onClick={() => window.open(file.url, '_blank')}
      >
        {file.type.startsWith('image/') ? (
          <img
            src={file.url}
            alt={file.name}
            className="max-w-full h-auto rounded-lg"
          />
        ) : (
          <iframe
            src={file.url}
            className="w-full h-[500px]"
            title={file.name}
          />
        )}
      </div>
    </Modal>
  );
};

// -----------------------------
// Thumbnail (Photos)
// -----------------------------
const Thumbnail = ({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) => {
  const [ok, setOk] = useState(true);
  if (!src || !ok)
    return (
      <div className="w-48 h-48 border border-gray-500 flex items-center justify-center m-1">
        <span className="text-xs">Not Uploaded</span>
      </div>
    );
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="w-48 h-48 m-1"
    >
      <img
        src={src}
        alt={alt}
        onError={() => setOk(false)}
        className="object-cover w-full h-full border border-gray-500"
      />
    </a>
  );
};

// -----------------------------
// Main Component
// -----------------------------
export function JobDetails() {
  const { job_id } = useParams<{ job_id: string }>();
  const navigate = useNavigate();

  // Loading / Error
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Core data
  const [job, setJob] = useState<Job | null>(null);
  const [specs, setSpecs] = useState<Specification[]>([]);
  const [scheduleData, setScheduleData] = useState<ScheduleLongRow[]>([]);
  // — load the full schedule_long table into state —
  const loadScheduleData = async () => {
    try {
      let all: ScheduleLongRow[] = [];
      let from = 0;
      const CHUNK = 1000;
      while (true) {
        const { data, error } = await supabase
          .from<ScheduleLongRow>('schedule_long')
          .select('*')
          .order('sor_code', { ascending: true })
          .range(from, from + CHUNK - 1);     // ← paginate
        if (error) throw error;
        if (!data || data.length === 0) break;
        all = all.concat(data);
        if (data.length < CHUNK) break;       // reached the end
        from += CHUNK;
      }
      setScheduleData(all);
    } catch (err) {
      console.error('Failed to load schedule data:', err);
      toast.error('Failed to load schedule data');
    }
  };

  

  // ————————————————————————————————————————————————
  // Helper: fetch the teams actually assigned to this job
  // ————————————————————————————————————————————————
  const fetchAssignedTeams = async () => {
    try {
      const { data, error } = await supabase
        .from('sor_code_assignments')
        .select('teams ( team_name )')
        .eq('job_id', job_id);

      if (error) throw error;

      const names = (data ?? [])
        .map(r => r.teams?.team_name)
        .filter(Boolean) as string[];

      // dedupe identical names
      const unique = Array.from(new Set(names));

      setAssignedTeams(unique);
    } catch (err) {
      console.error('Error fetching assigned teams:', err);
      setAssignedTeams([]); // fallback
    }
  };

  const [assignedTeams, setAssignedTeams] = useState<string[]>([]);
  const [showAssignTeamsModal, setShowAssignTeamsModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showResumeModal,   setShowResumeModal]   = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isResuming,        setIsResuming]        = useState(false);
// ─── Complete-job handler (now in component scope) ──────────────
const handleCompleteJob = async () => {
  if (!job) return;
  try {
    setIsCompleting(true);

    // 1.  remove every SOR-assignment for this job
    await supabase
      .from('sor_code_assignments')
      .delete()
      .eq('job_id', job.id);

    // 2.  delete the row in liveboard
    await supabase
      .from('liveboard')
      .delete()
      .eq('job_id', job.id);

    // 3.  stamp today’s date on the job
    const today = new Date().toISOString().split('T')[0];   // YYYY-MM-DD
    const { error } = await supabase
      .from('jobs')
      .update({ completionjobdate: today, status: 'completed' })
      .eq('id', job.id)
      .single();
    if (error) throw error;

    // 4.  update local state
    setJob(prev => prev ? { ...prev, completionjobdate: today } : prev);
    toast.success('Job marked as completed!');
    setShowCompleteModal(false);
  } catch (err: any) {
    console.error(err);
    toast.error(err.message ?? 'Failed to complete job');
  } finally {
    setIsCompleting(false);
  }
};

/**
 * Undo an “omitted” code:
 *   • Sets code_omitted back to null
 *   • Restores total to (quantity × (rate + discount))
 *   • Updates local state
 */
const handleUndoAmendedCode = async (specId: string) => {
  try {
    // 1️⃣  Find the spec row in local state to read its quantity/rate/discount
    const origSpec = specs.find((s) => s.id === specId);
    if (!origSpec) {
      toast.error('Original spec not found');
      return;
    }

    // 2️⃣  Compute the restored total
    const restoredTotal = origSpec.quantity * (origSpec.rate + origSpec.discount);

    // 3️⃣  Update supabase: un-omit and restore total
    const { error } = await supabase
      .from('specification')
      .update({ code_omitted: null, total: restoredTotal })
      .eq('id', specId);
    if (error) throw error;

    // 4️⃣  Update local state so UI refreshes immediately
    setSpecs((prevSpecs) =>
      prevSpecs.map((s) =>
        s.id === specId
          ? { ...s, code_omitted: null, total: restoredTotal }
          : s
      )
    );

// 5️⃣ Recalculate the job totals so price/vat/grand_total are correct
const newSpecs = specs.map((s) =>
  s.id === specId ? { ...s, code_omitted: null, total: restoredTotal } : s
);
await recalcAndUpdateJobTotals(newSpecs);


    toast.success('Amended code restored');
  } catch (err: any) {
    console.error('Failed to undo amended code:', err);
    toast.error(err.message || 'Could not undo amended code');
  }
};


// ─── Resume-job handler ───────────────────────────────────────────
const handleResumeJob = async () => {
  if (!job) return;
  try {
    setIsResuming(true);

    // 1️⃣  add the job back onto liveboard (ignore dup error)
    const { error: liveErr } = await supabase
      .from('liveboard')
      .insert({ job_id: job.id, team_id: null, status: 'pending' })
      .select()
      .maybeSingle();
    if (liveErr && liveErr.code !== '23505') throw liveErr; // 23505 = duplicate

    // 2️⃣  clear the completion stamp & reset status
    const { error: jobErr } = await supabase
      .from('jobs')
      .update({ completionjobdate: null, status: 'pending' })
      .eq('id', job.id);
    if (jobErr) throw jobErr;

    // 3️⃣  update local state
    setJob(prev => prev ? { ...prev, completionjobdate: null, status: 'pending' } : prev);
    toast.success('Job resumed and moved back to Liveboard!');
    setShowResumeModal(false);
  } catch (err: any) {
    console.error(err);
    toast.error(err.message ?? 'Failed to resume job');
  } finally {
    setIsResuming(false);
  }
};


  const saveTeamAssignments = async () => {
    if (!job) return;
    const jobId = job.id;
    // delete existing…
    await supabase.from('sor_code_assignments').delete().eq('job_id', jobId);
    // build new rows…
    const rows = Object.entries(teamSorAssignments).flatMap(([teamId, specIds]) =>
      specIds.map(specId => ({
        job_id: jobId,
        team_id: teamId,
        spec_id: specId,
        sor_code: jobSorCodes.find(c => c.id === specId)?.sor_code || '',
      }))
    );
    if (rows.length) {
      await supabase.from('sor_code_assignments').insert(rows);
    }

    // ───────────────────────────────────────────────────────────────────────────────
// 3) UPDATE jobs.all_teams exactly as Liveboard does:
//    – fetch existing all_teams, split into an array (or empty if null)
//    – collect “currently assigned” team names
//    – merge & de-duplicate
//    – write back `all_teams`
try {
  // 3.a) fetch existing all_teams string
  const { data: jobData, error: fetchErr } = await supabase
    .from('jobs')
    .select('all_teams')
    .eq('id', jobId)
    .single();
  if (fetchErr) throw fetchErr;

  // 3.b) turn it into an array
  const existingArray = jobData?.all_teams
    ? jobData.all_teams.split(',').map(t => t.trim())
    : [];

  // 3.c) build list of CURRENTLY assigned team NAMES
  const currentTeamIds = Object.entries(teamSorAssignments)
    .filter(([, specs]) => specs.length > 0)
    .map(([teamId]) => teamId);
  const currentNames = teamsList
    .filter(t => currentTeamIds.includes(t.id))
    .map(t => t.team_name);

  // 3.d) merge + de-duplicate
  const merged = Array.from(new Set([...existingArray, ...currentNames]));
  const allTeamsString = merged.join(', ');

  // 3.e) write back only the `all_teams` column (no other fields)
  const { error: updateErr } = await supabase
    .from('jobs')
    .update({ all_teams: allTeamsString })
    .eq('id', jobId);
  if (updateErr) throw updateErr;
} catch (err) {
  console.error('Failed to update jobs.all_teams:', err);
  toast.error('Failed to update assigned-teams on job');
}
  // ── 4️⃣  Set OP_START on Liveboard if this is the first assignment ──
  const anyAssigned = Object.values(teamSorAssignments).some(
    (ids) => ids.length > 0
  );
  if (anyAssigned) {
    // fetch existing op_start
    const { data: lbRow, error: lbErr } = await supabase
      .from('liveboard')
      .select('op_start')
      .eq('job_id', jobId)
      .single();

    if (!lbErr && !lbRow?.op_start) {
      const today = new Date().toISOString().split('T')[0];
      await supabase
        .from('liveboard')
        .update({ op_start: today })
        .eq('job_id', jobId);
    }
  }


// ───────────────────────────────────────────────────────────────────────────────

    toast.success('Assignments updated!');
    setShowAssignTeamsModal(false);
    fetchAssignedTeams();
  };  


// ─── SOR-to-Team Assignment State ─────────────────
const [jobSorCodes, setJobSorCodes] = useState<JobSorCode[]>([]);
const [teamSorAssignments, setTeamSorAssignments] = useState<Record<string,string[]>>({});
const [collapsedTeams, setCollapsedTeams] = useState<Record<string,boolean>>({});
      // ─── Load this job’s SOR codes & existing assignments ───
      const loadJobSorCodes = async (jobId: string) => {
        // include the omission flag so we can filter out O-marked rows
        const { data, error } = await supabase
          .from('specification')
          .select('id, sor_code, location, code_number, code_omitted')
          .eq('job_id', jobId);
        if (error) {
          console.error('loadJobSorCodes', error);
          return;
        }
        // only keep specs not marked omitted
        const usable = (data || []).filter(row => row.code_omitted !== 'O');
        setJobSorCodes(usable);
      };
      
      
      const loadTeamSorAssignments = async (jobId: string) => {
        const { data, error } = await supabase
          .from('sor_code_assignments')
          .select('team_id, spec_id')
          .eq('job_id', jobId);
        if (!error && data) {
          const map: Record<string,string[]> = {};
          data.forEach(r => {
            if (r.team_id && r.spec_id) {
              map[r.team_id] ||= [];
              map[r.team_id].push(r.spec_id);
            }
          });
          setTeamSorAssignments(map);
        }
      };

      useEffect(() => {
        if (job) {
          loadJobSorCodes(job.id);
          loadTeamSorAssignments(job.id);
        }
      }, [job, specs]);

  // Tabs
  const [activeTab, setActiveTab] = useState<
    'details' | 'codes' | 'documents' | 'photos' | 'notes'
  >('details');

// Expanded rows & state
const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

// ─── Toggle one row in any table (used by both “Job Codes” and “Photos” tabs)
const toggleRowExpand = (id: string) => {
  setExpandedRows(prev => {
    const next = new Set(prev);
    if (next.has(id)) {
      // collapse if already open
      next.delete(id);
    } else {
      // if already 3 open, drop the oldest before opening a new one
      if (next.size >= 3) {
        const oldest = next.values().next().value;
        next.delete(oldest);
      }
      next.add(id);
    }
    return next;
  });
};



    // ─── Photo entries now carry both URL and storage path ───
interface PhotoEntry { url: string; path: string }
const [photos, setPhotos] = useState<
  Record<string, {
    before:    PhotoEntry[];
    during:    PhotoEntry[];          // ← added
    afterNear: PhotoEntry[];
    afterFar:  PhotoEntry[];
  }>
>({});
const [photoRefreshKey, setPhotoRefreshKey] = useState(() => Date.now());
  

const [showImageUploadModal, setShowImageUploadModal] = useState(false);
const [uploadInfo, setUploadInfo] = useState<{
  specId: string;
  type: 'before' | 'during' | 'afterNear' | 'afterFar';
} | null>(null);
const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);

  // Delete handlers
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // now stores the exact storage key
  const [deleteInfo, setDeleteInfo] = useState<{
    specId: string;
    type: 'before'|'during'|'afterNear'|'afterFar';
    url: string;
    path: string;
  } | null>(null);

  const openDeleteModal = (
    specId: string,
    type: 'before'|'during'|'afterNear'|'afterFar',
    photo: PhotoEntry
  ) => {
    setDeleteInfo({ specId, type, url: photo.url, path: photo.path });
    setShowDeleteModal(true);
  };
  const cancelDelete = () => {
    setShowDeleteModal(false);
    setDeleteInfo(null);
  };
  const confirmDelete = async () => {
    if (!deleteInfo) return;

    // start loading toast
const toastId = toast.loading('Deleting image…');

  
    // deleteInfo.path already came from supabase.list() when you loaded the thumbnails
    // and it points exactly at the file as stored in the bucket.
    const fileKey = deleteInfo.path;  
    const { data, error } = await supabase
      .storage
      .from('job-images')
      .remove([fileKey]);
  
    if (error) {
      console.error("Delete failed:", error);
      toast.error(`Delete failed: ${error.message}`, { id: toastId });
    } else if (!data || data.length === 0) {
      // this will only happen if your path is still wrong
      console.error('No file was deleted. Tried:', fileKey);
      toast.error(`No file deleted. Path "${fileKey}" may not exist.`, { id: toastId });
    } else {
      setPhotoRefreshKey(Date.now());
      toast.success("Image deleted!", { id: toastId });
    }
  
    cancelDelete();
  }


// Upload handlers
const openUploadModal = (specId: string, type: 'before'|'during'|'afterNear'|'afterFar') => {
  setUploadInfo({ specId, type });
  setShowImageUploadModal(true);
};
const cancelUpload = () => {
  setShowImageUploadModal(false);
  setUploadInfo(null);
  setSelectedImageFile(null);
};
const confirmUpload = async () => {
  if (!uploadInfo || !selectedImageFile || !job) return;
  // start loading toast
const toastId = toast.loading('Uploading image…');
  const { specId, type } = uploadInfo;
  // determine folder
  const folder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${specId}/${type}`;
// fetch existing files
const { data: existing } = await supabase.storage
  .from('job-images')
  .list(folder, { limit: 1000 });
// compute highest “before-<n>” index already used
const idxList = (existing || []).map(f => {
  const m = f.name.match(/-[0]*(\d+)\.[^.]+$/);
  return m ? parseInt(m[1], 10) : 0;
});
const nextIdx = (idxList.length ? Math.max(...idxList) : 0) + 1;
  const ext = selectedImageFile.name.split('.').pop();
  const fileName = `${type}-${nextIdx}.${ext}`;
  const fullPath = `${folder}/${fileName}`;
  // 1) upload to storage
// try to upload, but if it already exists overwrite it:
const { error } = await supabase
  .storage
  .from('job-images')
  .upload(fullPath, selectedImageFile, { upsert: true });

if (error) throw error;
toast.success('Image uploaded!', { id: toastId });

// 2) flip the corresponding flag on the specification row
const payload: any = {};
if (type === 'before')        payload.before_pics      = true;
else if (type === 'during')   payload.during_pics     = true;
else if (type === 'afterNear')payload.after_near_pics = true;
else if (type === 'afterFar') payload.after_far_pics  = true;

await supabase
  .from('specification')
  .update(payload)
  .eq('id', specId);

// 3) if this was an 'afterNear' or 'afterFar', and now both are true, also set `after_pics`
if (type === 'afterNear' || type === 'afterFar') {
  const { data: srow } = await supabase
    .from('specification')
    .select('after_near_pics, after_far_pics')
    .eq('id', specId)
    .single();
  if (srow?.after_near_pics && srow?.after_far_pics) {
    await supabase
      .from('specification')
      .update({ after_pics: true })
      .eq('id', specId);
  }
}

// 4) refresh UI
setPhotoRefreshKey(Date.now());
cancelUpload();
};

// --- teams --------------------------------------------------
const [teamsList, setTeamsList] = useState<Array<{ id:string; team_name:string }>>([]);

useEffect(() => {
  supabase
    .from('teams')
    .select('id, team_name')
    .then(({ data, error }) => {
      if (!error && data) setTeamsList(data);
    });
}, []);

const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
  const f = e.target.files?.[0] || null;
  setSelectedImageFile(f);
};

  // Documents
  const [documentFiles, setDocumentFiles] = useState<FileWithPreview[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileWithPreview | null>(null);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);

  // End-Date edit
  const [showEditEndDate, setShowEditEndDate] = useState(false);
  const [endDateValue, setEndDateValue] = useState('');

  // Job-Number edit
  const [showEditJobNumber, setShowEditJobNumber] = useState(false);
  const [jobNumberValue, setJobNumberValue] = useState('');

  // Address edit
  const [showEditAddress, setShowEditAddress] = useState(false);
  const [addressValue, setAddressValue] = useState('');

  // Keysafe Information edit
const [showEditKeysafe, setShowEditKeysafe] = useState(false);
const [keysafeValue, setKeysafeValue] = useState('');

// Surveyor edit
const [showEditSurveyor, setShowEditSurveyor] = useState(false);
const [surveyorValue, setSurveyorValue] = useState('');

// Additional Information edit
const [showEditAdditionalInfo, setShowEditAdditionalInfo] = useState(false);
const [additionalInfoValue, setAdditionalInfoValue] = useState('');


  // Manager-Note edit
  const [editingSpec, setEditingSpec] = useState<Specification | null>(null);
  const [editedManagerNote, setEditedManagerNote] = useState('');
  const [showManagerNoteModal, setShowManagerNoteModal] = useState(false);

  // SOR-Upload modal
  const [showSpecUpload, setShowSpecUpload] = useState(false);

/* ─── Amend-code modal ────────────────────────────── */
const [showAmendModal, setShowAmendModal] = useState(false);
const [amendTarget,   setAmendTarget]   = useState<Specification | null>(null);
const [amendForm,     setAmendForm]     = useState<{
  mode: 'remove' | 'replace';
  replacement: SorModalForm;
  note: string;
}>({
  mode: 'remove',
  replacement: initialSorForm,  // start with a blank “template”; we'll populate when opening
  note: '',
});
useEffect(() => {
  if (!amendTarget) return;
  // Seed “replacement” fields from amendTarget
  setAmendForm(f => ({
    ...f,
    replacement: {
      ...initialSorForm,
      sor_code:        amendTarget.sor_code,
      location:        amendTarget.location,
      notes:           amendTarget.notes || '',
      quantity:        amendTarget.quantity,
      discountRate:    amendTarget.rate > 0
                         ? (amendTarget.discount / amendTarget.rate) * 100
                         : 6.5,
      rate:            amendTarget.rate,
      discount:        amendTarget.discount,
      total:           amendTarget.total,
      description:     amendTarget.description,
      type_of_works:   amendTarget.type_of_works,
      unit:            amendTarget.unit,
      trukme:          amendTarget.trukme,
      liet_aprasymas:  amendTarget.liet_aprasymas,
    },
    note: '',
  }));
}, [amendTarget]);




  // SOR-Modal
  const [showSorModal, setShowSorModal] = useState(false);
  const [sorMode, setSorMode] = useState<'add' | 'edit'>('add');
  const [sorForm, setSorForm] = useState<SorModalForm>(initialSorForm);

  // Extra Works
  const [extraWorks, setExtraWorks] = useState<ExtraWorkItem[]>([]);
  // ─── derived slices for the three windows ───
  const pendingExtras  = extraWorks.filter(
    e => e.status.toLowerCase() === 'pending'
  );
const approvedExtras = extraWorks.filter(e => e.status === 'Approved');
const rejectedExtras = extraWorks.filter(e => e.status === 'Rejected');
const amendedSpecs = specs.filter(s => s.code_omitted === 'O');

// ────────── Track which “omitted” rows are expanded ──────────
const [expandedAmendedRows, setExpandedAmendedRows] = useState<Set<string>>(new Set());

// ─── Build a quick lookup: original spec ID → its replacement spec ───
const replacementsMap: Record<string, Specification> = {};
amendedSpecs.forEach((orig) => {
  // look for the new spec whose notes start with exactly “<orig code> × <orig qty> to be replaced by…”
  const marker = `${orig.sor_code.trim()} × ${orig.quantity} to be replaced by`;
  const rep = specs.find((s) =>
    // case‐insensitive startsWith is far more reliable than that strict regex
    s.notes?.trim().toLowerCase().startsWith(marker.toLowerCase())
  );
  if (rep) {
    replacementsMap[orig.id] = rep;
  }
});


// ────────── Toggle one amended row ──────────
const toggleAmendedRow = (id: string) => {
  setExpandedAmendedRows((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
};
  // Tracks which submission-IDs are expanded (works for every status table)
const [expandedRowsExtra, setExpandedRowsExtra] = useState< Set<string> >(new Set());
  // Extra-Work edit modal state
  const [editingExtraWork, setEditingExtraWork] = useState<ExtraWorkItem | null>(null);
  const [showExtraWorkModal, setShowExtraWorkModal] = useState(false);

  // — fetch the job, its teams and specs in one go —
  const fetchJobData = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .select(`
          *,
          jobs_teams ( teams ( team_name ) )
        `)
        .eq('id', job_id)
        .maybeSingle();
      if (jobError) throw jobError;
      if (!jobData) throw new Error(`No job found with ID ${job_id}`);
      setJob(jobData);

      // initialize jobNumberValue & addressValue
      setJobNumberValue(jobData.job_number);
      setAddressValue(jobData.address);
      setKeysafeValue(jobData.keysafe_code ?? '');
setSurveyorValue(jobData.surveyor ?? '');
setAdditionalInfoValue(jobData.additional_info ?? '');


      await fetchAssignedTeams();

      const { data: specData, error: specError } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', job_id);
      if (specError) throw specError;
      setSpecs(specData || []);

      // ─── seed "Checked By" from the spec.checked column ───
      const initialChecks: Record<string, string> = {};
      (specData || []).forEach((r) => {
        if (r.checked) {
          initialChecks[r.id] = r.checked;
        }
      });
      setCheckedRows(initialChecks);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch job data');
    } finally {
      setLoading(false);
    }
  };

  // — fetch extra‐work submissions + attachments + compute discount/total —
  const fetchExtraWorks = async () => {
    try {
      const { data: submissions, error: subError } = await supabase
        .from('extra_work_submissions')
        .select('*')
        .eq('job_id', job_id)
        .order('submitted_at', { ascending: false });
      if (subError) throw subError;
      if (!submissions) {
        setExtraWorks([]);
        return;
      }

      const newExtraWorks: ExtraWorkItem[] = [];
      for (const sub of submissions) {
        const { data: attachData, error: attachErr } = await supabase
          .from('extra_work_attachments')
          .select('*')
          .eq('submission_id', sub.id);
        if (attachErr) throw attachErr;

        const attachments = (attachData || []).map(att => {
          const { data: publicData } = supabase
            .storage
            .from('job-images')
            .getPublicUrl(att.image_url);
          return {
            ...att,
            image_url: publicData?.publicUrl ?? att.image_url
          };
        });
        // ── unify & lookup via helper ───────────────
        const code = normalizeSorCode(sub.sor_code);
        const scheduleMatch = findScheduleRow(code, scheduleData);
        // ── unified discount math (6.5%) ────────────────
        const EXTRA_DISCOUNT_RATE = 0.065;
        let discount = 0, total = 0;
        if (scheduleMatch) {
          const base = scheduleMatch.price || 0;
          discount = base * EXTRA_DISCOUNT_RATE;
          total    = sub.quantity * (base + discount);
        }

            // ── normalize status into exactly 'Pending'|'Approved'|'Rejected' ──
    const rawStatus = String(sub.status || '').trim().toLowerCase();
    const normalizedStatus =
      rawStatus === 'approved' ? 'Approved'
      : rawStatus === 'rejected' ? 'Rejected'
      : /* anything else, including 'pending' */ 'Pending';

    newExtraWorks.push({
      ...sub,
      status: normalizedStatus,    // ← override with our normalized version
      attachments,
      schedule: scheduleMatch,
      discount,
      total,
    });

      }
      setExtraWorks(newExtraWorks);
    } catch (err) {
      console.error('Error fetching extra works:', err);
      toast.error('Failed to load extra works');
    }
  };

  // 🚀 on‐mount: load schedule_long first, then fetch job & specs
  useEffect(() => {
    if (!job_id) return;
    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        await loadScheduleData();
        await fetchJobData();
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [job_id]);

  // 4️⃣ once scheduleData is ready and you switch to “notes” tab
  useEffect(() => {
    if (activeTab === 'notes' && scheduleData.length > 0) {
      fetchExtraWorks();
    }
  }, [activeTab, scheduleData]);

  // — factor out your “recalculate job.price/vat/grand_total” logic —
  const recalcAndUpdateJobTotals = async (currentSpecs: Specification[]) => {
    if (!job) return;
    try {
      const sum = currentSpecs.reduce((acc, s) => acc + s.total, 0);
      const vat = sum * 0.2;
      const grand = sum + vat;
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ price: sum, vat, grand_total: grand })
        .eq('id', job.id)
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob as Job);
        // also update local editable values if they changed
        setJobNumberValue(updatedJob.job_number);
        setAddressValue(updatedJob.address);
      }
    } catch (err) {
      console.error('Error recalculating job totals:', err);
      toast.error('Failed to update job totals');
    }
  };



  // “Checked” feature (used only in Photos tab)
  const [checkedRows, setCheckedRows] = useState<Record<string, string>>({});
  const [currentUserName, setCurrentUserName] = useState<string>('');

  // Derived
  const jobYear = job
    ? new Date(job.start_date).getFullYear().toString()
    : '';
  const jobMonth = job
    ? String(new Date(job.start_date).getMonth() + 1).padStart(2, '0')
    : '';

  // -----------------------------
  // Fetch current user
  // -----------------------------
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || !data.user) return;
      const { data: profile } = await supabase
        .from('users')
        .select('name')
        .eq('id', data.user.id)
        .single();
      if (profile?.name) setCurrentUserName(profile.name);
    });
  }, []);

  // -----------------------------
  // Fetch Documents (documents tab)
  // -----------------------------
  useEffect(() => {
    if (activeTab !== 'documents' || !job) return;
    (async () => {
      setIsLoadingDocs(true);
      try {
        const prefix = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/`;
        const { data: list } = await supabase.storage
          .from('job-images')
          .list(prefix);
        if (!list) {
          setDocumentFiles([]);
          return;
        }
        const files = await Promise.all(
          list.map(async (f) => {
            const { data: urlData } = await supabase.storage
              .from('job-images')
              .getPublicUrl(prefix + f.name);
            return {
              id: f.id,
              name: f.name,
              customName: f.name,
              type: f.metadata?.mimetype || 'application/octet-stream',
              size: f.metadata?.size || 0,
              uploadedAt: f.created_at
                ? new Date(f.created_at)
                : new Date(),
              url: urlData.publicUrl,
            } as FileWithPreview;
          })
        );
        setDocumentFiles(files);
      } catch (e) {
        console.error(e);
        toast.error('Failed to load files');
      } finally {
        setIsLoadingDocs(false);
      }
    })();
  }, [activeTab, job, jobYear, jobMonth]);

  // -----------------------------
  // Fetch Photos (on expand)
  // -----------------------------
  // Track whether the refresh key actually changed since last render
const prevPhotoRefreshKey = useRef<number>(photoRefreshKey);
const photoRefreshKeyChanged = photoRefreshKey !== prevPhotoRefreshKey.current;
useEffect(() => {
  prevPhotoRefreshKey.current = photoRefreshKey;
}, [photoRefreshKey]);
  useEffect(() => {
    // For every spec that’s now expanded...
    expandedRows.forEach(async (specId) => {
      // Skip if we already fetched this spec and we're not doing a global refresh
      if (photos[specId] && !photoRefreshKeyChanged) return;
  
      if (!job) return;
      const loadType = async (type: 'before'|'during'|'afterNear'|'afterFar') => {
        const folder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${specId}/${type}`;
        const { data: list } = await supabase
          .storage
          .from('job-images')
          .list(folder, { limit: 100 });
        return (list || []).map(f => {
          const { data: urlD } = supabase
            .storage
            .from('job-images')
            .getPublicUrl(`${folder}/${f.name}`);
          return {
            url:  urlD.publicUrl + `?t=${photoRefreshKey}`,
            path: `${folder}/${f.name}`,
          };
        });
      };
  
      const [before, during, afterNear, afterFar] = await Promise.all([
        loadType('before'),
        loadType('during'),
        loadType('afterNear'),
        loadType('afterFar'),
      ]);
  
      setPhotos(p => ({
        ...p,
        [specId]: { before, during, afterNear, afterFar },
      }));
    });
  // Note: photoRefreshKeyChanged is a ref or state you set true whenever you click “Refresh”
  }, [expandedRows, photoRefreshKey, job, jobYear, jobMonth]);
  

  // -----------------------------
  // Handlers
  // -----------------------------
  const openAssignModal = (item: ExtraWorkItem) => {
    setApprovingItem(item);
    setChosenTeams(new Set());      // nothing pre-selected
    setShowAssignModal(true);
  };


    const toggleExtraRow = (id: string) =>
      setExpandedRowsExtra(prev => {
        const s = new Set(prev);
        s.has(id) ? s.delete(id) : s.add(id);
        return s;
      });
    
  

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) {
      setSelectedDocFile(f);
      setShowUploadModal(true);
    }
  };
  const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setSelectedDocFile(f);
      setShowUploadModal(true);
    }
  };
  const handleUploadDoc = async (
    file: File,
    customName: string
  ) => {
    if (!job) return;
    const ext = file.name.split('.').pop()!;
    const name = customName.endsWith(`.${ext}`)
      ? customName
      : `${customName}.${ext}`;
    const path = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/${name}`;
    const tempId = String(Date.now());
    const tempUrl = URL.createObjectURL(file);
    setDocumentFiles((d) => [
      ...d,
      {
        id: tempId,
        name,
        customName: name,
        type: file.type,
        size: file.size,
        uploadedAt: new Date(),
        url: tempUrl,
        file,
        isUploading: true,
      },
    ]);
    const { error } = await supabase
      .storage.from('job-images')
      .upload(path, file);
    if (error) throw error;
    const { data: urlD } = await supabase
      .storage.from('job-images')
      .getPublicUrl(path);
    setDocumentFiles((d) =>
      d.map((doc) =>
        doc.id === tempId
          ? {
              ...doc,
              id: name,
              url: urlD.publicUrl,
              isUploading: false,
            }
          : doc
      )
    );
    toast.success('File uploaded');
  };
  const handleDeleteDoc = async (
    doc: FileWithPreview
  ) => {
    if (!job) return;
    const path = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/${doc.name}`;
    await supabase.storage.from('job-images').remove([path]);
    setDocumentFiles((d) => d.filter((x) => x.id !== doc.id));
    toast.success('File deleted');
  };

  // -----------------------------
  // Edit End Date
  // -----------------------------
  const openEditEndDate = () => {
    if (!job) return;
    setEndDateValue(
      new Date(job.end_date).toISOString().slice(0, 10)
    );
    setShowEditEndDate(true);
  };
  const confirmEndDate = async () => {
    if (!job) return;
    try {
      const {
        data: updatedJob,
        error,
      } = await supabase
        .from('jobs')
        .update({ end_date: endDateValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob);
        // keep display values in sync
        setJobNumberValue(updatedJob.job_number);
        setAddressValue(updatedJob.address);
      }
      toast.success('End date updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update end date');
    } finally {
      setShowEditEndDate(false);
    }
  };

  // -----------------------------
  // Edit Job Number
  // -----------------------------
  const openEditJobNumber = () => {
    if (!job) return;
    setJobNumberValue(job.job_number);
    setShowEditJobNumber(true);
  };
  const confirmJobNumber = async () => {
    if (!job) return;
    try {
      const {
        data: updatedJob,
        error,
      } = await supabase
        .from('jobs')
        .update({ job_number: jobNumberValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob);
        setJobNumberValue(updatedJob.job_number);
      }
      toast.success('Job number updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update job number');
    } finally {
      setShowEditJobNumber(false);
    }
  };

  // -----------------------------
  // Edit Address
  // -----------------------------
  const openEditAddress = () => {
    if (!job) return;
    setAddressValue(job.address);
    setShowEditAddress(true);
  };
  const confirmAddress = async () => {
    if (!job) return;
    try {
      const {
        data: updatedJob,
        error,
      } = await supabase
        .from('jobs')
        .update({ address: addressValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob);
        setAddressValue(updatedJob.address);
      }
      toast.success('Address updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update address');
    } finally {
      setShowEditAddress(false);
    }
  };

  // ── Keysafe handlers ──
const openEditKeysafe = () => {
  if (!job) return;
  setKeysafeValue(job.keysafe_code ?? '');
  setShowEditKeysafe(true);
};
const confirmKeysafe = async () => {
  if (!job) return;
  try {
    const { data: updatedJob, error } = await supabase
      .from('jobs')
      .update({ keysafe_code: keysafeValue })
      .eq('id', job.id)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (updatedJob) setJob(updatedJob as Job);
    toast.success('Keysafe information updated');
  } catch (e) {
    console.error(e);
    toast.error('Failed to update keysafe information');
  } finally {
    setShowEditKeysafe(false);
  }
};

// ── Surveyor handlers ──
const openEditSurveyor = () => {
  if (!job) return;
  setSurveyorValue(job.surveyor);
  setShowEditSurveyor(true);
};
const confirmSurveyor = async () => {
  if (!job) return;
  try {
    const { data: updatedJob, error } = await supabase
      .from('jobs')
      .update({ surveyor: surveyorValue })
      .eq('id', job.id)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (updatedJob) setJob(updatedJob as Job);
    toast.success('Surveyor updated');
  } catch (e) {
    console.error(e);
    toast.error('Failed to update surveyor');
  } finally {
    setShowEditSurveyor(false);
  }
};

// ── Additional Info handlers ──
const openEditAdditionalInfo = () => {
  if (!job) return;
  setAdditionalInfoValue(job.additional_info ?? '');
  setShowEditAdditionalInfo(true);
};
const confirmAdditionalInfo = async () => {
  if (!job) return;
  try {
    const { data: updatedJob, error } = await supabase
      .from('jobs')
      .update({ additional_info: additionalInfoValue })
      .eq('id', job.id)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (updatedJob) setJob(updatedJob as Job);
    toast.success('Additional information updated');
  } catch (e) {
    console.error(e);
    toast.error('Failed to update additional information');
  } finally {
    setShowEditAdditionalInfo(false);
  }
};


  // -----------------------------
  // Manager Note
  // -----------------------------
  const openManagerNote = (spec: Specification) => {
    setEditingSpec(spec);
    setEditedManagerNote(spec.manager_note || '');
    setShowManagerNoteModal(true);
  };
  const confirmManagerNote = async () => {
    if (!editingSpec) return;
    await supabase
      .from('specification')
      .update({ manager_note: editedManagerNote })
      .eq('id', editingSpec.id);
    setSpecs((s) =>
      s.map((x) =>
        x.id === editingSpec.id
          ? { ...x, manager_note: editedManagerNote }
          : x
      )
    );
    toast.success('Manager note updated');
    setShowManagerNoteModal(false);
  };

  // -----------------------------
// Extra Works – Approve / Reject
// -----------------------------
// ─── Approve-&-Assign modal ───
const [showAssignModal, setShowAssignModal] = useState(false);
const [approvingItem,   setApprovingItem]   = useState<ExtraWorkItem | null>(null);
const [chosenTeams,     setChosenTeams]     = useState<Set<string>>(new Set());
// ───────────────────────────────────────────────────
// New: State for “Remove Approved Extra”
const [showRemoveApprovedModal, setShowRemoveApprovedModal] = useState(false);
const [itemToRemove, setItemToRemove] = useState<ExtraWorkItem | null>(null);

const handleRemoveApprovedExtraWork = async (item: ExtraWorkItem) => {
  try {
    // 1) delete the submission row from extra_work_submissions
    await supabase
      .from('extra_work_submissions')
      .delete()
      .eq('id', item.id);

    // 2) refresh lists
    toast.success('Approved extra work removed');
    fetchExtraWorks();
  } catch (err) {
    console.error('Failed to remove approved extra work:', err);
    toast.error('Failed to remove approved extra work');
  } finally {
    setShowRemoveApprovedModal(false);
    setItemToRemove(null);
  }
};
// ───────────────────────────────────────────────────

const handleApproveExtraWork = async (
  item: ExtraWorkItem,
  teamNames: string[] = []
) => {
  // ─── Duplication guard ───────────────────────────────────────
// If an identical spec already exists, don’t insert again.
const { data: exists, error: dupErr } = await supabase
.from('specification')
.select('id')
.eq('job_id', job!.id)
.eq('sor_code', item.sor_code)
.eq('location', item.location)
.eq('notes', item.note.trim())
.maybeSingle();

if (dupErr) {
console.error('Duplicate‐check failed:', dupErr);
} else if (exists) {
toast.error('This extra has already been added to the spec.');
return;
}
    if (!job) return;
    if (!item.schedule) {
      toast.error('Cannot approve – missing schedule row');
      return;
    }
    try {
      const base = item.schedule.price || 0;
      const disc = base * 0.065;
      const tot  = item.quantity * (base + disc);

      // 1) insert into spec
      const { data: newSpec, error: e1 } = await supabase
        .from('specification')
        .insert({
          job_id: job.id,
          sor_code: item.sor_code,
          /* next sequential code_number (same logic as “Add SOR Code”) */
          code_number:
          specs.reduce((max, s) => Math.max(max, s.code_number ?? 0), 0) + 1,
          location: item.location,
          notes: item.note.trim(),
          description: item.schedule.full_description,
          quantity: item.quantity,
          liet_aprasymas: item.schedule.lithuanian_description,
          trukme: Math.round(parseFloat(item.schedule.time) || 0),
          type_of_works: item.schedule.type_of_works,
          unit: item.schedule.unit,
          rate: base,
          discount: disc,
          total: tot,
          manager_note: '',
        })
        .select()
        .single();
      if (e1) throw e1;

      // 2) mark submission approved
      await supabase
        .from('extra_work_submissions')
        .update({ status: 'Approved', approved_at: new Date().toISOString() })
        .eq('id', item.id);

// 2.5) If this extra was an “Amend→Replace”, omit the original spec
const origId = item.original_spec_id;
if (origId) {
  // mark the original spec omitted
  await supabase
    .from('specification')
    .update({ code_omitted: 'O', total: 0 })
    .eq('id', origId);

  // also unassign that old spec_code from any teams
  await supabase
    .from('sor_code_assignments')
    .delete()
    .eq('spec_id', origId);
}


      // 3) assign this spec to selected team(s)
if (teamNames.length) {
  const rows = [];
  for (const name of teamNames) {
    const teamId = teamsList.find(t => t.team_name === name)?.id;
    if (!teamId) continue;
    rows.push({
      job_id : job.id,
      spec_id: newSpec.id,
      team_id: teamId,
      sor_code: item.sor_code,
    });
  }
  if (rows.length) await supabase.from('sor_code_assignments').insert(rows);
}



      // 4) move attachments, but never let storage errors abort the flow
      const from = `${jobYear}/${jobMonth}/${job.type}/${job.id}/extra-work/${item.id}`;
      const to   = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${newSpec.id}/before`;
      let files = [];
      try {
        const res = await supabase
          .storage
          .from('job-images')
          .list(from);
        if (res.error) throw res.error;
        files = res.data || [];
      } catch (e) {
        console.warn('Could not list extra‑work attachments, skipping copy:', e);
      }

      // only attempt copy if we actually found files
      for (const f of files) {
        try {
          await supabase.storage
            .from('job-images')
            .copy(`${from}/${f.name}`, `${to}/${f.name}`);
        } catch (e) {
          console.warn(`Failed to copy ${f.name}, continuing:`, e);
        }
      }

      // 5) always recalc & re‑fetch, no matter what
      await recalcAndUpdateJobTotals([...specs, newSpec]);
      toast.success('Extra work approved!');
      await fetchExtraWorks();
      await fetchJobData();
    } catch (err) {
      console.error(err);
      toast.error('Failed to approve extra work');
    }
  };

  const handleRejectExtraWork = async (item: ExtraWorkItem) => {
    try {
      await supabase
        .from('extra_work_submissions')
        .update({ status: 'Rejected', approved_at: new Date().toISOString() })
        .eq('id', item.id);
      toast.success('Extra work rejected!');
      fetchExtraWorks();
    } catch (err) {
      console.error(err);
      toast.error('Failed to reject extra work');
    }
  };

  // -----------------------------
// Extra Works – Undo Rejection ⬅️ NEW
// -----------------------------
const handleUndoRejectedExtraWork = async (item: ExtraWorkItem) => {
  try {
    await supabase
      .from('extra_work_submissions')
      .update({ status: 'Pending', approved_at: null })
      .eq('id', item.id);

    toast.success('Extra work moved back to Pending!');
    fetchExtraWorks();                 // refresh the three lists
  } catch (err) {
    console.error(err);
    toast.error('Failed to undo rejection');
  }
};


  // -----------------------------
  // Extra Works – Edit
  // -----------------------------
  const handleEditExtraWorkSorCodeChange = async (raw: string) => {
    setEditingExtraWork(prev =>
      prev ? { ...prev, sor_code: raw } : null
    );
  
    const code = normalizeSorCode(raw.trim());
    let matched = findScheduleRow(code, scheduleData);
    if (!matched) {
      const { data, error } = await supabase
        .from<ScheduleLongRow>('schedule_long')
        .select('*')
        .eq('sor_code', code)
        .maybeSingle();
      if (!error) matched = data ?? undefined;
    }
    if (!matched) {
      toast.error(`SOR Code "${raw}" not found in schedule`);
      return;
    }
    const base = matched.price || 0;
    const disc = base * 0.065;
    const qty  = editingExtraWork?.quantity || 0;
    setEditingExtraWork(prev =>
      prev && ({
        ...prev,
        sor_code:        code,
        schedule:        matched,
        rate:            base,
        discount:        disc,
        total:           qty * (base + disc),
        description:     matched.full_description,
        trukme:          Math.round(parseFloat(matched.time) || 0),
        type_of_works:   matched.type_of_works,
        unit:            matched.unit,
        liet_aprasymas:  matched.lithuanian_description,
      })
    );
  };
  
  const openEditExtraWorkModal = (item: ExtraWorkItem) => {
    setEditingExtraWork({
      ...item,
      rate:             item.schedule?.price                      ?? 0,
      description:      item.schedule?.full_description          ?? '',
      trukme:           Math.round(parseFloat(item.schedule?.time || '0')),
      type_of_works:    item.schedule?.type_of_works             ?? '',
      unit:             item.schedule?.unit                      ?? '',
      liet_aprasymas:   item.schedule?.lithuanian_description    ?? '',
    });
    setShowExtraWorkModal(true);
  };

  const handleConfirmEditExtraWork = async (updated: ExtraWorkItem) => {
    try {
      await supabase
        .from('extra_work_submissions')
        .update({
          sor_code: updated.sor_code,
          quantity: updated.quantity,
          location: updated.location,
          note:     updated.note,
        })
        .eq('id', updated.id);
      toast.success('Extra work updated!');
      setShowExtraWorkModal(false);
      fetchExtraWorks();
    } catch (err) {
      console.error(err);
      toast.error('Failed to update extra work');
    }
  };

  // -----------------------------
  // Amended: Generate and Download Excel for Extra Works Group
  // -----------------------------
  const generateAndDownloadExcelForExtraWorksGroup = async (
    extras: ExtraWorkItem[]) => {
    const toastId = toast.loading('Generating Excel file…');
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Extra Works');

      // ------------------------------------------------------------------
// Set up column widths for the images (keep all three-column blocks visible)
// ------------------------------------------------------------------
[1, 4].forEach(c => worksheet.getColumn(c).width = 30); // A & D hold the pictures
[2, 3, 5, 6].forEach(c => worksheet.getColumn(c).width = 8); // thin visible spacers


      // 1. Add Logos
      const rsLogoPath = 'logo/rscapp.png';
      const { data: rsLogoUrl } = await supabase.storage
        .from('job-images')
        .getPublicUrl(rsLogoPath);
      const lqLogoPath = 'logo/landqlogo.png';
      const { data: lqLogoUrl } = await supabase.storage
        .from('job-images')
        .getPublicUrl(lqLogoPath);

      if (rsLogoUrl.publicUrl) {
        const id = workbook.addImage({
          base64: await fetchImageAsBase64(rsLogoUrl.publicUrl),
          extension: 'png',
        });
        worksheet.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: 200, height: 200 } });
      }
      if (lqLogoUrl.publicUrl) {
        const id = workbook.addImage({
          base64: await fetchImageAsBase64(lqLogoUrl.publicUrl),
          extension: 'png',
        });
        worksheet.addImage(id, { tl: { col: 2, row: 0 }, ext: { width: 200, height: 200 } });
      }
      worksheet.getRow(1).height = 150;

      // 2. Add Job Information
      worksheet.getCell('A2').value = 'ADDRESS:';      worksheet.getCell('A2').font = { bold: true };
      worksheet.getCell('B2').value = job?.address || '';
      worksheet.getCell('A3').value = 'Job Number:'; worksheet.getCell('A3').font = { bold: true };
      worksheet.getCell('B3').value = job?.job_number || '';
      worksheet.addRow([]);

      // 3. Add Table Headers
      const header = worksheet.addRow([
        'Location','SOR Code','Notes','Description','QT','Unit','Rate (£)','Discount (£)','Total (£)'
      ]);
      header.eachCell(cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { horizontal: 'center' };
      });

      // 4. Fill rows + images
      let rowIdx = header.number + 1;
      for (const item of extras) {
        worksheet.getRow(rowIdx).values = [
          item.location,
          item.sor_code,
          item.note,
          item.schedule?.full_description || '',
          item.quantity,
          item.schedule?.unit || '',
          item.schedule?.price || 0,
          item.discount,
          item.total,
        ];
        worksheet.getRow(rowIdx).height = 30;
        worksheet.getRow(rowIdx).alignment = { wrapText: true, vertical: 'middle' };
        rowIdx++;

        // ── Attach “before” photos, 2 per row ──
if (item.attachments.length) {
  const COL_BASE = 0;           // column A (0-indexed)
  const PER_ROW  = 2;
  let imgRow = rowIdx;

  for (let start = 0; start < item.attachments.length; start += PER_ROW) {
    const batch = item.attachments.slice(start, start + PER_ROW);

    for (let i = 0; i < batch.length; i++) {
      const url = batch[i].image_url;

      // 1) get natural dimensions
      const { width: ow, height: oh } = await getImageDimensions(url);
      // 2) clamp to 300×250 px
      const MAX_W = 300, MAX_H = 250;
      const ratio = Math.min(MAX_W / ow, MAX_H / oh, 1);
      const w = ow * ratio, h = oh * ratio;

      // 3) fetch & auto-orient via canvas → base64
      const base64 = await fetchImageAsBase64(url);
      const ext    = url.endsWith('.png') ? 'png' : 'jpg';
      const imgId  = workbook.addImage({ base64, extension: ext });

      // 4) insert into sheet
      worksheet.addImage(imgId, {
        tl: { col: COL_BASE + i * 3, row: imgRow - 1 },
        ext: { width: w, height: h },
      });
    }

    // clamp Excel row-height (min 60 pt, max 180 pt)
    worksheet.getRow(imgRow).height = Math.max(60, Math.min(180, (batch[0]
      ? (await getImageDimensions(batch[0].image_url)).height * (Math.min(300 / (await getImageDimensions(batch[0].image_url)).width, 1) / 0.75)
      : 0)));

    imgRow++;
  }

  rowIdx = imgRow;
}

// blank spacer row
worksheet.addRow([]);
rowIdx++;
}

      worksheet.columns = [
        { key: 'location', width: 20 },
        { key: 'sor_code', width: 15 },
        { key: 'notes', width: 30 },
        { key: 'description', width: 40 },
        { key: 'qt', width: 10 },
        { key: 'unit', width: 10 },
        { key: 'rate', width: 15 },
        { key: 'discount', width: 15 },
        { key: 'total', width: 15 },
      ];

      const buf = await workbook.xlsx.writeBuffer();
      const base = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/extra-work/`;
      const { data: existing } = await supabase.storage.from('job-images').list(base);
      const idx = (existing?.length || 0) + 1;
      const fileName = `ExtraWorks${idx}.xlsx`;
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      await supabase.storage.from('job-images').upload(base + fileName, blob);
      saveAs(blob, fileName);

      toast.success('Excel file generated with proper image aspect ratios', { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Excel file', { id: toastId });
    }
  };

  // ─── Generate and Download PDF for Extra Works Group ─────────────────────
const generateAndDownloadPdfForExtraWorksGroup = async (
  extras: ExtraWorkItem[]
) => {
  const toastId = toast.loading('Generating PDF file…');
  try {
    // 1. Create a new jsPDF instance
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const MARGIN = 40;
    let cursorY = MARGIN;

    // 2. Add logos (if available)
    const rsLogoPath = 'logo/rscapp.png';
    const { data: rsLogoUrl } = await supabase.storage
      .from('job-images')
      .getPublicUrl(rsLogoPath);
    if (rsLogoUrl.publicUrl) {
      const base64 = await fetchImageAsBase64(rsLogoUrl.publicUrl);
      doc.addImage(
        'data:image/png;base64,' + base64,
        'PNG',
        MARGIN,
        cursorY,
        80,
        80
      );
    }
    const lqLogoPath = 'logo/landqlogo.png';
    const { data: lqLogoUrl } = await supabase.storage
      .from('job-images')
      .getPublicUrl(lqLogoPath);
    if (lqLogoUrl.publicUrl) {
      const base64 = await fetchImageAsBase64(lqLogoUrl.publicUrl);
      doc.addImage(
        'data:image/png;base64,' + base64,
        'PNG',
        MARGIN + 100,
        cursorY,
        80,
        80
      );
    }
    cursorY += 80 + 20; // leave space after logos

    // 3. Add job information
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('ADDRESS:', MARGIN, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.text(job?.address || '', MARGIN + 70, cursorY);
    cursorY += 18;
    doc.setFont('helvetica', 'bold');
    // Make sure we insert the actual job_number field (e.g. "123-4")
const displayJobNumber = job?.job_number?.trim() || '—';
doc.text(`Job Number:  ${displayJobNumber}`, MARGIN, cursorY);
    cursorY += 30;

    // 4. Prepare table headers
    const tableColumnTitles = [
      'Location',
      'SOR Code',
      'Notes',
      'Description',
      'QT',
      'Unit',
      'Rate (£)',
      'Discount (£)',
      'Total (£)',
    ];
    const tableRows: Array<string[]> = [];

    // 5. Fill table rows (text only)
    extras.forEach((item) => {
      tableRows.push([
        item.location,
        item.sor_code,
        item.note || '-',
        item.schedule?.full_description || '-',
        String(item.quantity),
        item.schedule?.unit || '-',
        (item.schedule?.price || 0).toFixed(2),
        item.discount.toFixed(2),
        item.total.toFixed(2),
      ]);
    });

    // ─── REPLACEMENT STARTS HERE ───────────────────────────────────────────────
// 5. Instead of building one big table, loop ITEM by ITEM.

let currentY = cursorY;

// For each extra item, draw one‐row autoTable, then that item's images.
for (const item of extras) {
  // (a) Prepare a single‐row “mini‐table” for this item:
  const singleRow = [
    [
      item.location,
      item.sor_code,
      item.note || '-',
      item.schedule?.full_description || '-',
      String(item.quantity),
      item.schedule?.unit || '-',
      (item.schedule?.price || 0).toFixed(2),
      item.discount.toFixed(2),
      item.total.toFixed(2),
    ],
  ];

  // If we’re too close to the bottom, add a new page:
  if (currentY + 30 > doc.internal.pageSize.getHeight() - MARGIN) {
    doc.addPage();
    currentY = MARGIN;
  }

  // (b) Draw the header row only the first time, then the item row.
  // We’ll draw the header only before the very first item:
  if (item === extras[0]) {
    autoTable(doc, {
      startY: currentY,
      head: [tableColumnTitles],
      body: singleRow,
      margin: { left: MARGIN, right: MARGIN },
      styles: { font: 'helvetica', fontSize: 10, cellPadding: 4 },
      headStyles: {
        fillColor: [255, 0, 0],
        textColor: [255, 255, 255],
        halign: 'center',
      },
      theme: 'grid',
    });
  } else {
    // For subsequent items, only draw one body row without the header:
    autoTable(doc, {
      startY: currentY,
      head: [],            // no header
      body: singleRow,
      margin: { left: MARGIN, right: MARGIN },
      styles: { font: 'helvetica', fontSize: 10, cellPadding: 4 },
      theme: 'grid',
    });
  }

  // (c) Advance currentY to just below the row we just drew:
  currentY = (doc as any).lastAutoTable.finalY + 10;

  // (d) Now insert this item’s images right away:
  for (const att of item.attachments) {
    // If drawing this image would overflow, add a new page:
    if (currentY + 150 > doc.internal.pageSize.getHeight() - MARGIN) {
      doc.addPage();
      currentY = MARGIN;
    }

    // 1) get natural dimensions (EXIF‐corrected) for this image:
    const { width: ow, height: oh } = await getImageDimensions(att.image_url);
    // 2) clamp to max 200×150 px
    const MAX_W = 200, MAX_H = 150;
    const ratio = Math.min(MAX_W / ow, MAX_H / oh, 1);
    const w = ow * ratio, h = oh * ratio;

    // 3) draw onto off‐screen canvas → base64
    const base64 = await fetchImageAsBase64(att.image_url);
    const imgType = att.image_url.endsWith('.png') ? 'PNG' : 'JPEG';
    doc.addImage(
      'data:image/' + imgType.toLowerCase() + ';base64,' + base64,
      imgType,
      MARGIN,
      currentY,
      w,
      h
    );

    // 4) put a tiny label under each image:
    doc.setFontSize(9);
    doc.text(
      `${item.sor_code} – ${item.location}`,
      MARGIN,
      currentY + h + 12
    );

    // 5) advance currentY after each image (add some padding)
    currentY += h + 30;
  }

  // (e) After inserting all images for this item, leave a small spacer
  currentY += 10;
}
// ─── REPLACEMENT ENDS HERE ─────────────────────────────────────────────────

    

    // 8. Save the PDF
    const pdfBlob = doc.output('blob');
    const pdfFileName = `ExtraWorks_${Date.now()}.pdf`;
    saveAs(pdfBlob, pdfFileName);

    toast.success('PDF file generated', { id: toastId });
  } catch (err: any) {
    console.error(err);
    toast.error('Failed to generate PDF', { id: toastId });
  }
};
// ─────────────────────────────────────────────────────────────────────────


  // ---------------------------------------------------------------------------
// Helper: Get natural dimensions of a remote image (honours EXIF orientation)
// ---------------------------------------------------------------------------
const getImageDimensions = async (
  src: string,
): Promise<{ width: number; height: number }> => {
  const res  = await fetch(src);
  if (!res.ok) throw new Error('Image fetch failed');
  const blob = await res.blob();

  const arrayBuffer  = await blob.arrayBuffer();
  let orientation    = 1;
  try { orientation = (await exifr.parse(arrayBuffer, ['Orientation']))?.Orientation || 1; }
  catch { /* ignore */ }

  const img = await createImageBitmap(blob);
  // swap w/h for the rotated cases
  const rotated = [5,6,7,8].includes(orientation);
  return rotated
    ? { width: img.height, height: img.width }
    : { width: img.width,  height: img.height };
};


    const fetchImageAsBase64 = async (url: string): Promise<string> => {
      const res  = await fetch(url);
      if (!res.ok) throw new Error('Image fetch failed');
      const blob = await res.blob();
    
      // ---- read EXIF orientation (defaults to 1 = "normal") -------------------
      const arrayBuffer  = await blob.arrayBuffer();
      let orientation    = 1;
      try { orientation = (await exifr.parse(arrayBuffer, ['Orientation']))?.Orientation || 1; }
      catch { /* ignore – leave orientation = 1 */ }
    
      // ---- draw into an off-screen canvas *with* the correct transform --------
      const imgBitmap = await createImageBitmap(blob);
      const canvas    = document.createElement('canvas');
      const ctx       = canvas.getContext('2d')!;
    
      // set canvas size & transformation matrix based on EXIF flag
      const w = imgBitmap.width;
      const h = imgBitmap.height;
      switch (orientation) {
        case 2: canvas.width=w; canvas.height=h; ctx.transform(-1,0,0,1,w,0);             break;          // flip X
        case 3: canvas.width=w; canvas.height=h; ctx.transform(-1,0,0,-1,w,h);            break;          // 180°
        case 4: canvas.width=w; canvas.height=h; ctx.transform(1,0,0,-1,0,h);             break;          // flip Y
        case 5: canvas.width=h; canvas.height=w; ctx.transform(0,1,1,0,0,0);              break;          // 90° CW + flip X
        case 6: canvas.width=h; canvas.height=w; ctx.transform(0,1,-1,0,h,0);             break;          // 90° CW
        case 7: canvas.width=h; canvas.height=w; ctx.transform(0,-1,-1,0,h,w);            break;          // 90° CCW + flip X
        case 8: canvas.width=h; canvas.height=w; ctx.transform(0,-1,1,0,0,w);             break;          // 90° CCW
        default: canvas.width=w; canvas.height=h;                                         break;          // normal
      }
      ctx.drawImage(imgBitmap, 0, 0);
    
      // ---- return *pixel-corrected* base64 (strip the "data:*/*;base64," prefix) ----
      return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
    };

  // -----------------------------
  // “Checked” (Photos tab only)
  // -----------------------------
  const handleChecked = async (specId: string) => {
    if (!currentUserName) {
      toast.error('No user');
      return;
    }
    try {
      await supabase
        .from('specification')
        .update({ checked: currentUserName })
        .eq('id', specId);
      setCheckedRows((c) => ({
        ...c,
        [specId]: currentUserName,
      }));
      toast.success('Marked as checked');
    } catch {
      toast.error('Failed to save checked state');
    }
  };
  // ───────────────────────────────────────────────────
// Add this right below your handleChecked definition
// ───────────────────────────────────────────────────
const handleUncheck = async (specId: string) => {
  try {
    // clear the `checked` column in your spec row
    await supabase
      .from('specification')
      .update({ checked: null })
      .eq('id', specId);
    // update local state
    setCheckedRows((prev) => {
      const next = { ...prev };
      delete next[specId];
      return next;
    });
    toast.success('Unchecked');
  } catch (err) {
    console.error('Failed to uncheck:', err);
    toast.error('Failed to uncheck');
  }
};


  // -----------------------------
  // Add / Edit SOR Codes
  // -----------------------------
  const handleSorModalCodeChange = async (rawCode: string) => {
    const code = normalizeSorCode(rawCode.trim());
 
    // ① ensure we’ve loaded scheduleData
    if (scheduleData.length === 0) {
      try { await loadScheduleData(); } catch { /* swallow */ }
    }
 
    // ② try in-memory lookup
    let matched = findScheduleRow(code, scheduleData);
 
    // ③ fallback to a one-off Supabase query
    if (!matched) {
      const { data, error } = await supabase
        .from<ScheduleLongRow>('schedule_long')
        .select('*')
        .eq('sor_code', code)
        .maybeSingle();
      if (error) console.error('Live SOR lookup failed', error);
      matched = data ?? undefined;
    }
 
    if (!matched) {
      toast.error(`SOR Code "${rawCode}" not found in schedule`);
      return;
    }
 
    // ④ now your existing rate/discount logic…
    const rate = matched.price || 0;
    const discount = (rate * sorForm.discountRate) / 100;
    const total = sorForm.quantity * (rate + discount);
 
    setSorForm(f => ({
      ...f,
      sor_code: code,
      description: matched.full_description,
      unit: matched.unit,
      rate,
      discount,
      trukme: Math.round(parseFloat(matched.time) || 0),
      type_of_works: matched.type_of_works,
      liet_aprasymas: matched.lithuanian_description,
      total,
    }));
  };
 // ────────── ADD THIS ABOVE YOUR JSX ──────────
const handleAmendCodeChange = async (rawCode: string) => {
  const code = normalizeSorCode(rawCode.trim());

  // ① ensure scheduleData is loaded
  if (scheduleData.length === 0) {
    try { await loadScheduleData(); } catch { /* ignore */ }
  }

  // ② try in-memory lookup
  let matched = findScheduleRow(code, scheduleData);

  // ③ fallback to one-off Supabase query
  if (!matched) {
    const { data, error } = await supabase
      .from<ScheduleLongRow>('schedule_long')
      .select('*')
      .eq('sor_code', code)
      .maybeSingle();
    if (error) console.error('Live SOR lookup failed', error);
    matched = data ?? undefined;
  }

  if (!matched) {
    toast.error(`SOR Code "${rawCode}" not found in schedule`);
    return;
  }

  // ④ now update amendForm.replacement exactly like SorModalForm would
  const base = matched.price || 0;
  const disc = (base * (amendForm.replacement.discountRate ?? 6.5)) / 100;
  const qty  = amendForm.replacement.quantity || 0;
  setAmendForm(f => ({
    ...f,
    replacement: {
      ...f.replacement,
      sor_code:        code,
      description:     matched.full_description,
      unit:            matched.unit,
      rate:            base,
      discount:        disc,
      trukme:          Math.round(parseFloat(matched.time) || 0),
      type_of_works:   matched.type_of_works,
      liet_aprasymas:  matched.lithuanian_description,
      total:           qty * (base + disc),
    },
  }));
};


  const handleSorModalFieldChange = (
    field: keyof SorModalForm,
    value: string | number
  ) => {
    setSorForm((prev) => {
      const updated = { ...prev, [field]: value };
      if (
        ['quantity', 'rate', 'discountRate'].includes(field)
      ) {
        const qty =
          field === 'quantity'
            ? Number(value)
            : prev.quantity;
        const rt =
          field === 'rate' ? Number(value) : prev.rate;
        const dRate =
          field === 'discountRate'
            ? Number(value)
            : prev.discountRate;
        const newDiscount = (rt * dRate) / 100;
        const newTotal = qty * (rt + newDiscount);
        updated.discount = newDiscount;
        updated.total = newTotal;
      }
      return updated;
    });
  };
  const handleSorModalConfirm = async () => {
    if (!job) {
      toast.error('No job loaded');
      return;
    }
    if (!sorForm.sor_code) {
      toast.error('SOR Code is required');
      return;
    }
    if (sorForm.quantity <= 0) {
      toast.error('Quantity must be > 0');
      return;
    }
 
    try {
      let updatedSpecs = [...specs];
 
      if (sorMode === 'add') {
        // figure out next code_number based on existing specs
        const nextCodeNumber =
        specs.reduce((max, s) => Math.max(max, s.code_number ?? 0), 0) + 1;
        const { data, error } = await supabase
          .from('specification')
          .insert({
            job_id: job.id,
            sor_code: sorForm.sor_code,
            code_number: nextCodeNumber,
            location: sorForm.location,
            notes: sorForm.notes,
            manager_note: sorForm.manager_note,
            description: sorForm.description,
            quantity: sorForm.quantity,
            liet_aprasymas: sorForm.liet_aprasymas,
            trukme: sorForm.trukme,
            type_of_works: sorForm.type_of_works,
            unit: sorForm.unit,
            rate: sorForm.rate,
            discount: sorForm.discount,
            total: sorForm.total,
          })
          .select()
          .single();
        if (error) throw error;
        updatedSpecs = [...specs, data];
        setSpecs(updatedSpecs);
        toast.success('New SOR code added!');
      } else {
        if (!sorForm.id) throw new Error('Missing ID for edit');
        const { error } = await supabase
          .from('specification')
          .update({
            sor_code: sorForm.sor_code,
            location: sorForm.location,
            notes: sorForm.notes,
            manager_note: sorForm.manager_note,
            description: sorForm.description,
            quantity: sorForm.quantity,
            liet_aprasymas: sorForm.liet_aprasymas,
            trukme: sorForm.trukme,
            type_of_works: sorForm.type_of_works,
            unit: sorForm.unit,
            rate: sorForm.rate,
            discount: sorForm.discount,
            total: sorForm.total,
          })
          .eq('id', sorForm.id);
        if (error) throw error;
        updatedSpecs = specs.map((r) =>
          r.id === sorForm.id ? ({ ...r, ...sorForm } as Specification) : r
        );
        setSpecs(updatedSpecs);
        toast.success('SOR code updated!');
      }
 
      setShowSorModal(false);
      await recalcAndUpdateJobTotals(updatedSpecs);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to save SOR code');
    }
  };
 
  // -----------------------------
  // Remove a SOR code
  // -----------------------------
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [rowToRemove, setRowToRemove] = useState<Specification | null>(null);
  const handleRemoveClick = (row: Specification) => {
    setRowToRemove(row);
    setShowRemoveModal(true);
  };
  const confirmRemoveSpec = async () => {
    if (!rowToRemove || !job) return;
    try {
      const { error } = await supabase
        .from('specification')
        .delete()
        .eq('id', rowToRemove.id);
      if (error) throw error;
      const updated = specs.filter((r) => r.id !== rowToRemove.id);
      setSpecs(updated);
      toast.success('SOR code removed!');
      await recalcAndUpdateJobTotals(updated);
    } catch (e) {
      console.error(e);
      toast.error('Failed to remove SOR code');
    } finally {
      setShowRemoveModal(false);
      setRowToRemove(null);
    }
  };
/* ───────────────────────────── Status & Table helpers ───────────────────────────── */

interface StatusBlockProps {
  title: string;
  colour: 'yellow' | 'green' | 'red';
  extras: ExtraWorkItem[];
  expandedRows: Set<string>;
  onToggle: (id: string) => void;
  onExcel?:  (extras: ExtraWorkItem[]) => void;
  onPdf?:      (extras: ExtraWorkItem[]) => void;   // ← NEW
  onApprove?: (item: ExtraWorkItem) => void;
  onReject?:  (item: ExtraWorkItem) => void;
  onEdit?:    (item: ExtraWorkItem) => void;
  onUndo?:    (item: ExtraWorkItem) => void;   // ← NEW
  extraAction?: { label: string; onClick: () => void };
  
}


const StatusBlock: React.FC<StatusBlockProps> = ({
  title,
  colour,
  extras,
  expandedRows,
  onToggle,
  onExcel,
  onPdf,            // ← add this line
  onApprove,
  onReject,
  onEdit,
  onUndo,           // 🟢 add this
  extraAction,
}) => {
  if (!extras.length) {
    return (
      <div className={`border border-${colour}-500/40 rounded-lg p-4`}>
      <h3 className={`text-xl font-semibold ${colour === 'green' ? 'text-green-500' : 'text-yellow-400'} mb-4`}>
          {title}
        </h3>
        <p className="text-gray-400 italic">No extra works in this category.</p>
      </div>
    );
  }
  
  return (
    <div className={`border border-${colour}-500/40 rounded-lg p-4`}>
    <div className="flex items-start mb-4">
    <h3 className={`text-xl font-semibold ${colour === 'green' ? 'text-green-500' : `text-${colour}-400`}`}>
      {title} ({extras.length})
    </h3>

    {/* ─────────────── Section Totals (center) ─────────────── */}
<div className="flex-1 flex flex-col items-center text-sm text-gray-300">
{/* compute total “base rate × quantity” */}
{(() => {
  const totalRate = extras.reduce(
    (sum, item) => sum + ((item.schedule?.price || 0) * item.quantity),
    0
  );
  const totalDiscount = extras.reduce(
    (sum, item) => sum + ((item.discount || 0) * item.quantity),
    0
  );
  const totalAll = extras.reduce(
    (sum, item) => sum + (item.total || 0),
    0
  );
  return (
    <>
      <span>
        Total Rate: £{totalRate.toFixed(2)}
      </span>
      <span>
        Total Discount: £{totalDiscount.toFixed(2)}
      </span>
      <span className="font-semibold">
        Total: £{totalAll.toFixed(2)}
      </span>
    </>
  );
})()}
</div>
  
    {/* right-hand button stack */}
    <div className="ml-auto flex flex-col items-end space-y-2">
      {extraAction && (
        <button
          className="bg-blue-600 px-2 py-1 rounded text-white hover:bg-blue-700"
          onClick={extraAction.onClick}
        >
          {extraAction.label}
        </button>
      )}
      {onExcel && (
        <button
          className="bg-green-600 px-2 py-1 rounded text-white hover:bg-green-700"
          onClick={() => onExcel(extras)}
        >
          Download&nbsp;Excel
        </button>
      )}
      {onPdf && (
        <button
          className="bg-orange-600 px-2 py-1 rounded text-white hover:bg-orange-700"
          onClick={() => onPdf(extras)}
        >
          Download PDF
        </button>
      )}      
    </div>
    </div>
      <ExtrasTable
        extras={extras}
        colour={colour}
        expandedRows={expandedRows}
        onToggle={onToggle}
        onApprove={onApprove}
        onReject={onReject}
        onEdit={onEdit}
        onUndo={onUndo}
      />
    </div>
  );
};

interface ExtrasTableProps {
  extras: ExtraWorkItem[];
  colour: 'yellow' | 'green' | 'red';
  onApprove?: (item: ExtraWorkItem) => void;
  onReject?:  (item: ExtraWorkItem) => void;
  onEdit?:    (item: ExtraWorkItem) => void;
  onAssign?:  (item: ExtraWorkItem) => void;
  expandedRows: Set<string>;
  onToggle: (id: string) => void;
  onUndo?: (item: ExtraWorkItem) => void;
}


const ExtrasTable: React.FC<ExtrasTableProps> = ({
  extras,
  colour,
  expandedRows,
  onToggle,
  onApprove,
  onReject,
  onEdit,
  onUndo,          // 🟢 add this
}) => (
  <table className="w-full border-collapse">
    <thead>
      <tr>
        {['SOR Code','Location','Notes','Description','QT','Trukme','Type','Unit','Rate','Discount','Total','Actions']
          .map(h => <th key={h} className="p-2 text-left text-red-500">{h}</th>)
        }
      </tr>
    </thead>
    <tbody>
      {extras.map(item => {
        const isExp = expandedRows.has(item.id);
        return (
          <React.Fragment key={item.id}>
            <tr
              className="border-b border-red-500/30 cursor-pointer"
              onClick={() => onToggle(item.id)}
            >
              <td className="p-2">{item.sor_code}</td>
              <td className="p-2">{item.location}</td>
              <td className="p-2">{item.note||'-'}</td>
              <td className="p-2">{item.schedule?.full_description||'-'}</td>
              <td className="p-2">{item.quantity}</td>
              <td className="p-2">{item.schedule?.time||'-'}</td>
              <td className="p-2">{item.schedule?.type_of_works||'-'}</td>
              <td className="p-2">{item.schedule?.unit||'-'}</td>
              <td className="p-2">£{(item.schedule?.price||0).toFixed(2)}</td>
              <td className="p-2">£{item.discount.toFixed(2)}</td>
              <td className="p-2">£{item.total.toFixed(2)}</td>
              <td className="p-2 space-y-1">
  {item.status === 'Pending' ? (
    /* ---------------- Pending row buttons ---------------- */
    <>
      {onEdit && (
        <button
          className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
          onClick={(e) => { e.stopPropagation(); onEdit(item); }}
        >
          Edit
        </button>
      )}
      {onApprove && (
        <button
          className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
          onClick={(e) => { e.stopPropagation(); openAssignModal(item); }}
        >
          Approve
        </button>
      )}
      {onReject && (
        <button
          className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
          onClick={(e) => { e.stopPropagation(); onReject(item); }}
        >
          Reject
        </button>
      )}
    </>
  ) : (
    /* ------------- Approved / Rejected rows -------------- */
    <>
      <span
        className={`capitalize ${
          colour === 'green' ? 'text-green-500' : `text-${colour}-400`
        }`}
      >
        {item.status}
      </span>

      {/* Approved → show Remove */}
      {item.status === 'Approved' && (
        <button
          className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500 mt-1"
          onClick={(e) => {
            e.stopPropagation();
            setItemToRemove(item);
            setShowRemoveApprovedModal(true);
          }}
        >
          Remove
        </button>
      )}

      {/* Rejected → show Undo */}
      {item.status === 'Rejected' && onUndo && (
        <button
          className="w-full bg-black text-white border border-blue-500 px-2 py-1 hover:bg-blue-600 mt-1"
          onClick={(e) => { e.stopPropagation(); onUndo(item); }}
        >
          Undo
        </button>
      )}
    </>
  )}
</td>
            </tr>
            {isExp && (
              <tr>
                <td colSpan={12} className="p-2">
                  <div className="flex flex-wrap">
                    {item.attachments.length
                      ? item.attachments.map(att => (
                          <Thumbnail key={att.id} src={att.image_url} alt={att.id}/>
                        ))
                      : <span className="text-xs text-gray-400">No attachments</span>
                    }
                  </div>
                </td>
              </tr>
            )}
          </React.Fragment>
        );
      })}
    </tbody>
  </table>
);

/* ─────────────────────────── end helpers ─────────────────────────── */

  // -----------------------------
  // Render
  // -----------------------------
  if (loading) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-black">
        <LoadingSpinner size="lg" />
      </div>
    );
  }
  if (error || !job) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-black text-white">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error || 'Job not found'}</p>
          <Button onClick={() => navigate('/manager')}>Go Back</Button>
        </div>
      </div>
    );
  }

  const teamNames = assignedTeams.length
    ? assignedTeams.join(', ')
    : 'Unassigned';

  return (
    <div className="w-full min-h-screen bg-black text-white">
      {/* Header & Tabs */}
      <div className="p-6 border-b border-red-500">
        <div className="flex items-center space-x-4 mb-6">
          <Button
            variant="ghost"
            onClick={() => navigate('/manager')}
            leftIcon={<ArrowLeft size={20} />}
          >
            Back
          </Button>
          <h1 className="text-2xl font-bold">Job Details</h1>
        </div>
        <div className="flex border-b border-red-500/30">
          {(['details', 'codes', 'documents', 'photos', 'notes'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-3 text-white font-medium relative ${
                activeTab === tab ? 'text-red-500' : 'hover:text-red-500'
              }`}
            >
              {tab === 'details'
                ? 'Details'
                : tab === 'codes'
                ? 'Job Codes'
                : tab === 'documents'
                ? 'Documents'
                : tab === 'photos'
                ? 'Photos'
                : 'Extra Works'}
              {activeTab === tab && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-red-500" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {/* DETAILS */}
        {activeTab === 'details' && (
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>Job Number</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() => navigator.clipboard.writeText(job.job_number)}
              />
              <Edit2
                size={18}
                className="cursor-pointer text-red-500"
                onClick={openEditJobNumber}
              />
            </p>            
                <p className="font-bold">{job.job_number}</p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>Type</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() => navigator.clipboard.writeText(job.type)}
              />
            </p>            
                <p className="font-bold">{job.type}</p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>Address</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() => navigator.clipboard.writeText(job.address)}
              />
              <Edit2
                size={18}
                className="cursor-pointer text-red-500"
                onClick={openEditAddress}
              />
            </p>            
                <p className="font-bold">{job.address}</p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>Start Date</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() =>
                  navigator.clipboard.writeText(
                    new Date(job.start_date).toLocaleDateString()
                  )
                }
              />
            </p>            
                <p className="font-bold">
                  {new Date(job.start_date).toLocaleDateString()}
                </p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>End Date</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() =>
                  navigator.clipboard.writeText(
                    new Date(job.end_date).toLocaleDateString()
                  )
                }
              />
              <Edit2
                size={18}
                className="cursor-pointer text-red-500"
                onClick={openEditEndDate}
              />
            </p>            
                <p className="font-bold">
                  {new Date(job.end_date).toLocaleDateString()}
                </p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
  <span>Keysafe Information</span>
  <Copy
    size={16}
    className="cursor-pointer text-red-500"
    onClick={() =>
      navigator.clipboard.writeText(job.keysafe_code || '')
    }
  />
  <Edit2
    size={18}
    className="cursor-pointer text-red-500"
    onClick={openEditKeysafe}
  />
</p>
              <p className="font-bold">{job.keysafe_code || '-'}</p>
            </div>
            <div>
            <p className="text-red-500 text-sm flex items-center space-x-2">
            <span>Surveyor</span>
            <Copy
              size={16}
              className="cursor-pointer text-red-500"
              onClick={() => navigator.clipboard.writeText(job.surveyor)}
            />
            <Edit2
              size={18}
              className="cursor-pointer text-red-500"
              onClick={openEditSurveyor}
            />
          </p>          
              <p className="font-bold">{job.surveyor}</p>
            </div>
            <div>
            <p className="text-red-500 text-sm flex items-center space-x-2">
            <span>Additional Information</span>
            <Copy
              size={16}
              className="cursor-pointer text-red-500"
              onClick={() =>
                navigator.clipboard.writeText(job.additional_info || '')
              }
            />
            <Edit2
              size={18}
              className="cursor-pointer text-red-500"
              onClick={openEditAdditionalInfo}
            />
          </p>          
              <p className="font-bold">{job.additional_info || '-'}</p>
            </div>      
            </div>
            <div className="space-y-4">
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>Total Sum</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() =>
                  navigator.clipboard.writeText(`£${job.price.toFixed(2)}`)
                }
              />
            </p>            
                <p className="font-bold">£{job.price.toFixed(2)}</p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>VAT</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() =>
                  navigator.clipboard.writeText(`£${job.vat.toFixed(2)}`)
                }
              />
            </p>            
                <p className="font-bold">£{job.vat.toFixed(2)}</p>
              </div>
              <div>
              <p className="text-red-500 text-sm flex items-center space-x-2">
              <span>Grand Total</span>
              <Copy
                size={16}
                className="cursor-pointer text-red-500"
                onClick={() =>
                  navigator.clipboard.writeText(`£${job.grand_total.toFixed(2)}`)
                }
              />
            </p>            
                <p className="font-bold">£{job.grand_total.toFixed(2)}</p>
              </div>
              {/* Currently Assigned Teams */}
<div>
<p className="text-red-500 text-sm flex items-center space-x-2">
  <span>Currently Assigned Teams</span>
  <Copy
    size={16}
    className="cursor-pointer text-red-500"
    onClick={() => navigator.clipboard.writeText(teamNames)}
  />
</p>
<p className="font-bold">{teamNames}</p>
</div>

{/* All Assigned Teams from jobs.all_teams */}
<div>
<p className="text-red-500 text-sm flex items-center space-x-2">
  <span>All Assigned Teams</span>
  <Copy
    size={16}
    className="cursor-pointer text-red-500"
    onClick={() => navigator.clipboard.writeText(job.all_teams || '')}
  />
</p>
<p className="font-bold">{job.all_teams || '-'}</p>
</div>
{/* ─── Assign SOR Codes to Teams (as a Modal with Confirm/Cancel) ─────────────────── */}
{/* ─── Always-visible header + open-modal button ─────────────────── */}
<Button
  variant="secondary"
  className="text-red-500 text-lg font-semibold mb-2"
  onClick={() => setShowAssignTeamsModal(true)}
>
  Assign SOR Codes to Teams
</Button>
{/* ─── File Generator Link ─────────────────────────────────────────── */}
<div className="mb-6">
<Button
  variant="secondary"
  className="text-red-500"
  leftIcon={<FileGeneratorIcon size={16} />}
  onClick={() => navigate(`/manager/jobs/${job.id}/generate-files`)}
>
  File Generator
</Button>
</div>
{/* ─── Complete / Resume buttons ─────────────────────────────── */}
<div className="flex space-x-2 mb-6">
  <Button
    variant="secondary"
    className="bg-green-500 hover:bg-green-600 text-white"
    leftIcon={<CheckCircle size={16} />}
    onClick={() => setShowCompleteModal(true)}
    disabled={!!job?.completionjobdate}     /* greyed-out after completion */
    aria-disabled={!!job?.completionjobdate}
  >
    Complete Job
  </Button>

  {/* only show after the job is completed */}
  {job?.completionjobdate && (
    <Button
      variant="secondary"
      className="bg-orange-500 hover:bg-orange-600 text-white"
      leftIcon={<RotateCcw size={16} />}
      onClick={() => setShowResumeModal(true)}
      loading={isResuming}
    >
      Resume Job
    </Button>
  )}
</div>


{/* once completed, show the stamp */}
{job?.completionjobdate && (
  <div className="mb-6">
    <p className="text-red-500 text-sm">Date Completed:</p>
    <p className="font-bold">
      {new Date(job.completionjobdate).toLocaleDateString()}
    </p>
  </div>
)}
<Modal
  isOpen={showAssignTeamsModal}
  onClose={() => setShowAssignTeamsModal(false)}
  title="Assign SOR Codes to Teams"
>
  <div className="space-y-4">
    <p className="text-sm text-gray-400">
      Click a team to expand/collapse, then select which SOR codes they handle.
    </p>
    <div className="border border-red-500 rounded p-2 bg-gray-900 max-h-60 overflow-y-auto">
      {teamsList.map(team => {
        const assigned = teamSorAssignments[team.id] || [];
        const collapsed = collapsedTeams[team.id] || false;
        const allSelected = jobSorCodes.length > 0 && assigned.length === jobSorCodes.length;
        return (
          <div key={team.id} className="my-3 p-2 border border-gray-700 rounded">
            <button
              type="button"
              className="w-full flex items-center justify-between font-semibold text-white"
              onClick={() =>
                setCollapsedTeams(prev => ({ ...prev, [team.id]: !prev[team.id] }))
              }
            >
              <span>{team.team_name}</span>
              <span>{collapsed ? '[-]' : '[+]'}</span>
            </button>
            {collapsed && (
              <div className="pl-4 mt-2">
                <div className="flex items-center space-x-2 py-1">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => {
                      setTeamSorAssignments(prev => ({
                        ...prev,
                        [team.id]: allSelected ? [] : jobSorCodes.map(c => c.id),
                      }));
                    }}
                    className="h-4 w-4 accent-red-500"
                  />
                  <label className="text-white">Select All</label>
                </div>
                {[...jobSorCodes]
                  .sort((a, b) => (a.code_number ?? 0) - (b.code_number ?? 0))
                  .map(codeObj => (
                  <div key={codeObj.id} className="flex items-center space-x-2 py-1">
                    <input
                      type="checkbox"
                      checked={assigned.includes(codeObj.id)}
                      onChange={() =>
                        setTeamSorAssignments(prev => {
                          const cur = prev[team.id] || [];
                          return {
                            ...prev,
                            [team.id]: cur.includes(codeObj.id)
                              ? cur.filter(i => i !== codeObj.id)
                              : [...cur, codeObj.id],
                          };
                        })
                      }
                      className="h-4 w-4 accent-red-500"
                    />
                    <label className="text-white">
                      {codeObj.code_number} - {codeObj.sor_code} – {codeObj.location}
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>


{/* Show completion date once job finished */}
{job?.completionjobdate && (
<div className="mb-6">
  <p className="text-red-500 text-sm">Date Completed:</p>
  <p className="font-bold">
    {new Date(job.completionjobdate).toLocaleDateString()}
  </p>
</div>
)}


    {/* Footer with Cancel / Confirm */}
    <div className="flex justify-end space-x-2 pt-4">
      <Button variant="ghost" onClick={() => setShowAssignTeamsModal(false)}>
        Cancel
      </Button>
      <Button onClick={saveTeamAssignments}>
        Confirm Changes
      </Button>
    </div>
  </div>
</Modal>
            </div>
          </div>
        )}

        {/* JOB CODES */}
        {activeTab === 'codes' && (
          <>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">SOR Codes</h2>
              <div className="space-x-2">
                <Button
                  variant="secondary"
                  leftIcon={<Upload size={16} />}
                  onClick={() => setShowSpecUpload(true)}
                >
                  Upload Spec
                </Button>
                <Button
                  variant="primary"
                  leftIcon={<Plus size={16} />}
                  onClick={() => {
                    setSorMode('add');
                    setSorForm(initialSorForm);
                    setShowSorModal(true);
                  }}
                >
                  Add SOR Code
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-red-500">
                  <th className="text-left p-3 text-red-500">Code Number</th>
                    <th className="text-left p-3 text-red-500">SOR Code</th>
                    <th className="text-left p-3 text-red-500">Location</th>
                    <th className="text-left p-3 text-red-500">Notes</th>
                    <th className="text-left p-3 text-red-500">Description</th>
                    <th className="text-left p-3 text-red-500">QT</th>
                    <th className="text-left p-3 text-red-500">Trukme</th>
                    <th className="text-left p-3 text-red-500">Type of Works</th>
                    <th className="text-left p-3 text-red-500">Unit</th>
                    <th className="text-left p-3 text-red-500">Rate</th>
                    <th className="text-left p-3 text-red-500">Discount</th>
                    <th className="text-left p-3 text-red-500">Total (£)</th>
                    <th className="text-left p-3 text-red-500">Manager Note</th>
                    <th className="text-left p-3 text-red-500">OP Note</th>
                    <th className="text-left p-3 text-red-500">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {/* sort by code_number ascending */}
                  {[...specs]
                    .sort((a, b) => (a.code_number ?? 0) - (b.code_number ?? 0))
                    .map((row) => {
                    const isExpanded = expandedRows.has(row.id);
                    return (
                      <tr
                        key={row.id}
                        onClick={() => toggleRowExpand(row.id)}
                        className={`border-b border-red-500/30
                          ${row.code_omitted === 'O' ? 'bg-red-400/20' : ''}
                          ${isExpanded ? 'bg-gray-800' : ''} cursor-pointer`}                          
                      >
                        <td className="p-3">{row.code_number ?? '-'}</td>
                        <td className="p-3">{row.sor_code}</td>
                        <td className="p-3">{row.location}</td>
                        <td className="p-3">
                          <div
                            className={isExpanded ? '' : 'max-h-12 overflow-hidden'}
                          >
                            {row.notes || '-'}
                          </div>
                        </td>
                        <td className="p-3">
                          <div
                            className={isExpanded ? '' : 'max-h-12 overflow-hidden'}
                          >
                            {row.description}
                          </div>
                        </td>
                        <td className="p-3">{row.quantity}</td>
                        <td className="p-3">{row.trukme}</td>
                        <td className="p-3">{row.type_of_works}</td>
                        <td className="p-3">{row.unit}</td>
                        <td className="p-3">£{row.rate.toFixed(2)}</td>
                        <td className="p-3">£{row.discount.toFixed(2)}</td>
                        <td className="p-3">£{row.total.toFixed(2)}</td>
                        <td className="p-3">
                          <div
                            className={isExpanded ? '' : 'max-h-12 overflow-hidden'}
                          >
                            <span className="text-yellow-500">
                              {row.manager_note || '-'}
                            </span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div
                            className={isExpanded ? '' : 'max-h-12 overflow-hidden'}
                          >
                            <span className="text-yellow-500">
                              {row.op_note || '-'}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 space-y-1">
                          <button
                            className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
                            onClick={(e) => { e.stopPropagation(); toggleRowExpand(row.id); }}
                          >
                            {isExpanded ? 'Collapse' : 'Expand'}
                          </button>
                          <button
                            className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
                            onClick={() => {
                              setSorMode('edit');
                              setSorForm({
                                id: row.id,
                                sor_code: row.sor_code,
                                location: row.location,
                                notes: row.notes,
                                manager_note: row.manager_note || '',
                                quantity: row.quantity,
                                discountRate:
                                  row.rate > 0
                                    ? (row.discount / row.rate) * 100
                                    : 6.5,
                                rate: row.rate,
                                discount: row.discount,
                                total: row.total,
                                description: row.description,
                                type_of_works: row.type_of_works,
                                unit: row.unit,
                                trukme: row.trukme,
                                liet_aprasymas: row.liet_aprasymas,
                              });
                              setShowSorModal(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
  className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
  onClick={() => {
    setAmendTarget(row);                // ← store row we’re amending
    setAmendForm({
      mode: 'remove',
      replacement: { ...initialSorForm },
      note: '',
    });
    setShowAmendModal(true);            // open modal
  }}
>
  Amend
</button>
                          <button
                            className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
                            onClick={() => handleRemoveClick(row)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* DOCUMENTS */}
        {activeTab === 'documents' && (
          <div>
            {isLoadingDocs ? (
              <div className="text-center py-6">
                <LoadingSpinner size="md" />
              </div>
            ) : (
              <>
                <div
                  className={`border-2 border-dashed rounded-lg p-8 text-center ${
                    isDragging ? 'border-primary bg-primary/5' : 'border-border'
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <input
                    type="file"
                    id="fileUpload"
                    className="hidden"
                    onChange={handleSelectFile}
                  />
                  <label htmlFor="fileUpload" className="cursor-pointer block">
                    <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-lg mb-2">
                      Drag & drop files here, or click to select files
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Supported files: Images, PDFs, and Documents
                    </p>
                  </label>
                </div>
                {documentFiles.length > 0 ? (
                  <div className="space-y-4 mt-6">
                    <h2 className="text-xl font-semibold">Files</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {documentFiles.map((doc) => (
                        <div
                          key={doc.id}
                          className="bg-card border border-border rounded-lg p-4"
                        >
                          <div className="flex items-center space-x-3">
                            {doc.type.startsWith('image/') ? (
                              <ImageIcon className="h-6 w-6 text-primary" />
                            ) : (
                              <FileIcon className="h-6 w-6 text-primary" />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">
                                {doc.customName}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {doc.uploadedAt.toLocaleString()}
                              </p>
                            </div>
                            <div className="flex items-center space-x-2">
                              {doc.isUploading ? (
                                <div className="animate-pulse text-primary">
                                  <Upload size={20} />
                                </div>
                              ) : (
                                <>
                                  <button
                                    onClick={() => setPreviewFile(doc)}
                                    className="p-2 hover:bg-muted rounded-full"
                                  >
                                    <Eye
                                      size={20}
                                      className="text-muted-foreground"
                                    />
                                  </button>
                                  <button
                                    onClick={() =>
                                      window.open(doc.url, '_blank')
                                    }
                                    className="p-2 hover:bg-muted rounded-full"
                                  >
                                    <Download
                                      size={20}
                                      className="text-muted-foreground"
                                    />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDoc(doc)}
                                    className="p-2 hover:bg-muted rounded-full"
                                  >
                                    <X
                                      size={20}
                                      className="text-muted-foreground"
                                    />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-center mt-4">
                    No files uploaded yet.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* PHOTOS */}
        {activeTab === 'photos' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-red-500">
                  <th className="text-left p-3 text-red-500">Code Number</th>
                  <th className="text-left p-3 text-red-500">SOR Code</th>
                  <th className="text-left p-3 text-red-500">Location</th>
                  <th className="text-left p-3 text-red-500">Notes</th>
                  <th className="text-left p-3 text-red-500">Description</th>
                  <th className="text-left p-3 text-red-500">QT</th>
                  <th className="text-left p-3 text-red-500">Unit</th>
                  <th className="text-left p-3 text-red-500">Total (£)</th>
                  <th className="text-left p-3 text-red-500">Manager Note</th>
                  <th className="text-left p-3 text-red-500">OP Note</th>
                  <th className="text-left p-3 text-red-500">Checked By</th>
                  <th className="text-left p-3 text-red-500">Actions</th>
                </tr>
              </thead>
              <tbody>
              {[...specs]                      // make a shallow copy
                .sort((a, b) => {              // 👉 numeric sort by code_number
                  const nA = Number(a.code_number) || 0;
                  const nB = Number(b.code_number) || 0;
                  return nA - nB;
                })
                .map((row) => {                // ⬅️ everything below this stays the same              
                  const isExp = expandedRows.has(row.id);
                  const checker = checkedRows[row.id];
                  return (
                    <React.Fragment key={row.id}>
                    <tr
                    key={row.id}
                    onClick={(e) => { e.stopPropagation(); toggleRowExpand(row.id); }}
                    className={`border-b border-red-500/30 ${
  row.code_omitted === 'O'
    ? 'bg-red-500/20'
    : checker
    ? 'bg-green-300/30'
    : ''
} cursor-pointer`}
                    >
                        <td className="p-3">{row.code_number ?? '-'}</td>
                        <td className="p-3">{row.sor_code}</td>
                        <td className="p-3">{row.location}</td>
                        <td className="p-3">
                          <div className={isExp ? '' : 'max-h-12 overflow-hidden'}>
                            {row.notes || '-'}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className={isExp ? '' : 'max-h-12 overflow-hidden'}>
                            {row.description}
                          </div>
                        </td>
                        <td className="p-3">{row.quantity}</td>
                        <td className="p-3">{row.unit}</td>
                        <td className="p-3">£{row.total.toFixed(2)}</td>
                        <td className="p-3">
                          <div className={isExp ? '' : 'max-h-12 overflow-hidden'}>
                            <span className="text-yellow-500">{row.manager_note || '-'}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className={isExp ? '' : 'max-h-12 overflow-hidden'}>
                            <span className="text-yellow-500">{row.op_note || '-'}</span>
                          </div>
                        </td>
                        <td className="p-3">
                        {row.code_omitted === 'O' ? (
  <span className="text-red-500 font-medium">Omitted</span>
) : checker ? (
                          <div className="space-y-1">
                          <span className="font-bold">{checker}</span>
                          <button
                          className="bg-black text-white border border-yellow-500 px-2 py-1 hover:bg-yellow-600 w-full text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUncheck(row.id);
                          }}
                          >
                          Uncheck
                          </button>
                          </div>
                        ) : (
                          <button
                          className="bg-black text-white border border-green-500 px-2 py-1 hover:bg-green-600 w-full"
                          disabled={!(photos[row.id]?.afterNear?.length && photos[row.id]?.afterFar?.length)}
                          onClick={() => {
                            const p = photos[row.id] || {};
                            if (!p.afterNear?.length || !p.afterFar?.length) {
                              toast.error('Both After Near and After Far pictures must be uploaded before checking');
                              return;
                            }
                            handleChecked(row.id);
                          }}
                        >
                          Checked
                        </button>                        
                        )}
                        </td>
                        <td className="p-3 space-y-1">
                        <button
                        className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
                        onClick={(e) => { e.stopPropagation(); toggleRowExpand(row.id); }}
                        >
                        {isExp ? 'Collapse' : 'Expand'}
                        </button>
                          {/* Refresh Photos */}
                          <button
                          className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
                          onClick={(e) => { e.stopPropagation(); setPhotoRefreshKey(Date.now()); }}
                          >
                          Refresh
                          </button>
                          {/* Edit Manager Note */}
                          <button
                          className="w-full bg-black text-white border border-red-500 px-2 py-1 hover:bg-red-500"
                          onClick={(e) => { e.stopPropagation(); openManagerNote(row); }}
                          >
                          Edit Note
                          </button>
                        </td>
                      </tr>
        
                      {isExp && (
                        <tr className={checker ? 'bg-green-300/30' : ''}>
                            <td colSpan={12} className="p-3 space-y-4">
                            {(['before','afterNear','afterFar','during'] as const).map((type) => (
                              <div key={type}>
                                <div className="flex items-center justify-between mb-1">
                                  <h4 className="text-red-500">
                                  {type === 'before'
                                    ? 'Before:'
                                    : type === 'afterNear'
                                    ? 'After Near:'
                                    : type === 'afterFar'
                                    ? 'After Far:'
                                    : 'During:'} 
                                  </h4>
                                  <button
                                    className="text-red-500 hover:text-red-300"
                                    title="Upload new"
                                    onClick={() => openUploadModal(row.id, type)}
                                  >
                                    <Plus size={16} />
                                  </button>
                                </div>
                                <div className="flex flex-wrap">
                                  {(photos[row.id]?.[type] || []).length > 0 ? (
                                    photos[row.id]?.[type].map((photo, i) => (
  <div key={i} className="relative w-48 h-48 m-1 border border-gray-500">
    <button
      className="absolute top-1 right-1 z-10 bg-black/50 rounded-full p-1 text-red-500 hover:text-red-300"
      onClick={() => openDeleteModal(row.id, type, photo)}
    >
      ❌
    </button>
    <a href={photo.url} target="_blank" rel="noopener noreferrer">
      <img src={photo.url} alt={`${type} ${i+1}`} className="object-cover w-full h-full" />
    </a>
  </div>
))
                                  ) : (
                                    <span className="text-xs text-gray-400">No images</span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* EXTRA WORKS */}
{activeTab === 'notes' && (
  <div className="space-y-10">
  {/* Move “Submit Extras” here so it’s always visible */}
  <div className="flex justify-end mb-6">
    <Button
      variant="primary"
      leftIcon={<Plus size={16} />}
      onClick={() => navigate(`/manager/jobs/${job.id}/submit-extra`)}
    >
      Submit Extras
    </Button>
  </div>

    {/* ───────────────── Pending ───────────────── */}
    <StatusBlock
      title="Pending Extras"
      colour="yellow"
      extras={pendingExtras}
      onToggle={toggleExtraRow}
      expandedRows={expandedRowsExtra}
      onExcel={generateAndDownloadExcelForExtraWorksGroup}
      onPdf={generateAndDownloadPdfForExtraWorksGroup}   // ← NEW
      onApprove={handleApproveExtraWork}
      onReject={handleRejectExtraWork}
      onEdit={openEditExtraWorkModal}
    />

    {/* ───────────────── Approved ───────────────── */}
<StatusBlock
title="Approved Extras"
colour="green"
extras={approvedExtras}
onToggle={toggleExtraRow}
expandedRows={expandedRowsExtra}
onExcel={generateAndDownloadExcelForExtraWorksGroup}
/>


    {/* ───────────────── Rejected ───────────────── */}
<StatusBlock
title="Rejected Extras"
colour="red"
extras={rejectedExtras}
onToggle={toggleExtraRow}
expandedRows={expandedRowsExtra}
onUndo={handleUndoRejectedExtraWork}
/>

{/* ───────────────── Amended Codes ───────────────── */}
{amendedSpecs.length > 0 && (
  <div className="border border-red-500/40 rounded-lg p-4">
    <h3 className="text-xl font-semibold text-red-400 mb-4">
      Amended Codes ({amendedSpecs.length})
    </h3>

    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-red-500">
          {[
            'SOR Code','Location','Notes','Description',
            'QT','Trukme','Type','Unit','Rate','Discount','Total','Actions'
          ].map((h) => (
            <th key={h} className="p-2 text-left text-red-500">{h}</th>
          ))}          
          </tr>
        </thead>
        <tbody>
          {amendedSpecs.map((orig) => {
            const isOpen = expandedAmendedRows.has(orig.id);
            const replacement = replacementsMap[orig.id]; // may be undefined

            return (
              <React.Fragment key={orig.id}>
                {/* ───── The “omitted” row ───── */}
                <tr
                  className={`border-b border-red-500/30 bg-red-500/20 cursor-pointer`}  /* ← UPDATED */
                  onClick={() => toggleAmendedRow(orig.id)}
                >
                  <td className="p-2">{orig.sor_code}</td>
                  <td className="p-2">{orig.location}</td>
                  <td className="p-2">
                    <div className={isOpen ? '' : 'max-h-12 overflow-hidden'}>
                      {orig.notes || '-'}
                    </div>
                  </td>
                  <td className="p-2">
                    <div className={isOpen ? '' : 'max-h-12 overflow-hidden'}>
                      {orig.description}
                    </div>
                  </td>
                  <td className="p-2">{orig.quantity}</td>
                  <td className="p-2">{orig.trukme}</td>
                  <td className="p-2">{orig.type_of_works}</td>
                  <td className="p-2">{orig.unit}</td>
                  <td className="p-2">£{orig.rate.toFixed(2)}</td>
                  <td className="p-2">£{orig.discount.toFixed(2)}</td>
                  <td className="p-2">£{orig.total.toFixed(2)}</td>
                  <td className="p-2">
  <button
    onClick={(e) => {
      e.stopPropagation();
      handleUndoAmendedCode(orig.id);
    }}
    className="bg-black text-white border border-blue-500 px-2 py-1 hover:bg-blue-600"
  >
    Undo
  </button>
</td>
                </tr>

                {/* ───── Expanded panel: show replacement, if any ───── */}
                {isOpen && (
                  <tr className="bg-red-200"> 
                    <td colSpan={11} className="p-2">
                      {replacement ? (
                        <div className="bg-white/5 rounded-lg p-4">
                        <p className="text-sm text-black mb-2">
                            <strong>Replaced by:</strong> SOR Code 
                            <span className="text-black">{replacement.sor_code}</span>
                          </p>
                          <div className="grid grid-cols-4 gap-4 text-xs text-black">
                            <div>
                              <div className="font-semibold">Location</div>
                              <div>{replacement.location}</div>
                            </div>
                            <div>
                              <div className="font-semibold">Quantity</div>
                              <div>{replacement.quantity}</div>
                            </div>
                            <div>
                              <div className="font-semibold">Unit</div>
                              <div>{replacement.unit}</div>
                            </div>
                            <div>
                              <div className="font-semibold">Rate (£)</div>
                              <div>£{replacement.rate.toFixed(2)}</div>
                            </div>
                            <div>
                              <div className="font-semibold">Discount (£)</div>
                              <div>£{replacement.discount.toFixed(2)}</div>
                            </div>
                            <div>
                              <div className="font-semibold">Total (£)</div>
                              <div>£{replacement.total.toFixed(2)}</div>
                            </div>
                            <div className="col-span-4 mt-2">
                              <div className="font-semibold">Notes on Replacement</div>
                              <div>{replacement.notes || '-'}</div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm italic text-black">
                          (No replacement found or it has not yet been approved.)
                        </p>
                      )}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
)}


  </div>
)}


        {/* Modals */}
        <Modal
          isOpen={showRemoveModal}
          onClose={() => setShowRemoveModal(false)}
          title="Remove SOR Code"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Are you sure you want to remove this SOR code?
            </p>
            <div className="flex justify-end space-x-2 pt-4">
              <Button
                variant="ghost"
                onClick={() => setShowRemoveModal(false)}
              >
                Cancel
              </Button>
              <Button variant="destructive" onClick={confirmRemoveSpec}>
                Yes, Remove
              </Button>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={showEditEndDate}
          onClose={() => setShowEditEndDate(false)}
          title="Edit End Date"
        >
          <div className="space-y-4">
            <input
              type="date"
              className="input w-full"
              value={endDateValue}
              onChange={(e) => setEndDateValue(e.target.value)}
            />
            <div className="flex justify-end space-x-2">
              <Button variant="ghost" onClick={() => setShowEditEndDate(false)}>
                Cancel
              </Button>
              <Button onClick={confirmEndDate}>Confirm</Button>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={showEditJobNumber}
          onClose={() => setShowEditJobNumber(false)}
          title="Edit Job Number"
        >
          <div className="space-y-4">
            <input
              type="text"
              className="input w-full"
              value={jobNumberValue}
              onChange={(e) => setJobNumberValue(e.target.value)}
            />
            <div className="flex justify-end space-x-2">
              <Button variant="ghost" onClick={() => setShowEditJobNumber(false)}>
                Cancel
              </Button>
              <Button onClick={confirmJobNumber}>Confirm</Button>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={showEditAddress}
          onClose={() => setShowEditAddress(false)}
          title="Edit Address"
        >
          <div className="space-y-4">
            <input
              type="text"
              className="input w-full"
              value={addressValue}
              onChange={(e) => setAddressValue(e.target.value)}
            />
            <div className="flex justify-end space-x-2">
              <Button variant="ghost" onClick={() => setShowEditAddress(false)}>
                Cancel
              </Button>
              <Button onClick={confirmAddress}>Confirm</Button>
            </div>
          </div>
        </Modal>

        {/* Edit Keysafe */}
<Modal
isOpen={showEditKeysafe}
onClose={() => setShowEditKeysafe(false)}
title="Edit Keysafe Information"
>
<div className="space-y-4">
  <input
    type="text"
    className="input w-full"
    value={keysafeValue}
    onChange={e => setKeysafeValue(e.target.value)}
  />
  <div className="flex justify-end space-x-2">
    <Button variant="ghost" onClick={() => setShowEditKeysafe(false)}>
      Cancel
    </Button>
    <Button onClick={confirmKeysafe}>Confirm</Button>
  </div>
</div>
</Modal>

{/* Edit Surveyor */}
<Modal
isOpen={showEditSurveyor}
onClose={() => setShowEditSurveyor(false)}
title="Edit Surveyor"
>
<div className="space-y-4">
  <input
    type="text"
    className="input w-full"
    value={surveyorValue}
    onChange={e => setSurveyorValue(e.target.value)}
  />
  <div className="flex justify-end space-x-2">
    <Button variant="ghost" onClick={() => setShowEditSurveyor(false)}>
      Cancel
    </Button>
    <Button onClick={confirmSurveyor}>Confirm</Button>
  </div>
</div>
</Modal>

{/* Edit Additional Info */}
<Modal
isOpen={showEditAdditionalInfo}
onClose={() => setShowEditAdditionalInfo(false)}
title="Edit Additional Information"
>
<div className="space-y-4">
  <textarea
    rows={3}
    className="input w-full"
    value={additionalInfoValue}
    onChange={e => setAdditionalInfoValue(e.target.value)}
  />
  <div className="flex justify-end space-x-2">
    <Button variant="ghost" onClick={() => setShowEditAdditionalInfo(false)}>
      Cancel
    </Button>
    <Button onClick={confirmAdditionalInfo}>Confirm</Button>
  </div>
</div>
</Modal>

        <PreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />

        <UploadModal
          isOpen={showUploadModal}
          onClose={() => setShowUploadModal(false)}
          onUpload={handleUploadDoc}
          selectedFile={selectedDocFile}
        />

        <Modal
          isOpen={showSpecUpload}
          onClose={() => setShowSpecUpload(false)}
          title="Upload Specification Excel File"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Select an Excel file (<code>.xlsx</code>) with columns:&nbsp;
              <strong>SOR Code, Location, Notes, QT</strong>.
            </p>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                  const data = new Uint8Array(
                    ev.target!.result as ArrayBuffer
                  );
                  const wb = XLSX.read(data, { type: 'array' });
                  const ws = wb.Sheets[wb.SheetNames[0]];
                  const rows = XLSX.utils.sheet_to_json<string[][]>(ws, {
                    header: 1,
                  });
                  if (rows.length < 2) {
                    toast.error('Excel file seems empty');
                    return;
                  }
                  const hdrs = rows[0].map((h) =>
                    String(h).trim().toLowerCase()
                  );
                  const req = ['sor code', 'location', 'notes', 'qt'];
                  for (let i = 0; i < req.length; i++) {
                    if (hdrs[i] !== req[i]) {
                      toast.error(`Invalid header at column ${i + 1}`);
                      return;
                    }
                  }
                  const toInsert: any[] = [];
                  const skipped: string[] = [];
                  // ── assign sequential code_number just like “Add SOR Code” ──
const existingMax = specs.reduce((max, s) => Math.max(max, s.code_number ?? 0), 0);
let nextCodeNumber = existingMax + 1;
                  for (let i = 1; i < rows.length; i++) {
                    const r = rows[i];
                    if (r.length < 4) continue;
                    const code = normalizeSorCode(String(r[0] || ''));
                    const match = findScheduleRow(code, scheduleData);
                    if (!match) {
                      skipped.push(code);
                      continue;
                    }
                    const qty = Number(r[3]) || 0;
                    const rate = match.price || 0;
                    const disc = (rate * 6.5) / 100;
                    const tot = qty * (rate + disc);
                    toInsert.push({
                      code_number: nextCodeNumber++,
                      job_id: job.id,
                      sor_code: code,
                      location: String(r[1] || ''),
                      notes: String(r[2] || ''),
                      manager_note: '',
                      description: match.full_description,
                      quantity: qty,
                      liet_aprasymas: match.lithuanian_description,
                      trukme: Math.round(Number(match.time) || 0),
                      type_of_works: match.type_of_works,
                      unit: match.unit,
                      rate,
                      discount: disc,
                      total: tot,
                    });
                  }
                  if (!toInsert.length) {
                    toast.error('No valid SOR codes found');
                    return;
                  }
                  supabase
                    .from('specification')
                    .insert(toInsert)
                    .then(({ error }) => {
                      if (error) toast.error('Upload failed');
                      else {
                        toast.success('Specification uploaded!');
                        supabase
                          .from('specification')
                          .select('*')
                          .eq('job_id', job.id)
                          .then(({ data }) => setSpecs(data || []));
                      }
                    });
                  if (skipped.length) {
                    toast.error(
                      `These codes were skipped: ${skipped.join(', ')}`
                    );
                  }
                  setShowSpecUpload(false);
                };
                reader.readAsArrayBuffer(f);
              }}
            />
            <div className="flex justify-end pt-4">
              <Button variant="ghost" onClick={() => setShowSpecUpload(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={showManagerNoteModal}
          onClose={() => setShowManagerNoteModal(false)}
          title="Edit Manager Note"
        >
          <div className="space-y-4">
            <textarea
              rows={3}
              className="input w-full"
              value={editedManagerNote}
              onChange={(e) => setEditedManagerNote(e.target.value)}
            />
            <div className="flex justify-end space-x-2">
              <Button
                variant="ghost"
                onClick={() => setShowManagerNoteModal(false)}
              >
                Cancel
              </Button>
              <Button onClick={confirmManagerNote}>Confirm</Button>
            </div>
          </div>
        </Modal>

        {/* SOR Code Modal */}
        <Modal
          isOpen={showSorModal}
          onClose={() => setShowSorModal(false)}
          title={sorMode === 'add' ? 'Add New SOR Code' : 'Edit SOR Code'}
        >
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            <p className="text-sm text-muted-foreground">
              {sorMode === 'add'
                ? 'Fill out the details below. SOR Code & Quantity are mandatory.'
                : 'You can now edit the SOR Code, Quantity, Notes, and Manager Note.'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* SOR Code */}
              <div className="space-y-1">
                <label className="block text-sm">SOR Code *</label>
                <input
                  type="text"
                  className="input w-full"
                  value={sorForm.sor_code}
                  onChange={(e) => {
                    setSorForm((f) => ({
                      ...f,
                      sor_code: e.target.value,
                    }));
                    if (e.target.value.trim()) {
                      handleSorModalCodeChange(e.target.value);
                    }
                  }}
                />
              </div>

              {/* Quantity */}
              <div className="space-y-1">
                <label className="block text-sm">Quantity *</label>
                <input
                  type="number"
                  className="input w-full"
                  placeholder=""
                  value={sorForm.quantity || ''}
                  onChange={(e) =>
                    handleSorModalFieldChange(
                      'quantity',
                      Number(e.target.value) || 0
                    )
                  }
                />
              </div>

              {/* Discount Rate */}
              <div className="space-y-1">
                <label className="block text-sm">Discount Rate (%)</label>
                <input
                  type="number"
                  className="input w-full"
                  step="0.1"
                  min={0}
                  max={100}
                  value={sorForm.discountRate}
                  onChange={(e) =>
                    handleSorModalFieldChange(
                      'discountRate',
                      Number(e.target.value) || 0
                    )
                  }
                />
              </div>

              {/* Location */}
              <div className="space-y-1">
                <label className="block text-sm">Location</label>
                <input
                  type="text"
                  className="input w-full"
                  value={sorForm.location}
                  onChange={(e) =>
                    setSorForm((f) => ({
                      ...f,
                      location: e.target.value,
                    }))
                  }
                />
              </div>

              {/* Notes */}
              <div className="space-y-1 md:col-span-2">
                <label className="block text-sm">Notes</label>
                <input
                  type="text"
                  className="input w-full"
                  value={sorForm.notes}
                  onChange={(e) =>
                    setSorForm((f) => ({
                      ...f,
                      notes: e.target.value,
                    }))
                  }
                />
              </div>

              {/* Manager Note */}
              <div className="space-y-1 md:col-span-2">
                <label className="block text-sm">Manager Note</label>
                <input
                  type="text"
                  className="input w-full"
                  value={sorForm.manager_note}
                  onChange={(e) =>
                    setSorForm((f) => ({
                      ...f,
                      manager_note: e.target.value,
                    }))
                  }
                />
              </div>

              {/* Rate */}
              <div className="space-y-1">
                <label className="block text-sm">Rate (£)</label>
                <input
                  type="text"
                  className="input w-full bg-muted/50"
                  value={sorForm.rate.toFixed(2)}
                  disabled
                />
              </div>

              {/* Discount */}
              <div className="space-y-1">
                <label className="block text-sm">Discount (£)</label>
                <input
                  type="text"
                  className="input w-full bg-muted/50"
                  value={sorForm.discount.toFixed(2)}
                  disabled
                />
              </div>

              {/* Total */}
              <div className="space-y-1">
                <label className="block text-sm">Total (£)</label>
                <input
                  type="text"
                  className="input w-full bg-muted/50"
                  value={sorForm.total.toFixed(2)}
                  disabled
                />
              </div>

              {/* Trukme */}
              <div className="space-y-1">
                <label className="block text-sm">Trukme (hours)</label>
                <input
                  type="text"
                  className="input w-full bg-muted/50"
                  value={sorForm.trukme}
                  disabled
                />
              </div>

              {/* Description */}
              <div className="space-y-1 md:col-span-2">
                <label className="block text-sm">Description</label>
                <textarea
                  className="input w-full bg-muted/50"
                  rows={2}
                  value={sorForm.description}
                  disabled
                />
              </div>

              {/* Type of Works */}
              <div className="space-y-1">
                <label className="block text-sm">Type of Works</label>
                <input
                  type="text"
                  className="input w-full bg-muted/50"
                  value={sorForm.type_of_works}
                  disabled
                />
              </div>

              {/* Unit */}
              <div className="space-y-1">
                <label className="block text-sm">Unit</label>
                <input
                  type="text"
                  className="input w-full bg-muted/50"
                  value={sorForm.unit}
                  disabled
                />
              </div>

              {/* Lietuviskas Aprasymas */}
              <div className="space-y-1 md:col-span-2">
                <label className="block text-sm">
                  Lietuviskas Aprasymas
                </label>
                <textarea
                  className="input w-full bg-muted/50"
                  rows={2}
                  value={sorForm.liet_aprasymas}
                  disabled
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2 pt-4">
            <Button variant="ghost" onClick={() => setShowSorModal(false)}>
            Cancel
          </Button>
          <Button onClick={handleSorModalConfirm}>Confirm</Button>
        </div>
      </div>
    </Modal>

{/* ─── Amend Code Modal ───────────────────────────────────────── */}
<Modal
isOpen={showAmendModal}
onClose={() => setShowAmendModal(false)}
title="Amend Code"
>
<div className="space-y-4 max-h-[70vh] overflow-y-auto">

  {/* heading with current code + qty */}
  {amendTarget && (
    <p className="text-sm">
      <b>{amendTarget.sor_code}</b>&nbsp;×&nbsp;
      <b>{amendTarget.quantity}</b>&nbsp;to&nbsp;be:
    </p>
  )}

  {/* radio choices */}
  <div className="flex items-center space-x-4">
    <label className="flex items-center space-x-2">
      <input
        type="radio"
        checked={amendForm.mode === 'remove'}
        onChange={() => setAmendForm(f => ({ ...f, mode: 'remove' }))}
      />
      <span>Removed</span>
    </label>

    <label className="flex items-center space-x-2">
      <input
        type="radio"
        checked={amendForm.mode === 'replace'}
        onChange={() => setAmendForm(f => ({ ...f, mode: 'replace' }))}
      />
      <span>Replaced&nbsp;by…</span>
    </label>
  </div>

  {/* replacement fields (identical layout to Add-SOR) */}
  {amendForm.mode === 'replace' && (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-gray-600 pt-4">
      {/* reuse the same handlers as Add SOR */}
      <div className="space-y-1">
        <label className="block text-sm">SOR Code *</label>
        <input
          type="text"
          className="input w-full"
          value={amendForm.replacement.sor_code}
          onChange={e => {
            const raw = e.target.value;
            setAmendForm(f => ({
              ...f,
              replacement: { ...f.replacement, sor_code: raw },
            }));
            if (raw.trim()) handleAmendCodeChange(raw);
          }}
        />
      </div>
      <div className="space-y-1">
        <label className="block text-sm">Quantity *</label>
        <input
          type="number"
          className="input w-full"
          value={amendForm.replacement.quantity || ''}
          onChange={e => {
            // New quantity value from the input:
            const newQty = Number(e.target.value) || 0;
          
            // Base price (from the already-loaded replacement.rate):
            const basePrice = amendForm.replacement.rate || 0;
          
            // Determine existing discount‐rate percentage:
            //   ( If rate is zero, default back to 6.5% )
            const discountRatePercent = basePrice > 0
              ? ((amendForm.replacement.discount || 0) / basePrice) * 100
              : 6.5;
          
            // Compute new discount and total:
            const newDiscount = (basePrice * discountRatePercent) / 100;
            const newTotal = newQty * (basePrice + newDiscount);
          
            // Update amendForm.replacement with quantity, discount, and total
            setAmendForm(f => ({
              ...f,
              replacement: {
                ...f.replacement,
                quantity: newQty,
                discount: newDiscount,
                total: newTotal,
              },
            }));
          }}          
        />
      </div>
      {/* ── ADD “Location” input ── */}
      <div className="space-y-1">
      <label className="block text-sm">Location *</label>
      <input
        type="text"
        className="input w-full"
        value={amendForm.replacement.location}
        onChange={e =>
          setAmendForm(f => ({
            ...f,
            replacement: { ...f.replacement, location: e.target.value },
          }))
        }
      />
    </div>
    

    {[
      ['Rate (£)',       (amendForm.replacement.rate       ?? 0).toFixed(2)],
      ['Discount (£)',   (amendForm.replacement.discount   ?? 0).toFixed(2)],
      ['Total (£)',      (amendForm.replacement.total      ?? 0).toFixed(2)],
      ['Trukmė (h)',     amendForm.replacement.trukme               ],
      ['Description',    amendForm.replacement.description           ],
      ['Type of Works',  amendForm.replacement.type_of_works         ],
      ['Unit',           amendForm.replacement.unit                  ],
      ['Liet. Aprasymas',amendForm.replacement.liet_aprasymas       ],
    ].map(([label, val], i) => (
      <div key={i} className="space-y-1">
        <label className="block text-sm">{label}</label>
        <input
          type="text"
          className="input w-full bg-muted/50"
          value={String(val)}
          disabled
        />
      </div>
    ))}    
<div className="space-y-1">
<label className="block text-sm">Rate (£)</label>
<input
  type="text"
  className="input w-full bg-muted/50"
  value={(amendForm.replacement.rate ?? 0).toFixed(2)}
  disabled
/>
</div>

<div className="space-y-1">
<label className="block text-sm">Discount (£)</label>
<input
  type="text"
  className="input w-full bg-muted/50"
  value={(amendForm.replacement.discount ?? 0).toFixed(2)}
  disabled
/>
</div>

<div className="space-y-1">
<label className="block text-sm">Total (£)</label>
<input
  type="text"
  className="input w-full bg-muted/50"
  value={(amendForm.replacement.total ?? 0).toFixed(2)}
  disabled
/>
</div>

<div className="space-y-1">
<label className="block text-sm">Trukme (hours)</label>
<input
  type="text"
  className="input w-full bg-muted/50"
  value={amendForm.replacement.trukme ?? 0}
  disabled
/>
</div>

<div className="space-y-1 md:col-span-2">
<label className="block text-sm">Description</label>
<textarea
  className="input w-full bg-muted/50"
  rows={2}
  value={amendForm.replacement.description}
  disabled
/>
</div>

<div className="space-y-1">
<label className="block text-sm">Type of Works</label>
<input
  type="text"
  className="input w-full bg-muted/50"
  value={amendForm.replacement.type_of_works}
  disabled
/>
</div>

<div className="space-y-1">
<label className="block text-sm">Unit</label>
<input
  type="text"
  className="input w-full bg-muted/50"
  value={amendForm.replacement.unit}
  disabled
/>
</div>

<div className="space-y-1 md:col-span-2">
<label className="block text-sm">Lietuviskas Aprasymas</label>
<textarea
  className="input w-full bg-muted/50"
  rows={2}
  value={amendForm.replacement.liet_aprasymas}
  disabled
/>
</div>
    </div>
  )}

  {/* reason note */}
  <div className="space-y-1">
    <label className="block text-sm">Note (why removed / replaced)</label>
    <textarea
      rows={3}
      className="input w-full"
      value={amendForm.note}
      onChange={e => setAmendForm(f => ({ ...f, note: e.target.value }))}
    />
  </div>

  {/* footer */}
  <div className="flex justify-end space-x-2 pt-4">
    <Button variant="ghost" onClick={() => setShowAmendModal(false)}>
      Cancel
    </Button>
    <Button
      onClick={async () => {
        if (!amendTarget) return;

        /* 1️⃣  Only “remove” mode immediately omits. Do NOT omit in “replace” mode. */
if (amendForm.mode === 'remove') {
  const oldNotes = amendTarget.notes || '';
  // prepend the user’s “why” to the old notes, in parentheses if oldNotes exists
  const combinedNotes = amendForm.note
    ? `${amendForm.note}${oldNotes ? ` (${oldNotes})` : ''}`
    : oldNotes;

  await supabase
    .from('specification')
    .update({
      code_omitted: 'O',
      total: 0,
      notes: combinedNotes,
    })
    .eq('id', amendTarget.id)
    // also unassign this code from any teams
await supabase
.from('sor_code_assignments')
.delete()
.eq('spec_id', amendTarget.id);

    // 3️⃣ Recalculate job totals now that this line item is zeroed out
const updatedSpecs = specs.map(s =>
  s.id === amendTarget.id
    ? { ...s, code_omitted: 'O', total: 0 }
    : s
);
setSpecs(updatedSpecs);
await recalcAndUpdateJobTotals(updatedSpecs);



}
// in “replace” mode, we do NOT touch the original spec yet. We only insert a pending extra.


if (amendForm.mode === 'replace') {
  const r = amendForm.replacement;
  if (!r.sor_code || r.quantity <= 0) {
    toast.error('Replacement code & qty required');
    return;
  }

  // ① Generate a stable ID for this new “pending extra”
  const submissionId = crypto.randomUUID();

  // ② Insert the new pending extra row with that same ID
  await supabase.from('extra_work_submissions').insert({
    id: submissionId,
    job_id: job!.id,
    sor_code: r.sor_code,
    quantity: r.quantity,
    location: r.location,
    unit: r.unit,
    category: amendTarget.type_of_works,
    // embed the original spec ID so we can cleanly find it later
    original_spec_id: amendTarget.id,               // ⭐ NEW
note: `${amendTarget.sor_code} × ${amendTarget.quantity} ` +
      `to be replaced by ${r.sor_code} as ${amendForm.note}`,
    description: r.description,
    status: 'Pending',
    submitted_at: new Date().toISOString(),
  });

  // ③ Copy every “before” picture from the original spec into extra-work/<submissionId>
  //    so that the new pending-extras show those attachments immediately.
  //
  //    Original “before” folder:
  const originalBeforeFolder = 
    `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${amendTarget.id}/before`;

  //    New extra-work folder for this submission:
  const newExtraFolder = 
    `${jobYear}/${jobMonth}/${job.type}/${job.id}/extra-work/${submissionId}`;

  //    1) List all files in the original “before” folder:
  const { data: beforeFiles } = await supabase.storage
    .from('job-images')
    .list(originalBeforeFolder, { limit: 1000 });

  if (beforeFiles && beforeFiles.length > 0) {
    for (const fileEntry of beforeFiles) {
      const filename = fileEntry.name;
      const srcPath  = `${originalBeforeFolder}/${filename}`;
      const destPath = `${newExtraFolder}/${filename}`;

      //    2) Copy each file under storage
      await supabase.storage
        .from('job-images')
        .copy(srcPath, destPath);

      //    3) Insert a corresponding row into extra_work_attachments
      //       so that the UI will pick these up as “attachments” for this pending extra.
      await supabase.from('extra_work_attachments').insert({
        id: crypto.randomUUID(),
        submission_id: submissionId,
        image_url: destPath,
        uploaded_at: new Date().toISOString(),
      });
    }
  }
}


        /* 3️⃣  local refreshes */
        toast.success('Amend saved');
        setShowAmendModal(false);
        fetchJobData();            // reload specs
        fetchExtraWorks();         // and extras for new pending
      }}
    >
      Confirm
    </Button>
  </div>
</div>
</Modal>


    {/*
      ───────────────────────────────────────────────────
      Delete confirmation modal
      ───────────────────────────────────────────────────
    */}
    <Modal
      isOpen={showDeleteModal}
      onClose={cancelDelete}
      title="Delete Image"
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Are you sure you want to delete this image?
        </p>
        <div className="flex justify-end space-x-2 pt-4">
          <Button variant="ghost" onClick={cancelDelete}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={confirmDelete}>
            Confirm
          </Button>
        </div>
      </div>
    </Modal>

    {/*
      ───────────────────────────────────────────────────
      Upload image modal
      ───────────────────────────────────────────────────
    */}
    <Modal
      isOpen={showImageUploadModal}
      onClose={cancelUpload}
      title="Upload Image"
    >
      <div className="space-y-4">
        <input
          type="file"
          accept="image/*"
          onChange={handleImageSelect}
          className="input w-full"
        />
        <div className="flex justify-end space-x-2 pt-4">
          <Button variant="ghost" onClick={cancelUpload}>
            Cancel
          </Button>
          <Button onClick={confirmUpload} disabled={!selectedImageFile}>
            Upload
          </Button>
        </div>
      </div>
    </Modal>

    {/* Edit Extra Work Modal */}
    {showExtraWorkModal && editingExtraWork && (
      <Modal
        isOpen={showExtraWorkModal}
        onClose={() => {
          setShowExtraWorkModal(false);
          setEditingExtraWork(null);
        }}
        title="Edit Extra Work Submission"
      >
        <div className="space-y-4 max-h-[70vh] overflow-y-auto">
          <p className="text-sm text-muted-foreground">
            Update the fields below. SOR Code, Quantity and Discount Rate are mandatory.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* SOR Code */}
            <div className="space-y-1">
              <label className="block text-sm">SOR Code *</label>
              <input
                type="text"
                className="input w-full"
                value={editingExtraWork.sor_code}
                onChange={e => handleEditExtraWorkSorCodeChange(e.target.value)}
              />
            </div>
            {/* Quantity */}
            <div className="space-y-1">
              <label className="block text-sm">Quantity *</label>
              <input
                type="number"
                step="any"
                className="input w-full"
                value={editingExtraWork.quantity || ''}
                onChange={e => {
                  const raw = e.target.value;
                  // if the field is empty, keep quantity at 0 (but show empty)
                  const qty = raw === '' ? 0 : parseFloat(raw);
                  const rate = editingExtraWork.rate;
                  const dr   = rate > 0
                    ? (editingExtraWork.discount / rate) * 100
                    : 6.5;
                  setEditingExtraWork(prev => prev && ({
                    ...prev,
                    quantity: qty,
                    discount: rate * dr / 100,
                    total:    qty * (rate + (rate * dr / 100)),
                  }));
                }}                
              />
            </div>
                {/* Discount Rate */}
<div className="space-y-1">
<label className="block text-sm">Discount Rate (%)</label>
<input
  type="number"
  className="input w-full"
  step={0.1}
  min={0}
  max={100}
  value={
    editingExtraWork.rate > 0
      ? ((editingExtraWork.discount ?? 0) / editingExtraWork.rate * 100).toFixed(1)
      : '0.0'
  }
  onChange={e => {
    const dr   = parseFloat(e.target.value) || 0;
    const rate = editingExtraWork.rate ?? 0;
    const disc = (rate * dr) / 100;
    setEditingExtraWork(prev =>
      prev && ({
        ...prev,
        discount: disc,
        total:    (prev.quantity ?? 0) * (rate + disc),
      })
    );
  }}
/>
</div>

                {/* Location */}
                <div className="space-y-1">
                  <label className="block text-sm">Location</label>
                  <input
                    type="text"
                    className="input w-full"
                    value={editingExtraWork?.location ?? ''}
                    onChange={e =>
                      setEditingExtraWork(prev =>
                        prev ? { ...prev, location: e.target.value } : null
                      )
                    }
                  />
                </div>

                {/* Notes */}
                <div className="space-y-1 md:col-span-2">
                  <label className="block text-sm">Notes</label>
                  <input
                    type="text"
                    className="input w-full"
                    value={editingExtraWork?.note ?? ''}
                    onChange={e =>
                      setEditingExtraWork(prev =>
                        prev ? { ...prev, note: e.target.value } : null
                      )
                    }
                  />
                </div>

                {/* Read-only fields */}
                {[
                  ['Rate (£)',       (editingExtraWork.rate        ?? 0).toFixed(2)],
                  ['Discount (£)',   (editingExtraWork.discount    ?? 0).toFixed(2)],
                  ['Total (£)',      (editingExtraWork.total       ?? 0).toFixed(2)],
                  ['Trukmė (h)',     editingExtraWork.trukme],
                  ['Description',    editingExtraWork.description],
                  ['Type of Works',  editingExtraWork.type_of_works],
                  ['Unit',           editingExtraWork.unit],
                  ['Liet. Aprašymas',editingExtraWork.liet_aprasymas],
                ].map(([label, val], i) => (
                  <div key={i} className="space-y-1">
                    <label className="block text-sm">{label}</label>
                    <input
                      type="text"
                      className="input w-full bg-muted/50"
                      value={String(val)}
                      disabled
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setShowExtraWorkModal(false);
                    setEditingExtraWork(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    if (editingExtraWork) handleConfirmEditExtraWork(editingExtraWork);
                  }}
                >
                Save
                </Button>
              </div>
            </div>
          </Modal>
        )}
        {showAssignModal && approvingItem && (
          <Modal
            isOpen={showAssignModal}
            onClose={() => setShowAssignModal(false)}
            title="Assign Extra Work"
          >
              <div className="space-y-4">
                <p className="text-sm">
                  Assign <b>{approvingItem.sor_code}</b> to:
                </p>
                {assignedTeams.map(t => (
                  <label key={t} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={chosenTeams.has(t)}
                      onChange={() =>
                        setChosenTeams(prev => {
                          const s = new Set(prev);
                          s.has(t) ? s.delete(t) : s.add(t);
                          return s;
                        })
                      }
                      className="accent-red-500"
                    />
                    <span>{t}</span>
                  </label>
                ))}
                <div className="flex justify-end space-x-2 pt-4">
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await handleApproveExtraWork(approvingItem, []);
                      setShowAssignModal(false);
                    }}
                  >
                    Do Not Assign
                  </Button>
                  <Button
                    onClick={async () => {
                      await handleApproveExtraWork(
                        approvingItem,
                        Array.from(chosenTeams)
                      );
                      setShowAssignModal(false);
                    }}
                    disabled={chosenTeams.size === 0}
                  >
                    Assign
                  </Button>
                </div>
              </div>
              </Modal>
            )}
            {/* ─── Complete-job confirmation modal ───────────────────────── */}
            {showCompleteModal && (
<Modal
isOpen={showCompleteModal}
onClose={() => setShowCompleteModal(false)}
title="Complete Job"
>
<p className="mb-4">Are you sure you want to complete this job?</p>

<div className="flex justify-end space-x-4">
  <Button variant="secondary" onClick={() => setShowCompleteModal(false)}>
    Cancel
  </Button>
  <Button
    variant="primary"
    onClick={handleCompleteJob}
    loading={isCompleting}
  >
    Confirm
  </Button>
</div>
</Modal>
          )} 
                    {/* ─── Resume-job confirmation modal ─────────────────────────── */}
                    {showResumeModal && (
                      <Modal
                        isOpen={showResumeModal}
                        onClose={() => setShowResumeModal(false)}
                        title="Resume Job"
                      >
                        <p className="mb-4">
                          This will put the job back onto the Liveboard and clear the completion date.
                          Continue?
                        </p>
        
                        <div className="flex justify-end space-x-4">
                          <Button
                            variant="secondary"
                            onClick={() => setShowResumeModal(false)}
                            disabled={isResuming}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="primary"
                            onClick={handleResumeJob}
                            loading={isResuming}
                          >
                            Confirm
                          </Button>
                        </div>
                      </Modal>
                    )}
        
                    {/* ─── Remove Approved Extra confirmation modal ───────────────────────── */}
                    {showRemoveApprovedModal && itemToRemove && (
                      <Modal
                        isOpen={showRemoveApprovedModal}
                        onClose={() => {
                          setShowRemoveApprovedModal(false);
                          setItemToRemove(null);
                        }}
                        title="Remove Approved Extra"
                      >
                        <div className="space-y-4">
                          <p className="text-sm text-muted-foreground">
                            Are you sure you want to remove <b>{itemToRemove.sor_code}</b> from Approved Extras?
                          </p>
                          <div className="flex justify-end space-x-2 pt-4">
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setShowRemoveApprovedModal(false);
                                setItemToRemove(null);
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              variant="destructive"
                              onClick={() => handleRemoveApprovedExtraWork(itemToRemove)}
                            >
                              Yes, Remove
                            </Button>
                          </div>
                        </div>
                      </Modal>
                    )}
                  </div>
                </div>
              );
            }
        
            export default JobDetails;
        