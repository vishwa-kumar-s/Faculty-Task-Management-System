import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface Subject {
  id: string;
  name: string;
  code: string;
  abbreviation: string | null;
  credits: number | null;
}

interface FacultyAllocation {
  subject_id: string;
  faculty_id: string;
  periods: number;
  subject?: Subject;
  faculty?: { id: string; full_name: string; departments?: { code: string } | null };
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
  1: [1, 2], 2: [3, 4], 3: [5, 6], 4: [7, 8],
};

interface TimetableCell {
  subject_id: string | null;
  subject_code?: string;
  subject_name?: string;
}

const FacultyViewTimetable = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [selectedYear, setSelectedYear] = useState("1");
  const [selectedSemester, setSelectedSemester] = useState("1");
  const [selectedStudentSection, setSelectedStudentSection] = useState("none");
  const [availableSections, setAvailableSections] = useState<string[]>([]);
  const [timetableData, setTimetableData] = useState<TimetableCell[][]>(
    Array(6).fill(null).map(() => Array(7).fill({ subject_id: null }))
  );
  const [facultyAllocations, setFacultyAllocations] = useState<FacultyAllocation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }
      const { data: profileData } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      if (profileData) {
        setProfile(profileData);
        if (profileData.department_id) {
          const { data: dept } = await supabase.from('departments').select('*').eq('id', profileData.department_id).single();
          setDepartment(dept);
        }
      }
    };
    checkAuth();
  }, [navigate]);

  useEffect(() => {
    const yearNum = parseInt(selectedYear);
    const sems = SEMESTERS[yearNum] || [1, 2];
    setSelectedSemester(sems[0].toString());
    setSelectedStudentSection("none");
  }, [selectedYear]);

  useEffect(() => {
    if (profile?.department_id && selectedYear && selectedSemester) {
      fetchSections();
      const timer = setTimeout(() => {
        fetchTimetable();
        fetchFacultyAllocations();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [profile?.department_id, selectedYear, selectedSemester, selectedStudentSection]);

  const fetchSections = async () => {
    if (!profile?.department_id) return;
    const { data } = await supabase
      .from("students")
      .select("section")
      .eq("department_id", profile.department_id)
      .eq("year_of_study", parseInt(selectedYear));
    const sections = [...new Set((data || []).map((s: any) => s.section).filter(Boolean))] as string[];
    setAvailableSections(sections.sort());
  };

  const getSectionKey = () => {
    return selectedStudentSection !== "none"
      ? `${selectedSemester}_${selectedStudentSection}`
      : selectedSemester;
  };

  const getPeriodFromTime = (time: string): number => {
    const timeMap: Record<string, number> = {
      "08:30:00": 0, "08:30": 0, "09:30:00": 1, "09:30": 1,
      "10:35:00": 2, "10:35": 2, "11:30:00": 3, "11:30": 3,
      "13:15:00": 4, "13:15": 4, "14:10:00": 5, "14:10": 5,
      "15:05:00": 6, "15:05": 6,
    };
    return timeMap[time] ?? -1;
  };

  const fetchTimetable = async () => {
    setLoading(true);
    const departmentId = profile?.department_id;
    const sectionKey = getSectionKey();
    const query = supabase
      .from("timetable")
      .select(`id, day_of_week, start_time, subject_id, subjects(id, code, name, abbreviation)`)
      .eq("department_id", departmentId)
      .eq("year_of_study", parseInt(selectedYear));
    
    const { data } = await (query as any).eq("section", sectionKey);

    const newTimetable: TimetableCell[][] = Array(6).fill(null).map(() =>
      Array(7).fill(null).map(() => ({ subject_id: null }))
    );

    if (data) {
      data.forEach((entry: any) => {
        const dayIndex = entry.day_of_week;
        const periodIndex = getPeriodFromTime(entry.start_time);
        if (dayIndex >= 0 && dayIndex < 6 && periodIndex >= 0 && periodIndex < 7) {
          newTimetable[dayIndex][periodIndex] = {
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
    const departmentId = profile?.department_id;
    const sectionKey = getSectionKey();
    const query = supabase
      .from("timetable")
      .select(`subject_id, faculty_id, subjects(id, name, code, abbreviation, credits), profiles(id, full_name, department_id, departments(code))`)
      .eq("department_id", departmentId)
      .eq("year_of_study", parseInt(selectedYear));
    
    const { data } = await (query as any).eq("section", sectionKey);

    const allocationMap = new Map<string, FacultyAllocation>();
    if (data) {
      data.forEach((entry: any) => {
        if (!entry.subject_id || !entry.faculty_id) return;
        const key = `${entry.subject_id}-${entry.faculty_id}`;
        if (allocationMap.has(key)) {
          allocationMap.get(key)!.periods += 1;
        } else {
          allocationMap.set(key, {
            subject_id: entry.subject_id, faculty_id: entry.faculty_id, periods: 1,
            subject: entry.subjects, faculty: entry.profiles,
          });
        }
      });
    }
    setFacultyAllocations(Array.from(allocationMap.values()));
  };

  const handleSignOut = async () => { await supabase.auth.signOut(); navigate('/'); };

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <FacultySidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger userName={profile.full_name} userRole="Faculty Member" profilePhotoUrl={profile.profile_photo_url} onSignOut={handleSignOut} showBackButton onProfileClick={() => navigate('/faculty/profile')} />
          <main className="flex-1 p-8 overflow-auto">
            <div className="container mx-auto max-w-7xl">
              <div className="mb-6">
                <h1 className="text-3xl font-bold mb-1">
                  {department?.name || "Loading..."} - Timetable
                </h1>
                <p className="text-muted-foreground">View class schedule and faculty allocations</p>
              </div>

              <Card className="mb-6">
                <Tabs value={selectedYear} onValueChange={setSelectedYear}>
                  <CardHeader className="pb-0">
                    <TabsList className="grid w-full grid-cols-4">
                      {YEARS.map(year => (
                        <TabsTrigger key={year} value={year.toString()}>Year {year}</TabsTrigger>
                      ))}
                    </TabsList>
                  </CardHeader>

                  {YEARS.map(year => (
                    <TabsContent key={year} value={year.toString()} className="mt-0">
                      <CardContent className="pt-6">
                        {loading ? (
                          <div className="p-12 text-center"><p className="text-muted-foreground">Loading timetable...</p></div>
                        ) : (
                          <>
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
                                        <SelectItem key={sem} value={sem.toString()}>{sem}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="flex items-center gap-2">
                                  <strong>SEC:</strong>
                                  <Select value={selectedStudentSection} onValueChange={setSelectedStudentSection}>
                                    <SelectTrigger className="w-[100px] h-8">
                                      <SelectValue placeholder="Section" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="none">All</SelectItem>
                                      {availableSections.map((sec) => (
                                        <SelectItem key={sec} value={sec}>{sec}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <span><strong>DEPT:</strong> {department?.code}</span>
                              </div>
                            </div>

                            {/* Timetable Grid - View Only */}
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
                                      <td className="border border-border p-1.5 font-semibold bg-muted/30 text-center">{day}</td>
                                      {PERIODS.map((_, periodIdx) => {
                                        const cell = timetableData[dayIdx]?.[periodIdx];
                                        return (
                                          <td key={periodIdx} className={cn(
                                            "border border-border p-1 text-center h-[56px]",
                                            cell?.subject_id && "bg-muted/20"
                                          )}>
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

                            {/* Faculty Allocation Table - View Only */}
                            <div className="mt-8">
                              <h3 className="text-lg font-semibold mb-4">Faculty Allocation</h3>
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
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {facultyAllocations.length === 0 ? (
                                      <tr>
                                        <td colSpan={6} className="border border-border p-8 text-center text-muted-foreground">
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
    </SidebarProvider>
  );
};

export default FacultyViewTimetable;
