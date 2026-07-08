import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const useNotifications = (userId: string | undefined) => {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!userId) return;

    loadUnreadCount();

    const channel = supabase
      .channel('notification-count')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => {
          loadUnreadCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const loadUnreadCount = async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase.rpc('get_unread_notification_count', {
        _user_id: userId
      });

      if (error) {
        console.error('Error loading unread count:', error);
        return;
      }

      setUnreadCount(data || 0);
    } catch (error) {
      console.error('Error loading unread count:', error);
    }
  };

  const createNotification = async (
    title: string,
    message: string,
    type: string = 'info',
    link?: string
  ) => {
    if (!userId) return;

    try {
      const { error } = await supabase.rpc('create_notification', {
        _user_id: userId,
        _title: title,
        _message: message,
        _type: type,
        _link: link
      });

      if (error) {
        console.error('Error creating notification:', error);
        toast.error('Failed to create notification');
        return;
      }

      toast.success('Notification created');
    } catch (error) {
      console.error('Error creating notification:', error);
    }
  };

  return { unreadCount, createNotification };
};
