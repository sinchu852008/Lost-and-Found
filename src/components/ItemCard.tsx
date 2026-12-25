import { useState } from 'react';
import {
  Laptop,
  Wallet,
  Key,
  BookOpen,
  CreditCard,
  Headphones,
  Package,
  MapPin,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Flag,
} from 'lucide-react';
import { ItemReport } from '../types';

export function CategoryIcon({ category, className = 'w-4 h-4' }: { category: string; className?: string }) {
  const c = category.toLowerCase();
  if (c.includes('electr') || c.includes('phone') || c.includes('laptop')) return <Laptop className={className} />;
  if (c.includes('wallet') || c.includes('bag')) return <Wallet className={className} />;
  if (c.includes('key')) return <Key className={className} />;
  if (c.includes('book') || c.includes('note')) return <BookOpen className={className} />;
  if (c.includes('id') || c.includes('card')) return <CreditCard className={className} />;
  if (c.includes('access') || c.includes('audio')) return <Headphones className={className} />;
  return <Package className={className} />;
}

export function StatusLabel({ status }: { status: ItemReport['status'] }) {
  const map: Record<ItemReport['status'], { color: string; icon: React.ReactNode }> = {
    Open: { color: 'text-blue-700 dark:text-blue-400', icon: <Search className="w-3.5 h-3.5" /> },
    Matched: { color: 'text-violet-700 dark:text-violet-400', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    'Claim Pending': { color: 'text-amber-700 dark:text-amber-400', icon: <Clock className="w-3.5 h-3.5" /> },
    Recovered: { color: 'text-emerald-700 dark:text-emerald-400', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    Flagged: { color: 'text-red-700 dark:text-red-400', icon: <Flag className="w-3.5 h-3.5" /> },
  };
  const cfg = map[status] || { color: 'text-slate-600 dark:text-slate-400', icon: <AlertTriangle className="w-3.5 h-3.5" /> };
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${cfg.color}`}>
      {cfg.icon}
      {status}
    </span>
  );
}

interface ItemCardProps {
  item: ItemReport;
  onSelect: (item: ItemReport) => void;
  matchScore?: number;
}

export function ItemCard({ item, onSelect, matchScore }: ItemCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="group text-left w-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:border-blue-300 dark:hover:border-blue-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        {item.imageUrl && !imgFailed ? (
          <img
            src={item.imageUrl}
            alt={item.itemName}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 via-blue-50/60 to-violet-50/60 dark:from-slate-800 dark:via-slate-800 dark:to-indigo-950/50 text-slate-400 dark:text-slate-500 px-4 text-center">
            <CategoryIcon category={item.category} className="w-9 h-9" />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 line-clamp-1">
              {item.category}
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/70 to-transparent pointer-events-none" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs font-medium text-white">
          <span>{item.itemType === 'Lost' ? 'Lost Item' : 'Found Item'}</span>
          {typeof matchScore === 'number' && (
            <span className="font-mono tabular-nums">{matchScore}% match</span>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">{item.category}</span>
          <StatusLabel status={item.status} />
        </div>

        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {item.itemName}
        </h3>

        <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
          {item.description}
        </p>

        <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{item.location}</span>
          </span>
          <span className="font-mono tabular-nums shrink-0">{item.incidentDate}</span>
        </div>
      </div>
    </button>
  );
}
