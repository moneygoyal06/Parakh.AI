import { useState, useRef, useEffect } from "react";
import { useNavigate, Link } from "react-router";
import {
  Boxes,
  Upload,
  FolderUp,
  Camera,
  CheckCircle,
  AlertCircle,
  X,
  Loader2,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Sparkles,
  FileText,
  Shield,
  Search,
  Scan,
  RotateCw,
  Eye,
  Info,
  Check,
  RefreshCw,
} from "lucide-react";
import { supplyApi } from "../../services/api/supply";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

const CATEGORIES = [
  "Packaged Food",
  "Biscuits & Bakery",
  "Edible Oil & Ghee",
  "Packaged Salt & Spices",
  "Beverages & Drinks",
  "Personal Care & Cosmetics",
  "Household & Detergents",
  "Textiles & Garments",
  "Other Packaged Commodities",
];

const LOCATIONS = [
  "State Central Warehouse, Delhi NCR",
  "North Regional Logistics Hub",
  "South Delhi Distribution Depot",
  "Noida Sector 62 Wholesale Yard",
  "Gurugram Commercial Freight Terminal",
  "Faridabad Industrial Cluster Depot",
];

const PROCESSING_STAGES = [
  { key: "prep", label: "Image Preprocessing", match: ["preprocessing", "prep"] },
  { key: "label", label: "Label & Face Detection", match: ["label", "detection", "face"] },
  { key: "ocr", label: "OCR & Text Extraction", match: ["ocr", "extraction"] },
  { key: "decl", label: "Declaration Identification", match: ["declaration", "ident"] },
  { key: "rules", label: "Legal Metrology Rule Engine", match: ["legal", "rule", "validation"] },
  { key: "violation", label: "Violation & Anomaly Detection", match: ["violation", "detect"] },
  { key: "risk", label: "Transparent Risk Scoring", match: ["risk", "calculation"] },
  { key: "rank", label: "Consignment Priority Ranking", match: ["priority", "ranking", "complete"] },
];

interface LocalImageItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  size: number;
}

export default function SupplyInspectionWorkspace() {
  const navigate = useNavigate();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [supplyId, setSupplyId] = useState<string | null>(null);

  // File & Folder Input Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Live Camera Refs & States
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isShutterFlash, setIsShutterFlash] = useState(false);
  const [sessionSnappedCount, setSessionSnappedCount] = useState(0);

  // Drag state
  const [isDragging, setIsDragging] = useState(false);

  // Consignment Form State
  const [form, setForm] = useState({
    supplier: "Hindustan Logistics & Distribution Ltd.",
    category: "Packaged Food",
    location: "State Central Warehouse, Delhi NCR",
    inspectorId: 101,
    inspectorName: "Insp. Rajesh Sharma",
    notes: "Consignment of packaged FMCG retail goods received from regional depot.",
  });

  // Uploaded Files State
  const [images, setImages] = useState<LocalImageItem[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Screening Progress State
  const [progressStats, setProgressStats] = useState({
    total: 0,
    processed: 0,
    failed: 0,
    status: "PROCESSING",
    currentStage: "Image Preprocessing",
  });
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetryFailed = async () => {
    if (!supplyId) return;
    setIsRetrying(true);
    try {
      const res = await supplyApi.retryFailed(supplyId);
      setProgressStats((prev) => ({
        ...prev,
        processed: res.processed,
        failed: res.failed,
        status: res.status,
      }));
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to retry failed items.");
    } finally {
      setIsRetrying(false);
    }
  };

  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // Step 0 -> Step 1: Create Consignment Record
  const handleCreateConsignment = async () => {
    setErrorMsg(null);
    setIsCreating(true);
    try {
      const res = await supplyApi.create({
        supplier: form.supplier,
        category: form.category,
        location: form.location,
        inspector_id: form.inspectorId,
        inspectorName: form.inspectorName,
        notes: form.notes,
      });
      setSupplyId(res.supply_inspection_id);
      setStep(1);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create consignment record.");
    } finally {
      setIsCreating(false);
    }
  };

  // Add Files / Folder items to Queue
  const processFilesList = (selectedFiles: File[]) => {
    if (!selectedFiles || selectedFiles.length === 0) return;
    setErrorMsg(null);

    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    const newItems: LocalImageItem[] = [];

    const availableSlots = 200 - images.length;
    if (availableSlots <= 0) {
      setErrorMsg("Maximum limit of 200 images per consignment reached.");
      return;
    }

    const filtered = selectedFiles.filter(
      (f) => allowedTypes.includes(f.type) || /\.(jpg|jpeg|png|webp)$/i.test(f.name)
    );

    if (filtered.length === 0) {
      setErrorMsg("No supported images found. Please provide JPG, JPEG, PNG, or WebP files.");
      return;
    }

    const filesToProcess = filtered.slice(0, availableSlots);
    for (const f of filesToProcess) {
      newItems.push({
        id: `${f.name}_${Date.now()}_${Math.random()}`,
        file: f,
        previewUrl: URL.createObjectURL(f),
        name: f.name,
        size: f.size,
      });
    }

    if (filtered.length > availableSlots) {
      setErrorMsg(`Added ${availableSlots} images. (Maximum limit of 200 images per consignment reached).`);
    }

    setImages((prev) => [...prev, ...newItems]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (folderInputRef.current) folderInputRef.current.value = "";
  };

  const handleFilesSelected = (selectedFiles: FileList | null) => {
    if (!selectedFiles) return;
    processFilesList(Array.from(selectedFiles));
  };

  // Recursive directory reader for dragged folders
  const scanEntry = async (entry: any): Promise<File[]> => {
    if (entry.isFile) {
      return new Promise<File[]>((resolve) => {
        entry.file(
          (f: File) => resolve([f]),
          () => resolve([])
        );
      });
    }
    if (entry.isDirectory) {
      const reader = entry.createReader();
      const readAllEntries = async (): Promise<any[]> => {
        let all: any[] = [];
        let done = false;
        while (!done) {
          const batch = await new Promise<any[]>((resolve) => {
            reader.readEntries(
              (results: any[]) => resolve(results),
              () => resolve([])
            );
          });
          if (!batch || batch.length === 0) {
            done = true;
          } else {
            all = all.concat(batch);
          }
        }
        return all;
      };
      const entries = await readAllEntries();
      const results = await Promise.all(entries.map((e) => scanEntry(e)));
      return results.flat();
    }
    return [];
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const items = e.dataTransfer.items;
    if (items && items.length > 0 && typeof (items[0] as any).webkitGetAsEntry === "function") {
      const promises: Promise<File[]>[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file") {
          const entry = (item as any).webkitGetAsEntry();
          if (entry) {
            promises.push(scanEntry(entry));
          }
        }
      }
      const fileLists = await Promise.all(promises);
      const flattened = fileLists.flat();
      if (flattened.length > 0) {
        processFilesList(flattened);
        return;
      }
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFilesList(Array.from(e.dataTransfer.files));
    }
  };

  // Live Camera Methods
  const attachStreamToVideo = (stream: MediaStream) => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  };

  const startCamera = async (facing: "environment" | "user" = cameraFacing) => {
    stopCamera();
    setIsCameraOpen(true);
    setCameraLoading(true);
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Live camera is not supported in this browser environment.");
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facing,
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      attachStreamToVideo(stream);
    } catch (err: any) {
      setCameraError(
        err.message || "Failed to access camera. Please allow camera permissions in your browser."
      );
    } finally {
      setCameraLoading(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const closeCameraModal = () => {
    stopCamera();
    setIsCameraOpen(false);
  };

  const toggleCameraFacing = async () => {
    const next = cameraFacing === "environment" ? "user" : "environment";
    setCameraFacing(next);
    await startCamera(next);
  };

  const handleCaptureLivePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (video.videoWidth === 0 && video.readyState < 2) {
      setErrorMsg("Camera feed is still initializing. Please wait a moment.");
      return;
    }

    if (images.length >= 200) {
      setErrorMsg("Maximum limit of 200 images per consignment reached.");
      closeCameraModal();
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Trigger visual shutter flash
    setIsShutterFlash(true);
    setTimeout(() => setIsShutterFlash(false), 140);

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setErrorMsg("Failed to capture photo from video feed.");
          return;
        }

        const count = images.length + 1;
        const filename = `supply_live_item_${count < 10 ? "0" + count : count}_${Date.now()}.jpg`;
        const file = new File([blob], filename, { type: "image/jpeg" });
        const previewUrl = URL.createObjectURL(file);

        setImages((prev) => [
          ...prev,
          {
            id: `${file.name}_${Date.now()}_${Math.random()}`,
            file,
            previewUrl,
            name: filename,
            size: file.size,
          },
        ]);
        setSessionSnappedCount((prev) => prev + 1);
      },
      "image/jpeg",
      0.95
    );
  };

  // Stop camera on unmount or step change
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (step !== 1) {
      stopCamera();
      setIsCameraOpen(false);
    }
  }, [step]);

  const handleRemoveImage = (idToRemove: string) => {
    setImages((prev) => {
      const filtered = prev.filter((item) => item.id !== idToRemove);
      return filtered;
    });
  };

  // Step 1 -> Step 2: Upload batch & Trigger Screening
  const handleStartAnalysis = async () => {
    if (!supplyId) {
      setErrorMsg("Supply Consignment ID missing. Please recreate consignment.");
      return;
    }
    if (images.length === 0) {
      setErrorMsg("Please upload at least one product image to proceed.");
      return;
    }

    setErrorMsg(null);
    setIsUploading(true);
    setStep(2);

    try {
      // 1. Upload all files
      const rawFiles = images.map((i) => i.file);
      await supplyApi.uploadImages(supplyId, rawFiles);

      // 2. Trigger batch screening
      setIsUploading(false);
      setIsAnalyzing(true);
      const initStatus = await supplyApi.analyze(supplyId);
      setProgressStats({
        total: images.length,
        processed: initStatus.processed,
        failed: initStatus.failed,
        status: "PROCESSING",
        currentStage: "Image Preprocessing",
      });
    } catch (err: any) {
      setIsUploading(false);
      setIsAnalyzing(false);
      setErrorMsg(err.message || "Failed to start supply analysis.");
    }
  };

  // Polling loop when in Step 2 (Analyzing)
  useEffect(() => {
    if (step !== 2 || !supplyId || !isAnalyzing) return;

    let isMounted = true;
    const interval = setInterval(async () => {
      try {
        const s = await supplyApi.getStatus(supplyId);
        if (!isMounted) return;

        setProgressStats({
          total: s.total,
          processed: s.processed,
          failed: s.failed,
          status: s.status,
          currentStage: s.current_stage || "Screening Consignment",
        });

        if (s.status === "COMPLETED") {
          clearInterval(interval);
          // Wait 800ms for smooth completion animation then navigate to dashboard
          setTimeout(() => {
            navigate(`/app/supply-inspection/${supplyId}`);
          }, 800);
        }
      } catch (err) {
        console.error("Status polling failed:", err);
      }
    }, 750);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [step, supplyId, isAnalyzing, navigate]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [images]);

  const isCompleted = progressStats.status === "COMPLETED";
  const currentStageLower = (progressStats.currentStage || "").toLowerCase();
  const currentStageIndex = PROCESSING_STAGES.findIndex((s) =>
    s.match.some((m) => currentStageLower.includes(m))
  );
  const activeStageIndex = isCompleted
    ? PROCESSING_STAGES.length
    : currentStageIndex !== -1
    ? currentStageIndex
    : 0;

  const doneCount = progressStats.processed + progressStats.failed;
  const computedPercent =
    progressStats.total > 0 ? Math.round((doneCount / progressStats.total) * 100) : 0;
  const progressPercent = isCompleted
    ? 100
    : progressStats.total > 0
    ? Math.min(
        98,
        Math.max(
          activeStageIndex > 0 ? (activeStageIndex + 1) * 10 : 10,
          computedPercent
        )
      )
    : 10;

  return (
    <div className="p-6 md:p-8 space-y-8" style={{ background: BG, minHeight: "100%" }}>
      {/* Header Breadcrumb & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 uppercase tracking-wider mb-1">
            <Boxes size={15} />
            <span>Consignment Screening Operations</span>
          </div>
          <h1 className="text-2xl font-bold" style={{ color: N }}>
            Supply Inspection Workspace
          </h1>
          <p className="text-sm mt-0.5" style={{ color: TXT2 }}>
            Screen an entire consignment and identify products requiring immediate attention.
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm">
          {[
            { num: 1, label: "Consignment Info" },
            { num: 2, label: "Batch Images" },
            { num: 3, label: "AI Screening" },
          ].map((s, idx) => (
            <div key={s.num} className="flex items-center gap-2">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  step >= idx ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-400"
                }`}
              >
                {step > idx ? <CheckCircle size={14} /> : s.num}
              </div>
              <span
                className={`text-xs font-medium hidden sm:inline ${
                  step === idx ? "text-slate-900 font-bold" : "text-slate-500"
                }`}
              >
                {s.label}
              </span>
              {idx < 2 && <div className="w-4 h-px bg-slate-200 mx-1" />}
            </div>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-3 p-4 rounded-xl text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200 shadow-sm">
          <AlertCircle size={17} className="text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="ml-auto text-rose-500 hover:text-rose-800">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── STEP 0: CONSIGNMENT INFORMATION ─────────────────────────────────── */}
      {step === 0 && (
        <div className="solid-card rounded-2xl p-6 md:p-8 space-y-6 max-w-4xl bg-white border border-slate-200 shadow-sm">
          <div className="border-b pb-4 border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Step 01 — Create Supply Inspection</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Provide consignment details for compliance tracking and official audit log.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-sky-700 px-2.5 py-1 rounded bg-sky-50 border border-sky-200">
              Auto-Assigned ID
            </span>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Consignment / Supply ID <span className="text-red-500">*</span>
              </label>
              <div className="solid-input-readonly w-full px-3.5 py-2.5 rounded-lg text-sm font-mono text-slate-600">
                SUP-2026-XXXXXX (Assigned on creation)
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">Inspection Date</label>
              <input
                type="text"
                readOnly
                value={todayStr}
                className="solid-input-readonly w-full px-3.5 py-2.5 rounded-lg text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Supplier / Manufacturer <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.supplier}
                onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value }))}
                placeholder="e.g. ABC Foods / National Distributors"
                className="solid-input w-full px-3.5 py-2.5 rounded-lg text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Product Category <span className="text-red-500">*</span>
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="solid-input w-full px-3.5 py-2.5 rounded-lg text-sm font-medium"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Inspection Location / Warehouse <span className="text-red-500">*</span>
              </label>
              <select
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                className="solid-input w-full px-3.5 py-2.5 rounded-lg text-sm font-medium"
              >
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">Inspector Name / ID</label>
              <input
                type="text"
                value={form.inspectorName}
                onChange={(e) => setForm((p) => ({ ...p, inspectorName: e.target.value }))}
                className="solid-input w-full px-3.5 py-2.5 rounded-lg text-sm font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              Consignment & Delivery Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="e.g. Batch received via truck consignment, pallet checks, initial seal condition..."
              className="solid-input w-full px-3.5 py-2.5 rounded-lg text-sm font-medium"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <Link
              to="/app/dashboard"
              className="btn-secondary px-5 py-2.5 text-xs font-bold"
            >
              Cancel
            </Link>
            <button
              type="button"
              disabled={isCreating || !form.supplier}
              onClick={handleCreateConsignment}
              className="btn-primary px-7 py-2.5 text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isCreating ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Creating Consignment...
                </>
              ) : (
                <>
                  <span>Next: Batch Upload Images</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </div>
        </div>
      )}


      {/* ── STEP 1: BATCH IMAGE UPLOAD ──────────────────────────────────────── */}
      {step === 1 && (
        <div className="space-y-6">
          {/* Consignment Banner */}
          <div className="solid-card p-4.5 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                <Boxes size={20} />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span>Consignment: {supplyId}</span>
                  <span className="solid-tag px-2 py-0.5 text-[10px] text-sky-800 font-bold uppercase">
                    Ready for Upload
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Supplier: <strong>{form.supplier}</strong> &bull; Category: <strong>{form.category}</strong> &bull; {form.location}
                </div>
              </div>
            </div>
            <div className="text-xs font-extrabold text-sky-900 solid-tag px-3.5 py-1.5">
              {images.length} / 50 images uploaded
            </div>
          </div>

          {/* Quick Action Selector: Browse Files | Upload Entire Folder | Take Picture Live */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="solid-card p-4 flex items-center gap-3.5 text-left hover:border-sky-500 transition-all cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold border border-sky-200 group-hover:scale-105 transition-transform shrink-0">
                <Upload size={20} />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <span>Upload Files</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Select single or multiple photos
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="solid-card p-4 flex items-center gap-3.5 text-left hover:border-sky-500 transition-all cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold border border-indigo-200 group-hover:scale-105 transition-transform shrink-0">
                <FolderUp size={20} />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <span>Upload Folder</span>
                  <span className="text-[10px] font-extrabold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                    BATCH
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Upload an entire directory at once
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => startCamera()}
              className="solid-card p-4 flex items-center gap-3.5 text-left hover:border-red-500 transition-all cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center font-bold border border-red-200 group-hover:scale-105 transition-transform shrink-0">
                <Camera size={20} />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <span>Take Picture Live</span>
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Capture field photos via camera
                </div>
              </div>
            </button>
          </div>

          {/* Unified Drag & Drop Area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            className={`solid-card transition-all p-8 md:p-10 flex flex-col items-center justify-center text-center cursor-pointer group border-2 ${
              isDragging ? "border-dashed border-sky-500 bg-sky-50/70" : "border-dashed border-slate-300 hover:border-sky-400"
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-white border border-sky-200 shadow-md flex items-center justify-center text-sky-600 mb-3 group-hover:scale-105 transition-transform">
              <Upload size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Drag & Drop Images or Full Folders Here
            </h3>
            <p className="text-xs text-slate-500 max-w-md mb-4">
              Drop packaging photos or an entire folder of consignment commodities. Supports up to 50 items.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-slate-600">
              <span className="solid-tag px-3 py-1">JPG</span>
              <span className="solid-tag px-3 py-1">JPEG</span>
              <span className="solid-tag px-3 py-1">PNG</span>
              <span className="solid-tag px-3 py-1">WebP</span>
              <span className="solid-tag px-3 py-1 text-indigo-700 bg-indigo-50 border-indigo-200">
                Folder Batch Support
              </span>
            </div>

            {/* Hidden File Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              // @ts-expect-error webkitdirectory is standard in HTML5 browsers but omitted from standard React typings
              webkitdirectory=""
              directory=""
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
          </div>

          {/* Thumbnails Grid */}
          {images.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Consignment Upload Queue ({images.length} Products)
                </div>
                <button
                  type="button"
                  onClick={() => setImages([])}
                  className="text-xs text-rose-600 font-bold hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {images.map((item, idx) => (
                  <div
                    key={item.id}
                    className="solid-card relative group overflow-hidden flex flex-col"
                  >
                    {/* Image Preview */}
                    <div className="relative aspect-square bg-slate-100 overflow-hidden">
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute top-2 left-2 bg-black/80 text-white font-mono text-[10px] font-extrabold px-2 py-0.5 rounded uppercase">
                        PRODUCT {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveImage(item.id);
                        }}
                        className="absolute top-2 right-2 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow cursor-pointer hover:bg-rose-700"
                        title="Remove image"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    {/* Meta Footer */}
                    <div className="p-2.5 text-left border-t border-slate-100 flex-1 flex flex-col justify-between">
                      <div className="text-xs font-semibold text-slate-800 truncate" title={item.name}>
                        {item.name}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                        <span className="flex items-center gap-1 text-emerald-700 font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Ready
                        </span>
                        <span>{(item.size / 1024).toFixed(0)} KB</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="solid-card p-4 flex items-center justify-between flex-wrap gap-4">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="btn-secondary px-5 py-2.5 text-xs font-bold flex items-center gap-1.5"
            >
              <ChevronLeft size={15} /> Back to Details
            </button>

            <div className="flex items-center gap-4">
              <span className="text-xs text-slate-600 font-medium">
                <strong>{images.length}</strong> product{images.length === 1 ? "" : "s"} ready for batch AI screening
              </span>
              <button
                type="button"
                disabled={images.length === 0 || isUploading}
                onClick={handleStartAnalysis}
                className="btn-primary px-8 py-3 text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isUploading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Uploading Batch...
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>ANALYZE SUPPLY</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── STEP 2: REAL-TIME SCREENING DASHBOARD ───────────────────────────── */}
      {step === 2 && (
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full solid-tag text-sky-800 text-xs font-extrabold uppercase tracking-wider animate-pulse">
              <Sparkles size={14} />
              <span>Screening In Progress</span>
            </div>
            <h2 className="text-2xl font-black text-slate-900">ANALYZING SUPPLY</h2>
            <p className="text-sm text-slate-600">
              PARAKH AI is screening the entire supply of {progressStats.total} product images.
            </p>
          </div>

          {/* Progress Card with 4 Live Counters */}
          <div className="solid-card rounded-2xl p-6 md:p-8 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                <span className="text-[10px] uppercase font-bold text-slate-400">Images Received</span>
                <div className="text-xl font-black text-slate-900 mt-0.5">{progressStats.total}</div>
                <span className="text-[10px] text-slate-500 font-medium">Consignment Total</span>
              </div>
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-center">
                <span className="text-[10px] uppercase font-bold text-emerald-700">Processed</span>
                <div className="text-xl font-black text-emerald-700 mt-0.5">{progressStats.processed}</div>
                <span className="text-[10px] text-emerald-600 font-medium">Screening Done</span>
              </div>
              <div className="bg-sky-50 p-3 rounded-xl border border-sky-200 text-center">
                <span className="text-[10px] uppercase font-bold text-sky-700">Analyzing</span>
                <div className="text-xl font-black text-sky-700 mt-0.5">
                  {Math.max(0, progressStats.total - progressStats.processed - progressStats.failed)}
                </div>
                <span className="text-[10px] text-sky-600 font-medium">In Pipeline</span>
              </div>
              <div className={`p-3 rounded-xl border text-center ${
                progressStats.failed > 0 ? "bg-rose-50 border-rose-200" : "bg-slate-50 border-slate-200"
              }`}>
                <span className={`text-[10px] uppercase font-bold ${
                  progressStats.failed > 0 ? "text-rose-700" : "text-slate-400"
                }`}>
                  Failed
                </span>
                <div className={`text-xl font-black mt-0.5 ${
                  progressStats.failed > 0 ? "text-rose-700" : "text-slate-900"
                }`}>
                  {progressStats.failed}
                </div>
                <span className={`text-[10px] font-medium ${
                  progressStats.failed > 0 ? "text-rose-600" : "text-slate-400"
                }`}>
                  {progressStats.failed > 0 ? "Retry Required" : "Zero Errors"}
                </span>
              </div>
            </div>

            {/* Overall Progress */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>Batch Processing Progress</span>
                <span className="text-sky-600 font-black">{progressPercent}%</span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden border border-slate-300">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Failed Retry Banner */}
            {progressStats.failed > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="text-rose-900">
                  <span className="font-bold">{progressStats.failed} image(s) encountered processing errors.</span>
                  <p className="text-[11px] text-rose-700 mt-0.5">
                    Transient OCR or extraction error. You can retry screening the failed images.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isRetrying}
                  onClick={handleRetryFailed}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto shadow-sm"
                >
                  <RefreshCw size={13} className={isRetrying ? "animate-spin" : ""} />
                  <span>{isRetrying ? "Retrying..." : "Retry Failed"}</span>
                </button>
              </div>
            )}

            {/* Stages Checklist */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Statutory AI Processing Pipeline
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {PROCESSING_STAGES.map((stg, sIdx) => {
                  const isDone = sIdx < activeStageIndex || progressStats.status === "COMPLETED";
                  const isCurrent = sIdx === activeStageIndex && progressStats.status === "PROCESSING";

                  return (
                    <div
                      key={stg.key}
                      className={`p-3 rounded-xl border flex items-center gap-3 transition-all ${
                        isDone
                          ? "stat-box-compliant text-emerald-900"
                          : isCurrent
                          ? "solid-card border-sky-500 bg-sky-50/80 text-sky-950 shadow-sm"
                          : "solid-card opacity-60 text-slate-400"
                      }`}
                    >
                      <div className="shrink-0">
                        {isDone ? (
                          <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold shadow-sm">
                            ✓
                          </div>
                        ) : isCurrent ? (
                          <Loader2 size={17} className="animate-spin text-sky-600" />
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px] text-slate-400 font-bold">
                            {sIdx + 1}
                          </div>
                        )}
                      </div>
                      <span className={`text-xs font-bold ${isCurrent ? "text-sky-950" : ""}`}>
                        {stg.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 text-center text-xs text-slate-500 font-medium">
              Please keep this window open while the Legal Metrology rule engine screens the supply.
            </div>
          </div>
        </div>
      )}

      {/* ── LIVE CONSIGNMENT CAMERA MODAL ── */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="solid-card w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden bg-white flex flex-col">
            {/* Camera Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                  <Camera size={17} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                      Live Consignment Camera View
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Position commodity package label in the viewfinder to capture
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="solid-tag px-2.5 py-1 text-xs text-sky-800 font-extrabold">
                  {images.length} / 200 Products
                </span>
                <button
                  type="button"
                  onClick={closeCameraModal}
                  className="btn-secondary w-8 h-8 p-0 flex items-center justify-center text-slate-500 cursor-pointer"
                  title="Close Camera"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Camera Viewport */}
            <div className="relative aspect-[4/3] bg-black overflow-hidden flex items-center justify-center">
              {cameraLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white bg-black/80 z-20">
                  <Loader2 size={32} className="animate-spin text-sky-400" />
                  <span className="text-xs font-semibold">Initializing optical camera feed...</span>
                </div>
              )}

              {cameraError ? (
                <div className="p-6 text-center text-white space-y-3 max-w-sm z-20">
                  <AlertCircle size={36} className="mx-auto text-rose-500" />
                  <h4 className="text-sm font-bold">Camera Access Required</h4>
                  <p className="text-xs text-slate-300">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="btn-primary px-4 py-2 text-xs font-bold mx-auto flex items-center gap-1.5"
                  >
                    <RefreshCw size={14} /> Try Again
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={(el) => {
                      videoRef.current = el;
                      if (el && streamRef.current && el.srcObject !== streamRef.current) {
                        el.srcObject = streamRef.current;
                        el.play().catch(() => {});
                      }
                    }}
                    playsInline
                    muted
                    autoPlay
                    onLoadedMetadata={(e) => {
                      (e.target as HTMLVideoElement).play().catch(() => {});
                    }}
                    className="w-full h-full object-cover"
                  />

                  {/* Shutter flash effect */}
                  <div
                    className={`absolute inset-0 bg-white pointer-events-none transition-opacity duration-150 z-30 ${
                      isShutterFlash ? "opacity-95" : "opacity-0"
                    }`}
                  />

                  {/* Statutory Alignment Frame Guides */}
                  <div className="absolute inset-8 pointer-events-none border-2 border-dashed border-sky-400/50 rounded-xl flex flex-col justify-between p-3">
                    <div className="flex justify-between">
                      <div className="w-5 h-5 border-t-2 border-l-2 border-amber-400" />
                      <div className="w-5 h-5 border-t-2 border-r-2 border-amber-400" />
                    </div>
                    <div className="self-center bg-black/60 backdrop-blur-sm text-sky-300 px-2.5 py-1 rounded text-[11px] font-bold">
                      Align MRP, Net Qty &amp; Manufacturer Declarations
                    </div>
                    <div className="flex justify-between">
                      <div className="w-5 h-5 border-b-2 border-l-2 border-amber-400" />
                      <div className="w-5 h-5 border-b-2 border-r-2 border-amber-400" />
                    </div>
                  </div>

                  {/* Switch Camera Button (Rear / Front) */}
                  <button
                    type="button"
                    onClick={toggleCameraFacing}
                    className="absolute top-3 right-3 bg-black/70 hover:bg-black/90 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-white/20 transition-colors shadow-lg cursor-pointer z-10"
                  >
                    <RotateCw size={14} />
                    <span>Flip Camera</span>
                  </button>
                </>
              )}
            </div>

            {/* Camera Controls Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 font-medium">
                  {sessionSnappedCount > 0 ? (
                    <strong className="text-emerald-700 font-bold">
                      +{sessionSnappedCount} snapped this session
                    </strong>
                  ) : (
                    "Ready to capture"
                  )}
                </span>
              </div>

              {/* Shutter Trigger */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  disabled={images.length >= 200 || cameraLoading || !!cameraError}
                  onClick={handleCaptureLivePhoto}
                  className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 active:scale-95 text-white flex items-center justify-center shadow-xl border-4 border-white cursor-pointer disabled:opacity-50 transition-all"
                  title="Capture Photo"
                >
                  <Camera size={26} />
                </button>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1">
                  Capture Photo
                </span>
              </div>

              {/* Done button */}
              <button
                type="button"
                onClick={closeCameraModal}
                className="btn-primary px-5 py-2.5 text-xs font-bold flex items-center gap-1.5"
              >
                <Check size={15} />
                <span>Done ({images.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
