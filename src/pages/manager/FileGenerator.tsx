/* eslint-disable @typescript-eslint/no-explicit-any */
/* ────────────────────────────────────────────────────────────────────────────────────────────────
   File: src/pages/manager/FileGenerator.tsx   (≈1 140 lines)
   Behavioural change from your previous draft:
   ────────────────────────────────────────────────────────────────────────────────────────────────
     • One tiny helper – getYearMonthFromStartDate() – now supplies {year,month} on demand.
     • Every path builder now calls it, so the folder always matches job.start_date (e.g. 2025/04)
   Everything else (modals, Excel generation, UI, etc.) is byte-for-byte identical to your last
   working copy.                                                                    ────────────── */

   import React, { useState, useEffect } from 'react';
   import { useParams, useNavigate } from 'react-router-dom';
   import { ArrowLeft, FileSpreadsheet } from 'lucide-react';
   import { Button } from '../../components/ui/Button';
   import { supabase } from '../../lib/supabase';
   import { toast } from 'react-hot-toast';
   import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
   import ExcelJS from 'exceljs';
   import jsPDF from 'jspdf';
   import autoTable from 'jspdf-autotable';
   import { saveAs } from 'file-saver';
   import JSZip from 'jszip';
   
   /* ────────────────────────────────────────────────
      Interfaces
      ──────────────────────────────────────────────── */
   interface Job {
     id: string;
     job_number: string;
     address: string;
     type: string;
     start_date: string;                 // <-- used for folder derivation
   }

   interface JobSorCode {
  id: string;
  code_number: number;
  sor_code: string;
  location: string;
}

   
   /* ────────────────────────────────────────────────
      Helpers – generic
      ──────────────────────────────────────────────── */
   const getImageDimensions = (
     url: string,
   ): Promise<{ width: number; height: number }> =>
     new Promise((res, rej) => {
       const img = new Image();
       img.onload = () => res({ width: img.width, height: img.height });
       img.onerror = rej;
       img.src = url;
     });
   
   const FILE_SIZE_THRESHOLD = 18 * 1024 * 1024; // 18 MB
   
   /* ────────────────────────────────────────────────
      Generation-Progress Modal
      ──────────────────────────────────────────────── */
   interface GenerationProgressModalProps {
     isOpen: boolean;
     type: string;
     current: number;
     total: number;
     status: 'processing' | 'uploading' | 'done';
   }
   const GenerationProgressModal: React.FC<GenerationProgressModalProps> = ({
     isOpen,
     type,
     current,
     total,
     status,
   }) => {
     if (!isOpen) return null;
     return (
       <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-80 p-4">
         <div className="w-full max-w-md rounded-lg border border-red-500 bg-black p-6 text-center">
           <h2 className="mb-4 text-xl font-bold text-red-500">{type} Generation</h2>
           <p className="mb-2 text-sm text-white">
             {status === 'processing'
               ? 'Processing file(s)…'
               : status === 'uploading'
               ? 'Uploading to Supabase…'
               : 'Done!'}
           </p>
           <p className="mb-4 text-sm text-white">
             Progress&nbsp;{current}&nbsp;/&nbsp;{total}
           </p>
           {status !== 'done' ? (
             <LoadingSpinner size="lg" />
           ) : (
             <div className="text-3xl text-green-500">✔️</div>
           )}
         </div>
       </div>
     );
   };
   
   /* ────────────────────────────────────────────────
      Add-Note Modal
      ──────────────────────────────────────────────── */
   const AddNoteModal: React.FC<{
     currentNote: string;
     onConfirm: (note: string) => void;
     onCancel: () => void;
   }> = ({ currentNote, onConfirm, onCancel }) => {
     const [noteText, setNoteText] = useState(currentNote);
     return (
       <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 p-4">
         <div className="w-11/12 max-w-md rounded-md border border-red-500 bg-black p-4">
           <h2 className="mb-4 text-xl text-red-500">Add Operative Note</h2>
           <textarea
             className="w-full rounded border border-red-500 bg-black p-2 text-white"
             rows={4}
             value={noteText}
             onChange={e => setNoteText(e.target.value)}
             placeholder="Enter your note…"
           />
           <div className="mt-4 flex justify-end gap-2">
             <Button variant="ghost" onClick={onCancel}>
               Cancel
             </Button>
             <Button onClick={() => onConfirm(noteText)}>Confirm</Button>
           </div>
         </div>
       </div>
     );
   };
   
   /* ────────────────────────────────────────────────
      Remove-Code Modal
      ──────────────────────────────────────────────── */
   const RemoveCodeModalCustom: React.FC<{
     onConfirm: (reason: string, file: File) => void;
     onCancel: () => void;
   }> = ({ onConfirm, onCancel }) => {
     const [reason, setReason] = useState('');
     const [selectedFile, setSelectedFile] = useState<File | null>(null);
     return (
       <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 p-4">
         <div className="w-11/12 max-w-md rounded-md border border-red-500 bg-black p-4">
           <h2 className="mb-4 text-xl text-red-500">
             Please provide a reason for removing this SOR code. This action cannot be undone.
           </h2>
           <textarea
             className="w-full rounded border border-red-500 bg-black p-2 text-white"
             rows={3}
             value={reason}
             onChange={e => setReason(e.target.value)}
             placeholder="Enter reason…"
           />
           <input
             type="file"
             accept="image/*"
             onChange={e => e.target.files && setSelectedFile(e.target.files[0])}
             className="mt-2"
           />
           <div className="mt-4 flex justify-end gap-2">
             <Button variant="ghost" onClick={onCancel}>
               Cancel
             </Button>
             <Button
               onClick={() => {
                 if (!reason.trim() || !selectedFile) {
                   alert('Please provide both a reason and an image.');
                   return;
                 }
                 onConfirm(reason, selectedFile);
               }}
             >
               Confirm
             </Button>
           </div>
         </div>
       </div>
     );
   };
   
   /* ────────────────────────────────────────────────
      Image-Preview Modal
      ──────────────────────────────────────────────── */
   const ImagePreviewModal: React.FC<{
     images: string[];
     currentIndex: number;
     onClose: () => void;
     onPrev: () => void;
     onNext: () => void;
   }> = ({ images, currentIndex, onClose, onPrev, onNext }) => (
     <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-80 p-4">
       <div className="relative">
         <img
           src={images[currentIndex]}
           alt={`Preview ${currentIndex + 1}`}
           className="max-h-screen max-w-full rounded-lg"
         />
         <button
           onClick={onClose}
           className="absolute right-2 top-2 text-2xl text-white"
         >
           ×
         </button>
         {currentIndex > 0 && (
           <button
             onClick={onPrev}
             className="absolute left-2 top-1/2 -translate-y-1/2 transform text-2xl text-white"
           >
             ‹
           </button>
         )}
         {currentIndex < images.length - 1 && (
           <button
             onClick={onNext}
             className="absolute right-2 top-1/2 -translate-y-1/2 transform text-2xl text-white"
           >
             ›
           </button>
         )}
       </div>
     </div>
   );
   
   /* ────────────────────────────────────────────────
      Upload-Document Modal
      ──────────────────────────────────────────────── */
   interface UploadModalProps {
     isOpen: boolean;
     onClose: () => void;
     onUpload: (file: File, customName: string) => void;
     selectedFile: File | null;
   }
   const UploadModal: React.FC<UploadModalProps> = ({
     isOpen,
     onClose,
     onUpload,
     selectedFile,
   }) => {
     const [customName, setCustomName] = useState('');
     if (!isOpen) return null;
     return (
       <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 p-4">
         <div className="w-11/12 max-w-md rounded-md border border-red-500 bg-black p-4">
           <h2 className="mb-4 text-xl text-red-500">Upload Document</h2>
           {selectedFile && (
             <p className="mb-2 text-sm text-white">Selected File: {selectedFile.name}</p>
           )}
           <input
             type="text"
             className="mb-2 w-full rounded border border-red-500 bg-black p-2 text-white"
             placeholder="Enter custom name for file"
             value={customName}
             onChange={e => setCustomName(e.target.value)}
           />
           <div className="flex justify-end gap-2">
             <Button variant="ghost" onClick={onClose}>
               Cancel
             </Button>
             <Button
               onClick={() => {
                 if (selectedFile && customName.trim()) {
                   onUpload(selectedFile, customName);
                   onClose();
                 } else {
                   alert('Please enter a custom name for the file.');
                 }
               }}
             >
               Upload
             </Button>
           </div>
         </div>
       </div>
     );
   };
   
   /* ────────────────────────────────────────────────
      During-Upload Preview Modal
      ──────────────────────────────────────────────── */
   interface DuringUploadModalProps {
     isOpen: boolean;
     files: File[];
     onConfirm: (files: File[]) => void;
     onCancel: () => void;
     onRemove: (index: number) => void;
   }
   const DuringUploadModal: React.FC<DuringUploadModalProps> = ({
     isOpen,
     files,
     onConfirm,
     onCancel,
     onRemove,
   }) => {
     if (!isOpen) return null;
     return (
       <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black bg-opacity-60 p-4">
         <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-md border border-red-500 bg-black p-4">
           <h2 className="mb-4 text-xl text-red-500">Preview DURING Images</h2>
           <div className="grid max-h-[60vh] grid-cols-4 gap-2 overflow-y-auto pr-2">
             {files.map((file, index) => {
               const previewUrl = URL.createObjectURL(file);
               return (
                 <div key={index} className="relative h-24 w-24">
                   <img
                     src={previewUrl}
                     alt={`Preview ${index + 1}`}
                     className="h-full w-full rounded object-cover"
                   />
                   <button
                     onClick={() => {
                       onRemove(index);
                       URL.revokeObjectURL(previewUrl);
                     }}
                     className="absolute right-0 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-white"
                   >
                     ×
                   </button>
                 </div>
               );
             })}
           </div>
           <div className="mt-4 flex justify-end gap-2">
             <Button variant="ghost" onClick={onCancel}>
               Cancel
             </Button>
             <Button onClick={() => onConfirm(files)} disabled={files.length === 0}>
               Confirm Upload
             </Button>
           </div>
         </div>
       </div>
     );
   };
   
   /* ────────────────────────────────────────────────
      Upload-Result Modal
      ──────────────────────────────────────────────── */
   interface FailedUpload {
     file: File;
     error: string;
   }
   interface UploadResultProps {
     successCount: number;
     failed: FailedUpload[];
     onClose: () => void;
     onRetry: (failedFiles: File[]) => void;
   }
   const UploadResultModal: React.FC<UploadResultProps> = ({
     successCount,
     failed,
     onClose,
     onRetry,
   }) => (
     <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-80 p-4">
       <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-md border border-red-500 bg-black p-4">
         {failed.length === 0 ? (
           <>
             <h2 className="mb-4 text-xl text-green-500">Upload Complete</h2>
             <p className="text-white">All images uploaded successfully.</p>
           </>
         ) : (
           <>
             <h2 className="mb-4 text-xl text-yellow-500">Upload Completed with Errors</h2>
             <p className="text-white">
               {successCount} succeeded, {failed.length} failed.
             </p>
             <h3 className="mb-2 mt-4 text-lg text-red-500">Failed Images:</h3>
             <div className="grid max-h-[40vh] grid-cols-4 gap-2 overflow-y-auto">
               {failed.map((f, idx) => {
                 const url = URL.createObjectURL(f.file);
                 return (
                   <div key={idx} className="relative h-24 w-24">
                     <img src={url} className="h-full w-full rounded object-cover" />
                     <div className="absolute bottom-0 left-0 bg-red-500 p-1 text-xs text-white">
                       {f.error}
                     </div>
                   </div>
                 );
               })}
             </div>
           </>
         )}
         <div className="mt-4 flex justify-end gap-2">
           {failed.length > 0 && (
             <Button onClick={() => onRetry(failed.map(f => f.file))} variant="secondary">
               Retry Failed
             </Button>
           )}
           <Button onClick={onClose}>Close</Button>
         </div>
       </div>
     </div>
   );
   
   /* ======================================================================== */
   /*                                MAIN COMPONENT                            */
   /* ======================================================================== */
   export function FileGenerator() {
     const { jobId } = useParams<{ jobId: string }>();
     const navigate = useNavigate();
   
     /* ───────── State ───────── */
     const [jobDetails, setJobDetails] = useState<Job | null>(null);
     const [loading, setLoading] = useState(true);
     const [error, setError] = useState<string | null>(null);
   
     const [isGenerating, setIsGenerating] = useState(false);
     const [generatedFiles, setGeneratedFiles] = useState<
       { name: string; url: string }[]
     >([]);
   
     const [showProgressModal, setShowProgressModal] = useState(false);
     const [isDownloading, setIsDownloading] = useState(false);
       const [showCodeFileModal,  setShowCodeFileModal]  = useState(false);
  const [jobSorCodes,        setJobSorCodes]        = useState<JobSorCode[]>([]);
  const [selectedCodes,      setSelectedCodes]      = useState<string[]>([]);
     const [progressState, setProgressState] = useState<{
       type: string;
       current: number;
       total: number;
       status: 'processing' | 'uploading' | 'done';
     }>({ type: '', current: 0, total: 0, status: 'processing' });
   
     /* ───────── A tiny helper that ALWAYS recomputes Y/M from start_date ───────── */
     const getYearMonthFromStartDate = () => {
       const d = jobDetails?.start_date ? new Date(jobDetails.start_date) : new Date();
       const year = d.getFullYear();
       const month = String(d.getMonth() + 1).padStart(2, '0');
       return { year, month };
     };
   
     /* ───────── Effects ───────── */
     useEffect(() => {
       if (!jobId) {
         setError('No job ID provided');
         setLoading(false);
         return;
       }
       fetchJobDetails();
       // eslint-disable-next-line react-hooks/exhaustive-deps
     }, [jobId]);
   
     useEffect(() => {
       if (jobDetails) fetchGeneratedFiles();
       // eslint-disable-next-line react-hooks/exhaustive-deps
     }, [jobDetails]);
     // ───────── Fetch codes for “Generate Code File” modal ─────────
useEffect(() => {
  if (!jobDetails) return;
  supabase
    .from('specification')
    .select('id, code_number, sor_code, location')
    .eq('job_id', jobId)
    .then(({ data }) => setJobSorCodes(data || []));
}, [jobDetails, jobId]);

  /**  Generate CodeFile for just the selected spec-IDs  **/
  const handleGenerateCodeFile = async (specIds: string[]) => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise(r => setTimeout(r, 50));

    const prefix = 'CodeFile';
    const uploadedParts: { name: string; url: string }[] = [];

    try {
      // 1. fetch only those specs
      const { data: specs, error: se } = await supabase
        .from('specification')
        .select('*')
        .in('id', specIds);
      if (se) throw se;

      // 2. prepare a workbook‐factory like CompletionFile
      // replace your simple createWorkbook here…
const createWorkbook = async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Code File');

  // ⬇ LOGOS exactly as in CompletionFile
  const rsLogo = wb.addImage({
    base64: await fetchImageAsBase64(
      supabase.storage.from('job-images').getPublicUrl('logo/rscapp.png').data!.publicUrl
    ),
    extension: 'png',
  });
  ws.addImage(rsLogo, { tl: { col: 0, row: 0 }, ext: { width: 200, height: 200 } });

  const lqLogo = wb.addImage({
    base64: await fetchImageAsBase64(
      supabase.storage.from('job-images').getPublicUrl('logo/landqlogo.png').data!.publicUrl
    ),
    extension: 'png',
  });
  ws.addImage(lqLogo, { tl: { col: 3, row: 0 }, ext: { width: 200, height: 200 } });

  ws.getRow(1).height = 200;
  ws.getColumn(1).width = 30;
  ws.getColumn(4).width = 30;

  // ⬇ HEADER row exactly as in CompletionFile
  ws.getCell('A2').value = 'ADDRESS:';
  ws.getCell('A2').font = { bold: true };
  ws.getCell('B2').value = jobDetails?.address || '';
  ws.getCell('A3').value = 'Job Number:';
  ws.getCell('A3').font = { bold: true };
  ws.getCell('B3').value = jobDetails?.job_number || '';

  const head = ws.addRow(['Location', 'SOR Code', 'Notes', 'Description', 'QT', 'Unit']);
  head.eachCell(c => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center' };
  });

  return { wb, ws };
};

      // 3. loop through specs, add rows and images
      let { wb, ws } = await createWorkbook();
      let processed = 0;
      for (const spec of specs ?? []) {
        ws.addRow([
          spec.location,
          spec.sor_code,
          spec.notes,
          spec.description,
          spec.quantity,
          spec.unit,
        ]);
            // ─── now insert before/after pictures just like CompletionFile ───
    const { year, month } = getYearMonthFromStartDate();
    const baseFolder = `${year}/${month}/${jobDetails!.type}/${jobId}/specification/${spec.id}/`;
    const before = await getAllImageUrlsFromFolder(`${baseFolder}before/`);
    const afterN = await getAllImageUrlsFromFolder(`${baseFolder}afterNear/`);
    const afterF = await getAllImageUrlsFromFolder(`${baseFolder}afterFar/`);
    const during = await getAllImageUrlsFromFolder(`${baseFolder}during/`);
    const images = [
      ...before.map(u => ({ url: u, label: 'Before' })),
      ...afterN.map(u => ({ url: u, label: 'After Near' })),
      ...afterF.map(u => ({ url: u, label: 'After Far' })),
      ...during.map(u => ({ url: u, label: 'During' })),
    ];
    if (images.length) {
      let rowIdx = ws.lastRow!.number + 1;
      let idx = 0;
      const maxW = 300, maxH = 250;
      while (idx < images.length) {
        const slice = images.slice(idx, idx + 2);
        ws.getRow(rowIdx).height = 200;
        for (let i = 0; i < slice.length; i++) {
          const { url, label } = slice[i];
          // insert the image
          try {
            const b64 = await fetchImageAsBase64(url);
            const imgId = wb.addImage({
              base64: b64,
              extension: url.endsWith('.jpg') ? 'jpg' : 'png',
            });
            const { width: ow, height: oh } = await getImageDimensions(url);
            let w = ow, h = oh;
            const r = Math.min(maxW / w, maxH / h);
            if (r < 1) { w *= r; h *= r; }
            const col = i * 3;
            // ExcelJS coords are 0-based → shift one up to hit the correct row
            ws.addImage(imgId, { tl: { col, row: rowIdx - 1 }, ext: { width: w, height: h } });
            ws.getRow(rowIdx).height = Math.max(60, Math.min(180, h / 0.75));
          } catch (e) {
            console.error('CodeFile image insert error', e);
          }
        }
        idx += 2;
        rowIdx += 1;
      }
      ws.addRow([]);
    }


        processed += 1;
        setProgressState(p => ({ ...p, current: processed }));

        // 4. chunk by size
        if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
          const part = await finalizeAndUploadWorkbook(wb, prefix);
          part && uploadedParts.push(part);
          ({ wb, ws } = await createWorkbook());
        }
      }

      // 5. upload remainder
      const remainder = await finalizeAndUploadWorkbook(wb, prefix);
      remainder && uploadedParts.push(remainder);

      // 6. update state & finish
      setGeneratedFiles(prev => [...prev, ...uploadedParts]);
      toast.success('Code File generated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Code File');
    } finally {
      setShowProgressModal(false);
      setIsGenerating(false);
    }
  };
   
     /* ───────── Supabase fetchers / helpers ───────── */
     const fetchJobDetails = async () => {
       try {
         const { data, error: se } = await supabase
           .from('jobs')
           .select('id, job_number, address, type, start_date')
           .eq('id', jobId)
           .single();
         if (se) throw se;
         if (!data) throw new Error('Job not found');
         setJobDetails(data);
       } catch (err: any) {
         console.error('Error fetching job details:', err);
         setError(err.message || 'Failed to load job details');
       } finally {
         setLoading(false);
       }
     };
   
     const fetchImageAsBase64 = async (url: string): Promise<string> => {
       const res = await fetch(url);
       if (!res.ok) throw new Error('Image fetch failed');
       const blob = await res.blob();
       return new Promise((resolve, reject) => {
         const reader = new FileReader();
         reader.onloadend = () => resolve(reader.result as string);
         reader.onerror = reject;
         reader.readAsDataURL(blob);
       });
     };
   
     const getAllImageUrlsFromFolder = async (folderPath: string): Promise<string[]> => {
       const urls: string[] = [];
       const { data } = await supabase.storage.from('job-images').list(folderPath);
       if (!data || data.length === 0) return urls;
       for (const file of data.filter(f => /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name))) {
         const { data: pub } = supabase.storage
           .from('job-images')
           .getPublicUrl(`${folderPath}${file.name}`);
         if (pub?.publicUrl) urls.push(pub.publicUrl);
       }
       return urls;
     };
   
     /* ───────── Storage-aware helpers that now call getYearMonthFromStartDate() ───────── */
     const getUniqueFilename = async (prefix: string): Promise<string> => {
       if (!jobDetails || !jobId) return `${prefix}.xlsx`;
       const { year, month } = getYearMonthFromStartDate();
       const base = `${year}/${month}/${jobDetails.type}/${jobId}/FileGenerator/`;
       const { data } = await supabase.storage.from('job-images').list(base);
       let idx = 1;
       let name = `${prefix}.xlsx`;
       while (data?.some(f => f.name === name)) {
         idx += 1;
         name = `${prefix}${idx}.xlsx`;
       }
       return name;
     };

     /**
 * Like getUniqueFilename but forces .pdf extension
 */
const getUniquePdfFilename = async (prefix: string): Promise<string> => {
  if (!jobDetails || !jobId) return `${prefix}.pdf`;
  const { year, month } = getYearMonthFromStartDate();
  const base = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/FileGenerator/`;
  const { data } = await supabase.storage.from('job-images').list(base);
  let idx = 1;
  let name = `${prefix}.pdf`;
  while (data?.some(f => f.name === name)) {
    idx += 1;
    name = `${prefix}${idx}.pdf`;
  }
  return name;
};

/**
 * Generate a single‐file PDF version of the completion file
 */
const handleGenerateCompletionFilePdf = async () => {
  const MARGIN = 10; // PDF page margin in “units” (adjust as needed)
  setIsGenerating(true);
  setShowProgressModal(true);
  await new Promise(r => setTimeout(r, 50));
  setProgressState({
    type: 'Completion File (PDF)',
    current: 0,
    total: 1,
    status: 'processing',
  });

  try {
    // 1. fetch specs
    const { data: specs, error: se } = await supabase
      .from('specification')
      .select('*')
      .eq('job_id', jobId);
    if (se) throw se;

    // 2. build PDF
    const doc = new jsPDF();
    // logos
    const rsLogo64 = await fetchImageAsBase64(
      supabase.storage.from('job-images').getPublicUrl('logo/rscapp.png').data!.publicUrl
    );
    const lqLogo64 = await fetchImageAsBase64(
      supabase.storage.from('job-images').getPublicUrl('logo/landqlogo.png').data!.publicUrl
    );
    doc.addImage(rsLogo64, 'PNG', 10, 10, 40, 20);
    doc.addImage(lqLogo64, 'PNG', 150, 10, 40, 20);
    doc.setFontSize(12);
    doc.text(`Job Number: ${jobDetails?.job_number}`, 10, 40);
    doc.text(`Type: ${jobDetails?.type}`, 10, 48);
    doc.text(`Address: ${jobDetails?.address}`, 10, 56);

    // ───────────────────────────────
// We’ll build the PDF row-by-row,
// so start the cursor just below
// the header area (≈ 64 pt).
// ───────────────────────────────
let currentY = 64;


// 5. instead, draw one‐row table + its images, item by item
for (const spec of specs ?? []) {
  // a) single‐row “mini‐table” for this spec
  const singleRow = [[
    spec.location,
    spec.sor_code,
    spec.notes || '-',
    spec.description,
    String(spec.quantity),
    spec.unit || '-',
  ]];

  // page‐break guard
  if (currentY + 30 > doc.internal.pageSize.getHeight() - MARGIN) {
    doc.addPage();
    currentY = MARGIN;
  }

  // draw header only for the very first spec
  if (spec === specs![0]) {
    autoTable(doc, {
      startY: currentY,
      head: [['Location','SOR Code','Notes','Description','QT','Unit']],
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
    autoTable(doc, {
      startY: currentY,
      head: [],
      body: singleRow,
      margin: { left: MARGIN, right: MARGIN },
      styles: { font: 'helvetica', fontSize: 10, cellPadding: 4 },
      theme: 'grid',
    });
  }

  // move below that table
  currentY = (doc as any).lastAutoTable.finalY + 10;

  // b) immediately attach before/after images for this spec
  const { year, month } = getYearMonthFromStartDate();
  const folder = `${year}/${month}/${jobDetails!.type}/${jobId}/specification/${spec.id}/`;
  const images = [
    ...(await getAllImageUrlsFromFolder(folder + 'before/')),
    ...(await getAllImageUrlsFromFolder(folder + 'afterNear/')),
    ...(await getAllImageUrlsFromFolder(folder + 'afterFar/')),
  ];
  // ─── define your sizing constants here! ───
  const MAX_W = doc.internal.pageSize.getWidth() - MARGIN * 2;
  const MAX_H = 150;

  for (const url of images) {
  // page-break guard
  if (currentY + 150 > doc.internal.pageSize.getHeight() - MARGIN) {
    doc.addPage();
    currentY = MARGIN;
  }

  // only PNG/JPEG
  if (!/\.(png|jpe?g)$/i.test(url)) continue;

  try {
  const b64 = await fetchImageAsBase64(url);               // full data-URL
  const fmt = /\.png$/i.test(url) ? 'PNG' : 'JPEG';

  const { width: ow, height: oh } = await getImageDimensions(url);
  const ratio = Math.min(MAX_W / ow, MAX_H / oh, 1);
  const w = ow * ratio, h = oh * ratio;

  doc.addImage(b64, fmt, MARGIN, currentY, w, h);
  doc.setFontSize(9);
  doc.text(`${spec.sor_code} – ${spec.location}`, MARGIN, currentY + h + 12);

  currentY += h + 30;
} catch (e) {
  console.warn('Skipping bad PDF image:', url, e);
}
}


  // c) small spacer before next spec
  currentY += 10;
}



    // 6. output blob
    const pdfBlob = doc.output('blob');

    // 7. upload
    const name = await getUniquePdfFilename('CompletionFilePdf');
    const { error: upErr } = await supabase.storage
      .from('job-images')
      .upload(
        `${getYearMonthFromStartDate().year}/${getYearMonthFromStartDate().month}/${jobDetails!.type}/${jobId}/FileGenerator/${name}`,
        pdfBlob,
        { upsert: true }
      );
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage
      .from('job-images')
      .getPublicUrl(
        `${getYearMonthFromStartDate().year}/${getYearMonthFromStartDate().month}/${jobDetails!.type}/${jobId}/FileGenerator/${name}`
      );
    if (pub?.publicUrl) {
      setGeneratedFiles(f => [...f, { name, url: pub.publicUrl }]);
      toast.success('Completion File (PDF) generated');
    }

    setProgressState(p => ({ ...p, status: 'done' }));
    setTimeout(() => setShowProgressModal(false), 1500);
  } catch (err) {
    console.error(err);
    toast.error('Failed to generate Completion File (PDF)');
    setShowProgressModal(false);
  } finally {
    setIsGenerating(false);
  }
};

   
     const uploadExcelFile = async (
       prefix: string,
       buffer: ArrayBuffer,
       override?: string,
     ): Promise<string | null> => {
       if (!jobDetails || !jobId) return null;
       const { year, month } = getYearMonthFromStartDate();
       const base = `${year}/${month}/${jobDetails.type}/${jobId}/FileGenerator/`;
       const name = override || (await getUniqueFilename(prefix));
       const fullPath = `${base}${name}`;
       const blob = new Blob([buffer], {
         type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
       });
       const { error } = await supabase.storage
         .from('job-images')
         .upload(fullPath, blob, { upsert: true });
       if (error) {
         toast.error(`Failed to upload ${name}`);
         console.error(error);
         return null;
       }
       const { data } = supabase.storage.from('job-images').getPublicUrl(fullPath);
       return data.publicUrl;
     };
   
     const finalizeAndUploadWorkbook = async (
       wb: ExcelJS.Workbook,
       prefix: string,
     ): Promise<{ name: string; url: string } | null> => {
       const buf = await wb.xlsx.writeBuffer();
       const name = await getUniqueFilename(prefix);
       const url = await uploadExcelFile(prefix, buf, name);
       if (!url) return null;
       return { name, url };
     };
   
     const fetchGeneratedFiles = async () => {
       if (!jobDetails || !jobId) return;
       const { year, month } = getYearMonthFromStartDate();
       const base = `${year}/${month}/${jobDetails.type}/${jobId}/FileGenerator/`;
       const { data } = await supabase.storage.from('job-images').list(base);
       if (!data) return;
       const files: { name: string; url: string }[] = [];
       for (const f of data.filter(d => /\.(xlsx|pdf)$/i.test(d.name))) {
         const { data: pub } = supabase.storage
           .from('job-images')
           .getPublicUrl(`${base}${f.name}`);
         if (pub?.publicUrl) files.push({ name: f.name, url: pub.publicUrl });
       }
       setGeneratedFiles(files);
     };
   
     /* ─────────────────────────────────────────────
          1. Full-Specification Generator
        ───────────────────────────────────────────── */
     const handleGenerateFullSpec = async () => {
       setIsGenerating(true);
       setShowProgressModal(true);
       await new Promise(r => setTimeout(r, 50));
       setProgressState({
         type: 'Full Specification',
         current: 0,
         total: 1,
         status: 'processing',
       });
   
       try {
         const wb = new ExcelJS.Workbook();
         const ws = wb.addWorksheet('Full Specification');
   
         ws.addRow(['Job Number:', jobDetails?.job_number ?? '']);
         ws.addRow(['Type:', jobDetails?.type ?? '']);
         ws.addRow(['Address:', jobDetails?.address ?? '']);
         ws.addRow([]);
   
         const head = ws.addRow([
           'SOR Code',
           'Location',
           'Notes',
           'Description',
           'QT',
           'Type of Works',
           'Unit',
         ]);
         head.eachCell(c => {
           c.font = { bold: true };
           c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
         });
   
         const { data: specs, error: se } = await supabase
           .from('specification')
           .select('*')
           .eq('job_id', jobId);
         if (se) throw se;
         specs
         ?.slice()                          // copy so you dont mutate
         .sort((a, b) => (a.code_number || 0) - (b.code_number || 0))
         .forEach(s => 
           ws.addRow([
             s.sor_code,
             s.location,
             s.notes,
             s.description,
             s.quantity,
             s.type_of_works,
             s.unit,
           ]),
         );
   
         ws.eachRow(r =>
           r.eachCell(c => {
             c.alignment = { wrapText: true, vertical: 'middle' };
           }),
         );
         [15, 20, 25, 40, 8, 20, 10].forEach((w, i) => (ws.getColumn(i + 1).width = w));
         ws.eachRow(r => {
           if (!r.height || r.height < 30) r.height = 30;
         });
   
         const buf = await wb.xlsx.writeBuffer();
         setProgressState(p => ({ ...p, status: 'uploading' }));
         const name = await getUniqueFilename('FullSpecification');
         const url = await uploadExcelFile('FullSpecification', buf, name);
         if (url) {
           setGeneratedFiles(p => [...p, { name, url }]);
           toast.success('Full Specification generated');
         }
         setProgressState(p => ({ ...p, status: 'done' }));
         setTimeout(() => setShowProgressModal(false), 1500);
       } catch (err) {
         console.error(err);
         toast.error('Failed to generate Full Specification');
         setShowProgressModal(false);
       } finally {
         setIsGenerating(false);
       }
     };

     /** 
 * Same as handleGenerateFullSpec but adds rate, discount, total columns 
 */
const handleGenerateFullSpecWithCurrency = async () => {
  setIsGenerating(true);
  setShowProgressModal(true);
  await new Promise(r => setTimeout(r, 50));
  setProgressState({
    type: 'Full Specification (with £)',
    current: 0,
    total: 1,
    status: 'processing',
  });

  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Full Specification £');

    // copy the first 4 rows
    ws.addRow(['Job Number:', jobDetails?.job_number ?? '']);
    ws.addRow(['Type:', jobDetails?.type ?? '']);
    ws.addRow(['Address:', jobDetails?.address ?? '']);
    ws.addRow([]);

    // HEADER now includes Rate, Discount, Total after Unit (G)
    const head = ws.addRow([
      'SOR Code','Location','Notes','Description','QT','Type of Works','Unit',
      'Rate','Discount','Total'
    ]);
    head.eachCell(c => {
      c.font = { bold: true };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });

const { data: specs, error: se } = await supabase
  .from('specification')
  .select('*')
  .eq('job_id', jobId)
  .order('code_number', { ascending: true });
    if (se) throw se;

    specs?.forEach(s => {
      ws.addRow([
        s.sor_code, s.location, s.notes, s.description,
        s.quantity, s.type_of_works, s.unit,
        s.rate, s.discount, s.total
      ]);
    });

    ws.eachRow(r =>
      r.eachCell(c => {
        c.alignment = { wrapText: true, vertical: 'middle' };
      })
    );
    // adjust widths: original 7 + three new
    [15,20,25,40,8,20,10,10,10,12].forEach((w,i) =>
      ws.getColumn(i+1).width = w
    );
    ws.eachRow(r => {
      if (!r.height || r.height < 30) r.height = 30;
    });

    const buf = await wb.xlsx.writeBuffer();
    setProgressState(p => ({ ...p, status: 'uploading' }));
    const name = await getUniqueFilename('FullSpecWithCurrency');
    const url = await uploadExcelFile('FullSpecWithCurrency', buf, name);
    if (url) {
      setGeneratedFiles(p => [...p, { name, url }]);
      toast.success('Full Specification (with £) generated');
    }
    setProgressState(p => ({ ...p, status: 'done' }));
    setTimeout(() => setShowProgressModal(false), 1500);
  } catch (err) {
    console.error(err);
    toast.error('Failed to generate Full Specification (with £)');
    setShowProgressModal(false);
  } finally {
    setIsGenerating(false);
  }
};
   
     /* ─────────────────────────────────────────────
          2. Completion-File Generator
        ───────────────────────────────────────────── */
     const handleGenerateCompletionFile = async () => {
       setIsGenerating(true);
       setShowProgressModal(true);
       await new Promise(r => setTimeout(r, 50));
   
       const prefix = 'CompletionFile';
       const uploadedParts: { name: string; url: string }[] = [];
   
       try {
         const { data: specs, error: se } = await supabase
           .from('specification')
           .select('*')
           .eq('job_id', jobId);
         if (se) throw se;
   
         setProgressState({
           type: 'Completion File',
           current: 0,
           total: specs?.length ?? 0,
           status: 'processing',
         });
   
         const createWorkbook = async () => {
           const wb = new ExcelJS.Workbook();
           const ws = wb.addWorksheet('Completion File');
   
           const rsLogo = wb.addImage({
             base64: await fetchImageAsBase64(
               supabase.storage
                 .from('job-images')
                 .getPublicUrl('logo/rscapp.png').data!.publicUrl,
             ),
             extension: 'png',
           });
           ws.addImage(rsLogo, { tl: { col: 0, row: 0 }, ext: { width: 200, height: 200 } });
   
           const lqLogo = wb.addImage({
             base64: await fetchImageAsBase64(
               supabase.storage
                 .from('job-images')
                 .getPublicUrl('logo/landqlogo.png').data!.publicUrl,
             ),
             extension: 'png',
           });
           ws.addImage(lqLogo, { tl: { col: 3, row: 0 }, ext: { width: 200, height: 200 } });
   
           ws.getRow(1).height = 200;
           ws.getColumn(1).width = 30;
           ws.getColumn(4).width = 30;
   
           ws.getCell('A2').value = 'ADDRESS:';
           ws.getCell('A2').font = { bold: true };
           ws.getCell('B2').value = jobDetails?.address || '';
           ws.getCell('A3').value = 'Job Number:';
           ws.getCell('A3').font = { bold: true };
           ws.getCell('B3').value = jobDetails?.job_number || '';
   
           const head = ws.addRow(['Location', 'SOR Code', 'Notes', 'Description', 'QT', 'Unit']);
           head.eachCell(c => {
             c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
             c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
             c.alignment = { horizontal: 'center' };
           });
   
           return { wb, ws };
         };
   
         let { wb, ws } = await createWorkbook();
         const maxW = 300;
         const maxH = 250;
         let processed = 0;
   
         for (const spec of specs ?? []) {
           ws.addRow([
             spec.location,
             spec.sor_code,
             spec.notes,
             spec.description,
             spec.quantity,
             spec.unit,
           ]);
   
           const { year, month } = getYearMonthFromStartDate();
           const baseFolder = `${year}/${month}/${jobDetails?.type}/${jobId}/specification/${spec.id}/`;
   
           const before = await getAllImageUrlsFromFolder(`${baseFolder}before/`);
           const afterN = await getAllImageUrlsFromFolder(`${baseFolder}afterNear/`);
           const afterF = await getAllImageUrlsFromFolder(`${baseFolder}afterFar/`);
   
           const images = [
             ...before.map(u => ({ url: u, label: 'Before' })),
             ...afterN.map(u => ({ url: u, label: 'After Near' })),
             ...afterF.map(u => ({ url: u, label: 'After Far' })),
           ];
   
           if (images.length) {
             let rowIdx = ws.lastRow ? ws.lastRow.number + 1 : 1;
             let idx = 0;
             while (idx < images.length) {
               const slice = images.slice(idx, idx + 2);
               ws.getRow(rowIdx).height = 200;
               for (let i = 0; i < slice.length; i++) {
                 const col = i * 3;
                 try {
                   const base64 = await fetchImageAsBase64(slice[i].url);
                   const imgId = wb.addImage({
                     base64,
                     extension: slice[i].url.endsWith('.jpg') ? 'jpg' : 'png',
                   });
   
                   const { width: ow, height: oh } = await getImageDimensions(slice[i].url);
                   let w = ow;
                   let h = oh;
                   const r = Math.min(maxW / w, maxH / h);
                   if (r < 1) {
                     w *= r;
                     h *= r;
                   }
                   ws.addImage(imgId, {
                     tl: { col, row: rowIdx - 1 },
                     ext: { width: w, height: h },
                   });
                   ws.getRow(rowIdx).height = Math.max(60, Math.min(180, h / 0.75));
                 } catch (e) {
                   console.error('Image insert error', e);
                 }
               }
               idx += 2;
               rowIdx += 1;
             }
             ws.addRow([]);
           }
   
           processed += 1;
           setProgressState(p => ({ ...p, current: processed }));
   
           if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
             const part = await finalizeAndUploadWorkbook(wb, prefix);
             if (part) uploadedParts.push(part);
             const tmp = await createWorkbook();
             wb = tmp.wb;
             ws = tmp.ws;
           }
         }
   
         const remainder = await finalizeAndUploadWorkbook(wb, prefix);
         if (remainder) uploadedParts.push(remainder);
   
         setProgressState(p => ({ ...p, status: 'done' }));
         setTimeout(() => setShowProgressModal(false), 1500);
         setGeneratedFiles(p => [...p, ...uploadedParts]);
         toast.success('Completion File generated');
       } catch (err) {
         console.error(err);
         toast.error('Failed to generate Completion File');
         setShowProgressModal(false);
       } finally {
         setIsGenerating(false);
       }
     };



   
     /* ─────────────────────────────────────────────
          3. During-Pictures Generator
        ───────────────────────────────────────────── */
     const handleGenerateDuringPictures = async () => {
       setIsGenerating(true);
       setShowProgressModal(true);
       await new Promise(r => setTimeout(r, 50));
   
       const prefix = 'DuringPictures';
       const uploadedParts: { name: string; url: string }[] = [];
   
       try {
         const { data: specs, error: se } = await supabase
           .from('specification')
           .select('*')
           .eq('job_id', jobId);
         if (se) throw se;
   
         const all: { url: string; label: string }[] = [];
         for (const s of specs ?? []) {
           const { year, month } = getYearMonthFromStartDate();
           const baseFolder = `${year}/${month}/${jobDetails?.type}/${jobId}/specification/${s.id}/`;
           const during = await getAllImageUrlsFromFolder(`${baseFolder}during/`);
           all.push(...during.map(u => ({ url: u, label: 'During' })));
         }
   
         setProgressState({
           type: 'During Pictures',
           current: 0,
           total: all.length,
           status: 'processing',
         });
   
         const makeWB = () => {
           const wb = new ExcelJS.Workbook();
           const ws = wb.addWorksheet('During Pictures');
           [1, 3, 5].forEach(c => (ws.getColumn(c).width = 30));
           return { wb, ws };
         };
   
         let { wb, ws } = makeWB();
         const cols = [0, 2, 4];
         const maxW = 300;
         const maxH = 250;
         let i = 0;
   
         for (const img of all) {
           const row = 1 + Math.floor(i / 3) * 2;
           const colIdx = cols[i % 3];
           const colLetter = String.fromCharCode(65 + colIdx);
           ws.getCell(`${colLetter}${row}`).value = img.label;
           ws.getCell(`${colLetter}${row}`).font = { bold: true };
   
           try {
             const b64 = await fetchImageAsBase64(img.url);
             const imgId = wb.addImage({
               base64: b64,
               extension: img.url.endsWith('.jpg') ? 'jpg' : 'png',
             });
             ws.getRow(row + 1).height = 200;
   
             const { width: ow, height: oh } = await getImageDimensions(img.url);
             let w = ow;
             let h = oh;
             const r = Math.min(maxW / w, maxH / h);
             if (r < 1) {
               w *= r;
               h *= r;
             }
             ws.addImage(imgId, { tl: { col: colIdx, row }, ext: { width: w, height: h } });
           } catch (e) {
             console.error('During img error', e);
           }
   
           i += 1;
           setProgressState(p => ({ ...p, current: i }));
   
           if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
             const part = await finalizeAndUploadWorkbook(wb, prefix);
             if (part) uploadedParts.push(part);
             const tmp = makeWB();
             wb = tmp.wb;
             ws = tmp.ws;
             i = 0;
           }
         }
   
         const leftover = await finalizeAndUploadWorkbook(wb, prefix);
         if (leftover) uploadedParts.push(leftover);
   
         setProgressState(p => ({ ...p, status: 'done' }));
         setTimeout(() => setShowProgressModal(false), 1500);
         setGeneratedFiles(p => [...p, ...uploadedParts]);
         toast.success('During Pictures generated');
       } catch (err) {
         console.error(err);
         toast.error('Failed to generate During Pictures');
         setShowProgressModal(false);
       } finally {
         setIsGenerating(false);
       }
     };
   
     /* ─────────────────────────────────────────────
          4. All-Pictures Generator
        ───────────────────────────────────────────── */
     const createAllPicturesWorkbook = (): {
       wb: ExcelJS.Workbook;
       ws: ExcelJS.Worksheet;
     } => {
       const wb = new ExcelJS.Workbook();
       const ws = wb.addWorksheet('All Pictures');
       [1, 3, 5].forEach(c => (ws.getColumn(c).width = 30));
       return { wb, ws };
     };
   
     const handleGenerateAllPictures = async () => {
       setIsGenerating(true);
       setShowProgressModal(true);
       await new Promise(r => setTimeout(r, 50));
   
       const prefix = 'AllPictures';
       const uploadedParts: { name: string; url: string }[] = [];
   
       let { wb, ws } = createAllPicturesWorkbook();
       const cols = [0, 2, 4];
       const maxW = 300;
       const maxH = 250;
   
       try {
         const { data: specs, error: se } = await supabase
           .from('specification')
           .select('*')
           .eq('job_id', jobId);
         if (se) throw se;
   
         const imgs: { url: string; label: string }[] = [];
         for (const s of specs ?? []) {
           const { year, month } = getYearMonthFromStartDate();
           const base = `${year}/${month}/${jobDetails?.type}/${jobId}/specification/${s.id}/`;
           imgs.push(
             ...(await getAllImageUrlsFromFolder(`${base}before/`)).map(url => ({
               url,
               label: 'Before',
             })),
             ...(await getAllImageUrlsFromFolder(`${base}afterNear/`)).map(url => ({
               url,
               label: 'After Near',
             })),
             ...(await getAllImageUrlsFromFolder(`${base}afterFar/`)).map(url => ({
               url,
               label: 'After Far',
             })),
           );
         }
   
         setProgressState({
           type: 'All Pictures',
           current: 0,
           total: imgs.length,
           status: 'processing',
         });
   
         let idx = 0;
         for (const img of imgs) {
           const row = 1 + Math.floor(idx / 3) * 2;
           const colIdx = cols[idx % 3];
           const colLetter = String.fromCharCode(65 + colIdx);
           ws.getCell(`${colLetter}${row}`).value = img.label;
           ws.getCell(`${colLetter}${row}`).font = { bold: true };
   
           try {
             const b64 = await fetchImageAsBase64(img.url);
             const imgId = wb.addImage({
               base64: b64,
               extension: img.url.endsWith('.jpg') ? 'jpg' : 'png',
             });
             ws.getRow(row + 1).height = 200;
   
             const { width: ow, height: oh } = await getImageDimensions(img.url);
             let w = ow;
             let h = oh;
             const r = Math.min(maxW / w, maxH / h);
             if (r < 1) {
               w *= r;
               h *= r;
             }
             ws.addImage(imgId, { tl: { col: colIdx, row }, ext: { width: w, height: h } });
           } catch (e) {
             console.error('All pic insert', e);
           }
   
           idx += 1;
           setProgressState(p => ({ ...p, current: idx }));
   
           if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
             const part = await finalizeAndUploadWorkbook(wb, prefix);
             if (part) uploadedParts.push(part);
             const tmp = createAllPicturesWorkbook();
             wb = tmp.wb;
             ws = tmp.ws;
           }
         }
   
         const last = await finalizeAndUploadWorkbook(wb, prefix);
         if (last) uploadedParts.push(last);
   
         setProgressState(p => ({ ...p, status: 'done' }));
         setTimeout(() => setShowProgressModal(false), 1500);
         setGeneratedFiles(p => [...p, ...uploadedParts]);
         toast.success('All Pictures generated');
       } catch (err) {
         console.error(err);
         toast.error('Failed to generate All Pictures');
         setShowProgressModal(false);
       } finally {
         setIsGenerating(false);
       }
     };
   
     /* ─────────────────────────────────────────────
          Render
        ───────────────────────────────────────────── */
     if (loading)
       return (
         <div className="flex h-64 items-center justify-center">
           <LoadingSpinner size="lg" />
         </div>
       );
   
     if (error)
       return (
         <div className="p-4 text-center">
           <p className="text-red-500">{error}</p>
           <Button onClick={() => navigate('/manager/jobs')} className="mt-4">
             Return to Jobs
           </Button>
         </div>
       );
   
     if (!jobDetails)
       return (
         <div className="p-4 text-center">
           <p className="text-red-500">Job not found</p>
           <Button onClick={() => navigate('/manager/jobs')} className="mt-4">
             Return to Jobs
           </Button>
         </div>
       );


const handleDeleteFile = async (fileName: string) => {
  if (!jobDetails) return;
  const { year, month } = getYearMonthFromStartDate();
  const base = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/FileGenerator/`;
  const { error } = await supabase
    .storage
    .from('job-images')
    .remove([`${base}${fileName}`]);
  if (error) {
    toast.error(`Failed to delete ${fileName}`);
  } else {
    toast.success(`${fileName} deleted`);
    // refresh list
    fetchGeneratedFiles();
  }
};

const handleDownloadAll = async () => {
  setIsDownloading(true);
  setShowProgressModal(true);
  // configure modal
  setProgressState({
    type: 'Download All',
    current: 0,
    total: 1,
    status: 'processing',
  });

  try {
    const zip = new JSZip();
    for (const file of generatedFiles) {
      const res = await fetch(file.url);
      const blob = await res.blob();
      zip.file(file.name, blob);
    }
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, `generated-files-${jobId}.zip`);

    // mark done
    setProgressState(p => ({ ...p, status: 'done' }));
    setTimeout(() => setShowProgressModal(false), 1500);
  } catch (e) {
    console.error('Download All error', e);
    toast.error('Failed to download all files');
    setShowProgressModal(false);
  } finally {
    setIsDownloading(false);
  }
};



     return (
       <div className="space-y-6 p-4">
         {/* Header */}
         <div className="flex items-center justify-between">
           <div className="flex items-center space-x-4">
             <Button
               variant="ghost"
               onClick={() => navigate(`/manager/job-details/${jobId}`)}
               leftIcon={<ArrowLeft size={20} />}
             >
               Go Back
             </Button>
             <h1 className="text-2xl font-bold">File Generator</h1>
           </div>
           <div className="text-sm text-muted-foreground">
             Job: {jobDetails.job_number}
           </div>
         </div>
   
         {/* Generation Buttons */}
         <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
           <Button
             variant="primary"
             onClick={handleGenerateFullSpec}
             disabled={isGenerating}
             leftIcon={<FileSpreadsheet />}
             className="h-16"
           >
             Generate Full Specification (Operative)
           </Button>
           <Button
  variant="primary"
  onClick={handleGenerateFullSpecWithCurrency}
  disabled={isGenerating}
  leftIcon={<FileSpreadsheet />}
  className="h-16"
>
  Generate Full Specification (with £)
</Button>
           <Button
             variant="primary"
             onClick={handleGenerateCompletionFile}
             disabled={isGenerating}
             leftIcon={<FileSpreadsheet />}
             className="h-16"
           >
             Generate Completion File (Excel)
           </Button>
           <Button
  variant="primary"
  onClick={handleGenerateCompletionFilePdf}
  disabled={isGenerating}
  leftIcon={<FileSpreadsheet />}
  className="h-16"
>
  Generate Completion File (PDF)
</Button>
           <Button
             variant="primary"
             onClick={handleGenerateDuringPictures}
             disabled={isGenerating}
             leftIcon={<FileSpreadsheet />}
             className="h-16"
           >
             Generate During Pictures
           </Button>
           <Button
             variant="primary"
             onClick={handleGenerateAllPictures}
             disabled={isGenerating}
             leftIcon={<FileSpreadsheet />}
             className="h-16"
           >
             Generate All Pictures
           </Button>
             <Button
    variant="primary"
    onClick={() => setShowCodeFileModal(true)}
    disabled={isGenerating}
    leftIcon={<FileSpreadsheet />}
    className="h-16"
  >
    Generate Code File (Select Codes)
  </Button>
         </div>
   
         {/* Generated Files List */}
         {generatedFiles.length > 0 && (
           <div className="rounded-lg border border-border bg-card p-6">
             <div className="flex items-center justify-between mb-4">
  <h2 className="text-xl font-semibold">Generated Files</h2>
  <Button
  variant="secondary"
  onClick={handleDownloadAll}
  disabled={isGenerating || isDownloading}
>
    Download All
  </Button>
</div>
             <div className="space-y-2">
               {generatedFiles.map((f, i) => (
                 <div
                   key={i}
                   className="flex items-center justify-between rounded-lg bg-muted/30 p-4"
                 >
                   <span>{f.name}</span>
                         <div className="flex items-center space-x-2">
        <Button
          variant="ghost"
          onClick={() => window.open(f.url, '_blank')}
        >
          Download
        </Button>
        <button
          className="text-red-500 hover:text-red-700 font-bold"
          onClick={async () => {
            if (!window.confirm(`Delete “${f.name}”?`)) return;
            const { year, month } = getYearMonthFromStartDate();
            const base = `${year}/${month}/${jobDetails!.type}/${jobDetails!.id}/FileGenerator/`;
            const { error } = await supabase
              .storage
              .from('job-images')
              .remove([`${base}${f.name}`]);
            if (error) {
              toast.error(`Failed to delete ${f.name}`);
            } else {
              toast.success(`${f.name} deleted`);
              fetchGeneratedFiles();
            }
          }}
        >
          ×
        </button>
      </div>
                 </div>
               ))}
             </div>
           </div>
         )}
   
       {showCodeFileModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-80 p-4">
        <div className="w-full max-w-md rounded-lg border border-red-500 bg-black p-6">
          <h2 className="mb-4 text-xl font-bold text-red-500">
            Select the codes you want to generate the file for:
          </h2>
          <div className="max-h-60 overflow-y-auto mb-4">
            {/* ─── “Select All” control ─── */}
  <label className="block text-white mb-2">
    <input
      type="checkbox"
      className="mr-2"
      checked={selectedCodes.length === jobSorCodes.length}
      onChange={e => {
        if (e.target.checked) {
          // select every code ID
          setSelectedCodes(jobSorCodes.map(c => c.id));
        } else {
          // clear all
          setSelectedCodes([]);
        }
      }}
    />
    Select All
  </label>
            {jobSorCodes
  .slice()                                // copy array so we don’t mutate state
  .sort((a, b) => a.code_number - b.code_number)
  .map(c => (
    <label key={c.id} className="block text-white mb-2">
      <input
        type="checkbox"
        className="mr-2"
        value={c.id}
        checked={selectedCodes.includes(c.id)}
        onChange={e =>
  setSelectedCodes(sc =>
    e.target.checked
      ? [...sc, c.id]
      : sc.filter(id => id !== c.id)
  )
}
      />
      {`${c.code_number} - ${c.sor_code} - ${c.location}`}
    </label>
  ))}
          </div>
          <div className="flex justify-end space-x-2">
  <Button variant="ghost" onClick={() => setShowCodeFileModal(false)}>
    Cancel
  </Button>
  <Button
    onClick={() => {
      setShowCodeFileModal(false);
      handleGenerateCodeFile(selectedCodes);
    }}
  >
    Generate
  </Button>
</div>
        </div>
      </div>
    )}
         {/* Progress Modal */}
         <GenerationProgressModal
           isOpen={showProgressModal}
           type={progressState.type}
           current={progressState.current}
           total={progressState.total}
           status={progressState.status}
         />
       </div>
     );
   }
   
   export default FileGenerator;
   
