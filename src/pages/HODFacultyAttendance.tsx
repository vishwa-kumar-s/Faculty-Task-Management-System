import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Calendar as CalendarIcon, Check, X, Eye, Edit, Sun, Moon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { format, subDays } from "date-fns";

interface Faculty {
  id: string;
  full_name: string;
  attendance?: "present" | "absent" | null;
}

interface AttendanceRecord {
  id: string;
  date: string;
  faculty_id: string;
  status: string;
  session: "FN" | "AN";
  profiles: {
    full_name: string;
  };
}

interface Department {
  id: string;
  name: string;
}

interface UnifiedAttendanceRow {
  faculty_id: string;
  faculty_name: string;
  date: string;
  fn_status: string | null;
  an_status: string | null;
}

export default function HODFacultyAttendance() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedSession, setSelectedSession] = useState<"FN" | "AN">("FN");
  const [loading, setLoading] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewFilterDate, setViewFilterDate] = useState<Date | undefined>(undefined);

  useEffect(() => {
    checkAuth();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }

    const { data: hodDetails } = await sb
      .from("hod_details")
      .select("id, department_id, departments(id, name)")
      .eq("profile_id", session.user.id)
      .maybeSingle();

    if (!hodDetails) {
      const { data: adminRole } = await sb
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (adminRole) navigate("/admin");
      else navigate("/faculty");
      return;
    }

    const { data: profileData } = await sb
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .maybeSingle();

    if (!hodDetails.department_id) {
      toast({ title: "Department Not Assigned", variant: "destructive" });
      return;
    }

    setProfile(profileData);
    setDepartmentId(hodDetails.department_id);
    setCurrentDepartment(hodDetails.departments);
  };

  useEffect(() => {
    if (departmentId) {
      fetchFacultyWithAttendance();
    }
  }, [selectedDate, selectedSession, departmentId]);

  useEffect(() => {
    if (departmentId) {
      fetchAttendanceRecords();
    }
  }, [departmentId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const fetchFacultyWithAttendance = async () => {
    if (!departmentId) return;

    const { data: facultyData } = await sb
      .from("profiles")
      .select("id, full_name")
      .eq("role", "faculty")
      .eq("department_id", departmentId)
      .order("full_name");

    if (!facultyData) return;

    const { data: attendanceData } = await (sb
      .from("faculty_attendance" as any)
      .select("faculty_id, status, session")
      .eq("date", selectedDate)
      .eq("session", selectedSession)) as any;

    const merged = facultyData.map((f: any) => {
      const attendance = (attendanceData as { faculty_id: string; status: string; session: string }[] | null)?.find((a) => a.faculty_id === f.id);
      return {
        ...f,
        attendance: attendance?.status === "present" ? ("present" as const) : attendance?.status === "absent" ? ("absent" as const) : null,
      };
    });

    setFaculty(merged);
  };

  const fetchAttendanceRecords = async () => {
    if (!departmentId) return;
    setViewLoading(true);

    const { data: facultyData } = await sb
      .from("profiles")
      .select("id")
      .eq("role", "faculty")
      .eq("department_id", departmentId);

    const facultyIds = facultyData?.map((f: any) => f.id) || [];

    if (facultyIds.length === 0) {
      setAttendanceRecords([]);
      setViewLoading(false);
      return;
    }

    const tenDaysAgo = format(subDays(new Date(), 9), 'yyyy-MM-dd');
    const today = format(new Date(), 'yyyy-MM-dd');

    const { data, error } = await sb
      .from("faculty_attendance")
      .select(`
        id,
        date,
        faculty_id,
        status,
        session,
        profiles:faculty_id(full_name)
      `)
      .in("faculty_id", facultyIds)
      .gte("date", tenDaysAgo)
      .lte("date", today)
      .order("date", { ascending: false }) as { data: AttendanceRecord[] | null; error: any };

    if (!error && data) {
      setAttendanceRecords(data);
    }
    setViewLoading(false);
  };

  const handleToggle = (facultyId: string, isPresent: boolean) => {
    setFaculty((prev) =>
      prev.map((f) =>
        f.id === facultyId
          ? { ...f, attendance: isPresent ? "present" : "absent" }
          : f
      )
    );
  };

  const handleMarkAll = (status: "present" | "absent") => {
    setFaculty((prev) =>
      prev.map((f) => ({ ...f, attendance: status }))
    );
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const facultyIds = faculty.map(f => f.id);
      await (sb
        .from("faculty_attendance" as any)
        .delete()
        .eq("date", selectedDate)
        .eq("session", selectedSession)
        .in("faculty_id", facultyIds)) as any;

      const records = faculty
        .filter((f) => f.attendance !== null)
        .map((f) => ({
          faculty_id: f.id,
          date: selectedDate,
          status: f.attendance!,
          session: selectedSession,
        }));

      if (records.length > 0) {
        const { error } = await (sb
          .from("faculty_attendance" as any)
          .insert(records)) as any;

        if (error) throw error;
      }

      toast({
        title: "Success",
        description: `${selectedSession} attendance saved successfully`,
      });
      fetchFacultyWithAttendance();
      fetchAttendanceRecords();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save attendance",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const presentCount = faculty.filter((f) => f.attendance === "present").length;

  const unifiedAttendanceData = useMemo((): UnifiedAttendanceRow[] => {
    const dataMap = new Map<string, UnifiedAttendanceRow>();
    
    attendanceRecords.forEach(record => {
      const key = `${record.date}_${record.faculty_id}`;
      if (!dataMap.has(key)) {
        dataMap.set(key, {
          faculty_id: record.faculty_id,
          faculty_name: record.profiles?.full_name || 'Unknown',
          date: record.date,
          fn_status: null,
          an_status: null,
        });
      }
      
      const entry = dataMap.get(key)!;
      if (record.session === 'FN') {
        entry.fn_status = record.status;
      } else if (record.session === 'AN') {
        entry.an_status = record.status;
      }
    });
    
    return Array.from(dataMap.values()).sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      return a.faculty_name.localeCompare(b.faculty_name);
    });
  }, [attendanceRecords]);

  const filteredAttendanceData = useMemo(() => {
    if (!viewFilterDate) {
      return unifiedAttendanceData;
    }
    const filterDateStr = format(viewFilterDate, 'yyyy-MM-dd');
    return unifiedAttendanceData.filter(row => row.date === filterDateStr);
  }, [unifiedAttendanceData, viewFilterDate]);

  const calendarDateRange = useMemo(() => {
    const today = new Date();
    const tenDaysAgo = subDays(today, 9);
    return { from: tenDaysAgo, to: today };
  }, []);

  if (!profile) return null;

  const pageTitle = currentDepartment 
    ? `Faculty Attendance - ${currentDepartment.name}` 
    : "Faculty Attendance";

  const getStatusBadge = (status: string | null) => {
    if (status === null) {
      return <Badge variant="outline">Not Marked</Badge>;
    }
    return (
      <Badge variant={status === "present" ? "default" : "destructive"}>
        {status === "present" ? "Present" : "Absent"}
      </Badge>
    );
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <HODSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            showAvatar
            showBackButton
            onSignOut={handleSignOut}
            userName={profile.full_name}
            userRole="Head of Department"
            profilePhotoUrl={profile.profile_photo_url}
            onProfileClick={() => navigate('/hod/profile')}
          />
          <main className="flex-1 p-8 overflow-auto">
            <h1 className="text-3xl font-bold mb-6">{pageTitle}</h1>

            <Card className="max-w-5xl">
              <Tabs defaultValue="mark" className="w-full">
                <CardHeader>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="mark">
                      <Edit className="h-4 w-4 mr-2" />
                      Mark Attendance
                    </TabsTrigger>
                    <TabsTrigger value="view">
                      <Eye className="h-4 w-4 mr-2" />
                      View Attendance
                    </TabsTrigger>
                  </TabsList>
                </CardHeader>

                <CardContent>
                  <TabsContent value="mark" className="space-y-6 mt-0">
                    <div className="flex flex-col md:flex-row items-start md:items-end gap-4">
                      <div className="flex-1 w-full md:w-auto">
                        <Label htmlFor="date">Date</Label>
                        <Input
                          id="date"
                          type="date"
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                        />
                      </div>
                      <div className="flex-1 w-full md:w-auto">
                        <Label htmlFor="session">Session</Label>
                        <Select value={selectedSession} onValueChange={(value: "FN" | "AN") => setSelectedSession(value)}>
                          <SelectTrigger id="session">
                            <SelectValue placeholder="Select session" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="FN">
                              <div className="flex items-center gap-2">
                                <Sun className="h-4 w-4" />
                                <span>FN (Forenoon)</span>
                              </div>
                            </SelectItem>
                            <SelectItem value="AN">
                              <div className="flex items-center gap-2">
                                <Moon className="h-4 w-4" />
                                <span>AN (Afternoon)</span>
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleMarkAll("present")}>
                          <Check className="h-4 w-4 mr-1" />
                          All Present
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleMarkAll("absent")}>
                          <X className="h-4 w-4 mr-1" />
                          All Absent
                        </Button>
                      </div>
                    </div>

                    <div className="border rounded-lg p-4">
                      <div className="flex justify-between items-center mb-4">
                        <div className="flex items-center gap-4">
                          <p className="text-sm text-muted-foreground">
                            Present: <span className="font-bold text-foreground">{presentCount}</span> / {faculty.length}
                          </p>
                          <Badge variant={selectedSession === "FN" ? "default" : "secondary"}>
                            {selectedSession === "FN" ? (
                              <><Sun className="h-3 w-3 mr-1" /> Forenoon</>
                            ) : (
                              <><Moon className="h-3 w-3 mr-1" /> Afternoon</>
                            )}
                          </Badge>
                        </div>
                      </div>

                      <div className="space-y-2 max-h-96 overflow-y-auto">
                        {faculty.length === 0 ? (
                          <p className="text-center text-muted-foreground py-8">No faculty members found in this department</p>
                        ) : (
                          faculty.map((f) => (
                            <div
                              key={f.id}
                              className={cn(
                                "flex items-center justify-between p-3 rounded-lg border transition-colors",
                                f.attendance === "present" && "bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-900",
                                f.attendance === "absent" && "bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-900"
                              )}
                            >
                              <span className="font-medium">{f.full_name}</span>
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  checked={f.attendance === "present"}
                                  onCheckedChange={(checked) => handleToggle(f.id, !!checked)}
                                />
                                <span className="text-sm text-muted-foreground w-16">
                                  {f.attendance === "present" ? "Present" : f.attendance === "absent" ? "Absent" : "-"}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <Button onClick={handleSubmit} disabled={loading} className="w-full">
                      {loading ? "Saving..." : "Save Attendance"}
                    </Button>
                  </TabsContent>

                  <TabsContent value="view" className="space-y-6 mt-0">
                    <div className="flex items-center gap-4">
                      <div>
                        <Label>Filter by Date</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-[240px] justify-start text-left font-normal",
                                !viewFilterDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {viewFilterDate ? format(viewFilterDate, "PPP") : "All dates (last 10 days)"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={viewFilterDate}
                              onSelect={setViewFilterDate}
                              disabled={(date) =>
                                date > calendarDateRange.to || date < calendarDateRange.from
                              }
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      {viewFilterDate && (
                        <Button variant="ghost" size="sm" onClick={() => setViewFilterDate(undefined)}>
                          Clear filter
                        </Button>
                      )}
                    </div>

                    {viewLoading ? (
                      <div className="text-center py-8">Loading...</div>
                    ) : filteredAttendanceData.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No attendance records found
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Faculty</TableHead>
                            <TableHead>FN Status</TableHead>
                            <TableHead>AN Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredAttendanceData.map((row, idx) => (
                            <TableRow key={idx}>
                              <TableCell>{row.date}</TableCell>
                              <TableCell>{row.faculty_name}</TableCell>
                              <TableCell>{getStatusBadge(row.fn_status)}</TableCell>
                              <TableCell>{getStatusBadge(row.an_status)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
