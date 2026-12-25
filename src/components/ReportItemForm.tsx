import { useState } from 'react';
import { Upload, Sparkles, CheckCircle2 } from 'lucide-react';
import { CAMPUS_ZONES, ITEM_COLORS } from '../constants';
import { ItemType } from '../types';

export interface ReportFormValues {
  itemName: string;
  category: string;
  description: string;
  itemType: ItemType;
  location: string;
  incidentDate: string;
  incidentTime: string;
  condition: string;
  color: string;
  distinguishingFeatures: string;
  imageUrl: string;
}

interface ReportItemFormProps {
  itemType: ItemType;
  categories: string[];
  onSubmit: (values: ReportFormValues) => Promise<void>;
  onCancel: () => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export function ReportItemForm({
  itemType,
  categories,
  onSubmit,
  onCancel,
  notify,
}: ReportItemFormProps) {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(categories[0] || 'Electronics');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState(CAMPUS_ZONES[0].name);
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [incidentTime, setIncidentTime] = useState('12:00');
  const [condition, setCondition] = useState('Good');
  const [color, setColor] = useState('Black');
  const [distinguishingFeatures, setDistinguishingFeatures] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState('');

  const [uploading, setUploading] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [triageInfo, setTriageInfo] = useState<{ urgencyLabel: string; suggestedCategoryName?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('Please upload a JPEG, PNG, or WEBP image.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      notify('Image must be 4 MB or smaller.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewDataUrl(dataUrl);
      setUploading(true);
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl, mimeType: file.type }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed.');
        setImageUrl(data.url);
        notify('Photo uploaded successfully.');
      } catch (err: any) {
        notify(err?.message || 'Failed to upload photo.', 'error');
        setPreviewDataUrl('');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAutoDescribe = async () => {
    if (!previewDataUrl) return;
    setDescribing(true);
    try {
      const res = await fetch('/api/ai/describe-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: previewDataUrl, categories }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to inspect photo.');
      if (data.itemName) setItemName(data.itemName);
      if (data.category && categories.includes(data.category)) setCategory(data.category);
      if (data.color) setColor(data.color);
      if (data.description) setDescription(data.description);
      if (data.distinguishingFeatures) setDistinguishingFeatures(data.distinguishingFeatures);
      if (data.condition) setCondition(data.condition);
      notify('Fields drafted from photo.');
    } catch (err: any) {
      notify(err?.message || 'Photo analysis unavailable.', 'error');
    } finally {
      setDescribing(false);
    }
  };

  const handleQuickTriage = async () => {
    if (!itemName.trim() || !description.trim()) return;
    try {
      const res = await fetch('/api/ai/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'item_triage',
          item: { itemName, description, location },
          categories,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Triage check failed.');
      setTriageInfo({
        urgencyLabel: data.urgencyLabel,
        suggestedCategoryName: data.suggestedCategoryName,
      });
      if (data.suggestedCategoryName && categories.includes(data.suggestedCategoryName)) {
        setCategory(data.suggestedCategoryName);
      }
      notify('Priority & category checked.');
    } catch (err: any) {
      notify(err?.message || 'Quick check unavailable.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemName.trim().length < 2) {
      notify('Enter an item name (at least 2 characters).', 'error');
      return;
    }
    if (description.trim().length < 5) {
      notify('Enter a clear description (at least 5 characters).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        itemName: itemName.trim().slice(0, 120),
        category,
        description: description.trim().slice(0, 1500),
        itemType,
        location,
        incidentDate,
        incidentTime,
        condition,
        color,
        distinguishingFeatures: distinguishingFeatures.trim().slice(0, 500),
        imageUrl,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6"
    >
      <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Report {itemType} Item
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {itemType === 'Lost'
            ? 'Share accurate details so CampusFind can automatically compare your report with found belongings.'
            : 'List what you found without exposing sensitive personal numbers publicly.'}
        </p>
      </div>

      {/* Image Upload */}
      <div className="space-y-3">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Item Photograph (JPEG, PNG, or WEBP · max 4 MB)
        </label>
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          <label className="cursor-pointer flex-1 w-full border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-5 flex flex-col items-center justify-center text-center hover:border-blue-500 dark:hover:border-blue-400 bg-slate-50/70 dark:bg-slate-800/40 transition-colors">
            <Upload className="w-6 h-6 text-slate-400 mb-2" />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {uploading ? 'Uploading photo…' : 'Choose a photo from your device'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Optional, recommended for faster matching
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {previewDataUrl && (
            <div className="space-y-2 shrink-0">
              <img
                src={previewDataUrl}
                alt="Item preview"
                className="w-36 h-28 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                disabled={describing}
                onClick={handleAutoDescribe}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-violet-600 hover:bg-violet-700 text-white disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {describing ? 'Analyzing…' : 'Draft from photo'}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Item Name *
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="e.g., Black Leather Wallet"
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Category *
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Campus Location *
          </label>
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {CAMPUS_ZONES.map((z) => (
              <option key={z.id} value={z.name}>{z.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Primary Color
          </label>
          <select
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {ITEM_COLORS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Date {itemType} *
          </label>
          <input
            type="date"
            required
            value={incidentDate}
            onChange={(e) => setIncidentDate(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>

        {itemType === 'Lost' ? (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Approximate Time
            </label>
            <input
              type="time"
              value={incidentTime}
              onChange={(e) => setIncidentTime(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Item Condition
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
              <option value="Worn">Worn</option>
              <option value="Damaged">Damaged</option>
            </select>
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Description *
          </label>
          <button
            type="button"
            onClick={handleQuickTriage}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Auto-check category &amp; priority
          </button>
        </div>
        <textarea
          rows={3}
          required
          maxLength={1500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe material, brand, size, and where exactly it was seen..."
          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
        {triageInfo && (
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Priority: {triageInfo.urgencyLabel}
          </p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
          Distinguishing Features
        </label>
        <input
          type="text"
          maxLength={500}
          value={distinguishingFeatures}
          onChange={(e) => setDistinguishingFeatures(e.target.value)}
          placeholder="e.g., Small sticker on back, scratched corner, blue carabiner clip"
          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting || uploading}
          className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60 transition-colors"
        >
          {submitting ? 'Submitting & Matching…' : `Submit ${itemType} Report`}
        </button>
      </div>
    </form>
  );
}
