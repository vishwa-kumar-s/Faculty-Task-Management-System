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
import { Check, X, Eye, Edit, Sun, Moon, CalendarDays } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { format, subDays } from "date-fns";

interface HOD {
  id: string;
  full_name: string;
  attendance?: "present" | "absent" | null;
}

interface AttendanceRecord {
  id: string;
  date: string;
  hod_id: string;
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
  hod_id: string;
  hod_name: string;
  date: string;
  fn_status: string | null;
  an_status: string | null;
}

export default function AdminHODAttendance() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  const [hodList, setHodList] = useState<HOD[]>([]);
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
    fetchHODWithAttendance();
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

  const fetchHODWithAttendance = async () => {
    // Get HOD profile IDs from hod_details table
    const sb = supabase as any;
    let hodQuery = sb.from("hod_details").select("profile_id");
    if (departmentId) {
      hodQuery = hodQuery.eq("department_id", departmentId);
    }
    const { data: hodDetails } = await hodQuery;
    const hodProfileIds = (hodDetails || []).map((h: any) => h.profile_id);

    if (hodProfileIds.length === 0) {
      setHodList([]);
      return;
    }

    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", hodProfileIds)
      .order("full_name");

    if (!profileData) return;

    // Fetch attendance for selected date/session from hod_attendance table
    let attendanceData: any[] | null = null;
    try {
      const result = await (sb
        .from("hod_attendance")
        .select("hod_id, status, session")
        .eq("date", selectedDate)
        .eq("session", selectedSession)) as any;
      if (!result.error) attendanceData = result.data;
    } catch (e) {
      console.warn("hod_attendance table may not exist yet:", e);
    }

    const merged = profileData.map((p) => {
      const attendance = (attendanceData as { hod_id: string; status: string; session: string }[] | null)?.find((a) => a.hod_id === p.id);
      return {
        ...p,
        attendance: attendance?.status === "present" ? ("present" as const) : attendance?.status === "absent" ? ("absent" as const) : null,
      };
    });

    setHodList(merged);
  };

  const fetchAttendanceRecords = async () => {
    setViewLoading(true);
    const sb = supabase as any;

    let hodQuery = sb.from("hod_details").select("profile_id");
    if (departmentId) {
      hodQuery = hodQuery.eq("department_id", departmentId);
    }
    const { data: hodDetails } = await hodQuery;
    const hodIds = (hodDetails || []).map((h: any) => h.profile_id);

    if (hodIds.length === 0) {
      setAttendanceRecords([]);
      setViewLoading(false);
      return;
    }

    const tenDaysAgo = format(subDays(new Date(), 9), 'yyyy-MM-dd');
    const today = format(new Date(), 'yyyy-MM-dd');

    try {
      // Fetch attendance records without join
      const { data: rawRecords, error } = await (sb
        .from("hod_attendance")
        .select("id, date, hod_id, status, session")
        .in("hod_id", hodIds)
        .gte("date", tenDaysAgo)
        .lte("date", today)
        .order("date", { ascending: false })) as { data: any[] | null; error: any };

      if (error) {
        console.warn("Could not fetch hod_attendance records:", error.message);
        setViewLoading(false);
        return;
      }

      if (!rawRecords || rawRecords.length === 0) {
        setAttendanceRecords([]);
        setViewLoading(false);
        return;
      }

      // Fetch profiles separately for the HOD IDs
      const uniqueHodIds = [...new Set(rawRecords.map((r: any) => r.hod_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", uniqueHodIds);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p.full_name]));

      // Merge profiles into attendance records
      const mergedRecords: AttendanceRecord[] = rawRecords.map((r: any) => ({
        ...r,
        profiles: {
          full_name: profileMap.get(r.hod_id) || "Unknown",
        },
      }));

      setAttendanceRecords(mergedRecords);
    } catch (e) {
      console.warn("hod_attendance table may not exist yet:", e);
    }
    setViewLoading(false);
  };

  const handleToggle = (hodId: string, isPresent: boolean) => {
    setHodList((prev) =>
      prev.map((h) =>
        h.id === hodId
          ? { ...h, attendance: isPresent ? "present" : "absent" }
          : h
      )
    );
  };

  const handleMarkAll = (status: "present" | "absent") => {
    setHodList((prev) =>
      prev.map((h) => ({ ...h, attendance: status }))
    );
  };

  const handleSubmit = async () => {
    setLoading(true);
    const sb = supabase as any;
    try {
      const records = hodList
        .filter((h) => h.attendance !== null)
        .map((h) => ({
          hod_id: h.id,
          date: selectedDate,
          status: h.attendance!,
          session: selectedSession,
        }));

      const hodIds = hodList.map(h => h.id);
      const deleteResult = await sb
        .from("hod_attendance")
        .delete()
        .eq("date", selectedDate)
        .eq("session", selectedSession)
        .in("hod_id", hodIds);

      if (deleteResult.error) {
        toast({
          title: "Table Missing",
          description: "The hod_attendance table needs to be created in the database. Please contact an administrator.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      if (records.length > 0) {
        const { error } = await sb
          .from("hod_attendance")
          .insert(records);

        if (error) throw error;
      }

      toast({
        title: "Success",
        description: `${selectedSession} attendance saved successfully`,
      });
      fetchHODWithAttendance();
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

  const presentCount = hodList.filter((h) => h.attendance === "present").length;

  const unifiedAttendanceData = useMemo((): UnifiedAttendanceRow[] => {
    const dataMap = new Map<string, UnifiedAttendanceRow>();
    
    attendanceRecords.forEach(record => {
      const key = `${record.date}_${record.hod_id}`;
      if (!dataMap.has(key)) {
        dataMap.set(key, {
          hod_id: record.hod_id,
          hod_name: record.profiles?.full_name || 'Unknown',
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
      return a.hod_name.localeCompare(b.hod_name);
    });
  }, [attendanceRecords]);

  const filteredAttendanceData = useMemo(() => {
    if (!viewFilterDate) return unifiedAttendanceData;
    const filterDateStr = format(viewFilterDate, 'yyyy-MM-dd');
    return unifiedAttendanceData.filter(row => row.date === filterDateStr);
  }, [unifiedAttendanceData, viewFilterDate]);

  const uniqueHODMembers = useMemo(() => {
    const hodMap = new Map<string, string>();
    attendanceRecords.forEach(record => {
      if (!hodMap.has(record.hod_id)) {
        hodMap.set(record.hod_id, record.profiles?.full_name || 'Unknown');
      }
    });
    return Array.from(hodMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [attendanceRecords]);

  const past10Days = useMemo(() => {
    const days: string[] = [];
    for (let i = 0; i < 10; i++) {
      days.push(format(subDays(new Date(), i), 'yyyy-MM-dd'));
    }
    return days;
  }, []);

  const pivotedAttendanceData = useMemo(() => {
    const lookup = new Map<string, Map<string, { fn_status: string | null; an_status: string | null }>>();
    
    unifiedAttendanceData.forEach(row => {
      if (!lookup.has(row.date)) {
        lookup.set(row.date, new Map());
      }
      lookup.get(row.date)!.set(row.hod_id, {
        fn_status: row.fn_status,
        an_status: row.an_status,
      });
    });

    const datesToShow = viewFilterDate 
      ? past10Days.filter(d => d === format(viewFilterDate, 'yyyy-MM-dd'))
      : past10Days;

    return datesToShow.map(date => ({
      date,
      attendance: lookup.get(date) || new Map<string, { fn_status: string | null; an_status: string | null }>(),
    }));
  }, [unifiedAttendanceData, past10Days, viewFilterDate]);

  const attendanceStats = useMemo(() => {
    const totalRows = filteredAttendanceData.length;
    const fnPresent = filteredAttendanceData.filter(r => r.fn_status === "present").length;
    const anPresent = filteredAttendanceData.filter(r => r.an_status === "present").length;
    return { totalRows, fnPresent, anPresent };
  }, [filteredAttendanceData]);

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    attendanceRecords.forEach(record => dates.add(record.date));
    return dates;
  }, [attendanceRecords]);

  const calendarDateRange = useMemo(() => {
    const today = new Date();
    const tenDaysAgo = subDays(today, 9);
    return { from: tenDaysAgo, to: today };
  }, []);

  const pageTitle = currentDepartment 
    ? `HOD Attendance - ${currentDepartment.name}` 
    : "HOD Attendance";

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
                            Present: <span className="font-bold text-foreground">{presentCount}</span> / {hodList.length}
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
                        {hodList.length === 0 ? (
                          <p className="text-center text-muted-foreground py-8">No HOD members found in this department</p>
                        ) : (
                          hodList.map((h) => (
                            <div
                              key={h.id}
                              className="flex items-center justify-between p-3 border rounded hover:bg-muted/50"
                            >
                              <span className="font-medium">{h.full_name}</span>
                              <div className="flex items-center gap-3">
                                <Button
                                  variant={h.attendance === "present" ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => handleToggle(h.id, true)}
                                  className="min-w-20"
                                >
                                  <Check className="h-3 w-3 mr-1" />
                                  Present
                                </Button>
                                <Button
                                  variant={h.attendance === "absent" ? "destructive" : "outline"}
                                  size="sm"
                                  onClick={() => handleToggle(h.id, false)}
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

                    <Button onClick={handleSubmit} disabled={loading || hodList.length === 0} className="w-full">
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

                        <div className="border rounded-lg overflow-hidden">
                          <div className="max-h-[500px] overflow-auto">
                            <Table>
                              <TableHeader className="sticky top-0 bg-background z-10">
                                <TableRow>
                                  <TableHead rowSpan={2} className="min-w-[140px] border-r align-middle">Date</TableHead>
                                  {uniqueHODMembers.map((hod) => (
                                    <TableHead 
                                      key={hod.id} 
                                      colSpan={2} 
                                      className="text-center min-w-[120px] border-r last:border-r-0"
                                    >
                                      {hod.name}
                                    </TableHead>
                                  ))}
                                </TableRow>
                                <TableRow>
                                  {uniqueHODMembers.map((hod) => (
                                    <>
                                      <TableHead 
                                        key={`${hod.id}-fn`} 
                                        className="text-center min-w-[60px] text-xs bg-primary/5"
                                      >
                                        <div className="flex items-center justify-center gap-1">
                                          <Sun className="h-3 w-3" />
                                          FN
                                        </div>
                                      </TableHead>
                                      <TableHead 
                                        key={`${hod.id}-an`} 
                                        className="text-center min-w-[60px] text-xs border-r last:border-r-0 bg-secondary/30"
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
                                    <TableCell colSpan={uniqueHODMembers.length * 2 + 1} className="text-center py-8 text-muted-foreground">
                                      No attendance records for the selected date
                                    </TableCell>
                                  </TableRow>
                                ) : uniqueHODMembers.length === 0 ? (
                                  <TableRow>
                                    <TableCell colSpan={1} className="text-center py-8 text-muted-foreground">
                                      No HOD members found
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
                                      {uniqueHODMembers.map((hod) => {
                                        const attendance = row.attendance.get(hod.id);
                                        const fnStatus = attendance?.fn_status;
                                        const anStatus = attendance?.an_status;
                                        
                                        return (
                                          <>
                                            <TableCell 
                                              key={`${hod.id}-fn-${row.date}`}
                                              className={cn(
                                                "text-center font-semibold",
                                                fnStatus === "present" && "text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/10",
                                                fnStatus === "absent" && "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10",
                                                !fnStatus && "text-muted-foreground"
                                              )}
                                            >
                                              {fnStatus === "present" ? "P" : fnStatus === "absent" ? "A" : "-"}
                                            </TableCell>
                                            <TableCell 
                                              key={`${hod.id}-an-${row.date}`}
                                              className={cn(
                                                "text-center font-semibold border-r last:border-r-0",
                                                anStatus === "present" && "text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/10",
                                                anStatus === "absent" && "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10",
                                                !anStatus && "text-muted-foreground"
                                              )}
                                            >
                                              {anStatus === "present" ? "P" : anStatus === "absent" ? "A" : "-"}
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

                        {pivotedAttendanceData.length > 0 && uniqueHODMembers.length > 0 && (
                          <p className="text-sm text-muted-foreground text-center">
                            Showing {pivotedAttendanceData.length} day(s) for {uniqueHODMembers.length} HOD member(s) {viewFilterDate ? `for ${format(viewFilterDate, "PPP")}` : "from the last 10 days"}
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