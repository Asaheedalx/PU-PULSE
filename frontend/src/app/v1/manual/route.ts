import { NextRequest, NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { getDbManual, replaceDbManual, logAudit } from '@/lib/db';
import { GuideItem } from '@/lib/offline-guide';

function chunkPlainTextToGuides(rawText: string, sourceName: string): GuideItem[] {
  const cleaned = rawText.replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').trim();
  // Split into sentences so PDFs without blank lines still chunk cleanly
  const sentences = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  const chunks: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const s of sentences) {
    current.push(s);
    currentLen += s.length;
    if (currentLen >= 500 || current.length >= 4) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }
  }
  if (current.length > 0) chunks.push(current);

  const items: GuideItem[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const group = chunks[i];
    const firstLine = group[0];
    const title =
      firstLine.length > 85 ? `${firstLine.slice(0, 82)}...` : firstLine;

    const lower = group.join(' ').toLowerCase();
    const isBvas = /bvas|biometric|fingerprint|battery|device|power|screen/.test(lower);
    const isMaterials = /ballot|ec8a|ink|stamp|shortage|material|dispute|agent|security/.test(lower);

    const channel = isBvas ? 'RATECH' : isMaterials ? 'SPO' : 'SELF_RESOLVE';
    const category = isBvas
      ? 'BVAS / Hardware'
      : isMaterials
      ? 'Materials & Forms'
      : 'INEC Operational SOP';

    items.push({
      id: `doc-${i + 1}-${Date.now()}`,
      title,
      category,
      channel,
      issue_code: isBvas ? 'BVAS_DOC' : isMaterials ? 'OPS_DOC' : 'INEC_SOP',
      severity: isBvas || isMaterials ? 'MEDIUM' : 'LOW',
      signals: firstLine
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 4)
        .slice(0, 8)
        .map((phrase) => ({ phrase, weight: 2 })),
      self_fix_steps: group,
      benign_explanations: [`Extracted directly from ${sourceName}.`],
    });
  }

  return items.slice(0, 120); // cap at 120 sections so offline browser cache stays fast
}

export async function GET() {
  try {
    const items = await getDbManual();
    return NextResponse.json({ count: items.length, items }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'MANUAL_LOAD_ERROR', message: 'Failed to load INEC manual.' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';

    // 1. Handle PDF or File Upload via FormData
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const actorRole = String(formData.get('actorRole') || 'SUPER_ADMIN');

      if (!file) {
        return NextResponse.json(
          { error: { code: 'NO_FILE', message: 'Please select a PDF, TXT, MD, or JSON file.' } },
          { status: 400 }
        );
      }

      const fileName = file.name;
      let rawText = '';

      if (fileName.toLowerCase().endsWith('.pdf')) {
        const buffer = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractText(buffer, { mergePages: true });
        rawText = Array.isArray(extracted.text) ? extracted.text.join('\n\n') : String(extracted.text || '');
      } else {
        rawText = await file.text();
      }

      let items: GuideItem[] = [];
      if (fileName.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(rawText);
        items = Array.isArray(parsed) ? parsed : [];
      } else {
        items = chunkPlainTextToGuides(rawText, fileName);
      }

      if (items.length === 0) {
        return NextResponse.json(
          { error: { code: 'EMPTY_MANUAL', message: 'Could not extract readable text from this file.' } },
          { status: 400 }
        );
      }

      await replaceDbManual(items, `UPLOAD-${fileName}`);
      await logAudit(actorRole, 'MANUAL_UPDATED', fileName, `Loaded ${items.length} sections from ${fileName}`);

      return NextResponse.json({ status: 'updated', count: items.length, fileName }, { status: 200 });
    }

    // 2. Fallback JSON body
    const body = await req.json();
    const fileName = String(body?.fileName || 'manual.txt');
    const fileContent = String(body?.fileContent || '');
    const actorRole = String(body?.actorRole || 'SUPER_ADMIN');

    const items = chunkPlainTextToGuides(fileContent, fileName);
    await replaceDbManual(items, `UPLOAD-${fileName}`);
    await logAudit(actorRole, 'MANUAL_UPDATED', fileName, `Loaded ${items.length} sections`);

    return NextResponse.json({ status: 'updated', count: items.length }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { error: { code: 'MANUAL_UPLOAD_ERROR', message: err?.message || 'Failed to process manual file.' } },
      { status: 500 }
    );
  }
}