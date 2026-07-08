import { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Save, Pencil, Plus, Trash2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface TimetableEntry {
  id?: string;
  day_of_week: number;
  period: number;
  subject_id: string | null;
  subject_code?: string;
  subject_name?: string;
}

interface Subject {
  id: string;
  name: string;
  code: string;
  abbreviation: string | null;
  credits: number | null;
  department_id: string | null;
}

interface Faculty {
  id: string;
  full_name: string;
  department_id: string | null;
  departments?: { code: string } | null;
}

interface FacultyAllocation {
  id?: string;
  subject_id: string;
  faculty_id: string;
  periods: number;
  subject?: Subject;
  faculty?: Faculty;
}

interface Department {
  id: string;
  name: string;
  code: string;
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
const PERIODS = [
  { num: 1, time: "8.30-9.30" },
  { num: 2, time: "9.30-10.25" },
  { num: 3, time: "10.35-11.30" },
  { num: 4, time: "11.30-12.25" },
  { num: 5, time: "1.15-2.10" },
  { num: 6, time: "2.10-3.05" },
  { num: 7, time: "3.05-4.00" },
];
const YEARS = [1, 2, 3, 4];

const SEMESTERS: Record<number, number[]> = {
  1: [1, 2],
  2: [3, 4],
  3: [5, 6],
  4: [7, 8],
};

export default function AdminTimetableManagement() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  
  const [department, setDepartment] = useState<Department | null>(null);
  const [selectedYear, setSelectedYear] = useState("1");
  const [selectedSemester, setSelectedSemester] = useState("1");
  const [selectedStudentSection, setSelectedStudentSection] = useState("none");
  const [availableSections, setAvailableSections] = useState<string[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [timetableData, setTimetableData] = useState<TimetableEntry[][]>(
    Array(6).fill(null).map(() => Array(7).fill({ subject_id: null }))
  );
  const [facultyAllocations, setFacultyAllocations] = useState<FacultyAllocation[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingTimetable, setSavingTimetable] = useState(false);
  const [savingAllocations, setSavingAllocations] = useState(false);
  
  // Dialog states
  const [cellDialogOpen, setCellDialogOpen] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ day: number; period: number } | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  
  // Faculty allocation dialog
  const [allocationDialogOpen, setAllocationDialogOpen] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState<FacultyAllocation | null>(null);
  const [allocationSubjectId, setAllocationSubjectId] = useState("");
  const [allocationFacultyId, setAllocationFacultyId] = useState("");
  const [allocationPeriods, setAllocationPeriods] = useState("4");
  
  const [showOtherFacultyDropdown, setShowOtherFacultyDropdown] = useState(false);
  const [otherFacultySearchOpen, setOtherFacultySearchOpen] = useState(false);
  const [otherFacultySearch, setOtherFacultySearch] = useState("");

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
  }, [navigate]);

  useEffect(() => {
    if (departmentId) {
      fetchDepartment();
      fetchSubjects();
      fetchFaculty();
    }
  }, [departmentId]);

  useEffect(() => {
    if (departmentId && selectedYear && selectedSemester) {
      fetchSections();
      // Small delay to let state settle before fetching
      const timer = setTimeout(() => {
        fetchTimetable();
        fetchFacultyAllocations();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [departmentId, selectedYear, selectedSemester, selectedStudentSection]);

  useEffect(() => {
    const yearNum = parseInt(selectedYear);
    const sems = SEMESTERS[yearNum] || [1, 2];
    setSelectedSemester(sems[0].toString());
    setSelectedStudentSection("none");
  }, [selectedYear]);

  const fetchDepartment = async () => {
    const { data } = await supabase
      .from("departments")
      .select("*")
      .eq("id", departmentId)
      .single();
    setDepartment(data);
  };

  const getSectionKey = () => {
    return selectedStudentSection !== "none" 
      ? `${selectedSemester}_${selectedStudentSection}` 
      : selectedSemester;
  };

  const fetchSections = async () => {
    if (!departmentId) return;
    const { data } = await supabase
      .from("students")
      .select("section")
      .eq("department_id", departmentId)
      .eq("year_of_study", parseInt(selectedYear));
    
    const sections = [...new Set((data || []).map((s: any) => s.section).filter(Boolean))] as string[];
    setAvailableSections(sections.sort());
  };

  const fetchSubjects = async () => {
    const { data } = await supabase
      .from("subjects")
      .select("*")
      .order("code");
    setSubjects(data || []);
  };

  const fetchFaculty = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, department_id, departments(code)")
      .eq("role", "faculty")
      .order("full_name");
    setFaculty(data || []);
  };

  const fetchTimetable = async () => {
    setLoading(true);
    const sectionKey = getSectionKey();
    const query = supabase
      .from("timetable")
      .select(`
        id,
        day_of_week,
        start_time,
        subject_id,
        subjects(id, code, name, abbreviation)
      `)
      .eq("department_id", departmentId as string)
      .eq("year_of_study", parseInt(selectedYear));
    
    const { data } = await (query as any).eq("section", sectionKey);

    const newTimetable: TimetableEntry[][] = Array(6).fill(null).map(() => 
      Array(7).fill(null).map(() => ({ day_of_week: 0, period: 0, subject_id: null }))
    );

    if (data) {
      data.forEach((entry: any) => {
        const dayIndex = entry.day_of_week;
        const periodIndex = getPeriodFromTime(entry.start_time);
        if (dayIndex >= 0 && dayIndex < 6 && periodIndex >= 0 && periodIndex < 7) {
          newTimetable[dayIndex][periodIndex] = {
            id: entry.id,
            day_of_week: dayIndex,
            period: periodIndex,
            subject_id: entry.subject_id,
            subject_code: entry.subjects?.code,
            subject_name: entry.subjects?.name,
          };
        }
      });
    }

    setTimetableData(newTimetable);
    setLoading(false);
  };

  const fetchFacultyAllocations = async () => {
    const sectionKey = getSectionKey();
    const query = supabase
      .from("timetable")
      .select(`
        subject_id,
        faculty_id,
        subjects(id, name, code, abbreviation, credits),
        profiles(id, full_name, department_id, departments(code))
      `)
      .eq("department_id", departmentId as string)
      .eq("year_of_study", parseInt(selectedYear));
    
    const { data } = await (query as any).eq("section", sectionKey);

    const allocationMap = new Map<string, FacultyAllocation>();
    
    if (data) {
      data.forEach((entry: any) => {
        if (!entry.subject_id || !entry.faculty_id) return;
        const key = `${entry.subject_id}-${entry.faculty_id}`;
        if (allocationMap.has(key)) {
          const existing = allocationMap.get(key)!;
          existing.periods += 1;
        } else {
          allocationMap.set(key, {
            subject_id: entry.subject_id,
            faculty_id: entry.faculty_id,
            periods: 1,
            subject: entry.subjects,
            faculty: entry.profiles,
          });
        }
      });
    }

    setFacultyAllocations(Array.from(allocationMap.values()));
  };

  const getPeriodFromTime = (time: string): number => {
    const timeMap: { [key: string]: number } = {
      "08:30:00": 0, "08:30": 0,
      "09:30:00": 1, "09:30": 1,
      "10:35:00": 2, "10:35": 2,
      "11:30:00": 3, "11:30": 3,
      "13:15:00": 4, "13:15": 4,
      "14:10:00": 5, "14:10": 5,
      "15:05:00": 6, "15:05": 6,
    };
    return timeMap[time] ?? -1;
  };

  const getTimeFromPeriod = (period: number): { start: string; end: string } => {
    const times = [
      { start: "08:30", end: "09:30" },
      { start: "09:30", end: "10:25" },
      { start: "10:35", end: "11:30" },
      { start: "11:30", end: "12:25" },
      { start: "13:15", end: "14:10" },
      { start: "14:10", end: "15:05" },
      { start: "15:05", end: "16:00" },
    ];
    return times[period] || { start: "08:30", end: "09:30" };
  };

  // Count how many times a subject is already placed in the timetable grid
  const getSubjectUsageInTimetable = (subjectId: string): number => {
    let count = 0;
    timetableData.forEach(dayData => {
      dayData.forEach(cell => {
        if (cell.subject_id === subjectId) count++;
      });
    });
    return count;
  };

  // Get subjects available for the timetable cell (only allocated subjects, respecting period limits)
  const getAvailableSubjectsForCell = (currentCellSubjectId: string | null): Subject[] => {
    if (facultyAllocations.length === 0) {
      // If no allocations yet, show all subjects
      return subjects;
    }
    
    return facultyAllocations
      .filter(alloc => {
        const usage = getSubjectUsageInTimetable(alloc.subject_id);
        // Allow if under limit, or if it's the current cell's subject (editing it)
        const adjustedUsage = (currentCellSubjectId === alloc.subject_id) ? usage - 1 : usage;
        return adjustedUsage < alloc.periods;
      })
      .map(alloc => alloc.subject!)
      .filter(Boolean);
  };

  const handleCellClick = (day: number, period: number) => {
    if (!isEditing) return;
    setSelectedCell({ day, period });
    setSelectedSubjectId(timetableData[day][period]?.subject_id || "");
    setCellDialogOpen(true);
  };

  const handleCellSave = () => {
    if (selectedCell) {
      const newTimetable = [...timetableData];
      const subject = subjects.find(s => s.id === selectedSubjectId);
      newTimetable[selectedCell.day] = [...newTimetable[selectedCell.day]];
      newTimetable[selectedCell.day][selectedCell.period] = {
        day_of_week: selectedCell.day,
        period: selectedCell.period,
        subject_id: selectedSubjectId || null,
        subject_code: subject?.code,
        subject_name: subject?.name,
      };
      setTimetableData(newTimetable);
    }
    setCellDialogOpen(false);
    setSelectedCell(null);
  };

  // Save ONLY the timetable grid
  const handleSaveTimetable = async () => {
    setSavingTimetable(true);
    try {
      const sectionKey = getSectionKey();
      // Delete existing timetable entries
      const deleteQuery = supabase
        .from("timetable")
        .delete()
        .eq("department_id", departmentId as string)
        .eq("year_of_study", parseInt(selectedYear));
      
      const { error: deleteError } = await (deleteQuery as any).eq("section", sectionKey);
      if (deleteError) throw deleteError;

      // Insert new entries (including partially filled timetables)
      const entries: any[] = [];
      const subjectsInGrid = new Set<string>();
      
      timetableData.forEach((dayData, dayIndex) => {
        dayData.forEach((cell, periodIndex) => {
          if (cell.subject_id) {
            subjectsInGrid.add(cell.subject_id);
            const times = getTimeFromPeriod(periodIndex);
            const allocation = facultyAllocations.find(a => a.subject_id === cell.subject_id);
            entries.push({
              day_of_week: dayIndex,
              start_time: times.start,
              end_time: times.end,
              subject_id: cell.subject_id,
              faculty_id: allocation?.faculty_id || null,
              department_id: departmentId,
              year_of_study: parseInt(selectedYear),
              section: sectionKey,
              classroom: `Room ${selectedYear}01`,
            });
          }
        });
      });

      // Preserve faculty allocations for subjects NOT in the timetable grid
      facultyAllocations.forEach(alloc => {
        if (!subjectsInGrid.has(alloc.subject_id)) {
          const times = getTimeFromPeriod(0);
          entries.push({
            day_of_week: 0,
            start_time: times.start,
            end_time: times.end,
            subject_id: alloc.subject_id,
            faculty_id: alloc.faculty_id,
            department_id: departmentId,
            year_of_study: parseInt(selectedYear),
            section: sectionKey,
            classroom: `Room ${selectedYear}01`,
          });
        }
      });

      if (entries.length > 0) {
        // Check if any entries lack a faculty_id – if so, we need a fallback
        const entriesWithFaculty = entries.map(e => {
          if (!e.faculty_id) {
            // Try to find any faculty in the department as fallback
            const fallbackFaculty = faculty.find(f => f.department_id === departmentId);
            return { ...e, faculty_id: fallbackFaculty?.id || faculty[0]?.id || null };
          }
          return e;
        }).filter(e => e.faculty_id); // Only insert entries that have a valid faculty_id

        // Also insert entries without faculty if we have no faculty at all - skip those
        const entriesWithoutFaculty = entries.filter(e => !e.faculty_id && !faculty.find(f => f.department_id === departmentId));
        
        if (entriesWithFaculty.length > 0) {
          const { error } = await supabase.from("timetable").insert(entriesWithFaculty);
          if (error) throw error;
        }
        
        if (entriesWithoutFaculty.length > 0) {
          toast({
            title: "Warning",
            description: `${entriesWithoutFaculty.length} entries could not be saved because no faculty is available. Please add faculty allocations first.`,
            variant: "destructive",
          });
        }
      }

      toast({
        title: "Success",
        description: "Timetable saved successfully",
      });
      setIsEditing(false);
      fetchTimetable();
      fetchFacultyAllocations();
    } catch (error: any) {
      console.error("Timetable save error:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to save timetable",
        variant: "destructive",
      });
    }
    setSavingTimetable(false);
  };

  // Save ONLY faculty allocations separately
  const handleSaveAllocations = async () => {
    setSavingAllocations(true);
    try {
      const sectionKey = getSectionKey();
      const deleteQuery = supabase
        .from("timetable")
        .delete()
        .eq("department_id", departmentId as string)
        .eq("year_of_study", parseInt(selectedYear));
      
      const { error: deleteError } = await (deleteQuery as any).eq("section", sectionKey);
      if (deleteError) throw deleteError;

      // Re-insert timetable entries with updated faculty allocations
      const entries: any[] = [];
      const subjectsInGrid = new Set<string>();
      
      timetableData.forEach((dayData, dayIndex) => {
        dayData.forEach((cell, periodIndex) => {
          if (cell.subject_id) {
            subjectsInGrid.add(cell.subject_id);
            const times = getTimeFromPeriod(periodIndex);
            const allocation = facultyAllocations.find(a => a.subject_id === cell.subject_id);
            const fallbackFaculty = faculty.find(f => f.department_id === departmentId);
            entries.push({
              day_of_week: dayIndex,
              start_time: times.start,
              end_time: times.end,
              subject_id: cell.subject_id,
              faculty_id: allocation?.faculty_id || fallbackFaculty?.id || faculty[0]?.id || null,
              department_id: departmentId,
              year_of_study: parseInt(selectedYear),
              section: sectionKey,
              classroom: `Room ${selectedYear}01`,
            });
          }
        });
      });

      // Also insert placeholder entries for allocations not in the timetable grid
      facultyAllocations.forEach(alloc => {
        if (!subjectsInGrid.has(alloc.subject_id)) {
          const times = getTimeFromPeriod(0);
          entries.push({
            day_of_week: 0,
            start_time: times.start,
            end_time: times.end,
            subject_id: alloc.subject_id,
            faculty_id: alloc.faculty_id,
            department_id: departmentId,
            year_of_study: parseInt(selectedYear),
            section: sectionKey,
            classroom: `Room ${selectedYear}01`,
          });
        }
      });

      const validEntries = entries.filter(e => e.faculty_id);
      if (validEntries.length > 0) {
        const { error } = await supabase.from("timetable").insert(validEntries);
        if (error) throw error;
      }

      toast({
        title: "Success",
        description: "Faculty allocations saved successfully",
      });
      fetchTimetable();
      fetchFacultyAllocations();
    } catch (error: any) {
      console.error("Allocation save error:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to save allocations",
        variant: "destructive",
      });
    }
    setSavingAllocations(false);
  };

  const handleAddAllocation = () => {
    setEditingAllocation(null);
    setAllocationSubjectId("");
    setAllocationFacultyId("");
    setAllocationPeriods("4");
    setShowOtherFacultyDropdown(false);
    setOtherFacultySearch("");
    setAllocationDialogOpen(true);
  };

  const handleEditAllocation = (allocation: FacultyAllocation) => {
    setEditingAllocation(allocation);
    setAllocationSubjectId(allocation.subject_id);
    setAllocationFacultyId(allocation.faculty_id);
    setAllocationPeriods(allocation.periods.toString());
    const facultyMember = faculty.find(f => f.id === allocation.faculty_id);
    if (facultyMember && facultyMember.department_id !== departmentId) {
      setShowOtherFacultyDropdown(true);
    } else {
      setShowOtherFacultyDropdown(false);
    }
    setOtherFacultySearch("");
    setAllocationDialogOpen(true);
  };

  const handleSaveAllocation = () => {
    if (!allocationSubjectId || !allocationFacultyId) return;
    
    const subject = subjects.find(s => s.id === allocationSubjectId);
    const facultyMember = faculty.find(f => f.id === allocationFacultyId);
    
    const newAllocation: FacultyAllocation = {
      subject_id: allocationSubjectId,
      faculty_id: allocationFacultyId,
      periods: parseInt(allocationPeriods),
      subject: subject,
      faculty: facultyMember,
    };

    if (editingAllocation) {
      setFacultyAllocations(prev => 
        prev.map(a => 
          a.subject_id === editingAllocation.subject_id && a.faculty_id === editingAllocation.faculty_id
            ? newAllocation
            : a
        )
      );
    } else {
      setFacultyAllocations(prev => [...prev, newAllocation]);
    }
    
    setAllocationDialogOpen(false);
  };

  const handleDeleteAllocation = (allocation: FacultyAllocation) => {
    setFacultyAllocations(prev => 
      prev.filter(a => !(a.subject_id === allocation.subject_id && a.faculty_id === allocation.faculty_id))
    );
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleFacultySelectionChange = (value: string) => {
    if (value === "other") {
      setShowOtherFacultyDropdown(true);
      setAllocationFacultyId("");
    } else {
      setShowOtherFacultyDropdown(false);
      setAllocationFacultyId(value);
    }
  };

  const departmentFaculty = faculty.filter(f => f.department_id === departmentId);
  const filteredAllFaculty = faculty.filter(f => 
    f.full_name.toLowerCase().includes(otherFacultySearch.toLowerCase()) ||
    (f.departments?.code?.toLowerCase().includes(otherFacultySearch.toLowerCase()) ?? false)
  );

  // Available subjects for cell dialog - filtered by allocations
  const cellAvailableSubjects = selectedCell 
    ? getAvailableSubjectsForCell(timetableData[selectedCell.day]?.[selectedCell.period]?.subject_id || null)
    : [];

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} />
          <main className="flex-1 p-8 overflow-auto">
            <div className="container mx-auto max-w-7xl">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h1 className="text-3xl font-bold mb-1">
                    {department?.name || "Loading..."} - Timetable
                  </h1>
                  <p className="text-muted-foreground">
                    Manage class schedule and faculty allocations
                  </p>
                </div>
              </div>

              <Card className="mb-6">
                <Tabs value={selectedYear} onValueChange={setSelectedYear}>
                  <CardHeader className="pb-0">
                    <TabsList className="grid w-full grid-cols-4">
                      {YEARS.map(year => (
                        <TabsTrigger key={year} value={year.toString()}>
                          Year {year}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </CardHeader>

                  {YEARS.map(year => (
                    <TabsContent key={year} value={year.toString()} className="mt-0">
                      <CardContent className="pt-6">
                        {loading ? (
                          <div className="p-12 text-center">
                            <p className="text-muted-foreground">Loading timetable...</p>
                          </div>
                        ) : (
                          <>
                            {/* Timetable Header */}
                            <div className="flex justify-between items-center mb-4 text-sm text-muted-foreground">
                              <div className="flex gap-4 items-center">
                                <span><strong>YEAR:</strong> {year}</span>
                                <div className="flex items-center gap-2">
                                  <strong>SEM:</strong>
                                  <Select value={selectedSemester} onValueChange={setSelectedSemester}>
                                    <SelectTrigger className="w-[80px] h-8">
                                      <SelectValue placeholder="Sem" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {SEMESTERS[year]?.map((sem) => (
                                        <SelectItem key={sem} value={sem.toString()}>
                                          {sem}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <span><strong>DEPT:</strong> {department?.code}</span>
                                <div className="flex items-center gap-2">
                                    <strong>SEC:</strong>
                                    <Select value={selectedStudentSection} onValueChange={setSelectedStudentSection}>
                                      <SelectTrigger className="w-[80px] h-8">
                                        <SelectValue placeholder="Sec" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">All</SelectItem>
                                        {availableSections.map((sec) => (
                                          <SelectItem key={sec} value={sec}>
                                            {sec}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                              </div>
                              <div className="flex gap-2">
                                {!isEditing ? (
                                  <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </Button>
                                ) : (
                                  <>
                                    <Button variant="outline" size="sm" onClick={() => { setIsEditing(false); fetchTimetable(); fetchFacultyAllocations(); }}>
                                      Cancel
                                    </Button>
                                    <Button size="sm" onClick={handleSaveTimetable} disabled={savingTimetable}>
                                      <Save className="h-4 w-4 mr-2" />
                                      {savingTimetable ? "Saving..." : "Save Timetable"}
                                    </Button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Timetable Grid */}
                            <div className="overflow-x-auto mb-8">
                              <table className="w-full border-collapse border border-border text-xs table-fixed">
                                <thead>
                                  <tr className="bg-muted/50">
                                    <th className="border border-border p-1.5 font-semibold w-[60px]">DAY/HR</th>
                                    {PERIODS.map((period, idx) => (
                                      <th key={idx} className="border border-border p-1.5 text-center">
                                        <div className="font-semibold">{period.num}</div>
                                        <div className="text-[10px] text-muted-foreground">{period.time}</div>
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {DAYS.map((day, dayIdx) => (
                                    <tr key={day}>
                                      <td className="border border-border p-1.5 font-semibold bg-muted/30 text-center">
                                        {day}
                                      </td>
                                      {PERIODS.map((_, periodIdx) => {
                                        const cell = timetableData[dayIdx]?.[periodIdx];
                                        return (
                                          <td
                                            key={periodIdx}
                                            className={cn(
                                              "border border-border p-1 text-center h-[56px]",
                                              isEditing && "cursor-pointer hover:bg-primary/10 transition-colors",
                                              cell?.subject_id && "bg-muted/20"
                                            )}
                                            onClick={() => handleCellClick(dayIdx, periodIdx)}
                                          >
                                            {cell?.subject_code && (
                                              <div className="font-semibold text-[11px] leading-tight">{cell.subject_code}</div>
                                            )}
                                            {cell?.subject_name && (
                                              <div className="text-[9px] text-muted-foreground leading-tight mt-0.5 truncate">{cell.subject_name}</div>
                                            )}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {/* Faculty Allocation Table */}
                            <div className="mt-8">
                              <div className="flex justify-between items-center mb-4">
                                <h3 className="text-lg font-semibold">Faculty Allocation</h3>
                                <div className="flex gap-2">
                                  {isEditing && (
                                    <Button size="sm" variant="outline" onClick={handleAddAllocation}>
                                      <Plus className="h-4 w-4 mr-2" />
                                      Add Subject
                                    </Button>
                                  )}
                                  {isEditing && (
                                    <Button size="sm" onClick={handleSaveAllocations} disabled={savingAllocations}>
                                      <Save className="h-4 w-4 mr-2" />
                                      {savingAllocations ? "Saving..." : "Save Allocations"}
                                    </Button>
                                  )}
                                </div>
                              </div>
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse border border-border text-sm">
                                  <thead>
                                    <tr className="bg-muted/50">
                                      <th className="border border-border p-2 font-semibold">SUB. CODE</th>
                                      <th className="border border-border p-2 font-semibold">SUBJECT NAME</th>
                                      <th className="border border-border p-2 font-semibold">ABBR.</th>
                                      <th className="border border-border p-2 font-semibold">CREDITS</th>
                                      <th className="border border-border p-2 font-semibold">PERIODS</th>
                                      <th className="border border-border p-2 font-semibold">FACULTY NAME with Dept</th>
                                      {isEditing && <th className="border border-border p-2 font-semibold">Actions</th>}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {facultyAllocations.length === 0 ? (
                                      <tr>
                                        <td colSpan={isEditing ? 7 : 6} className="border border-border p-8 text-center text-muted-foreground">
                                          No faculty allocations yet
                                        </td>
                                      </tr>
                                    ) : (
                                      facultyAllocations.map((allocation, idx) => (
                                        <tr key={idx}>
                                          <td className="border border-border p-2">{allocation.subject?.code}</td>
                                          <td className="border border-border p-2">{allocation.subject?.name}</td>
                                          <td className="border border-border p-2">{allocation.subject?.abbreviation || allocation.subject?.code}</td>
                                          <td className="border border-border p-2 text-center">{allocation.subject?.credits ?? 3}</td>
                                          <td className="border border-border p-2 text-center">{allocation.periods}</td>
                                          <td className="border border-border p-2">
                                            {allocation.faculty?.full_name}
                                            {allocation.faculty?.departments?.code && (
                                              <span className="text-muted-foreground">/{allocation.faculty.departments.code}</span>
                                            )}
                                          </td>
                                          {isEditing && (
                                            <td className="border border-border p-2">
                                              <div className="flex gap-2 justify-center">
                                                <Button size="sm" variant="ghost" onClick={() => handleEditAllocation(allocation)}>
                                                  <Pencil className="h-3 w-3" />
                                                </Button>
                                                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleDeleteAllocation(allocation)}>
                                                  <Trash2 className="h-3 w-3" />
                                                </Button>
                                              </div>
                                            </td>
                                          )}
                                        </tr>
                                      ))
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </>
                        )}
                      </CardContent>
                    </TabsContent>
                  ))}
                </Tabs>
              </Card>
            </div>
          </main>
        </div>
      </div>

      {/* Cell Edit Dialog */}
      <Dialog open={cellDialogOpen} onOpenChange={setCellDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit Cell - {selectedCell && `${DAYS[selectedCell.day]}, Period ${selectedCell.period + 1}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Subject</Label>
              <Select value={selectedSubjectId} onValueChange={setSelectedSubjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select subject..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="clear_selection">
                    <span className="text-muted-foreground">Clear selection</span>
                  </SelectItem>
                  {cellAvailableSubjects.map(subject => (
                    <SelectItem key={subject.id} value={subject.id}>
                      {subject.code} - {subject.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setCellDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => {
                if (selectedSubjectId === "clear_selection") setSelectedSubjectId("");
                handleCellSave();
              }}>
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Faculty Allocation Dialog */}
      <Dialog open={allocationDialogOpen} onOpenChange={setAllocationDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingAllocation ? "Edit Faculty Allocation" : "Add Faculty Allocation"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Subject</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className="w-full justify-between">
                    {allocationSubjectId
                      ? (() => {
                          const s = subjects.find(s => s.id === allocationSubjectId);
                          return s ? `${s.code} - ${s.name}` : "Select subject";
                        })()
                      : "Search and select subject..."}
                    <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[350px] p-0">
                  <Command>
                    <CommandInput placeholder="Search by code or name..." />
                    <CommandList>
                      <CommandEmpty>No subjects found.</CommandEmpty>
                      <CommandGroup>
                        {subjects.map(subject => (
                          <CommandItem
                            key={subject.id}
                            value={`${subject.code} ${subject.name}`}
                            onSelect={() => {
                              setAllocationSubjectId(subject.id);
                            }}
                          >
                            <div className="flex flex-col">
                              <span>{subject.code} - {subject.name}</span>
                              <span className="text-xs text-muted-foreground">
                                Credits: {subject.credits || 0}
                              </span>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            
            <div>
              <Label>Faculty ({department?.name || "Department"})</Label>
              <Select 
                value={showOtherFacultyDropdown ? "other" : allocationFacultyId} 
                onValueChange={handleFacultySelectionChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select faculty" />
                </SelectTrigger>
                <SelectContent>
                  {departmentFaculty.length === 0 ? (
                    <SelectItem value="no-faculty" disabled>
                      No faculty in this department
                    </SelectItem>
                  ) : (
                    departmentFaculty.map(f => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.full_name}
                      </SelectItem>
                    ))
                  )}
                  <SelectItem value="other" className="text-primary font-medium">
                    Other (Select from all departments)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {showOtherFacultyDropdown && (
              <div>
                <Label>Select Faculty (All Departments)</Label>
                <Popover open={otherFacultySearchOpen} onOpenChange={setOtherFacultySearchOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full justify-between">
                      {allocationFacultyId
                        ? (() => {
                            const f = faculty.find(f => f.id === allocationFacultyId);
                            return f ? `${f.full_name} (${f.departments?.code || 'N/A'})` : "Select faculty";
                          })()
                        : "Search and select faculty..."}
                      <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[350px] p-0">
                    <Command>
                      <CommandInput
                        placeholder="Search by name or department..."
                        value={otherFacultySearch}
                        onValueChange={setOtherFacultySearch}
                      />
                      <CommandList>
                        <CommandEmpty>No faculty found.</CommandEmpty>
                        <CommandGroup>
                          {filteredAllFaculty.map(f => (
                            <CommandItem
                              key={f.id}
                              value={f.id}
                              onSelect={() => {
                                setAllocationFacultyId(f.id);
                                setOtherFacultySearchOpen(false);
                              }}
                            >
                              <div className="flex flex-col">
                                <span>{f.full_name}</span>
                                <span className="text-xs text-muted-foreground">
                                  {f.departments?.code || "No Department"}
                                </span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            )}

            <div>
              <Label>Number of Periods</Label>
              <Input
                type="number"
                value={allocationPeriods}
                onChange={(e) => setAllocationPeriods(e.target.value)}
                min="1"
                max="10"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setAllocationDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveAllocation} disabled={!allocationSubjectId || !allocationFacultyId}>
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}
