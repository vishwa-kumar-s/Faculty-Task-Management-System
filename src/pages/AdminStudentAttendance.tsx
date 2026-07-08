import { useEffect, useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Check, X, CheckCircle, XCircle, Calendar as CalendarIcon, CalendarDays, Edit, Eye } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface Student {
  id: string;
  full_name: string;
  roll_number: string;
  year_of_study?: number;
  section?: string;
  department_id?: string;
}

interface Subject {
  id: string;
  name: string;
  code: string;
  department_id?: string;
}

// Period options for attendance
const PERIOD_OPTIONS = [
  { value: "1", label: "1st Period" },
  { value: "2", label: "2nd Period" },
  { value: "3", label: "3rd Period" },
  { value: "4", label: "4th Period" },
  { value: "5", label: "5th Period" },
  { value: "6", label: "6th Period" },
  { value: "7", label: "7th Period" },
  { value: "8", label: "8th Period" },
];

interface Department {
  id: string;
  name: string;
}

interface AttendanceRecord {
  id: string;
  date: string;
  student_id: string;
  subject_id: string | null;
  period_number: number | null;
  status: string;
  students: {
    full_name: string;
    roll_number: string;
    year_of_study?: number;
    section?: string;
  };
  subjects: {
    name: string;
    code: string;
  };
}

interface TimetableSubject {
  id: string;
  name: string;
  code: string;
  abbreviation?: string;
}

export default function AdminStudentAttendance() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [viewLoading, setViewLoading] = useState(false);
  
  // View attendance state
  const [viewYear, setViewYear] = useState<string>("");
  const [viewSection, setViewSection] = useState<string>("all");
  const [viewFilterDate, setViewFilterDate] = useState<Date | undefined>(undefined);
  const [timetableSubjects, setTimetableSubjects] = useState<TimetableSubject[]>([]);

  // Get unique sections from students
  const uniqueSections = [...new Set(students.map(s => s.section).filter(Boolean))] as string[];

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
    fetchDepartment();
    fetchStudents();
    fetchSubjects();
    fetchAttendanceRecords();
  }, [navigate, departmentId]);

  const fetchDepartment = async () => {
    if (!departmentId) return;
    const { data } = await supabase
      .from('departments')
      .select('id, name')
      .eq('id', departmentId)
      .maybeSingle();
    setCurrentDepartment(data);
  };

  const fetchStudents = async () => {
    let query = supabase
      .from("students")
      .select("id, full_name, roll_number, year_of_study, section, department_id")
      .order("roll_number");
    
    // Filter by department if departmentId is provided
    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }
    
    const { data } = await query;
    setStudents(data || []);
  };

  const fetchSubjects = async () => {
    let query = supabase
      .from("subjects")
      .select("id, name, code, department_id")
      .order("code");
    
    // Filter by department if departmentId is provided
    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }
    
    const { data } = await query;
    setSubjects(data || []);
  };

  const fetchAttendanceRecords = async (dateFilter?: Date) => {
    setViewLoading(true);
    
    try {
      // Build the query without joining on students/subjects to avoid permission issues
      let query = supabase
        .from("student_attendance")
        .select(`
          id,
          date,
          student_id,
          subject_id,
          period_number,
          status
        `)
        .order("date", { ascending: false });
      
      // Filter by specific date if provided
      if (dateFilter) {
        const dateStr = format(dateFilter, 'yyyy-MM-dd');
        query = query.eq("date", dateStr);
      }

      const { data, error } = await query;

      if (!error && data) {
        // Map the data to match the expected interface
        const mappedRecords: AttendanceRecord[] = data.map(record => ({
          id: record.id,
          date: record.date,
          student_id: record.student_id,
          subject_id: record.subject_id,
          period_number: record.period_number,
          status: record.status,
          students: { full_name: '', roll_number: '', year_of_study: undefined, section: undefined },
          subjects: { name: '', code: '' }
        }));
        setAttendanceRecords(mappedRecords);
      } else if (error) {
        console.error("Error fetching attendance records:", error);
        setAttendanceRecords([]);
      }
    } catch (err) {
      console.error("Error fetching attendance records:", err);
      setAttendanceRecords([]);
    }
    setViewLoading(false);
  };

  // Refetch attendance when viewFilterDate changes
  useEffect(() => {
    if (viewFilterDate) {
      fetchAttendanceRecords(viewFilterDate);
    }
  }, [viewFilterDate, departmentId]);

  const fetchTimetableSubjects = async (year: string, section: string) => {
    if (!departmentId || !year) {
      setTimetableSubjects([]);
      return;
    }
    
    let query = supabase
      .from("timetable")
      .select(`
        subject_id,
        subjects(id, name, code, abbreviation)
      `)
      .eq("department_id", departmentId)
      .eq("year_of_study", parseInt(year));
    
    // Filter by section if not "all"
    if (section && section !== "all") {
      query = query.eq("section", section);
    }
    
    const { data } = await query;
    
    if (data) {
      // Get unique subjects from timetable
      const uniqueSubjects = new Map<string, TimetableSubject>();
      data.forEach((item: any) => {
        if (item.subjects && !uniqueSubjects.has(item.subjects.id)) {
          uniqueSubjects.set(item.subjects.id, item.subjects);
        }
      });
      setTimetableSubjects(Array.from(uniqueSubjects.values()));
    }
  };

  // Fetch timetable subjects when viewYear or viewSection changes
  useEffect(() => {
    if (viewYear) {
      fetchTimetableSubjects(viewYear, viewSection);
    }
  }, [viewYear, viewSection, departmentId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleToggleAttendance = (studentId: string, present: boolean) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: present,
    }));
  };

  const handleMarkAll = (present: boolean) => {
    const newMap: Record<string, boolean> = { ...attendanceMap };
    // Only mark attendance for filtered students (matching year and section filters)
    filteredStudents.forEach((student) => {
      newMap[student.id] = present;
    });
    setAttendanceMap(newMap);
  };

  const handleSubmit = async () => {
    if (!selectedPeriod) {
      toast({
        title: "Error",
        description: "Please select a period",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    const { data: { session } } = await supabase.auth.getSession();

    const records = Object.entries(attendanceMap).map(([studentId, present]) => ({
      student_id: studentId,
      period_number: parseInt(selectedPeriod),
      date: selectedDate,
      status: present ? "present" : "absent",
      marked_by: session?.user.id,
    }));

    await supabase
      .from("student_attendance")
      .delete()
      .match({ date: selectedDate, period_number: parseInt(selectedPeriod) });

    const { error: insertError } = await supabase
      .from("student_attendance")
      .insert(records);

    if (insertError) {
      toast({
        title: "Error",
        description: "Failed to submit attendance",
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    toast({
      title: "Success",
      description: `Attendance marked for ${records.length} students`,
    });

    setAttendanceMap({});
    fetchAttendanceRecords();
    setLoading(false);
  };

  const presentCount = Object.values(attendanceMap).filter(Boolean).length;

  // Filter students by year and section
  const filteredStudents = students.filter(s => {
    const matchesYear = selectedYear === "all" || s.year_of_study?.toString() === selectedYear;
    const matchesSection = selectedSection === "all" || s.section === selectedSection;
    return matchesYear && matchesSection;
  });

  // Get unique sections for view filter
  const viewUniqueSections = useMemo(() => {
    const sectionsForYear = students
      .filter(s => s.year_of_study?.toString() === viewYear)
      .map(s => s.section)
      .filter(Boolean) as string[];
    return [...new Set(sectionsForYear)];
  }, [students, viewYear]);


  // Build unified attendance data for view - show ALL students for the selected date with period-based attendance
  const unifiedAttendanceData = useMemo(() => {
    if (!viewYear || !viewFilterDate) return [];
    
    const filterDateStr = format(viewFilterDate, 'yyyy-MM-dd');
    
    // Filter students by year and optionally section
    const filteredViewStudents = students.filter(s => {
      const matchesYear = s.year_of_study?.toString() === viewYear;
      const matchesSection = viewSection === "all" || s.section === viewSection;
      return matchesYear && matchesSection;
    });

    // Filter records by the selected date
    const filteredRecords = attendanceRecords.filter(r => r.date === filterDateStr);

    // Build a map of attendance by student_id -> period_number -> status
    const attendanceByPeriod = new Map<string, Map<number, string>>();
    filteredRecords.forEach(record => {
      if (!attendanceByPeriod.has(record.student_id)) {
        attendanceByPeriod.set(record.student_id, new Map());
      }
      if (record.period_number) {
        attendanceByPeriod.get(record.student_id)!.set(record.period_number, record.status);
      }
    });

    // Create rows for ALL students in the filtered list
    return filteredViewStudents
      .map(student => ({
        student,
        date: filterDateStr,
        periodAttendance: attendanceByPeriod.get(student.id) || new Map<number, string>()
      }))
      .sort((a, b) => (a.student.roll_number || '').localeCompare(b.student.roll_number || ''));
  }, [students, attendanceRecords, viewYear, viewSection, viewFilterDate]);

  // Calculate attendance stats for view
  const attendanceStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    unifiedAttendanceData.forEach(row => {
      row.periodAttendance.forEach(status => {
        if (status === "present") present++;
        else if (status === "absent") absent++;
      });
    });
    return { present, absent, total: present + absent };
  }, [unifiedAttendanceData]);

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} />
          <main className="flex-1 p-8 overflow-auto">
            <div className="mb-6">
              <h1 className="text-3xl font-bold">Student Attendance</h1>
              {currentDepartment && (
                <p className="text-muted-foreground mt-1">
                  Managing attendance for {currentDepartment.name} department
                </p>
              )}
            </div>
            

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
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <Label htmlFor="date">Date</Label>
                        <Input
                          id="date"
                          type="date"
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label htmlFor="period">Period <span className="text-destructive">*</span></Label>
                        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select period" />
                          </SelectTrigger>
                          <SelectContent>
                            {PERIOD_OPTIONS.map((period) => (
                              <SelectItem key={period.value} value={period.value}>
                                {period.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="year">Year</Label>
                        <Select value={selectedYear} onValueChange={setSelectedYear}>
                          <SelectTrigger>
                            <SelectValue placeholder="Year" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Years</SelectItem>
                            <SelectItem value="1">1st Year</SelectItem>
                            <SelectItem value="2">2nd Year</SelectItem>
                            <SelectItem value="3">3rd Year</SelectItem>
                            <SelectItem value="4">4th Year</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="section">Section (Optional)</Label>
                        <Select value={selectedSection} onValueChange={setSelectedSection}>
                          <SelectTrigger>
                            <SelectValue placeholder="Section" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Sections</SelectItem>
                            {uniqueSections.map(section => (
                              <SelectItem key={section} value={section}>{section}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pb-4 border-b">
                      <div className="text-sm text-muted-foreground">
                        {presentCount}/{filteredStudents.length} Present ({filteredStudents.length > 0 ? ((presentCount / filteredStudents.length) * 100).toFixed(0) : 0}%)
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleMarkAll(true)}>
                          <Check className="h-4 w-4 mr-1" />
                          All Present
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleMarkAll(false)}>
                          <X className="h-4 w-4 mr-1" />
                          All Absent
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1 max-h-[50vh] overflow-auto border rounded-lg p-4">
                      {filteredStudents.map((student) => (
                        <div
                          key={student.id}
                          className="flex items-center justify-between p-3 border rounded hover:bg-muted/50"
                        >
                          <div className="flex items-center gap-4">
                            <p className="text-sm font-medium w-24">{student.roll_number}</p>
                            <p className="text-sm">{student.full_name}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <Button
                              variant={attendanceMap[student.id] === true ? "default" : "outline"}
                              size="sm"
                              onClick={() => handleToggleAttendance(student.id, true)}
                              className="min-w-20"
                            >
                              <Check className="h-3 w-3 mr-1" />
                              Present
                            </Button>
                            <Button
                              variant={attendanceMap[student.id] === false ? "destructive" : "outline"}
                              size="sm"
                              onClick={() => handleToggleAttendance(student.id, false)}
                              className="min-w-20"
                            >
                              <X className="h-3 w-3 mr-1" />
                              Absent
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <Button onClick={handleSubmit} disabled={loading} className="w-full">
                      {loading ? "Saving..." : "Submit Attendance"}
                    </Button>
                  </TabsContent>

                  <TabsContent value="view" className="mt-0 space-y-4">
                    {/* Filters */}
                    <div className="flex flex-wrap items-end gap-4 pb-4 border-b">
                      <div className="min-w-[140px]">
                        <Label className="text-xs text-muted-foreground">Year (Required)</Label>
                        <Select value={viewYear} onValueChange={setViewYear}>
                          <SelectTrigger className="mt-1">
                            <SelectValue placeholder="Select Year" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">1st Year</SelectItem>
                            <SelectItem value="2">2nd Year</SelectItem>
                            <SelectItem value="3">3rd Year</SelectItem>
                            <SelectItem value="4">4th Year</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="min-w-[140px]">
                        <Label className="text-xs text-muted-foreground">Section (Optional)</Label>
                        <Select value={viewSection} onValueChange={setViewSection}>
                          <SelectTrigger className="mt-1">
                            <SelectValue placeholder="All Sections" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Sections</SelectItem>
                            {viewUniqueSections.map(section => (
                              <SelectItem key={section} value={section}>{section}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Date (Required)</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-[200px] justify-start text-left font-normal mt-1",
                                !viewFilterDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {viewFilterDate ? format(viewFilterDate, "PPP") : "Select date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0 bg-background" align="start">
                            <CalendarComponent
                              mode="single"
                              selected={viewFilterDate}
                              onSelect={setViewFilterDate}
                              initialFocus
                              className="pointer-events-auto"
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      {viewYear && (
                        <div className="flex items-center gap-2 ml-auto">
                          <Badge variant="default" className="flex items-center gap-1">
                            <CheckCircle className="h-3 w-3" />
                            {attendanceStats.present} Present
                          </Badge>
                          <Badge variant="destructive" className="flex items-center gap-1">
                            <XCircle className="h-3 w-3" />
                            {attendanceStats.absent} Absent
                          </Badge>
                        </div>
                      )}
                    </div>

                    {/* Table content */}
                    {!viewYear ? (
                      <div className="p-12 text-center">
                        <CalendarDays className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                        <p className="text-lg font-medium mb-2">Select a Year to View Attendance</p>
                        <p className="text-sm text-muted-foreground">Choose a year from the dropdown above to see student attendance records</p>
                      </div>
                    ) : !viewFilterDate ? (
                      <div className="p-12 text-center">
                        <CalendarIcon className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                        <p className="text-lg font-medium mb-2">Select a Date to View Attendance</p>
                        <p className="text-sm text-muted-foreground">Choose a date from the calendar above to see attendance for that day</p>
                      </div>
                    ) : viewLoading ? (
                      <div className="p-12 text-center">
                        <p className="text-muted-foreground">Loading attendance records...</p>
                      </div>
                    ) : unifiedAttendanceData.length === 0 ? (
                      <div className="p-12 text-center">
                        <p className="text-lg font-medium mb-2">No students found</p>
                        <p className="text-sm text-muted-foreground">
                          No students found for the selected year/section
                        </p>
                      </div>
                    ) : (
                      <div className="border rounded-lg overflow-hidden">
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="bg-muted/50">
                                <TableHead className="font-semibold sticky left-0 bg-muted/50 z-10">Register No.</TableHead>
                                <TableHead className="font-semibold">Name</TableHead>
                                {[1, 2, 3, 4, 5, 6, 7, 8].map(period => (
                                  <TableHead key={period} className="text-center font-semibold min-w-[80px]">
                                    Period {period}
                                  </TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {unifiedAttendanceData.map((row, idx) => (
                                <TableRow key={`${row.student.id}_${row.date}_${idx}`}>
                                  <TableCell className="font-medium sticky left-0 bg-background z-10">
                                    {row.student.roll_number}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap">
                                    {row.student.full_name}
                                  </TableCell>
                                  {[1, 2, 3, 4, 5, 6, 7, 8].map(period => {
                                    const status = row.periodAttendance.get(period);
                                    return (
                                      <TableCell key={period} className="text-center">
                                        {status ? (
                                          <Badge 
                                            variant={status === "present" ? "default" : "destructive"}
                                            className="text-xs"
                                          >
                                            {status === "present" ? "P" : "A"}
                                          </Badge>
                                        ) : (
                                          <span className="text-muted-foreground text-xs">-</span>
                                        )}
                                      </TableCell>
                                    );
                                  })}
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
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
