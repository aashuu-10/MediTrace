import { useEffect, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  ApiError,
  createBatch,
  getHotspots,
  listBatches,
  managerLogin,
  recallBatch,
  recordHandover,
  reportPack,
  verifyPack,
} from "./api";

const SESSION_KEY = "meditrace.session";

const DEMO_ACCOUNTS = [
  { label: "Manufacturer", user: "maker", pass: "maker123" },
  { label: "Distributor", user: "distro", pass: "distro123" },
  { label: "Pharmacy", user: "pharma", pass: "pharma123" },
  { label: "Regulator", user: "regulator", pass: "reg123" },
];

const ROLE_NAMES = {
  manufacturer: "Manufacturer",
  distributor: "Distributor",
  pharmacy: "Pharmacy",
  regulator: "Regulator",
  unknown: "Account",
};

const VERDICTS = {
  GREEN: { cls: "green", icon: "✓", title: "GENUINE" },
  RED: { cls: "red", icon: "✕", title: "DO NOT USE" },
  AMBER: { cls: "amber", icon: "!", title: "INCONCLUSIVE" },
};

// Approximate positions on the simple map (percent from left and top)
const PIN_POSITIONS = {
  darjeeling: [18, 22],
  siliguri: [26, 40],
  jalpaiguri: [44, 60],
  guwahati: [60, 30],
  kolkata: [72, 58],
  patna: [52, 80],
};

// Turns the role text from the server into one of four names
function normalizeRole(role) {
  const r = String(role || "").toLowerCase();
  if (r.includes("manu") || r.includes("maker")) return "manufacturer";
  if (r.includes("distr")) return "distributor";
  if (r.includes("pharm")) return "pharmacy";
  if (r.includes("reg")) return "regulator";
  return "unknown";
}

// Turns an error into a short message for the user
function explain(err) {
  if (err instanceof ApiError && err.network) {
    return "Cannot reach the MediTrace server. Check the Wi-Fi and that the backend is running.";
  }
  if (err instanceof ApiError && err.status === 401) {
    return "Wrong username or password.";
  }
  return err?.message || "Something went wrong.";
}

// A MediTrace code looks like MT|serial|signature
function parseQr(text) {
  const parts = String(text || "").trim().split("|");
  if (parts.length >= 3 && parts[0] === "MT") {
    return { serial: parts[1] };
  }
  return null;
}

// Capsules and tablets floating in the background
function Deco() {
  return (
    <div className="deco" aria-hidden="true">
      <span className="capsule c1" />
      <span className="capsule c2" />
      <span className="capsule c3" />
      <span className="tablet t1" />
      <span className="tablet t2" />
      <span className="tablet t3" />
    </div>
  );
}

function Header({ title, dark, right }) {
  return (
    <header className={`topbar ${dark ? "dark" : ""}`}>
      <h1>{title}</h1>
      {right}
    </header>
  );
}

function Viewfinder({ children }) {
  return (
    <div className="viewfinder">
      {children}
      <span className="corner tl" />
      <span className="corner tr" />
      <span className="corner bl" />
      <span className="corner br" />
      <span className="scan-line" />
    </div>
  );
}

// ---------- Login ----------

function Login({ onLogin, onGuest }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await managerLogin(username.trim(), password);
      onLogin({ token: res.access_token, role: res.role, username: username.trim() });
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="login-hero">
        <div className="logo-big">💊</div>
        <h1>MediTrace</h1>
        <p>Know your medicine's reality</p>
      </div>

      <form className="card login-card" onSubmit={submit}>
        <h2>Sign in</h2>
        <p className="muted">For manufacturers, distributors, pharmacies and regulators.</p>

        <label className="field">Username</label>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
        />

        <label className="field">Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />

        {error && <div className="alert">{error}</div>}

        <button className="btn" disabled={busy || !username || !password}>
          {busy ? "Signing in..." : "Sign in"}
        </button>

        <p className="muted">Demo accounts (tap to fill in):</p>
        <div className="demo-row">
          {DEMO_ACCOUNTS.map((d) => (
            <button
              key={d.user}
              type="button"
              onClick={() => {
                setUsername(d.user);
                setPassword(d.pass);
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </form>

      <div className="card">
        <button className="btn-outline" onClick={onGuest}>
          📷 Check a pack without signing in
        </button>
      </div>

      <p className="footnote">Prototype. Data is simulated.</p>
    </>
  );
}

// ---------- Camera QR scanner ----------

function CameraScanner({ onFound, onCancel }) {
  const [error, setError] = useState("");

  useEffect(() => {
    const scanner = new Html5Qrcode("qr-reader");
    let finished = false;

    async function stopAndClear() {
      try {
        await scanner.stop();
      } catch {
        // Not running, nothing to stop
      }
      try {
        scanner.clear();
      } catch {
        // Already cleared
      }
    }

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (text) => {
          if (finished) return;
          finished = true;
          stopAndClear().then(() => onFound(text));
        },
        () => {}
      )
      .catch(() => {
        setError("Camera not available. Allow camera access, or upload a photo of the QR instead.");
      });

    return () => {
      finished = true;
      stopAndClear();
    };
  }, []);

  return (
    <>
      <Viewfinder>
        <div id="qr-reader" className="qr-reader" />
      </Viewfinder>
      {error && <div className="alert">{error}</div>}
      <button className="btn-ghost-dark" onClick={onCancel}>
        Stop camera
      </button>
    </>
  );
}

// ---------- Scan QR section (QR, photo, seal, then result) ----------

function ScanTab({ onReport }) {
  const [step, setStep] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [qr, setQr] = useState("");
  const [photo, setPhoto] = useState(null);
  const [seal, setSeal] = useState("");
  const [city, setCity] = useState("");
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [showJourney, setShowJourney] = useState(false);

  const serial = parseQr(qr)?.serial || "";

  function reset() {
    setStep(1);
    setScanning(false);
    setQr("");
    setPhoto(null);
    setSeal("");
    setCity("");
    setManual(false);
    setError("");
    setResult(null);
    setShowJourney(false);
  }

  function goNextFromQr() {
    if (!parseQr(qr)) {
      setError("That code does not look like a MediTrace code (MT|serial|signature).");
      return;
    }
    setError("");
    setStep(2);
  }

  async function scanImage(file) {
    if (!file) return;
    setError("");
    const scanner = new Html5Qrcode("qr-hidden");
    try {
      const text = await scanner.scanFile(file, false);
      setQr(text.trim());
    } catch {
      setError("No QR code found in that photo. Try a clearer photo.");
    } finally {
      try {
        scanner.clear();
      } catch {
        // Nothing to clear
      }
    }
  }

  async function verify() {
    setBusy(true);
    setError("");
    try {
      const res = await verifyPack({ qr, seal: seal.trim(), city: city.trim(), photo });
      setResult(res);
      setShowJourney(false);
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <ResultView
        result={result}
        serial={serial}
        showJourney={showJourney}
        onToggleJourney={() => setShowJourney(!showJourney)}
        onReport={() => onReport(serial)}
        onAgain={reset}
      />
    );
  }

  return (
    <>
      <Header title="Scan QR" dark />

      <div className="dark-screen">
        <div className="steps">
          {[
            ["1", "QR"],
            ["2", "Photo"],
            ["3", "Seal"],
          ].map(([n, label]) => (
            <button
              key={n}
              className={`step ${step === Number(n) ? "on" : ""}`}
              onClick={() => setStep(Number(n))}
            >
              {n} {label}
            </button>
          ))}
        </div>

        {step === 1 && (
          <>
            {scanning ? (
              <CameraScanner
                onFound={(text) => {
                  setQr(text.trim());
                  setScanning(false);
                }}
                onCancel={() => setScanning(false)}
              />
            ) : (
              <Viewfinder>
                <div className="vf-icon">📷</div>
              </Viewfinder>
            )}

            <div id="qr-hidden" hidden />

            <p className="scan-text">Point the camera at the QR on the pack</p>

            {qr && serial ? (
              <div className="pill-wide">✓ QR read | Serial {serial}</div>
            ) : (
              <p className="muted">Scan it, upload a photo of the QR, or type the code.</p>
            )}

            {!scanning && (
              <button className="btn" onClick={() => setScanning(true)}>
                📷 Scan QR with camera
              </button>
            )}

            <label className="file-btn">
              Upload QR photo
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => scanImage(e.target.files?.[0])}
              />
            </label>

            <button className="btn-ghost-dark" onClick={() => setManual(!manual)}>
              Enter code manually
            </button>

            {manual && (
              <input
                placeholder="MT|serial|signature"
                value={qr}
                onChange={(e) => setQr(e.target.value)}
              />
            )}

            <button className="btn" disabled={!qr} onClick={goNextFromQr}>
              Next
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <div className="photo-box">
              💊
              <div className="muted">
                {photo
                  ? `Photo ready: ${photo.name}`
                  : "Take a clear photo of the pack in good light. You can skip this step."}
              </div>
            </div>

            <label className="file-btn">
              📸 Take photo of the pack
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => setPhoto(e.target.files?.[0] || null)}
              />
            </label>

            <button className="btn" onClick={() => setStep(3)}>
              {photo ? "Next" : "Skip photo"}
            </button>
            <button className="btn-ghost-dark" onClick={() => setStep(1)}>
              Back
            </button>
          </>
        )}

        {step === 3 && (
          <>
           <p className="info">Scratch the silver sticker on the box to reveal the code. Enter it here.</p> <label>Seal code (from the scratch panel)</label>
            <input
              value={seal}
              onChange={(e) => setSeal(e.target.value)}
              placeholder="Type the code under the scratch panel"
            />
            <p className="muted">Works only once. Scratch the panel to reveal it.</p>

            <label>Your city</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Siliguri"
            />

            <button className="btn" disabled={busy} onClick={verify}>
              {busy ? "Checking..." : "Verify pack"}
            </button>
            <button className="btn-ghost-dark" onClick={() => setStep(2)}>
              Back
            </button>
          </>
        )}

        {error && <div className="alert">{error}</div>}
      </div>
    </>
  );
}

// ---------- Result screen (GENUINE / DO NOT USE / INCONCLUSIVE) ----------

function ResultView({ result, serial, showJourney, onToggleJourney, onReport, onAgain }) {
  const v = VERDICTS[result.verdict] || VERDICTS.AMBER;
  const score = Math.max(0, Math.min(100, Number(result.score) || 0));
  const layers = result.layers || [];
  const journey = result.journey || [];

  return (
    <>
      <div className={`hero ${v.cls}`}>
        <div className="hero-icon">{v.icon}</div>
        <h2>{v.title}</h2>
        <div className="score">Trust Score {score} / 100</div>
        <div className="bar">
          <div style={{ width: `${score}%` }} />
        </div>
      </div>

      <div className={`summary ${v.cls}`}>{result.summary || "Check complete."}</div>

      <div className="card">
        {layers.length === 0 && (
          <p className="muted">No detailed checks were returned for this pack.</p>
        )}
        {layers.map((l, i) => {
          const st = String(l.status || "").toUpperCase();
          const cls = st === "PASS" ? "ok" : st === "FAIL" ? "bad" : "warn";
          const icon = st === "PASS" ? "✓" : st === "FAIL" ? "✕" : "!";
          return (
            <div className="check" key={i}>
              <span>
                <span className={`dot ${cls}`}>{icon}</span>
                {l.name || l.layer || "Check"}
              </span>
              <span className={`val ${cls}`}>{l.detail || l.message || st}</span>
            </div>
          );
        })}
      </div>

      {showJourney && (
        <div className="card">
          <h2>Pack journey</h2>
          {journey.length === 0 ? (
            <p className="muted">No journey record found for this pack.</p>
          ) : (
            <div className="timeline">
              {journey.map((j, i) => (
                <div className="tl-item" key={i}>
                  <span className="tl-dot">✓</span>
                  <strong>
                    {j.step || j.stage || j.name || "Step"}
                    {j.location ? ` | ${j.location}` : ""}
                  </strong>
                  <div className="muted">{j.time || j.timestamp || j.received_at || ""}</div>
                  <div className="signed">
                    {j.signed_by ? `Signed by ${j.signed_by}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="muted">{journey.length} linked records</div>
        </div>
      )}

      <div className="result-actions">
        <button className="btn" onClick={onToggleJourney}>
          {showJourney ? "Hide pack journey" : "View pack journey"}
        </button>
        <button className="btn-outline" onClick={onReport} disabled={!serial}>
          Report a problem
        </button>
        <button className="btn-link" onClick={onAgain}>
          Check another pack
        </button>
      </div>
    </>
  );
}

// ---------- Report suspect section ----------

function ReportTab({ initialSerial }) {
  const [serial, setSerial] = useState(initialSerial || "");
  const [city, setCity] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!serial.trim()) {
      setError("Enter the serial number printed on the pack, or scan it first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await reportPack({
        serial: serial.trim(),
        city: city.trim(),
        note: note.trim(),
        photo,
      });
      setDone(res);
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setSerial("");
    setCity("");
    setNote("");
    setPhoto(null);
    setDone(null);
    setError("");
  }

  if (done) {
    return (
      <>
        <Header title="Report suspect" />
        <div className="card center">
          <div className="round-icon ok">✓</div>
          <h2>Report sent</h2>
          <p className="muted">
            {done.message || "Thank you. The regulator will review this report."}
          </p>
          <p className="mono">Report ID: {done.report_id}</p>
          <button className="btn" onClick={again}>
            Send another report
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Report suspect" />

      <div className="card">
        <p className="muted">
          Found a pack that looks wrong? Send it to the regulator. Your city, note and photo
          go to the regulator map.
        </p>
      </div>

      <form className="card" onSubmit={submit}>
        <label className="field">Pack serial number</label>
        <input
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
          placeholder="e.g. B001-00001-CA700B"
        />

        <label className="field">City</label>
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="e.g. Siliguri"
        />

        <label className="field">What looks wrong? (optional)</label>
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Spelling, colour, broken seal..."
        />

        <label className="file-btn">
          📸 Add a photo of the pack (optional)
          <input
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => setPhoto(e.target.files?.[0] || null)}
          />
        </label>
        {photo && <p className="muted">Photo: {photo.name}</p>}

        {error && <div className="alert">{error}</div>}

        <button className="btn" disabled={busy}>
          {busy ? "Sending..." : "Send report"}
        </button>
      </form>
    </>
  );
}

// ---------- Dashboards (after sign-in) ----------

function GuestDash({ onSignIn }) {
  return (
    <>
      <Header title="Dashboard" />
      <div className="card center">
        <div className="round-icon">🔒</div>
        <h2>Staff sign-in</h2>
        <p className="muted">
          Batch registration, hand-over and hotspot maps need a staff account.
        </p>
        <button className="btn" onClick={onSignIn}>
          Sign in
        </button>
      </div>
    </>
  );
}

function Dashboard({ session, role, onLogout }) {
  return (
    <>
      <Header
        title="Dashboard"
        right={
          <button className="pill-btn" onClick={onLogout}>
            Log out
          </button>
        }
      />

      <div className="card">
        <div className="muted">Signed in as</div>
        <h2>{session.username}</h2>
        <span className="tag teal">{ROLE_NAMES[role]}</span>
      </div>

      {role === "manufacturer" && <ManufacturerPanel token={session.token} />}
      {(role === "distributor" || role === "pharmacy") && (
        <HandoverPanel token={session.token} role={role} />
      )}
      {role === "regulator" && <HotspotPanel token={session.token} />}
      {role === "unknown" && <div className="card muted">This account has no dashboard yet.</div>}
    </>
  );
}

function ManufacturerPanel({ token }) {
  const [batches, setBatches] = useState([]);
  const [form, setForm] = useState({ code: "", count: "100" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setBatches(await listBatches(token));
    } catch (err) {
      setMsg(explain(err));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const res = await createBatch(token, {
        code: form.code.trim(),
        productId: 1,
        count: form.count,
      });
      setMsg(`Batch ${res.batch || form.code} registered with ${res.packs} packs.`);
      setForm({ ...form, code: "" });
      await load();
    } catch (err) {
      setMsg(explain(err));
    } finally {
      setBusy(false);
    }
  }

  async function recall(code) {
    setMsg("");
    try {
      await recallBatch(token, code);
      setMsg(`Batch ${code} recalled. Its packs will show DO NOT USE.`);
      await load();
    } catch (err) {
      setMsg(explain(err));
    }
  }

  return (
    <>
      <div className="card">
        <h2>Register batch</h2>
        <label className="field">Medicine</label>
        <input value="Paracetamol 500 mg" disabled readOnly />

        <form onSubmit={create}>
          <label className="field">Batch number</label>
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="e.g. PCM-24-0318"
          />

          <label className="field">Packs in batch</label>
          <input
            value={form.count}
            inputMode="numeric"
            onChange={(e) => setForm({ ...form, count: e.target.value })}
          />

          <button className="btn" disabled={busy || !form.code.trim()}>
            {busy ? "Generating..." : "Generate signed QR codes"}
          </button>
        </form>

        {msg && <div className="info">{msg}</div>}
      </div>

      <div className="card flush">
        <div className="pad">
          <h2>Batches</h2>
        </div>
        <table className="tbl">
          <thead>
            <tr>
              <th>Batch</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.code}>
                <td className="mono">{b.code}</td>
                <td>
                  {b.recalled ? (
                    <span className="tag red">Recalled</span>
                  ) : (
                    <span className="tag green">Active</span>
                  )}
                </td>
                <td>
                  {!b.recalled && (
                    <button className="btn-small btn-red" onClick={() => recall(b.code)}>
                      Recall
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {batches.length === 0 && (
              <tr>
                <td colSpan="3" className="muted">
                  No batches yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function HandoverPanel({ token, role }) {
  const step = role === "distributor" ? "distributor" : "pharmacy";
  const label = role === "distributor" ? "Distributor" : "Pharmacy";
  const [code, setCode] = useState("");
  const [location, setLocation] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const res = await recordHandover(token, {
        code: code.trim(),
        step,
        location: location.trim(),
      });
      setMsg(`Hand-over recorded for ${res.recorded_for_packs} packs.`);
      setCode("");
    } catch (err) {
      setMsg(explain(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h2>Hand-over at {label}</h2>
      <form onSubmit={submit}>
        <label className="field">Batch number</label>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="e.g. B001"
        />

        <label className="field">Location (city)</label>
        <input
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="e.g. Siliguri"
        />

        <button className="btn" disabled={busy || !code.trim()}>
          {busy ? "Recording..." : "Record hand-over"}
        </button>
      </form>
      {msg && <div className="info">{msg}</div>}
    </div>
  );
}

function HotspotPanel({ token }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    getHotspots(token)
      .then((data) => setRows(data || []))
      .catch((err) => setError(explain(err)));
  }, [token]);

  const total = rows.reduce((sum, r) => sum + (Number(r.reports) || 0), 0);
  const review = rows.filter((r) => Number(r.reports) >= 20).length;

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="l">Suspect reports</div>
          <div className="n red">{total}</div>
        </div>
        <div className="stat">
          <div className="l">Active hotspots</div>
          <div className="n amber">{rows.length}</div>
        </div>
        <div className="stat">
          <div className="l">Need review</div>
          <div className="n teal">{review}</div>
        </div>
      </div>

      <div className="map">
        {rows.map((r, i) => {
          const key = String(r.city || "").toLowerCase();
          const [x, y] = PIN_POSITIONS[key] || [15 + ((i * 23) % 70), 20 + ((i * 17) % 60)];
          const size = Math.min(22 + Number(r.reports) * 2, 90);
          return (
            <div
              key={`${key}-${i}`}
              className="pin"
              style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }}
            >
              <span className="pin-label">{r.city}</span>
            </div>
          );
        })}
      </div>

      <div className="card flush">
        <div className="pad">
          <h2>Cities</h2>
        </div>
        <table className="tbl">
          <thead>
            <tr>
              <th>City</th>
              <th>Reports</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.city}-${i}`}>
                <td>{r.city}</td>
                <td>
                  <b>{r.reports}</b>
                </td>
                <td>
                  {Number(r.reports) >= 20 ? (
                    <span className="tag amber">Review</span>
                  ) : (
                    <span className="tag teal">Watch</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan="3" className="muted">
                  No reports yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {error && <div className="alert">{error}</div>}
      <p className="footnote">Simulated data</p>
    </>
  );
}

// ---------- Main app: login first, then the tabs ----------

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  });
  const [guest, setGuest] = useState(false);
  const [tab, setTab] = useState("scan");
  const [serialForReport, setSerialForReport] = useState("");

  const signedIn = Boolean(session?.token);
  const role = normalizeRole(session?.role);

  function handleLogin(s) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSession(s);
    setTab("dash");
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setGuest(false);
    setTab("scan");
  }

  if (!signedIn && !guest) {
    return (
      <div className="app">
        <Deco />
        <div className="content">
          <Login onLogin={handleLogin} onGuest={() => setGuest(true)} />
        </div>
      </div>
    );
  }

  const dashLabel =
    {
      manufacturer: "Batches",
      distributor: "Hand-over",
      pharmacy: "Hand-over",
      regulator: "Hotspots",
    }[role] || "Account";

  const tabs = [
    { id: "scan", label: "Scan", icon: "📷" },
    { id: "report", label: "Report", icon: "🚩" },
    { id: "dash", label: dashLabel, icon: "📊" },
  ];

  return (
    <div className="app">
      <Deco />

      <div className="content">
        {tab === "scan" && (
          <ScanTab
            onReport={(serial) => {
              setSerialForReport(serial);
              setTab("report");
            }}
          />
        )}

        {tab === "report" && <ReportTab initialSerial={serialForReport} />}

        {tab === "dash" &&
          (signedIn ? (
            <Dashboard session={session} role={role} onLogout={logout} />
          ) : (
            <GuestDash onSignIn={() => setGuest(false)} />
          ))}
      </div>

      <nav className="bottomnav">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "on" : ""}
            onClick={() => setTab(t.id)}
          >
            <span className="ico">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}