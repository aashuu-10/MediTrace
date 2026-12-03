import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

const CONFIG = { fps: 10, qrbox: { width: 240, height: 240 } };

// Tries the back camera first. Laptops usually have only a front camera, so fall back to that.
async function startCamera(scanner, onDecode) {
  try {
    await scanner.start({ facingMode: "environment" }, CONFIG, onDecode, () => {});
  } catch {
    await scanner.start({ facingMode: "user" }, CONFIG, onDecode, () => {});
  }
}

export default function Scanner({ t, onScan, onClose }) {
  const doneRef = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const scanner = new Html5Qrcode("live-qr-reader");
    doneRef.current = false;

    const onDecode = (text) => {
      if (doneRef.current) return; // ignore repeated reads of the same code
      doneRef.current = true;
      onScan(text);
    };

    startCamera(scanner, onDecode).catch(() => setError(t.cameraFail));

    // When this screen closes, turn the camera off
    return () => {
      if (scanner.isScanning) {
        scanner.stop().then(() => scanner.clear()).catch(() => {});
      }
    };
  }, []);

  return (
    <div className="scanner">
      <div id="live-qr-reader" className="scanner-box" />
      {error && <div className="banner error">{error}</div>}
      <button type="button" className="btn secondary block" onClick={onClose}>
        {t.cancel}
      </button>
    </div>
  );
}

// Reads a QR code from a picture file and returns its text
export async function decodeQrFile(file) {
  const holder = document.createElement("div");
  holder.id = `qr-file-${Date.now()}`;
  holder.style.display = "none";
  document.body.appendChild(holder);

  const scanner = new Html5Qrcode(holder.id);
  try {
    return await scanner.scanFile(file, false);
  } finally {
    try {
      scanner.clear();
    } catch {
      // nothing to clear
    }
    holder.remove();
  }
}