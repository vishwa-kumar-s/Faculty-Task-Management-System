import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebar } from "@/components/AdminSidebar";
import { AppHeader } from "@/components/AppHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ClipboardList, TrendingUp, Calendar, Plus, Edit, Trash2, Save, X, Columns, Pencil, Search, Check, ChevronsUpDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useRecordColumns, ColumnConfig } from "@/hooks/useRecordColumns";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface Student {
  id: string;
  roll_number: string;
  full_name: string;
  year_of_study: number | null;
  section: string | null;
  department_id?: string | null;
}

interface Department {
  id: string;
  name: string;
}

interface StudentProgress {
  id: string;
  student_id: string;
  subject_id: string;
  students: Student;
  subjects: {
    name: string;
    code: string;
  };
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
  attendance_percentage: number | null;
  dynamic_data?: Record<string, any>;
  [key: string]: any;
}

interface AttendanceRecord {
  student_id: string;
  status: string;
}

const AdminStudentRecords = () => {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  
  // Use the persistent columns hook
  const { 
    assignmentColumns, 
    internalColumns, 
    loading: columnsLoading, 
    addColumn, 
    updateColumn, 
    deleteColumn 
  } = useRecordColumns();

  const [subjects, setSubjects] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedYear, setSelectedYear] = useState("all");
  const [selectedSection, setSelectedSection] = useState("all");
  const [progressData, setProgressData] = useState<StudentProgress[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const [editedData, setEditedData] = useState<Record<string, any>>({});
  const [subjectSearchOpen, setSubjectSearchOpen] = useState(false);
  
  // Column management state
  const [isColumnDialogOpen, setIsColumnDialogOpen] = useState(false);
  const [columnDialogMode, setColumnDialogMode] = useState<'add' | 'edit'>('add');
  const [editingColumn, setEditingColumn] = useState<ColumnConfig | null>(null);
  const [newColumnName, setNewColumnName] = useState("");
  const [newColumnType, setNewColumnType] = useState<'boolean' | 'number' | 'checkbox_number'>('checkbox_number');
  const [columnCategory, setColumnCategory] = useState<'assignments' | 'internals'>('assignments');
  const [newColumnMaxMarks, setNewColumnMaxMarks] = useState<number>(50);
  
  const [attendanceData, setAttendanceData] = useState<AttendanceRecord[]>([]);

  // Get unique sections from students
  const uniqueSections = [...new Set(students.map(s => s.section).filter(Boolean))] as string[];

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .single();

      if (profile?.role !== "admin") {
        navigate("/faculty");
        return;
      }
      
      loadDepartment();
      loadSubjects();
      loadStudents();
    };
    checkAuth();
  }, [navigate, departmentId]);

  const loadDepartment = async () => {
    if (!departmentId) return;
    const { data } = await supabase
      .from('departments')
      .select('id, name')
      .eq('id', departmentId)
      .maybeSingle();
    setCurrentDepartment(data);
  };

  const loadSubjects = async () => {
    // Load subjects from subjects table
    let query = supabase.from('subjects').select('*').order('name');
    if (departmentId) {
      query = query.eq('department_id', departmentId);
    }
    const { data: deptSubjects } = await query;
    
    // Also load subjects allocated in timetable for this department
    let allSubjects = [...(deptSubjects || [])];
    if (departmentId) {
      const { data: timetableEntries } = await supabase
        .from('timetable')
        .select('subject_id, subjects(id, name, code, abbreviation, credits, department_id)')
        .eq('department_id', departmentId);
      
      if (timetableEntries) {
        const existingIds = new Set(allSubjects.map(s => s.id));
        timetableEntries.forEach((entry: any) => {
          if (entry.subjects && !existingIds.has(entry.subjects.id)) {
            existingIds.add(entry.subjects.id);
            allSubjects.push(entry.subjects);
          }
        });
      }
    }
    
    setSubjects(allSubjects);
    if (allSubjects.length > 0) {
      setSelectedSubject(allSubjects[0].id);
    }
  };

  const loadStudents = async () => {
    let query = supabase
      .from('students')
      .select('id, roll_number, full_name, year_of_study, section, department_id')
      .order('roll_number');
    
    if (departmentId) {
      query = query.eq('department_id', departmentId);
    }
    
    const { data } = await query;
    setStudents(data || []);
  };

  const loadProgressData = async (subjectId: string) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('student_progress')
      .select(`
        *,
        students(id, roll_number, full_name, year_of_study, section),
        subjects(name, code)
      `)
      .eq('subject_id', subjectId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to load student records",
        variant: "destructive",
      });
    } else {
      setProgressData((data || []) as StudentProgress[]);
    }
    setLoading(false);
  };

  const loadAttendanceData = async (subjectId: string) => {
    const { data } = await supabase
      .from('student_attendance')
      .select('student_id, status')
      .eq('subject_id', subjectId);
    setAttendanceData(data || []);
  };

  useEffect(() => {
    if (selectedSubject) {
      // Auto-populate records first, then load data
      autoPopulateRecords(selectedSubject).then(() => {
        loadProgressData(selectedSubject);
        loadAttendanceData(selectedSubject);
      });
    }
  }, [selectedSubject]);

  const calculateAttendancePercentage = (studentId: string): number => {
    const studentRecords = attendanceData.filter(r => r.student_id === studentId);
    if (studentRecords.length === 0) return 0;
    const presentCount = studentRecords.filter(r => r.status === 'present').length;
    return Math.round((presentCount / studentRecords.length) * 100);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  // Parse remarks JSON to get stored marks data
  const parseRemarksData = (remarks: string | null): Record<string, any> => {
    if (!remarks) return {};
    try {
      const parsed = JSON.parse(remarks);
      return typeof parsed === 'object' && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  };

  const handleEdit = (record: StudentProgress) => {
    setEditingRow(record.id);
    const merged: Record<string, any> = { ...record };
    // Merge dynamic_data if it exists
    const dynamicData = record.dynamic_data || {};
    Object.keys(dynamicData).forEach(key => {
      merged[key] = dynamicData[key];
    });
    // Also merge marks stored in remarks JSON
    const remarksData = parseRemarksData(record.remarks);
    Object.keys(remarksData).forEach(key => {
      if (merged[key] === undefined || merged[key] === null) {
        merged[key] = remarksData[key];
      }
    });
    setEditedData(merged);
  };

  const handleCancelEdit = () => {
    setEditingRow(null);
    setEditedData({});
  };

  const handleSaveEdit = async () => {
    if (!editingRow) return;

    const nativeColumns = [
      'assignment_1', 'assignment_2', 'assignment_3', 'assignment_4',
      'seminar_1', 'seminar_2', 'seminar_3',
      'internal_1_marks', 'internal_2_marks', 'internal_3_marks',
      'attendance_percentage'
    ];

    const updatePayload: Record<string, any> = {};
    const existingRecord = progressData.find(p => p.id === editingRow);
    const dynamicData: Record<string, any> = { ...(existingRecord?.dynamic_data || {}) };
    // Collect marks data to store in remarks as JSON fallback
    const remarksData: Record<string, any> = { ...parseRemarksData(existingRecord?.remarks ?? null) };

    [...assignmentColumns, ...internalColumns].forEach(col => {
      const value = editedData[col.key];
      
      if (nativeColumns.includes(col.key)) {
        if (col.type === 'number') {
          updatePayload[col.key] = value !== undefined && value !== null && value !== '' ? Number(value) : null;
        } else {
          updatePayload[col.key] = value ?? null;
        }
      } else {
        dynamicData[col.key] = value ?? null;
      }

      // Handle checkbox_number type - store both checkbox and marks in remarks
      if (col.type === 'checkbox_number') {
        // Store the checkbox boolean in remarks too
        remarksData[col.key] = value ?? null;
        
        const marksKey = col.key + '_marks';
        const marksValue = editedData[marksKey];
        const numericMarks = marksValue !== undefined && marksValue !== null && marksValue !== '' ? Number(marksValue) : null;
        
        if (nativeColumns.includes(marksKey)) {
          updatePayload[marksKey] = numericMarks;
        } else {
          dynamicData[marksKey] = numericMarks;
          // Also store in remarks as fallback
          remarksData[marksKey] = numericMarks;
        }
      }

      // For number type non-native columns, also store in remarks
      if (col.type === 'number' && !nativeColumns.includes(col.key)) {
        remarksData[col.key] = value !== undefined && value !== null && value !== '' ? Number(value) : null;
      }
    });

    // Store remarks data as JSON string
    updatePayload.remarks = JSON.stringify(remarksData);

    // Try with dynamic_data first
    updatePayload.dynamic_data = dynamicData;

    let { error } = await supabase
      .from('student_progress')
      .update(updatePayload)
      .eq('id', editingRow);

    // If update fails due to dynamic_data column not existing, retry without it
    if (error && updatePayload.dynamic_data) {
      console.warn("Update with dynamic_data failed, retrying without:", error.message);
      const { dynamic_data, ...payloadWithoutDynamic } = updatePayload;
      const retryResult = await supabase
        .from('student_progress')
        .update(payloadWithoutDynamic)
        .eq('id', editingRow);
      error = retryResult.error;
    }

    if (error) {
      console.error("Update error:", error);
      toast({
        title: "Error",
        description: `Failed to update record: ${error.message}`,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Record updated successfully",
      });
      loadProgressData(selectedSubject);
      setEditingRow(null);
      setEditedData({});
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return;

    const { error } = await supabase
      .from('student_progress')
      .delete()
      .eq('id', id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete record",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Record deleted successfully",
      });
      loadProgressData(selectedSubject);
    }
  };

  // Auto-populate student records when filters change
  const autoPopulateRecords = async (subjectId: string) => {
    if (!subjectId) return;
    
    // Get students in this department
    let query = supabase
      .from('students')
      .select('id')
      .order('roll_number');
    
    if (departmentId) {
      query = query.eq('department_id', departmentId);
    }
    
    const { data: deptStudents } = await query;
    if (!deptStudents || deptStudents.length === 0) return;

    // Get existing records for this subject
    const { data: existingRecords } = await supabase
      .from('student_progress')
      .select('student_id')
      .eq('subject_id', subjectId);
    
    const existingIds = new Set((existingRecords || []).map(r => r.student_id));
    
    // Insert records for students that don't have one yet
    const newRecords = deptStudents
      .filter(s => !existingIds.has(s.id))
      .map(s => ({
        student_id: s.id,
        subject_id: subjectId,
      }));
    
    if (newRecords.length > 0) {
      const { error } = await supabase
        .from('student_progress')
        .insert(newRecords);
      
      if (error) {
        console.error("Auto-populate error:", error);
      }
    }
  };

  // Column management handlers
  const openAddColumnDialog = (category: 'assignments' | 'internals') => {
    setColumnDialogMode('add');
    setEditingColumn(null);
    setNewColumnName("");
    setNewColumnType(category === 'internals' ? 'number' : 'checkbox_number');
    setColumnCategory(category);
    setNewColumnMaxMarks(50);
    setIsColumnDialogOpen(true);
  };

  const openEditColumnDialog = (column: ColumnConfig) => {
    setColumnDialogMode('edit');
    setEditingColumn(column);
    setNewColumnName(column.label);
    setNewColumnType(column.type);
    setColumnCategory(column.category);
    setNewColumnMaxMarks(column.maxMarks || 50);
    setIsColumnDialogOpen(true);
  };

  const handleColumnSubmit = async () => {
    if (!newColumnName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a column name",
        variant: "destructive",
      });
      return;
    }

    if (columnDialogMode === 'add') {
      const key = newColumnName.toLowerCase().replace(/\s+/g, '_');
      const success = await addColumn({
        key,
        label: newColumnName,
        category: columnCategory,
        type: newColumnType,
        maxMarks: (newColumnType === 'number' || newColumnType === 'checkbox_number') ? newColumnMaxMarks : undefined,
      });
      if (success) {
        setIsColumnDialogOpen(false);
        resetColumnForm();
      }
    } else if (columnDialogMode === 'edit' && editingColumn?.id) {
      const success = await updateColumn(editingColumn.id, {
        label: newColumnName,
        maxMarks: (newColumnType === 'number' || newColumnType === 'checkbox_number') ? newColumnMaxMarks : undefined,
      });
      if (success) {
        setIsColumnDialogOpen(false);
        resetColumnForm();
      }
    }
  };

  const handleDeleteColumn = async (column: ColumnConfig) => {
    if (!column.id) {
      toast({
        title: "Error",
        description: "Cannot delete this column",
        variant: "destructive",
      });
      return;
    }

    if (!confirm(`Are you sure you want to delete the "${column.label}" column? This action cannot be undone.`)) {
      return;
    }

    await deleteColumn(column.id);
  };

  const resetColumnForm = () => {
    setNewColumnName("");
    setNewColumnType('checkbox_number');
    setNewColumnMaxMarks(50);
    setEditingColumn(null);
  };

  const calculateCompletionRate = (progress: StudentProgress) => {
    const remarksData = parseRemarksData(progress.remarks);
    const completed = assignmentColumns.filter(col => {
      const value = progress[col.key] ?? progress.dynamic_data?.[col.key] ?? remarksData[col.key];
      return value === true;
    }).length;
    
    return assignmentColumns.length > 0 
      ? Math.round((completed / assignmentColumns.length) * 100) 
      : 0;
  };

  // Get value from progress (check native, dynamic_data, then remarks JSON)
  const getProgressValue = (progress: StudentProgress, key: string) => {
    const native = progress[key];
    if (native !== undefined && native !== null) return native;
    const dynamic = progress.dynamic_data?.[key];
    if (dynamic !== undefined && dynamic !== null) return dynamic;
    // Fallback: check remarks JSON
    const remarksData = parseRemarksData(progress.remarks);
    return remarksData[key] ?? null;
  };

  // Filter progress data by year and section
  const filteredProgressData = progressData.filter(p => {
    const matchesYear = selectedYear === "all" || p.students?.year_of_study?.toString() === selectedYear;
    const matchesSection = selectedSection === "all" || p.students?.section === selectedSection;
    return matchesYear && matchesSection;
  });

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AdminSidebar />
        
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            showAvatar={false}
            showBackButton
            onSignOut={handleSignOut}
          />

          <main className="flex-1 overflow-auto p-8">
            <div className="container mx-auto max-w-7xl">
              <div className="mb-8">
                <h2 className="text-3xl font-bold mb-2">Student Records</h2>
                <p className="text-muted-foreground">
                  {currentDepartment 
                    ? `Manage student records for ${currentDepartment.name} department`
                    : "Manage student attendance and performance records"}
                </p>
              </div>

              {/* Filters */}
              <Card className="mb-6">
                <CardHeader>
                  <CardTitle className="text-lg">Filters</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col md:flex-row gap-4">
                    <div className="flex-1">
                      <Label className="text-xs text-muted-foreground">Subject</Label>
                      <Popover open={subjectSearchOpen} onOpenChange={setSubjectSearchOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={subjectSearchOpen}
                            className="w-full justify-between mt-1"
                          >
                            {selectedSubject
                              ? (() => {
                                  const s = subjects.find(s => s.id === selectedSubject);
                                  return s ? `${s.code} - ${s.name}` : "Select a subject";
                                })()
                              : "Select a subject"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[400px] p-0">
                          <Command>
                            <CommandInput placeholder="Search by code or name..." />
                            <CommandList>
                              <CommandEmpty>No subjects found.</CommandEmpty>
                              <CommandGroup>
                                {subjects.map((subject) => (
                                  <CommandItem
                                    key={subject.id}
                                    value={`${subject.code} ${subject.name}`}
                                    onSelect={() => {
                                      setSelectedSubject(subject.id);
                                      setSubjectSearchOpen(false);
                                    }}
                                  >
                                    <Check className={cn("mr-2 h-4 w-4", selectedSubject === subject.id ? "opacity-100" : "opacity-0")} />
                                    {subject.code} - {subject.name}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="w-full md:w-40">
                      <Label className="text-xs text-muted-foreground">Year</Label>
                      <Select value={selectedYear} onValueChange={setSelectedYear}>
                        <SelectTrigger className="mt-1">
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
                    <div className="w-full md:w-40">
                      <Label className="text-xs text-muted-foreground">Section (Optional)</Label>
                      <Select value={selectedSection} onValueChange={setSelectedSection}>
                        <SelectTrigger className="mt-1">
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
                </CardContent>
              </Card>

              {/* Records Tabs */}
              <Card>
                <Tabs defaultValue="assignments" className="w-full">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <TabsList className="grid w-full max-w-lg grid-cols-3">
                      <TabsTrigger value="assignments">
                        <ClipboardList className="h-4 w-4 mr-2" />
                        Assignments
                      </TabsTrigger>
                      <TabsTrigger value="internals">
                        <TrendingUp className="h-4 w-4 mr-2" />
                        Internal Marks
                      </TabsTrigger>
                      <TabsTrigger value="attendance">
                        <Calendar className="h-4 w-4 mr-2" />
                        Attendance
                      </TabsTrigger>
                    </TabsList>
                    <div className="flex gap-2">
                    </div>
                  </CardHeader>

                  <CardContent>
                    {loading || columnsLoading ? (
                      <div className="p-12 text-center">
                        <p className="text-muted-foreground">Loading records...</p>
                      </div>
                    ) : filteredProgressData.length === 0 ? (
                      <div className="p-12 text-center">
                        <p className="text-lg font-medium mb-2">No records found</p>
                        <p className="text-sm text-muted-foreground">Add a new record or adjust your filters</p>
                      </div>
                    ) : (
                      <>
                        <TabsContent value="assignments">
                          <div className="mb-4 flex justify-end">
                            <Button variant="outline" size="sm" onClick={() => openAddColumnDialog('assignments')}>
                              <Plus className="h-4 w-4 mr-2" />
                              Add Column
                            </Button>
                          </div>
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Roll No.</TableHead>
                                  <TableHead>Name</TableHead>
                                  {assignmentColumns.map(col => (
                                    <TableHead key={col.key} className="relative group">
                                      <div className="flex flex-col">
                                        <div className="flex items-center gap-1">
                                          {col.label}
                                          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-5 w-5"
                                              onClick={() => openEditColumnDialog(col)}
                                            >
                                              <Pencil className="h-3 w-3" />
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-5 w-5 text-destructive"
                                              onClick={() => handleDeleteColumn(col)}
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </Button>
                                          </div>
                                        </div>
                                        {(col.type === 'checkbox_number' || col.type === 'number') && col.maxMarks && (
                                          <span className="text-xs text-muted-foreground">Max: {col.maxMarks}</span>
                                        )}
                                      </div>
                                    </TableHead>
                                  ))}
                                  <TableHead>Completion</TableHead>
                                  <TableHead>Actions</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {filteredProgressData.map((progress) => (
                                  <TableRow key={progress.id}>
                                    <TableCell className="font-medium">{progress.students?.roll_number}</TableCell>
                                    <TableCell>{progress.students?.full_name}</TableCell>
                                    {assignmentColumns.map(col => (
                                      <TableCell key={col.key}>
                                        {editingRow === progress.id ? (
                                          col.type === 'checkbox_number' ? (
                                            <div className="flex items-center gap-3">
                                              <Checkbox
                                                checked={editedData[col.key] || false}
                                                onCheckedChange={(checked) => 
                                                  setEditedData({...editedData, [col.key]: checked})
                                                }
                                              />
                                              <Input
                                                type="number"
                                                min={0}
                                                max={col.maxMarks || 100}
                                                value={editedData[col.key + '_marks'] ?? ""}
                                                onChange={(e) => {
                                                  const val = e.target.value ? parseInt(e.target.value) : null;
                                                  if (val !== null && col.maxMarks && val > col.maxMarks) {
                                                    toast({
                                                      title: "Invalid marks",
                                                      description: `Marks cannot exceed ${col.maxMarks}`,
                                                      variant: "destructive",
                                                    });
                                                    return;
                                                  }
                                                  setEditedData({...editedData, [col.key + '_marks']: val});
                                                }}
                                                className="w-20"
                                                placeholder="Marks"
                                              />
                                            </div>
                                          ) : col.type === 'number' ? (
                                            <Input
                                              type="number"
                                              min={0}
                                              max={col.maxMarks || 100}
                                              value={editedData[col.key] ?? ""}
                                              onChange={(e) => {
                                                const val = e.target.value ? parseInt(e.target.value) : null;
                                                if (val !== null && col.maxMarks && val > col.maxMarks) {
                                                  toast({
                                                    title: "Invalid marks",
                                                    description: `Marks cannot exceed ${col.maxMarks}`,
                                                    variant: "destructive",
                                                  });
                                                  return;
                                                }
                                                setEditedData({...editedData, [col.key]: val});
                                              }}
                                              className="w-20"
                                              placeholder="Marks"
                                            />
                                          ) : (
                                            <Checkbox
                                              checked={editedData[col.key] || false}
                                              onCheckedChange={(checked) => 
                                                setEditedData({...editedData, [col.key]: checked})
                                              }
                                            />
                                          )
                                        ) : (
                                          col.type === 'checkbox_number' ? (
                                            <div className="flex items-center gap-2">
                                              <Badge variant={getProgressValue(progress, col.key) ? "default" : "secondary"} className="min-w-[28px] justify-center">
                                                {getProgressValue(progress, col.key) ? "✓" : "✗"}
                                              </Badge>
                                              <span className="text-sm whitespace-nowrap">
                                                {getProgressValue(progress, col.key + '_marks') ?? "-"}
                                                {col.maxMarks && <span className="text-xs text-muted-foreground">/{col.maxMarks}</span>}
                                              </span>
                                            </div>
                                          ) : col.type === 'number' ? (
                                            <span className="text-sm">
                                              {getProgressValue(progress, col.key) ?? "N/A"}
                                              {getProgressValue(progress, col.key) != null && col.maxMarks && (
                                                <span className="text-xs text-muted-foreground">/{col.maxMarks}</span>
                                              )}
                                            </span>
                                          ) : (
                                            <Badge variant={getProgressValue(progress, col.key) ? "default" : "secondary"}>
                                              {getProgressValue(progress, col.key) ? "✓" : "✗"}
                                            </Badge>
                                          )
                                        )}
                                      </TableCell>
                                    ))}
                                    <TableCell>
                                      <Badge variant={calculateCompletionRate(progress) >= 70 ? "default" : "destructive"}>
                                        {calculateCompletionRate(progress)}%
                                      </Badge>
                                    </TableCell>
                                    <TableCell>
                                      <div className="flex gap-1">
                                        {editingRow === progress.id ? (
                                          <>
                                            <Button variant="ghost" size="icon" onClick={handleSaveEdit}>
                                              <Save className="h-4 w-4 text-green-600" />
                                            </Button>
                                            <Button variant="ghost" size="icon" onClick={handleCancelEdit}>
                                              <X className="h-4 w-4" />
                                            </Button>
                                          </>
                                        ) : (
                                          <>
                                            <Button variant="ghost" size="icon" onClick={() => handleEdit(progress)}>
                                              <Edit className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" onClick={() => handleDelete(progress.id)}>
                                              <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                          </>
                                        )}
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TabsContent>

                        <TabsContent value="internals">
                          <div className="mb-4 flex justify-end">
                            <Button variant="outline" size="sm" onClick={() => openAddColumnDialog('internals')}>
                              <Plus className="h-4 w-4 mr-2" />
                              Add Column
                            </Button>
                          </div>
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Roll No.</TableHead>
                                  <TableHead>Name</TableHead>
                                  {internalColumns.map(col => (
                                    <TableHead key={col.key} className="relative group">
                                      <div className="flex flex-col">
                                        <div className="flex items-center gap-1">
                                          {col.label}
                                          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-5 w-5"
                                              onClick={() => openEditColumnDialog(col)}
                                            >
                                              <Pencil className="h-3 w-3" />
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-5 w-5 text-destructive"
                                              onClick={() => handleDeleteColumn(col)}
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </Button>
                                          </div>
                                        </div>
                                        {col.maxMarks && (
                                          <span className="text-xs text-muted-foreground">Max: {col.maxMarks}</span>
                                        )}
                                      </div>
                                    </TableHead>
                                  ))}
                                  <TableHead>Actions</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {filteredProgressData.map((progress) => {
                                  return (
                                    <TableRow key={progress.id}>
                                      <TableCell className="font-medium">{progress.students?.roll_number}</TableCell>
                                      <TableCell>{progress.students?.full_name}</TableCell>
                                      {internalColumns.map(col => {
                                        const maxMarks = col.maxMarks || 100;
                                        const value = getProgressValue(progress, col.key);
                                        return (
                                          <TableCell key={col.key}>
                                            {editingRow === progress.id ? (
                                              <Input
                                                type="number"
                                                min={0}
                                                max={maxMarks}
                                                value={editedData[col.key] ?? ""}
                                                onChange={(e) => {
                                                  const val = e.target.value ? parseInt(e.target.value) : null;
                                                  if (val !== null && val > maxMarks) {
                                                    toast({
                                                      title: "Invalid marks",
                                                      description: `Marks cannot exceed ${maxMarks}`,
                                                      variant: "destructive",
                                                    });
                                                    return;
                                                  }
                                                  setEditedData({
                                                    ...editedData, 
                                                    [col.key]: val
                                                  });
                                                }}
                                                className="w-20"
                                              />
                                            ) : (
                                              <span>
                                                {value ?? "N/A"}
                                                {value !== null && value !== undefined && col.maxMarks && (
                                                  <span className="text-muted-foreground text-xs">/{col.maxMarks}</span>
                                                )}
                                              </span>
                                            )}
                                          </TableCell>
                                        );
                                      })}
                                      <TableCell>
                                        <div className="flex gap-1">
                                          {editingRow === progress.id ? (
                                            <>
                                              <Button variant="ghost" size="icon" onClick={handleSaveEdit}>
                                                <Save className="h-4 w-4 text-green-600" />
                                              </Button>
                                              <Button variant="ghost" size="icon" onClick={handleCancelEdit}>
                                                <X className="h-4 w-4" />
                                              </Button>
                                            </>
                                          ) : (
                                            <>
                                              <Button variant="ghost" size="icon" onClick={() => handleEdit(progress)}>
                                                <Edit className="h-4 w-4" />
                                              </Button>
                                              <Button variant="ghost" size="icon" onClick={() => handleDelete(progress.id)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                              </Button>
                                            </>
                                          )}
                                        </div>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>
                        </TabsContent>

                        <TabsContent value="attendance">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Roll No.</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Attendance Percentage</TableHead>
                                <TableHead>Status</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filteredProgressData.map((progress) => {
                                const attendance = calculateAttendancePercentage(progress.student_id);
                                const status = attendance >= 75 ? "Good" : attendance >= 65 ? "Warning" : "Critical";
                                const variant = attendance >= 75 ? "default" : attendance >= 65 ? "secondary" : "destructive";
                                
                                return (
                                  <TableRow key={progress.id}>
                                    <TableCell className="font-medium">{progress.students?.roll_number}</TableCell>
                                    <TableCell>{progress.students?.full_name}</TableCell>
                                    <TableCell>{attendance}%</TableCell>
                                    <TableCell>
                                      <Badge variant={variant}>{status}</Badge>
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </TabsContent>
                      </>
                    )}
                  </CardContent>
                </Tabs>
              </Card>
            </div>
          </main>
        </div>
      </div>

      {/* Column Management Dialog */}
      <Dialog open={isColumnDialogOpen} onOpenChange={setIsColumnDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {columnDialogMode === 'add' ? 'Add New Column' : 'Edit Column'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Column Name</Label>
              <Input
                value={newColumnName}
                onChange={(e) => setNewColumnName(e.target.value)}
                placeholder="e.g., Assignment 5"
                className="mt-1"
              />
            </div>
            
            {columnDialogMode === 'add' && columnCategory === 'assignments' && (
              <>
                <div>
                  <Label>Type</Label>
                  <Select value={newColumnType} onValueChange={(v) => setNewColumnType(v as 'boolean' | 'number' | 'checkbox_number')}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="boolean">Checkbox (Yes/No)</SelectItem>
                      <SelectItem value="number">Number</SelectItem>
                      <SelectItem value="checkbox_number">Checkbox & Number</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            
            {(newColumnType === 'number' || newColumnType === 'checkbox_number') && (
              <div>
                <Label>Maximum Marks</Label>
                <Input
                  type="number"
                  min={1}
                  value={newColumnMaxMarks}
                  onChange={(e) => setNewColumnMaxMarks(parseInt(e.target.value) || 50)}
                  placeholder="e.g., 50"
                  className="mt-1"
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsColumnDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleColumnSubmit}>
              {columnDialogMode === 'add' ? 'Add Column' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
};

export default AdminStudentRecords;
