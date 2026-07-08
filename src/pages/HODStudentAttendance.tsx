import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Check, X, Edit, Eye } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

interface Student {
  id: string;
  full_name: string;
  roll_number: string;
  year_of_study?: number;
  section?: string;
}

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

export default function HODStudentAttendance() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);

  const uniqueSections = [...new Set(students.map(s => s.section).filter(Boolean))] as string[];

  useEffect(() => {
    checkAuth();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { navigate("/auth"); return; }

    const { data: hodDetails } = await sb
      .from("hod_details")
      .select("id, department_id")
      .eq("profile_id", session.user.id)
      .maybeSingle();

    if (!hodDetails) { navigate("/faculty"); return; }

    const { data: profileData } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    setProfile(profileData);
    setDepartmentId(hodDetails.department_id);
    fetchStudents(hodDetails.department_id);
  };

  const fetchStudents = async (deptId: string) => {
    const { data } = await sb.from("students").select("id, full_name, roll_number, year_of_study, section").eq("department_id", deptId).order("roll_number");
    setStudents(data || []);
  };

  const handleSignOut = async () => { await supabase.auth.signOut(); navigate('/'); };

  const handleToggleAttendance = (studentId: string, present: boolean) => {
    setAttendanceMap((prev) => ({ ...prev, [studentId]: present }));
  };

  const handleMarkAll = (present: boolean) => {
    const newMap: Record<string, boolean> = { ...attendanceMap };
    filteredStudents.forEach((student) => { newMap[student.id] = present; });
    setAttendanceMap(newMap);
  };

  const handleSubmit = async () => {
    if (!selectedPeriod) {
      toast({ title: "Error", description: "Please select a period", variant: "destructive" });
      return;
    }
    const markedStudentIds = Object.keys(attendanceMap);
    if (markedStudentIds.length === 0) {
      toast({ title: "Error", description: "Please mark attendance for at least one student", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) {
        toast({ title: "Error", description: "Authentication required. Please sign in again.", variant: "destructive" });
        setLoading(false);
        return;
      }

      const records = markedStudentIds.map((studentId) => ({
        student_id: studentId,
        period_number: parseInt(selectedPeriod),
        date: selectedDate,
        status: attendanceMap[studentId] ? "present" : "absent",
        marked_by: session.user.id,
      }));

      // Delete existing records for the specific students being updated
      const { error: deleteError } = await sb.from("student_attendance").delete()
        .eq("date", selectedDate)
        .eq("period_number", parseInt(selectedPeriod))
        .in("student_id", markedStudentIds);

      if (deleteError) {
        console.error("Delete error:", deleteError);
        toast({ title: "Error", description: "Failed to update attendance records: " + (deleteError.message || "Unknown error"), variant: "destructive" });
        setLoading(false);
        return;
      }

      const { error: insertError } = await sb.from("student_attendance").insert(records);

      if (insertError) {
        console.error("Insert error:", insertError);
        toast({ title: "Error", description: "Failed to submit attendance: " + (insertError.message || "Unknown error"), variant: "destructive" });
      } else {
        toast({ title: "Success", description: `Attendance marked for ${records.length} students` });
        setAttendanceMap({});
      }
    } catch (err) {
      console.error("Attendance error:", err);
      toast({ title: "Error", description: "An unexpected error occurred", variant: "destructive" });
    }
    setLoading(false);
  };

  const filteredStudents = students.filter(s => {
    const matchesYear = selectedYear === "all" || s.year_of_study?.toString() === selectedYear;
    const matchesSection = selectedSection === "all" || s.section === selectedSection;
    return matchesYear && matchesSection;
  });

  const presentCount = Object.values(attendanceMap).filter(Boolean).length;

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <HODSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar showBackButton onSignOut={handleSignOut} userName={profile.full_name} userRole="Head of Department" profilePhotoUrl={profile.profile_photo_url} onProfileClick={() => navigate('/hod/profile')} />
          <main className="flex-1 p-8 overflow-auto">
            <h1 className="text-3xl font-bold mb-6">Student Attendance</h1>
            <Card className="max-w-5xl">
              <CardContent className="pt-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div><Label>Date</Label><Input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} /></div>
                  <div><Label>Period *</Label><Select value={selectedPeriod} onValueChange={setSelectedPeriod}><SelectTrigger><SelectValue placeholder="Select period" /></SelectTrigger><SelectContent>{PERIOD_OPTIONS.map((p) => (<SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>))}</SelectContent></Select></div>
                  <div><Label>Year</Label><Select value={selectedYear} onValueChange={setSelectedYear}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="1">1st</SelectItem><SelectItem value="2">2nd</SelectItem><SelectItem value="3">3rd</SelectItem><SelectItem value="4">4th</SelectItem></SelectContent></Select></div>
                  <div><Label>Section</Label><Select value={selectedSection} onValueChange={setSelectedSection}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem>{uniqueSections.map(s => (<SelectItem key={s} value={s}>{s}</SelectItem>))}</SelectContent></Select></div>
                </div>
                <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => handleMarkAll(true)}><Check className="h-4 w-4 mr-1" />All Present</Button><Button variant="outline" size="sm" onClick={() => handleMarkAll(false)}><X className="h-4 w-4 mr-1" />All Absent</Button></div>
                <p className="text-sm">Present: <strong>{presentCount}</strong> / {filteredStudents.length}</p>
                <Table><TableHeader><TableRow><TableHead>Roll</TableHead><TableHead>Name</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                  <TableBody>{filteredStudents.map((s) => (<TableRow key={s.id}><TableCell>{s.roll_number}</TableCell><TableCell>{s.full_name}</TableCell><TableCell><Button variant={attendanceMap[s.id] ? "default" : "outline"} size="sm" onClick={() => handleToggleAttendance(s.id, !attendanceMap[s.id])}>{attendanceMap[s.id] ? "Present" : "Mark"}</Button></TableCell></TableRow>))}</TableBody>
                </Table>
                <Button onClick={handleSubmit} disabled={loading} className="w-full">{loading ? "Saving..." : "Save Attendance"}</Button>
              </CardContent>
            </Card>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
