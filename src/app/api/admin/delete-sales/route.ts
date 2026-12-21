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

    if (!id) {
      return NextResponse.json({ error: 'ខ្វះ User ID' }, { status: 400 });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // ១. ដក assigned_to ពី Leads ចាស់ៗទៅជា null (Unassigned) កុំឱ្យបាត់អតិថិជន
    const { error: unassignError } = await supabaseAdmin
      .from('leads')
      .update({ assigned_to: null })
      .eq('assigned_to', id);

    if (unassignError) {
      return NextResponse.json(
        { error: `មិនអាចផ្ទេរ Leads ទៅ Unassigned បានទេ: ${unassignError.message}` },
        { status: 500 }
      );
    }

    // ២. លុបចេញពីតារាង profiles
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .delete()
      .eq('id', id);

    if (profileError) {
      return NextResponse.json(
        { error: `មិនអាចលុបពីតារាង profiles បានទេ: ${profileError.message}` },
        { status: 500 }
      );
    }

    // ៣. លុបចេញពី Supabase Auth
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (authError) {
      return NextResponse.json(
        { error: `លុប profiles រួច តែលុប Auth បរាជ័យ: ${authError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { message: 'លុបគណនីជោគជ័យ (Leads ចាស់ៗត្រូវបានដាក់ជា Unassigned)' },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'មានបញ្ហាបច្ចេកទេសលើ Server' },
      { status: 500 }
    );
  }
}