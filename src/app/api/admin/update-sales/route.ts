import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'ខ្វះ NEXT_PUBLIC_SUPABASE_URL ឬ SUPABASE_SERVICE_ROLE_KEY ក្នុង .env.local' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const id = (body.id || '').trim();
    const fullName = (body.full_name || '').trim();
    const role = (body.role || 'sales').trim().toLowerCase();
    const password = (body.password || '').trim();

    if (!id || !fullName) {
      return NextResponse.json(
        { error: 'សូមបញ្ចូល ID និងឈ្មោះបុគ្គលិកឱ្យបានត្រឹមត្រូវ។' },
        { status: 400 }
      );
    }

    if (password && password.length < 6) {
      return NextResponse.json(
        { error: 'ពាក្យសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៦ តួអក្សរ។' },
        { status: 400 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // ១. កែឈ្មោះ និងតួនាទីក្នុងតារាង profiles
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({
        full_name: fullName,
        role: role === 'admin' ? 'admin' : 'sales',
      })
      .eq('id', id);

    if (profileError) {
      return NextResponse.json(
        { error: `មិនអាចកែតារាង profiles បានទេ: ${profileError.message}` },
        { status: 500 }
      );
    }

    // ២. កែ metadata ក្នុង Auth (និងប្ដូរ password ប្រសិនបើ Admin បានវាយបញ្ចូល)
    const authUpdates: {
      user_metadata: { full_name: string; role: string };
      password?: string;
    } = {
      user_metadata: { full_name: fullName, role: role === 'admin' ? 'admin' : 'sales' },
    };

    if (password) {
      authUpdates.password = password;
    }

    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(
      id,
      authUpdates
    );

    if (authError) {
      return NextResponse.json(
        { error: `កែ profiles រួច តែកែ Auth បរាជ័យ: ${authError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ message: 'កែប្រែគណនីជោគជ័យ!' }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'មានបញ្ហាបច្ចេកទេសលើ Server' },
      { status: 500 }
    );
  }
}