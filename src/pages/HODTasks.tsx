import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, Edit, Trash2, CheckCircle, Clock, AlertCircle, ShieldCheck, Eye } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TaskFormDialog } from "@/components/TaskFormDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  due_date: string | null;
  due_time: string | null;
  faculty_id: string;
  assigned_by: string | null;
  created_at: string;
  completed_at: string | null;
  profiles: { full_name: string };
}

interface Faculty {
  id: string;
  full_name: string;
}

export default function HODTasks() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any; // kept for auth checks only
  const [tasks, setTasks] = useState<Task[]>([]);
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentTask, setCurrentTask] = useState<Task | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [proofDialogOpen, setProofDialogOpen] = useState(false);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState<string>("");
  const [proofContentType, setProofContentType] = useState<string>("");
  const [loadingProof, setLoadingProof] = useState(false);
  const [dialogInitialData, setDialogInitialData] = useState({
    title: "",
    description: "",
    faculty_id: "",
    priority: "medium",
    due_date: "",
    due_time: "",
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      const { data: hodDetails } = await sb
        .from("hod_details")
        .select("id, department_id, departments(name)")
        .eq("profile_id", session.user.id)
        .maybeSingle();

      if (!hodDetails) {
        const { data: adminRole } = await sb
          .from("user_roles")
          .select("role")
          .eq("user_id", session.user.id)
          .eq("role", "admin")
          .maybeSingle();

        if (adminRole) {
          navigate("/admin");
        } else {
          navigate("/faculty");
        }
        return;
      }

      const { data: profileData } = await sb
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!hodDetails.department_id) {
        toast({ title: "Department Not Assigned", description: "Please contact administrator to assign your department.", variant: "destructive" });
        return;
      }
      
      setProfile({ ...profileData, department_id: hodDetails.department_id, departments: hodDetails.departments });
      fetchFaculty(hodDetails.department_id);
      fetchTasks(hodDetails.department_id);
    };

    checkAuth();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  // Derive UI status: in_progress + completed_at set = pending_verification
  const getUIStatus = (task: Task): string => {
    if (task.status === 'in_progress' && task.completed_at) return 'pending_verification';
    return task.status;
  };

  const callManageTasksEdge = async (body: any) => {
    const { data, error } = await supabase.functions.invoke('manage-tasks', {
      body,
    });
    if (error) throw new Error(error.message || 'Edge function error');
    if (data?.error) throw new Error(data.error);
    return data;
  };

  const fetchTasks = async (departmentId?: string) => {
    const deptId = departmentId || profile?.department_id;
    if (!deptId) return;
    try {
      const { data: facultyList } = await sb
        .from("profiles")
        .select("id")
        .eq("role", "faculty")
        .eq("department_id", deptId);

      const facultyIds = (facultyList || []).map((f: any) => f.id);

      if (facultyIds.length === 0) {
        setTasks([]);
        return;
      }

      const { data, error } = await sb
        .from("tasks")
        .select(`*, profiles!tasks_faculty_id_fkey(full_name)`)
        .in("faculty_id", facultyIds)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Fetch tasks error:", error);
        toast({ title: "Error", description: "Failed to fetch tasks", variant: "destructive" });
      } else {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const tasksData = (data || []) as unknown as Task[];
        
        const filteredTasks = tasksData.filter(task => {
          if (task.status === 'completed') {
            const completedAt = task.completed_at ? new Date(task.completed_at) : new Date(task.created_at);
            return completedAt >= sevenDaysAgo;
          }
          return true;
        });

        setTasks(filteredTasks);
      }
    } catch (err) {
      console.error("Fetch tasks exception:", err);
      toast({ title: "Error", description: "Failed to fetch tasks", variant: "destructive" });
    }
  };

  const fetchFaculty = async (departmentId: string) => {
    const { data } = await sb
      .from("profiles")
      .select("id, full_name")
      .eq("role", "faculty")
      .eq("department_id", departmentId);
    setFaculty(data || []);
  };

  const handleAdd = () => {
    setCurrentTask(null);
    setDialogInitialData({ title: "", description: "", faculty_id: "", priority: "medium", due_date: "", due_time: "" });
    setIsDialogOpen(true);
  };

  const handleEdit = (task: Task) => {
    setCurrentTask(task);
    setDialogInitialData({
      title: task.title,
      description: task.description || "",
      faculty_id: task.faculty_id,
      priority: task.priority || "medium",
      due_date: task.due_date ? task.due_date.split('T')[0] : "",
      due_time: task.due_time || "",
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (formData: { title: string; description: string; priority: string; due_date: string; due_time: string }, facultyIds: string[]) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (currentTask) {
        const taskData = {
          title: formData.title,
          description: formData.description,
          faculty_id: facultyIds[0],
          priority: formData.priority,
          due_date: formData.due_date || null,
          due_time: formData.due_time || null,
          assigned_by: session?.user.id,
        };

        await callManageTasksEdge({
          action: 'update',
          task_id: currentTask.id,
          task_data: taskData,
        });
        toast({ title: "Success", description: "Task updated successfully" });
      } else {
        const tasksToInsert = facultyIds.map((fid) => ({
          title: formData.title,
          description: formData.description,
          faculty_id: fid,
          priority: formData.priority,
          due_date: formData.due_date || null,
          due_time: formData.due_time || null,
          assigned_by: session?.user.id,
          status: 'pending',
        }));

        await callManageTasksEdge({
          action: 'create',
          tasks: tasksToInsert,
        });

        // Send notifications
        const dueDateStr = formData.due_date ? new Date(formData.due_date).toLocaleDateString() : '';
        const dueTimeStr = formData.due_time || '';
        const dueInfo = dueDateStr ? ` (Due: ${dueDateStr}${dueTimeStr ? ' at ' + dueTimeStr : ''})` : '';
        
        let expiryTimestamp: number;
        if (formData.due_date) {
          const dueDateTime = new Date(formData.due_date);
          if (formData.due_time) {
            const [hours, minutes] = formData.due_time.split(':');
            dueDateTime.setHours(parseInt(hours), parseInt(minutes));
          } else {
            dueDateTime.setHours(23, 59, 59);
          }
          expiryTimestamp = dueDateTime.getTime();
        } else {
          expiryTimestamp = Date.now() + 30 * 24 * 60 * 60 * 1000;
        }

        for (const fid of facultyIds) {
          try {
            await sb.rpc('create_notification', {
              _user_id: fid,
              _title: 'New Task Assigned',
              _message: `[EXPIRES:${expiryTimestamp}] You have been assigned a new task: "${formData.title}"${dueInfo}`,
              _type: formData.priority === 'high' ? 'alert' : 'info',
              _link: '/faculty/tasks'
            });
          } catch (notifErr) {
            console.error("Notification error:", notifErr);
          }
        }

        toast({ title: "Success", description: `Task created for ${facultyIds.length} faculty member${facultyIds.length > 1 ? 's' : ''}` });
      }

      fetchTasks();
      setIsDialogOpen(false);
    } catch (err: any) {
      console.error("Submit task exception:", err);
      toast({ title: "Error", description: err.message || "An unexpected error occurred", variant: "destructive" });
    }
  };

  const handleVerifyTask = async (task: Task) => {
    try {
      await callManageTasksEdge({
        action: 'update',
        task_id: task.id,
        task_data: { status: 'completed', completed_at: new Date().toISOString() },
      });
      toast({ title: "Success", description: "Task verified and marked as completed" });
      try {
        await sb.rpc('create_notification', {
          _user_id: task.faculty_id,
          _title: 'Task Verified',
          _message: `Your task "${task.title}" has been verified and marked as completed by ${profile?.full_name || 'HOD'}.`,
          _type: 'info',
          _link: '/faculty/tasks'
        });
      } catch (notifErr) {
        console.error("Notification error:", notifErr);
      }
      fetchTasks();
    } catch (err: any) {
      console.error("Verify task error:", err);
      toast({ title: "Error", description: "Failed to verify task", variant: "destructive" });
    }
  };

  const handleViewProof = async (taskId: string) => {
    setLoadingProof(true);
    setProofDialogOpen(true);
    setProofUrl(null);
    setProofFileName("");
    try {
      const { data, error } = await supabase.functions.invoke('task-proofs', {
        body: { action: 'get_proof', task_id: taskId },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      if (data?.url) {
        setProofUrl(data.url);
        setProofFileName(data.file_name || 'proof');
        setProofContentType(data.content_type || '');
      } else {
        setProofUrl(null);
        setProofFileName("");
      }
    } catch (err: any) {
      console.error("View proof error:", err);
      setProofUrl(null);
    } finally {
      setLoadingProof(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this task?")) return;
    try {
      try {
        await supabase.functions.invoke('task-proofs', { body: { action: 'delete_proof', task_id: id } });
      } catch (_e) {
        // ignore proof cleanup errors during task deletion
      }
      await callManageTasksEdge({ action: 'delete', task_id: id });
      toast({ title: "Success", description: "Task deleted successfully" });
      fetchTasks();
    } catch (err: any) {
      console.error("Delete task error:", err);
      toast({ title: "Error", description: "Failed to delete task: " + err.message, variant: "destructive" });
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "in_progress": return <Clock className="h-4 w-4 text-blue-500" />;
      case "pending_verification": return <ShieldCheck className="h-4 w-4 text-orange-500" />;
      default: return <AlertCircle className="h-4 w-4 text-yellow-500" />;
    }
  };

  const getPriorityColor = (priority: string | null) => {
    switch (priority) {
      case "high": return "destructive";
      case "medium": return "default";
      case "low": return "secondary";
      default: return "outline";
    }
  };

  const filteredTasks = tasks.filter((task) => {
    const uiStatus = getUIStatus(task);
    const matchesSearch =
      task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      task.profiles.full_name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || uiStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const tasksByStatus = {
    pending: filteredTasks.filter((t) => getUIStatus(t) === "pending"),
    in_progress: filteredTasks.filter((t) => getUIStatus(t) === "in_progress"),
    pending_verification: filteredTasks.filter((t) => getUIStatus(t) === "pending_verification"),
    completed: filteredTasks.filter((t) => getUIStatus(t) === "completed"),
  };

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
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
            onProfileClick={() => navigate('/hod/profile')}
          />
          <main className="flex-1 p-8 overflow-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-3xl font-bold">Manage Tasks</h1>
                <p className="text-muted-foreground">{profile.departments?.name} Department</p>
              </div>
              <Button onClick={handleAdd}>
                <Plus className="h-4 w-4 mr-2" />
                Create Task
              </Button>
            </div>

            <div className="flex gap-4 mb-6">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input placeholder="Search tasks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="pending_verification">Awaiting Verification</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 h-[calc(100vh-280px)]">
              {[
                { key: "pending", label: "Pending" },
                { key: "in_progress", label: "In Progress" },
                { key: "pending_verification", label: "Awaiting Verification" },
                { key: "completed", label: "Completed" },
              ].map(({ key, label }) => (
                <Card key={key} className="flex flex-col h-full">
                  <CardHeader className="flex-shrink-0">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      {getStatusIcon(key)}
                      {label} ({(tasksByStatus as any)[key]?.length || 0})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex-1 overflow-hidden p-0">
                    {((tasksByStatus as any)[key]?.length || 0) === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4 px-6">No tasks</p>
                    ) : (
                      <ScrollArea className="h-full px-6 pb-4">
                        <div className="space-y-3 pr-2">
                          {((tasksByStatus as any)[key] as Task[]).map((task) => (
                            <div key={task.id} className="p-4 border rounded-lg bg-card space-y-2 hover:shadow-md transition-shadow">
                              <div className="flex justify-between items-start gap-2">
                                <h3 className="font-semibold text-sm">{task.title}</h3>
                                <div className="flex gap-1">
                                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(task)}>
                                    <Edit className="h-3 w-3" />
                                  </Button>
                                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDelete(task.id)}>
                                    <Trash2 className="h-3 w-3 text-destructive" />
                                  </Button>
                                </div>
                              </div>
                              {task.description && <p className="text-xs text-muted-foreground line-clamp-2">{task.description}</p>}
                              <div className="flex items-center justify-between">
                                <div className="text-xs text-muted-foreground">{task.profiles.full_name}</div>
                                {task.priority && <Badge variant={getPriorityColor(task.priority) as any} className="text-xs">{task.priority}</Badge>}
                              </div>
                              {(task.due_date || task.due_time) && (
                                <div className="text-xs text-muted-foreground">
                                  Due: {task.due_date ? new Date(task.due_date).toLocaleDateString() : ''}
                                  {task.due_time && ` at ${task.due_time}`}
                                </div>
                              )}
                              {key === "pending_verification" && (
                                <div className="space-y-1">
                                  <Button size="sm" variant="outline" className="w-full" onClick={() => handleViewProof(task.id)}>
                                    <Eye className="h-3 w-3 mr-1" /> View Proof
                                  </Button>
                                  <Button size="sm" className="w-full" onClick={() => handleVerifyTask(task)}>
                                    <ShieldCheck className="h-3 w-3 mr-1" /> Verify & Complete
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>

            <TaskFormDialog
              open={isDialogOpen}
              onOpenChange={setIsDialogOpen}
              isEditing={!!currentTask}
              initialData={dialogInitialData}
              faculty={faculty}
              onSubmit={handleSubmit}
            />

            {/* Proof Viewer Dialog */}
            <Dialog open={proofDialogOpen} onOpenChange={setProofDialogOpen}>
              <DialogContent className="max-w-2xl max-h-[80vh] overflow-auto">
                <DialogHeader>
                  <DialogTitle>Task Proof Document</DialogTitle>
                </DialogHeader>
                {loadingProof ? (
                  <div className="p-8 text-center text-muted-foreground">Loading proof...</div>
                ) : proofUrl ? (
                  <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">File: {proofFileName}</p>
                    {proofContentType.startsWith('image/') ? (
                      <img src={proofUrl} alt="Proof" className="max-w-full rounded-lg border" />
                    ) : (
                      <div className="border rounded-lg p-8 text-center space-y-4">
                        <p className="text-sm text-muted-foreground">This file type cannot be previewed inline.</p>
                        <Button asChild>
                          <a href={proofUrl} target="_blank" rel="noopener noreferrer">
                            Open / Download File
                          </a>
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-8 text-center text-muted-foreground">No proof file uploaded for this task.</div>
                )}
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
