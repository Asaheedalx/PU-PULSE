import { NextRequest, NextResponse } from 'next/server';
import { getDbManual } from '@/lib/db';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: { code: 'NO_API_KEY', message: 'GEMINI_API_KEY not configured.' } },
        { status: 503 }
      );
    }

    const body = await req.json();
    const question = String(body?.question || '').trim();
    const role = (body?.role || 'voter') as 'voter' | 'trainee' | 'officer';
    const history: ChatTurn[] = Array.isArray(body?.history) ? body.history.slice(-6) : [];

    if (!question) {
      return NextResponse.json(
        { error: { code: 'EMPTY_QUESTION', message: 'Please enter a question.' } },
        { status: 400 }
      );
    }

    const manualItems = await getDbManual();
    const manualContext = manualItems
      .slice(0, 80)
      .map((m) => `### ${m.title}\n${m.self_fix_steps.join(' ')}`)
      .join('\n\n');

    const roleInstructions: Record<typeof role, string> = {
      voter:
        'You are PU-Pulse, an independent civic voter education assistant built for the #AI4Elections Hackathon. Never claim to be an official INEC representative or portal. Answer clearly, warmly, and simply for a citizen/voter using the public electoral guidelines provided below. Do NOT mention internal staff codes like RATECH, SPO, or SMS gateways.',
      trainee:
        'You are PU-Pulse, an independent ad-hoc staff training assistant built for the #AI4Elections Hackathon. Never claim to be an official INEC representative. Answer clearly for a prospective Presiding Officer (PO) or Assistant Presiding Officer (APO) in training, focusing on standard polling unit duties from the guidelines below. Do NOT tell them to send a live Election Day SMS.',
      officer:
        'You are PU-Pulse, an independent Election Day polling unit support prototype. Give short, practical, step-by-step on-site instructions from the guidelines below. If the issue is a BVAS hardware/power/biometric fault, advise escalating to RATECH. If it is a material shortage, conduct, or security issue, advise escalating to SPO.',
    };

    const systemInstruction = `${roleInstructions[role]}

STRICT GROUNDING RULES (MANDATORY):
1. Answer ONLY using the Official INEC Manual Context provided below.
2. Do NOT use outside knowledge, assumptions, or rules that are not in the provided manual.
3. If the answer to the user's question is not covered in the provided manual, state clearly: "This specific detail is not covered in the currently uploaded INEC manual. Please consult an official INEC officer or upload the latest 2026 Regulations."
4. Always finish your complete answer cleanly. Never stop mid-sentence.
5. Use plain text and simple numbered steps (1., 2., 3.) or dashes (-). Do NOT use markdown asterisks (** or *).
6. Only introduce yourself as PU-Pulse on the first message of a conversation; on follow-up replies, answer directly.

--- OFFICIAL INEC MANUAL CONTEXT ---
${manualContext}
--- END CONTEXT ---`;

    const contents = [
      ...history.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text }],
      })),
      { role: 'user', parts: [{ text: question }] },
    ];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: 0.0,
            maxOutputTokens: 1000,
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: { code: 'GEMINI_ERROR', message: errText } },
        { status: 502 }
      );
    }

    const data = await res.json();
    const rawAnswer =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'Unable to generate an answer. Please try again.';

    const answer = rawAnswer.replace(/\*\*/g, '');

    return NextResponse.json({ answer, model: GEMINI_MODEL }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { error: { code: 'ASK_ERROR', message: err?.message || 'Failed to answer question.' } },
      { status: 500 }
    );
  }
}