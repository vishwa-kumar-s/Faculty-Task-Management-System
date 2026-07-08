import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useFacultyNotifications } from "@/hooks/useFacultyNotifications";
import { TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { FacultyWeeklyScheduleTable } from "@/components/FacultyWeeklyScheduleTable";
const FacultyDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [timetable, setTimetable] = useState<any[]>([]);
  const [taskStats, setTaskStats] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    todayClasses: 0,
  });
  
  // Enable faculty notifications for tasks and classes
  useFacultyNotifications(profile?.id);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      const { data: profileData } = await sb
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();
      if (!profileData) {
        navigate('/auth');
        return;
      }

      if (profileData.role !== 'faculty') {
        navigate('/admin');
        return;
      }

      setProfile(profileData);
      loadTimetable(session.user.id);
      loadTaskStats(session.user.id);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate('/auth');
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const loadTimetable = async (userId: string) => {
    // Load ALL faculty classes across all years, sections, and departments
    const { data, error } = await sb
      .from('timetable')
      .select(`
        *,
        subjects (name, code),
        departments (name, code)
      `)
      .eq('faculty_id', userId)
      .order('day_of_week', { ascending: true })
      .order('start_time', { ascending: true });

    if (error) {
      toast({
        title: "Error",
        description: "Failed to load timetable",
        variant: "destructive",
      });
    } else {
      setTimetable(data || []);
      // Today's classes count (day_of_week: 1=Mon, 2=Tue, etc., 0=Sun)
      const today = new Date().getDay(); // 0=Sun, 1=Mon, etc.
      const todayClasses = (data || []).filter((c: any) => c.day_of_week === today).length;
      setStats((prev) => ({ ...prev, todayClasses }));
    }
  };

  const loadTaskStats = async (userId: string) => {
    const { data: tasks } = await sb
      .from('tasks')
      .select('status')
      .eq('faculty_id', userId);

    const total = tasks?.length || 0;
    const completed = tasks?.filter((t: any) => t.status === 'completed').length || 0;
    const pending = tasks?.filter((t: any) => t.status === 'pending').length || 0;

    setStats((prev) => ({
      ...prev,
      totalTasks: total,
      completedTasks: completed,
      pendingTasks: pending,
    }));

    const taskCounts = (tasks || []).reduce((acc: any, task: any) => {
      acc[task.status] = (acc[task.status] || 0) + 1;
      return acc;
    }, {});

    setTaskStats([
      { name: 'Pending', value: taskCounts.pending || 0, fill: 'hsl(var(--chart-1))' },
      { name: 'In Progress', value: taskCounts.in_progress || 0, fill: 'hsl(var(--chart-2))' },
      { name: 'Completed', value: taskCounts.completed || 0, fill: 'hsl(var(--chart-3))' },
    ]);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
    toast({
      title: "Signed out",
      description: "You have been signed out successfully.",
    });
  };


  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <FacultySidebar />
        
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            userName={profile.full_name}
            userRole="Faculty Member"
            profilePhotoUrl={profile.profile_photo_url}
            onSignOut={handleSignOut}
            onProfileClick={() => navigate('/faculty/profile')}
          />

          {/* Main Content */}
          <main className="flex-1 overflow-auto">
            <div className="container mx-auto px-4 py-8">
              <div className="mb-8">
                <h2 className="text-3xl font-bold mb-2">Welcome, {profile.full_name.split(' ')[0]}!</h2>
                <p className="text-muted-foreground">Your weekly schedule and task overview</p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Today's Classes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.todayClasses}</div>
                    <p className="text-xs text-muted-foreground mt-1">Scheduled today</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Total Tasks</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalTasks}</div>
                    <p className="text-xs text-muted-foreground mt-1">Assigned to you</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Pending Tasks</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.pendingTasks}</div>
                    <p className="text-xs text-muted-foreground mt-1">Need attention</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Completed</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.completedTasks}</div>
                    <p className="text-xs text-muted-foreground mt-1">Tasks finished</p>
                  </CardContent>
                </Card>
              </div>

              {/* Task Analytics */}
              {taskStats.length > 0 && (
                <Card className="mb-8">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Your Task Overview
                    </CardTitle>
                    <CardDescription>Distribution of your assigned tasks</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer
                      config={{
                        value: { label: "Tasks", color: "hsl(var(--chart-1))" },
                      }}
                      className="h-[200px]"
                    >
                      <BarChart data={taskStats}>
                        <XAxis dataKey="name" />
                        <YAxis />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="value" radius={8} />
                      </BarChart>
                    </ChartContainer>
                  </CardContent>
                </Card>
              )}

              {/* Weekly Schedule Table */}
              <div className="space-y-4">
                <h3 className="text-2xl font-bold">Your Weekly Schedule</h3>
                <FacultyWeeklyScheduleTable 
                  timetable={timetable} 
                  facultyDepartmentId={profile?.department_id}
                />
              </div>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default FacultyDashboard;
