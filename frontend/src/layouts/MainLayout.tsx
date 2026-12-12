import React, { useState, useEffect, Suspense } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { Button } from '../components/Button';
import { LoadingState } from '../components/LoadingState';
import {
  LayoutGrid,
  User,
  Calendar,
  UserPlus,
  DoorClosed,
  CheckCircle2,
  Banknote,
  IndianRupee,
  CreditCard,
  Layers,
  Settings,
  LogOut,
  Menu,
  X,
  Lock,
  Unlock,
  Eye,
  EyeOff,
} from 'lucide-react';
import zellaLogo from '../assets/zella_logo.png';
import zellaIcon from '../assets/zella_icon.png';

interface NavItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  developerOnly?: boolean;
}

const navItems: NavItem[] = [
  { name: 'Dashboard', path: '/dashboard', icon: LayoutGrid, developerOnly: true },
  { name: 'Enquiries', path: '/enquiries', icon: User, developerOnly: true },
  { name: 'Booking', path: '/bookings', icon: Calendar, developerOnly: true },
  { name: 'Admission', path: '/admissions', icon: UserPlus, developerOnly: true },
  { name: 'Rooms', path: '/rooms', icon: DoorClosed, developerOnly: true },
  { name: 'Attendance', path: '/attendance', icon: CheckCircle2, developerOnly: true },
  { name: 'Rent List', path: '/guests', icon: Banknote, developerOnly: true },
  { name: 'Receipt', path: '/fee-receipts', icon: IndianRupee, developerOnly: false },
  { name: 'Accounts', path: '/accounts', icon: CreditCard, developerOnly: true },
  { name: 'Others', path: '/others', icon: Layers, developerOnly: true },
  { name: 'Settings', path: '/settings', icon: Settings, developerOnly: true },
];

const getPageTitle = (pathname: string): string => {
  if (pathname.startsWith('/dashboard')) return 'Dashboard';
  if (pathname.startsWith('/enquiries')) return 'Enquiries';
  if (pathname.startsWith('/bookings')) return 'Booking';
  if (pathname.startsWith('/admissions')) return 'Admission';
  if (pathname.startsWith('/rooms')) return 'Rooms';
  if (pathname.startsWith('/attendance')) return 'Attendance';
  if (pathname.startsWith('/guests') || pathname.startsWith('/rent-list')) return 'Rent List';
  if (pathname.startsWith('/fee-receipts') || pathname.startsWith('/receipt')) return 'Receipt';
  if (pathname.startsWith('/accounts')) return 'Accounts';
  if (pathname.startsWith('/others')) return 'Others';
  if (pathname.startsWith('/reports')) return 'Reports';
  if (pathname.startsWith('/settings')) return 'Settings';
  return 'Dashboard';
};

export const MainLayout: React.FC = () => {
  const { logout, isDeveloperUnlocked, unlockDeveloper, lockDeveloper } = useAuth();
  const { success, info } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

  // Developer Password Modal State
  const [isDevModalOpen, setIsDevModalOpen] = useState<boolean>(false);
  const [pendingDevItem, setPendingDevItem] = useState<NavItem | null>(null);
  const [devPassword, setDevPassword] = useState<string>('');
  const [showDevPassword, setShowDevPassword] = useState<boolean>(false);
  const [devError, setDevError] = useState<string | null>(null);
  const [isVerifyingDev, setIsVerifyingDev] = useState<boolean>(false);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow || '';
      };
    }
  }, [isMobileOpen]);

  // Close mobile drawer on route transitions
  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    setIsMobileOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const handleLockedItemClick = (item: NavItem) => {
    setPendingDevItem(item);
    setDevPassword('');
    setDevError(null);
    setShowDevPassword(false);
    setIsDevModalOpen(true);
  };

  const handleDevUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devPassword.trim()) {
      setDevError('Please enter the developer password.');
      return;
    }
    setIsVerifyingDev(true);
    setDevError(null);
    try {
      await unlockDeveloper(devPassword);
      setIsDevModalOpen(false);
      setIsMobileOpen(false);
      success('Developer access unlocked for all sections.', 'Developer Mode Active');
      if (pendingDevItem) {
        navigate(pendingDevItem.path);
      }
    } catch (err: any) {
      setDevError(err.response?.data?.detail || 'Incorrect developer password. Access denied.');
    } finally {
      setIsVerifyingDev(false);
    }
  };

  const handleRelockDeveloper = () => {
    lockDeveloper();
    navigate('/fee-receipts');
    info('Developer sections are now locked.', 'Developer Mode Locked');
  };

  const renderNavList = (isMobile: boolean = false) => (
    <div className="flex flex-col gap-1 py-1 font-inter">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isLocked = !!item.developerOnly && !isDeveloperUnlocked;
        const isActive =
          !isLocked &&
          (location.pathname === item.path ||
            location.pathname.startsWith(`${item.path}/`) ||
            (item.path === '/guests' && location.pathname.startsWith('/rent-list')) ||
            (item.path === '/fee-receipts' && location.pathname.startsWith('/receipt')));

        if (isLocked) {
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => handleLockedItemClick(item)}
              title={isCollapsed && !isMobile ? `${item.name} (Developer Only)` : 'Developer access required'}
              className={`group flex items-center justify-between gap-3 px-3.5 rounded-xl text-[13.5px] transition-colors duration-150 w-full text-left cursor-pointer ${isMobile ? 'py-3 min-h-[42px]' : 'py-2.5'
                } text-slate-400 hover:text-slate-600 hover:bg-slate-50/70 font-normal ${isCollapsed && !isMobile ? 'justify-center px-2' : ''
                }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-[18px] h-[18px] shrink-0 text-slate-300 group-hover:text-slate-500 transition-colors" />
                {(!isCollapsed || isMobile) && <span className="truncate">{item.name}</span>}
              </span>
              {(!isCollapsed || isMobile) && (
                <Lock className="w-3.5 h-3.5 shrink-0 text-slate-300 group-hover:text-slate-500" />
              )}
            </button>
          );
        }

        return (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={() => isMobile && setIsMobileOpen(false)}
            title={isCollapsed && !isMobile ? item.name : undefined}
            className={`group flex items-center gap-3 px-3.5 rounded-xl text-[13.5px] transition-colors duration-150 ${isMobile ? 'py-3 min-h-[42px]' : 'py-2.5'
              } ${isActive
                ? 'bg-[#371E68] text-white font-medium shadow-xs'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50/80 font-normal'
              } ${isCollapsed && !isMobile ? 'justify-center px-2' : ''}`}
          >
            <Icon
              className={`w-[18px] h-[18px] shrink-0 transition-colors ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-600'
                }`}
            />
            {(!isCollapsed || isMobile) && <span className="truncate">{item.name}</span>}
          </NavLink>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-dvh-fallback lg:h-dvh-fallback lg:overflow-hidden flex flex-col lg:flex-row bg-[#F8F9FA] text-slate-800 font-inter antialiased">
      {/* DESKTOP SIDEBAR - FIXED & STATIONARY (NO SIDEBAR SCROLLING) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-100 bg-white transition-[width] duration-300 h-full overflow-hidden z-30 select-none ${isCollapsed ? 'w-20' : 'w-60'
          }`}
      >
        {/* Sidebar Brand Header */}
        <div
          className={`shrink-0 pt-7 pb-6 ${isCollapsed ? 'flex justify-center px-2' : 'px-6 flex items-center'
            }`}
        >
          {isCollapsed ? (
            <img
              src={zellaIcon}
              alt="Zella Emblem"
              className="w-9 h-9 object-contain shrink-0 cursor-pointer"
              onClick={() => setIsCollapsed(false)}
            />
          ) : (
            <div className="flex items-center overflow-hidden min-w-0">
              <img
                src={zellaLogo}
                alt="Zella Ladies Hostel"
                className="h-9 w-auto max-w-[175px] object-contain object-left"
              />
            </div>
          )}
        </div>

        {/* Stationary Nav Items (No scrollbar on desktop) */}
        <div className="flex-1 min-h-0 overflow-hidden px-3.5 py-1">
          {renderNavList(false)}
        </div>

        {/* Bottom Divider & Logout Button */}
        <div className="border-t border-slate-100 p-4 shrink-0">
          <button
            onClick={handleLogout}
            title={isCollapsed ? 'Logout' : undefined}
            className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-inter text-[13.5px] font-medium text-[#FF3B5C] hover:bg-rose-50/60 transition-colors cursor-pointer w-full text-left ${isCollapsed ? 'justify-center px-2' : ''
              }`}
          >
            <LogOut className="w-[18px] h-[18px] shrink-0 text-[#FF3B5C]" />
            {!isCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* MOBILE DRAWER BACKDROP */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 animate-fade-in h-dvh-fallback"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* MOBILE DRAWER */}
      <aside
        aria-label="Mobile Navigation"
        className={`lg:hidden fixed top-0 left-0 w-72 max-w-[85vw] h-dvh-fallback bg-white z-50 shadow-2xl flex flex-col overflow-hidden transition-transform duration-300 ${isMobileOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
          }`}
      >
        <div className="pt-safe-drawer pb-5 px-6 flex items-center justify-between border-b border-slate-100 shrink-0 bg-white">
          <img
            src={zellaLogo}
            alt="Zella Ladies Hostel"
            className="h-9 w-auto max-w-[170px] object-contain object-left"
          />
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            aria-label="Close navigation drawer"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto touch-scroll px-4 py-2">
          {renderNavList(true)}
        </nav>

        <div className="px-4 pt-4 pb-safe-drawer border-t border-slate-100 shrink-0 bg-white">
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl font-inter text-[13.5px] font-medium text-[#FF3B5C] hover:bg-rose-50/60 active:bg-rose-50 transition-colors cursor-pointer w-full text-left touch-manipulation"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0 text-[#FF3B5C]" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 lg:h-full">
        {/* Top Navbar Header */}
        <header className="h-16 bg-white border-b border-slate-100 px-6 sm:px-8 flex items-center justify-between shrink-0 sticky top-0 lg:static z-20">
          <div className="flex items-center gap-3.5">
            <button
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setIsMobileOpen(!isMobileOpen);
                } else {
                  setIsCollapsed(!isCollapsed);
                }
              }}
              aria-label="Toggle navigation menu"
              className="p-1 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5 stroke-[2]" />
            </button>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight font-inter">
              {getPageTitle(location.pathname)}
            </h1>
          </div>

          {isDeveloperUnlocked && (
            <button
              type="button"
              onClick={handleRelockDeveloper}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
              title="Re-lock developer-only sections"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Developer Mode</span>
              <span className="text-amber-600">• Lock</span>
            </button>
          )}
        </header>

        {/* Scrollable Main Content Viewport (Desktop scrolls only here; mobile uses native page scroll) */}
        <div className="flex-1 min-h-0 min-w-0 lg:overflow-y-auto">
          <main className="p-5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-safe">
            <Suspense
              fallback={
                <div className="min-h-[260px] flex items-center justify-center">
                  <LoadingState message="Loading module..." />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>

      {/* DEVELOPER PASSWORD MODAL */}
      <Modal
        isOpen={isDevModalOpen}
        onClose={() => setIsDevModalOpen(false)}
        title="Developer Access Required"
        subtitle={
          pendingDevItem
            ? `"${pendingDevItem.name}" is restricted to Developer access`
            : 'Enter developer password to unlock all modules'
        }
        maxWidth="sm"
      >
        <form onSubmit={handleDevUnlockSubmit} className="flex flex-col gap-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Only the <strong>Receipt</strong> module is enabled for standard access. Enter the developer password to open{' '}
            <strong>{pendingDevItem?.name || 'this section'}</strong> and unlock all sidebar modules.
          </p>

          {devError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {devError}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dev-access-password"
              className="text-xs font-semibold text-slate-700 uppercase tracking-wider"
            >
              Developer Password
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                id="dev-access-password"
                type={showDevPassword ? 'text' : 'password'}
                value={devPassword}
                onChange={(e) => setDevPassword(e.target.value)}
                placeholder="Enter developer password..."
                autoFocus
                className="w-full rounded-xl border border-slate-200 hover:border-slate-300 bg-white pl-10 pr-10 py-2.5 text-[16px] lg:text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
              <button
                type="button"
                onClick={() => setShowDevPassword(!showDevPassword)}
                className="absolute right-3 text-slate-400 hover:text-slate-600 p-1"
                tabIndex={-1}
              >
                {showDevPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              type="button"
              onClick={() => setIsDevModalOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              isLoading={isVerifyingDev}
              className="w-full sm:w-auto"
            >
              Unlock Section
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
