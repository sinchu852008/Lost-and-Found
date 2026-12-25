import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getDecisionsAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function hasValidMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

interface ItemInput {
  id: string;
  itemName: string;
  category: string;
  description: string;
  itemType: 'Lost' | 'Found';
  location: string;
  incidentDate: string;
  color?: string;
  distinguishingFeatures?: string;
  imageUrl?: string;
}

function tokenize(text: string): Set<string> {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'have', 'was',
    'were', 'lost', 'found', 'item', 'college', 'campus', 'very', 'inside', 'around',
    'yesterday', 'today', 'last', 'please', 'help', 'mine', 'my', 'a', 'an', 'in', 'on', 'at', 'to', 'of',
  ]);
  return new Set(
    (text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !stopWords.has(t))
  );
}

function computeHeuristicMatch(source: ItemInput, candidate: ItemInput): { score: number; reason: string } {
  let score = 0;
  const reasons: string[] = [];

  if (source.category.toLowerCase() === candidate.category.toLowerCase()) {
    score += 24;
    reasons.push(`Same category (${candidate.category})`);
  }

  const srcName = tokenize(source.itemName);
  const candName = tokenize(candidate.itemName);
  let nameOverlap = 0;
  srcName.forEach((t) => {
    if (candName.has(t)) nameOverlap++;
  });
  if (srcName.size > 0 && nameOverlap > 0) {
    const pts = Math.min(28, Math.round((nameOverlap / Math.max(1, Math.min(srcName.size, candName.size))) * 28));
    score += pts;
    reasons.push('Matching item name keywords');
  }

  if (source.location.toLowerCase() === candidate.location.toLowerCase()) {
    score += 18;
    reasons.push(`Same campus zone (${candidate.location})`);
  } else {
    const locA = tokenize(source.location);
    const locB = tokenize(candidate.location);
    let locOverlap = false;
    locA.forEach((t) => {
      if (locB.has(t)) locOverlap = true;
    });
    if (locOverlap) {
      score += 10;
      reasons.push('Nearby campus building');
    }
  }

  if (source.color && candidate.color && source.color.toLowerCase() === candidate.color.toLowerCase()) {
    score += 10;
    reasons.push(`Same color (${candidate.color})`);
  }

  const descA = tokenize(`${source.description} ${source.distinguishingFeatures || ''} ${source.color || ''}`);
  const descB = tokenize(`${candidate.description} ${candidate.distinguishingFeatures || ''} ${candidate.color || ''}`);
  let descOverlap = 0;
  descA.forEach((t) => {
    if (descB.has(t)) descOverlap++;
  });
  if (descOverlap > 0) {
    score += Math.min(14, descOverlap * 4);
    reasons.push(`${descOverlap} shared feature keyword${descOverlap > 1 ? 's' : ''}`);
  }

  if (source.incidentDate && candidate.incidentDate) {
    const d1 = Date.parse(source.incidentDate);
    const d2 = Date.parse(candidate.incidentDate);
    if (!Number.isNaN(d1) && !Number.isNaN(d2)) {
      const days = Math.abs(d1 - d2) / (1000 * 60 * 60 * 24);
      if (days <= 2) {
        score += 10;
        reasons.push('Reported within 48 hours');
      } else if (days <= 7) {
        score += 6;
        reasons.push('Reported within the same week');
      } else if (days <= 14) {
        score += 3;
      }
    }
  }

  const finalScore = Math.min(99, Math.max(0, score));
  return {
    score: finalScore,
    reason: reasons.length > 0 ? reasons.join(' · ') : 'Partial attribute alignment',
  };
}

const app = express();
app.use(express.json({ limit: '6mb' }));

// Security headers for uploaded files
app.use('/uploads', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  next();
});
app.use('/uploads', express.static(UPLOADS_DIR));

// Upload endpoint (validates MIME, magic bytes, and size)
app.post('/api/upload', (req: Request, res: Response) => {
  try {
    const { dataUrl, mimeType } = req.body as { dataUrl?: string; mimeType?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Missing image data.' });
      return;
    }

    const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    const detectedMime = match?.[1] || (mimeType && ALLOWED_IMAGE_MIMES.has(mimeType) ? mimeType : '');
    const b64 = match?.[2];

    if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime) || !b64) {
      res.status(400).json({ error: 'Only JPEG, PNG, and WEBP image uploads are allowed.' });
      return;
    }

    const buffer = Buffer.from(b64, 'base64');
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be 4 MB or smaller.' });
      return;
    }

    if (!hasValidMagicBytes(buffer, detectedMime)) {
      res.status(400).json({ error: 'Uploaded file does not match a valid image signature.' });
      return;
    }

    const fileName = `${crypto.randomUUID()}${EXT_BY_MIME[detectedMime]}`;
    const safePath = path.join(UPLOADS_DIR, path.basename(fileName));
    fs.writeFileSync(safePath, buffer);

    res.json({ url: `/uploads/${fileName}`, mimeType: detectedMime });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to save uploaded image.' });
  }
});

// Smart natural-language search (low-latency gemini-3.5-flash-lite)
app.post('/api/ai/smart-search', async (req: Request, res: Response) => {
  try {
    const { query, categories, locations } = req.body as {
      query?: string;
      categories?: string[];
      locations?: string[];
    };
    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'AI service key is not configured on the server.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `Parse this campus lost-and-found natural language search query into structured filters.\n\nQuery: "${query.trim().slice(0, 300)}"\nAvailable categories: ${(categories || []).join(', ')}\nAvailable campus locations: ${(locations || []).join(', ')}`,
      system_instruction:
        'Extract structured filters concisely. Match category and location strictly to the provided lists when relevant, or return empty string. If the user says "I lost", they are looking for "Found" items to recover (set targetType to "Found"). If they say "I found", set targetType to "Lost". Otherwise "All". Include 2-6 focused keywords.',
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            targetType: { type: 'string', enum: ['All', 'Lost', 'Found'] },
            category: { type: 'string' },
            location: { type: 'string' },
            color: { type: 'string' },
            keywords: { type: 'array', items: { type: 'string' } },
            dateHint: { type: 'string', description: 'e.g. yesterday, today, last week, or empty' },
            summary: { type: 'string', description: 'Short 1-sentence interpretation shown to user' },
          },
          required: ['targetType', 'category', 'location', 'color', 'keywords', 'dateHint', 'summary'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    res.json(JSON.parse(raw));
  } catch (err: any) {
    console.error('Smart search error:', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Smart search failed.' });
  }
});

// Smart item matching (deterministic scoring + optional Gemini semantic boost)
app.post('/api/ai/match', async (req: Request, res: Response) => {
  try {
    const { sourceItem, candidates, useAi } = req.body as {
      sourceItem?: ItemInput;
      candidates?: ItemInput[];
      useAi?: boolean;
    };
    if (!sourceItem || !Array.isArray(candidates)) {
      res.status(400).json({ error: 'Invalid match request payload.' });
      return;
    }

    const baseResults = candidates
      .filter((c) => c.id !== sourceItem.id && c.itemType !== sourceItem.itemType)
      .map((c) => {
        const h = computeHeuristicMatch(sourceItem, c);
        return {
          candidateId: c.id,
          matchScore: h.score,
          matchReason: h.reason,
          source: 'algorithm' as 'algorithm' | 'ai',
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 8);

    const ai = useAi ? getAiClient() : null;
    if (ai && baseResults.length > 0) {
      try {
        const compactCandidates = baseResults.map((r) => {
          const item = candidates.find((c) => c.id === r.candidateId)!;
          return {
            id: item.id,
            name: item.itemName,
            category: item.category,
            location: item.location,
            date: item.incidentDate,
            color: item.color || '',
            description: item.description.slice(0, 220),
            features: (item.distinguishingFeatures || '').slice(0, 140),
          };
        });

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: JSON.stringify({
            source: {
              type: sourceItem.itemType,
              name: sourceItem.itemName,
              category: sourceItem.category,
              location: sourceItem.location,
              date: sourceItem.incidentDate,
              color: sourceItem.color || '',
              description: sourceItem.description.slice(0, 300),
              features: (sourceItem.distinguishingFeatures || '').slice(0, 200),
            },
            candidates: compactCandidates,
          }),
          system_instruction:
            'Compare the source campus lost/found item against each candidate of the opposite type. Score likelihood (0-100) they are the exact same physical item using name semantics, category, color, features, campus location, and dates. Give a concise 1-sentence reason.',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                matches: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      candidateId: { type: 'string' },
                      matchScore: { type: 'number' },
                      matchReason: { type: 'string' },
                    },
                    required: ['candidateId', 'matchScore', 'matchReason'],
                  },
                },
              },
              required: ['matches'],
            },
          },
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || '{"matches":[]}');
        const aiMap = new Map<string, { matchScore: number; matchReason: string }>();
        for (const m of parsed.matches || []) {
          aiMap.set(m.candidateId, {
            matchScore: Math.max(0, Math.min(100, Math.round(Number(m.matchScore) || 0))),
            matchReason: String(m.matchReason || ''),
          });
        }

        const merged = baseResults
          .map((r) => {
            const aiEntry = aiMap.get(r.candidateId);
            if (!aiEntry) return r;
            return {
              candidateId: r.candidateId,
              matchScore: Math.round(aiEntry.matchScore * 0.75 + r.matchScore * 0.25),
              matchReason: aiEntry.matchReason || r.matchReason,
              source: 'ai' as const,
            };
          })
          .sort((a, b) => b.matchScore - a.matchScore);

        res.json({ matches: merged, mode: 'gemini-semantic' });
        return;
      } catch (aiErr) {
        console.warn('Gemini match enhancement skipped:', aiErr);
      }
    }

    res.json({ matches: baseResults, mode: 'heuristic' });
  } catch (err: any) {
    console.error('Match error:', err);
    res.status(500).json({ error: err?.message || 'Failed to compute matches.' });
  }
});

// Multimodal image description assistant (gemini-helium)
app.post('/api/ai/describe-image', async (req: Request, res: Response) => {
  try {
    const { dataUrl, categories } = req.body as { dataUrl?: string; categories?: string[] };
    const match = dataUrl?.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Valid JPEG, PNG, or WEBP data URL is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'AI service key is not configured on the server.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        { type: 'image', mime_type: match[1], data: match[2] },
        {
          type: 'text',
          text: `Inspect this lost/found campus item photo and suggest listing fields. Allowed categories: ${(categories || []).join(', ')}.`,
        },
      ],
      system_instruction:
        'Describe the visible physical object objectively for a college lost and found catalog. Do NOT reveal sensitive personal numbers (like full ID numbers) if visible.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            itemName: { type: 'string' },
            category: { type: 'string' },
            color: { type: 'string' },
            description: { type: 'string' },
            distinguishingFeatures: { type: 'string' },
            condition: { type: 'string', enum: ['Good', 'Fair', 'Worn', 'Damaged'] },
          },
          required: ['itemName', 'category', 'color', 'description', 'distinguishingFeatures', 'condition'],
        },
      },
    });

    res.json(JSON.parse(interaction.output_text?.trim() || '{}'));
  } catch (err: any) {
    console.error('Describe image error:', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Image description failed.' });
  }
});

// Calibrated Decisions API checks (gemini-decision-2 on v1beta)
app.post('/api/ai/decision', async (req: Request, res: Response) => {
  try {
    const { mode, item, claimProof, categories } = req.body as {
      mode: 'claim_verify' | 'item_triage';
      item: {
        itemName: string;
        category?: string;
        description: string;
        distinguishingFeatures?: string;
        location?: string;
      };
      claimProof?: string;
      categories?: string[];
    };

    const decisionsAi = getDecisionsAiClient();
    if (!decisionsAi) {
      res.status(503).json({ error: 'AI service key is not configured on the server.' });
      return;
    }

    if (mode === 'claim_verify') {
      if (!claimProof || claimProof.trim().length < 5) {
        res.status(400).json({ error: 'Claim proof description is required.' });
        return;
      }

      const proofCriteria = [
        'Insufficient: vague, generic, or contradicts the listed item details.',
        'Weak: mentions common attributes only (color or location) with no unique identifier.',
        'Moderate: includes specific plausible details matching material, brand, or contents.',
        'Strong: provides distinct verifiable identifiers (engravings, contents, stickers, serials, exact marks).',
      ];

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input: [
          {
            type: 'text',
            text: `Listed item: ${JSON.stringify({
              name: item.itemName,
              category: item.category || '',
              description: item.description,
              distinguishingFeatures: item.distinguishingFeatures || '',
              location: item.location || '',
            })}\nClaimant proof: ${JSON.stringify({ proof: claimProof.slice(0, 1200) })}`,
          },
        ],
        questions: {
          ownership_strength: {
            type: 'score',
            instructions: 'How strongly does the claimant proof substantiate unique ownership of the listed item?',
            criteria: proofCriteria,
          },
          is_suspicious_claim: {
            type: 'noul',
            instructions: 'Does the claimant proof look generic, evasive, copied, or potentially fraudulent?',
          },
        },
      });

      const strength = result.answers?.ownership_strength;
      const suspicious = result.answers?.is_suspicious_claim;
      const normalizedScore =
        strength?.type === 'score' ? Math.round((strength.score / (proofCriteria.length - 1)) * 100) : 0;
      const topIdx =
        strength?.type === 'score'
          ? Object.entries(strength.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0]
          : undefined;

      res.json({
        decisionScore: normalizedScore,
        rawScore: strength?.type === 'score' ? Number(strength.score.toFixed(2)) : 0,
        topLabel: strength?.type === 'score' && topIdx ? strength.legend[topIdx] : 'Pending review',
        suspiciousProbability: suspicious?.type === 'noul' ? Number(suspicious.noul.toFixed(3)) : 0,
      });
      return;
    }

    // mode === 'item_triage'
    const catCriteria: Record<string, string> = {};
    for (const c of (categories && categories.length >= 2 ? categories : ['Electronics', 'ID & Cards', 'Wallets & Bags', 'Keys', 'Books & Notes', 'Other'])) {
      const key = c.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'other';
      catCriteria[key] = c;
    }

    const urgencyCriteria = [
      'Low: easily replaceable stationery or casual accessory.',
      'Medium: textbooks, notebooks, apparel, or water bottles.',
      'High: keys, calculators, earbuds, or wallets without IDs.',
      'Critical: student ID card, passport, laptop, phone, medical item, or house keys.',
    ];

    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-2',
      input: JSON.stringify({
        itemName: item.itemName,
        description: item.description,
        location: item.location || '',
      }),
      questions: {
        is_suspicious_listing: {
          type: 'noul',
          instructions: 'Does this campus lost-and-found listing appear to be spam, abusive, or fake?',
        },
        urgency_level: {
          type: 'score',
          instructions: 'How urgent is it for campus staff to prioritize recovery of this item?',
          criteria: urgencyCriteria,
        },
        suggested_category: {
          type: 'choice',
          instructions: 'Which category best fits this campus lost or found item?',
          criteria: catCriteria,
        },
      },
    });

    const susp = result.answers?.is_suspicious_listing;
    const urg = result.answers?.urgency_level;
    const cat = result.answers?.suggested_category;
    const urgIdx =
      urg?.type === 'score'
        ? Object.entries(urg.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0]
        : undefined;

    res.json({
      suspiciousProbability: susp?.type === 'noul' ? Number(susp.noul.toFixed(3)) : 0,
      urgencyScore: urg?.type === 'score' ? Number(urg.score.toFixed(2)) : 0,
      urgencyLabel: urg?.type === 'score' && urgIdx ? urg.legend[urgIdx] : 'Medium',
      suggestedCategoryKey: cat?.type === 'choice' ? cat.choice : undefined,
      suggestedCategoryName: cat?.type === 'choice' ? catCriteria[cat.choice] : undefined,
      categoryConfidence: cat?.type === 'choice' ? Number(cat.confidence.toFixed(2)) : 0,
    });
  } catch (err: any) {
    console.error('Decision API error:', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Decision evaluation failed.' });
  }
});

// Nearby places grounding via gemini-helium + google_maps tool (no Maps JS API key required)
app.post('/api/ai/campus-places', async (req: Request, res: Response) => {
  try {
    const { query, latitude, longitude } = req.body as {
      query?: string;
      latitude?: number;
      longitude?: number;
    };
    if (!query || typeof query !== 'string') {
      res.status(400).json({ error: 'Location query is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'AI service key is not configured on the server.' });
      return;
    }

    const mapsTool: { type: 'google_maps'; latitude?: number; longitude?: number } = {
      type: 'google_maps',
    };
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      mapsTool.latitude = latitude;
      mapsTool.longitude = longitude;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: query.slice(0, 300),
      tools: [mapsTool],
      store: false,
    });

    const placesByUrl = new Map<string, { name?: string; url: string }>();
    for (const step of interaction.steps ?? []) {
      const anyStep = step as any;
      if (anyStep.type === 'google_maps_result') {
        for (const resEntry of anyStep.result ?? []) {
          for (const place of resEntry.places ?? []) {
            if (place.url) {
              placesByUrl.set(place.url, { name: place.name, url: place.url });
            }
          }
        }
      } else if (anyStep.type === 'model_output') {
        for (const block of anyStep.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'place_citation' && ann.url && !placesByUrl.has(ann.url)) {
                placesByUrl.set(ann.url, { name: ann.name, url: ann.url });
              } else if (ann.type === 'url_citation' && ann.url && !placesByUrl.has(ann.url)) {
                placesByUrl.set(ann.url, { name: ann.title, url: ann.url });
              }
            }
          }
        }
      }
    }

    res.json({
      text: interaction.output_text || '',
      places: Array.from(placesByUrl.values()),
    });
  } catch (err: any) {
    console.error('Maps grounding error:', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Nearby location lookup failed.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusFind server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
