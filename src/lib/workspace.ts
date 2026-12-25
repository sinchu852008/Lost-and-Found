import { ItemReport, ClaimRequest } from '../types';

function requireToken(accessToken: string | null): string {
  if (!accessToken) {
    throw new Error('Reconnect with Google Sign-In to authorize Google Workspace access.');
  }
  return accessToken;
}

async function workspaceFetch(url: string, accessToken: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new Error('AUTH_EXPIRED: Your Google Workspace session expired. Please sign in again.');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Workspace API error (${res.status}): ${errText || res.statusText}`);
  }
  return res.json();
}

export async function exportReportsToSheet(
  accessToken: string | null,
  items: ItemReport[],
  claims: ClaimRequest[]
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const token = requireToken(accessToken);

  const created = await workspaceFetch('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: {
        title: `CampusFind Reports Log (${new Date().toISOString().slice(0, 10)})`,
      },
      sheets: [
        { properties: { title: 'Items' } },
        { properties: { title: 'Claims' } },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId as string;
  const itemRows = [
    ['ID', 'Type', 'Item Name', 'Category', 'Location', 'Incident Date', 'Color', 'Status', 'Reporter'],
    ...items.map((i) => [
      i.id,
      i.itemType,
      i.itemName,
      i.category,
      i.location,
      i.incidentDate,
      i.color || '',
      i.status,
      i.ownerName,
    ]),
  ];

  const claimRows = [
    ['Claim ID', 'Item ID', 'Item Name', 'Claimant', 'Status', 'Match Score', 'Admin Remarks'],
    ...claims.map((c) => [
      c.id,
      c.itemId,
      c.itemName,
      c.claimantName,
      c.status,
      c.decisionScore ?? '',
      c.adminRemarks || '',
    ]),
  ];

  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Items!A1', values: itemRows },
          { range: 'Claims!A1', values: claimRows },
        ],
      }),
    }
  );

  return {
    spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl as string,
  };
}

export async function uploadFileToDrive(
  accessToken: string | null,
  fileName: string,
  mimeType: string,
  content: string | Blob
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const token = requireToken(accessToken);

  const metadata = { name: fileName, mimeType };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', content instanceof Blob ? content : new Blob([content], { type: mimeType }));

  const data = await workspaceFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    token,
    { method: 'POST', body: form }
  );

  return data;
}

export async function listDriveFiles(
  accessToken: string | null
): Promise<Array<{ id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }>> {
  const token = requireToken(accessToken);
  const data = await workspaceFetch(
    'https://www.googleapis.com/drive/v3/files?pageSize=20&fields=files(id,name,mimeType,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc',
    token
  );
  return data.files || [];
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailNotification(
  accessToken: string | null,
  toEmail: string,
  subject: string,
  bodyText: string
): Promise<{ id: string }> {
  const token = requireToken(accessToken);
  const safeTo = toEmail.replace(/[\r\n]/g, '').trim();
  const safeSubject = subject.replace(/[\r\n]/g, ' ').trim();
  const rawEmail = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    bodyText,
  ].join('\r\n');

  return workspaceFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: encodeBase64Url(rawEmail) }),
  });
}

export interface GmailSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function listRecentCampusEmails(accessToken: string | null): Promise<GmailSummary[]> {
  const token = requireToken(accessToken);
  const listData = await workspaceFetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8',
    token
  );
  const messages: Array<{ id: string }> = listData.messages || [];
  const summaries = await Promise.all(
    messages.map(async (m) => {
      try {
        const msg = await workspaceFetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          token
        );
        const headers: Array<{ name: string; value: string }> = msg.payload?.headers || [];
        const getH = (n: string) => headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '';
        return {
          id: m.id,
          subject: getH('Subject') || '(No subject)',
          from: getH('From'),
          date: getH('Date'),
          snippet: msg.snippet || '',
        };
      } catch {
        return null;
      }
    })
  );
  return summaries.filter((x): x is GmailSummary => x !== null);
}

export interface ContactSummary {
  resourceName: string;
  name: string;
  email: string;
  organization?: string;
}

export async function listContacts(accessToken: string | null): Promise<ContactSummary[]> {
  const token = requireToken(accessToken);
  const data = await workspaceFetch(
    'https://people.googleapis.com/v1/people/me/connections?pageSize=25&personFields=names,emailAddresses,organizations',
    token
  );
  const connections: any[] = data.connections || [];
  const mapped: Array<ContactSummary | null> = connections.map((p) => {
    const email = p.emailAddresses?.[0]?.value as string | undefined;
    const name = (p.names?.[0]?.displayName as string | undefined) || email;
    if (!email || !name) return null;
    const organization = p.organizations?.[0]?.name as string | undefined;
    return {
      resourceName: String(p.resourceName || ''),
      name,
      email,
      ...(organization ? { organization } : {}),
    };
  });
  return mapped.filter((x): x is ContactSummary => x !== null);
}
