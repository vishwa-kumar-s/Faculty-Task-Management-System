import { createClient } from '@supabase/supabase-js'
// HOD-specific task management edge function
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Content-Type': 'application/json',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const sKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const aKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    // Auth: verify caller
    const auth = req.headers.get('Authorization') ?? ''
    if (!auth) {
      return new Response(JSON.stringify({ error: 'No auth' }), { status: 401, headers: corsHeaders })
    }

    const client = createClient(url, aKey, {
      global: { headers: { Authorization: auth } },
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data: userData, error: authErr } = await client.auth.getUser()
    if (authErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders })
    }
    const uid = userData.user.id

    // Admin client (bypasses RLS)
    const admin = createClient(url, sKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Verify user is HOD
    const { data: prof } = await admin.from('profiles').select('role').eq('id', uid).single()
    if (prof?.role !== 'hod') {
      return new Response(JSON.stringify({ error: 'Forbidden: HOD role required' }), { status: 403, headers: corsHeaders })
    }

    const { data: hodDetails } = await admin.from('hod_details').select('id, department_id').eq('profile_id', uid).maybeSingle()
    if (!hodDetails || !hodDetails.department_id) {
      return new Response(JSON.stringify({ error: 'HOD department not found' }), { status: 403, headers: corsHeaders })
    }

    const departmentId = hodDetails.department_id

    // Get faculty IDs in this department
    const { data: deptFaculty } = await admin
      .from('profiles')
      .select('id')
      .eq('role', 'faculty')
      .eq('department_id', departmentId)
    const deptFacultyIds = (deptFaculty || []).map((f: any) => f.id)

    const body = await req.json()

    // CREATE
    if (body.action === 'create') {
      if (!body.tasks || !Array.isArray(body.tasks) || body.tasks.length === 0) {
        return new Response(JSON.stringify({ error: 'No tasks provided' }), { status: 400, headers: corsHeaders })
      }

      // Validate all faculty_ids belong to HOD's department
      for (const task of body.tasks) {
        if (!deptFacultyIds.includes(task.faculty_id)) {
          return new Response(JSON.stringify({ error: `Faculty ${task.faculty_id} is not in your department` }), { status: 403, headers: corsHeaders })
        }
      }

      const tasksWithAssigner = body.tasks.map((t: any) => ({
        ...t,
        assigned_by: uid,
      }))

      const { data, error } = await admin.from('tasks').insert(tasksWithAssigner).select()
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: corsHeaders })

      // Send notifications
      if (body.notifications && Array.isArray(body.notifications)) {
        for (const notif of body.notifications) {
          try {
            await admin.rpc('create_notification', {
              _user_id: notif.user_id,
              _title: notif.title,
              _message: notif.message,
              _type: notif.type || 'info',
              _link: notif.link || '/faculty/tasks',
            })
          } catch (e) {
            console.error('Notification error:', e)
          }
        }
      }

      return new Response(JSON.stringify({ success: true, tasks: data }), { headers: corsHeaders })
    }

    // UPDATE
    if (body.action === 'update') {
      if (!body.task_id || !body.task_data) {
        return new Response(JSON.stringify({ error: 'Missing task_id or task_data' }), { status: 400, headers: corsHeaders })
      }

      // Verify task belongs to a faculty in HOD's department
      const { data: existingTask } = await admin.from('tasks').select('faculty_id').eq('id', body.task_id).single()
      if (!existingTask || !deptFacultyIds.includes(existingTask.faculty_id)) {
        return new Response(JSON.stringify({ error: 'Task not found or not in your department' }), { status: 403, headers: corsHeaders })
      }

      // If changing faculty_id, validate new one is in department
      if (body.task_data.faculty_id && !deptFacultyIds.includes(body.task_data.faculty_id)) {
        return new Response(JSON.stringify({ error: 'Target faculty is not in your department' }), { status: 403, headers: corsHeaders })
      }

      const { data, error } = await admin.from('tasks').update(body.task_data).eq('id', body.task_id).select()
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: corsHeaders })

      // Send notification if provided
      if (body.notification) {
        try {
          await admin.rpc('create_notification', {
            _user_id: body.notification.user_id,
            _title: body.notification.title,
            _message: body.notification.message,
            _type: body.notification.type || 'info',
            _link: body.notification.link || '/faculty/tasks',
          })
        } catch (e) {
          console.error('Notification error:', e)
        }
      }

      return new Response(JSON.stringify({ success: true, tasks: data }), { headers: corsHeaders })
    }

    // DELETE
    if (body.action === 'delete') {
      if (!body.task_id) {
        return new Response(JSON.stringify({ error: 'Missing task_id' }), { status: 400, headers: corsHeaders })
      }

      // Verify task belongs to a faculty in HOD's department
      const { data: existingTask } = await admin.from('tasks').select('faculty_id').eq('id', body.task_id).single()
      if (!existingTask || !deptFacultyIds.includes(existingTask.faculty_id)) {
        return new Response(JSON.stringify({ error: 'Task not found or not in your department' }), { status: 403, headers: corsHeaders })
      }

      const { error } = await admin.from('tasks').delete().eq('id', body.task_id)
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: corsHeaders })
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders })
    }

    // FETCH (for HOD to get tasks in their department)
    if (body.action === 'fetch') {
      if (deptFacultyIds.length === 0) {
        return new Response(JSON.stringify({ success: true, tasks: [] }), { headers: corsHeaders })
      }

      const { data, error } = await admin
        .from('tasks')
        .select('*, profiles!tasks_faculty_id_fkey(full_name)')
        .in('faculty_id', deptFacultyIds)
        .order('created_at', { ascending: false })

      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: corsHeaders })
      return new Response(JSON.stringify({ success: true, tasks: data || [] }), { headers: corsHeaders })
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400, headers: corsHeaders })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: corsHeaders })
  }
})
