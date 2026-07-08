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

    console.log('Running task reminder check...');

    // Get tasks that are due within 24 hours and are not completed
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const { data: dueTasks, error: tasksError } = await supabase
      .from('tasks')
      .select('*')
      .neq('status', 'completed')
      .lte('due_date', tomorrow.toISOString())
      .gte('due_date', new Date().toISOString());

    if (tasksError) {
      console.error('Error fetching tasks:', tasksError);
      throw tasksError;
    }

    console.log(`Found ${dueTasks?.length || 0} tasks due soon`);

    // Create notifications for each task
    const notifications = [];
    for (const task of dueTasks || []) {
      const dueDate = new Date(task.due_date);
      
      // Apply due_time if present
      if (task.due_time) {
        const [hours, minutes] = task.due_time.split(':');
        dueDate.setHours(parseInt(hours), parseInt(minutes));
      } else {
        dueDate.setHours(23, 59, 59);
      }
      
      const hoursUntilDue = Math.floor((dueDate.getTime() - Date.now()) / (1000 * 60 * 60));
      const timeInfo = task.due_time ? ` at ${task.due_time}` : '';
      
      // Calculate expiry timestamp for notification (expires at due date/time)
      const expiryTimestamp = dueDate.getTime();
      
      const { data: notification, error: notifError } = await supabase.rpc('create_notification', {
        _user_id: task.faculty_id,
        _title: 'Task Due Soon',
        _message: `[EXPIRES:${expiryTimestamp}] Task "${task.title}" is due in ${hoursUntilDue} hours${timeInfo}`,
        _type: task.priority === 'high' ? 'alert' : 'warning',
        _link: '/faculty/tasks'
      });

      if (notifError) {
        console.error('Error creating notification:', notifError);
      } else {
        notifications.push(notification);
        console.log('Created notification for task:', task.id);
      }
    }

    // Check for overdue tasks
    const { data: overdueTasks, error: overdueError } = await supabase
      .from('tasks')
      .select('*')
      .neq('status', 'completed')
      .lt('due_date', new Date().toISOString());

    if (!overdueError && overdueTasks && overdueTasks.length > 0) {
      console.log(`Found ${overdueTasks.length} overdue tasks`);
      
      for (const task of overdueTasks) {
        // Overdue notifications don't expire - they stay until task is completed
        await supabase.rpc('create_notification', {
          _user_id: task.faculty_id,
          _title: 'Task Overdue',
          _message: `Task "${task.title}" is overdue! Please complete it as soon as possible.`,
          _type: 'alert',
          _link: '/faculty/tasks'
        });
      }
    }

    // Clean up completed tasks older than 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .eq('status', 'completed')
      .lt('completed_at', sevenDaysAgo.toISOString());
    
    if (deleteError) {
      console.error('Error deleting old completed tasks:', deleteError);
    } else {
      console.log('Cleaned up old completed tasks');
    }

    return new Response(
      JSON.stringify({
        success: true,
        notificationsSent: notifications.length,
        tasksChecked: (dueTasks?.length || 0) + (overdueTasks?.length || 0)
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in task-reminder function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
