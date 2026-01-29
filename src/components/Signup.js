import React, { useEffect, useState } from 'react';
import { FaGoogle, FaGithub } from 'react-icons/fa';

export default function Signup({ onClose, onAuthResult }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [error, setError] = useState(null);

  // Initialize Firebase from public config file
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const resp = await fetch('/autohost-config.json', { cache: 'no-store' });
        if (!resp.ok) throw new Error('Firebase config not found');
        const cfg = await resp.json();

        const firebaseApp = await import('firebase/app');
        const firebaseAuth = await import('firebase/auth');

        if (!firebaseApp.getApps || firebaseApp.getApps().length === 0) {
          firebaseApp.initializeApp(cfg);
        }

        window.__AUTOHOST_AUTH__ = firebaseAuth.getAuth(firebaseApp.getApp());
        if (!cancelled) setFirebaseReady(true);
      } catch (e) {
        console.error('Firebase init error', e);
        if (!cancelled) setError(e.message);
      }
    }
    init();
    return () => { cancelled = true; };
  }, []);

  // Handle Google login/signup
  async function handleGoogle() {
    setError(null);
    if (!window.__AUTOHOST_AUTH__) {
      setError('Auth not initialized (check autohost-config.json)');
      return;
    }
    setLoading(true);
    try {
      const { GoogleAuthProvider, signInWithPopup, getAdditionalUserInfo } = await import('firebase/auth');

      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(window.__AUTOHOST_AUTH__, provider);
      const addInfo = getAdditionalUserInfo(result);

      const isNewUser = !!(addInfo && addInfo.isNewUser);
      const user = {
        uid: result.user.uid,
        displayName: result.user.displayName,
        email: result.user.email,
        photoURL: result.user.photoURL,
      };

      if (onAuthResult) onAuthResult({ user, isNewUser });

      if (isNewUser) {
        alert(`Welcome, ${user.displayName || user.email}! Your account was created.`);
      } else {
        alert(`Welcome back, ${user.displayName || user.email}!`);
      }

      setLoading(false);
      onClose();
    } catch (e) {
      console.error('Google sign-in error', e);
      setError(e.message);
      setLoading(false);
    }
  }

  // Placeholder for email
  function handleEmailContinue() {
    alert('Email flow not implemented yet.');
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card card p-4">
        <h3 className="text-center mb-3">Log in to AutoHost</h3>

        <input
          type="email"
          className="form-control mb-3"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <button
          type="button"
          className="btn btn-dark w-100 mb-3"
          onClick={handleEmailContinue}
          disabled={!firebaseReady || loading}
        >
          Continue with Email
        </button>

        <hr />

        <button
          type="button"
          className="btn btn-light border w-100 mb-2 d-flex align-items-center justify-content-center gap-2"
          onClick={handleGoogle}
          disabled={!firebaseReady || loading}
        >
          <FaGoogle size={18} />
          {loading ? 'Signing in...' : 'Continue with Google'}
        </button>

        <button
          type="button"
          className="btn btn-light border w-100 mb-3 d-flex align-items-center justify-content-center gap-2"
          onClick={() => alert('GitHub sign-in not implemented yet')}
          disabled={!firebaseReady || loading}
        >
          <FaGithub size={18} />
          Continue with GitHub
        </button>

        {error && <div className="alert alert-danger mt-2">{error}</div>}

        <button
          type="button"
          className="btn btn-outline-secondary w-100 mt-2"
          onClick={onClose}
          disabled={loading}
        >
          Close
        </button>
      </div>
    </div>
  );
}
