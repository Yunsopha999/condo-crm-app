import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'ខ្វះ NEXT_PUBLIC_SUPABASE_URL ឬ SUPABASE_SERVICE_ROLE_KEY ក្នុង .env.local ឬ Vercel' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const fullName = (body.full_name || body.fullName || body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (!fullName || !email || password.length < 6) {
      return NextResponse.json(
        { error: 'សូមបំពេញឈ្មោះ អ៊ីមែល និងពាក្យសម្ងាត់យ៉ាងតិច ៦ តួអក្សរ។' },
        { status: 400 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: 'sales' },
      });

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    const newUserId = authData.user?.id;
    if (!newUserId) {
      return NextResponse.json(
        { error: 'មិនទទួលបាន User ID ពី Supabase Auth ទេ' },
        { status: 500 }
      );
    }

    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: newUserId,
          email,
          full_name: fullName,
          role: 'sales',
        },
        { onConflict: 'id' }
      );

    if (profileError) {
      return NextResponse.json(
        { error: `បង្កើត Auth រួច តែបញ្ចូល profiles បរាជ័យ: ${profileError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: 'បង្កើតគណនី Sales ជោគជ័យ',
        user: {
          id: newUserId,
          email,
          full_name: fullName,
          role: 'sales',
        },
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'មានបញ្ហាបច្ចេកទេសលើ Server' },
      { status: 500 }
    );
  }
}