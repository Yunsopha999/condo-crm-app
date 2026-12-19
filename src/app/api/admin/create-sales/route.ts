import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // ត្រូវដាក់ក្នុង .env.local និង Vercel
);

export async function POST(req: Request) {
  try {
    const { fullName, email, password } = await req.json();

    // ១. បង្កើតគណនីក្នុង Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // បញ្ជាក់អ៊ីមែលស្វ័យប្រវត្តិ
      user_metadata: { full_name: fullName, role: 'sales' },
    });

    if (authError) return NextResponse.json({ error: authError.message }, { status: 400 });

    // ២. បញ្ចូលតួនាទី role = 'sales' ទៅតារាង profiles (បើបងមានតារាង profiles)
    await supabaseAdmin.from('profiles').upsert({
      id: authData.user.id,
      full_name: fullName,
      email,
      role: 'sales',
    });

    return NextResponse.json({ success: true, user: authData.user });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}