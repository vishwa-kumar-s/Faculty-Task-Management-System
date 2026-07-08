import { useState, useEffect } from "react";
import { Bell, CheckCheck, AlertCircle, Info, AlertTriangle, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  link?: string;
  created_at: string;
}

interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: string;
  expires_at: string | null;
  published_at: string | null;
  target_all_departments: boolean;
  department_id: string | null;
  author_id: string | null;
  author?: { full_name: string } | null;
  isRead?: boolean;
}

interface NotificationBellProps {
  userId: string;
  userDepartmentId?: string | null;
}

export function NotificationBell({ userId, userDepartmentId }: NotificationBellProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasUnreadAnnouncements, setHasUnreadAnnouncements] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (userId) {
      loadNotifications();
      loadAnnouncements();

      // Subscribe to real-time updates for notifications
      const notificationChannel = supabase
        .channel('notifications-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
          () => {
            loadNotifications();
          }
        )
        .subscribe();

      // Subscribe to real-time updates for announcements
      const announcementChannel = supabase
        .channel('announcements-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'announcements' },
          () => {
            loadAnnouncements();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(notificationChannel);
        supabase.removeChannel(announcementChannel);
      };
    }
  }, [userId, userDepartmentId]);

  const loadNotifications = async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.error('Error loading notifications:', error);
        return;
      }

      // Filter out expired notifications (those with [EXPIRES:timestamp] in message)
      const now = Date.now();
      const filteredNotifications = (data || []).filter(n => {
        const expiryMatch = n.message.match(/\[EXPIRES:(\d+)\]/);
        if (expiryMatch) {
          const expiryTime = parseInt(expiryMatch[1]);
          return now < expiryTime; // Only show if not expired
        }
        return true; // Show notifications without expiry
      });

      // Clean up the message display by removing the expiry tag
      const cleanedNotifications = filteredNotifications.map(n => ({
        ...n,
        message: n.message.replace(/\[EXPIRES:\d+\]\s*/, '')
      }));

      setNotifications(cleanedNotifications);
      const notificationUnread = cleanedNotifications.filter(n => !n.read).length || 0;
      setUnreadCount(notificationUnread);
    } catch (error) {
      console.error('Error loading notifications:', error);
    }
  };

  const loadAnnouncements = async () => {
    if (!userId) return;

    try {
      // Get announcements that are published, not expired, and target user's department or all
      const now = new Date().toISOString();
      
      const { data: announcementsData, error: announcementsError } = await supabase
        .from('announcements')
        .select('*')
        .eq('published', true)
        .gt('expires_at', now)
        .order('published_at', { ascending: false });

      if (announcementsError) {
        console.error('Error loading announcements:', announcementsError);
        return;
      }

      // Filter announcements based on department targeting
      const relevantAnnouncements = (announcementsData || []).filter(a => {
        if (a.target_all_departments) return true;
        if (userDepartmentId && a.department_id === userDepartmentId) return true;
        return false;
      });

      // Get author names for announcements
      const authorIds = [...new Set(relevantAnnouncements.map(a => a.author_id).filter(Boolean))];
      let authorMap: Record<string, string> = {};
      
      if (authorIds.length > 0) {
        const { data: authorsData } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', authorIds);
        
        if (authorsData) {
          authorMap = authorsData.reduce((acc, author) => {
            acc[author.id] = author.full_name;
            return acc;
          }, {} as Record<string, string>);
        }
      }

      // Get read status for announcements
      const { data: readsData, error: readsError } = await supabase
        .from('announcement_reads')
        .select('announcement_id')
        .eq('user_id', userId);

      if (readsError) {
        console.error('Error loading announcement reads:', readsError);
      }

      const readAnnouncementIds = new Set(readsData?.map(r => r.announcement_id) || []);

      const announcementsWithReadStatus = relevantAnnouncements.map(a => ({
        ...a,
        author: a.author_id && authorMap[a.author_id] ? { full_name: authorMap[a.author_id] } : null,
        isRead: readAnnouncementIds.has(a.id)
      }));

      setAnnouncements(announcementsWithReadStatus);
      
      const hasUnread = announcementsWithReadStatus.some(a => !a.isRead);
      setHasUnreadAnnouncements(hasUnread);
    } catch (error) {
      console.error('Error loading announcements:', error);
    }
  };

  const markNotificationAsRead = async (id: string) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', id);

      if (error) {
        console.error('Error marking notification as read:', error);
        toast.error('Failed to mark notification as read');
        return;
      }

      setNotifications(notifications.map(n => 
        n.id === id ? { ...n, read: true } : n
      ));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAnnouncementAsRead = async (announcementId: string) => {
    try {
      // Check if already read
      const announcement = announcements.find(a => a.id === announcementId);
      if (announcement?.isRead) return;

      const { error } = await supabase
        .from('announcement_reads')
        .insert({
          announcement_id: announcementId,
          user_id: userId
        });

      if (error && error.code !== '23505') { // Ignore unique constraint violation
        console.error('Error marking announcement as read:', error);
        return;
      }

      setAnnouncements(announcements.map(a => 
        a.id === announcementId ? { ...a, isRead: true } : a
      ));
      
      const stillHasUnread = announcements.some(a => a.id !== announcementId && !a.isRead);
      setHasUnreadAnnouncements(stillHasUnread);
    } catch (error) {
      console.error('Error marking announcement as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      // Mark all notifications as read
      const { error: notifError } = await supabase.rpc('mark_all_notifications_read', {
        _user_id: userId
      });

      if (notifError) {
        console.error('Error marking all notifications as read:', notifError);
        toast.error('Failed to mark all as read');
        return;
      }

      // Mark all announcements as read
      const unreadAnnouncements = announcements.filter(a => !a.isRead);
      for (const announcement of unreadAnnouncements) {
        await supabase
          .from('announcement_reads')
          .insert({
            announcement_id: announcement.id,
            user_id: userId
          })
          .select();
      }

      setNotifications(notifications.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
      setAnnouncements(announcements.map(a => ({ ...a, isRead: true })));
      setHasUnreadAnnouncements(false);
      toast.success('All marked as read');
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    await markNotificationAsRead(notification.id);
    if (notification.link) {
      setIsOpen(false);
      navigate(notification.link);
    }
  };

  const handleAnnouncementClick = async (announcement: Announcement) => {
    await markAnnouncementAsRead(announcement.id);
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "alert": return <AlertCircle className="h-4 w-4 text-destructive" />;
      case "warning": return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case "info": return <Info className="h-4 w-4 text-primary" />;
      default: return <Bell className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high": return "text-destructive";
      case "low": return "text-muted-foreground";
      default: return "text-primary";
    }
  };

  const totalUnread = unreadCount + (hasUnreadAnnouncements ? 1 : 0);
  const showRedDot = hasUnreadAnnouncements || unreadCount > 0;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {showRedDot && (
            <span className="absolute -top-0.5 -right-0.5 h-3 w-3 bg-destructive rounded-full flex items-center justify-center">
              {totalUnread > 0 && totalUnread <= 9 && (
                <span className="text-[10px] text-destructive-foreground font-medium">
                  {totalUnread}
                </span>
              )}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96" align="end">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Notifications</h3>
          {(unreadCount > 0 || hasUnreadAnnouncements) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllAsRead}
              className="text-xs"
            >
              <CheckCheck className="h-4 w-4 mr-1" />
              Mark all read
            </Button>
          )}
        </div>
        
        <ScrollArea className="h-[450px]">
          {/* Announcements Section */}
          {announcements.length > 0 && (
            <>
              <div className="flex items-center gap-2 mb-2">
                <Megaphone className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Announcements</span>
              </div>
              <div className="space-y-2 mb-4">
                {announcements.map((announcement) => (
                  <div
                    key={announcement.id}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                      announcement.isRead 
                        ? 'bg-background hover:bg-accent/50' 
                        : 'bg-accent hover:bg-accent/80'
                    }`}
                    onClick={() => handleAnnouncementClick(announcement)}
                  >
                    <div className="flex items-start gap-2">
                      <Megaphone className={`h-4 w-4 flex-shrink-0 mt-0.5 ${getPriorityColor(announcement.priority)}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-medium text-sm break-words">{announcement.title}</h4>
                          {!announcement.isRead && (
                            <span className="h-2 w-2 bg-destructive rounded-full flex-shrink-0 mt-1" />
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap break-words">
                          {announcement.content}
                        </p>
                        <div className="flex flex-col gap-1 mt-2">
                          {announcement.author?.full_name && (
                            <p className="text-xs text-primary font-medium">
                              Published by: {announcement.author.full_name}
                            </p>
                          )}
                          <div className="flex items-center justify-between flex-wrap gap-1">
                            <p className="text-xs text-muted-foreground">
                              {announcement.published_at && new Date(announcement.published_at).toLocaleDateString()}
                            </p>
                            {announcement.expires_at && (
                              <p className="text-xs text-muted-foreground">
                                Expires: {new Date(announcement.expires_at).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Separator className="my-4" />
            </>
          )}

          {/* Notifications Section */}
          {notifications.length > 0 && (
            <div className="flex items-center gap-2 mb-2">
              <Bell className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Notifications</span>
            </div>
          )}
          
          {notifications.length === 0 && announcements.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <Bell className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No notifications yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    notification.read 
                      ? 'bg-background hover:bg-accent/50' 
                      : 'bg-accent hover:bg-accent/80'
                  }`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="flex items-start gap-2">
                    <span className="flex-shrink-0 mt-0.5">
                      {getNotificationIcon(notification.type)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-medium text-sm">{notification.title}</h4>
                        {!notification.read && (
                          <span className="h-2 w-2 bg-primary rounded-full flex-shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {notification.message}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2">
                        {new Date(notification.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}