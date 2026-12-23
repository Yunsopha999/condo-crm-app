import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { message, threadId } = await req.json();

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
      return NextResponse.json({ error: 'Missing Telegram env vars' }, { status: 500 });
    }

    const payload: Record<string, any> = {
      chat_id: chatId,
      text: message,
      parse_mode: 'HTML',
    };

    if (threadId) {
      payload.message_thread_id = Number(threadId);
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.ok ? 200 : 500 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Unknown error' }, { status: 500 });
  }
}