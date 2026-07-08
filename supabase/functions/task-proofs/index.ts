import { createClient } from '@supabase/supabase-js'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Content-Type': 'application/json',
}

const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
]

const UPLOAD_ACTIONS = ['upload', 'upload_proof', 'upload-proof', 'uploadproof']
const GET_ACTIONS = ['get', 'get_proof', 'get-proof', 'getproof']
const DELETE_ACTIONS = ['delete', 'delete_proof', 'delete-proof', 'deleteproof']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    const authHeader = req.headers.get('Authorization') ?? ''
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No auth' }), { status: 401, headers: corsHeaders })
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders })
    }

    const userId = authData.user.id
    const admin = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const body = await req.json()
    const action = typeof body?.action === 'string' ? body.action.trim().toLowerCase() : ''
    if (!action) {
      return new Response(JSON.stringify({ error: 'Missing action' }), { status: 400, headers: corsHeaders })
    }

    const { data: profileData } = await admin
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()

    const role = profileData?.role ?? ''
    let isAdmin = role === 'admin'

    if (!isAdmin) {
      const { data: roleData } = await admin
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .eq('role', 'admin')
        .maybeSingle()
      isAdmin = !!roleData
    }

    const isHod = role === 'hod'
    const hasElevatedAccess = isAdmin || isHod

    const taskId = body?.task_id
    if (!taskId || typeof taskId !== 'string') {
      return new Response(JSON.stringify({ error: 'Missing task_id' }), { status: 400, headers: corsHeaders })
    }

    const { data: taskData, error: taskError } = await admin
      .from('tasks')
      .select('id, faculty_id, assigned_by')
      .eq('id', taskId)
      .maybeSingle()

    if (taskError || !taskData) {
      return new Response(JSON.stringify({ error: 'Task not found' }), { status: 404, headers: corsHeaders })
    }

    const canManageProof = hasElevatedAccess || taskData.faculty_id === userId || taskData.assigned_by === userId
    if (!canManageProof) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: corsHeaders })
    }

    const { data: buckets } = await admin.storage.listBuckets()
    const bucketExists = buckets?.some((bucket: any) => bucket.id === 'task-proofs')
    if (!bucketExists) {
      const { error: createBucketError } = await admin.storage.createBucket('task-proofs', {
        public: true,
        fileSizeLimit: 10 * 1024 * 1024,
        allowedMimeTypes: ALLOWED_TYPES,
      })
      if (createBucketError) {
        return new Response(JSON.stringify({ error: createBucketError.message }), { status: 400, headers: corsHeaders })
      }
    }

    if (UPLOAD_ACTIONS.includes(action)) {
      const fileName = typeof body?.file_name === 'string' ? body.file_name : ''
      const contentType = typeof body?.content_type === 'string' ? body.content_type : ''
      const fileBase64 = typeof body?.file_base64 === 'string' ? body.file_base64 : ''

      if (!fileName || !contentType || !fileBase64) {
        return new Response(JSON.stringify({ error: 'Missing upload fields' }), { status: 400, headers: corsHeaders })
      }

      if (!ALLOWED_TYPES.includes(contentType)) {
        return new Response(JSON.stringify({ error: 'Invalid file type' }), { status: 400, headers: corsHeaders })
      }

      const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64
      const binaryString = atob(cleanBase64)
      const bytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
      }

      if (bytes.byteLength > 10 * 1024 * 1024) {
        return new Response(JSON.stringify({ error: 'File too large (max 10MB)' }), { status: 400, headers: corsHeaders })
      }

      try {
        const { data: existingFiles } = await admin.storage.from('task-proofs').list(taskId)
        if (existingFiles?.length) {
          const oldPaths = existingFiles.map((file: any) => `${taskId}/${file.name}`)
          await admin.storage.from('task-proofs').remove(oldPaths)
        }
      } catch (_e) {
        // ignore cleanup issues before fresh upload
      }

      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
      const filePath = `${taskId}/${Date.now()}-${safeName}`

      const { error: uploadError } = await admin.storage.from('task-proofs').upload(filePath, bytes, {
        contentType,
        upsert: true,
      })

      if (uploadError) {
        return new Response(JSON.stringify({ error: uploadError.message }), { status: 400, headers: corsHeaders })
      }

      const { data: urlData } = admin.storage.from('task-proofs').getPublicUrl(filePath)
      return new Response(JSON.stringify({ success: true, url: urlData.publicUrl, file_name: safeName, content_type: contentType }), { headers: corsHeaders })
    }

    if (GET_ACTIONS.includes(action)) {
      const { data: files } = await admin.storage.from('task-proofs').list(taskId)
      if (!files?.length) {
        return new Response(JSON.stringify({ success: true, url: null }), { headers: corsHeaders })
      }

      const selectedFile = [...files].sort((a: any, b: any) => {
        const aCreated = a.created_at ? new Date(a.created_at).getTime() : 0
        const bCreated = b.created_at ? new Date(b.created_at).getTime() : 0
        return bCreated - aCreated
      })[0]

      const filePath = `${taskId}/${selectedFile.name}`
      const { data: urlData } = admin.storage.from('task-proofs').getPublicUrl(filePath)

      return new Response(JSON.stringify({
        success: true,
        url: urlData.publicUrl,
        file_name: selectedFile.name,
        content_type: selectedFile.metadata?.mimetype || 'application/octet-stream',
      }), { headers: corsHeaders })
    }

    if (DELETE_ACTIONS.includes(action)) {
      const { data: files } = await admin.storage.from('task-proofs').list(taskId)
      if (files?.length) {
        const paths = files.map((file: any) => `${taskId}/${file.name}`)
        await admin.storage.from('task-proofs').remove(paths)
      }
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders })
    }

    return new Response(JSON.stringify({ error: 'Unknown action', action }), { status: 400, headers: corsHeaders })
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: corsHeaders })
  }
})
