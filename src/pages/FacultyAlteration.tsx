import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Clock, Calendar, User, CheckCircle, XCircle, ArrowRight, ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Profile {
  id: string;
  full_name: string;
  email: string;
}

interface Department {
  id: string;
  name: string;
  code: string;
}

interface Subject {
  id: string;
  name: string;
  code: string;
}

interface Alteration {
  id: string;
  date: string;
  period_number: number;
  start_time: string | null;
  end_time: string | null;
  classroom: string | null;
  status: string;
  remarks: string | null;
  created_at: string;
  faculty_id: string;
  absent_faculty_id: string;
  profiles: { full_name: string };
  absent_faculty: { full_name: string };
  subjects: { name: string; code: string };
  class_year?: number | null;
  class_section?: string | null;
  class_department_id?: string | null;
}

const FacultyAlteration = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [faculty, setFaculty] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [alterationsRequested, setAlterationsRequested] = useState<Alteration[]>([]);
  const [alterationsDone, setAlterationsDone] = useState<Alteration[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    absent_faculty_id: "",
    subject_id: "",
    date: new Date().toISOString().split('T')[0],
    period_number: "1",
    class_year: "",
    class_section: "",
    class_department_id: "",
    classroom: "",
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
        .single();
      
      if (profileData) {
        setProfile(profileData);
        fetchData(session.user.id);
      }
    };
    checkAuth();

    // Real-time subscription
    const channel = supabase
      .channel('alterations-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alterations' }, () => {
        const session = supabase.auth.getSession();
        session.then(({ data }) => {
          if (data.session) fetchAlterations(data.session.user.id);
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [navigate]);

  const fetchData = async (userId: string) => {
    await Promise.all([
      fetchFaculty(),
      fetchDepartments(),
      fetchSubjects(),
      fetchAlterations(userId),
    ]);
  };

  const fetchFaculty = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("role", "faculty")
      .order("full_name");
    setFaculty(data || []);
  };

  const fetchDepartments = async () => {
    const { data } = await supabase
      .from("departments")
      .select("id, name, code")
      .order("name");
    setDepartments(data || []);
  };

  const fetchSubjects = async () => {
    const { data } = await supabase
      .from("subjects")
      .select("id, name, code")
      .order("name");
    setSubjects(data || []);
  };

  const fetchAlterations = async (userId: string) => {
    // Fetch alterations requested by this faculty (where they are the one making the request)
    const { data: requested } = await supabase
      .from("alterations")
      .select(`
        *,
        profiles!alterations_faculty_id_fkey(full_name),
        absent_faculty:profiles!alterations_absent_faculty_id_fkey(full_name),
        subjects(name, code)
      `)
      .eq("faculty_id", userId)
      .order("created_at", { ascending: false });
    
    // Fetch alterations done by this faculty (where they went for another faculty)
    const { data: done } = await supabase
      .from("alterations")
      .select(`
        *,
        profiles!alterations_faculty_id_fkey(full_name),
        absent_faculty:profiles!alterations_absent_faculty_id_fkey(full_name),
        subjects(name, code)
      `)
      .eq("absent_faculty_id", userId)
      .eq("status", "approved")
      .order("created_at", { ascending: false });
    
    setAlterationsRequested(requested || []);
    setAlterationsDone(done || []);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    // Validate mandatory fields (class_section is now optional)
    if (!formData.date || !formData.period_number || !formData.absent_faculty_id || 
        !formData.subject_id || !formData.class_year || 
        !formData.class_department_id) {
      toast({
        title: "Validation Error",
        description: "Please fill all mandatory fields",
        variant: "destructive",
      });
      return;
    }

    // Build remarks with class info since columns may not exist yet
    const sectionPart = formData.class_section ? ` - Section ${formData.class_section}` : '';
    const classInfo = `Year ${formData.class_year}${sectionPart}`;
    const deptInfo = departments.find(d => d.id === formData.class_department_id)?.code || '';
    const fullRemarks = formData.remarks 
      ? `${formData.remarks} | Class: ${classInfo} (${deptInfo})`
      : `Class: ${classInfo} (${deptInfo})`;

    const { data: insertedAlteration, error } = await supabase
      .from("alterations")
      .insert({
        faculty_id: profile.id,
        absent_faculty_id: formData.absent_faculty_id,
        subject_id: formData.subject_id,
        date: formData.date,
        period_number: parseInt(formData.period_number),
        classroom: formData.classroom || null,
        remarks: fullRemarks,
        status: "pending",
      })
      .select()
      .single();

    if (error) {
      toast({
        title: "Error",
        description: "Failed to submit alteration request",
        variant: "destructive",
      });
    } else {
      // Notify all admins about the new alteration request
      const { data: adminUsers } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin");

      if (adminUsers && adminUsers.length > 0) {
        const notifications = adminUsers.map(admin => ({
          user_id: admin.user_id,
          title: "New Alteration Request",
          message: `${profile.full_name} has requested an alteration for ${formData.date}`,
          type: "info",
          link: "/admin/alterations"
        }));

        await supabase.from("notifications").insert(notifications);
      }

      toast({
        title: "Success",
        description: "Alteration request submitted successfully",
      });
      setIsDialogOpen(false);
      setFormData({
        absent_faculty_id: "",
        subject_id: "",
        date: new Date().toISOString().split('T')[0],
        period_number: "1",
        class_year: "",
        class_section: "",
        class_department_id: "",
        classroom: "",
        remarks: "",
      });
      fetchAlterations(profile.id);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-green-500"><CheckCircle className="h-3 w-3 mr-1" />Approved</Badge>;
      case "rejected":
        return <Badge variant="destructive"><XCircle className="h-3 w-3 mr-1" />Rejected</Badge>;
      default:
        return <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" />Pending</Badge>;
    }
  };

  const getDepartmentName = (deptId: string | null) => {
    if (!deptId) return "-";
    const dept = departments.find(d => d.id === deptId);
    return dept ? dept.name : "-";
  };

  if (!profile) return null;

  const thisMonth = alterationsRequested.filter((a) => 
    new Date(a.date).getMonth() === new Date().getMonth()
  ).length;

  const AlterationCard = ({ alt, type }: { alt: Alteration; type: 'requested' | 'done' }) => (
    <div className="p-4 border rounded-lg hover:bg-muted/50 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">
            {new Date(alt.date).toLocaleDateString()} - Period {alt.period_number}
          </span>
        </div>
        {getStatusBadge(alt.status)}
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <User className="h-3 w-3" />
        <span>
          {type === 'requested' 
            ? `Altering Faculty: ${alt.absent_faculty?.full_name || 'N/A'}`
            : `Requested by: ${alt.profiles?.full_name || 'N/A'}`
          }
        </span>
      </div>
      <p className="text-sm">Subject: {alt.subjects?.name} ({alt.subjects?.code})</p>
      {alt.class_year && alt.class_section && (
        <p className="text-sm text-muted-foreground">
          Class: Year {alt.class_year} - Section {alt.class_section}
        </p>
      )}
      {alt.classroom && <p className="text-sm text-muted-foreground">Room: {alt.classroom}</p>}
      {alt.remarks && <p className="text-sm text-muted-foreground">Note: {alt.remarks}</p>}
    </div>
  );

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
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

          <main className="flex-1 overflow-auto p-8">
            <div className="max-w-6xl mx-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">Alterations</h2>
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="h-4 w-4 mr-2" />
                      Request Alteration
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Request Alteration</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="date">Date*</Label>
                          <Input
                            id="date"
                            type="date"
                            value={formData.date}
                            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="period">Period Number*</Label>
                          <Select
                            value={formData.period_number}
                            onValueChange={(value) => setFormData({ ...formData, period_number: value })}
                            required
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                                <SelectItem key={p} value={p.toString()}>Period {p}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="absent_faculty">Altering Faculty*</Label>
                        <Select
                          value={formData.absent_faculty_id}
                          onValueChange={(value) => setFormData({ ...formData, absent_faculty_id: value })}
                          required
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select faculty" />
                          </SelectTrigger>
                          <SelectContent>
                            {faculty.filter(f => f.id !== profile.id).map((f) => (
                              <SelectItem key={f.id} value={f.id}>{f.full_name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="subject">Subject*</Label>
                        <Select
                          value={formData.subject_id}
                          onValueChange={(value) => setFormData({ ...formData, subject_id: value })}
                          required
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select subject" />
                          </SelectTrigger>
                          <SelectContent>
                            {subjects.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.name} ({s.code})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <Label htmlFor="class_year">Class Year*</Label>
                          <Select
                            value={formData.class_year}
                            onValueChange={(value) => setFormData({ ...formData, class_year: value })}
                            required
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Year" />
                            </SelectTrigger>
                            <SelectContent>
                              {[1, 2, 3, 4].map((y) => (
                                <SelectItem key={y} value={y.toString()}>Year {y}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="class_section">Class Section</Label>
                          <Select
                            value={formData.class_section}
                            onValueChange={(value) => setFormData({ ...formData, class_section: value })}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Section" />
                            </SelectTrigger>
                            <SelectContent>
                              {['A', 'B', 'C', 'D'].map((s) => (
                                <SelectItem key={s} value={s}>Section {s}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="class_department">Class Department*</Label>
                          <Select
                            value={formData.class_department_id}
                            onValueChange={(value) => setFormData({ ...formData, class_department_id: value })}
                            required
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Dept" />
                            </SelectTrigger>
                            <SelectContent>
                              {departments.map((d) => (
                                <SelectItem key={d.id} value={d.id}>{d.code}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="classroom">Classroom</Label>
                        <Input
                          id="classroom"
                          value={formData.classroom}
                          onChange={(e) => setFormData({ ...formData, classroom: e.target.value })}
                          placeholder="e.g., 301"
                        />
                      </div>

                      <div>
                        <Label htmlFor="remarks">Remarks</Label>
                        <Textarea
                          id="remarks"
                          value={formData.remarks}
                          onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                          placeholder="Additional notes..."
                        />
                      </div>

                      <Button type="submit" className="w-full">Submit Request</Button>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
              
              <div className="grid gap-6 mb-6 md:grid-cols-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Total Alterations Requested</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{alterationsRequested.length}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Alterations Done</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{alterationsDone.length}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">This Month</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{thisMonth}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Pending Approval</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {alterationsRequested.filter((a) => a.status === "pending").length}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ArrowRight className="h-5 w-5 text-primary" />
                      Alterations Requested
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {alterationsRequested.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No alterations requested yet.
                      </div>
                    ) : (
                      <ScrollArea className="h-[400px] pr-4">
                        <div className="space-y-3">
                          {alterationsRequested.map((alt) => (
                            <AlterationCard key={alt.id} alt={alt} type="requested" />
                          ))}
                        </div>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ArrowLeft className="h-5 w-5 text-green-500" />
                      Alterations Done
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {alterationsDone.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No alterations done for other faculty yet.
                      </div>
                    ) : (
                      <ScrollArea className="h-[400px] pr-4">
                        <div className="space-y-3">
                          {alterationsDone.map((alt) => (
                            <AlterationCard key={alt.id} alt={alt} type="done" />
                          ))}
                        </div>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default FacultyAlteration;