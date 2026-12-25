import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Download,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  Database,
  Mail,
} from 'lucide-react';
import {
  ItemReport,
  ClaimRequest,
  UserProfile,
  ItemFlag,
  CategoryDoc,
} from '../types';
import { ConfirmModal } from './ConfirmModal';
import { exportReportsToSheet, sendGmailNotification } from '../lib/workspace';

interface AdminPanelProps {
  isAdmin: boolean;
  items: ItemReport[];
  claims: ClaimRequest[];
  users: UserProfile[];
  flags: ItemFlag[];
  categories: CategoryDoc[];
  accessToken: string | null;
  onApproveClaim: (claim: ClaimRequest, remarks: string) => Promise<void>;
  onRejectClaim: (claim: ClaimRequest, remarks: string) => Promise<void>;
  onMarkRecovered: (item: ItemReport) => Promise<void>;
  onDeleteItem: (item: ItemReport) => Promise<void>;
  onAddCategory: (name: string, description: string) => Promise<void>;
  onDeleteCategory: (cat: CategoryDoc) => Promise<void>;
  onResolveFlag: (flag: ItemFlag) => Promise<void>;
  onSeedDemoData: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

const CHART_COLORS = ['#2563eb', '#6d28d9', '#059669', '#d97706', '#dc2626'];

export function AdminPanel({
  isAdmin,
  items,
  claims,
  users,
  flags,
  categories,
  accessToken,
  onApproveClaim,
  onRejectClaim,
  onMarkRecovered,
  onDeleteItem,
  onAddCategory,
  onDeleteCategory,
  onResolveFlag,
  onSeedDemoData,
  notify,
}: AdminPanelProps) {
  const [tab, setTab] = useState<'overview' | 'claims' | 'items' | 'users' | 'flags' | 'categories'>('overview');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [busy, setBusy] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const stats = useMemo(() => {
    const lost = items.filter((i) => i.itemType === 'Lost').length;
    const found = items.filter((i) => i.itemType === 'Found').length;
    const recovered = items.filter((i) => i.status === 'Recovered').length;
    const pendingClaims = claims.filter((c) => c.status === 'Pending').length;
    return { lost, found, recovered, pendingClaims };
  }, [items, claims]);

  const categoryChartData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of items) {
      map[item.category] = (map[item.category] || 0) + 1;
    }
    return Object.entries(map)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [items]);

  const statusChartData = useMemo(
    () => [
      { name: 'Lost Active', value: items.filter((i) => i.itemType === 'Lost' && i.status !== 'Recovered').length },
      { name: 'Found Active', value: items.filter((i) => i.itemType === 'Found' && i.status !== 'Recovered').length },
      { name: 'Recovered', value: stats.recovered },
      { name: 'Flagged', value: items.filter((i) => i.status === 'Flagged').length },
    ].filter((d) => d.value > 0),
    [items, stats.recovered]
  );

  const handleDownloadCsv = () => {
    const header = 'ID,Type,Item Name,Category,Location,Date,Status,Reporter';
    const rows = items.map((i) =>
      [i.id, i.itemType, i.itemName, i.category, i.location, i.incidentDate, i.status, i.ownerName]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusfind-admin-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const execute = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err: any) {
      notify(err?.message || 'Action failed.', 'error');
    } finally {
      setBusy(false);
      setConfirmState(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {isAdmin ? 'Admin Operations Dashboard' : 'Faculty Verification Console'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Review claim ownership proof, monitor campus hotspots, and manage reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: 'Load Campus Sample Data?',
                  description:
                    'Adds 6 realistic campus lost/found listings (with generated photography) and default categories once if not already seeded.',
                  confirmLabel: 'Load Sample Data',
                  action: onSeedDemoData,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Database className="w-3.5 h-3.5" />
              Seed Sample Data
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
          {accessToken && (
            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: 'Export to Google Sheets?',
                  description: `Creates a new spreadsheet with ${items.length} item reports and ${claims.length} claims.`,
                  confirmLabel: 'Export Sheet',
                  action: async () => {
                    const res = await exportReportsToSheet(accessToken, items, claims);
                    notify(`Exported spreadsheet: ${res.spreadsheetId}`);
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Sync Sheets
            </button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Users', value: users.length || '—' },
          { label: 'Lost Reports', value: stats.lost },
          { label: 'Found Reports', value: stats.found },
          { label: 'Recovered', value: stats.recovered },
          { label: 'Pending Claims', value: stats.pendingClaims },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto w-fit max-w-full">
        {[
          { id: 'overview', label: 'Analytics' },
          { id: 'claims', label: `Claims (${stats.pendingClaims})` },
          { id: 'items', label: `Items (${items.length})` },
          ...(isAdmin ? [{ id: 'users', label: `Users (${users.length})` }] : []),
          ...(isAdmin ? [{ id: 'flags', label: `Flags (${flags.filter((f) => f.status === 'Open').length})` }] : []),
          ...(isAdmin ? [{ id: 'categories', label: 'Categories' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Reports by Category
            </h3>
            {categoryChartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-sm text-slate-500">
                No item data yet.
              </div>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Recovery Breakdown
            </h3>
            {statusChartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-sm text-slate-500">
                No status data yet.
              </div>
            ) : (
              <div className="h-64 flex flex-col">
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {statusChartData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                  {statusChartData.map((d, idx) => (
                    <span key={d.name} className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                      {d.name}: <strong className="font-mono tabular-nums">{d.value}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'claims' && (
        <div className="space-y-4">
          {claims.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              No claim requests submitted yet.
            </div>
          ) : (
            claims.map((claim) => (
              <div
                key={claim.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Claim by {claim.claimantName} · Status: {claim.status}
                    </p>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {claim.itemName}
                    </h4>
                  </div>
                  {typeof claim.decisionScore === 'number' && (
                    <div className="text-right">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Proof Strength</p>
                      <p className="text-lg font-semibold font-mono tabular-nums text-violet-700 dark:text-violet-400">
                        {claim.decisionScore}/100
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-700 dark:text-slate-300 space-y-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Private Ownership Proof</p>
                  <p>{claim.proofDescription}</p>
                  {claim.identificationDetails && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                      Additional identifiers: {claim.identificationDetails}
                    </p>
                  )}
                </div>

                {claim.status === 'Pending' && (
                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <input
                      type="text"
                      value={remarksMap[claim.id] || ''}
                      onChange={(e) => setRemarksMap((p) => ({ ...p, [claim.id]: e.target.value }))}
                      placeholder="Add verification remarks (e.g. pickup counter, reason)..."
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => execute(() => onApproveClaim(claim, remarksMap[claim.id] || 'Ownership verified. Ready for pickup at Admin Desk.'))}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => execute(() => onRejectClaim(claim, remarksMap[claim.id] || 'Insufficient ownership verification provided.'))}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      {accessToken && claim.claimantEmail && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'Email Claimant via Gmail?',
                              description: `Send a claim status email to ${claim.claimantEmail} regarding "${claim.itemName}".`,
                              confirmLabel: 'Send Email',
                              action: async () => {
                                await sendGmailNotification(
                                  accessToken,
                                  claim.claimantEmail!,
                                  `CampusFind Claim Update: ${claim.itemName}`,
                                  `Hello ${claim.claimantName},\n\nYour claim for "${claim.itemName}" is currently ${claim.status}.\nRemarks: ${remarksMap[claim.id] || claim.adminRemarks || 'Please visit the Admin Lost & Found Desk with your campus ID.'}\n\n— CampusFind Team`
                                );
                                notify(`Email sent to ${claim.claimantEmail}`);
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'items' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Item</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Location</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{item.itemName}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{item.itemType}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{item.location}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">{item.incidentDate}</td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">{item.status}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {isAdmin && item.status !== 'Recovered' && (
                        <button
                          type="button"
                          onClick={() => execute(() => onMarkRecovered(item))}
                          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Mark Recovered
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'Remove Reported Item?',
                              description: `Permanently delete "${item.itemName}" from the campus catalog?`,
                              confirmLabel: 'Delete Item',
                              destructive: true,
                              action: () => onDeleteItem(item),
                            })
                          }
                          className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && isAdmin && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Name</th>
                  <th className="py-3 px-4 font-medium">College ID</th>
                  <th className="py-3 px-4 font-medium">Department</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{u.displayName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{u.collegeId || '—'}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{u.department || '—'}</td>
                    <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700 dark:text-slate-300">{u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'flags' && isAdmin && (
        <div className="space-y-3">
          {flags.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              No suspicious listing flags reported.
            </div>
          ) : (
            flags.map((flag) => (
              <div
                key={flag.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{flag.itemName}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{flag.reason}</p>
                </div>
                {flag.status === 'Open' ? (
                  <button
                    type="button"
                    onClick={() => execute(() => onResolveFlag(flag))}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Mark Resolved
                  </button>
                ) : (
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Resolved</span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'categories' && isAdmin && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newCatName.trim()) return;
              execute(async () => {
                await onAddCategory(newCatName.trim(), newCatDesc.trim());
                setNewCatName('');
                setNewCatDesc('');
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="sm:col-span-4 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description"
              className="sm:col-span-6 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={busy || !newCatName.trim()}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {categories.map((cat) => (
              <li key={cat.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{cat.name}</span>
                  {cat.description && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">{cat.description}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => execute(() => onDeleteCategory(cat))}
                  aria-label={`Delete ${cat.name}`}
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {confirmState && (
        <ConfirmModal
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          busy={busy}
          onConfirm={() => execute(confirmState.action)}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
