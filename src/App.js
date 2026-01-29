import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import MainFile from './components/MainFile';
import Signup from './components/Signup';

export default function App() {
  const [showSignup, setShowSignup] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    // load user from previous session demo (optional)
    const raw = localStorage.getItem('autohost_user');
    if (raw) setUser(JSON.parse(raw));
  }, []);

  function handleAuthResult({ user: u, isNewUser }) {
    // store user locally (demo). In real app: send to backend and create user record.
    localStorage.setItem('autohost_user', JSON.stringify(u));
    setUser(u);

    if (isNewUser) {
      // run signup onboarding flow (e.g., ask for extra details)
      // for demo:
      console.log('New user signed up:', u);
    } else {
      console.log('Existing user logged in:', u);
    }
  }

  function handleSignOut() {
    localStorage.removeItem('autohost_user');
    setUser(null);
    // sign out from firebase as well if desired
    if (window.__AUTOHOST_AUTH__) {
      import('firebase/auth').then(({ signOut }) => signOut(window.__AUTOHOST_AUTH__));
    }
  }

  return (
    <div>
      <Navbar onSignUpClick={() => setShowSignup(true)} user={user} onSignOut={handleSignOut} />
      <MainFile />
      {showSignup && <Signup onClose={() => setShowSignup(false)} onAuthResult={handleAuthResult} />}
    </div>
  );
}
