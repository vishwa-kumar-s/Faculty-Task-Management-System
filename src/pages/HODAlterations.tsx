import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { HODSidebar } from "@/components/HODSidebar";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Clock, Calendar, User, CheckCircle, XCircle, ArrowUpDown, HandshakeIcon, Plus } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Profile {
  id: string;
  full_name: string;
  email: string;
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
  faculty: { full_name: string };
  absent_faculty: { full_name: string };
  subjects: { name: string; code: string };
  class_year?: number | null;
  class_section?: string | null;
  class_department_id?: string | null;
  is_manual?: boolean;
}

const HODAlterations = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [alterations, setAlterations] = useState<Alteration[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [faculty, setFaculty] = useState<Profile[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [showManualAlterations, setShowManualAlterations] = useState(false);
  const [isManualDialogOpen, setIsManualDialogOpen] = useState(false);
  const [manualFormData, setManualFormData] = useState({
    altered_faculty_id: "",
    altering_faculty_id: "",
    subject_id: "",
    date: new Date().toISOString().split('T')[0],
    period_number: "1",
    class_year: "",
    class_section: "",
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

      // Check if user is HOD by looking in hod_details table
      const { data: hodDetails } = await sb
        .from('hod_details')
        .select('id, department_id, departments(name, code)')
        .eq('profile_id', session.user.id)
        .maybeSingle();

      if (!hodDetails) {
        const { data: adminRole } = await sb
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .eq('role', 'admin')
          .maybeSingle();

        if (adminRole) navigate('/admin');
        else navigate('/faculty');
        return;
      }

      const { data: profileData } = await sb
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!hodDetails.department_id) {
        toast({
          title: "Department Not Assigned",
          description: "Please contact administrator to assign your department.",
          variant: "destructive",
        });
        return;
      }

      setProfile({ ...profileData, department_id: hodDetails.department_id, departments: hodDetails.departments });
      fetchData(hodDetails.department_id);
    };
    checkAuth();

    // Real-time subscription
    const channel = supabase
      .channel('hod-alterations-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alterations' }, () => {
        if (profile?.department_id) {
          fetchAlterations(profile.department_id);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [navigate]);

  const fetchData = async (departmentId: string) => {
    await Promise.all([
      fetchSubjects(),
      fetchFaculty(departmentId),
      fetchAlterations(departmentId),
    ]);
  };

  const fetchSubjects = async () => {
    const { data } = await sb
      .from("subjects")
      .select("id, name, code")
      .order("name");
    setSubjects(data || []);
  };

  const fetchFaculty = async (departmentId: string) => {
    const { data } = await sb
      .from("profiles")
      .select("id, full_name, email")
      .eq("role", "faculty")
      .eq("department_id", departmentId)
      .order("full_name");
    setFaculty(data || []);
  };

  const fetchAlterations = async (departmentId: string) => {
    setIsLoading(true);
    
    // Get faculty IDs in this department
    const { data: facultyList } = await sb
      .from("profiles")
      .select("id")
      .eq("role", "faculty")
      .eq("department_id", departmentId);

    const facultyIds = (facultyList || []).map((f: any) => f.id);

    if (facultyIds.length === 0) {
      setAlterations([]);
      setIsLoading(false);
      return;
    }

    const { data, error } = await sb
      .from("alterations")
      .select(`
        *,
        faculty:profiles!alterations_faculty_id_fkey(full_name),
        absent_faculty:profiles!alterations_absent_faculty_id_fkey(full_name),
        subjects(name, code)
      `)
      .or(`faculty_id.in.(${facultyIds.join(',')}),absent_faculty_id.in.(${facultyIds.join(',')})`)
      .order("created_at", { ascending: false });
    
    if (error) {
      console.error("Error fetching alterations:", error);
    } else {
      setAlterations(data || []);
    }
    setIsLoading(false);
  };

  const updateStatus = async (id: string, newStatus: string) => {
    const alteration = alterations.find(a => a.id === id);
    
    const { error } = await sb
      .from("alterations")
      .update({ 
        status: newStatus,
        approved_by: profile?.id,
        approved_at: new Date().toISOString()
      })
      .eq("id", id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to update status",
        variant: "destructive",
      });
    } else {
      if (alteration) {
        const { data: facultyData } = await sb
          .from("alterations")
          .select("faculty_id, date")
          .eq("id", id)
          .single();

        if (facultyData) {
          await sb.from("notifications").insert({
            user_id: facultyData.faculty_id,
            title: `Alteration Request ${newStatus.charAt(0).toUpperCase() + newStatus.slice(1)}`,
            message: `Your alteration request for ${facultyData.date} has been ${newStatus}`,
            type: newStatus === "approved" ? "success" : "warning",
            link: "/faculty/alterations"
          });
        }
      }

      toast({
        title: "Success",
        description: `Alteration ${newStatus}`,
      });
      if (profile?.department_id) fetchAlterations(profile.department_id);
    }
  };

  const handleManualAlterationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!manualFormData.altered_faculty_id || !manualFormData.altering_faculty_id || 
        !manualFormData.date || !manualFormData.period_number || !manualFormData.subject_id || 
        !manualFormData.class_year) {
      toast({
        title: "Validation Error",
        description: "Please fill all mandatory fields",
        variant: "destructive",
      });
      return;
    }

    if (manualFormData.altered_faculty_id === manualFormData.altering_faculty_id) {
      toast({
        title: "Validation Error",
        description: "Altered faculty and altering faculty cannot be the same",
        variant: "destructive",
      });
      return;
    }

    const sectionPart = manualFormData.class_section ? ` - Section ${manualFormData.class_section}` : '';
    const classInfo = `Year ${manualFormData.class_year}${sectionPart}`;
    const deptInfo = profile?.departments?.code || "Dept";
    const fullRemarks = manualFormData.remarks 
      ? `[MANUAL] ${manualFormData.remarks} | Class: ${classInfo} (${deptInfo})`
      : `[MANUAL] Class: ${classInfo} (${deptInfo})`;

    const { error } = await sb
      .from("alterations")
      .insert({
        faculty_id: manualFormData.altered_faculty_id,
        absent_faculty_id: manualFormData.altering_faculty_id,
        subject_id: manualFormData.subject_id,
        date: manualFormData.date,
        period_number: parseInt(manualFormData.period_number),
        classroom: manualFormData.classroom || null,
        remarks: fullRemarks,
        status: "approved",
        approved_by: profile?.id,
        approved_at: new Date().toISOString(),
      });

    if (error) {
      console.error("Error creating manual alteration:", error);
      toast({
        title: "Error",
        description: "Failed to create manual alteration",
        variant: "destructive",
      });
    } else {
      const alteredFaculty = faculty.find(f => f.id === manualFormData.altered_faculty_id);
      const alteringFaculty = faculty.find(f => f.id === manualFormData.altering_faculty_id);
      const subject = subjects.find(s => s.id === manualFormData.subject_id);

      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 1);
      const expiryTimestamp = expiryDate.getTime();

      await sb.from("notifications").insert({
        user_id: manualFormData.altered_faculty_id,
        title: "Manual Alteration Assigned",
        message: `[EXPIRES:${expiryTimestamp}] HOD has assigned ${alteringFaculty?.full_name} to take your class (${subject?.name}) on ${manualFormData.date}, Period ${manualFormData.period_number}`,
        type: "alert",
        link: "/faculty/alteration"
      });

      await sb.from("notifications").insert({
        user_id: manualFormData.altering_faculty_id,
        title: "Manual Alteration Assigned",
        message: `[EXPIRES:${expiryTimestamp}] HOD has assigned you to take ${alteredFaculty?.full_name}'s class (${subject?.name}) on ${manualFormData.date}, Period ${manualFormData.period_number}`,
        type: "alert",
        link: "/faculty/alteration"
      });

      toast({
        title: "Success",
        description: "Manual alteration created and notifications sent",
      });
      
      setIsManualDialogOpen(false);
      setManualFormData({
        altered_faculty_id: "",
        altering_faculty_id: "",
        subject_id: "",
        date: new Date().toISOString().split('T')[0],
        period_number: "1",
        class_year: "",
        class_section: "",
        classroom: "",
        remarks: "",
      });
      if (profile?.department_id) fetchAlterations(profile.department_id);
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

  const regularAlterations = alterations.filter(a => !a.remarks?.includes('[MANUAL]'));
  const manualAlterationsList = alterations.filter(a => a.remarks?.includes('[MANUAL]'));

  const filteredAlterations = statusFilter === "all" 
    ? regularAlterations 
    : regularAlterations.filter(a => a.status === statusFilter);

  const pendingCount = regularAlterations.filter(a => a.status === "pending").length;
  const approvedCount = regularAlterations.filter(a => a.status === "approved").length;
  const rejectedCount = regularAlterations.filter(a => a.status === "rejected").length;

  const displayedAlterations = filteredAlterations.slice(0, 10);
  const displayedManualAlterations = manualAlterationsList.slice(0, 10);

  const parseClassInfoFromRemarks = (remarks: string | null) => {
    if (!remarks) return { year: "-", section: "-", dept: "-" };
    
    const classMatch = remarks.match(/Class: Year (\d)(?: - Section ([A-Z]))? \(([^)]+)\)/);
    if (classMatch) {
      return {
        year: classMatch[1] ? `Year ${classMatch[1]}` : "-",
        section: classMatch[2] || "-",
        dept: classMatch[3] || "-"
      };
    }
    return { year: "-", section: "-", dept: "-" };
  };

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <HODSidebar />
        
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            showAvatar
            showBackButton
            onSignOut={handleSignOut}
            userName={profile.full_name}
            userRole="Head of Department"
            profilePhotoUrl={profile.profile_photo_url}
            onBackClick={showManualAlterations ? () => setShowManualAlterations(false) : undefined}
            onProfileClick={() => navigate('/hod/profile')}
          />

          <main className="flex-1 overflow-auto p-8">
            <div className="max-w-7xl mx-auto">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold">Manage Alterations</h2>
                  <p className="text-muted-foreground">{profile.departments?.name} Department</p>
                </div>
                <div className="flex items-center gap-2">
                  {!showManualAlterations && (
                    <Button 
                      variant="outline"
                      onClick={() => setShowManualAlterations(true)}
                    >
                      <HandshakeIcon className="h-4 w-4 mr-2" />
                      Manual Alterations
                    </Button>
                  )}
                  {!showManualAlterations && (
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-[180px]">
                        <ArrowUpDown className="h-4 w-4 mr-2" />
                        <SelectValue placeholder="Filter by status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="approved">Approved</SelectItem>
                        <SelectItem value="rejected">Rejected</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>
              
              {!showManualAlterations ? (
                <>
                  <div className="grid gap-6 mb-6 md:grid-cols-4">
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Total Alterations</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{regularAlterations.length}</div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-yellow-600">Pending</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{pendingCount}</div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-green-600">Approved</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{approvedCount}</div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-red-600">Rejected</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{rejectedCount}</div>
                      </CardContent>
                    </Card>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle>Department Alterations</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {isLoading ? (
                        <div className="text-center py-8 text-muted-foreground">Loading...</div>
                      ) : filteredAlterations.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                          No alterations found.
                        </div>
                      ) : (
                        <ScrollArea className="h-[500px]">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Period</TableHead>
                                <TableHead>Altered Faculty</TableHead>
                                <TableHead>Altering Faculty</TableHead>
                                <TableHead>Subject</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {displayedAlterations.map((alteration) => (
                                <TableRow key={alteration.id}>
                                  <TableCell>
                                    <div className="flex items-center gap-2">
                                      <Calendar className="h-4 w-4 text-muted-foreground" />
                                      {new Date(alteration.date).toLocaleDateString()}
                                    </div>
                                  </TableCell>
                                  <TableCell>{alteration.period_number}</TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-2">
                                      <User className="h-4 w-4 text-muted-foreground" />
                                      {alteration.faculty?.full_name}
                                    </div>
                                  </TableCell>
                                  <TableCell>{alteration.absent_faculty?.full_name}</TableCell>
                                  <TableCell>{alteration.subjects?.name}</TableCell>
                                  <TableCell>{getStatusBadge(alteration.status)}</TableCell>
                                  <TableCell>
                                    {alteration.status === "pending" && (
                                      <div className="flex gap-2">
                                        <Button
                                          size="sm"
                                          onClick={() => updateStatus(alteration.id, "approved")}
                                        >
                                          <CheckCircle className="h-4 w-4 mr-1" />
                                          Approve
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="destructive"
                                          onClick={() => updateStatus(alteration.id, "rejected")}
                                        >
                                          <XCircle className="h-4 w-4 mr-1" />
                                          Reject
                                        </Button>
                                      </div>
                                    )}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </ScrollArea>
                      )}
                    </CardContent>
                  </Card>
                </>
              ) : (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <HandshakeIcon className="h-5 w-5" />
                      Manual Alterations
                    </CardTitle>
                    <Dialog open={isManualDialogOpen} onOpenChange={setIsManualDialogOpen}>
                      <DialogTrigger asChild>
                        <Button>
                          <Plus className="h-4 w-4 mr-2" />
                          Create Manual Alteration
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-lg">
                        <DialogHeader>
                          <DialogTitle>Create Manual Alteration</DialogTitle>
                        </DialogHeader>
                        <form onSubmit={handleManualAlterationSubmit} className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label>Altered Faculty *</Label>
                              <Select
                                value={manualFormData.altered_faculty_id}
                                onValueChange={(v) => setManualFormData({ ...manualFormData, altered_faculty_id: v })}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  {faculty.map((f) => (
                                    <SelectItem key={f.id} value={f.id}>{f.full_name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label>Altering Faculty *</Label>
                              <Select
                                value={manualFormData.altering_faculty_id}
                                onValueChange={(v) => setManualFormData({ ...manualFormData, altering_faculty_id: v })}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  {faculty.map((f) => (
                                    <SelectItem key={f.id} value={f.id}>{f.full_name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div>
                            <Label>Subject *</Label>
                            <Select
                              value={manualFormData.subject_id}
                              onValueChange={(v) => setManualFormData({ ...manualFormData, subject_id: v })}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select subject" />
                              </SelectTrigger>
                              <SelectContent>
                                {subjects.map((s) => (
                                  <SelectItem key={s.id} value={s.id}>{s.name} ({s.code})</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label>Date *</Label>
                              <Input
                                type="date"
                                value={manualFormData.date}
                                onChange={(e) => setManualFormData({ ...manualFormData, date: e.target.value })}
                              />
                            </div>
                            <div>
                              <Label>Period *</Label>
                              <Select
                                value={manualFormData.period_number}
                                onValueChange={(v) => setManualFormData({ ...manualFormData, period_number: v })}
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
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label>Year *</Label>
                              <Select
                                value={manualFormData.class_year}
                                onValueChange={(v) => setManualFormData({ ...manualFormData, class_year: v })}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  {[1, 2, 3, 4].map((y) => (
                                    <SelectItem key={y} value={y.toString()}>Year {y}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label>Section</Label>
                              <Select
                                value={manualFormData.class_section}
                                onValueChange={(v) => setManualFormData({ ...manualFormData, class_section: v })}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  {['A', 'B', 'C', 'D'].map((s) => (
                                    <SelectItem key={s} value={s}>Section {s}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div>
                            <Label>Classroom</Label>
                            <Input
                              value={manualFormData.classroom}
                              onChange={(e) => setManualFormData({ ...manualFormData, classroom: e.target.value })}
                              placeholder="e.g., Room 101"
                            />
                          </div>
                          <div>
                            <Label>Remarks</Label>
                            <Textarea
                              value={manualFormData.remarks}
                              onChange={(e) => setManualFormData({ ...manualFormData, remarks: e.target.value })}
                              placeholder="Optional remarks"
                            />
                          </div>
                          <Button type="submit" className="w-full">Create Alteration</Button>
                        </form>
                      </DialogContent>
                    </Dialog>
                  </CardHeader>
                  <CardContent>
                    {displayedManualAlterations.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No manual alterations created yet.
                      </div>
                    ) : (
                      <ScrollArea className="h-[500px]">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Date</TableHead>
                              <TableHead>Period</TableHead>
                              <TableHead>Altered Faculty</TableHead>
                              <TableHead>Altering Faculty</TableHead>
                              <TableHead>Subject</TableHead>
                              <TableHead>Class Info</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {displayedManualAlterations.map((alt) => {
                              const classInfo = parseClassInfoFromRemarks(alt.remarks);
                              return (
                                <TableRow key={alt.id}>
                                  <TableCell>{new Date(alt.date).toLocaleDateString()}</TableCell>
                                  <TableCell>{alt.period_number}</TableCell>
                                  <TableCell>{alt.faculty?.full_name}</TableCell>
                                  <TableCell>{alt.absent_faculty?.full_name}</TableCell>
                                  <TableCell>{alt.subjects?.name}</TableCell>
                                  <TableCell>{classInfo.year} {classInfo.section !== '-' && `- ${classInfo.section}`}</TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default HODAlterations;
