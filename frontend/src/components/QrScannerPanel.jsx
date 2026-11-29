import { useEffect, useRef, useState } from "react";
import { FiCamera, FiCheckCircle, FiRefreshCw, FiXCircle } from "react-icons/fi";
import api from "../services/api";
import Button from "./ui/Button";
import Badge from "./ui/Badge";
import { errorText } from "../utils/response";

export default function QrScannerPanel({ onScanned }) {
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cooldownRef = useRef(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => stopCamera, []);

  const submitScan = async (rawValue) => {
    const cleaned = String(rawValue || "").trim();
    if (!cleaned || scanning) return;
    setScanning(true);
    setErr("");
    try {
      const { data } = await api.post("attendance/qr-scan/", { qr_code: cleaned });
      setResult(data);
      setCode("");
      onScanned?.(data);
    } catch (e) {
      setResult(null);
      setErr(errorText(e, "Could not process QR check-in/out."));
    } finally {
      setScanning(false);
    }
  };

  const startWebcam = async () => {
    setErr("");
    if (typeof window === "undefined" || !("BarcodeDetector" in window)) {
      setErr("Live webcam QR detection requires Chrome/Edge with BarcodeDetector. You can still use a USB QR scanner or paste a code below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setErr("Webcam access was denied or unavailable.");
    }
  };

  useEffect(() => {
    if (!cameraActive || typeof window === "undefined" || !("BarcodeDetector" in window)) return;
    const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    let active = true;

    const timer = setInterval(async () => {
      if (!active || !videoRef.current || cooldownRef.current) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length > 0 && codes[0].rawValue) {
          cooldownRef.current = true;
          await submitScan(codes[0].rawValue);
          setTimeout(() => { cooldownRef.current = false; }, 3000);
        }
      } catch {
        // Ignore transient detection frame errors
      }
    }, 350);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [cameraActive]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="rounded-2xl border border-[#e8ede9] bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#3a7c59]">
            Shared Gym Desk Kiosk
          </p>
          <h3 className="text-lg font-extrabold text-[#1a251e]">
            Member QR Entry & Exit Scanner
          </h3>
          <p className="text-xs text-[#64748b]">
            Scan a member&apos;s unique QR pass on arrival to check in, and again when leaving to check out.
          </p>
        </div>
        {cameraActive ? (
          <Button variant="secondary" onClick={stopCamera}>
            Stop Camera
          </Button>
        ) : (
          <Button variant="secondary" onClick={startWebcam}>
            <FiCamera size={15} /> Open Webcam
          </Button>
        )}
      </div>

      {cameraActive && (
        <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-black max-w-md">
          <video ref={videoRef} className="w-full h-56 object-cover" muted playsInline />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitScan(code);
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Focus here for USB QR scanner, or paste FITSPHERE-MEMBER:..."
          className="flex-1 min-w-[240px] rounded-xl border border-[#d6dfd9] bg-[#f8faf9] px-3.5 py-2.5 text-sm text-[#1a251e] outline-none focus:border-[#3a7c59]"
        />
        <Button type="submit" disabled={scanning || !code.trim()}>
          {scanning ? <FiRefreshCw className="animate-spin" size={15} /> : null}
          {scanning ? "Verifying..." : "Scan QR"}
        </Button>
      </form>

      {result && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#bfe3ce] bg-[#edf7f1] px-4 py-3 text-sm text-[#1f5135]">
          <div className="flex items-center gap-2">
            <FiCheckCircle size={18} />
            <span className="font-semibold">{result.message}</span>
          </div>
          <Badge variant={result.action === "check_out" ? "teal" : result.action === "cooldown" ? "amber" : "green"}>
            {result.action === "check_out" ? "Checked Out" : result.action === "cooldown" ? "Cooldown" : "Checked In"}
          </Badge>
        </div>
      )}

      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <FiXCircle size={18} />
          <span>{err}</span>
        </div>
      )}
    </div>
  );
}
