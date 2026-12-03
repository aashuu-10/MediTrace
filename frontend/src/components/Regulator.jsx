import { useState } from "react";
import { managerLogin, getHotspots } from "../api";


// Regulator view: log in and see which cities have reported suspect packs
export default function Regulator({ onClose }) {
  const [token, setToken] = useState(null);
  const [username, setUsername] = useState("regulator");
  const [password, setPassword] = useState("");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  async function login() {
    setError("");
    try {
      const res = await managerLogin(username, password);
      if (res.role !== "regulator") {
        throw new Error("This login is not a regulator account");
      }
      setToken(res.access_token);
      setRows(await getHotspots(res.access_token));
    } catch (e) {
      setError(e.message);
    }
  }

  async function refresh() {
    setError("");
    try {
      setRows(await getHotspots(token));
    } catch (e) {
      setError(e.message);
    }
  }

  // Login screen
  if (!token) {
    return (
      <div className="card">
        <h2>Regulator login</h2>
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

  // Hotspot screen
  return (
    <div className="card">
      <h2>Suspect pack reports by city</h2>
      <button onClick={onClose}>Close</button>
      <button onClick={refresh}>Refresh</button>
      {error && <div className="banner error">{error}</div>}
      <table>
        <thead>
          <tr>
            <th>City</th>
            <th>Reports</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.city}>
              <td>{r.city}</td>
              <td>{r.reports}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No reports yet.</p>}
    </div>
  );
}