import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Search, Edit, Trash2, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Student {
  id: string;
  full_name: string;
  roll_number: string;
  email: string | null;
  phone: string | null;
  year_of_study: number | null;
  section: string | null;
  department_id: string | null;
  departments: { name: string; } | null;
}

const FacultyViewStudents = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [departmentName, setDepartmentName] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentStudent, setCurrentStudent] = useState<Student | null>(null);
  const [formData, setFormData] = useState({
    full_name: "", roll_number: "", email: "", phone: "", year_of_study: "", section: "",
  });

  const uniqueSections = [...new Set(students.map(s => s.section).filter(Boolean))] as string[];

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }
      const { data: profileData } = await (supabase as any).from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      if (profileData) {
        setProfile(profileData);
        fetchStudents(profileData.department_id);
        if (profileData.department_id) {
          const { data: dept } = await supabase.from('departments').select('name').eq('id', profileData.department_id).single();
          if (dept) setDepartmentName(dept.name);
        }
      }
    };
    checkAuth();
  }, [navigate]);

  const fetchStudents = async (departmentId?: string) => {
    let query = supabase.from("students").select(`*, departments(name)`).order("roll_number");
    if (departmentId) query = query.eq("department_id", departmentId);
    const { data, error } = await query;
    if (error) toast({ title: "Error", description: "Failed to fetch students", variant: "destructive" });
    else setStudents(data || []);
  };

  const handleSignOut = async () => { await supabase.auth.signOut(); navigate('/'); };

  const handleAdd = () => {
    setCurrentStudent(null);
    setFormData({ full_name: "", roll_number: "", email: "", phone: "", year_of_study: "", section: "" });
    setIsDialogOpen(true);
  };

  const handleEdit = (student: Student) => {
    setCurrentStudent(student);
    setFormData({
      full_name: student.full_name, roll_number: student.roll_number,
      email: student.email || "", phone: student.phone || "",
      year_of_study: student.year_of_study?.toString() || "", section: student.section || "",
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const payload = {
      full_name: formData.full_name,
      roll_number: formData.roll_number,
      email: formData.email || null,
      phone: formData.phone || null,
      year_of_study: formData.year_of_study ? parseInt(formData.year_of_study) : null,
      section: formData.section || null,
      department_id: profile?.department_id || null,
    };

    let error: any;
    if (currentStudent) {
      const result = await (supabase as any).from('students').update(payload).eq('id', currentStudent.id).select();
      error = result.error;
    } else {
      const result = await (supabase as any).from('students').insert(payload).select();
      error = result.error;
    }

    if (error) {
      console.error('Student operation error:', error);
      toast({ title: "Error", description: error.message || "Operation failed", variant: "destructive" });
    } else {
      toast({ title: "Success", description: currentStudent ? "Student updated successfully" : "Student added successfully" });
      setIsDialogOpen(false);
      setCurrentStudent(null);
      await fetchStudents(profile?.department_id);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this student?")) return;
    
    const { error } = await (supabase as any).from('students').delete().eq('id', id);

    if (error) {
      console.error('Delete error:', error);
      toast({ title: "Error", description: error.message || "Failed to delete student", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "Student deleted successfully" });
      await fetchStudents(profile?.department_id);
    }
  };

  const filteredStudents = students.filter((student) => {
    const matchesSearch = student.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || student.roll_number.toLowerCase().includes(searchQuery.toLowerCase()) || student.email?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesYear = yearFilter === "all" || student.year_of_study?.toString() === yearFilter;
    const matchesSection = sectionFilter === "all" || student.section === sectionFilter;
    return matchesSearch && matchesYear && matchesSection;
  });

  if (!profile) return null;

  const pageTitle = departmentName ? `Student Details - ${departmentName}` : "Student Details";

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <FacultySidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger userName={profile.full_name} userRole="Faculty Member" profilePhotoUrl={profile.profile_photo_url} onSignOut={handleSignOut} showBackButton onProfileClick={() => navigate('/faculty/profile')} />
          <main className="flex-1 p-8">
            <div className="flex justify-between items-center mb-6">
              <h1 className="text-3xl font-bold">{pageTitle}</h1>
              <Button onClick={handleAdd}><Plus className="h-4 w-4 mr-2" />Add Student</Button>
            </div>
            <div className="mb-6 flex flex-col md:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input placeholder="Search by name, roll number, or email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={yearFilter} onValueChange={setYearFilter}>
                <SelectTrigger className="w-full md:w-40"><SelectValue placeholder="Year" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Years</SelectItem><SelectItem value="1">1st Year</SelectItem><SelectItem value="2">2nd Year</SelectItem><SelectItem value="3">3rd Year</SelectItem><SelectItem value="4">4th Year</SelectItem></SelectContent>
              </Select>
              <Select value={sectionFilter} onValueChange={setSectionFilter}>
                <SelectTrigger className="w-full md:w-40"><SelectValue placeholder="Section" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Sections</SelectItem>{uniqueSections.map(section => (<SelectItem key={section} value={section}>{section}</SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div className="rounded-md border">
              <Table>
                <TableHeader><TableRow><TableHead>Roll Number</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Phone</TableHead><TableHead>Department</TableHead><TableHead>Year</TableHead><TableHead>Section</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {filteredStudents.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell>{student.roll_number}</TableCell><TableCell>{student.full_name}</TableCell><TableCell>{student.email || "N/A"}</TableCell><TableCell>{student.phone || "N/A"}</TableCell><TableCell>{student.departments?.name || "N/A"}</TableCell><TableCell>{student.year_of_study || "N/A"}</TableCell><TableCell>{student.section || "N/A"}</TableCell>
                      <TableCell><div className="flex gap-2"><Button variant="ghost" size="icon" onClick={() => handleEdit(student)}><Edit className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => handleDelete(student.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogContent className="max-w-2xl">
                <DialogHeader><DialogTitle>{currentStudent ? "Edit Student" : "Add Student"}</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label htmlFor="full_name">Full Name *</Label><Input id="full_name" value={formData.full_name} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} required /></div>
                    <div><Label htmlFor="roll_number">Roll Number *</Label><Input id="roll_number" value={formData.roll_number} onChange={(e) => setFormData({ ...formData, roll_number: e.target.value })} required /></div>
                    <div><Label htmlFor="email">Email</Label><Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} /></div>
                    <div><Label htmlFor="phone">Phone</Label><Input id="phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} /></div>
                    <div><Label htmlFor="year_of_study">Year of Study</Label><Select value={formData.year_of_study} onValueChange={(value) => setFormData({ ...formData, year_of_study: value })}><SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger><SelectContent><SelectItem value="1">1st Year</SelectItem><SelectItem value="2">2nd Year</SelectItem><SelectItem value="3">3rd Year</SelectItem><SelectItem value="4">4th Year</SelectItem></SelectContent></Select></div>
                    <div><Label htmlFor="section">Section</Label><Input id="section" value={formData.section} onChange={(e) => setFormData({ ...formData, section: e.target.value })} /></div>
                  </div>
                  <Button type="submit" className="w-full">{currentStudent ? "Update Student" : "Add Student"}</Button>
                </form>
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default FacultyViewStudents;