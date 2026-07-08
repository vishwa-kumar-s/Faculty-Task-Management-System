import { createClient } from '@supabase/supabase-js'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error('Missing environment variables', {
        hasUrl: !!supabaseUrl,
        hasAnon: !!anonKey,
        hasServiceRole: !!serviceRoleKey,
      })
      return new Response(
        JSON.stringify({ error: 'Server configuration error' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      console.error('No/invalid authorization header')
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

    const callerUserId = claimsData.claims.sub

    // Admin client with service role key for privileged operations
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Check if calling user is admin
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', callerUserId)
      .single()

    if (profileError || profile?.role !== 'admin') {
      console.error('User is not admin:', profileError)
      return new Response(
        JSON.stringify({ error: 'Forbidden - Admin access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { action, ...data } = await req.json()
    console.log('Processing action:', action, 'with data:', JSON.stringify(data))

    switch (action) {
      case 'create_faculty': {
        const { email, password, full_name, department_id } = data

        // Create auth user with service role
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true, // Auto-confirm email
          user_metadata: {
            full_name,
            role: 'faculty'
          }
        })

        if (authError) {
          console.error('Error creating auth user:', authError)
          return new Response(
            JSON.stringify({ error: authError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const userId = authData.user.id
        console.log('Created auth user:', userId)

        // Update profile with department
        if (department_id) {
          const { error: profileUpdateError } = await supabaseAdmin
            .from('profiles')
            .update({ department_id })
            .eq('id', userId)

          if (profileUpdateError) {
            console.error('Error updating profile department:', profileUpdateError)
          }
        }

        // Create faculty_details entry
        const { error: detailsError } = await supabaseAdmin
          .from('faculty_details')
          .insert({
            profile_id: userId,
            department_id: department_id || null
          })

        if (detailsError) {
          console.error('Error creating faculty details:', detailsError)
        }

        return new Response(
          JSON.stringify({ success: true, user_id: userId }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'create_faculty_with_details': {
        // When adding from faculty details page - create auth user with default password
        const { email, full_name, department_id, designation, teaching_experience, domain_specialization, blood_group, expected_hours_per_week } = data
        const defaultPassword = '12345678'

        // First check if email already exists in auth.users
        const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers()
        
        if (listError) {
          console.error('Error checking existing users:', listError)
        } else {
          const emailExists = existingUsers.users.some(user => user.email?.toLowerCase() === email.toLowerCase())
          if (emailExists) {
            console.log('Email already exists:', email)
            return new Response(
              JSON.stringify({ error: 'A faculty member with this email already exists. Please use a different email address.' }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        }

        // Create auth user with service role
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email,
          password: defaultPassword,
          email_confirm: true,
          user_metadata: {
            full_name,
            role: 'faculty'
          }
        })

        if (authError) {
          console.error('Error creating auth user:', authError)
          let errorMessage = authError.message
          if (errorMessage.includes('already been registered')) {
            errorMessage = 'A faculty member with this email already exists. Please use a different email address.'
          }
          return new Response(
            JSON.stringify({ error: errorMessage }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const userId = authData.user.id
        console.log('Created auth user with default password:', userId)

        // Update profile with department
        if (department_id) {
          await supabaseAdmin
            .from('profiles')
            .update({ department_id })
            .eq('id', userId)
        }

        // Create faculty_details entry with all provided details
        const { error: detailsError } = await supabaseAdmin
          .from('faculty_details')
          .insert({
            profile_id: userId,
            department_id: department_id || null,
            designation: designation || null,
            teaching_experience: teaching_experience ? parseInt(teaching_experience) : null,
            domain_specialization: domain_specialization || null,
            blood_group: blood_group || null,
            expected_hours_per_week: expected_hours_per_week ? parseInt(expected_hours_per_week) : 20
          })

        if (detailsError) {
          console.error('Error creating faculty details:', detailsError)
        }

        return new Response(
          JSON.stringify({ success: true, user_id: userId }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'update_password': {
        const { user_id, new_password } = data

        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
          user_id,
          { password: new_password }
        )

        if (updateError) {
          console.error('Error updating password:', updateError)
          return new Response(
            JSON.stringify({ error: updateError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        return new Response(
          JSON.stringify({ success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'delete_faculty': {
        const { user_id } = data

        // Delete auth user (this should cascade to profiles due to FK)
        const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user_id)

        if (deleteError) {
          console.error('Error deleting user:', deleteError)
          return new Response(
            JSON.stringify({ error: deleteError.message }),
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
          JSON.stringify({ error: 'Unknown action' }),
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