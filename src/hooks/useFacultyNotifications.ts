import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export const useFacultyNotifications = (userId: string | undefined) => {
  useEffect(() => {
    if (!userId) return;

    // Listen for new tasks assigned to this faculty
    const taskChannel = supabase
      .channel('faculty-tasks')
      .on(
        'postgres_changes',
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'tasks',
          filter: `faculty_id=eq.${userId}`
        },
        async (payload) => {
          const task = payload.new as any;
          
          // Create notification for new task
          await supabase.rpc('create_notification', {
            _user_id: userId,
            _title: 'New Task Assigned',
            _message: `You have been assigned a new task: "${task.title}"`,
            _type: task.priority === 'high' ? 'alert' : 'info',
            _link: '/faculty/tasks'
          });
        }
      )
      .subscribe();

    // Check for upcoming classes every 5 minutes
    const checkUpcomingClasses = async () => {
      const now = new Date();
      const currentDay = now.getDay();
      const currentTime = now.toTimeString().slice(0, 5); // HH:MM format
      
      // Calculate time 30 minutes from now
      const thirtyMinutesLater = new Date(now.getTime() + 30 * 60000);
      const laterTime = thirtyMinutesLater.toTimeString().slice(0, 5);

      try {
        const { data: upcomingClasses, error } = await supabase
          .from('timetable')
          .select(`
            *,
            subjects (name, code),
            departments (name)
          `)
          .eq('faculty_id', userId)
          .eq('day_of_week', currentDay)
          .gte('start_time', currentTime)
          .lte('start_time', laterTime);

        if (error) {
          console.error('Error checking upcoming classes:', error);
          return;
        }

        // Check if we already notified about these classes today
        const today = now.toISOString().split('T')[0];

        for (const cls of upcomingClasses || []) {
          // Check if notification already exists for this class today
          const { data: existingNotif } = await supabase
            .from('notifications')
            .select('id')
            .eq('user_id', userId)
            .eq('type', 'info')
            .ilike('message', `%${cls.subjects.name}%`)
            .gte('created_at', today)
            .limit(1);

          if (!existingNotif || existingNotif.length === 0) {
            // Create notification for upcoming class
            const minutesUntil = Math.round((new Date(`1970-01-01T${cls.start_time}`).getTime() - new Date(`1970-01-01T${currentTime}`).getTime()) / 60000);
            
            await supabase.rpc('create_notification', {
              _user_id: userId,
              _title: 'Upcoming Class',
              _message: `Your class "${cls.subjects.name}" (${cls.subjects.code}) starts in ${minutesUntil} minutes at ${cls.classroom}`,
              _type: 'info',
              _link: '/faculty'
            });
          }
        }
      } catch (error) {
        console.error('Error in checkUpcomingClasses:', error);
      }
    };

    // Run immediately and then every 5 minutes
    checkUpcomingClasses();
    const classCheckInterval = setInterval(checkUpcomingClasses, 5 * 60 * 1000);

    return () => {
      supabase.removeChannel(taskChannel);
      clearInterval(classCheckInterval);
    };
  }, [userId]);
};
