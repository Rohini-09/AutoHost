// ContactPage.js
import React, { useState } from "react";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState(null);
  const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

  async function submit(e) {
    e.preventDefault();
    setStatus("sending");
    try {
      const res = await fetch(`${API}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || json.message || "Failed");
      setStatus("ok");
      setName(""); setEmail(""); setMessage("");
    } catch (err) {
      setStatus("error");
      console.error(err);
    }
  }

  return (
    <div className="card p-3">
      <h5>Contact</h5>
      <form onSubmit={submit}>
        <label className="label">Name</label>
        <input className="input" value={name} onChange={e=>setName(e.target.value)} />
        <label className="label mt-2">Email</label>
        <input className="input" value={email} onChange={e=>setEmail(e.target.value)} />
        <label className="label mt-2">Message</label>
        <textarea className="input" value={message} onChange={e=>setMessage(e.target.value)} rows={4} />
        <div className="mt-2">
          <button className="btn btn-primary" type="submit" disabled={status === "sending"}>{status === "sending" ? "Sending..." : "Send"}</button>
        </div>
      </form>

      {status === "ok" && <div className="message success mt-2">Message sent — we will contact you soon.</div>}
      {status === "error" && <div className="message error mt-2">Failed to send. Try again later.</div>}
    </div>
  );
}
