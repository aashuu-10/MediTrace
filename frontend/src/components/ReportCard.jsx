import { useEffect, useState } from "react";
import { reportPack } from "../api";

export default function ReportCard({ t, serial, city, coords }) {
  const [serialInput, setSerialInput] = useState(serial);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState(null); // { type: "ok" | "error", text }

  // When the user checks a new pack, fill in its serial
  useEffect(() => {
    if (serial) setSerialInput(serial);
  }, [serial]);

  async function send() {
    setSending(true);
    setMsg(null);
    try {
      await reportPack({
        serial: serialInput.trim(),
        city,
        lat: coords.lat,
        lng: coords.lng,
        note: note.trim(),
        photo,
      });
      setMsg({ type: "ok", text: t.reportSent });
      setNote("");
      setPhoto(null);
    } catch (e) {
      setMsg({ type: "error", text: e.network ? t.reportOffline : e.message });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card">
      <h3>{t.reportTitle}</h3>
      <p className="hint">{t.reportNote}</p>

      <label htmlFor="serial">{t.serial}</label>
      <input
        id="serial"
        className="input"
        value={serialInput}
        onChange={(e) => setSerialInput(e.target.value)}
        autoComplete="off"
      />

      <label htmlFor="note">{t.note}</label>
      <textarea
        id="note"
        className="textarea"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <label htmlFor="report-photo">{t.photo}</label>
      <input
        id="report-photo"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => setPhoto(e.target.files?.[0] || null)}
      />

      {msg && <div className={`banner ${msg.type === "ok" ? "ok" : "error"}`}>{msg.text}</div>}

      <button className="btn secondary block" disabled={sending} onClick={send}>
        {sending ? t.sending : t.reportBtn}
      </button>
    </section>
  );
}