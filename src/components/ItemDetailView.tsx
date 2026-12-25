import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  MapPin,
  Calendar,
  Flag,
  QrCode,
  Download,
  FileImage,
  ShieldCheck,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import { ItemReport } from '../types';
import { CategoryIcon, StatusLabel } from './ItemCard';

interface ItemDetailViewProps {
  item: ItemReport;
  currentUserId?: string;
  isSignedIn: boolean;
  onBack: () => void;
  onRequireSignIn: () => void;
  onSubmitClaim: (proof: string, details: string, decisionScore?: number, decisionSummary?: string) => Promise<void>;
  onFlagItem: (reason: string) => Promise<void>;
  onOpenPosterStudio: (item: ItemReport) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export function ItemDetailView({
  item,
  currentUserId,
  isSignedIn,
  onBack,
  onRequireSignIn,
  onSubmitClaim,
  onFlagItem,
  onOpenPosterStudio,
  notify,
}: ItemDetailViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  const [showClaim, setShowClaim] = useState(false);
  const [proof, setProof] = useState('');
  const [details, setDetails] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [proofPreview, setProofPreview] = useState<{ score: number; summary: string } | null>(null);

  const [showFlag, setShowFlag] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);

  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [nearbyText, setNearbyText] = useState('');
  const [nearbyPlaces, setNearbyPlaces] = useState<Array<{ name?: string; url: string }>>([]);

  useEffect(() => {
    const value = item.qrCodeValue || `CAMPUSFIND:${item.id}`;
    QRCode.toDataURL(value, { width: 220, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [item.id, item.qrCodeValue]);

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = `campusfind-qr-${item.id.slice(0, 8)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (proof.trim().length < 10) {
      notify('Please provide at least 10 characters of ownership proof.', 'error');
      return;
    }
    setClaimBusy(true);
    try {
      let decisionScore: number | undefined;
      let decisionSummary: string | undefined;
      try {
        const res = await fetch('/api/ai/decision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'claim_verify',
            item: {
              itemName: item.itemName,
              category: item.category,
              description: item.description,
              distinguishingFeatures: item.distinguishingFeatures,
              location: item.location,
            },
            claimProof: proof.trim(),
          }),
        });
        if (res.ok) {
          const d = await res.json();
          decisionScore = d.decisionScore;
          decisionSummary = d.topLabel;
        }
      } catch {
        // Non-fatal if Decision API is unavailable
      }
      await onSubmitClaim(proof.trim(), details.trim(), decisionScore, decisionSummary);
      setProof('');
      setDetails('');
      setShowClaim(false);
    } finally {
      setClaimBusy(false);
    }
  };

  const handlePreviewProof = async () => {
    if (proof.trim().length < 10) return;
    try {
      const res = await fetch('/api/ai/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'claim_verify',
          item: {
            itemName: item.itemName,
            category: item.category,
            description: item.description,
            distinguishingFeatures: item.distinguishingFeatures,
            location: item.location,
          },
          claimProof: proof.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not score proof.');
      setProofPreview({ score: d.decisionScore, summary: d.topLabel });
    } catch (err: any) {
      notify(err?.message || 'Proof strength check unavailable.', 'error');
    }
  };

  const handleFlagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (flagReason.trim().length < 5) return;
    setFlagBusy(true);
    try {
      await onFlagItem(flagReason.trim());
      setFlagReason('');
      setShowFlag(false);
    } finally {
      setFlagBusy(false);
    }
  };

  const handleLookupNearby = async () => {
    setNearbyBusy(true);
    try {
      const res = await fetch('/api/ai/campus-places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `Nearest campus security office, transit stop, or public lost and found desk near ${item.location} university campus`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lookup failed.');
      setNearbyText(data.text || '');
      setNearbyPlaces(data.places || []);
    } catch (err: any) {
      notify(err?.message || 'Nearby places lookup unavailable.', 'error');
    } finally {
      setNearbyBusy(false);
    }
  };

  const isOwnItem = currentUserId && currentUserId === item.ownerId;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to items
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main photo + details */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            {item.imageUrl && !imgFailed ? (
              <img
                src={item.imageUrl}
                alt={item.itemName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                <CategoryIcon category={item.category} className="w-12 h-12" />
                <span className="text-sm">{item.category}</span>
              </div>
            )}
          </div>

          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                <span>{item.itemType} Report</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>{item.category}</span>
                {item.color && (
                  <>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>{item.color}</span>
                  </>
                )}
              </div>
              <StatusLabel status={item.status} />
            </div>

            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {item.itemName}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
                {item.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-slate-100 dark:border-slate-800 text-sm">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Location</p>
                <p className="font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  {item.location}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Incident Date</p>
                <p className="font-medium font-mono tabular-nums text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  {item.incidentDate}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Reported By</p>
                <p className="font-medium text-slate-900 dark:text-slate-100">{item.ownerName}</p>
              </div>
            </div>

            {item.condition && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Condition: <span className="font-medium text-slate-900 dark:text-slate-100">{item.condition}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {item.status !== 'Recovered' && !isOwnItem && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isSignedIn) onRequireSignIn();
                    else setShowClaim((s) => !s);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Claim This Item
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPosterStudio(item)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors"
              >
                <FileImage className="w-4 h-4" />
                Create Notice Poster
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isSignedIn) onRequireSignIn();
                  else setShowFlag((s) => !s);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400 ml-auto"
              >
                <Flag className="w-3.5 h-3.5" />
                Report suspicious listing
              </button>
            </div>

            {showClaim && (
              <form
                onSubmit={handleClaimSubmit}
                className="mt-4 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Submit Private Ownership Proof
                  </h3>
                  <button
                    type="button"
                    onClick={handlePreviewProof}
                    className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Score proof strength
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Only campus administrators, faculty reviewers, and the item reporter can view your proof.
                </p>
                <textarea
                  rows={3}
                  required
                  value={proof}
                  onChange={(e) => setProof(e.target.value)}
                  placeholder="Describe unique identifiers, contents inside, scratches, lock-screen wallpaper, or receipt details..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                {proofPreview && (
                  <p className="text-xs text-violet-700 dark:text-violet-400 font-medium">
                    Estimated strength: <span className="font-mono tabular-nums">{proofPreview.score}/100</span> — {proofPreview.summary}
                  </p>
                )}
                <input
                  type="text"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Optional serial / student card hint / pickup availability"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowClaim(false)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={claimBusy}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                  >
                    {claimBusy ? 'Submitting…' : 'Submit Claim Request'}
                  </button>
                </div>
              </form>
            )}

            {showFlag && (
              <form
                onSubmit={handleFlagSubmit}
                className="p-4 rounded-xl bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 space-y-3"
              >
                <p className="text-xs font-semibold text-red-800 dark:text-red-300">
                  Flag suspicious or inaccurate listing
                </p>
                <input
                  type="text"
                  required
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Explain why admins should review this report..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowFlag(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={flagBusy}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white"
                  >
                    {flagBusy ? 'Sending…' : 'Submit Flag'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right rail: QR code + nearby recovery help */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Item Identification QR
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Scan at the Admin &amp; Lost Desk to pull up this report record.
            </p>
            {qrUrl && (
              <div className="inline-block p-3 bg-white rounded-xl border border-slate-200">
                <img src={qrUrl} alt={`QR code for ${item.itemName}`} className="w-40 h-40" />
              </div>
            )}
            <p className="text-xs font-mono text-slate-400">REF: {item.id.slice(0, 12).toUpperCase()}</p>
            <button
              type="button"
              onClick={handleDownloadQr}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR PNG
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Navigation className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              Nearby Pickup &amp; Transit Help
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Find verified nearby campus security desks or transit stops using live Google Maps grounding.
            </p>
            <button
              type="button"
              disabled={nearbyBusy}
              onClick={handleLookupNearby}
              className="w-full px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-60"
            >
              {nearbyBusy ? 'Searching…' : 'Check Nearby Places'}
            </button>
            {nearbyText && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {nearbyText.slice(0, 420)}
              </p>
            )}
            {nearbyPlaces.length > 0 && (
              <ul className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                {nearbyPlaces.slice(0, 4).map((p) => (
                  <li key={p.url}>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {p.name || 'Open in Google Maps'}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
