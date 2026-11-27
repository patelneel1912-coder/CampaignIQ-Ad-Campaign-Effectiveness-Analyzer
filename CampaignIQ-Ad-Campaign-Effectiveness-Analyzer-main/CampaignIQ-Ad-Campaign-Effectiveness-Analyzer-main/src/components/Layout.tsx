import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Database,
  FileSpreadsheet,
  FlaskConical,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sigma,
  Download,
} from 'lucide-react';
import { useCampaign } from '../context/CampaignContext';
import { PageId } from '../types/campaign';
import { exportPdfReport } from '../utils/exportUtils';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
  { id: 'dataset', label: 'Dataset Management', icon: Database },
  { id: 'eda', label: 'Exploratory Analysis', icon: BarChart3 },
  { id: 'statistics', label: 'Statistical Analysis', icon: Sigma },
  { id: 'comparison', label: 'Campaign Comparison', icon: GitCompareArrows },
  { id: 'simulator', label: 'Impact Simulator', icon: FlaskConical },
  { id: 'reports', label: 'Reports & Export', icon: FileSpreadsheet },
  { id: 'about', label: 'About Project', icon: BookOpen },
];

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ activePage, onNavigate, children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    datasetName,
    filteredData,
    filters,
    descriptiveStats,
    pairedTTest,
    didResult,
    bootstrapResult,
    parallelTrends,
    campaignComparisons,
  } = useCampaign();

  const currentItem = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

  const handleQuickPdf = () => {
    const totalSales = filteredData.reduce((a, r) => a + r.sales, 0);
    const storeCount = new Set(filteredData.map((r) => r.store_id)).size;
    exportPdfReport({
      datasetName,
      filters,
      recordCount: filteredData.length,
      storeCount,
      totalSales,
      descriptive: descriptiveStats,
      paired: pairedTTest,
      did: didResult,
      bootstrap: bootstrapResult,
      parallelTrends,
      comparisonRows: campaignComparisons,
    });
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Mobile drawer backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-[#0F2942] text-slate-100 flex flex-col shrink-0 transition-[width,transform] duration-200 ease-out ${
          collapsed ? 'lg:w-[68px]' : 'lg:w-[252px]'
        } ${mobileOpen ? 'translate-x-0 w-[252px]' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          {!collapsed && (
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="text-left font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded"
            >
              CampaignIQ
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  isActive
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="px-4 py-3.5 border-t border-white/10 text-xs text-slate-300 leading-relaxed">
            <div className="font-medium text-white">Causal Analytics Engine</div>
            <div className="text-slate-400 mt-0.5 tabular-nums">
              DiD · Paired t-Test · CR1 Cluster SE
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, concise unboxed context + 1 primary CTA on right */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 font-medium whitespace-nowrap hidden sm:inline">
                CampaignIQ
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-base font-semibold text-[#0F2942] truncate">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap">
              <span className="font-mono text-slate-700 truncate max-w-[200px]">{datasetName}</span>
              <span aria-hidden="true">·</span>
              <span>{filteredData.length.toLocaleString()} active rows</span>
            </div>
            <button
              type="button"
              onClick={handleQuickPdf}
              disabled={filteredData.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2942] text-white text-xs font-medium hover:bg-[#163a5c] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PDF Report</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
