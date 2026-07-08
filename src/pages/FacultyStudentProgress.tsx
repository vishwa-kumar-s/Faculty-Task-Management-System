import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Search, Save } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";

interface Student {
  id: string;
  full_name: string;
  roll_number: string;
}

interface Subject {
  id: string;
  name: string;
  code: string;
}

interface StudentProgress {
  id?: string;
  student_id: string;
  subject_id: string;
  assignment_1: boolean;
  assignment_2: boolean;
  assignment_3: boolean;
  assignment_4: boolean;
  seminar_1: boolean;
  seminar_2: boolean;
  seminar_3: boolean;
  internal_1_marks: number | null;
  internal_2_marks: number | null;
  internal_3_marks: number | null;
  project_submission: boolean;
  project_marks: number | null;
  lab_completion: boolean;
  lab_marks: number | null;
  attendance_percentage: number | null;
  co_curricular_activities: number;
  extra_curricular_activities: number;
  remarks: string;
}

export default function FacultyStudentProgress() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [progress, setProgress] = useState<StudentProgress>({
    student_id: "",
    subject_id: "",
    assignment_1: false,
    assignment_2: false,
    assignment_3: false,
    assignment_4: false,
    seminar_1: false,
    seminar_2: false,
    seminar_3: false,
    internal_1_marks: null,
    internal_2_marks: null,
    internal_3_marks: null,
    project_submission: false,
    project_marks: null,
    lab_completion: false,
    lab_marks: null,
    attendance_percentage: null,
    co_curricular_activities: 0,
    extra_curricular_activities: 0,
    remarks: "",
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();
      
      if (profileData) {
        setProfile(profileData);
        fetchStudents(profileData.department_id);
        fetchSubjects(profileData.department_id);
      }
    };

    checkAuth();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const fetchStudents = async (departmentId?: string) => {
    let query = supabase
      .from("students")
      .select("id, full_name, roll_number, department_id")
      .order("roll_number");
    
    // Filter by faculty's department
    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }
    
    const { data } = await query;
    setStudents(data || []);
  };

  const fetchSubjects = async (departmentId?: string) => {
    let query = supabase
      .from("subjects")
      .select("id, name, code, department_id")
      .order("code");
    
    // Filter by faculty's department
    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }
    
    const { data } = await query;
    setSubjects(data || []);
  };

  const fetchProgress = async (studentId: string, subjectId: string) => {
    const { data } = await supabase
      .from("student_progress")
      .select("*")
      .eq("student_id", studentId)
      .eq("subject_id", subjectId)
      .maybeSingle();

    if (data) {
      setProgress(data);
    } else {
      setProgress({
        student_id: studentId,
        subject_id: subjectId,
        assignment_1: false,
        assignment_2: false,
        assignment_3: false,
        assignment_4: false,
        seminar_1: false,
        seminar_2: false,
        seminar_3: false,
        internal_1_marks: null,
        internal_2_marks: null,
        internal_3_marks: null,
        project_submission: false,
        project_marks: null,
        lab_completion: false,
        lab_marks: null,
        attendance_percentage: null,
        co_curricular_activities: 0,
        extra_curricular_activities: 0,
        remarks: "",
      });
    }
  };

  const handleStudentChange = (studentId: string) => {
    setSelectedStudent(studentId);
    if (selectedSubject) {
      fetchProgress(studentId, selectedSubject);
    }
  };

  const handleSubjectChange = (subjectId: string) => {
    setSelectedSubject(subjectId);
    if (selectedStudent) {
      fetchProgress(selectedStudent, subjectId);
    }
  };

  const handleSave = async () => {
    if (!selectedStudent || !selectedSubject) {
      toast({
        title: "Error",
        description: "Please select both student and subject",
        variant: "destructive",
      });
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    
    const progressData = {
      ...progress,
      student_id: selectedStudent,
      subject_id: selectedSubject,
      last_updated_by: session?.user.id,
    };

    const { error } = await supabase
      .from("student_progress")
      .upsert(progressData, {
        onConflict: "student_id,subject_id",
      });

    if (error) {
      toast({
        title: "Error",
        description: "Failed to save progress",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Progress saved successfully",
      });
    }
  };

  const filteredStudents = students.filter(
    (student) =>
      student.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.roll_number.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <FacultySidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            userName={profile.full_name}
            userRole="Faculty Member"
            profilePhotoUrl={profile.profile_photo_url}
            onSignOut={handleSignOut}
            showBackButton
            onProfileClick={() => navigate('/faculty/profile')}
          />
          <main className="flex-1 p-8 overflow-auto">
            <h1 className="text-3xl font-bold mb-6">Student Progress Tracking</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <Label>Select Student</Label>
                <div className="relative mb-2">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    placeholder="Search students..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <Select value={selectedStudent} onValueChange={handleStudentChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a student" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredStudents.map((student) => (
                      <SelectItem key={student.id} value={student.id}>
                        {student.roll_number} - {student.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Select Subject</Label>
                <Select value={selectedSubject} onValueChange={handleSubjectChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a subject" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects.map((subject) => (
                      <SelectItem key={subject.id} value={subject.id}>
                        {subject.code} - {subject.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {selectedStudent && selectedSubject && (
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Assignments</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {[1, 2, 3, 4].map((num) => (
                        <div key={num} className="flex items-center space-x-2">
                          <Checkbox
                            id={`assignment_${num}`}
                            checked={progress[`assignment_${num}` as keyof StudentProgress] as boolean}
                            onCheckedChange={(checked) =>
                              setProgress({ ...progress, [`assignment_${num}`]: checked })
                            }
                          />
                          <Label htmlFor={`assignment_${num}`}>Assignment {num}</Label>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Seminars</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {[1, 2, 3].map((num) => (
                        <div key={num} className="flex items-center space-x-2">
                          <Checkbox
                            id={`seminar_${num}`}
                            checked={progress[`seminar_${num}` as keyof StudentProgress] as boolean}
                            onCheckedChange={(checked) =>
                              setProgress({ ...progress, [`seminar_${num}`]: checked })
                            }
                          />
                          <Label htmlFor={`seminar_${num}`}>Seminar {num}</Label>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Internal Assessments</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {[1, 2, 3].map((num) => (
                        <div key={num}>
                          <Label htmlFor={`internal_${num}_marks`}>Internal {num} Marks</Label>
                          <Input
                            id={`internal_${num}_marks`}
                            type="number"
                            min="0"
                            max="100"
                            value={progress[`internal_${num}_marks` as keyof StudentProgress] as number || ""}
                            onChange={(e) =>
                              setProgress({
                                ...progress,
                                [`internal_${num}_marks`]: parseInt(e.target.value) || null,
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Project & Lab Work</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="project_submission"
                          checked={progress.project_submission}
                          onCheckedChange={(checked) =>
                            setProgress({ ...progress, project_submission: checked as boolean })
                          }
                        />
                        <Label htmlFor="project_submission">Project Submitted</Label>
                      </div>
                      <div>
                        <Label htmlFor="project_marks">Project Marks</Label>
                        <Input
                          id="project_marks"
                          type="number"
                          min="0"
                          max="100"
                          value={progress.project_marks || ""}
                          onChange={(e) =>
                            setProgress({
                              ...progress,
                              project_marks: parseInt(e.target.value) || null,
                            })
                          }
                        />
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="lab_completion"
                          checked={progress.lab_completion}
                          onCheckedChange={(checked) =>
                            setProgress({ ...progress, lab_completion: checked as boolean })
                          }
                        />
                        <Label htmlFor="lab_completion">Lab Completed</Label>
                      </div>
                      <div>
                        <Label htmlFor="lab_marks">Lab Marks</Label>
                        <Input
                          id="lab_marks"
                          type="number"
                          min="0"
                          max="100"
                          value={progress.lab_marks || ""}
                          onChange={(e) =>
                            setProgress({
                              ...progress,
                              lab_marks: parseInt(e.target.value) || null,
                            })
                          }
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Activities & Attendance</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label htmlFor="attendance_percentage">Attendance %</Label>
                        <Input
                          id="attendance_percentage"
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={progress.attendance_percentage || ""}
                          onChange={(e) =>
                            setProgress({
                              ...progress,
                              attendance_percentage: parseFloat(e.target.value) || null,
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="co_curricular">Co-curricular Activities</Label>
                        <Input
                          id="co_curricular"
                          type="number"
                          min="0"
                          value={progress.co_curricular_activities}
                          onChange={(e) =>
                            setProgress({
                              ...progress,
                              co_curricular_activities: parseInt(e.target.value) || 0,
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="extra_curricular">Extra-curricular Activities</Label>
                        <Input
                          id="extra_curricular"
                          type="number"
                          min="0"
                          value={progress.extra_curricular_activities}
                          onChange={(e) =>
                            setProgress({
                              ...progress,
                              extra_curricular_activities: parseInt(e.target.value) || 0,
                            })
                          }
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Remarks</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Textarea
                      placeholder="Add any remarks or notes about the student's progress..."
                      value={progress.remarks}
                      onChange={(e) => setProgress({ ...progress, remarks: e.target.value })}
                      rows={4}
                    />
                  </CardContent>
                </Card>

                <Button onClick={handleSave} className="w-full" size="lg">
                  <Save className="h-4 w-4 mr-2" />
                  Save Progress
                </Button>
              </div>
            )}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
