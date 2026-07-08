import { createClient } from '@supabase/supabase-js'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error('Missing environment variables')
      return new Response(
        JSON.stringify({ error: 'Server configuration error' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const token = authHeader.replace('Bearer ', '')

    // Client used ONLY to validate the JWT (signing-keys compatible)
    const supabaseAuth = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: claimsData, error: claimsError } = await supabaseAuth.auth.getClaims(token)
    if (claimsError || !claimsData?.claims?.sub) {
      console.error('JWT validation failed:', claimsError)
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const callerUserId = claimsData.claims.sub as string
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Check caller is faculty, hod, or admin
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('role, department_id')
      .eq('id', callerUserId)
      .single()

    if (profileError || !profile || !['faculty', 'admin', 'hod'].includes(profile.role)) {
      console.error('Role check failed:', profileError, profile?.role)
      return new Response(
        JSON.stringify({ error: 'Forbidden - Faculty/Admin access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { action, ...data } = await req.json()
    console.log('manage-students action:', action)

    switch (action) {
      case 'add_student': {
        const { full_name, roll_number, email, phone, year_of_study, section, department_id } = data

        const { data: inserted, error } = await supabaseAdmin
          .from('students')
          .insert({
            full_name,
            roll_number,
            email: email || null,
            phone: phone || null,
            year_of_study: year_of_study ? parseInt(year_of_study) : null,
            section: section || null,
            department_id: department_id || profile.department_id || null,
          })
          .select('*, departments(name)')
          .single()

        if (error) {
          console.error('Insert error:', error)
          return new Response(
            JSON.stringify({ error: error.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        return new Response(
          JSON.stringify({ success: true, student: inserted }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'update_student': {
        const { id, full_name, roll_number, email, phone, year_of_study, section, department_id } = data

        const { data: updated, error } = await supabaseAdmin
          .from('students')
          .update({
            full_name,
            roll_number,
            email: email || null,
            phone: phone || null,
            year_of_study: year_of_study ? parseInt(year_of_study) : null,
            section: section || null,
            department_id: department_id || profile.department_id || null,
          })
          .eq('id', id)
          .select('*, departments(name)')
          .single()

        if (error) {
          console.error('Update error:', error)
          return new Response(
            JSON.stringify({ error: error.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        return new Response(
          JSON.stringify({ success: true, student: updated }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'delete_student': {
        const { id } = data

        const { error } = await supabaseAdmin
          .from('students')
          .delete()
          .eq('id', id)

        if (error) {
          console.error('Delete error:', error)
          return new Response(
            JSON.stringify({ error: error.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        return new Response(
          JSON.stringify({ success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      default:
        return new Response(
          JSON.stringify({ error: `Unknown action: ${action}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    console.error('Unexpected error:', error)
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
