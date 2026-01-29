// src/components/DeployForm.js
import React, { useState } from "react";
import JSZip from "jszip";
import "./DeployForm.css";

export default function DeployForm({ onBack }) {
  const [file, setFile] = useState(null);
  const [deployName, setDeployName] = useState("");
  const [source, setSource] = useState("zip");
  const [deploying, setDeploying] = useState(false);
  const [message, setMessage] = useState(null); // server or client messages
  const [messageType, setMessageType] = useState("info"); // info | error | warn | success
  const [liveUrl, setLiveUrl] = useState(null);
  const [clientCheck, setClientCheck] = useState({ status: "idle", reason: null, uploadSubpath: "" });
  const [forceUpload, setForceUpload] = useState(false);

  const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

  function resetForm() {
    setFile(null);
    setDeployName("");
    setSource("zip");
    setClientCheck({ status: "idle", reason: null, uploadSubpath: "" });
    setMessage(null);
    setMessageType("info");
    setLiveUrl(null);
    setForceUpload(false);
  }

  // Client-side ZIP analyzer (fast)
  async function analyzeZipClient(zipFile) {
    setClientCheck({ status: "scanning", reason: null, uploadSubpath: "" });
    try {
      const zip = await JSZip.loadAsync(zipFile);
      const entries = Object.keys(zip.files).map(p => p.toLowerCase());
      // quick presence helpers
      const hasRootIndex = entries.includes("index.html");
      const hasBuildIndex = entries.includes("build/index.html") || entries.includes("dist/index.html") || entries.includes("public/index.html") || entries.includes("www/index.html");
      const indexFiles = entries.filter(p => p.endsWith("index.html"));
      const pkgPaths = entries.filter(p => p.endsWith("package.json"));
      const imageFiles = entries.filter(p => p.match(/\.(png|jpe?g|gif|svg|webp)$/));

      // if root index.html -> OK
      if (hasRootIndex) {
        setClientCheck({ status: "ok", reason: "index.html found at root", uploadSubpath: "" });
        return;
      }

      // if build/dist/public -> OK
      if (hasBuildIndex) {
        const folder = entries.includes("build/index.html") ? "build/" : entries.includes("dist/index.html") ? "dist/" : entries.includes("public/index.html") ? "public/" : "www/";
        setClientCheck({ status: "ok", reason: `${folder} detected containing index.html`, uploadSubpath: folder });
        return;
      }

      // if pkg exists, check for react or server libs (we treat as likely source)
      if (pkgPaths.length) {
        try {
          const content = await zip.file(pkgPaths[0]).async("string");
          const pkg = JSON.parse(content);
          const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
          if (deps["react"] || deps["react-dom"]) {
            setClientCheck({
              status: "bad",
              reason: "Detected React source (package.json includes react). Please upload the build/ folder or a ZIP that contains index.html at root."
            });
            return;
          }
          // server deps check
          const serverDeps = ["express", "koa", "hapi", "fastify", "restify"];
          for (const sd of serverDeps) {
            if (deps[sd]) {
              setClientCheck({
                status: "bad",
                reason: `Detected server-side dependency (${sd}). This demo supports static sites only. Please upload build output.`
              });
              return;
            }
          }
        } catch (e) {
          // unparseable package.json -> suspicious
          setClientCheck({
            status: "warn",
            reason: "Found package.json but couldn't parse it. If this is a static build, ensure index.html is present or upload the build/ folder."
          });
          return;
        }
      }

      // if no index.html anywhere but images exist -> images-only
      if (indexFiles.length === 0) {
        if (imageFiles.length > 0) {
          setClientCheck({
            status: "bad",
            reason: "No HTML files found — looks like an images-only archive. Upload a site ZIP containing index.html or a build/ folder."
          });
          return;
        }
        // fallback: maybe there's an index.html in a nested folder (not common)
        if (indexFiles.length === 0) {
          setClientCheck({
            status: "warn",
            reason: "No index.html found in the zip at common locations. We may still upload, but server-side validation may reject it."
          });
          return;
        }
      }

      // Finally if there are index.html somewhere deeper, choose shallowest one
      if (indexFiles.length) {
        indexFiles.sort((a,b) => a.split("/").length - b.split("/").length);
        const chosen = indexFiles[0];
        const folder = chosen.includes("/") ? chosen.split("/").slice(0,-1).join("/") + "/" : "";
        setClientCheck({ status: "ok", reason: `Found index.html at ${chosen}`, uploadSubpath: folder });
        return;
      }

      // default fallback
      setClientCheck({ status: "bad", reason: "Could not detect a valid static site in the ZIP." });
    } catch (err) {
      console.error("ZIP scan failed:", err);
      setClientCheck({ status: "bad", reason: "Failed to read ZIP file. Is it a valid ZIP?" });
    }
  }

  // when user selects file
  async function onFileChange(e) {
    const f = (e.target.files && e.target.files[0]) || null;
    setFile(f);
    setMessage(null);
    setLiveUrl(null);
    setForceUpload(false);
    if (f) {
      await analyzeZipClient(f);
    } else {
      setClientCheck({ status: "idle", reason: null, uploadSubpath: "" });
    }
  }

  // perform upload to backend (only called when allowed or forceUpload)
  async function doUpload(fd) {
    const resp = await fetch(`${API}/api/upload`, {
      method: "POST",
      body: fd
    });
    return resp;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    setMessageType("info");
    setLiveUrl(null);

    if (!deployName.trim()) {
      setMessage("Please enter a deployment name.");
      setMessageType("error");
      return;
    }

    if (source === "zip") {
      if (!file) {
        setMessage("Please select a ZIP file.");
        setMessageType("error");
        return;
      }
      // client check: if bad and not forced => block
      if (clientCheck.status === "bad" && !forceUpload) {
        setMessage(clientCheck.reason || "ZIP failed client validation. Fix the ZIP or check details.");
        setMessageType("error");
        return;
      }
    } else {
      setMessage("GitHub repo flow not implemented on server yet.");
      setMessageType("warn");
      return;
    }

    setDeploying(true);
    try {
      const fd = new FormData();
      fd.append("site", file, file.name);
      fd.append("name", deployName);

      const resp = await doUpload(fd);
      const json = await resp.json();
      if (!resp.ok) {
        // server returned helpful error
        setMessage(json.error || json.message || "Upload failed on server.");
        setMessageType("error");
        setDeploying(false);
        return;
      }

      // success
      setLiveUrl(json.url || json.stableUrl || json.versionedUrl);
      setMessage("Deployed successfully!");
      setMessageType("success");
      // store history
      const hist = JSON.parse(localStorage.getItem("deploy_history") || "[]");
      hist.unshift({ time: new Date().toISOString(), url: json.url || json.stableUrl || json.versionedUrl, name: deployName });
      localStorage.setItem("deploy_history", JSON.stringify(hist));
    } catch (err) {
      console.error(err);
      setMessage("Deployment error: " + (err.message || "unknown"));
      setMessageType("error");
    } finally {
      setDeploying(false);
    }
  }

  // UI helpers
  const canUpload = source === "zip" && file && (clientCheck.status === "ok" || (clientCheck.status !== "bad" && forceUpload));
  const showForce = clientCheck.status === "bad" || clientCheck.status === "warn";

  return (
    <div className="deploy-card">
      <div className="deploy-card-header">
        <h4>Start a new static deployment</h4>
        <a className="back-link" onClick={onBack}>Back</a>
      </div>

      <form className="deploy-form" onSubmit={handleSubmit}>
        <label className="label">Deployment name</label>
        <input className="input" value={deployName} onChange={(e) => setDeployName(e.target.value)} placeholder="my-website" />

        <div className="row">
          <div className="col">
            <label className="label">Site type</label>
            <select className="select" value="static" disabled><option value="static">Static website (S3)</option></select>
          </div>

          <div className="col">
            <label className="label">Source</label>
            <div className="source-buttons">
              <button type="button" className={`source-btn ${source === "zip" ? "active" : ""}`} onClick={() => setSource("zip")}>Upload ZIP</button>
              <button type="button" className={`source-btn ${source === "github" ? "active" : ""}`} onClick={() => setSource("github")}>GitHub Repo</button>
            </div>
          </div>
        </div>

        {source === "zip" && (
          <>
            <label className="label">Upload ZIP</label>
            <div className="file-row">
              <input className="file-input" type="file" accept=".zip" onChange={onFileChange} />
              <div className="file-name">{file ? file.name : "No file selected"}</div>
            </div>

            {/* client validation results */}
            {clientCheck.status === "scanning" && <div className="message">Scanning ZIP...</div>}
            {clientCheck.status === "ok" && <div className="message success">{clientCheck.reason}</div>}
            {clientCheck.status === "warn" && <div className="message error">{clientCheck.reason}</div>}
            {clientCheck.status === "bad" && <div className="message error">{clientCheck.reason}</div>}

            {showForce && (
              <div style={{ marginTop: 8 }}>
                <label style={{ fontSize: 13 }}>If you understand the warning and still want to upload:</label>
                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={forceUpload} onChange={(e) => setForceUpload(e.target.checked)} />
                    <span className="muted small">Force upload despite warnings</span>
                  </label>
                </div>
              </div>
            )}
          </>
        )}

        {source === "github" && (
          <>
            <label className="label">Repo URL</label>
            <input className="input" value={deployName} placeholder="https://github.com/user/repo" />
          </>
        )}

        <div className="form-actions">
          <button className="btn btn-primary" type="submit" disabled={!canUpload || deploying}>
            {deploying ? "Deploying..." : "Start Deploy"}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => resetForm()} disabled={deploying}>Reset</button>
        </div>

        {message && <div className={`message ${messageType === 'error' ? 'error' : messageType === 'success' ? 'success' : ''}`}>{message}</div>}
        {liveUrl && (
          <div className="live-url">
            <strong>Live URL:</strong> <a href={liveUrl} target="_blank" rel="noreferrer">{liveUrl}</a>
          </div>
        )}

        <div className="muted small mt-2">Client performs a basic ZIP scan; server will do authoritative checks.</div>
      </form>
    </div>
  );
}
