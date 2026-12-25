import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import QRCode from 'qrcode';
import { Download, Eye, EyeOff, ArrowUp, ArrowDown, UploadCloud } from 'lucide-react';
import { ItemReport } from '../types';

interface PosterStudioProps {
  initialItem?: ItemReport | null;
  onSaveToDrive?: (fileName: string, svgText: string) => void;
  hasWorkspaceToken?: boolean;
}

type ThemePalette = {
  id: string;
  label: string;
  bg: string;
  accent: string;
  secondary: string;
  ink: string;
};

const PALETTES: ThemePalette[] = [
  { id: 'royal', label: 'Campus Blue', bg: '#f8fafc', accent: '#2563eb', secondary: '#6d28d9', ink: '#0f172a' },
  { id: 'violet', label: 'Academic Violet', bg: '#f5f3ff', accent: '#6d28d9', secondary: '#2563eb', ink: '#1e1b4b' },
  { id: 'slate', label: 'Midnight Slate', bg: '#0f172a', accent: '#60a5fa', secondary: '#a78bfa', ink: '#f8fafc' },
  { id: 'emerald', label: 'Found Green', bg: '#ecfdf5', accent: '#047857', secondary: '#0f766e', ink: '#064e3b' },
];

type LayerId = 'background' | 'header' | 'details' | 'location' | 'qr';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function PosterStudio({ initialItem, onSaveToDrive, hasWorkspaceToken }: PosterStudioProps) {
  const [headline, setHeadline] = useState(
    initialItem ? `${initialItem.itemType.toUpperCase()} ITEM NOTICE` : 'LOST ITEM NOTICE'
  );
  const [itemName, setItemName] = useState(initialItem?.itemName || 'Black Leather Wallet');
  const [locationText, setLocationText] = useState(initialItem?.location || 'Central Library');
  const [dateText, setDateText] = useState(initialItem?.incidentDate || new Date().toISOString().slice(0, 10));
  const [detailsText, setDetailsText] = useState(
    initialItem?.description?.slice(0, 110) || 'Please verify ownership at the Admin & Lost Desk or scan the QR code below.'
  );
  const [contactText, setContactText] = useState('Campus Lost & Found Desk · Admin Block');
  const [paletteId, setPaletteId] = useState(initialItem?.itemType === 'Found' ? 'emerald' : 'royal');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [layers, setLayers] = useState<Array<{ id: LayerId; label: string; visible: boolean }>>([
    { id: 'background', label: 'Background & Accent Band', visible: true },
    { id: 'header', label: 'Notice Header', visible: true },
    { id: 'details', label: 'Item Title & Summary', visible: true },
    { id: 'location', label: 'Campus Zone & Date', visible: true },
    { id: 'qr', label: 'Verification QR Code', visible: true },
  ]);

  const palette = PALETTES.find((p) => p.id === paletteId) || PALETTES[0];

  useEffect(() => {
    const qrPayload = initialItem
      ? `CAMPUSFIND:${initialItem.id}:${initialItem.itemName}`
      : `CAMPUSFIND:DRAFT:${itemName}`;
    QRCode.toDataURL(qrPayload, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [initialItem, itemName]);

  const moveLayer = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= layers.length) return;
    const next = [...layers];
    [next[idx], next[target]] = [next[target], next[idx]];
    setLayers(next);
  };

  const toggleLayer = (id: LayerId) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  };

  const rawSvg = useMemo(() => {
    const wrappedDetails =
      detailsText.length > 56
        ? [detailsText.slice(0, 56), detailsText.slice(56, 112)]
        : [detailsText];

    const layerMarkup: Record<LayerId, string> = {
      background: `
        <g id="layer-background">
          <rect x="0" y="0" width="600" height="800" fill="${palette.bg}" />
          <rect x="0" y="0" width="600" height="22" fill="${palette.accent}" />
          <rect x="0" y="778" width="600" height="22" fill="${palette.secondary}" />
          <rect x="36" y="48" width="528" height="704" rx="18" fill="none" stroke="${palette.accent}" stroke-opacity="0.22" stroke-width="2" />
        </g>`,
      header: `
        <g id="layer-header">
          <text x="64" y="106" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="${palette.secondary}" letter-spacing="2">CAMPUSFIND</text>
          <rect x="64" y="128" width="220" height="40" rx="8" fill="${palette.accent}" />
          <text x="174" y="153" text-anchor="middle" font-family="Outfit, sans-serif" font-size="15" font-weight="700" fill="#ffffff">${escapeXml(headline)}</text>
        </g>`,
      details: `
        <g id="layer-details">
          <text x="64" y="255" font-family="Outfit, sans-serif" font-size="38" font-weight="700" fill="${palette.ink}">${escapeXml(itemName.slice(0, 26))}</text>
          <line x1="64" y1="286" x2="536" y2="286" stroke="${palette.accent}" stroke-opacity="0.3" stroke-width="2" />
          <text x="64" y="330" font-family="DM Sans, sans-serif" font-size="18" fill="${palette.ink}" fill-opacity="0.82">${escapeXml(wrappedDetails[0] || '')}</text>
          ${wrappedDetails[1] ? `<text x="64" y="358" font-family="DM Sans, sans-serif" font-size="18" fill="${palette.ink}" fill-opacity="0.82">${escapeXml(wrappedDetails[1])}</text>` : ''}
        </g>`,
      location: `
        <g id="layer-location">
          <rect x="64" y="420" width="472" height="106" rx="12" fill="${palette.accent}" fill-opacity="0.09" />
          <text x="88" y="458" font-family="DM Sans, sans-serif" font-size="13" font-weight="600" fill="${palette.secondary}">CAMPUS ZONE</text>
          <text x="88" y="488" font-family="Outfit, sans-serif" font-size="22" font-weight="600" fill="${palette.ink}">${escapeXml(locationText)}</text>
          <text x="360" y="458" font-family="DM Sans, sans-serif" font-size="13" font-weight="600" fill="${palette.secondary}">DATE REPORTED</text>
          <text x="360" y="488" font-family="JetBrains Mono, monospace" font-size="19" font-weight="600" fill="${palette.ink}">${escapeXml(dateText)}</text>
        </g>`,
      qr: `
        <g id="layer-qr">
          ${qrDataUrl ? `<rect x="64" y="568" width="136" height="136" rx="10" fill="#ffffff" stroke="${palette.accent}" stroke-opacity="0.25" /><image href="${qrDataUrl}" x="74" y="578" width="116" height="116" />` : ''}
          <text x="224" y="618" font-family="Outfit, sans-serif" font-size="20" font-weight="600" fill="${palette.ink}">Verify &amp; Claim Online</text>
          <text x="224" y="648" font-family="DM Sans, sans-serif" font-size="15" fill="${palette.ink}" fill-opacity="0.78">${escapeXml(contactText.slice(0, 44))}</text>
          <text x="224" y="676" font-family="JetBrains Mono, monospace" font-size="12" fill="${palette.secondary}">REF: ${escapeXml((initialItem?.id || 'DRAFT').slice(0, 14).toUpperCase())}</text>
        </g>`,
    };

    const orderedGroups = layers
      .filter((l) => l.visible)
      .map((l) => layerMarkup[l.id])
      .join('\n');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800">${orderedGroups}</svg>`;
  }, [headline, itemName, locationText, dateText, detailsText, contactText, palette, layers, qrDataUrl, initialItem]);

  const sanitizedSvg = useMemo(
    () => DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true }, ADD_ATTR: ['href'] }),
    [rawSvg]
  );

  const handleExportSvg = () => {
    const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusfind-poster-${(itemName || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Controls */}
      <div className="lg:col-span-5 space-y-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Editable Poster Studio
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Customize text, toggle or reorder SVG layers, restyle colors, and export a printable campus flyer.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Notice Header</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Item Title</label>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Location</label>
              <input
                type="text"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Date</label>
              <input
                type="date"
                value={dateText}
                onChange={(e) => setDateText(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Summary Note</label>
            <textarea
              rows={2}
              value={detailsText}
              onChange={(e) => setDetailsText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Return Desk Contact</label>
            <input
              type="text"
              value={contactText}
              onChange={(e) => setContactText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">Color Theme</span>
          <div className="grid grid-cols-2 gap-2">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPaletteId(p.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                  paletteId === p.id
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: p.accent }} />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            SVG Layers (Bottom → Top)
          </span>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
            {layers.map((layer, idx) => (
              <li
                key={layer.id}
                className="flex items-center justify-between px-3 py-2 bg-slate-50/70 dark:bg-slate-800/50 text-xs"
              >
                <span className={layer.visible ? 'text-slate-800 dark:text-slate-200 font-medium' : 'text-slate-400 line-through'}>
                  {layer.label}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveLayer(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${layer.label} down`}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveLayer(idx, 1)}
                    disabled={idx === layers.length - 1}
                    aria-label={`Move ${layer.label} up`}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLayer(layer.id)}
                    aria-label={layer.visible ? `Hide ${layer.label}` : `Show ${layer.label}`}
                    className="p-1 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportSvg}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            Export SVG Poster
          </button>
          {onSaveToDrive && hasWorkspaceToken && (
            <button
              type="button"
              onClick={() =>
                onSaveToDrive(
                  `campusfind-poster-${(itemName || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
                  rawSvg
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors"
            >
              <UploadCloud className="w-4 h-4" />
              Save to Drive
            </button>
          )}
        </div>
      </div>

      {/* Live Preview */}
      <div className="lg:col-span-7 flex justify-center bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div
          className="w-full max-w-[440px] rounded-xl overflow-hidden shadow-lg border border-slate-200/80 dark:border-slate-700 [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
        />
      </div>
    </div>
  );
}
