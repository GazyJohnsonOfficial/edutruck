import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  BarChart3,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import { PortalErrorBoundary } from '../../components/PortalErrorBoundary';
import { signOut } from '../../lib/session';

export interface ModuleShellProps {
  title: string;
  subtitle: string;
  active: 'operations' | 'spending' | 'analytics';
  onRefresh: () => void;
  children: React.ReactNode;
}

const MOD_NAV: Array<{
  key: 'operations' | 'spending' | 'analytics' | 'store';
  label: string;
  desc: string;
  route: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    key: 'operations',
    label: 'Operations & Gate',
    desc: 'Pickups, Admissions, Welfare',
    route: '/app/operations',
    icon: ShieldCheck,
  },
  {
    key: 'spending',
    label: 'Spending & Budgets',
    desc: 'Suppliers, POs, Budgets',
    route: '/app/spending',
    icon: Wallet,
  },
  {
    key: 'analytics',
    label: 'Analytics & Transcripts',
    desc: 'Performance & History',
    route: '/app/analytics',
    icon: BarChart3,
  },
  {
    key: 'store',
    label: 'School Storefront',
    desc: 'POS, Stock & Parent Orders',
    route: '/app/store',
    icon: ShoppingBag,
  },
];

export const ModuleShell: React.FC<ModuleShellProps> = ({
  title,
  subtitle,
  active,
  onRefresh,
  children,
}) => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await signOut().finally(() => navigate('/login', { replace: true }));
  };

  const renderNav = (mobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/90 select-none">
      <div
        className={`h-16 px-4 flex items-center ${
          collapsed && !mobile ? 'justify-center' : 'justify-between'
        } border-b border-slate-100`}
      >
        <button
          type="button"
          onClick={() => navigate('/app/home')}
          className="flex items-center gap-2.5 cursor-pointer min-w-0"
        >
          <span className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
            <img src="/logo.png" alt="EduTrack Logo" className="w-full h-full object-contain" />
          </span>
          {(!collapsed || mobile) && (
            <div className="text-left leading-tight min-w-0">
              <div className="text-[14px] font-bold text-slate-900 truncate">EduTrack Suite</div>
              <div className="text-[11px] font-medium text-teal-700 truncate">School Modules</div>
            </div>
          )}
        </button>
        {mobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1.5">
        {(!collapsed || mobile) && (
          <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Extended Modules
          </div>
        )}
        {MOD_NAV.map((item) => {
          const Icon = item.icon;
          const isCurrent = item.key === active;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setMobileOpen(false);
                navigate(item.route);
              }}
              className={`w-full flex items-center ${
                collapsed && !mobile ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'
              } rounded-xl text-left transition cursor-pointer ${
                isCurrent
                  ? 'bg-[#0f172a] text-white font-semibold shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || mobile) && (
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div
                    className={`text-[10px] truncate ${isCurrent ? 'text-slate-300' : 'text-slate-400'}`}
                  >
                    {item.desc}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-100 space-y-1">
        <button
          type="button"
          onClick={() => navigate('/app/home')}
          className={`w-full flex items-center ${
            collapsed && !mobile ? 'justify-center px-0' : 'gap-2.5 px-3'
          } py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer`}
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          {(!collapsed || mobile) && <span>Back to Role Portal</span>}
        </button>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className={`w-full flex items-center ${
            collapsed && !mobile ? 'justify-center px-0' : 'gap-2.5 px-3'
          } py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || mobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <PortalErrorBoundary portalName={title}>
      <div className="min-h-screen bg-[#f5f7fa] flex">
        <div
          className={`hidden lg:block shrink-0 transition-[width] duration-200 ${collapsed ? 'w-[74px]' : 'w-[248px]'}`}
        >
          <div className="sticky top-0 h-screen">{renderNav(false)}</div>
        </div>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/45" onClick={() => setMobileOpen(false)} />
            <div className="relative z-10 w-[260px] h-full">{renderNav(true)}</div>
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-800"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-teal-700">
                  {subtitle}
                </p>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                  {title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/app/home')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Role Portal
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
          </header>

          <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
            {children}
          </main>
        </div>
      </div>
    </PortalErrorBoundary>
  );
};
