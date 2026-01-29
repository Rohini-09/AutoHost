

import React, { useState } from "react";
import JSZip from "jszip";
import DeployForm from "./DeployForm";
import HistoryPage from "./HistoryPage";
import ContactPage from "./ContactPage";

export default function MainFile() {
  const [page, setPage] = useState("home"); // home | deploy
  const [deployName, setDeployName] = useState("");
  const [siteType, setSiteType] = useState("static");
  const [sourceType, setSourceType] = useState("zip");
  const [zipFile, setZipFile] = useState(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [buildCmd, setBuildCmd] = useState("npm run build");
  const [scanWarning, setScanWarning] = useState(null);
  const [scanning, setScanning] = useState(false);

  // demo deployments list (local UI-only)
  const [demos, setDemos] = useState([
    { id: 1, name: "portfolio-demo", status: "Idle", url: null },
    { id: 2, name: "docs-site", status: "Idle", url: null },
  ]);

  const serverIndicators = [
    "server.js",
    "app.js",
    "index.js",
    "requirements.txt",
    "wsgi.py",
    ".php",
    "package.json",
  ];
  const serverDeps = ["express", "koa", "hapi", "fastify", "restify"];

  async function scanZipForServerFiles(file) {
    setScanWarning(null);
    if (!file) return { likelyDynamic: false };
    setScanning(true);
    try {
      const zip = await JSZip.loadAsync(file);
      const entries = Object.keys(zip.files).map((p) => p.toLowerCase());
      for (const f of entries) {
        for (const ind of serverIndicators) {
          if (f.endsWith(ind) || f.includes(`/${ind}`)) {
            if (ind === "package.json") {
              try {
                const content = await zip.file(f).async("string");
                const pkg = JSON.parse(content);
                const deps = { ...pkg.dependencies, ...pkg.devDependencies };
                if (deps) {
                  for (const sd of serverDeps) {
                    if (deps[sd]) {
                      setScanning(false);
                      return { likelyDynamic: true, reason: sd, path: f };
                    }
                  }
                }
              } catch (e) {
                setScanning(false);
                return {
                  likelyDynamic: true,
                  reason: "package.json (unparseable)",
                  path: f,
                };
              }
            } else {
              setScanning(false);
              return { likelyDynamic: true, reason: ind, path: f };
            }
          }
        }
      }
      setScanning(false);
      return { likelyDynamic: false };
    } catch (e) {
      console.error("ZIP scan failed", e);
      setScanning(false);
      return { likelyDynamic: false };
    }
  }

  async function handleZipSelected(e) {
    const f = (e.target.files && e.target.files[0]) || null;
    setZipFile(f);
    setScanWarning(null);
    if (!f) return;
    const res = await scanZipForServerFiles(f);
    if (res.likelyDynamic) {
      setScanWarning(
        `Detected server-side code (${res.reason}). If this is a server app, choose 'Dynamic'. Upload blocked for Static.`
      );
    } else {
      setScanWarning(null);
    }
  }

  function resetForm() {
    setDeployName("");
    setSiteType("static");
    setSourceType("zip");
    setZipFile(null);
    setRepoUrl("");
    setBuildCmd("npm run build");
    setScanWarning(null);
  }

  function simulateDeploy(id) {
    setDemos((prev) => prev.map((d) => (d.id === id ? { ...d, status: "Queued" } : d)));
    setTimeout(() => {
      setDemos((prev) => prev.map((d) => (d.id === id ? { ...d, status: "Building" } : d)));
    }, 800);
    setTimeout(() => {
      setDemos((prev) =>
        prev.map((d) => (d.id === id ? { ...d, status: "Uploading" } : d))
      );
    }, 1700);
    setTimeout(() => {
      setDemos((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, status: "Done", url: `https://demo.autohost/${d.name}` } : d
        )
      );
    }, 3400);
  }

  // Helper small component for how-steps
  function HowStep({ number, title, text }) {
    return (
      <div className="how-step p-3 d-flex gap-3 align-items-start">
        <div className="step-num">{number}</div>
        <div>
          <div className="fw-bold">{title}</div>
          <div className="text-muted small">{text}</div>
        </div>
      </div>
    );
  }

  const heroStyle = {
    backgroundImage: "url('/Images/img-1.png')",
    backgroundSize: "cover",
    backgroundPosition: "center",
  };

  return (
    <>
      {page === "home" && (
        <section className="hero" style={heroStyle}>
          <div className="overlay">
            <h1>Build, Deploy, and Host Effortlessly on the Cloud.</h1>
            <p className="text-muted">
              AutoHost provides a fast, reliable platform for developers to upload projects or connect repositories and get live websites powered by AWS — all in one click.
            </p>

            <div className="mt-4">
              <button className="btn btn-dark me-2" onClick={() => setPage("deploy")}>
                Start Deploying
              </button>
              <button className="btn btn-outline-secondary">Get a Demo</button>
            </div>
          </div>
        </section>
      )}

      {page === "home" && (
        <div className="container-max mt-4" style={{ padding: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div className="card p-3">
                <h5>How AutoHost works</h5>
                <ol className="text-muted small">
                  <li>Upload a ZIP with `index.html` at root (or build/ folder)</li>
                  <li>Server extracts and validates the ZIP</li>
                  <li>Files uploaded to S3 and a stable URL is returned</li>
                </ol>
                <div style={{ marginTop: 8 }}>
                  <button className="btn btn-sm btn-dark" onClick={() => setPage("deploy")}>Deploy a site</button>
                </div>
              </div>
    <div className="card p-3 interactive-card">
                <h5 className="mb-2">About AutoHost</h5>
                <p className="text-muted small">
                  AutoHost is a student-friendly deployment platform built for your MCA mini-project. It demonstrates basic CI/CD ideas:
                  cloning repos, running builds, and hosting static output on AWS S3. This demo currently supports static sites.
                </p>

                <ul className="list-unstyled mt-3">
                  <li><strong>Goal:</strong> Make deployment flow easy and teachable.</li>
                  <li><strong>Scope:</strong> Static sites first; dynamic apps later.</li>
                  <li><strong>Security:</strong> Server-side validation & sandboxing are planned.</li>
                </ul>

                <div className="mt-3">
                  <small className="text-muted">Try the sample demo below to simulate deployments.</small>
                </div>
              </div>
              <div className="card p-3">
                <h5>Quick Links</h5>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <button className="btn btn-outline" onClick={() => setPage("deploy")}>Deploy</button>
                  <button className="btn btn-outline" onClick={() => setPage("history")}>History</button>
                  <button className="btn btn-outline" onClick={() => setPage("contact")}>Contact</button>
                </div>
              </div>
                 <div className="mt-4">
            <div className="card p-3">
              <h6>FAQ</h6>
              <div className="mt-2">
                <div className="faq-item">
                  <button
                    className="btn btn-sm btn-link p-0"
                    onClick={(e) => {
                      const box = e.target.nextElementSibling;
                      box.style.display = box.style.display === "block" ? "none" : "block";
                    }}
                  >
                    What does static mean?
                  </button>
                  <div className="faq-body text-muted small" style={{ display: "none" }}>
                    Static means HTML/CSS/JS that runs in the browser — no server runtime required.
                  </div>
                </div>

                <div className="faq-item mt-2">
                  <button
                    className="btn btn-sm btn-link p-0"
                    onClick={(e) => {
                      const box = e.target.nextElementSibling;
                      box.style.display = box.style.display === "block" ? "none" : "block";
                    }}
                  >
                    How secure is this demo?
                  </button>
                  <div className="faq-body text-muted small" style={{ display: "none" }}>
                    This demo uses client-side checks. The server must validate/ sandbox builds for production.
                  </div>
                </div>
              </div>
            </div>
             
          </div>
              
            </div>
          </div>
      )}

      {page === "deploy" && (
        <div className="container-max p-4">
          <DeployForm onBack={() => setPage("home")} />
        </div>
      )}
 {page === "history" && (
        <div className="container-max p-4">
          <HistoryPage />
        </div>
      )}

      {page === "contact" && (
        <div className="container-max p-4">
          <ContactPage />
        </div>
      )}
      <footer className="app-footer">© {new Date().getFullYear()} AutoHost — Rohini & Kajol</footer>
    </>
  );
}






