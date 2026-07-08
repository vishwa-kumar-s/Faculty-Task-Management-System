import { createClient } from '@supabase/supabase-js'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      throw new Error('Unauthorized');
    }

    const { reportType, filters } = await req.json();
    console.log('Generating report:', { reportType, filters, userId: user.id });

    let reportData: any = {};

    switch (reportType) {
      case 'faculty_attendance':
        const { data: facultyAttendance } = await supabase
          .from('faculty_attendance')
          .select(`
            *,
            profiles:faculty_id(full_name, email)
          `)
          .gte('date', filters?.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
          .lte('date', filters?.endDate || new Date().toISOString().split('T')[0]);
        
        reportData = {
          type: 'Faculty Attendance Report',
          data: facultyAttendance,
          summary: {
            totalRecords: facultyAttendance?.length || 0,
            present: facultyAttendance?.filter(r => r.status === 'present').length || 0,
            absent: facultyAttendance?.filter(r => r.status === 'absent').length || 0,
          }
        };
        break;

      case 'student_attendance':
        const { data: studentAttendance } = await supabase
          .from('student_attendance')
          .select(`
            *,
            students(full_name, roll_number),
            subjects(name, code)
          `)
          .gte('date', filters?.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
          .lte('date', filters?.endDate || new Date().toISOString().split('T')[0]);
        
        reportData = {
          type: 'Student Attendance Report',
          data: studentAttendance,
          summary: {
            totalRecords: studentAttendance?.length || 0,
            present: studentAttendance?.filter(r => r.status === 'present').length || 0,
            absent: studentAttendance?.filter(r => r.status === 'absent').length || 0,
          }
        };
        break;

      case 'student_progress':
        const { data: studentProgress } = await supabase
          .from('student_progress')
          .select(`
            *,
            students(full_name, roll_number, department_id),
            subjects(name, code)
          `);
        
        reportData = {
          type: 'Student Progress Report',
          data: studentProgress,
          summary: {
            totalStudents: new Set(studentProgress?.map(r => r.student_id)).size,
            avgAttendance: studentProgress?.reduce((acc, r) => acc + (r.attendance_percentage || 0), 0) / (studentProgress?.length || 1),
          }
        };
        break;

      case 'task_completion':
        const { data: tasks } = await supabase
          .from('tasks')
          .select(`
            *,
            profiles!tasks_faculty_id_fkey(full_name, email)
          `)
          .gte('created_at', filters?.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
          .lte('created_at', filters?.endDate || new Date().toISOString());
        
        reportData = {
          type: 'Task Completion Report',
          data: tasks,
          summary: {
            totalTasks: tasks?.length || 0,
            completed: tasks?.filter(t => t.status === 'completed').length || 0,
            pending: tasks?.filter(t => t.status === 'pending').length || 0,
            inProgress: tasks?.filter(t => t.status === 'in_progress').length || 0,
          }
        };
        break;

      default:
        throw new Error('Invalid report type');
    }

    // Log the report generation
    await supabase.rpc('log_audit', {
      _user_id: user.id,
      _action: 'generate_report',
      _table_name: 'reports',
      _new_data: { reportType, filters }
    });

    return new Response(
      JSON.stringify({
        success: true,
        report: reportData,
        generatedAt: new Date().toISOString(),
        generatedBy: user.id
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error generating report:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
