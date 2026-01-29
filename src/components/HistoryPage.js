// HistoryPage.js
import React, { useEffect, useState } from "react";

export default function HistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

  async function fetchHistory() {
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/history`);
      const json = await res.json();
      setHistory(json || []);
    } catch (err) {
      console.error("Failed to load history", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchHistory();
    // listen to event so we can refresh when frontend triggers
    const onChange = () => fetchHistory();
    window.addEventListener("mock-deploys-changed", onChange);
    return () => window.removeEventListener("mock-deploys-changed", onChange);
  }, []);

  async function handleDelete(id) {
    if (!window.confirm("Delete this history item?")) return;
    try {
      await fetch(`${API}/api/history/${id}`, { method: "DELETE" });
      setHistory((h) => h.filter((x) => x.id !== id));
    } catch (err) {
      console.error("Delete failed", err);
    }
  }

  function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => alert("Copied to clipboard"));
  }

  return (
    <div className="card p-3">
      <h5>Deploy History</h5>
      {loading && <div>Loading…</div>}
      {!loading && history.length === 0 && <div className="text-muted">No deploys yet.</div>}
      <div className="list mt-2">
        {history.map((h) => (
          <div key={h.id} className="d-flex justify-content-between align-items-center mb-2">
            <div style={{minWidth:0}}>
              <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.name || "site"}</div>
              <div className="text-muted small">{new Date(h.time).toLocaleString()}</div>
              <div className="text-break small"><a href={h.url} target="_blank" rel="noreferrer">{h.url}</a></div>
            </div>

            <div style={{display: "flex", gap: 8}}>
              <button className="btn btn-sm btn-outline" onClick={() => copyToClipboard(h.url)}>Copy</button>
              <button className="btn btn-sm btn-outline" onClick={() => window.open(h.url, "_blank")}>Open</button>
              <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(h.id)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
