import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useCampaign } from '../context/CampaignContext';
import { GroupType } from '../types/campaign';

export const FilterBar: React.FC = () => {
  const { filters, setFilters, filterBounds, resetFilters } = useCampaign();

  const toggleRegion = (region: string) => {
    setFilters((prev) => {
      const exists = prev.regions.includes(region);
      const next = exists
        ? prev.regions.filter((r) => r !== region)
        : [...prev.regions, region];
      return { ...prev, regions: next.length > 0 ? next : [region] };
    });
  };

  const toggleGroup = (group: GroupType) => {
    setFilters((prev) => {
      const exists = prev.groups.includes(group);
      const next = exists
        ? prev.groups.filter((g) => g !== group)
        : [...prev.groups, group];
      return { ...prev, groups: next.length > 0 ? next : [group] };
    });
  };

  return (
    <section
      aria-label="Global analytics filters"
      className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-wrap items-end gap-4 justify-between"
    >
      <div className="flex flex-wrap items-end gap-4">
        {/* Campaign Select */}
        <div className="flex flex-col gap-1">
          <label htmlFor="filter-campaign" className="text-xs font-medium text-slate-600">
            Campaign
          </label>
          <select
            id="filter-campaign"
            value={filters.campaign}
            onChange={(e) => setFilters((prev) => ({ ...prev, campaign: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="All">All Campaigns</option>
            {filterBounds.campaigns.map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        {/* Date Range */}
        <div className="flex flex-col gap-1">
          <label htmlFor="filter-start-date" className="text-xs font-medium text-slate-600">
            Start Date
          </label>
          <input
            id="filter-start-date"
            type="date"
            value={filters.startDate}
            min={filterBounds.minDate}
            max={filters.endDate || filterBounds.maxDate}
            onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="filter-end-date" className="text-xs font-medium text-slate-600">
            End Date
          </label>
          <input
            id="filter-end-date"
            type="date"
            value={filters.endDate}
            min={filters.startDate || filterBounds.minDate}
            max={filterBounds.maxDate}
            onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        {/* Region Filter Buttons */}
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-600">Regions</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {filterBounds.regions.map((region) => {
              const active = filters.regions.includes(region);
              return (
                <button
                  key={region}
                  type="button"
                  onClick={() => toggleRegion(region)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0F2942] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {region}
                </button>
              );
            })}
          </div>
        </div>

        {/* Group Filter Buttons */}
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-600">Groups</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Treatment', 'Control'] as GroupType[]).map((grp) => {
              const active = filters.groups.includes(grp);
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => toggleGroup(grp)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0D9488] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {grp}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={resetFilters}
        className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Reset Filters</span>
      </button>
    </section>
  );
};
