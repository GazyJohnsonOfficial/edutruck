import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  Calculator,
  ChevronDown,
  ClipboardCheck,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';

export type StoreNavTab =
  | 'overview'
  | 'pos'
  | 'sessions'
  | 'orders'
  | 'products'
  | 'locations'
  | 'receiving'
  | 'ledger'
  | 'returns'
  | 'adjustments'
  | 'stocktakes'
  | 'issues'
  | 'reports';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{
    id: StoreNavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badgeKey?: 'orders' | 'approvals' | 'lowStock';
  }>;
}> = [
  {
    title: 'Store Desk',
    items: [
      { id: 'overview', label: 'Dashboard', icon: LayoutGrid },
      { id: 'pos', label: 'Point of Sale', icon: ShoppingCart },
      { id: 'sessions', label: 'Till Sessions', icon: Wallet },
      { id: 'orders', label: 'Parent Orders', icon: ShoppingBag, badgeKey: 'orders' },
    ],
  },
  {
    title: 'Stock & Supply',
    items: [
      { id: 'products', label: 'Products & Prices', icon: Package, badgeKey: 'lowStock' },
      { id: 'locations', label: 'Locations & Transfers', icon: ArrowLeftRight },
      { id: 'receiving', label: 'Receiving & Suppliers', icon: Truck },
      { id: 'ledger', label: 'Stock Ledger', icon: History },
    ],
  },
  {
    title: 'Controls & Reports',
    items: [
      { id: 'returns', label: 'Customer Returns', icon: RotateCcw },
      { id: 'adjustments', label: 'Adjustments', icon: AlertTriangle, badgeKey: 'approvals' },
      { id: 'stocktakes', label: 'Stocktakes', icon: ClipboardCheck },
      { id: 'issues', label: 'Dept Issues', icon: Building2 },
      { id: 'reports', label: 'Store Reports', icon: BarChart3 },
    ],
  },
];

interface StoreShellProps {
  activeTab: StoreNavTab;
  onSelectTab: (tab: StoreNavTab) => void;
  schoolName: string;
  fullName: string;
  email: string;
  search: string;
  onSearchChange: (v: string) => void;
  hasOpenTill: boolean;
  badges: { orders: number; approvals: number; lowStock: number };
  heldRoles: Array<{ key: string; name: string }>;
  onSwitchRole: (roleKey: string) => void;
  onRefresh: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const StoreShell: React.FC<StoreShellProps> = ({
  activeTab,
  onSelectTab,
  schoolName,
  fullName,
  email,
  search,
  onSearchChange,
  hasOpenTill,
  badges,
  heldRoles,
  onSwitchRole,
  onRefresh,
  onLogout,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'ST';

  const getBadge = (key?: 'orders' | 'approvals' | 'lowStock') => {
    if (!key) return 0;
    return badges[key] ?? 0;
  };

  const renderSidebar = (isMobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/90 select-none">
      <div
        className={`h-16 px-4 flex items-center ${collapsed && !isMobile ? 'justify-center' : 'justify-between'} border-b border-slate-100`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectTab('overview');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 cursor-pointer min-w-0"
        >
          <span className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
            <img src="/logo.png" alt="EduTrack Logo" className="w-full h-full object-contain" />
          </span>
          {(!collapsed || isMobile) && (
            <div className="text-left leading-tight min-w-0">
              <div className="text-[14px] font-bold text-slate-900 truncate">EduTrack Store</div>
              <div className="text-[11px] font-medium text-teal-700 truncate">{schoolName}</div>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="Toggle sidebar"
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

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            {(!collapsed || isMobile) && (
              <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badge = getBadge(item.badgeKey);
              return (
                <button
                  key={item.id}
                  type="button"
                  title={collapsed && !isMobile ? item.label : undefined}
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileOpen(false);
                  }}
                  className={`w-full flex items-center ${
                    collapsed && !isMobile
                      ? 'justify-center px-0 py-2.5'
                      : 'justify-between px-3 py-2'
                  } rounded-xl text-[13px] transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0f172a] text-white font-semibold shadow-xs'
                      : 'text-slate-700 font-medium hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </span>
                  {badge > 0 && (!collapsed || isMobile) && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                        active ? 'bg-teal-400 text-slate-950' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-100">
        <button
          type="button"
          onClick={onLogout}
          className={`w-full flex items-center ${
            collapsed && !isMobile ? 'justify-center px-0' : 'gap-2.5 px-3'
          } py-2 rounded-xl text-[13px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f7fa] flex">
      {/* Desktop Sidebar */}
      <div
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${collapsed ? 'w-[74px]' : 'w-[248px]'}`}
      >
        <div className="sticky top-0 h-screen">{renderSidebar(false)}</div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full">{renderSidebar(true)}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open store navigation"
              className="lg:hidden w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-800"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <Calculator className="w-4 h-4 text-teal-700" />
              <span className="text-sm font-bold text-slate-900">Storekeeper & Campus Shop</span>
            </div>
          </div>

          {/* Search */}
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search SKU, barcode, item, or order..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('sessions')}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                hasOpenTill
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${hasOpenTill ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}
              />
              {hasOpenTill ? 'Till Open' : 'Till Closed'}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Refresh
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl hover:bg-slate-100 px-1.5 py-1 cursor-pointer"
              >
                <span className="w-8 h-8 rounded-xl bg-teal-700 text-white text-xs font-bold flex items-center justify-center">
                  {initials}
                </span>
                <span className="hidden md:block text-left leading-tight">
                  <span className="block text-xs font-semibold text-slate-900">{fullName}</span>
                  <span className="block text-[10px] text-slate-500">Storekeeper</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 w-60 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 space-y-2">
                  <div className="pb-2 border-b border-slate-100">
                    <div className="text-xs font-bold text-slate-900">{fullName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{email}</div>
                  </div>
                  {heldRoles.filter((r) => r.key !== 'store_staff').length > 0 && (
                    <div className="space-y-1 pb-2 border-b border-slate-100">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Switch Portal
                      </div>
                      {heldRoles
                        .filter((r) => r.key !== 'store_staff')
                        .map((r) => (
                          <button
                            key={r.key}
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              onSwitchRole(r.key);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center justify-between cursor-pointer"
                          >
                            <span>{r.name}</span>
                            <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                          </button>
                        ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">{children}</main>
      </div>
    </div>
  );
};
