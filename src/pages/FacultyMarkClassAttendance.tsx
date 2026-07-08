import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FacultyClassAttendanceCard } from "@/components/FacultyClassAttendanceCard";
import { Calendar, Clock } from "lucide-react";

interface TimetableClass {
  id: string;
  start_time: string;
  end_time: string;
  classroom: string;
  day_of_week: number;
  year_of_study?: number;
  section?: string;
  subjects: { name: string; code: string };
  departments: { name: string; code: string };
}

interface AttendanceRecord {
  id: string;
  timetable_id: string;
  status: string;
  marked_at: string;
}

const FacultyMarkClassAttendance = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  
  const [profile, setProfile] = useState<any>(null);
  const [todayClasses, setTodayClasses] = useState<TimetableClass[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const today = new Date();
  const todayDayOfWeek = today.getDay();
  const todayDate = today.toISOString().split('T')[0];

  useEffect(() => {
    checkAuthAndLoad();
  }, []);

  const checkAuthAndLoad = async () => {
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

    if (!profileData || profileData.role !== 'faculty') {
      navigate('/auth');
      return;
    }

    setProfile(profileData);
    await loadTodayClasses(session.user.id);
    await loadAttendanceRecords(session.user.id);
    setIsLoading(false);
  };

  const loadTodayClasses = async (userId: string) => {
    // Fetch ALL classes for today across all years/semesters/departments
    const { data, error } = await sb
      .from('timetable')
      .select(`
        *,
        subjects (name, code),
        departments (name, code)
      `)
      .eq('faculty_id', userId)
      .eq('day_of_week', todayDayOfWeek)
      .order('start_time', { ascending: true });

    if (error) {
      console.error('Error loading today classes:', error);
      toast({
        title: "Error",
        description: "Failed to load today's classes",
        variant: "destructive",
      });
    } else {
      setTodayClasses(data || []);
    }
  };

  const loadAttendanceRecords = async (userId: string) => {
    const { data, error } = await sb
      .from('faculty_class_attendance')
      .select('*')
      .eq('faculty_id', userId)
      .eq('date', todayDate);

    if (error) {
      console.error('Error loading attendance records:', error);
    } else {
      setAttendanceRecords(data || []);
    }
  };

  const handleMarkReached = async (timetableId: string) => {
    if (!profile) return;

    setMarkingId(timetableId);

    try {
      const { error } = await sb
        .from('faculty_class_attendance')
        .insert({
          faculty_id: profile.id,
          timetable_id: timetableId,
          date: todayDate,
          status: 'reached',
          marked_at: new Date().toISOString(),
        });

      if (error) {
        if (error.code === '23505') {
          toast({
            title: "Already Marked",
            description: "You have already marked attendance for this class.",
            variant: "destructive",
          });
        } else {
          throw error;
        }
      } else {
        toast({
          title: "Success",
          description: "Class attendance marked successfully!",
        });
        await loadAttendanceRecords(profile.id);
      }
    } catch (error: any) {
      console.error('Error marking attendance:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to mark attendance",
        variant: "destructive",
      });
    } finally {
      setMarkingId(null);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  if (!profile) return null;

  const getAttendanceForClass = (timetableId: string) => {
    return attendanceRecords.find(r => r.timetable_id === timetableId);
  };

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

          <main className="flex-1 overflow-auto">
            <div className="container mx-auto px-4 py-8">
              <div className="mb-8">
                <h2 className="text-3xl font-bold mb-2">Mark Class Attendance</h2>
                <p className="text-muted-foreground">
                  Mark your attendance when you reach each class. Button is active from class start time for 10 minutes.
                </p>
              </div>

              {/* Today's Info */}
              <Card className="mb-6">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Calendar className="h-5 w-5 text-primary" />
                    {days[todayDayOfWeek]}, {today.toLocaleDateString('en-US', { 
                      month: 'long', 
                      day: 'numeric', 
                      year: 'numeric' 
                    })}
                  </CardTitle>
                  <CardDescription>
                    {todayClasses.length} class{todayClasses.length !== 1 ? 'es' : ''} scheduled for today
                  </CardDescription>
                </CardHeader>
              </Card>

              {/* Classes List */}
              {isLoading ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground animate-spin" />
                    <p className="text-lg font-medium">Loading classes...</p>
                  </CardContent>
                </Card>
              ) : todayClasses.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <Calendar className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-lg font-medium mb-2">No classes today</p>
                    <p className="text-sm text-muted-foreground">
                      You don't have any classes scheduled for {days[todayDayOfWeek]}.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {todayClasses.map((classItem) => (
                    <FacultyClassAttendanceCard
                      key={classItem.id}
                      classItem={classItem}
                      attendanceRecord={getAttendanceForClass(classItem.id)}
                      onMarkReached={handleMarkReached}
                      isMarking={markingId === classItem.id}
                    />
                  ))}
                </div>
              )}

              {/* Legend */}
              <Card className="mt-6">
                <CardContent className="py-4">
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded bg-green-500/20 border border-green-500/50" />
                      <span>Marked as Reached</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded bg-red-500/20 border border-red-500/50" />
                      <span>Missed (not marked within 10 mins)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded bg-card border" />
                      <span>Pending / Upcoming</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default FacultyMarkClassAttendance;
