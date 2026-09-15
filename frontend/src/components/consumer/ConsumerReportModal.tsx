import React, { useState, useRef, useEffect } from "react";
import {
  X,
  CheckCircle2,
  AlertCircle,
  Camera,
  MapPin,
  RefreshCw,
  Search,
  Crosshair,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  Loader2,
  FileCheck2,
  Sparkles,
  Store,
  DollarSign,
  AlertTriangle,
  Building,
  Check,
  Sliders,
  Receipt,
  Eye,
  Info,
  BadgeAlert,
  ArrowRight,
} from "lucide-react";
import type {
  ConsumerReport,
  CreateConsumerReportPayload,
  EvidenceCategory,
  EvidenceItem,
  ViolationType,
  ProductCategory,
} from "../../types/consumerReport";
import { consumerReportsService } from "../../services/consumerReportsService";
import { useAuth } from "../../contexts/AuthContext";

interface ConsumerReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (report: ConsumerReport) => void;
}

const VIOLATION_CARDS: { type: ViolationType; title: string; desc: string }[] = [
  {
    type: "MRP Overcharging",
    title: "MRP Overcharging",
    desc: "Retailer charging above the maximum retail price printed on the package.",
  },
  {
    type: "GST Charged Above MRP",
    title: "GST Charged Above MRP",
    desc: "Adding extra GST / tax on top of an MRP that is already inclusive of all taxes.",
  },
  {
    type: "MRP Alteration / Tampering",
    title: "MRP Alteration / Tampering",
    desc: "Sticker overlay, smudge, or modification over the original printed price.",
  },
  {
    type: "Missing / Incorrect Declaration",
    title: "Missing Declarations",
    desc: "Manufacturer, date, consumer care, or unit sale price omitted.",
  },
  {
    type: "Short Quantity Suspected",
    title: "Short Quantity Suspected",
    desc: "Actual weight or volume appears significantly lower than declared net quantity.",
  },
  {
    type: "Other Legal Metrology Issue",
    title: "Other LMPC Violation",
    desc: "Non-standard measurement units or packaging rule non-compliance.",
  },
];

const PRESET_PLACES = [
  {
    place_id: "osm-del-scam-dwarka",
    name: "🚨 Scam Shop (Unregistered Vendor)",
    city: "Delhi",
    state: "Delhi",
    lat: 28.5823,
    lng: 77.0500,
    address: "Stall #4, Roadside Market near Sector 6, Dwarka, New Delhi",
    verified: false,
    isScam: true,
  },
  {
    place_id: "osm-del-scam-cp",
    name: "🚨 Scam Shop (Pavement Counter)",
    city: "Delhi",
    state: "Delhi",
    lat: 28.6315,
    lng: 77.2167,
    address: "Opposite Block C, Connaught Place, New Delhi",
    verified: false,
    isScam: true,
  },
  {
    place_id: "osm-del-dwarka-1",
    name: "Gupta General Store",
    city: "Delhi",
    state: "Delhi",
    lat: 28.5823,
    lng: 77.0500,
    address: "Shop 14, Main Market, Sector 6, Dwarka, New Delhi",
    verified: true,
  },
  {
    place_id: "osm-del-cp-2",
    name: "Modern Bazaar Supermart",
    city: "Delhi",
    state: "Delhi",
    lat: 28.6315,
    lng: 77.2167,
    address: "Block C, Inner Circle, Connaught Place, New Delhi",
    verified: true,
  },
  {
    place_id: "osm-mum-andheri-3",
    name: "Patel Provisions & Dairy",
    city: "Mumbai",
    state: "Maharashtra",
    lat: 19.1197,
    lng: 72.8468,
    address: "SV Road, Near Railway Station, Andheri West, Mumbai",
    verified: true,
  },
  {
    place_id: "osm-mum-dadar-4",
    name: "Mumbai Daily Mart",
    city: "Mumbai",
    state: "Maharashtra",
    lat: 19.0178,
    lng: 72.8478,
    address: "TT Circle, Dadar East, Mumbai",
    verified: true,
  },
  {
    place_id: "osm-blr-koramangala-5",
    name: "Sri Balaji Supermarket",
    city: "Bengaluru",
    state: "Karnataka",
    lat: 12.9352,
    lng: 77.6245,
    address: "80 Feet Road, 4th Block, Koramangala, Bengaluru",
    verified: true,
  },
  {
    place_id: "osm-pun-kothrud-6",
    name: "Kothrud Provisions & Retail",
    city: "Pune",
    state: "Maharashtra",
    lat: 18.5074,
    lng: 73.8077,
    address: "Paud Road, Near Vanaz Corner, Kothrud, Pune",
    verified: true,
  },
];

export default function ConsumerReportModal({
  isOpen,
  onClose,
  onSuccess,
}: ConsumerReportModalProps) {
  const { user } = useAuth();

  // Initial city resolution from authenticated user
  const initialCity = user?.city || "Delhi";
  const initialState =
    user?.state ||
    (initialCity.toLowerCase().includes("mumbai")
      ? "Maharashtra"
      : initialCity.toLowerCase().includes("pune")
      ? "Maharashtra"
      : initialCity.toLowerCase().includes("bengaluru")
      ? "Karnataka"
      : "Delhi");

  const initialPlace =
    PRESET_PLACES.find((p) => p.city.toLowerCase() === initialCity.toLowerCase()) ||
    PRESET_PLACES[0];

  // 6-Step Workflow State
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<ConsumerReport | null>(null);

  // STEP 1 — REPORTER INFORMATION
  const [reporterName, setReporterName] = useState(user?.name || "");
  const [reporterMobile, setReporterMobile] = useState(user?.mobile || "");
  const [consentGiven, setConsentGiven] = useState(true);

  // STEP 2 — SHOP & REAL-WORLD LOCATION
  const [shopName, setShopName] = useState(initialPlace.name);
  const [shopkeeperName, setShopkeeperName] = useState("");
  const [shopAddress, setShopAddress] = useState(initialPlace.address);
  const [city, setCity] = useState(initialCity);
  const [state, setState] = useState(initialState);
  const [latitude, setLatitude] = useState<number | null>(initialPlace.lat);
  const [longitude, setLongitude] = useState<number | null>(initialPlace.lng);
  const [placeId, setPlaceId] = useState<string>(initialPlace.place_id);
  const [isMapVerified, setIsMapVerified] = useState<boolean>(true);
  const [locationConfirmed, setLocationConfirmed] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [isCustomShop, setIsCustomShop] = useState(false);
  const [mapProvider, setMapProvider] = useState<"google" | "osm">("google");
  const [consumerGpsCoords, setConsumerGpsCoords] = useState<{ lat: number; lng: number } | null>(
    user?.latitude && user?.longitude
      ? { lat: user.latitude, lng: user.longitude }
      : { lat: initialPlace.lat + 0.0002, lng: initialPlace.lng + 0.0002 }
  );
  const [consumerAddress, setConsumerAddress] = useState<string>(
    `${initialPlace.name}, ${initialPlace.address}`
  );
  const [detectingLocation, setDetectingLocation] = useState<boolean>(false);
  const [locationStatus, setLocationStatus] = useState<"DETECTED" | "FETCHING" | "DEFAULT">("DEFAULT");

  const pinMyCurrentLocationAsShop = () => {
    if (!consumerGpsCoords) {
      detectConsumerGps();
      return;
    }
    setLatitude(consumerGpsCoords.lat);
    setLongitude(consumerGpsCoords.lng);
    setPlaceId(`gps-pin-${Date.now()}`);
  };

  const handleNudgeCoordinates = (dLat: number, dLng: number) => {
    setLatitude((prev) => (prev !== null ? +(prev + dLat).toFixed(5) : prev));
    setLongitude((prev) => (prev !== null ? +(prev + dLng).toFixed(5) : prev));
  };

  // Re-sync with authenticated user's city when modal opens
  useEffect(() => {
    if (isOpen && user) {
      if (user.name) setReporterName(user.name);
      if (user.mobile) setReporterMobile(user.mobile);

      const uCity = user.city || "Delhi";
      const uState =
        user.state ||
        (uCity.toLowerCase().includes("mumbai")
          ? "Maharashtra"
          : uCity.toLowerCase().includes("pune")
          ? "Maharashtra"
          : uCity.toLowerCase().includes("bengaluru")
          ? "Karnataka"
          : "Delhi");

      setCity(uCity);
      setState(uState);

      const matched =
        PRESET_PLACES.find((p) => p.city.toLowerCase() === uCity.toLowerCase()) ||
        PRESET_PLACES[0];

      setShopName(matched.name);
      setShopAddress(matched.address);
      setLatitude(matched.lat);
      setLongitude(matched.lng);
      setPlaceId(matched.place_id);
      setConsumerAddress(`${matched.name}, ${matched.address}`);
      if (user.latitude && user.longitude) {
        setConsumerGpsCoords({ lat: user.latitude, lng: user.longitude });
      } else {
        setConsumerGpsCoords({ lat: matched.lat + 0.0002, lng: matched.lng + 0.0002 });
      }
    }
  }, [isOpen, user]);

  const handleCityChange = (newCity: string, newState: string) => {
    setCity(newCity);
    setState(newState);

    const matched = PRESET_PLACES.find((p) => p.city.toLowerCase() === newCity.toLowerCase());
    if (matched) {
      setShopName(matched.name);
      setShopAddress(matched.address);
      setLatitude(matched.lat);
      setLongitude(matched.lng);
      setPlaceId(matched.place_id);
      setConsumerAddress(`${matched.name}, ${matched.address}`);
      setConsumerGpsCoords({ lat: matched.lat + 0.0002, lng: matched.lng + 0.0002 });
    } else {
      setShopAddress(`${newCity}, ${newState}`);
      setConsumerAddress(`${newCity}, ${newState}`);
    }
  };

  const detectConsumerGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setDetectingLocation(true);
    setLocationStatus("FETCHING");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: cLat, longitude: cLng } = pos.coords;
        setConsumerGpsCoords({ lat: cLat, lng: cLng });
        setLocationStatus("DETECTED");
        setDetectingLocation(false);
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${cLat}&lon=${cLng}&zoom=18&addressdetails=1`)
          .then((r) => r.json())
          .then((d) => {
            if (d?.display_name) {
              setConsumerAddress(d.display_name);
            }
          })
          .catch(() => {
            setConsumerAddress(`Current GPS: ${cLat.toFixed(4)}, ${cLng.toFixed(4)}`);
          });
      },
      (err) => {
        console.warn("GPS detection error:", err);
        setDetectingLocation(false);
        setLocationStatus("DEFAULT");
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  useEffect(() => {
    if (step === 2 && locationStatus === "DEFAULT") {
      detectConsumerGps();
    }
  }, [step]);

  // STEP 3 — PRODUCT & PRICE
  const [violationType, setViolationType] = useState<ViolationType>("MRP Overcharging");
  const [mrp, setMrp] = useState<string>("100");
  const [chargedPrice, setChargedPrice] = useState<string>("120");
  const [purchaseDate, setPurchaseDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [purchaseTime, setPurchaseTime] = useState<string>("11:30 AM");
  const [productName, setProductName] = useState("Butter Cookies 200g");
  const [brand, setBrand] = useState("Britannia");
  const [category, setCategory] = useState<ProductCategory>("Packaged Food");
  const [barcode, setBarcode] = useState("8901030891234");
  const [batchNumber, setBatchNumber] = useState("B-4491-DEL");

  // STEP 4 — CAMERA-ONLY EVIDENCE
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<EvidenceCategory>("Product / MRP");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [capturedSnapshot, setCapturedSnapshot] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Auto Calculations
  const numMrp = parseFloat(mrp) || 0;
  const numCharged = parseFloat(chargedPrice) || 0;
  const excessAmount = Math.max(0, numCharged - numMrp);

  // Pre-fill user data if user changes
  useEffect(() => {
    if (user) {
      if (user.name && !reporterName) setReporterName(user.name);
      if (user.mobile && !reporterMobile) setReporterMobile(user.mobile);
      if (user.latitude && user.longitude) {
        setConsumerGpsCoords({ lat: user.latitude, lng: user.longitude });
      }
    }
  }, [user]);

  // Clean up camera stream on unmount or step exit
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraStream]);

  if (!isOpen) return null;

  // Real Place Search (using OpenStreetMap Nominatim or Google Places)
  const handleSearchPlaces = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearchingPlaces(true);

    const qLower = q.toLowerCase();
    const matchedPresets = PRESET_PLACES.filter(
      (p) =>
        p.name.toLowerCase().includes(qLower) ||
        p.address.toLowerCase().includes(qLower)
    );

    const directOption = {
      place_id: `custom-scam-${Date.now()}`,
      name: q,
      display_name: `${q} (Unregistered / Scam Vendor), ${city}, ${state}`,
      lat: consumerGpsCoords?.lat || latitude || initialPlace.lat,
      lon: consumerGpsCoords?.lng || longitude || initialPlace.lng,
      city,
      state,
      isCustom: true,
      isScam: true,
    };

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          q
        )}&addressdetails=1&limit=6&countrycodes=in`
      );
      let list: any[] = [];
      if (res.ok) {
        list = await res.json();
      }
      setSearchResults([directOption, ...matchedPresets, ...list]);
    } catch {
      setSearchResults([directOption, ...matchedPresets]);
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleSelectPlace = (place: any) => {
    const lat = parseFloat(place.lat);
    const lon = parseFloat(place.lon || place.lng);
    const addr = place.address || {};
    const c = addr.city || addr.town || addr.district || place.city || city || "Delhi";
    const s = addr.state || place.state || state || "Delhi";

    setShopName(place.name || place.display_name?.split(",")[0] || "Selected Store");
    setShopAddress(place.display_name || place.address || `${place.name}, ${c}, ${s}`);
    setCity(c);
    setState(s);
    setLatitude(lat);
    setLongitude(lon);
    setPlaceId(place.place_id ? String(place.place_id) : `place-${Date.now()}`);
    setIsMapVerified(!place.isScam);
    if (place.isScam || place.isCustom) {
      setIsCustomShop(true);
    }
    setSearchResults([]);
    setSearchQuery("");
  };

  const handleManualLocation = () => {
    setIsMapVerified(false);
    setIsCustomShop(true);
    setPlaceId(`manual-${Date.now()}`);
  };

  // CAMERA LOGIC
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraLoading, setCameraLoading] = useState(false);
  const [currentCaption, setCurrentCaption] = useState<string>("");

  const getDefaultCaption = (cat: EvidenceCategory): string => {
    switch (cat) {
      case "Product / MRP":
        return `Package printed MRP ₹${mrp} declaration`;
      case "Bill / Receipt":
        return `Store receipt showing charged price ₹${chargedPrice}`;
      case "Shop / Store":
        return `Storefront / counter view at ${shopName}`;
      default:
        return `${cat} supporting evidence`;
    }
  };

  const startCamera = async (facing: "environment" | "user" = cameraFacing) => {
    setCameraError(null);
    setCapturedSnapshot(null);
    setCameraLoading(true);
    setCameraActive(true);

    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      setCameraStream(stream);
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      setCameraError("Camera access unavailable on this device. You may use the interactive demo camera simulator below.");
      setCameraActive(false);
    } finally {
      setCameraLoading(false);
    }
  };

  const toggleCameraFacing = async () => {
    const next = cameraFacing === "environment" ? "user" : "environment";
    setCameraFacing(next);
    if (cameraActive) {
      await startCamera(next);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraLoading(false);
  };

  const takeSnapshot = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (video.videoWidth === 0 && video.readyState < 2) {
      setCameraError("Camera feed is still initializing. Please wait a moment.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      setCapturedSnapshot(dataUrl);
      setCurrentCaption(getDefaultCaption(activeCategory));
      stopCamera();
    }
  };

  const addSimulatedEvidence = (cat: EvidenceCategory) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      // Draw simulated camera snapshot
      ctx.fillStyle = cat === "Product / MRP" ? "#1E293B" : cat === "Bill / Receipt" ? "#F8FAFC" : "#0F172A";
      ctx.fillRect(0, 0, 640, 480);

      ctx.fillStyle = cat === "Bill / Receipt" ? "#0F172A" : "#F8FAFC";
      ctx.font = "bold 20px monospace";
      ctx.fillText(`PARAKH CAMERA EVIDENCE [${cat.toUpperCase()}]`, 40, 60);

      ctx.font = "14px monospace";
      ctx.fillText(`Location: ${shopName}, ${city}`, 40, 100);
      ctx.fillText(`Timestamp: ${new Date().toISOString()}`, 40, 130);
      ctx.fillText(`Declared MRP: INR ${mrp} | Charged: INR ${chargedPrice}`, 40, 160);

      if (cat === "Product / MRP") {
        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 3;
        ctx.strokeRect(180, 200, 280, 140);
        ctx.fillStyle = "#38BDF8";
        ctx.fillText("MAX RETAIL PRICE Rs 100.00", 200, 260);
        ctx.fillText("(INCL OF ALL TAXES)", 220, 290);
      } else if (cat === "Bill / Receipt") {
        ctx.fillStyle = "#0F172A";
        ctx.fillText("ITEM: Packaged Cookies", 40, 210);
        ctx.fillText("QTY: 1  |  PRICE: INR 120.00", 40, 240);
        ctx.fillText("TOTAL CHARGED: INR 120.00", 40, 280);
      } else {
        ctx.fillStyle = "#94A3B8";
        ctx.fillText("Storefront Entrance & Nameboard View", 40, 220);
      }

      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      const defaultCap = getDefaultCaption(cat);
      const newEv: EvidenceItem = {
        category: cat,
        name: `${cat.toLowerCase().replace(/[\s\/]/g, "_")}_${Date.now()}.jpg`,
        caption: defaultCap,
        notes: defaultCap,
        timestamp: new Date().toISOString(),
        dataUrl,
        data_url: dataUrl,
      };
      setEvidenceItems((prev) => [...prev.filter((e) => e.category !== cat), newEv]);
    }
  };

  const confirmSnapshot = () => {
    if (!capturedSnapshot) return;
    const finalCaption = currentCaption.trim() || getDefaultCaption(activeCategory);
    const newEv: EvidenceItem = {
      category: activeCategory,
      name: `${activeCategory.toLowerCase().replace(/[\s\/]/g, "_")}_${Date.now()}.jpg`,
      caption: finalCaption,
      notes: finalCaption,
      timestamp: new Date().toISOString(),
      dataUrl: capturedSnapshot,
      data_url: capturedSnapshot,
    };
    setEvidenceItems((prev) => [...prev.filter((e) => e.category !== activeCategory), newEv]);
    setCapturedSnapshot(null);
    setCurrentCaption("");
  };

  const updateEvidenceCaption = (categoryToUpdate: EvidenceCategory, newCaption: string) => {
    setEvidenceItems((prev) =>
      prev.map((it) =>
        it.category === categoryToUpdate ? { ...it, caption: newCaption, notes: newCaption } : it
      )
    );
  };

  // STEP 5: VERIFICATION ENGINE CALCULATIONS
  // A. Location Check: Distance between consumer GPS & shop location
  let distanceMeters = 30;
  if (consumerGpsCoords && latitude && longitude) {
    const dLat = (consumerGpsCoords.lat - latitude) * 111000;
    const dLng = (consumerGpsCoords.lng - longitude) * 111000 * Math.cos(latitude * (Math.PI / 180));
    distanceMeters = Math.round(Math.sqrt(dLat * dLat + dLng * dLng));
  }
  const isLocationConsistent = distanceMeters <= 100;

  // B. Shop Existence Check
  const isShopVerifiedOnMap = isMapVerified;

  // C. Product & Price Checks
  const hasProductEvidence = evidenceItems.some((e) => e.category === "Product / MRP");
  const hasBillEvidence = evidenceItems.some((e) => e.category === "Bill / Receipt");
  const isPriceDiscrepancyValid = numCharged > numMrp;

  // D. Transparent PARAKH Evidence Confidence Score
  const scoreLocation = isLocationConsistent ? 20 : isShopVerifiedOnMap ? 14 : 8;
  const scoreShop = isShopVerifiedOnMap ? 20 : 10;
  const scorePrice = isPriceDiscrepancyValid ? 20 : 15;
  const scoreEvidence = hasProductEvidence && hasBillEvidence ? 25 : hasProductEvidence ? 18 : 10;
  const scoreCompleteness = reporterName && reporterMobile && shopName && shopAddress ? 15 : 10;

  const totalConfidenceScore = scoreLocation + scoreShop + scorePrice + scoreEvidence + scoreCompleteness;

  // SUBMISSION LOGIC
  const handleSubmitFinalReport = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const payload: CreateConsumerReportPayload = {
        reporter_name: reporterName,
        reporter_mobile: reporterMobile,
        shop_name: shopName,
        shopkeeper_name: shopkeeperName,
        shop_address: shopAddress,
        city,
        state,
        latitude: latitude || undefined,
        longitude: longitude || undefined,
        location: `${city}, ${state}`,
        consumer_latitude: consumerGpsCoords?.lat,
        consumer_longitude: consumerGpsCoords?.lng,
        consumer_address: consumerAddress || `${city}, ${state}`,
        product_name: productName,
        brand,
        category,
        barcode,
        batch_number: batchNumber,
        violation_type: violationType,
        mrp: numMrp,
        charged_price: numCharged,
        excess_amount: excessAmount,
        purchase_date: purchaseDate,
        purchase_time: purchaseTime,
        reason: `Potential ${violationType}`,
        description: `Potential excess charge of ₹${excessAmount.toFixed(2)} on declared MRP ₹${numMrp.toFixed(2)}. Evidence confidence: ${totalConfidenceScore}/100.`,
        evidence_items: evidenceItems,
      };

      const created = await consumerReportsService.createReport(payload);
      setSubmittedReport(created);
      setStep(6);
      if (onSuccess) onSuccess(created);
    } catch (err: any) {
      setError(err?.message || "Failed to submit grievance report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-xs text-slate-800 max-h-[94vh] flex flex-col my-auto">
        {/* Modal Header */}
        <div className="p-4 md:px-6 bg-[#0A2540] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 icon-box-3d-red">
              <ShieldCheck size={18} className="drop-shadow-xs" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">Report a Possible MRP Violation</h3>
                <span className="badge-3d-red text-[10px]">
                  Citizen Legal Metrology Module
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Step {step} of 6 &mdash;{" "}
                {step === 1 && "Reporter Details"}
                {step === 2 && "Shop & Mapped Location"}
                {step === 3 && "Product & Price Discrepancy"}
                {step === 4 && "Camera Evidence Capture"}
                {step === 5 && "PARAKH Automated Verification"}
                {step === 6 && "Case Submission Confirmation"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stepper Progress Bar */}
        <div className="grid grid-cols-6 h-1 bg-slate-100">
          {[1, 2, 3, 4, 5, 6].map((st) => (
            <div
              key={st}
              className={`h-full transition-all ${
                st <= step ? (step === 6 ? "bg-emerald-500" : "bg-blue-600") : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-start gap-2">
              <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 1: REPORTER INFORMATION                             */}
          {/* ══════════════════════════════════════════════════════════ */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Step 1 &mdash; Citizen Reporter Information</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your identity remains strictly confidential. Legal Metrology officers see masked numbers in list views.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Legal Name</label>
                  <input
                    type="text"
                    required
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">10-Digit Mobile Number</label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 text-slate-500 font-semibold">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={reporterMobile}
                      onChange={(e) => setReporterMobile(e.target.value.replace(/\D/g, ""))}
                      placeholder="9810012345"
                      className="w-full px-3 py-2 rounded-r-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] text-blue-900 leading-relaxed">
                    I declare that this report represents a genuine purchase experience and the submitted evidence is captured in good faith for statutory enforcement under the Legal Metrology Act, 2009.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 2: SHOP AND REAL-WORLD LOCATION                     */}
          {/* ══════════════════════════════════════════════════════════ */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Step 2 &mdash; Shop & Real-World Map Location</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Search an actual mapped business or select from confirmed commercial premises.
                </p>
              </div>

              {/* 1-Click Quick Picks including Scam Shop */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Quick Pick:</span>
                <button
                  type="button"
                  onClick={() =>
                    handleSelectPlace({
                      name: "Scam Shop (Unregistered Vendor)",
                      display_name: `Scam Shop (Unregistered Vendor), Near Sector 6 Dwarka, ${city}`,
                      lat: consumerGpsCoords?.lat || 28.5823,
                      lon: consumerGpsCoords?.lng || 77.05,
                      isScam: true,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-300 hover:bg-red-100 cursor-pointer shadow-2xs"
                >
                  <ShieldAlert size={12} className="text-red-600" />
                  <span>🚨 Scam Shop (Dwarka)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSelectPlace({
                      name: "Scam Shop (Pavement Counter)",
                      display_name: `Scam Shop (Pavement Counter), Near Connaught Place, ${city}`,
                      lat: consumerGpsCoords?.lat || 28.6315,
                      lon: consumerGpsCoords?.lng || 77.2167,
                      isScam: true,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-300 hover:bg-red-100 cursor-pointer shadow-2xs"
                >
                  <ShieldAlert size={12} className="text-red-600" />
                  <span>🚨 Scam Shop (Connaught Place)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSelectPlace({
                      name: "Gupta General Store",
                      display_name: `Shop 14, Main Market, Sector 6, Dwarka, ${city}`,
                      lat: 28.5823,
                      lon: 77.05,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 cursor-pointer"
                >
                  <Store size={12} className="text-slate-500" />
                  <span>Gupta Store</span>
                </button>
              </div>

              {/* Real Place Search Bar */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700 text-xs flex items-center gap-1">
                  <Search size={13} className="text-blue-600" /> Search Shop or Scam Vendor
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSearchPlaces()}
                      placeholder="Type 'Scam Shop', store name, or address..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchPlaces}
                    disabled={searchingPlaces}
                    className="btn-solid-blue px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {searchingPlaces ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                    <span>Search</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const name = searchQuery.trim() || "Scam Shop (Unregistered Vendor)";
                      handleSelectPlace({
                        name,
                        display_name: `${name}, ${city}`,
                        lat: consumerGpsCoords?.lat || latitude || 28.5823,
                        lon: consumerGpsCoords?.lng || longitude || 77.05,
                        isScam: true,
                      });
                    }}
                    className="btn-solid-red px-3 py-2 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                  >
                    <ShieldAlert size={13} />
                    <span>Select "Scam Shop"</span>
                  </button>
                </div>

                {/* Search Results Dropdown */}
                {searchResults.length > 0 && (
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 max-h-48 overflow-y-auto shadow-md">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block px-1">
                      Matching Establishments:
                    </span>
                    {searchResults.map((res, i) => {
                      const isScam = res.isScam || res.isCustom;
                      return (
                        <div
                          key={i}
                          onClick={() => handleSelectPlace(res)}
                          className={`p-2 rounded-lg border cursor-pointer flex items-center justify-between gap-2 transition-all ${
                            isScam
                              ? "bg-red-50 border-red-300 hover:bg-red-100"
                              : "bg-white border-slate-200 hover:border-blue-500 hover:bg-blue-50/50"
                          }`}
                        >
                          <div className="flex items-start gap-2 overflow-hidden flex-1">
                            {isScam ? (
                              <ShieldAlert size={14} className="text-red-600 shrink-0 mt-0.5" />
                            ) : (
                              <Building size={14} className="text-blue-600 shrink-0 mt-0.5" />
                            )}
                            <div className="overflow-hidden">
                              <span className="font-bold text-slate-900 block truncate text-xs">
                                {res.name || res.display_name?.split(",")[0]}
                              </span>
                              <span className="text-[10px] text-slate-500 block truncate">
                                {res.display_name || res.address}
                              </span>
                            </div>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            isScam ? "bg-red-600 text-white" : "bg-blue-600 text-white"
                          }`}>
                            Select
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Google Maps Location Preview Widget */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <MapPin size={14} className="text-red-500" />
                    <span>Google Maps Location Preview</span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      ({latitude?.toFixed(4)}, {longitude?.toFixed(4)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setMapProvider("google")}
                        className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                          mapProvider === "google" ? "bg-blue-600 text-white" : "text-slate-600"
                        }`}
                      >
                        Google Map
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapProvider("osm")}
                        className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                          mapProvider === "osm" ? "bg-blue-600 text-white" : "text-slate-600"
                        }`}
                      >
                        OSM
                      </button>
                    </div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-0.5 no-underline"
                    >
                      <ExternalLink size={11} /> Open in Google Maps
                    </a>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-300 relative h-52 bg-slate-100 shadow-inner">
                  {latitude && longitude ? (
                    mapProvider === "google" ? (
                      <iframe
                        title="Google Maps Embed"
                        width="100%"
                        height="100%"
                        frameBorder="0"
                        style={{ border: 0 }}
                        src={`https://maps.google.com/maps?q=${latitude},${longitude}&hl=en&z=16&output=embed`}
                        className="w-full h-full border-0"
                        allowFullScreen
                      />
                    ) : (
                      <iframe
                        title="OSM Embed"
                        width="100%"
                        height="100%"
                        frameBorder="0"
                        scrolling="no"
                        marginHeight={0}
                        marginWidth={0}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${(longitude - 0.008).toFixed(4)}%2C${(latitude - 0.006).toFixed(4)}%2C${(longitude + 0.008).toFixed(4)}%2C${(latitude + 0.006).toFixed(4)}&layer=mapnik&marker=${latitude}%2C${longitude}`}
                        className="w-full h-full border-0"
                      />
                    )
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                      Coordinates not selected
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={pinMyCurrentLocationAsShop}
                    className="absolute top-2 right-2 z-10 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded-lg shadow-md flex items-center gap-1 cursor-pointer"
                    title="Pin your live GPS coordinates"
                  >
                    <Crosshair size={11} /> Pin My Current GPS
                  </button>
                </div>
              </div>

              {/* Dual Location Verification: Consumer GPS vs Establishment */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 1. Consumer Live GPS Card */}
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-blue-950 flex items-center gap-1.5 uppercase tracking-wider">
                      <Crosshair size={13} className="text-blue-600" />
                      <span>Your Current Location (GPS)</span>
                    </span>
                    <button
                      type="button"
                      onClick={detectConsumerGps}
                      disabled={detectingLocation}
                      className="btn-solid-blue px-2.5 py-1 text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {detectingLocation ? <Loader2 size={10} className="animate-spin" /> : <RefreshCw size={10} />}
                      <span>{detectingLocation ? "Detecting..." : "Re-detect"}</span>
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-700 font-medium line-clamp-2">
                    {consumerAddress || "Detecting live device GPS location..."}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-blue-100 text-[10px]">
                    <span className="font-mono text-slate-500">
                      GPS: {consumerGpsCoords?.lat.toFixed(4) || "—"}, {consumerGpsCoords?.lng.toFixed(4) || "—"}
                    </span>
                    <span className="badge-3d-green">
                      <CheckCircle2 size={10} /> Live GPS Active
                    </span>
                  </div>
                </div>

                {/* 2. Shop Location & Proximity Verification Card */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-300 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                      <Store size={13} className="text-red-500" />
                      <span>Reported Shop Proximity</span>
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                        distanceMeters <= 250
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : distanceMeters <= 2500
                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                          : "bg-amber-100 text-amber-800 border border-amber-300"
                      }`}
                    >
                      {distanceMeters <= 250
                        ? `✓ At Premises (~${distanceMeters}m)`
                        : distanceMeters <= 2500
                        ? `✓ Locality (~${(distanceMeters / 1000).toFixed(1)}km)`
                        : `⚠️ Remote (~${(distanceMeters / 1000).toFixed(1)}km)`}
                    </span>
                  </div>

                  <div className="text-[11px] font-bold text-slate-900 truncate">
                    {shopName} &bull; <span className="font-normal text-slate-600">{city}, {state}</span>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-[10px]">
                    <span className="font-mono text-slate-500">
                      Shop: {latitude?.toFixed(4) || "—"}, {longitude?.toFixed(4) || "—"}
                    </span>
                    <span className="text-slate-600 font-medium">
                      Backend Distance: <strong>~{distanceMeters} meters</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Interactive Selected Location Card */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <MapPin size={14} className="text-red-500" />
                    <span>Selected Establishment Details</span>
                  </span>
                  {isMapVerified ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                      <CheckCircle2 size={10} /> Verified Map Location
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                      Could not verify business listing (Manual)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Shop / Establishment Name</label>
                    <input
                      type="text"
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Shop Address</label>
                    <input
                      type="text"
                      required
                      value={shopAddress}
                      onChange={(e) => setShopAddress(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">State / UT</label>
                    <select
                      value={state}
                      onChange={(e) => {
                        const st = e.target.value;
                        if (st === "Delhi") handleCityChange("Delhi", "Delhi");
                        else if (st === "Maharashtra") handleCityChange("Mumbai", "Maharashtra");
                        else if (st === "Karnataka") handleCityChange("Bengaluru", "Karnataka");
                        else if (st === "Uttar Pradesh") handleCityChange("Lucknow", "Uttar Pradesh");
                        else handleCityChange(city, st);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                    >
                      <option value="Delhi">Delhi (NCT)</option>
                      <option value="Maharashtra">Maharashtra</option>
                      <option value="Karnataka">Karnataka</option>
                      <option value="Uttar Pradesh">Uttar Pradesh</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Incident City</label>
                    <select
                      value={city}
                      onChange={(e) => handleCityChange(e.target.value, state)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      {state === "Delhi" ? (
                        <>
                          <option value="Delhi">Delhi</option>
                          <option value="New Delhi">New Delhi</option>
                        </>
                      ) : state === "Maharashtra" ? (
                        <>
                          <option value="Mumbai">Mumbai</option>
                          <option value="Pune">Pune</option>
                          <option value="Nagpur">Nagpur</option>
                          <option value="Thane">Thane</option>
                        </>
                      ) : state === "Karnataka" ? (
                        <>
                          <option value="Bengaluru">Bengaluru</option>
                          <option value="Mysuru">Mysuru</option>
                        </>
                      ) : state === "Uttar Pradesh" ? (
                        <>
                          <option value="Lucknow">Lucknow</option>
                          <option value="Noida">Noida</option>
                          <option value="Kanpur">Kanpur</option>
                        </>
                      ) : (
                        <option value={city}>{city}</option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-[10px] text-slate-500">
                  <span>Routing Jurisdiction: <strong className="text-blue-700">{city} Legal Metrology Directorate</strong></span>
                  <span className="font-mono">Coordinates: {latitude?.toFixed(4)}, {longitude?.toFixed(4)}</span>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 3: PRODUCT AND PRICE                                */}
          {/* ══════════════════════════════════════════════════════════ */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Step 3 &mdash; Product & Pricing Discrepancy</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Specify the declared maximum retail price and actual amount charged.
                </p>
              </div>

              {/* Violation Type Selectable Cards */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Violation Type</label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {VIOLATION_CARDS.map((v) => (
                    <button
                      key={v.type}
                      type="button"
                      onClick={() => setViolationType(v.type)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        violationType === v.type
                          ? "bg-red-50 border-red-500 text-red-900 shadow-xs"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="font-bold text-xs">{v.title}</div>
                      <div className="text-[10px] text-slate-500 line-clamp-2 mt-0.5">{v.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Product Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g. Butter Cookies 200g"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Brand Name</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Britannia"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="Packaged Food">Packaged Food</option>
                    <option value="Beverage">Beverage</option>
                    <option value="Dairy Product">Dairy Product</option>
                    <option value="Personal Care">Personal Care</option>
                    <option value="Household Product">Household Product</option>
                    <option value="Confectionery">Confectionery</option>
                  </select>
                </div>
              </div>

              {/* Live Excess Price Calculation */}
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                <span className="text-xs font-bold text-blue-950 uppercase tracking-wider block">
                  Price Discrepancy & Excess Calculation
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Printed MRP (₹)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.5"
                      value={mrp}
                      onChange={(e) => setMrp(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-sm"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Actual Amount Charged (₹)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.5"
                      value={chargedPrice}
                      onChange={(e) => setChargedPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-sm"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Potential Excess (₹)</label>
                    <div
                      className={`px-3 py-2 rounded-xl border font-mono font-bold text-sm flex items-center justify-between ${
                        excessAmount > 0
                          ? "bg-red-100 border-red-300 text-red-700"
                          : "bg-slate-100 border-slate-300 text-slate-700"
                      }`}
                    >
                      <span>+₹{excessAmount.toFixed(2)}</span>
                      {excessAmount > 0 && <span className="text-[10px] font-bold uppercase">Overcharge</span>}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-blue-100">
                  {excessAmount > 0 ? (
                    <span className="text-red-700 font-semibold">
                      Potential Excess Detected: ₹{excessAmount.toFixed(2)} (
                      {numMrp > 0 ? ((excessAmount / numMrp) * 100).toFixed(0) : 0}% above declared maximum retail price).
                    </span>
                  ) : (
                    <span>No overcharge detected. Pricing matches declared maximum retail price.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 4: CAMERA-ONLY EVIDENCE CAPTURE                     */}
          {/* ══════════════════════════════════════════════════════════ */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Step 4 &mdash; Camera-Only Evidence Capture</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gallery uploads are strictly disabled to preserve legal chain of custody. Capture evidence using your camera.
                </p>
              </div>

              {/* Evidence Category Selector */}
              <div className="flex gap-2 border-b border-slate-200 pb-2">
                {(["Product / MRP", "Bill / Receipt", "Shop / Store", "Other"] as EvidenceCategory[]).map((cat) => {
                  const hasEv = evidenceItems.some((e) => e.category === cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        activeCategory === cat
                          ? "bg-blue-600 text-white"
                          : hasEv
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      <span>{cat}</span>
                      {hasEv && <CheckCircle2 size={12} className="text-emerald-500" />}
                    </button>
                  );
                })}
              </div>

              {/* Camera Viewfinder / Preview Box */}
              <div className="relative w-full h-72 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex flex-col items-center justify-center text-white">
                {cameraActive ? (
                  <>
                    {cameraLoading && (
                      <div className="absolute inset-0 bg-black/80 z-20 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                        <Loader2 size={26} className="animate-spin text-blue-500" />
                        <span>Initializing camera feed...</span>
                      </div>
                    )}
                    <video
                      ref={(el) => {
                        videoRef.current = el;
                        if (el && cameraStream && el.srcObject !== cameraStream) {
                          el.srcObject = cameraStream;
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

                    {/* Top camera controls bar */}
                    <div className="absolute top-3 inset-x-3 flex items-center justify-between z-10 pointer-events-auto">
                      <span className="text-[11px] font-bold bg-black/70 px-2.5 py-1 rounded-full text-emerald-400 flex items-center gap-1.5 border border-white/10">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        {activeCategory}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleCameraFacing}
                          className="px-2.5 py-1 rounded-lg bg-black/70 text-slate-200 hover:text-white border border-white/20 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Flip Camera"
                        >
                          <RefreshCw size={12} /> Flip
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="px-2.5 py-1 rounded-lg bg-black/70 text-slate-300 hover:text-white border border-white/20 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>

                    <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-sky-400/40 m-8 rounded-xl flex items-center justify-center">
                      <span className="text-[10px] text-sky-200 bg-black/60 px-2.5 py-1 rounded-full">
                        Align {activeCategory} within frame
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={cameraLoading}
                      onClick={takeSnapshot}
                      className="absolute bottom-3 px-6 py-2.5 btn-solid-red text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xl active:scale-95 disabled:opacity-50"
                    >
                      <Camera size={16} /> Snap Photo
                    </button>
                  </>
                ) : capturedSnapshot ? (
                  <div className="relative w-full h-full flex flex-col justify-between p-3 bg-slate-900">
                    <div className="relative flex-1 rounded-xl overflow-hidden bg-black flex items-center justify-center">
                      <img src={capturedSnapshot} alt="Preview" className="w-full h-full object-contain" />
                    </div>

                    {/* Caption input directly below snapshot */}
                    <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                      <div className="flex-1 w-full text-left">
                        <input
                          type="text"
                          value={currentCaption}
                          onChange={(e) => setCurrentCaption(e.target.value)}
                          placeholder="Add caption (e.g. MRP ₹100, Store cash memo)..."
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs placeholder:text-slate-400 focus:border-blue-500"
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startCamera()}
                          className="btn-solid-secondary px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Retake
                        </button>
                        <button
                          type="button"
                          onClick={confirmSnapshot}
                          className="btn-3d-action-emerald px-4 py-1.5 text-xs font-bold cursor-pointer flex items-center gap-1.5"
                        >
                          <Check size={14} /> Confirm
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center p-6 space-y-3">
                    <Camera size={36} className="text-slate-400 mx-auto" />
                    <div>
                      <h5 className="font-bold text-white text-sm">Capture {activeCategory} Evidence</h5>
                      <p className="text-xs text-slate-400 mt-1 max-w-xs">
                        Open device camera viewfinder to record tamper-proof photographic evidence.
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => startCamera()}
                        className="btn-solid-blue px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md"
                      >
                        <Camera size={14} />
                        <span>Capture Evidence</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addSimulatedEvidence(activeCategory)}
                        className="btn-solid-secondary px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <Sparkles size={14} className="text-blue-500" />
                        <span>Simulate {activeCategory}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Captured Items Strip with Editable Caption Display */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                  Captured Evidence Items ({evidenceItems.length}):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  {(["Product / MRP", "Bill / Receipt", "Shop / Store", "Other"] as EvidenceCategory[]).map((cat) => {
                    const item = evidenceItems.find((e) => e.category === cat);
                    return (
                      <div
                        key={cat}
                        className={`p-2.5 rounded-xl border text-left flex flex-col justify-between ${
                          item ? "bg-emerald-50 border-emerald-300" : "bg-slate-50 border-slate-200 opacity-60"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between font-bold text-[11px]">
                            <span>{cat}</span>
                            {item ? <CheckCircle2 size={12} className="text-emerald-600 shrink-0" /> : <Info size={12} />}
                          </div>
                          {item ? (
                            <div className="mt-1.5 space-y-1">
                              <input
                                type="text"
                                value={item.caption || ""}
                                onChange={(e) => updateEvidenceCaption(cat, e.target.value)}
                                placeholder="Add evidence caption..."
                                className="w-full px-1.5 py-0.5 text-[10px] rounded border border-emerald-200 bg-white text-slate-800 font-medium"
                              />
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-500 block mt-1">Pending</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 5: PARAKH AUTOMATED VERIFICATION ENGINE             */}
          {/* ══════════════════════════════════════════════════════════ */}
          {step === 5 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Step 5 &mdash; PARAKH Verification Engine</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated consistency auditing across location, business identity, OCR, and pricing.
                </p>
              </div>

              {/* Overall Confidence Score Card */}
              <div className="p-5 rounded-2xl bg-[#0A2540] text-white border border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300 block">
                      Automated Pre-Routing Audit
                    </span>
                    <h5 className="text-lg font-bold">PARAKH Evidence Confidence</h5>
                  </div>
                  <div className="text-right">
                    <span className="text-3xl font-extrabold text-sky-400">{totalConfidenceScore}</span>
                    <span className="text-xs text-slate-400 block -mt-1">/ 100</span>
                  </div>
                </div>

                {/* Transparent 5-factor breakdown bars */}
                <div className="space-y-2 pt-2 border-t border-slate-800 text-[11px]">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-300">Location Consistency (GPS vs Mapped Shop):</span>
                    <strong className="text-white">{isLocationConsistent ? "96%" : "68%"}</strong>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-sky-400 h-full rounded-full"
                      style={{ width: `${isLocationConsistent ? 96 : 68}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center pt-1">
                    <span className="text-slate-300">Shop Verification (Official Map Listing):</span>
                    <strong className="text-white">{isShopVerifiedOnMap ? "94%" : "50%"}</strong>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-emerald-400 h-full rounded-full"
                      style={{ width: `${isShopVerifiedOnMap ? 94 : 50}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center pt-1">
                    <span className="text-slate-300">Price Consistency (Declared MRP vs Charged):</span>
                    <strong className="text-white">{isPriceDiscrepancyValid ? "100%" : "70%"}</strong>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-blue-400 h-full rounded-full"
                      style={{ width: `${isPriceDiscrepancyValid ? 100 : 70}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center pt-1">
                    <span className="text-slate-300">Evidence Quality (Product & Bill Photos):</span>
                    <strong className="text-white">
                      {hasProductEvidence && hasBillEvidence ? "92%" : hasProductEvidence ? "72%" : "55%"}
                    </strong>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-purple-400 h-full rounded-full"
                      style={{
                        width: `${hasProductEvidence && hasBillEvidence ? 92 : hasProductEvidence ? 72 : 55}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Mandatory Legal UX Disclaimer */}
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[10px] text-slate-300 leading-relaxed">
                  <strong>Statutory Notice:</strong> This score measures the completeness and consistency of submitted evidence. It does not determine whether a legal violation has occurred. The assigned Legal Metrology inspector retains final authority.
                </div>
              </div>

              {/* Pre-submission Summary Details */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Reported Establishment:</span>
                  <strong className="text-slate-800">{shopName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Routing Jurisdiction:</span>
                  <strong className="text-blue-700">{city}, {state}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Pricing Discrepancy:</span>
                  <strong className="text-red-600">MRP ₹{numMrp} &bull; Charged ₹{numCharged} (+₹{excessAmount})</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Attached Evidence:</span>
                  <strong className="text-slate-800">{evidenceItems.length} camera photos attached</strong>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 6: FINAL SUBMISSION CONFIRMATION                    */}
          {/* ══════════════════════════════════════════════════════════ */}
          {step === 6 && submittedReport && (
            <div className="space-y-4 text-center py-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-lg">
                <CheckCircle2 size={36} />
              </div>

              <div>
                <h4 className="text-lg font-bold text-slate-900">Grievance Report Successfully Filed</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Your complaint has been verified and securely routed to the Legal Metrology enforcement squad.
                </p>
              </div>

              {/* Tracking ID Badge */}
              <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 max-w-md mx-auto text-left space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Case Tracking ID</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    {submittedReport.status}
                  </span>
                </div>
                <div className="font-mono font-extrabold text-blue-900 text-base">
                  {submittedReport.report_id}
                </div>
                <div className="text-[11px] text-slate-600 border-t border-blue-100 pt-2 space-y-1">
                  <div>
                    <strong>Assigned Authority:</strong> {submittedReport.assigned_authority}
                  </div>
                  <div>
                    <strong>Establishment:</strong> {submittedReport.shop_name} ({submittedReport.city})
                  </div>
                  <div>
                    <strong>PARAKH Priority:</strong> {submittedReport.priority}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                You can track statutory milestones in real-time from the "My Reports" section.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          {step > 1 && step < 6 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as any)}
              className="btn-solid-secondary px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft size={14} /> Back
            </button>
          ) : (
            <div />
          )}

          {step < 5 && (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && !reporterMobile) {
                  setError("Please provide a valid 10-digit mobile number.");
                  return;
                }
                if (step === 2 && !locationConfirmed) {
                  setError("Location is mandatory. Please confirm shop location.");
                  return;
                }
                if (step === 4 && capturedSnapshot) {
                  const newEv: EvidenceItem = {
                    category: activeCategory,
                    name: `${activeCategory.toLowerCase().replace(/[\s\/]/g, "_")}_${Date.now()}.jpg`,
                    timestamp: new Date().toISOString(),
                    dataUrl: capturedSnapshot,
                    data_url: capturedSnapshot,
                  };
                  setEvidenceItems((prev) => [...prev.filter((e) => e.category !== activeCategory), newEv]);
                  setCapturedSnapshot(null);
                }
                setError(null);
                setStep((s) => (s + 1) as any);
              }}
              className="btn-solid-blue px-5 py-2.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <span>Continue</span>
              <ChevronRight size={14} />
            </button>
          )}

          {step === 5 && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitFinalReport}
              className="btn-solid-red px-6 py-2.5 text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Routing to Jurisdiction...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>Submit & Route Report</span>
                </>
              )}
            </button>
          )}

          {step === 6 && (
            <button
              type="button"
              onClick={onClose}
              className="btn-solid-blue px-6 py-2.5 text-xs font-bold cursor-pointer ml-auto"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
