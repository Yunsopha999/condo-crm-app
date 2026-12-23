import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { message, threadId } = body;

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
      return NextResponse.json(
        { error: 'Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID' },
        { status: 500 }
      );
    }

    if (!message) {
      return NextResponse.json({ error: 'Missing message' }, { status: 400 });
    }

    const payload: Record<string, any> = {
      chat_id: chatId,
      text: message,
      parse_mode: 'HTML',
    };

    // បម្លែង threadId ទៅជាលេខ រួចដាក់ចូល message_thread_id ដើម្បីឱ្យចូលចំ Topic
    const parsedThreadId = Number(threadId);
    if (Number.isInteger(parsedThreadId) && parsedThreadId > 0) {
      payload.message_thread_id = parsedThreadId;
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      return NextResponse.json(
        { error: data?.description || 'Telegram API error', details: data },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, threadIdUsed: payload.message_thread_id ?? null, data });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Unknown error' },
      { status: 500 }
    );
  }
}