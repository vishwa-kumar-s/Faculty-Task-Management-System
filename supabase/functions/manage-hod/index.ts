// Edge function for HOD management - 2026-01-18 v5
// Now properly assigns 'hod' role after enum migration
import { createClient } from '@supabase/supabase-js'

const FUNCTION_VERSION = '2026-02-14-v8'
console.log('manage-hod function loaded, version:', FUNCTION_VERSION)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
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

    // Check if calling user is admin or HOD
    const [adminRoleResult, hodResult] = await Promise.all([
      supabaseAdmin.from('user_roles').select('role').eq('user_id', callerUserId).eq('role', 'admin').maybeSingle(),
      supabaseAdmin.from('hod_details').select('id').eq('profile_id', callerUserId).maybeSingle(),
    ])

    const isAdmin = !!adminRoleResult.data
    const isHOD = !!hodResult.data

    // Parse body early so we can check the action
    const { action, ...data } = await req.json()
    console.log('Processing action:', action, 'Caller is admin:', isAdmin, 'Caller is HOD:', isHOD)

    // HOD-only actions that don't require admin
    const hodAllowedActions = ['create_tasks']

    if (!isAdmin && !isHOD) {
      console.error('User is not admin or HOD')
      return new Response(
        JSON.stringify({ error: 'Forbidden - Admin or HOD access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!isAdmin && !hodAllowedActions.includes(action)) {
      console.error('HOD user tried non-allowed action:', action)
      return new Response(
        JSON.stringify({ error: 'Forbidden - Admin access required for this action' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log('Processing action:', action, 'with data keys:', Object.keys(data))

    switch (action) {
      case 'create_tasks': {
        const { tasks } = data
        if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
          return new Response(
            JSON.stringify({ error: 'Tasks array is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        const { data: inserted, error: insertError } = await supabaseAdmin
          .from('tasks')
          .insert(tasks)
          .select()
        if (insertError) {
          console.error('Insert tasks error:', insertError)
          return new Response(
            JSON.stringify({ error: 'Failed to create tasks: ' + insertError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        return new Response(
          JSON.stringify({ success: true, tasks: inserted }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'list_hods': {
        const { department_id } = data
        console.log('=== list_hods START ===')
        console.log('Department ID:', department_id)

        try {
          // Step 1: Get hod_details with explicit columns (no joins)
          console.log('Step 1: Fetching hod_details...')
          let hodQuery = supabaseAdmin
            .from('hod_details')
            .select('id, profile_id, department_id')
          
          if (department_id) {
            hodQuery = hodQuery.eq('department_id', department_id)
          }
          
          const { data: hodDetails, error: hodDetailsError } = await hodQuery
          
          if (hodDetailsError) {
            console.error('Error fetching hod_details:', hodDetailsError)
            return new Response(
              JSON.stringify({ error: 'Failed to fetch HOD list: ' + hodDetailsError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }

          console.log('Found hod_details count:', (hodDetails ?? []).length)

          if (!hodDetails || hodDetails.length === 0) {
            console.log('No HODs found, returning empty array')
            return new Response(
              JSON.stringify({ success: true, hods: [] }),
              { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }

          // Step 2: Get profiles separately (no join)
          const profileIds = hodDetails.map((hd: any) => hd.profile_id).filter(Boolean)
          console.log('Step 2: Fetching profiles for IDs:', profileIds)
          
          let profiles: any[] = []
          if (profileIds.length > 0) {
            const { data: profileData, error: profileError } = await supabaseAdmin
              .from('profiles')
              .select('id, full_name, email')
              .in('id', profileIds)

            if (profileError) {
              console.error('Error fetching profiles:', profileError)
            } else {
              profiles = profileData ?? []
            }
          }
          console.log('Found profiles count:', profiles.length)

          // Step 3: Get departments separately (no join)
          const departmentIds = [...new Set(hodDetails.filter((hd: any) => hd.department_id).map((hd: any) => hd.department_id))]
          console.log('Step 3: Fetching departments for IDs:', departmentIds)
          
          let departments: any[] = []
          if (departmentIds.length > 0) {
            const { data: deptData, error: deptError } = await supabaseAdmin
              .from('departments')
              .select('id, name')
              .in('id', departmentIds)
            
            if (deptError) {
              console.error('Error fetching departments:', deptError)
            } else {
              departments = deptData ?? []
            }
          }
          console.log('Found departments count:', departments.length)

          // Step 4: Combine the data manually (no DB joins)
          console.log('Step 4: Combining data...')
          const hods = hodDetails.map((hd: any) => {
            const profile = profiles.find((p: any) => p.id === hd.profile_id)
            const dept = departments.find((d: any) => d.id === hd.department_id)
            return {
              id: hd.profile_id,
              full_name: profile?.full_name || 'Unknown',
              email: profile?.email || '',
              department_id: hd.department_id,
              departments: dept ? { name: dept.name } : null
            }
          })

          console.log('=== list_hods SUCCESS - returning', hods.length, 'records ===')
          return new Response(
            JSON.stringify({ success: true, hods }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } catch (err) {
          console.error('=== list_hods ERROR ===', err)
          return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error in list_hods' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
      }

      case 'list_hod_details': {
        const { department_id } = data
        console.log('=== list_hod_details START ===')
        console.log('Department ID:', department_id)

        try {
          // Step 1: Get hod_details with explicit column selection (no joins)
          console.log('Step 1: Fetching hod_details...')
          let hodQuery = supabaseAdmin
            .from('hod_details')
            .select('id, profile_id, department_id, designation, teaching_experience, domain_specialization, blood_group, expected_hours_per_week, mobile_number, date_of_birth, created_at, updated_at')
          
          if (department_id) {
            hodQuery = hodQuery.eq('department_id', department_id)
          }
          
          const { data: hodDetails, error: hodDetailsError } = await hodQuery
          
          if (hodDetailsError) {
            console.error('Error fetching hod_details:', hodDetailsError)
            return new Response(
              JSON.stringify({ error: 'Failed to fetch HOD details: ' + hodDetailsError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }

          console.log('Found hod_details count:', (hodDetails ?? []).length)

          if (!hodDetails || hodDetails.length === 0) {
            console.log('No HOD details found, returning empty array')
            return new Response(
              JSON.stringify({ success: true, details: [] }),
              { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }

          // Step 2: Get profiles separately (no join)
          const profileIds = hodDetails.map((hd: any) => hd.profile_id).filter(Boolean)
          console.log('Step 2: Fetching profiles for IDs:', profileIds)
          
          let profiles: any[] = []
          if (profileIds.length > 0) {
            const { data: profileData, error: profileError } = await supabaseAdmin
              .from('profiles')
              .select('id, full_name, email, profile_photo_url, department_id')
              .in('id', profileIds)
            
            if (profileError) {
              console.error('Error fetching profiles:', profileError)
            } else {
              profiles = profileData ?? []
            }
          }
          console.log('Found profiles count:', profiles.length)

          // Step 3: Get departments separately (no join)
          const departmentIds = [...new Set(hodDetails.filter((hd: any) => hd.department_id).map((hd: any) => hd.department_id))]
          console.log('Step 3: Fetching departments for IDs:', departmentIds)
          
          let departments: any[] = []
          if (departmentIds.length > 0) {
            const { data: deptData, error: deptError } = await supabaseAdmin
              .from('departments')
              .select('id, name')
              .in('id', departmentIds)
            
            if (deptError) {
              console.error('Error fetching departments:', deptError)
            } else {
              departments = deptData ?? []
            }
          }
          console.log('Found departments count:', departments.length)

          // Step 4: Combine the data manually (no DB joins)
          console.log('Step 4: Combining data...')
          const details = hodDetails.map((hd: any) => {
            const profile = profiles.find((p: any) => p.id === hd.profile_id)
            const dept = departments.find((d: any) => d.id === hd.department_id)
            return {
              id: hd.id,
              profile_id: hd.profile_id,
              department_id: hd.department_id,
              designation: hd.designation,
              teaching_experience: hd.teaching_experience,
              domain_specialization: hd.domain_specialization,
              blood_group: hd.blood_group,
              expected_hours_per_week: hd.expected_hours_per_week,
              mobile_number: hd.mobile_number || null,
              date_of_birth: hd.date_of_birth || null,
              profiles: profile ? {
                full_name: profile.full_name || 'Unknown',
                email: profile.email || '',
                profile_photo_url: profile.profile_photo_url,
                department_id: profile.department_id
              } : { full_name: 'Unknown', email: '', profile_photo_url: null, department_id: null },
              departments: dept ? { name: dept.name } : null
            }
          })

          console.log('=== list_hod_details SUCCESS - returning', details.length, 'records ===')
          return new Response(
            JSON.stringify({ success: true, details }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        } catch (err) {
          console.error('=== list_hod_details ERROR ===', err)
          return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error in list_hod_details' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
      }

      case 'create_hod': {
        const { email, password, full_name, department_id } = data

        const normalizedEmail = (email ?? '').toString().trim().toLowerCase()
        const normalizedName = (full_name ?? '').toString().trim()
        const pwd = (password ?? '').toString()

        if (!normalizedEmail || !normalizedEmail.includes('@')) {
          return new Response(
            JSON.stringify({ error: 'Valid email is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (!normalizedName) {
          return new Response(
            JSON.stringify({ error: 'Full name is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (!pwd || pwd.length < 6) {
          return new Response(
            JSON.stringify({ error: 'Password must be at least 6 characters' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        let userId: string | null = null
        let reusedExistingUser = false

        // Create auth user (or re-use existing user if email already exists)
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email: normalizedEmail,
          password: pwd,
          email_confirm: true,
          user_metadata: {
            full_name: normalizedName,
            role: 'faculty',
          },
        })

        if (authError) {
          const msg = authError.message || ''

          // If email already exists, promote that existing account to HOD and set the password.
          if (msg.includes('already been registered')) {
            reusedExistingUser = true

            const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers({
              page: 1,
              perPage: 1000,
            })

            if (listError) {
              console.error('Error listing users:', listError)
              return new Response(
                JSON.stringify({ error: 'Unable to look up existing user for this email' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              )
            }

            const existingUser = (listData?.users ?? []).find(
              (u: any) => (u.email ?? '').toString().toLowerCase() === normalizedEmail
            )

            if (!existingUser?.id) {
              return new Response(
                JSON.stringify({ error: 'User already exists but could not be found. Please try again.' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              )
            }

            userId = existingUser.id

            const { error: updateAuthError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
              password: pwd,
              user_metadata: {
                ...(existingUser.user_metadata ?? {}),
                full_name: normalizedName,
                role: 'faculty',
              },
            })

            if (updateAuthError) {
              console.error('Error updating existing user password/metadata:', updateAuthError)
              return new Response(
                JSON.stringify({ error: updateAuthError.message }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              )
            }
          } else {
            console.error('Error creating auth user:', authError)
            return new Response(
              JSON.stringify({ error: authError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        } else {
          userId = authData.user.id
        }

        if (!userId) {
          return new Response(
            JSON.stringify({ error: 'Failed to create or find user' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        // Ensure profile exists + has correct department (HOD is identified by hod_details, not by a profile role)
        const { error: profileUpsertError } = await supabaseAdmin
          .from('profiles')
          .upsert(
            {
              id: userId,
              full_name: normalizedName,
              email: normalizedEmail,
              role: 'faculty',
              department_id: department_id || null,
            },
            { onConflict: 'id' }
          )

        if (profileUpsertError) {
          console.error('Error upserting profile:', profileUpsertError)
          return new Response(
            JSON.stringify({ error: profileUpsertError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        // Upsert hod_details entry (this is what makes the account an HOD)
        const { data: existingHod, error: existingHodError } = await supabaseAdmin
          .from('hod_details')
          .select('id')
          .eq('profile_id', userId)
          .maybeSingle()

        if (existingHodError) {
          console.error('Error checking existing hod_details:', existingHodError)
          return new Response(
            JSON.stringify({ error: existingHodError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (existingHod?.id) {
          const { error: hodUpdateError } = await supabaseAdmin
            .from('hod_details')
            .update({ department_id: department_id || null })
            .eq('profile_id', userId)

          if (hodUpdateError) {
            console.error('Error updating hod_details:', hodUpdateError)
            return new Response(
              JSON.stringify({ error: hodUpdateError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        } else {
          const { error: detailsError } = await supabaseAdmin
            .from('hod_details')
            .insert({
              profile_id: userId,
              department_id: department_id || null,
            })

          if (detailsError) {
            console.error('Error creating hod details:', detailsError)

            // Rollback only if we created a brand-new auth user.
            if (!reusedExistingUser) {
              await supabaseAdmin.auth.admin.deleteUser(userId)
            }

            return new Response(
              JSON.stringify({ error: 'Failed to create HOD details: ' + detailsError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        }

        // Assign 'hod' role to user_roles table
        const { error: roleUpsertError } = await supabaseAdmin
          .from('user_roles')
          .upsert(
            { user_id: userId, role: 'hod' },
            { onConflict: 'user_id,role' }
          )

        if (roleUpsertError) {
          console.error('Error assigning HOD role:', roleUpsertError)
          // Non-fatal - HOD details already created
        }

        console.log('HOD create/promote successful:', userId, 'reusedExistingUser:', reusedExistingUser)
        return new Response(
          JSON.stringify({ success: true, user_id: userId, reused_existing_user: reusedExistingUser }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'update_hod': {
        const { user_id, email, full_name, department_id } = data

        const userId = (user_id ?? '').toString()
        const normalizedEmail = (email ?? '').toString().trim().toLowerCase()
        const normalizedName = (full_name ?? '').toString().trim()

        if (!userId) {
          return new Response(
            JSON.stringify({ error: 'user_id is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (!normalizedEmail || !normalizedEmail.includes('@')) {
          return new Response(
            JSON.stringify({ error: 'Valid email is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (!normalizedName) {
          return new Response(
            JSON.stringify({ error: 'Full name is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
          email: normalizedEmail,
          user_metadata: {
            full_name: normalizedName,
            role: 'faculty',
          },
        })

        if (authUpdateError) {
          console.error('Error updating auth user:', authUpdateError)
          return new Response(
            JSON.stringify({ error: authUpdateError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const { error: profileUpdateError } = await supabaseAdmin
          .from('profiles')
          .update({
            full_name: normalizedName,
            email: normalizedEmail,
            ...(department_id !== undefined ? { department_id: department_id || null } : {}),
          })
          .eq('id', userId)

        if (profileUpdateError) {
          console.error('Error updating profile:', profileUpdateError)
          return new Response(
            JSON.stringify({ error: profileUpdateError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (department_id !== undefined) {
          const { error: hodDetailsUpdateError } = await supabaseAdmin
            .from('hod_details')
            .update({ department_id: department_id || null })
            .eq('profile_id', userId)

          if (hodDetailsUpdateError) {
            console.error('Error updating hod_details:', hodDetailsUpdateError)
            return new Response(
              JSON.stringify({ error: hodDetailsUpdateError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        }

        return new Response(
          JSON.stringify({ success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'create_hod_with_details': {
        const { email, full_name, department_id, designation, teaching_experience, domain_specialization, blood_group } = data
        const defaultPassword = '12345678'

        const normalizedEmail = (email ?? '').toString().trim().toLowerCase()
        const normalizedName = (full_name ?? '').toString().trim()

        if (!normalizedEmail || !normalizedEmail.includes('@')) {
          return new Response(
            JSON.stringify({ error: 'Valid email is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (!normalizedName) {
          return new Response(
            JSON.stringify({ error: 'Full name is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        let userId: string | null = null
        let reusedExistingUser = false

        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email: normalizedEmail,
          password: defaultPassword,
          email_confirm: true,
          user_metadata: {
            full_name: normalizedName,
            role: 'faculty',
          },
        })

        if (authError) {
          const msg = authError.message || ''

          if (msg.includes('already been registered')) {
            reusedExistingUser = true

            const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers({
              page: 1,
              perPage: 1000,
            })

            if (listError) {
              console.error('Error listing users:', listError)
              return new Response(
                JSON.stringify({ error: 'Unable to look up existing user for this email' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              )
            }

            const existingUser = (listData?.users ?? []).find(
              (u: any) => (u.email ?? '').toString().toLowerCase() === normalizedEmail
            )

            if (!existingUser?.id) {
              return new Response(
                JSON.stringify({ error: 'User already exists but could not be found. Please try again.' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              )
            }

            userId = existingUser.id

            const { error: updateAuthError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
              password: defaultPassword,
              user_metadata: {
                ...(existingUser.user_metadata ?? {}),
                full_name: normalizedName,
                role: 'faculty',
              },
            })

            if (updateAuthError) {
              console.error('Error updating existing user password/metadata:', updateAuthError)
              return new Response(
                JSON.stringify({ error: updateAuthError.message }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              )
            }
          } else {
            console.error('Error creating auth user:', authError)
            return new Response(
              JSON.stringify({ error: authError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        } else {
          userId = authData.user.id
        }

        if (!userId) {
          return new Response(
            JSON.stringify({ error: 'Failed to create or find user' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        // Ensure profile exists
        const { error: profileUpsertError } = await supabaseAdmin
          .from('profiles')
          .upsert(
            {
              id: userId,
              full_name: normalizedName,
              email: normalizedEmail,
              role: 'faculty',
              department_id: department_id || null,
            },
            { onConflict: 'id' }
          )

        if (profileUpsertError) {
          console.error('Error upserting profile:', profileUpsertError)
          return new Response(
            JSON.stringify({ error: profileUpsertError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const teachingExperienceInt = teaching_experience ? parseInt(teaching_experience) : null

        // Upsert hod_details entry with all provided details
        const { data: existingHod, error: existingHodError } = await supabaseAdmin
          .from('hod_details')
          .select('id')
          .eq('profile_id', userId)
          .maybeSingle()

        if (existingHodError) {
          console.error('Error checking existing hod_details:', existingHodError)
          return new Response(
            JSON.stringify({ error: existingHodError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        if (existingHod?.id) {
          const { error: hodUpdateError } = await supabaseAdmin
            .from('hod_details')
            .update({
              department_id: department_id || null,
              designation: designation || null,
              teaching_experience: teachingExperienceInt,
              domain_specialization: domain_specialization || null,
              blood_group: blood_group || null,
            })
            .eq('profile_id', userId)

          if (hodUpdateError) {
            console.error('Error updating hod_details:', hodUpdateError)
            return new Response(
              JSON.stringify({ error: hodUpdateError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        } else {
          const { error: detailsError } = await supabaseAdmin
            .from('hod_details')
            .insert({
              profile_id: userId,
              department_id: department_id || null,
              designation: designation || null,
              teaching_experience: teachingExperienceInt,
              domain_specialization: domain_specialization || null,
              blood_group: blood_group || null,
            })

          if (detailsError) {
            console.error('Error creating hod details:', detailsError)
            if (!reusedExistingUser) {
              await supabaseAdmin.auth.admin.deleteUser(userId)
            }
            return new Response(
              JSON.stringify({ error: 'Failed to create HOD details: ' + detailsError.message }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        }

        // Assign 'hod' role to user_roles table
        const { error: roleUpsertError } = await supabaseAdmin
          .from('user_roles')
          .upsert(
            { user_id: userId, role: 'hod' },
            { onConflict: 'user_id,role' }
          )

        if (roleUpsertError) {
          console.error('Error assigning HOD role:', roleUpsertError)
          // Non-fatal - HOD details already created
        }

        console.log('HOD with details create/promote successful:', userId, 'reusedExistingUser:', reusedExistingUser)
        return new Response(
          JSON.stringify({ success: true, user_id: userId, reused_existing_user: reusedExistingUser, default_password: defaultPassword }),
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

        console.log('Password updated for user:', user_id)
        return new Response(
          JSON.stringify({ success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'delete_hod': {
        const { user_id } = data

        // First delete from hod_details
        const { error: hodDetailsDeleteError } = await supabaseAdmin
          .from('hod_details')
          .delete()
          .eq('profile_id', user_id)

        if (hodDetailsDeleteError) {
          console.error('Error deleting hod_details:', hodDetailsDeleteError)
        }

        // Remove 'hod' role from user_roles
        const { error: roleDeleteError } = await supabaseAdmin
          .from('user_roles')
          .delete()
          .eq('user_id', user_id)
          .eq('role', 'hod')

        if (roleDeleteError) {
          console.error('Error removing HOD role:', roleDeleteError)
        }

        // Delete auth user (this should cascade to profiles due to FK)
        const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user_id)

        if (deleteError) {
          console.error('Error deleting user:', deleteError)
          return new Response(
            JSON.stringify({ error: deleteError.message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        console.log('HOD deleted successfully:', user_id)
        return new Response(
          JSON.stringify({ success: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'update_hod_details': {
        const { hod_id, designation, teaching_experience, domain_specialization, blood_group, expected_hours_per_week, mobile_number, date_of_birth } = data

        if (!hod_id) {
          return new Response(
            JSON.stringify({ error: 'hod_id is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const updateData: Record<string, any> = {}
        if (designation !== undefined) updateData.designation = designation || null
        if (teaching_experience !== undefined) updateData.teaching_experience = teaching_experience ? parseInt(teaching_experience) : null
        if (domain_specialization !== undefined) updateData.domain_specialization = domain_specialization || null
        if (blood_group !== undefined) updateData.blood_group = blood_group || null
        if (expected_hours_per_week !== undefined) updateData.expected_hours_per_week = expected_hours_per_week ? parseInt(expected_hours_per_week) : 20
        if (mobile_number !== undefined) updateData.mobile_number = mobile_number || null
        if (date_of_birth !== undefined) updateData.date_of_birth = date_of_birth || null

        const { error: updateError } = await supabaseAdmin
          .from('hod_details')
          .update(updateData)
          .eq('id', hod_id)

        if (updateError) {
          console.error('Error updating hod_details:', updateError)
          return new Response(
            JSON.stringify({ error: 'Failed to update HOD details: ' + updateError.message }),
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
