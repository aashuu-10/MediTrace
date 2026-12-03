import { useEffect, useState } from "react";
import Scanner, { decodeQrFile } from "./Scanner";
import { parseQr } from "../utils";

export default function VerifyForm({ t, busy, city, setCity, onCheck }) {
  const [qr, setQr] = useState("");
  const [seal, setSeal] = useState("");
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  // Show a preview of the chosen photo
  useEffect(() => {
    if (!photo) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // Reads the QR code from an uploaded picture
  async function handleQrImage(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets you choose the same file again later
    if (!file) return;

    setError("");
    try {
      setQr(await decodeQrFile(file));
    } catch {
      setError(t.qrImageFail);
    }
  }

  // Checks the QR format, then passes everything to the main screen
  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!parseQr(qr)) {
      setError(t.badQr);
      return;
    }
    onCheck({ qr: qr.trim(), seal: seal.trim().toUpperCase(), photo });
  }

  return (
    <form className="card" onSubmit={handleSubmit}>
      {scanning ? (
        <Scanner
          t={t}
          onScan={(text) => {
            setQr(text);
            setScanning(false);
          }}
          onClose={() => setScanning(false)}
        />
      ) : (
        <button
          type="button"
          className="btn primary block"
          style={{ marginTop: 0 }}
          onClick={() => setScanning(true)}
        >
          📷 {t.scan}
        </button>
      )}

      <label htmlFor="upload-qr">{t.uploadQr}</label>
      <input id="upload-qr" type="file" accept="image/*" onChange={handleQrImage} />

      <label htmlFor="qr">{t.qr}</label>
      <input
        id="qr"
        className="input"
        value={qr}
        onChange={(e) => setQr(e.target.value)}
        placeholder="MT|serial|signature"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      <p className="hint">{t.qrHint}</p>

      <label htmlFor="seal">{t.seal}</label>
      <input
        id="seal"
        className="input"
        value={seal}
        onChange={(e) => setSeal(e.target.value)}
        maxLength={12}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
      />
      <p className="hint">{t.sealHint}</p>

      <label htmlFor="photo">{t.photo}</label>
      <input
        id="photo"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => setPhoto(e.target.files?.[0] || null)}
      />
      {previewUrl && <img className="preview" src={previewUrl} alt="Pack preview" />}

      <label htmlFor="city">{t.city}</label>
      <input
        id="city"
        className="input"
        value={city}
        onChange={(e) => setCity(e.target.value)}
      />

      {error && <div className="banner error">{error}</div>}

      <button type="submit" className="btn primary block" disabled={busy}>
        {busy ? t.checking : t.check}
      </button>
    </form>
  );
}