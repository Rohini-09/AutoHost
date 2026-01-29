// Navbar.js (add props: user, onSignOut)
export default function Navbar({ onSignUpClick, user, onSignOut }) {
  return (
    <nav className="d-flex justify-content-between align-items-center p-3 container-max">
      <div className="d-flex align-items-center">
        <div className="brand-logo">▲</div>
        <h5 className="mb-0 ms-2">AutoHost</h5>
      </div>

      <div>
        {!user && <button className="btn btn-dark btn-sm" onClick={onSignUpClick}>Sign Up</button>}
        {user && (
          <>
            <span className="me-2 small">{user.displayName || user.email}</span>
            <button className="btn btn-outline-secondary btn-sm" onClick={onSignOut}>Sign out</button>
          </>
        )}
      </div>
    </nav>
  );
}
