import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Recycle, Bell, LogOut, Menu, X, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, unreadCount, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setOpen(false);
    navigate('/');
  };

  const linkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Recycle className="h-5 w-5" />
          </span>
          <span>
            Share<span className="text-brand-600">Cycle</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          <NavLink to="/items" className={linkClass}>
            Browse Items
          </NavLink>
          {isAuthenticated && (
            <>
              <NavLink to="/dashboard" className={linkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/my-items" className={linkClass}>
                My Listings
              </NavLink>
              <NavLink to="/requests" className={linkClass}>
                Requests
              </NavLink>
              <NavLink to="/transactions" className={linkClass}>
                Transactions
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin" className={linkClass}>
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="h-4 w-4 text-brand-600" />
                    Admin
                  </span>
                </NavLink>
              )}
            </>
          )}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isAuthenticated ? (
            <>
              <Link
                to="/notifications"
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                title="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
              <Link
                to="/profile"
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                {user?.fullName?.split(' ')[0]}
              </Link>
              <button type="button" onClick={handleLogout} className="btn-secondary py-2">
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-secondary py-2">
                Log in
              </Link>
              <Link to="/register" className="btn-primary py-2">
                Join Free
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            <NavLink to="/items" onClick={() => setOpen(false)} className={linkClass}>
              Browse Items
            </NavLink>
            {isAuthenticated ? (
              <>
                <NavLink to="/dashboard" onClick={() => setOpen(false)} className={linkClass}>
                  Dashboard
                </NavLink>
                <NavLink to="/items/new" onClick={() => setOpen(false)} className={linkClass}>
                  Add Item
                </NavLink>
                <NavLink to="/my-items" onClick={() => setOpen(false)} className={linkClass}>
                  My Listings
                </NavLink>
                <NavLink to="/requests" onClick={() => setOpen(false)} className={linkClass}>
                  Borrowing Requests
                </NavLink>
                <NavLink to="/transactions" onClick={() => setOpen(false)} className={linkClass}>
                  Transactions
                </NavLink>
                <NavLink to="/notifications" onClick={() => setOpen(false)} className={linkClass}>
                  Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                </NavLink>
                <NavLink to="/profile" onClick={() => setOpen(false)} className={linkClass}>
                  Profile
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" onClick={() => setOpen(false)} className={linkClass}>
                    Admin Dashboard
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-2 btn-secondary w-full justify-center"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link to="/login" onClick={() => setOpen(false)} className="btn-secondary flex-1">
                  Log in
                </Link>
                <Link to="/register" onClick={() => setOpen(false)} className="btn-primary flex-1">
                  Join Free
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
