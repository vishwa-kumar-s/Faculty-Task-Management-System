import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebar } from "@/components/AdminSidebar";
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
  faculty: { full_name: string };
  absent_faculty: { full_name: string };
  subjects: { name: string; code: string };
  class_year?: number | null;
  class_section?: string | null;
  class_department_id?: string | null;
  is_manual?: boolean;
}

const AdminAlterations = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [alterations, setAlterations] = useState<Alteration[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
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
      
      if (profileData?.role !== 'admin') {
        navigate('/');
        return;
      }

      setProfile(profileData);
      fetchData();
    };
    checkAuth();

    // Real-time subscription
    const channel = supabase
      .channel('admin-alterations-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alterations' }, () => {
        fetchAlterations();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [navigate]);

  const fetchData = async () => {
    await Promise.all([
      fetchDepartments(),
      fetchSubjects(),
      fetchFaculty(),
      fetchAlterations(),
    ]);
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

  const fetchFaculty = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("role", "faculty")
      .order("full_name");
    setFaculty(data || []);
  };

  const fetchAlterations = async () => {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("alterations")
      .select(`
        *,
        faculty:profiles!alterations_faculty_id_fkey(full_name),
        absent_faculty:profiles!alterations_absent_faculty_id_fkey(full_name),
        subjects(name, code)
      `)
      .order("created_at", { ascending: false });
    
    if (error) {
      console.error("Error fetching alterations:", error);
    } else {
      setAlterations(data || []);
    }
    setIsLoading(false);
  };

  const getDepartmentName = (deptId: string | null | undefined) => {
    if (!deptId) return "-";
    const dept = departments.find(d => d.id === deptId);
    return dept ? dept.code : "-";
  };

  const updateStatus = async (id: string, newStatus: string) => {
    const alteration = alterations.find(a => a.id === id);
    
    const { error } = await supabase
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
        const { data: facultyData } = await supabase
          .from("alterations")
          .select("faculty_id, date")
          .eq("id", id)
          .single();

        if (facultyData) {
          await supabase.from("notifications").insert({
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
      fetchAlterations();
    }
  };

  const handleManualAlterationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate mandatory fields
    if (!manualFormData.altered_faculty_id || !manualFormData.altering_faculty_id || 
        !manualFormData.date || !manualFormData.period_number || !manualFormData.subject_id || 
        !manualFormData.class_year || !manualFormData.class_department_id) {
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

    // Build remarks with class info and manual indicator
    const sectionPart = manualFormData.class_section ? ` - Section ${manualFormData.class_section}` : '';
    const classInfo = `Year ${manualFormData.class_year}${sectionPart}`;
    const deptInfo = getDepartmentName(manualFormData.class_department_id);
    const fullRemarks = manualFormData.remarks 
      ? `[MANUAL] ${manualFormData.remarks} | Class: ${classInfo} (${deptInfo})`
      : `[MANUAL] Class: ${classInfo} (${deptInfo})`;

    // Insert as a regular alteration with auto-approved status
    // faculty_id = altered faculty, absent_faculty_id = altering faculty
    const { error } = await supabase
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
      // Get faculty names for notification
      const alteredFaculty = faculty.find(f => f.id === manualFormData.altered_faculty_id);
      const alteringFaculty = faculty.find(f => f.id === manualFormData.altering_faculty_id);
      const subject = subjects.find(s => s.id === manualFormData.subject_id);

      // Calculate expiry date (1 day from now) - store in message for tracking
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 1);
      const expiryTimestamp = expiryDate.getTime();

      // Send notification to altered faculty (with expiry timestamp in message for filtering)
      const { error: notif1Error } = await supabase.from("notifications").insert({
        user_id: manualFormData.altered_faculty_id,
        title: "Manual Alteration Assigned",
        message: `[EXPIRES:${expiryTimestamp}] Admin has assigned ${alteringFaculty?.full_name} to take your class (${subject?.name}) on ${manualFormData.date}, Period ${manualFormData.period_number}`,
        type: "alert",
        link: "/faculty/alterations"
      });

      if (notif1Error) {
        console.error("Error creating notification for altered faculty:", notif1Error);
      }

      // Send notification to altering faculty
      const { error: notif2Error } = await supabase.from("notifications").insert({
        user_id: manualFormData.altering_faculty_id,
        title: "Manual Alteration Assigned",
        message: `[EXPIRES:${expiryTimestamp}] Admin has assigned you to take ${alteredFaculty?.full_name}'s class (${subject?.name}) on ${manualFormData.date}, Period ${manualFormData.period_number}`,
        type: "alert",
        link: "/faculty/alterations"
      });

      if (notif2Error) {
        console.error("Error creating notification for altering faculty:", notif2Error);
      }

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
        class_department_id: "",
        classroom: "",
        remarks: "",
      });
      fetchAlterations();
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

  // Filter alterations - manual ones have [MANUAL] in remarks
  const regularAlterations = alterations.filter(a => !a.remarks?.includes('[MANUAL]'));
  const manualAlterationsList = alterations.filter(a => a.remarks?.includes('[MANUAL]'));

  const filteredAlterations = statusFilter === "all" 
    ? regularAlterations 
    : regularAlterations.filter(a => a.status === statusFilter);

  const pendingCount = regularAlterations.filter(a => a.status === "pending").length;
  const approvedCount = regularAlterations.filter(a => a.status === "approved").length;
  const rejectedCount = regularAlterations.filter(a => a.status === "rejected").length;

  // Limit displayed items to 10
  const displayedAlterations = filteredAlterations.slice(0, 10);
  const remainingAlterations = filteredAlterations.slice(10);
  const displayedManualAlterations = manualAlterationsList.slice(0, 10);
  const remainingManualAlterations = manualAlterationsList.slice(10);

  // Helper to parse class info from remarks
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
        <AdminSidebar />
        
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            userName={profile.full_name}
            userRole="Administrator"
            onSignOut={handleSignOut}
            showBackButton
            showAvatar={false}
            onBackClick={showManualAlterations ? () => setShowManualAlterations(false) : undefined}
          />

          <main className="flex-1 overflow-auto p-8">
            <div className="max-w-7xl mx-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">Manage Alterations</h2>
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
                      <CardTitle>All Alterations</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {isLoading ? (
                        <div className="text-center py-8 text-muted-foreground">Loading...</div>
                      ) : filteredAlterations.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                          No alterations found.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Date</TableHead>
                                  <TableHead>Period</TableHead>
                                  <TableHead>Requested By</TableHead>
                                  <TableHead>Altering Faculty</TableHead>
                                  <TableHead>Subject</TableHead>
                                  <TableHead>Year</TableHead>
                                  <TableHead>Section</TableHead>
                                  <TableHead>Department</TableHead>
                                  <TableHead>Classroom</TableHead>
                                  <TableHead>Status</TableHead>
                                  <TableHead>Actions</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {displayedAlterations.map((alt) => {
                                  const classInfo = parseClassInfoFromRemarks(alt.remarks);
                                  return (
                                    <TableRow key={alt.id}>
                                      <TableCell>
                                        <div className="flex items-center gap-2">
                                          <Calendar className="h-4 w-4 text-muted-foreground" />
                                          {new Date(alt.date).toLocaleDateString()}
                                        </div>
                                      </TableCell>
                                      <TableCell>Period {alt.period_number}</TableCell>
                                      <TableCell>
                                        <div className="flex items-center gap-2">
                                          <User className="h-4 w-4 text-muted-foreground" />
                                          {alt.faculty?.full_name || "N/A"}
                                        </div>
                                      </TableCell>
                                      <TableCell>{alt.absent_faculty?.full_name || "N/A"}</TableCell>
                                      <TableCell>
                                        {alt.subjects?.name} ({alt.subjects?.code})
                                      </TableCell>
                                      <TableCell>{classInfo.year}</TableCell>
                                      <TableCell>{classInfo.section}</TableCell>
                                      <TableCell>{classInfo.dept}</TableCell>
                                      <TableCell>{alt.classroom || "-"}</TableCell>
                                      <TableCell>{getStatusBadge(alt.status)}</TableCell>
                                      <TableCell>
                                        {alt.status === "pending" ? (
                                          <div className="flex gap-2">
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              className="text-green-600 border-green-600 hover:bg-green-50"
                                              onClick={() => updateStatus(alt.id, "approved")}
                                            >
                                              <CheckCircle className="h-4 w-4" />
                                            </Button>
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              className="text-red-600 border-red-600 hover:bg-red-50"
                                              onClick={() => updateStatus(alt.id, "rejected")}
                                            >
                                              <XCircle className="h-4 w-4" />
                                            </Button>
                                          </div>
                                        ) : (
                                          <span className="text-muted-foreground text-sm">-</span>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>

                          {remainingAlterations.length > 0 && (
                            <ScrollArea className="h-[300px] border rounded-md">
                              <Table>
                                <TableBody>
                                  {remainingAlterations.map((alt) => {
                                    const classInfo = parseClassInfoFromRemarks(alt.remarks);
                                    return (
                                      <TableRow key={alt.id}>
                                        <TableCell>
                                          <div className="flex items-center gap-2">
                                            <Calendar className="h-4 w-4 text-muted-foreground" />
                                            {new Date(alt.date).toLocaleDateString()}
                                          </div>
                                        </TableCell>
                                        <TableCell>Period {alt.period_number}</TableCell>
                                        <TableCell>
                                          <div className="flex items-center gap-2">
                                            <User className="h-4 w-4 text-muted-foreground" />
                                            {alt.faculty?.full_name || "N/A"}
                                          </div>
                                        </TableCell>
                                        <TableCell>{alt.absent_faculty?.full_name || "N/A"}</TableCell>
                                        <TableCell>
                                          {alt.subjects?.name} ({alt.subjects?.code})
                                        </TableCell>
                                        <TableCell>{classInfo.year}</TableCell>
                                        <TableCell>{classInfo.section}</TableCell>
                                        <TableCell>{classInfo.dept}</TableCell>
                                        <TableCell>{alt.classroom || "-"}</TableCell>
                                        <TableCell>{getStatusBadge(alt.status)}</TableCell>
                                        <TableCell>
                                          {alt.status === "pending" ? (
                                            <div className="flex gap-2">
                                              <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-green-600 border-green-600 hover:bg-green-50"
                                                onClick={() => updateStatus(alt.id, "approved")}
                                              >
                                                <CheckCircle className="h-4 w-4" />
                                              </Button>
                                              <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-red-600 border-red-600 hover:bg-red-50"
                                                onClick={() => updateStatus(alt.id, "rejected")}
                                              >
                                                <XCircle className="h-4 w-4" />
                                              </Button>
                                            </div>
                                          ) : (
                                            <span className="text-muted-foreground text-sm">-</span>
                                          )}
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            </ScrollArea>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </>
              ) : (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>Manual Alterations</CardTitle>
                    <Dialog open={isManualDialogOpen} onOpenChange={setIsManualDialogOpen}>
                      <DialogTrigger asChild>
                        <Button>
                          <Plus className="h-4 w-4 mr-2" />
                          Add Manual Alteration
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                          <DialogTitle>Create Manual Alteration</DialogTitle>
                        </DialogHeader>
                        <form onSubmit={handleManualAlterationSubmit} className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label htmlFor="altered_faculty">Altered Faculty*</Label>
                              <Select
                                value={manualFormData.altered_faculty_id}
                                onValueChange={(value) => setManualFormData({ ...manualFormData, altered_faculty_id: value })}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select faculty" />
                                </SelectTrigger>
                                <SelectContent>
                                  {faculty.map((f) => (
                                    <SelectItem key={f.id} value={f.id}>{f.full_name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label htmlFor="altering_faculty">Altering Faculty*</Label>
                              <Select
                                value={manualFormData.altering_faculty_id}
                                onValueChange={(value) => setManualFormData({ ...manualFormData, altering_faculty_id: value })}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Select faculty" />
                                </SelectTrigger>
                                <SelectContent>
                                  {faculty.filter(f => f.id !== manualFormData.altered_faculty_id).map((f) => (
                                    <SelectItem key={f.id} value={f.id}>{f.full_name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label htmlFor="date">Date*</Label>
                              <Input
                                id="date"
                                type="date"
                                value={manualFormData.date}
                                onChange={(e) => setManualFormData({ ...manualFormData, date: e.target.value })}
                                required
                              />
                            </div>
                            <div>
                              <Label htmlFor="period">Period Number*</Label>
                              <Select
                                value={manualFormData.period_number}
                                onValueChange={(value) => setManualFormData({ ...manualFormData, period_number: value })}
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
                            <Label htmlFor="subject">Subject*</Label>
                            <Select
                              value={manualFormData.subject_id}
                              onValueChange={(value) => setManualFormData({ ...manualFormData, subject_id: value })}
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
                                value={manualFormData.class_year}
                                onValueChange={(value) => setManualFormData({ ...manualFormData, class_year: value })}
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
                                value={manualFormData.class_section}
                                onValueChange={(value) => setManualFormData({ ...manualFormData, class_section: value })}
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
                                value={manualFormData.class_department_id}
                                onValueChange={(value) => setManualFormData({ ...manualFormData, class_department_id: value })}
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
                              value={manualFormData.classroom}
                              onChange={(e) => setManualFormData({ ...manualFormData, classroom: e.target.value })}
                              placeholder="e.g., Room 101"
                            />
                          </div>

                          <div>
                            <Label htmlFor="remarks">Remarks</Label>
                            <Textarea
                              id="remarks"
                              value={manualFormData.remarks}
                              onChange={(e) => setManualFormData({ ...manualFormData, remarks: e.target.value })}
                              placeholder="Additional notes..."
                            />
                          </div>

                          <Button type="submit" className="w-full">
                            Commit Alteration
                          </Button>
                        </form>
                      </DialogContent>
                    </Dialog>
                  </CardHeader>
                  <CardContent>
                    {manualAlterationsList.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No manual alterations found.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Period</TableHead>
                                <TableHead>Altered Faculty</TableHead>
                                <TableHead>Altering Faculty</TableHead>
                                <TableHead>Subject</TableHead>
                                <TableHead>Year</TableHead>
                                <TableHead>Section</TableHead>
                                <TableHead>Department</TableHead>
                                <TableHead>Classroom</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {displayedManualAlterations.map((alt) => {
                                const classInfo = parseClassInfoFromRemarks(alt.remarks);
                                return (
                                  <TableRow key={alt.id}>
                                    <TableCell>
                                      <div className="flex items-center gap-2">
                                        <Calendar className="h-4 w-4 text-muted-foreground" />
                                        {new Date(alt.date).toLocaleDateString()}
                                      </div>
                                    </TableCell>
                                    <TableCell>Period {alt.period_number}</TableCell>
                                    <TableCell>
                                      <div className="flex items-center gap-2">
                                        <User className="h-4 w-4 text-muted-foreground" />
                                        {alt.faculty?.full_name || "N/A"}
                                      </div>
                                    </TableCell>
                                    <TableCell>{alt.absent_faculty?.full_name || "N/A"}</TableCell>
                                    <TableCell>
                                      {alt.subjects?.name} ({alt.subjects?.code})
                                    </TableCell>
                                    <TableCell>{classInfo.year}</TableCell>
                                    <TableCell>{classInfo.section}</TableCell>
                                    <TableCell>{classInfo.dept}</TableCell>
                                    <TableCell>{alt.classroom || "-"}</TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>

                        {remainingManualAlterations.length > 0 && (
                          <ScrollArea className="h-[300px] border rounded-md">
                            <Table>
                              <TableBody>
                                {remainingManualAlterations.map((alt) => {
                                  const classInfo = parseClassInfoFromRemarks(alt.remarks);
                                  return (
                                    <TableRow key={alt.id}>
                                      <TableCell>
                                        <div className="flex items-center gap-2">
                                          <Calendar className="h-4 w-4 text-muted-foreground" />
                                          {new Date(alt.date).toLocaleDateString()}
                                        </div>
                                      </TableCell>
                                      <TableCell>Period {alt.period_number}</TableCell>
                                      <TableCell>
                                        <div className="flex items-center gap-2">
                                          <User className="h-4 w-4 text-muted-foreground" />
                                          {alt.faculty?.full_name || "N/A"}
                                        </div>
                                      </TableCell>
                                      <TableCell>{alt.absent_faculty?.full_name || "N/A"}</TableCell>
                                      <TableCell>
                                        {alt.subjects?.name} ({alt.subjects?.code})
                                      </TableCell>
                                      <TableCell>{classInfo.year}</TableCell>
                                      <TableCell>{classInfo.section}</TableCell>
                                      <TableCell>{classInfo.dept}</TableCell>
                                      <TableCell>{alt.classroom || "-"}</TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </ScrollArea>
                        )}
                      </div>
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

export default AdminAlterations;