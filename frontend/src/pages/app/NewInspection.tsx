import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import {
  Upload,
  Camera,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  ImagePlus,
  X,
  Loader2,
  SwitchCamera,
  Video,
  VideoOff,
  RefreshCw,
  Zap,
} from "lucide-react";
import { inspectionsApi } from "../../services/api/inspections";
import { imagesApi } from "../../services/api/images";

const N = "#0A2540";
const B = "#1769E0";
const BG = "#F6F8FB";
const TXT = "#102A43";
const TXT2 = "#52606D";
const BORDER = "#D9E2EC";

const STEPS = ["Inspection Details", "Capture Product", "Run Analysis"];

const CATEGORIES = [
  "Packaged Food",
  "Edible Oil",
  "Packaged Salt",
  "Health Drink",
  "Beverages",
  "Personal Care",
  "Household Products",
  "Other",
];
const INS_TYPES = [
  "Routine Market Inspection",
  "Complaint-Based",
  "Special Drive",
  "Follow-up Inspection",
];
const REGIONS = [
  "Delhi NCR",
  "South Delhi",
  "North Delhi",
  "West Delhi",
  "East Delhi",
  "Noida",
  "Gurugram",
  "Faridabad",
];
const SIDES = ["Front", "Back", "Side A", "Side B", "Top", "Bottom"];

function mapSideToImageType(side: string): string {
  switch (side.toLowerCase()) {
    case "front":
      return "FRONT";
    case "back":
      return "BACK";
    case "side a":
    case "side b":
      return "SIDE";
    case "top":
      return "TOP";
    default:
      return "OTHER";
  }
}

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      {STEPS.map((label, i) => (
        <div key={label} className="flex items-center gap-2">
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors"
              style={{
                background: i < current ? "#16803C" : i === current ? B : "#E2E8F0",
                color: i <= current ? "white" : TXT2,
              }}
            >
              {i < current ? <CheckCircle size={13} /> : i + 1}
            </div>
            <span
              className="hidden md:block text-xs font-medium"
              style={{ color: i === current ? TXT : TXT2 }}
            >
              {label}
            </span>
          </div>
          {i < total - 1 && (
            <div
              className="w-8 md:w-16 h-px mx-1"
              style={{ background: i < current ? "#16803C" : BORDER }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function FormField({
  label,
  children,
  required,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1.5" style={{ color: TXT }}>
        {label} {required && <span style={{ color: "#C62828" }}>*</span>}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full px-3.5 py-2.5 rounded-lg border text-sm outline-none transition-all font-medium";
const inputStyle = {
  borderColor: "#CBD5E1",
  color: TXT,
  background: "white",
  boxShadow: "inset 0 1px 2px rgba(10, 37, 64, 0.04), 0 1px 0 #FFFFFF",
};
const focusStyle = { borderColor: B };

interface UploadedImageItem {
  side: string;
  url: string;
  imageId: string;
  fileName: string;
}

export default function NewInspection() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [inspectionId, setInspectionId] = useState<string | null>(null);
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [selectedSide, setSelectedSide] = useState("Front");
  const fileRef = useRef<HTMLInputElement>(null);

  // Loading & error states
  const [isCreating, setIsCreating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    location: "Delhi NCR",
    category: "Packaged Food",
    type: "Routine Market Inspection",
    inspectorId: 101,
    notes: "",
  });

  const todayStr = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // Step 0 -> Step 1: Create real inspection in database
  const handleCreateInspection = async () => {
    setErrorMsg(null);
    if (inspectionId) {
      setStep(1);
      return;
    }

    setIsCreating(true);
    try {
      const res = await inspectionsApi.create({
        inspector_id: form.inspectorId,
        inspection_type: form.type,
        location: form.location,
        category: form.category,
      });

      setInspectionId(res.inspection_id);
      setStep(1);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create inspection record in database.");
    } finally {
      setIsCreating(false);
    }
  };

  // Step 1: Upload real image file(s) to backend
  const handleImageAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    if (!inspectionId) {
      setErrorMsg("Inspection ID missing. Please recreate inspection.");
      return;
    }

    const files = Array.from(fileList);
    setErrorMsg(null);
    setIsUploading(true);

    try {
      const sidesList = ["Front", "Back", "Side", "Top", "Bottom", "Other"];
      const alreadyUsedSides = new Set(images.map((i) => i.side));
      const newUploads: UploadedImageItem[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        let sideForThis = selectedSide;

        if (i > 0 || (alreadyUsedSides.has(selectedSide) && files.length > 1)) {
          const unused = sidesList.find(
            (s) => !alreadyUsedSides.has(s) && !newUploads.some((u) => u.side === s)
          );
          sideForThis = unused || `Angle ${images.length + newUploads.length + 1}`;
        }

        const imageType = mapSideToImageType(sideForThis);
        const res = await imagesApi.upload(inspectionId, file, imageType);
        const previewUrl = URL.createObjectURL(file);

        newUploads.push({
          side: sideForThis,
          url: previewUrl,
          imageId: res.image_id,
          fileName: res.file_name,
        });
        alreadyUsedSides.add(sideForThis);
      }

      setImages((prev) => {
        const remaining = prev.filter((p) => !newUploads.some((u) => u.side === p.side));
        return [...remaining, ...newUploads];
      });
    } catch (err: any) {
      setErrorMsg(err.message || `Failed to upload image(s) to backend.`);
    } finally {
      setIsUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isUploading) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const fakeEvent = {
        target: { files: e.dataTransfer.files },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      handleImageAdd(fakeEvent);
    }
  };

  // Live Camera states & refs
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [isShutterFlash, setIsShutterFlash] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setCameraLoading(false);
  };

  // Keep stream attached to videoRef whenever active
  const attachStreamToVideo = (stream: MediaStream) => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  };

  const startCamera = async (facing: "environment" | "user" = cameraFacing) => {
    stopCamera();
    setIsCameraActive(true);
    setCameraLoading(true);
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Live camera is not supported on this browser or environment.");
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
        // Fallback for laptops/desktops
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      attachStreamToVideo(stream);
      setIsCameraActive(true);
    } catch (err: any) {
      setCameraError(
        err.message || "Failed to access camera. Please check camera permissions in your browser."
      );
      setIsCameraActive(false);
    } finally {
      setCameraLoading(false);
    }
  };

  const toggleCameraFacing = async () => {
    const nextFacing = cameraFacing === "environment" ? "user" : "environment";
    setCameraFacing(nextFacing);
    if (isCameraActive) {
      await startCamera(nextFacing);
    }
  };

  // Turn off camera on step change or unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (step !== 1) {
      stopCamera();
    }
  }, [step]);

  // Capture high-res snapshot from live camera feed
  const handleCaptureSnapshot = async () => {
    if (!videoRef.current || !inspectionId || isUploading) return;

    const video = videoRef.current;
    if (video.videoWidth === 0 && video.readyState < 2) {
      setErrorMsg("Camera feed is still initializing. Please wait a moment.");
      return;
    }

    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Trigger visual shutter flash
    setIsShutterFlash(true);
    setTimeout(() => setIsShutterFlash(false), 150);

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          setErrorMsg("Failed to capture image snapshot from camera.");
          return;
        }

        setIsUploading(true);
        setErrorMsg(null);

        const filename = `${selectedSide.toLowerCase()}_live_${Date.now()}.jpg`;
        const file = new File([blob], filename, { type: "image/jpeg" });

        try {
          const imageType = mapSideToImageType(selectedSide);
          const res = await imagesApi.upload(inspectionId, file, imageType);
          const previewUrl = URL.createObjectURL(file);

          setImages((prev) => [
            ...prev.filter((i) => i.side !== selectedSide),
            {
              side: selectedSide,
              url: previewUrl,
              imageId: res.image_id,
              fileName: res.file_name,
            },
          ]);

          // Automatically advance target angle for fast multi-angle inspection!
          const SIDES_ORDER = ["Front", "Back", "Side", "Top", "Bottom", "Other"];
          const curIndex = SIDES_ORDER.indexOf(selectedSide);
          if (curIndex !== -1 && curIndex < SIDES_ORDER.length - 1) {
            setSelectedSide(SIDES_ORDER[curIndex + 1]);
          }
        } catch (err: any) {
          setErrorMsg(err.message || `Failed to upload captured ${selectedSide} image to backend.`);
        } finally {
          setIsUploading(false);
        }
      },
      "image/jpeg",
      0.95
    );
  };

  // Step 1 -> Step 2
  const handleProceedToSummary = () => {
    setErrorMsg(null);
    if (images.length === 0) {
      setErrorMsg("Please capture or upload at least one package image to proceed.");
      return;
    }
    setStep(2);
  };

  // Step 2: Navigate to Analysis
  const handleAnalyze = () => {
    if (!inspectionId) return;
    navigate(`/app/analysis/${inspectionId}`);
  };

  const Step0 = () => (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        <FormField label="Inspection ID">
          <div
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-sm font-medium"
            style={{
              borderColor: "#CBD5E1",
              background: "#F1F5F9",
              color: TXT2,
              boxShadow: "inset 0 1px 2px rgba(10, 37, 64, 0.03)",
            }}
          >
            <span className="font-semibold text-slate-800">
              {inspectionId || "Assigned on submit"}
            </span>
            <span className="text-xs ml-auto font-medium text-slate-500">
              {inspectionId ? "PostgreSQL Verified" : "Auto-generated"}
            </span>
          </div>
        </FormField>
        <FormField label="Inspection Date">
          <input
            type="text"
            value={todayStr}
            readOnly
            className={inputClass}
            style={{ ...inputStyle, background: "#F1F5F9", color: "#475569" }}
          />
        </FormField>
        <FormField label="Inspection Type" required>
          <select
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
            className={inputClass}
            style={inputStyle}
            onFocus={(e) => Object.assign(e.target.style, focusStyle)}
            onBlur={(e) => (e.target.style.borderColor = BORDER)}
          >
            {INS_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Region / Location" required>
          <select
            value={form.location}
            onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
            className={inputClass}
            style={inputStyle}
            onFocus={(e) => Object.assign(e.target.style, focusStyle)}
            onBlur={(e) => (e.target.style.borderColor = BORDER)}
          >
            {REGIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Product Category" required>
          <select
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className={inputClass}
            style={inputStyle}
            onFocus={(e) => Object.assign(e.target.style, focusStyle)}
            onBlur={(e) => (e.target.style.borderColor = BORDER)}
          >
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Inspector ID">
          <input
            type="number"
            value={form.inspectorId}
            onChange={(e) =>
              setForm((p) => ({ ...p, inspectorId: Number(e.target.value) || 101 }))
            }
            className={inputClass}
            style={inputStyle}
            placeholder="e.g. 101"
          />
        </FormField>
      </div>

      <FormField label="Field Inspection Notes">
        <textarea
          rows={3}
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Enter retail store name, premises details, or specific observations..."
          className={inputClass}
          style={{ ...inputStyle, resize: "none" }}
        />
      </FormField>
    </div>
  );

  const Step1 = () => (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Target inspection indicator */}
      <div
        className="p-3 rounded-xl flex items-center justify-between text-xs"
        style={{ background: "#F0FDF4", border: "1px solid #BBF7D0" }}
      >
        <div className="flex items-center gap-2 font-semibold text-emerald-800">
          <CheckCircle size={15} />
          <span>Active Inspection: {inspectionId}</span>
        </div>
        <span className="text-emerald-700">Images saved to PostgreSQL & server disk</span>
      </div>

      {/* Panel side selector */}
      <div>
        <div className="text-xs font-semibold mb-2" style={{ color: TXT }}>
          Select Package Panel View
        </div>
        <div className="flex flex-wrap gap-2">
          {SIDES.map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => setSelectedSide(side)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer"
              style={{
                background: selectedSide === side ? B : "white",
                color: selectedSide === side ? "white" : TXT2,
                borderColor: selectedSide === side ? B : BORDER,
              }}
            >
              {side}
              {images.find((i) => i.side === side) && (
                <span
                  className="ml-1.5 w-1.5 h-1.5 rounded-full inline-block"
                  style={{
                    background: selectedSide === side ? "rgba(255,255,255,0.7)" : "#16803C",
                  }}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Switcher: Live Camera Scanner vs File Upload */}
      <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => {
            if (!isCameraActive) startCamera();
          }}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            isCameraActive
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Camera size={15} />
          <span>Live Camera Viewfinder</span>
          {isCameraActive && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (isCameraActive) stopCamera();
          }}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            !isCameraActive
              ? "bg-white text-slate-900 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Upload size={15} />
          <span>File Upload & Drag-and-Drop</span>
        </button>
      </div>

      {cameraError && (
        <div className="flex items-center justify-between p-3.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-amber-600 shrink-0" />
            <span>{cameraError}</span>
          </div>
          <button
            type="button"
            onClick={() => startCamera()}
            className="px-2.5 py-1 rounded bg-amber-200 hover:bg-amber-300 text-amber-900 font-bold transition-colors cursor-pointer"
          >
            Retry Camera
          </button>
        </div>
      )}

      {/* Live Camera Viewfinder */}
      {isCameraActive ? (
        <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-2xl relative">
          {/* Viewfinder Header Toolbar */}
          <div className="p-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between z-10 relative">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-extrabold text-white tracking-wider uppercase">
                Live Camera • {selectedSide} Panel
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleCameraFacing}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                title="Switch front/back camera"
              >
                <SwitchCamera size={14} />
                <span className="hidden sm:inline">Flip Camera</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="p-1.5 rounded-lg bg-rose-900/40 text-rose-300 hover:text-white hover:bg-rose-800 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                title="Close camera"
              >
                <VideoOff size={14} />
                <span className="hidden sm:inline">Stop Camera</span>
              </button>
            </div>
          </div>

          {/* Camera Viewport Canvas Container */}
          <div className="relative w-full h-80 sm:h-96 bg-black flex items-center justify-center overflow-hidden">
            {cameraLoading && (
              <div className="absolute inset-0 bg-black/80 z-20 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                <Loader2 size={28} className="animate-spin text-blue-500" />
                <span>Connecting live camera stream...</span>
              </div>
            )}

            <video
              ref={(el) => {
                videoRef.current = el;
                if (el && streamRef.current && el.srcObject !== streamRef.current) {
                  el.srcObject = streamRef.current;
                  el.play().catch(() => {});
                }
              }}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={(e) => {
                (e.target as HTMLVideoElement).play().catch(() => {});
              }}
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Shutter flash animation */}
            {isShutterFlash && (
              <div className="absolute inset-0 bg-white z-30 pointer-events-none opacity-90 transition-opacity duration-150" />
            )}

            {/* Viewfinder Reticle Overlay with Corner Brackets */}
            <div className="absolute inset-6 sm:inset-10 border border-white/20 rounded-2xl pointer-events-none flex items-center justify-center z-10">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

              <div className="bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold text-emerald-300 border border-emerald-500/30">
                Align {selectedSide} Declarations Inside Frame
              </div>
            </div>
          </div>

          {/* Viewfinder Controls Footer */}
          <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-col items-center justify-center gap-2">
            <button
              type="button"
              disabled={isUploading || cameraLoading}
              onClick={handleCaptureSnapshot}
              className="w-16 h-16 rounded-full border-4 border-white/80 bg-rose-600 hover:bg-rose-500 active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center shadow-lg shadow-rose-900/50 cursor-pointer"
              title={`Capture ${selectedSide} snapshot`}
            >
              <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-inner">
                {isUploading ? (
                  <Loader2 size={22} className="animate-spin text-rose-600" />
                ) : (
                  <Camera size={22} className="text-rose-600" />
                )}
              </div>
            </button>
            <div className="text-xs text-slate-300 font-medium text-center">
              {isUploading ? (
                <span className="text-blue-400 font-semibold flex items-center gap-1.5">
                  <Loader2 size={13} className="animate-spin" /> Saving {selectedSide} view to inspection...
                </span>
              ) : (
                <span>Tap circle to capture <strong>{selectedSide} view</strong> and auto-advance</span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Quick Open Live Camera Hero Banner */}
          <div
            onClick={() => startCamera()}
            className="p-4 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 flex items-center justify-between cursor-pointer hover:shadow-sm transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow">
                <Camera size={20} />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span>Open Live Camera Viewfinder</span>
                  <span className="px-1.5 py-0.2 text-[10px] font-extrabold bg-emerald-100 text-emerald-800 rounded">
                    LIVE
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Point camera directly at package faces to capture photos in real-time
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn-primary text-xs px-3 py-1.5 shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Video size={14} /> Start Camera
            </button>
          </div>

          {/* Upload area */}
          <div
            onClick={() => !isUploading && fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-10 flex flex-col items-center gap-3 transition-colors ${
              isUploading
                ? "opacity-60 cursor-not-allowed bg-blue-50/20"
                : "cursor-pointer hover:border-blue-400 hover:bg-blue-50/30"
            }`}
            style={{ borderColor: BORDER }}
          >
            <div className="w-12 h-12 solid-icon-badge badge-blue">
              {isUploading ? (
                <Loader2 size={22} className="animate-spin text-blue-600" />
              ) : (
                <Upload size={22} strokeWidth={2} style={{ color: B }} />
              )}
            </div>
            <div className="text-sm font-semibold" style={{ color: TXT }}>
              {isUploading
                ? "Uploading package photo(s) to backend..."
                : `Upload or drag ${selectedSide} panel (or select multiple angles)`}
            </div>
            <div className="text-xs text-center" style={{ color: TXT2 }}>
              JPG, PNG, or WebP — Select multiple photos at once or capture each angle separately
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleImageAdd}
              disabled={isUploading}
            />
          </div>

          {/* Camera file button */}
          <button
            type="button"
            onClick={() => !isUploading && fileRef.current?.click()}
            disabled={isUploading}
            className="w-full py-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-50"
            style={{ borderColor: BORDER, color: TXT2 }}
          >
            <Camera size={16} /> Choose Photo File
          </button>
        </>
      )}

      {/* Captured thumbnails */}
      {images.length > 0 && (
        <div>
          <div className="text-xs font-semibold mb-2" style={{ color: TXT }}>
            Uploaded Images ({images.length})
          </div>
          <div className="flex flex-wrap gap-3">
            {images.map((img) => (
              <div key={img.side} className="relative">
                <div
                  className="w-20 h-20 rounded-lg overflow-hidden border bg-slate-100"
                  style={{ borderColor: BORDER }}
                >
                  <img
                    src={img.url}
                    alt={img.side}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div
                  className="absolute -bottom-1 left-0 right-0 text-center text-xs font-semibold px-1 py-0.5 rounded"
                  style={{ background: N, color: "white", fontSize: "9px" }}
                >
                  {img.side}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setImages((prev) => prev.filter((i) => i.side !== img.side))
                  }
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full flex items-center justify-center cursor-pointer shadow"
                  style={{ background: "#C62828", color: "white" }}
                  title="Remove image"
                >
                  <X size={9} />
                </button>
              </div>
            ))}
            <div
              onClick={() => !isUploading && fileRef.current?.click()}
              className="w-20 h-20 rounded-lg border-2 border-dashed flex items-center justify-center cursor-pointer hover:border-blue-400 transition-colors"
              style={{ borderColor: BORDER }}
              title="Add another panel view"
            >
              <ImagePlus size={18} style={{ color: TXT2 }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const Step2 = () => (
    <div className="space-y-6">
      <div
        className="rounded-xl p-4"
        style={{ background: BG, border: `1px solid ${BORDER}` }}
      >
        <div className="text-xs font-semibold mb-3" style={{ color: TXT2 }}>
          INSPECTION SUMMARY
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
          {[
            ["Inspection ID", inspectionId || "Not assigned"],
            ["Category", form.category],
            ["Type", form.type],
            ["Location", form.location],
            ["Images", `${images.length} uploaded to server`],
            ["Date", todayStr],
          ].map(([k, v]) => (
            <div key={k}>
              <div style={{ color: TXT2 }}>{k}</div>
              <div className="font-semibold" style={{ color: TXT }}>
                {v}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold mb-3" style={{ color: TXT }}>
          PARAKH AI Analysis Pipeline
        </div>
        <div className="space-y-2">
          {[
            "Image Quality & Dimension Verification",
            "Statutory Label & Panel Detection",
            "Member 1 OCR Statutory Field Extraction",
            "Declaration Confidence Scoring",
            "Member 2 Legal Metrology Rules Evaluation",
            "Member 4 Evidence Regions & Prototype Risk Scoring",
          ].map((stage, i) => (
            <div
              key={stage}
              className="flex items-center gap-3 p-3 rounded-lg"
              style={{ background: "white", border: `1px solid ${BORDER}` }}
            >
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold"
                style={{ background: "#EBF2FF", color: B }}
              >
                {i + 1}
              </div>
              <span className="text-sm" style={{ color: TXT }}>
                {stage}
              </span>
              <div className="ml-auto text-xs" style={{ color: TXT2 }}>
                Ready
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl p-4"
        style={{ background: "#EBF2FF", border: "1px solid #C7DCFF" }}
      >
        <div className="text-xs font-medium" style={{ color: B }}>
          AI analysis results are decision-support indicators. All findings require
          human inspector verification before any statutory determination.
        </div>
      </div>
    </div>
  );

  return (
    <div className="p-6 md:p-8" style={{ background: BG, minHeight: "100%" }}>
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-lg font-bold mb-1" style={{ color: N }}>
            New Inspection
          </h1>
          <p className="text-sm" style={{ color: TXT2 }}>
            Inspection ID:{" "}
            <span className="font-semibold" style={{ color: N }}>
              {inspectionId || "Auto-assigned in PostgreSQL"}
            </span>
          </p>
        </div>

        {/* Step Indicator */}
        <div className="mb-8">
          <StepIndicator current={step} total={3} />
        </div>

        {/* Card */}
        <div className="solid-card rounded-2xl p-6 md:p-8">
          <div className="mb-6 pb-4 border-b" style={{ borderColor: "#E2E8F0" }}>
            <div
              className="text-xs font-bold uppercase tracking-wider mb-1"
              style={{ color: TXT2 }}
            >
              STEP {step + 1} OF {STEPS.length}
            </div>
            <h2 className="font-semibold text-base" style={{ color: N }}>
              {STEPS[step]}
            </h2>
          </div>

          {step === 0 && <Step0 />}
          {step === 1 && <Step1 />}
          {step === 2 && <Step2 />}

          {/* Navigation */}
          <div
            className="flex items-center justify-between mt-8 pt-6 border-t"
            style={{ borderColor: BORDER }}
          >
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setStep((s) => s - 1);
              }}
              disabled={step === 0 || isCreating || isUploading}
              className="btn-secondary px-4 py-2 text-sm disabled:opacity-50"
            >
              <ChevronLeft size={15} /> Previous
            </button>

            {step === 0 && (
              <button
                type="button"
                onClick={handleCreateInspection}
                disabled={isCreating}
                className="btn-primary px-6 py-2.5 text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isCreating ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Creating in Database...</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Image Upload</span>
                    <ChevronRight size={15} />
                  </>
                )}
              </button>
            )}

            {step === 1 && (
              <button
                type="button"
                onClick={handleProceedToSummary}
                disabled={isUploading}
                className="btn-primary px-6 py-2.5 text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>Continue to Summary</span>
                <ChevronRight size={15} />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                onClick={handleAnalyze}
                className="btn-primary px-6 py-2.5 text-sm flex items-center gap-2 cursor-pointer"
              >
                <span>Run PARAKH AI Analysis</span>
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

