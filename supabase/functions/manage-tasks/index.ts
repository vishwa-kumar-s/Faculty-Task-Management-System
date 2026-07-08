import { createClient } from '@supabase/supabase-js'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Content-Type': 'application/json',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers })
  }

  try {
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const sKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const aKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    // Auth: verify caller
    const auth = req.headers.get('Authorization') ?? ''
    if (!auth) {
      return new Response(JSON.stringify({ error: 'No auth' }), { status: 401, headers })
    }

    const client = createClient(url, aKey, {
      global: { headers: { Authorization: auth } },
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data: userData, error: authErr } = await client.auth.getUser()
    if (authErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers })
    }
    const uid = userData.user.id

    // Admin client
    const admin = createClient(url, sKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Role check - check profile role and user_roles and hod_details
    const { data: prof } = await admin.from('profiles').select('role').eq('id', uid).single()
    const role = prof?.role ?? ''

    let allowed = false
    if (role === 'admin') {
      allowed = true
    } else if (role === 'hod') {
      const { data: hod } = await admin.from('hod_details').select('id').eq('profile_id', uid).maybeSingle()
      if (hod) allowed = true
    } else if (role === 'faculty') {
      allowed = true
    }

    // Also check user_roles table for admin
    if (!allowed) {
      const { data: ur } = await admin.from('user_roles').select('role').eq('user_id', uid).eq('role', 'admin').maybeSingle()
      if (ur) allowed = true
    }

    if (!allowed) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers })
    }

    const body = await req.json()
    const action = typeof body?.action === 'string' ? body.action.trim().toLowerCase() : ''

    if (!action) {
      return new Response(JSON.stringify({ error: 'Missing action' }), { status: 400, headers })
    }

    if (action === 'create') {
      if (!body.tasks || !Array.isArray(body.tasks) || body.tasks.length === 0) {
        return new Response(JSON.stringify({ error: 'No tasks' }), { status: 400, headers })
      }
      const { data, error } = await admin.from('tasks').insert(body.tasks).select()
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers })
      return new Response(JSON.stringify({ success: true, tasks: data }), { headers })
    }

    if (action === 'update') {
      if (!body.task_id || !body.task_data) {
        return new Response(JSON.stringify({ error: 'Missing fields' }), { status: 400, headers })
      }
      const { data, error } = await admin.from('tasks').update(body.task_data).eq('id', body.task_id).select()
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers })
      return new Response(JSON.stringify({ success: true, tasks: data }), { headers })
    }

    if (action === 'delete') {
      if (!body.task_id) {
        return new Response(JSON.stringify({ error: 'Missing task_id' }), { status: 400, headers })
      }
      // Also delete proof files from storage
      try {
        const { data: files } = await admin.storage.from('task-proofs').list(body.task_id)
        if (files && files.length > 0) {
          const filePaths = files.map((f: any) => `${body.task_id}/${f.name}`)
          await admin.storage.from('task-proofs').remove(filePaths)
        }
      } catch (_e) {
        // Ignore storage errors during deletion
      }
      const { error } = await admin.from('tasks').delete().eq('id', body.task_id)
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers })
      return new Response(JSON.stringify({ success: true }), { headers })
    }

    if (['setup_proof_bucket', 'setup-proof-bucket', 'setupproofbucket'].includes(action)) {
      // Create the task-proofs bucket if it doesn't exist
      const { data: buckets } = await admin.storage.listBuckets()
      const exists = buckets?.some((b: any) => b.id === 'task-proofs')
      if (!exists) {
        const { error } = await admin.storage.createBucket('task-proofs', {
          public: true,
          fileSizeLimit: 10485760, // 10MB
          allowedMimeTypes: [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf',
            'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'text/plain',
          ],
        })
        if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers })
      }
      return new Response(JSON.stringify({ success: true }), { headers })
    }

    if (['upload_proof', 'upload-proof', 'uploadproof'].includes(action)) {
      if (!body.task_id || !body.file_name || !body.file_base64 || !body.content_type) {
        return new Response(JSON.stringify({ error: 'Missing upload fields' }), { status: 400, headers })
      }

      // Ensure bucket exists
      const { data: buckets } = await admin.storage.listBuckets()
      const exists = buckets?.some((b: any) => b.id === 'task-proofs')
      if (!exists) {
        await admin.storage.createBucket('task-proofs', {
          public: true,
          fileSizeLimit: 10485760,
          allowedMimeTypes: [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf',
            'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'text/plain',
          ],
        })
      }

      // Decode base64 to Uint8Array
      const binaryStr = atob(body.file_base64)
      const bytes = new Uint8Array(binaryStr.length)
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i)
      }

      const filePath = `${body.task_id}/${body.file_name}`

      // Remove any existing proof files for this task
      try {
        const { data: existingFiles } = await admin.storage.from('task-proofs').list(body.task_id)
        if (existingFiles && existingFiles.length > 0) {
          const oldPaths = existingFiles.map((f: any) => `${body.task_id}/${f.name}`)
          await admin.storage.from('task-proofs').remove(oldPaths)
        }
      } catch (_e) {
        // Ignore
      }

      const { error } = await admin.storage.from('task-proofs').upload(filePath, bytes, {
        contentType: body.content_type,
        upsert: true,
      })

      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers })

      const { data: urlData } = admin.storage.from('task-proofs').getPublicUrl(filePath)

      return new Response(JSON.stringify({ success: true, url: urlData.publicUrl, path: filePath }), { headers })
    }

    if (['get_proof', 'get-proof', 'getproof'].includes(action)) {
      if (!body.task_id) {
        return new Response(JSON.stringify({ error: 'Missing task_id' }), { status: 400, headers })
      }
      try {
        const { data: files } = await admin.storage.from('task-proofs').list(body.task_id)
        if (files && files.length > 0) {
          const filePath = `${body.task_id}/${files[0].name}`
          const { data: urlData } = admin.storage.from('task-proofs').getPublicUrl(filePath)
          return new Response(JSON.stringify({
            success: true,
            url: urlData.publicUrl,
            file_name: files[0].name,
            content_type: files[0].metadata?.mimetype || 'application/octet-stream'
          }), { headers })
        }
        return new Response(JSON.stringify({ success: true, url: null }), { headers })
      } catch (_e) {
        return new Response(JSON.stringify({ success: true, url: null }), { headers })
      }
    }

    if (['delete_proof', 'delete-proof', 'deleteproof'].includes(action)) {
      if (!body.task_id) {
        return new Response(JSON.stringify({ error: 'Missing task_id' }), { status: 400, headers })
      }
      try {
        const { data: files } = await admin.storage.from('task-proofs').list(body.task_id)
        if (files && files.length > 0) {
          const filePaths = files.map((f: any) => `${body.task_id}/${f.name}`)
          await admin.storage.from('task-proofs').remove(filePaths)
        }
      } catch (_e) {
        // Ignore
      }
      return new Response(JSON.stringify({ success: true }), { headers })
    }

    return new Response(JSON.stringify({ error: 'Unknown action', action }), { status: 400, headers })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers })
  }
})
