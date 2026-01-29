import React, { useState } from 'react';

/*
  Simple login modal component.
  It is rendered but hidden by default (you can call show/hide from App when needed).
*/
export default function LoginFile() {
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState('');

  if (!visible) return (
    <div className="container-max text-end pe-3">
      <button className="btn btn-link btn-sm" onClick={() => setVisible(true)}>Open Login</button>
    </div>
  );

  return (
    <div className="fixed-top" style={{paddingTop: '80px', zIndex: 1050}}>
      <div className="d-flex justify-content-center">
        <div className="card" style={{width: 360}}>
          <div className="card-body">
            <h5 className="card-title">Sign in to AutoHost</h5>
            <div className="mb-3">
              <label className="form-label">Email</label>
              <input className="form-control" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="d-flex gap-2">
              <button className="btn btn-dark" onClick={() => alert('Demo: send login link to ' + email)}>Send Link</button>
              <button className="btn btn-outline-secondary" onClick={() => setVisible(false)}>Close</button>
            </div>
            <small className="text-muted d-block mt-2">This is demo-only auth UI.</small>
          </div>
        </div>
      </div>
    </div>
  );
}
