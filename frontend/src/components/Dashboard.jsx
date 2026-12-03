import { useState } from "react";
import {
  managerLogin,
  listBatches,
  createBatch,
  recordHandover,
  recallBatch,
} from "../api";


// Manufacturer dashboard: log in, see all batches, create batches, record hand-overs, recall batches
export default function Dashboard({ onClose }) {
  const [token, setToken] = useState(null);
  const [username, setUsername] = useState("maker");
  const [password, setPassword] = useState("");
  const [batches, setBatches] = useState([]);

  const [newCode, setNewCode] = useState("");
  const [productId, setProductId] = useState("1");
  const [count, setCount] = useState("5");
  const [details, setDetails] = useState("");

  const [hCode, setHCode] = useState("");
  const [hStep, setHStep] = useState("distributor");
  const [hLocation, setHLocation] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Runs an action and shows its error message, if there is one
  async function run(action) {
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError(e.message);
    }
  }

  async function refresh(tok) {
    setBatches(await listBatches(tok));
  }

  function login() {
    return run(async () => {
      const res = await managerLogin(username, password);
      if (res.role !== "manufacturer") {
        throw new Error("This login is not a manufacturer account");
      }
      setToken(res.access_token);
      await refresh(res.access_token);
    });
  }

  function create() {
    return run(async () => {
      const res = await createBatch(token, { code: newCode, productId, count });
      setDetails(JSON.stringify(res, null, 2));
      setMessage(`Batch ${newCode} created. Seal codes are shown only once: copy them now.`);
      await refresh(token);
    });
  }

  function handover() {
    return run(async () => {
      const res = await recordHandover(token, {
        code: hCode,
        step: hStep,
        location: hLocation,
      });
      setMessage(`Recorded ${hStep} at ${hLocation} for ${res.recorded_for_packs} packs.`);
    });
  }

  function recall(code) {
    if (!window.confirm(`Recall batch ${code}? Its packs will show RED.`)) return;
    return run(async () => {
      await recallBatch(token, code);
      setMessage(`Batch ${code} recalled.`);
      await refresh(token);
    });
  }

  // Login screen
  if (!token) {
    return (
      <div className="card">
        <h2>Manufacturer login</h2>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
        />
        <button onClick={login}>Log in</button>
        <button onClick={onClose}>Close</button>
        {error && <div className="banner error">{error}</div>}
      </div>
    );
  }

  // Dashboard screen
  return (
    <div className="card">
      <h2>Manufacturer dashboard</h2>
      <button onClick={onClose}>Close</button>
      {message && <div className="banner warn">{message}</div>}
      {error && <div className="banner error">{error}</div>}

      <h3>Batches</h3>
      <table>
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
              <td>{b.code}</td>
              <td>{b.recalled ? "Recalled" : "Active"}</td>
              <td>
                <button disabled={b.recalled} onClick={() => recall(b.code)}>
                  Recall
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={() => run(() => refresh(token))}>Refresh list</button>

      <h3>Create batch</h3>
      <input
        placeholder="Batch code (e.g. B003)"
        value={newCode}
        onChange={(e) => setNewCode(e.target.value)}
      />
      <input
        placeholder="Product ID (1 = Paracetamol)"
        value={productId}
        onChange={(e) => setProductId(e.target.value)}
      />
      <input
        placeholder="Number of packs"
        value={count}
        onChange={(e) => setCount(e.target.value)}
      />
      <button onClick={create}>Create batch</button>
      {details && <pre>{details}</pre>}

      <h3>Record hand-over</h3>
      <input
        placeholder="Batch code"
        value={hCode}
        onChange={(e) => setHCode(e.target.value)}
      />
      <select value={hStep} onChange={(e) => setHStep(e.target.value)}>
        <option value="factory">factory</option>
        <option value="distributor">distributor</option>
        <option value="pharmacy">pharmacy</option>
      </select>
      <input
        placeholder="Location"
        value={hLocation}
        onChange={(e) => setHLocation(e.target.value)}
      />
      <button onClick={handover}>Record</button>
    </div>
  );
}