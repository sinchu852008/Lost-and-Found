import { useState } from 'react';
import {
  FileSpreadsheet,
  FolderOpen,
  Mail,
  Users,
  ExternalLink,
  RefreshCw,
  Send,
  Upload,
} from 'lucide-react';
import { ItemReport, ClaimRequest } from '../types';
import {
  exportReportsToSheet,
  listDriveFiles,
  uploadFileToDrive,
  listRecentCampusEmails,
  sendGmailNotification,
  listContacts,
  GmailSummary,
  ContactSummary,
} from '../lib/workspace';
import { ConfirmModal } from './ConfirmModal';

interface WorkspaceHubProps {
  accessToken: string | null;
  onReconnect: () => void;
  items: ItemReport[];
  claims: ClaimRequest[];
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export function WorkspaceHub({
  accessToken,
  onReconnect,
  items,
  claims,
  notify,
}: WorkspaceHubProps) {
  const [activeTab, setActiveTab] = useState<'sheets' | 'drive' | 'gmail' | 'contacts'>('sheets');
  const [busy, setBusy] = useState(false);

  const [lastSheetUrl, setLastSheetUrl] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<Array<{ id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }>>([]);
  const [emails, setEmails] = useState<GmailSummary[]>([]);
  const [contacts, setContacts] = useState<ContactSummary[]>([]);

  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('CampusFind Lost & Found Update');
  const [mailBody, setMailBody] = useState('');

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);

  if (!accessToken) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center max-w-xl mx-auto">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">
          Connect Google Workspace
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
          Sign in again with Google to authorize live access to Google Sheets, Google Drive, Gmail, and Google Contacts for this session.
        </p>
        <button
          type="button"
          onClick={onReconnect}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
        >
          Reconnect Google Account
        </button>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err: any) {
      const message = err?.message || 'Workspace action failed.';
      notify(message.includes('AUTH_EXPIRED') ? 'Session expired — please reconnect Google.' : message, 'error');
    } finally {
      setBusy(false);
      setConfirmState(null);
    }
  };

  const handleLoadDrive = () =>
    runAction(async () => {
      const files = await listDriveFiles(accessToken);
      setDriveFiles(files);
      notify(`Loaded ${files.length} Drive file(s).`);
    });

  const handleLoadEmails = () =>
    runAction(async () => {
      const list = await listRecentCampusEmails(accessToken);
      setEmails(list);
      notify(`Loaded ${list.length} recent email(s).`);
    });

  const handleLoadContacts = () =>
    runAction(async () => {
      const list = await listContacts(accessToken);
      setContacts(list);
      notify(`Loaded ${list.length} contact(s).`);
    });

  const buildCsvSnapshot = () => {
    const header = 'ID,Type,Item Name,Category,Location,Date,Status,Reporter';
    const rows = items.map((i) =>
      [i.id, i.itemType, i.itemName, i.category, i.location, i.incidentDate, i.status, i.ownerName]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    return [header, ...rows].join('\n');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Google Workspace Hub
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Export live reports to Sheets, archive records in Drive, notify owners via Gmail, and pick recipients from Contacts.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {[
            { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet },
            { id: 'drive', label: 'Drive', icon: FolderOpen },
            { id: 'gmail', label: 'Gmail', icon: Mail },
            { id: 'contacts', label: 'Contacts', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'sheets' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Export Campus Logs to Google Sheets
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Creates a new spreadsheet with separate <span className="font-medium">Items</span> ({items.length}) and{' '}
                <span className="font-medium">Claims</span> ({claims.length}) tabs.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: 'Create Google Sheet Export?',
                  description: `This will create a new Google Spreadsheet in your Drive containing ${items.length} item report(s) and ${claims.length} claim record(s).`,
                  confirmLabel: 'Create Spreadsheet',
                  action: async () => {
                    const res = await exportReportsToSheet(accessToken, items, claims);
                    setLastSheetUrl(res.spreadsheetUrl);
                    notify('Google Sheet created and populated.');
                  },
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export to Sheets
            </button>
          </div>
          {lastSheetUrl && (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <span className="text-sm text-slate-700 dark:text-slate-300">Latest spreadsheet ready</span>
              <a
                href={lastSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Spreadsheet
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      )}

      {activeTab === 'drive' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Google Drive Archive
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Save CSV snapshots of campus logs or review files created by CampusFind.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: 'Upload CSV Snapshot to Google Drive?',
                    description: `A CSV file containing ${items.length} campus report(s) will be saved to your Google Drive.`,
                    confirmLabel: 'Upload CSV',
                    action: async () => {
                      const fileName = `campusfind-log-${new Date().toISOString().slice(0, 10)}.csv`;
                      await uploadFileToDrive(accessToken, fileName, 'text/csv', buildCsvSnapshot());
                      notify(`Uploaded ${fileName} to Drive.`);
                      const files = await listDriveFiles(accessToken);
                      setDriveFiles(files);
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                <Upload className="w-3.5 h-3.5" />
                Save CSV Snapshot
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleLoadDrive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Files
              </button>
            </div>
          </div>

          {driveFiles.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
              Click Refresh Files to list documents saved in your Drive by CampusFind.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">File Name</th>
                    <th className="py-2.5 px-4 font-medium">Type</th>
                    <th className="py-2.5 px-4 font-medium">Modified</th>
                    <th className="py-2.5 pl-4 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {driveFiles.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                        {f.name}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {f.mimeType.split('.').pop()}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {f.modifiedTime ? f.modifiedTime.slice(0, 10) : '—'}
                      </td>
                      <td className="py-2.5 pl-4 text-right">
                        {f.webViewLink && (
                          <a
                            href={f.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'gmail' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Send Campus Email Notification
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Recipient Email</label>
                <input
                  type="email"
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  placeholder="student@college.edu"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Subject</label>
                <input
                  type="text"
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Message</label>
                <textarea
                  rows={4}
                  value={mailBody}
                  onChange={(e) => setMailBody(e.target.value)}
                  placeholder="Write update regarding item match or pickup hours..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                disabled={busy || !mailTo.trim() || !mailBody.trim()}
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: 'Send Email via Gmail?',
                    description: `Send "${mailSubject}" to ${mailTo.trim()} from your connected Gmail account?`,
                    confirmLabel: 'Send Email',
                    action: async () => {
                      await sendGmailNotification(accessToken, mailTo, mailSubject, mailBody);
                      setMailBody('');
                      notify(`Email sent to ${mailTo}.`);
                    },
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Send via Gmail
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Inbox Messages
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={handleLoadEmails}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Fetch Inbox
              </button>
            </div>
            {emails.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                Click Fetch Inbox to load your latest Gmail messages.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {emails.map((m) => (
                  <li key={m.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {m.subject}
                      </p>
                      <span className="text-xs text-slate-400 shrink-0 font-mono">{m.date.slice(0, 16)}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{m.from}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{m.snippet}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {activeTab === 'contacts' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Google Contacts Lookup
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a campus contact to pre-fill an email notification.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleLoadContacts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Load Contacts
            </button>
          </div>
          {contacts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
              Click Load Contacts to view recipients from Google Contacts.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {contacts.map((c) => (
                <li key={c.resourceName} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{c.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {c.email}
                      {c.organization ? ` · ${c.organization}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMailTo(c.email);
                      setActiveTab('gmail');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    Compose Email
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {confirmState && (
        <ConfirmModal
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          busy={busy}
          onConfirm={() => runAction(confirmState.action)}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
