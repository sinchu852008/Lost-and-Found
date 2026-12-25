import { useMemo } from 'react';
import { CAMPUS_ZONES } from '../constants';
import { ItemReport } from '../types';
import { MapPin } from 'lucide-react';

interface CampusMapProps {
  items: ItemReport[];
  selectedLocation?: string;
  onSelectLocation: (locationName: string) => void;
}

export function CampusMap({ items, selectedLocation, onSelectLocation }: CampusMapProps) {
  const countsByZone = useMemo(() => {
    const map: Record<string, { lost: number; found: number; recovered: number }> = {};
    for (const z of CAMPUS_ZONES) {
      map[z.name] = { lost: 0, found: 0, recovered: 0 };
    }
    for (const item of items) {
      const z = CAMPUS_ZONES.find(
        (cz) => cz.name.toLowerCase() === item.location.toLowerCase() || item.location.toLowerCase().includes(cz.shortLabel.toLowerCase())
      );
      if (!z) continue;
      if (item.status === 'Recovered') map[z.name].recovered += 1;
      else if (item.itemType === 'Lost') map[z.name].lost += 1;
      else map[z.name].found += 1;
    }
    return map;
  }, [items]);

  const activeZone = CAMPUS_ZONES.find((z) => z.name === selectedLocation);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Interactive Campus Zone Map
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select any building to filter lost and found reports by location.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
            Found
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-violet-600 inline-block" />
            Lost
          </span>
          {selectedLocation && (
            <button
              type="button"
              onClick={() => onSelectLocation('')}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              Clear zone
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-9 p-4 bg-slate-50 dark:bg-slate-950/60 overflow-x-auto">
          <svg
            viewBox="0 0 740 465"
            className="w-full min-w-[560px] h-auto select-none"
            role="img"
            aria-label="Campus building map showing lost and found counts"
          >
            {/* Subtle campus grid & walkways */}
            <rect x="0" y="0" width="740" height="465" rx="12" className="fill-slate-100 dark:fill-slate-900/90" />
            <path
              d="M 35 172 L 705 172 M 35 322 L 705 322 M 250 25 L 250 445 M 485 25 L 485 445"
              strokeWidth="12"
              strokeLinecap="round"
              className="stroke-white dark:stroke-slate-800/80"
            />
            <path
              d="M 35 172 L 705 172 M 35 322 L 705 322 M 250 25 L 250 445 M 485 25 L 485 445"
              strokeWidth="1.5"
              strokeDasharray="6 6"
              className="stroke-slate-300 dark:stroke-slate-700"
            />

            {/* Building polygons */}
            {CAMPUS_ZONES.map((zone) => {
              const counts = countsByZone[zone.name] || { lost: 0, found: 0, recovered: 0 };
              const isSelected = selectedLocation === zone.name;
              const total = counts.lost + counts.found;

              return (
                <g
                  key={zone.id}
                  onClick={() => onSelectLocation(isSelected ? '' : zone.name)}
                  className="cursor-pointer group"
                  role="button"
                  tabIndex={0}
                  aria-label={`${zone.name}: ${counts.lost} lost, ${counts.found} found`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectLocation(isSelected ? '' : zone.name);
                    }
                  }}
                >
                  <rect
                    x={zone.x}
                    y={zone.y}
                    width={zone.w}
                    height={zone.h}
                    rx="10"
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    className={
                      isSelected
                        ? 'fill-blue-50 dark:fill-blue-950/70 stroke-blue-600 dark:stroke-blue-400 transition-colors'
                        : 'fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700 group-hover:stroke-blue-500 dark:group-hover:stroke-blue-400 transition-colors'
                    }
                  />
                  <text
                    x={zone.x + 14}
                    y={zone.y + 30}
                    className={`text-[13px] font-semibold ${
                      isSelected
                        ? 'fill-blue-900 dark:fill-blue-100'
                        : 'fill-slate-900 dark:fill-slate-100'
                    }`}
                    style={{ fontFamily: 'Outfit, sans-serif' }}
                  >
                    {zone.shortLabel}
                  </text>
                  <text
                    x={zone.x + 14}
                    y={zone.y + 52}
                    className="text-[11px] fill-slate-500 dark:fill-slate-400"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {total === 0 ? 'No active items' : `${total} active report${total > 1 ? 's' : ''}`}
                  </text>

                  {/* Count indicators */}
                  {counts.lost > 0 && (
                    <g transform={`translate(${zone.x + 14}, ${zone.y + zone.h - 28})`}>
                      <rect width="54" height="20" rx="4" className="fill-violet-600" />
                      <text x="27" y="13.5" textAnchor="middle" className="fill-white text-[10px] font-semibold">
                        {counts.lost} Lost
                      </text>
                    </g>
                  )}
                  {counts.found > 0 && (
                    <g transform={`translate(${zone.x + (counts.lost > 0 ? 74 : 14)}, ${zone.y + zone.h - 28})`}>
                      <rect width="60" height="20" rx="4" className="fill-blue-600" />
                      <text x="30" y="13.5" textAnchor="middle" className="fill-white text-[10px] font-semibold">
                        {counts.found} Found
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-3 p-5 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
          {activeZone ? (
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 mb-2">
                <MapPin className="w-3.5 h-3.5" />
                Selected Zone
              </div>
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                {activeZone.name}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                {activeZone.description}
              </p>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 dark:text-slate-400">Lost reports</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {countsByZone[activeZone.name]?.lost || 0}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 dark:text-slate-400">Found reports</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {countsByZone[activeZone.name]?.found || 0}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-slate-500 dark:text-slate-400">Recovered</dt>
                  <dd className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                    {countsByZone[activeZone.name]?.recovered || 0}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Campus Buildings
              </h4>
              <ul className="space-y-1">
                {CAMPUS_ZONES.map((z) => {
                  const total = (countsByZone[z.name]?.lost || 0) + (countsByZone[z.name]?.found || 0);
                  return (
                    <li key={z.id}>
                      <button
                        type="button"
                        onClick={() => onSelectLocation(z.name)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="truncate">{z.name}</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 ml-2">
                          {total}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Need nearby transit or campus desk directions? Open any item detail page to run location grounding lookup.
          </p>
        </div>
      </div>
    </div>
  );
}
