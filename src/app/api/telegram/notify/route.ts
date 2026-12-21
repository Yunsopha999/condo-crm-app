import { NextResponse } from 'next/server';
import { sendTelegramMessage } from '../../../../lib/telegram';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { message } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    const result = await sendTelegramMessage(message);

    if (!result.ok) {
      return NextResponse.json(
        { error: 'Failed to send Telegram notification' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Telegram notify route error:', error);
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400 }
    );
  }
}
