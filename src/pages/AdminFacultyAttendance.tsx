import { useEffect, useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Calendar as CalendarIcon, Check, X, Eye, Edit, Sun, Moon, CalendarDays } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { format, subDays, startOfDay, isWithinInterval, parseISO } from "date-fns";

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

interface GroupedAttendanceByFaculty {
  faculty_id: string;
  faculty_name: string;
  fn_status: string | null;
  an_status: string | null;
}

interface UnifiedAttendanceRow {
  faculty_id: string;
  faculty_name: string;
  date: string;
  fn_status: string | null;
  an_status: string | null;
}

export default function AdminFacultyAttendance() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedSession, setSelectedSession] = useState<"FN" | "AN">("FN");
  const [loading, setLoading] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewFilterDate, setViewFilterDate] = useState<Date | undefined>(undefined);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .single();

      if (profile?.role !== "admin") {
        navigate("/faculty");
      }
    };

    checkAuth();
    if (departmentId) {
      fetchCurrentDepartment();
    }
  }, [navigate, departmentId]);

  useEffect(() => {
    fetchFacultyWithAttendance();
  }, [selectedDate, selectedSession, departmentId]);

  useEffect(() => {
    fetchAttendanceRecords();
  }, [departmentId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const fetchCurrentDepartment = async () => {
    if (!departmentId) return;
    const { data } = await supabase
      .from("departments")
      .select("id, name")
      .eq("id", departmentId)
      .single();
    setCurrentDepartment(data);
  };

  const fetchFacultyWithAttendance = async () => {
    let query = supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "faculty")
      .order("full_name");

    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    const { data: facultyData } = await query;

    if (!facultyData) return;

    // Use any to bypass TypeScript until the session column is added to the database
    const { data: attendanceData } = await (supabase
      .from("faculty_attendance" as any)
      .select("faculty_id, status, session")
      .eq("date", selectedDate)
      .eq("session", selectedSession)) as any;

    const merged = facultyData.map((f) => {
      const attendance = (attendanceData as { faculty_id: string; status: string; session: string }[] | null)?.find((a) => a.faculty_id === f.id);
      return {
        ...f,
        attendance: attendance?.status === "present" ? ("present" as const) : attendance?.status === "absent" ? ("absent" as const) : null,
      };
    });

    setFaculty(merged);
  };

  const fetchAttendanceRecords = async () => {
    setViewLoading(true);
    
    let facultyQuery = supabase
      .from("profiles")
      .select("id")
      .eq("role", "faculty");

    if (departmentId) {
      facultyQuery = facultyQuery.eq("department_id", departmentId);
    }

    const { data: facultyData } = await facultyQuery;
    const facultyIds = facultyData?.map(f => f.id) || [];

    if (facultyIds.length === 0) {
      setAttendanceRecords([]);
      setViewLoading(false);
      return;
    }

    // Fetch last 10 days of attendance
    const tenDaysAgo = format(subDays(new Date(), 9), 'yyyy-MM-dd');
    const today = format(new Date(), 'yyyy-MM-dd');

    const { data, error } = await supabase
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
      await (supabase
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
        const { error } = await (supabase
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

  // Create unified table data for last 10 days
  const unifiedAttendanceData = useMemo((): UnifiedAttendanceRow[] => {
    // Group by date and faculty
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
    
    // Convert to array and sort by date (descending) then faculty name
    return Array.from(dataMap.values()).sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      return a.faculty_name.localeCompare(b.faculty_name);
    });
  }, [attendanceRecords]);

  // Filter data based on selected date
  const filteredAttendanceData = useMemo(() => {
    if (!viewFilterDate) {
      return unifiedAttendanceData;
    }
    const filterDateStr = format(viewFilterDate, 'yyyy-MM-dd');
    return unifiedAttendanceData.filter(row => row.date === filterDateStr);
  }, [unifiedAttendanceData, viewFilterDate]);

  // Get unique faculty members for column headers
  const uniqueFacultyMembers = useMemo(() => {
    const facultyMap = new Map<string, string>();
    attendanceRecords.forEach(record => {
      if (!facultyMap.has(record.faculty_id)) {
        facultyMap.set(record.faculty_id, record.profiles?.full_name || 'Unknown');
      }
    });
    return Array.from(facultyMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [attendanceRecords]);

  // Generate past 10 days including today
  const past10Days = useMemo(() => {
    const days: string[] = [];
    for (let i = 0; i < 10; i++) {
      days.push(format(subDays(new Date(), i), 'yyyy-MM-dd'));
    }
    return days;
  }, []);

  // Create pivoted table data: rows are dates, columns are faculty
  const pivotedAttendanceData = useMemo(() => {
    // Build lookup: date -> faculty_id -> { fn_status, an_status }
    const lookup = new Map<string, Map<string, { fn_status: string | null; an_status: string | null }>>();
    
    unifiedAttendanceData.forEach(row => {
      if (!lookup.has(row.date)) {
        lookup.set(row.date, new Map());
      }
      lookup.get(row.date)!.set(row.faculty_id, {
        fn_status: row.fn_status,
        an_status: row.an_status,
      });
    });

    // Filter dates if viewFilterDate is set
    const datesToShow = viewFilterDate 
      ? past10Days.filter(d => d === format(viewFilterDate, 'yyyy-MM-dd'))
      : past10Days;

    return datesToShow.map(date => ({
      date,
      attendance: lookup.get(date) || new Map<string, { fn_status: string | null; an_status: string | null }>(),
    }));
  }, [unifiedAttendanceData, past10Days, viewFilterDate]);

  // Get display status for a cell
  const getDisplayStatus = (fnStatus: string | null, anStatus: string | null): string => {
    if (fnStatus === null && anStatus === null) return "-";
    if (fnStatus === "present" && anStatus === "present") return "P";
    if (fnStatus === "absent" && anStatus === "absent") return "A";
    // Mixed status: show FN/AN separately
    const fn = fnStatus === "present" ? "P" : fnStatus === "absent" ? "A" : "-";
    const an = anStatus === "present" ? "P" : anStatus === "absent" ? "A" : "-";
    return `${fn}/${an}`;
  };

  // Calculate stats
  const attendanceStats = useMemo(() => {
    const totalRows = filteredAttendanceData.length;
    const fnPresent = filteredAttendanceData.filter(r => r.fn_status === "present").length;
    const anPresent = filteredAttendanceData.filter(r => r.an_status === "present").length;
    return { totalRows, fnPresent, anPresent };
  }, [filteredAttendanceData]);

  // Get unique dates for highlighting in calendar
  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    attendanceRecords.forEach(record => dates.add(record.date));
    return dates;
  }, [attendanceRecords]);

  // Get min and max dates for calendar
  const calendarDateRange = useMemo(() => {
    const today = new Date();
    const tenDaysAgo = subDays(today, 9);
    return { from: tenDaysAgo, to: today };
  }, []);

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
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} />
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
                              className="flex items-center justify-between p-3 border rounded hover:bg-muted/50"
                            >
                              <span className="font-medium">{f.full_name}</span>
                              <div className="flex items-center gap-3">
                                <Button
                                  variant={f.attendance === "present" ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => handleToggle(f.id, true)}
                                  className="min-w-20"
                                >
                                  <Check className="h-3 w-3 mr-1" />
                                  Present
                                </Button>
                                <Button
                                  variant={f.attendance === "absent" ? "destructive" : "outline"}
                                  size="sm"
                                  onClick={() => handleToggle(f.id, false)}
                                  className="min-w-20"
                                >
                                  <X className="h-3 w-3 mr-1" />
                                  Absent
                                </Button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <Button onClick={handleSubmit} disabled={loading || faculty.length === 0} className="w-full">
                      {loading ? "Saving..." : `Submit ${selectedSession} Attendance`}
                    </Button>
                  </TabsContent>

                  <TabsContent value="view" className="mt-0">
                    {viewLoading ? (
                      <div className="p-12 text-center">
                        <p className="text-muted-foreground">Loading attendance records...</p>
                      </div>
                    ) : unifiedAttendanceData.length === 0 ? (
                      <div className="p-12 text-center">
                        <p className="text-lg font-medium mb-2">No attendance records found</p>
                        <p className="text-sm text-muted-foreground">Start by marking attendance in the "Mark Attendance" tab</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Filter and Stats Section */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-muted/30 rounded-lg">
                          <div className="flex items-center gap-4 flex-wrap">
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  className={cn(
                                    "w-[240px] justify-start text-left font-normal",
                                    !viewFilterDate && "text-muted-foreground"
                                  )}
                                >
                                  <CalendarDays className="mr-2 h-4 w-4" />
                                  {viewFilterDate ? format(viewFilterDate, "PPP") : "Filter by date"}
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
                                  className={cn("p-3 pointer-events-auto")}
                                  modifiers={{
                                    hasData: (date) => availableDates.has(format(date, 'yyyy-MM-dd'))
                                  }}
                                  modifiersClassNames={{
                                    hasData: "bg-primary/20 font-bold"
                                  }}
                                />
                              </PopoverContent>
                            </Popover>
                            {viewFilterDate && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setViewFilterDate(undefined)}
                              >
                                <X className="h-4 w-4 mr-1" />
                                Clear Filter
                              </Button>
                            )}
                          </div>
                          <div className="flex gap-2 flex-wrap">
                            <Badge variant="outline">
                              <CalendarDays className="h-3 w-3 mr-1" />
                              Last 10 Days
                            </Badge>
                            <Badge variant="default">
                              <Sun className="h-3 w-3 mr-1" />
                              FN Present: {attendanceStats.fnPresent}
                            </Badge>
                            <Badge variant="secondary">
                              <Moon className="h-3 w-3 mr-1" />
                              AN Present: {attendanceStats.anPresent}
                            </Badge>
                          </div>
                        </div>

                        {/* Pivoted Table: Dates as rows, Faculty with FN/AN sub-columns */}
                        <div className="border rounded-lg overflow-hidden">
                          <div className="max-h-[500px] overflow-auto">
                            <Table>
                              <TableHeader className="sticky top-0 bg-background z-10">
                                {/* Faculty names header row */}
                                <TableRow>
                                  <TableHead rowSpan={2} className="min-w-[140px] border-r align-middle">Date</TableHead>
                                  {uniqueFacultyMembers.map((faculty) => (
                                    <TableHead 
                                      key={faculty.id} 
                                      colSpan={2} 
                                      className="text-center min-w-[120px] border-r last:border-r-0"
                                    >
                                      {faculty.name}
                                    </TableHead>
                                  ))}
                                </TableRow>
                                {/* FN/AN sub-header row */}
                                <TableRow>
                                  {uniqueFacultyMembers.map((faculty) => (
                                    <>
                                      <TableHead 
                                        key={`${faculty.id}-fn`} 
                                        className="text-center min-w-[60px] text-xs bg-yellow-50 dark:bg-yellow-900/20"
                                      >
                                        <div className="flex items-center justify-center gap-1">
                                          <Sun className="h-3 w-3" />
                                          FN
                                        </div>
                                      </TableHead>
                                      <TableHead 
                                        key={`${faculty.id}-an`} 
                                        className="text-center min-w-[60px] text-xs border-r last:border-r-0 bg-blue-50 dark:bg-blue-900/20"
                                      >
                                        <div className="flex items-center justify-center gap-1">
                                          <Moon className="h-3 w-3" />
                                          AN
                                        </div>
                                      </TableHead>
                                    </>
                                  ))}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {pivotedAttendanceData.length === 0 ? (
                                  <TableRow>
                                    <TableCell colSpan={uniqueFacultyMembers.length * 2 + 1} className="text-center py-8 text-muted-foreground">
                                      No attendance records for the selected date
                                    </TableCell>
                                  </TableRow>
                                ) : uniqueFacultyMembers.length === 0 ? (
                                  <TableRow>
                                    <TableCell colSpan={1} className="text-center py-8 text-muted-foreground">
                                      No faculty members found
                                    </TableCell>
                                  </TableRow>
                                ) : (
                                  pivotedAttendanceData.map((row) => (
                                    <TableRow key={row.date}>
                                      <TableCell className="font-medium border-r">
                                        {new Date(row.date).toLocaleDateString('en-US', { 
                                          weekday: 'short',
                                          month: 'short', 
                                          day: 'numeric'
                                        })}
                                      </TableCell>
                                      {uniqueFacultyMembers.map((faculty) => {
                                        const attendance = row.attendance.get(faculty.id);
                                        const fnStatus = attendance?.fn_status;
                                        const anStatus = attendance?.an_status;
                                        
                                        const getFnDisplay = () => {
                                          if (fnStatus === "present") return "P";
                                          if (fnStatus === "absent") return "A";
                                          return "-";
                                        };
                                        
                                        const getAnDisplay = () => {
                                          if (anStatus === "present") return "P";
                                          if (anStatus === "absent") return "A";
                                          return "-";
                                        };
                                        
                                        return (
                                          <>
                                            <TableCell 
                                              key={`${faculty.id}-fn-${row.date}`}
                                              className={cn(
                                                "text-center font-semibold",
                                                fnStatus === "present" && "text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/10",
                                                fnStatus === "absent" && "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10",
                                                !fnStatus && "text-muted-foreground"
                                              )}
                                            >
                                              {getFnDisplay()}
                                            </TableCell>
                                            <TableCell 
                                              key={`${faculty.id}-an-${row.date}`}
                                              className={cn(
                                                "text-center font-semibold border-r last:border-r-0",
                                                anStatus === "present" && "text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/10",
                                                anStatus === "absent" && "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10",
                                                !anStatus && "text-muted-foreground"
                                              )}
                                            >
                                              {getAnDisplay()}
                                            </TableCell>
                                          </>
                                        );
                                      })}
                                    </TableRow>
                                  ))
                                )}
                              </TableBody>
                            </Table>
                          </div>
                        </div>

                        {pivotedAttendanceData.length > 0 && uniqueFacultyMembers.length > 0 && (
                          <p className="text-sm text-muted-foreground text-center">
                            Showing {pivotedAttendanceData.length} day(s) for {uniqueFacultyMembers.length} faculty member(s) {viewFilterDate ? `for ${format(viewFilterDate, "PPP")}` : "from the last 10 days"}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground text-center">
                          Legend: P = Present, A = Absent, - = Not marked. FN = Forenoon, AN = Afternoon
                        </p>
                      </div>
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
