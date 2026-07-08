import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle, Clock, AlertCircle, Play, ShieldCheck, Upload, FileText } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  due_date: string | null;
  due_time: string | null;
  assigned_by: string | null;
  created_at: string;
  completed_at: string | null;
}

const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
];

const getUIStatus = (task: Task): string => {
  if (task.status === 'in_progress' && task.completed_at) return 'pending_verification';
  return task.status;
};

const FacultyTasks = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null);
  const [proofFiles, setProofFiles] = useState<Record<string, File>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }
      const { data: profileData } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      if (profileData) {
        setProfile(profileData);
        fetchTasks(session.user.id);
      }
    };
    checkAuth();
  }, [navigate]);

  const fetchTasks = async (userId: string) => {
    const { data } = await supabase.from("tasks").select("*").eq("faculty_id", userId).order("created_at", { ascending: false });
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const tasksData = (data || []) as unknown as Task[];

    const tasksToDelete = tasksData.filter(task => {
      if (task.status === 'completed') {
        const completedAt = task.completed_at ? new Date(task.completed_at) : new Date(task.created_at);
        return completedAt < sevenDaysAgo;
      }
      return false;
    });

    // Delete old completed tasks and their proof files
    if (tasksToDelete.length > 0) {
      const idsToDelete = tasksToDelete.map(t => t.id);
      for (const taskId of idsToDelete) {
        try {
          await supabase.functions.invoke('task-proofs', { body: { action: 'delete_proof', task_id: taskId } });
        } catch (_e) { /* ignore */ }
      }
      await supabase.from("tasks").delete().in("id", idsToDelete);
    }

    const filteredTasks = tasksData.filter(task => {
      if (task.status === 'completed') {
        const completedAt = task.completed_at ? new Date(task.completed_at) : new Date(task.created_at);
        return completedAt >= sevenDaysAgo;
      }
      return true;
    });

    setTasks(filteredTasks);
  };

  const handleStartTask = async (taskId: string) => {
    const { error } = await supabase.from("tasks").update({ status: "in_progress" } as any).eq("id", taskId);
    if (!error) {
      toast({ title: "Success", description: "Task started" });
      if (profile) fetchTasks(profile.id);
    }
  };

  const handleFileSelect = (taskId: string, file: File) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({ title: "Invalid file type", description: "Please upload an image, PDF, Word, Excel, PPT, or text file.", variant: "destructive" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "File too large", description: "Maximum file size is 10MB.", variant: "destructive" });
      return;
    }
    setProofFiles(prev => ({ ...prev, [taskId]: file }));
  };

  const handleRequestVerification = async (taskId: string, task: Task) => {
    const proofFile = proofFiles[taskId];
    if (!proofFile) {
      toast({ title: "Proof required", description: "Please upload a proof file before requesting verification.", variant: "destructive" });
      return;
    }

    setUploadingTaskId(taskId);
    try {
      // Upload proof file via edge function
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const result = reader.result as string;
          const base64 = result.split(',')[1];
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(proofFile);
      });

      const base64Data = await base64Promise;

      let uploadResult: any = null;
      let uploadError: any = null;
      const uploadActions = ["upload_proof", "upload-proof", "uploadProof"];

      for (const actionName of uploadActions) {
        const { data, error } = await supabase.functions.invoke('task-proofs', {
          body: {
            action: actionName,
            task_id: taskId,
            file_name: proofFile.name,
            file_base64: base64Data,
            content_type: proofFile.type,
          },
        });

        uploadResult = data;
        uploadError = error;

        let maybeMessage = data?.error || error?.message || "";
        if (error?.context?.clone) {
          try {
            const errorBody = await error.context.clone().json();
            if (errorBody?.error) maybeMessage = `${maybeMessage} ${errorBody.error}`;
          } catch (_e) {
            // ignore parse failures
          }
        }

        if (!error && !data?.error) break;
        if (!/unknown action/i.test(maybeMessage)) break;
      }

      if (uploadError || uploadResult?.error) {
        let errorMessage = uploadResult?.error || uploadError?.message || 'Upload failed';
        if (uploadError?.context?.json) {
          try {
            const errorBody = await uploadError.context.json();
            if (errorBody?.error) errorMessage = errorBody.error;
          } catch (_e) {
            // ignore parse failures
          }
        }
        throw new Error(errorMessage);
      }

      // Mark task as pending verification
      const { error } = await supabase.from("tasks").update({ completed_at: new Date().toISOString() } as any).eq("id", taskId);
      if (error) throw new Error("Failed to update task status");

      toast({ title: "Success", description: "Verification requested with proof uploaded" });

      // Send notification to assigner
      if (task.assigned_by) {
        try {
          await (supabase as any).rpc('create_notification', {
            _user_id: task.assigned_by,
            _title: 'Task Verification Requested',
            _message: `Faculty "${profile?.full_name}" has requested verification for task: "${task.title}" (proof attached)`,
            _type: 'info',
            _link: '/hod/tasks'
          });
        } catch (_e) { /* ignore */ }
      }

      // Clear the proof file from state
      setProofFiles(prev => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });

      if (profile) fetchTasks(profile.id);
    } catch (err: any) {
      console.error("Verification request error:", err);
      toast({ title: "Error", description: err.message || "Failed to request verification", variant: "destructive" });
    } finally {
      setUploadingTaskId(null);
    }
  };

  const handleSignOut = async () => { await supabase.auth.signOut(); navigate('/'); };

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

  if (!profile) return null;

  const filteredTasks = tasks.filter((task) => {
    const uiStatus = getUIStatus(task);
    return statusFilter === "all" || uiStatus === statusFilter;
  });

  const tasksByStatus = {
    pending: filteredTasks.filter((t) => getUIStatus(t) === "pending"),
    in_progress: filteredTasks.filter((t) => getUIStatus(t) === "in_progress"),
    pending_verification: filteredTasks.filter((t) => getUIStatus(t) === "pending_verification"),
    completed: filteredTasks.filter((t) => getUIStatus(t) === "completed"),
  };

  const renderTaskCard = (task: Task) => {
    const uiStatus = getUIStatus(task);
    const proofFile = proofFiles[task.id];
    const isUploading = uploadingTaskId === task.id;

    return (
      <div key={task.id} className="p-4 border rounded-lg bg-card space-y-2 hover:shadow-md transition-shadow">
        <h3 className="font-semibold text-sm">{task.title}</h3>
        {task.description && <p className="text-xs text-muted-foreground line-clamp-2">{task.description}</p>}
        {task.priority && <Badge variant={getPriorityColor(task.priority)} className="text-xs">{task.priority}</Badge>}
        {(task.due_date || task.due_time) && (
          <div className="text-xs text-muted-foreground">
            Due: {task.due_date ? new Date(task.due_date).toLocaleDateString() : ''}
            {task.due_time && ` at ${task.due_time}`}
          </div>
        )}
        {uiStatus === "pending" && (
          <Button size="sm" className="w-full" onClick={() => handleStartTask(task.id)}>
            <Play className="h-3 w-3 mr-1" /> Start
          </Button>
        )}
        {uiStatus === "in_progress" && (
          <div className="space-y-2">
            <input
              type="file"
              ref={(el) => { fileInputRefs.current[task.id] = el; }}
              className="hidden"
              accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelect(task.id, file);
              }}
            />
            <Button
              size="sm"
              variant="outline"
              className="w-full text-xs"
              onClick={() => fileInputRefs.current[task.id]?.click()}
            >
              <Upload className="h-3 w-3 mr-1" />
              {proofFile ? proofFile.name : "Upload Proof *"}
            </Button>
            {proofFile && (
              <div className="flex items-center gap-1 text-xs text-green-600">
                <FileText className="h-3 w-3" />
                <span className="truncate">{proofFile.name}</span>
              </div>
            )}
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => handleRequestVerification(task.id, task)}
              disabled={!proofFile || isUploading}
            >
              <ShieldCheck className="h-3 w-3 mr-1" />
              {isUploading ? "Uploading..." : "Request Verification"}
            </Button>
          </div>
        )}
        {uiStatus === "pending_verification" && (
          <div className="text-xs text-orange-600 font-medium text-center py-1">Awaiting verification</div>
        )}
      </div>
    );
  };

  const columnConfig = [
    { key: "pending", label: "Pending" },
    { key: "in_progress", label: "In Progress" },
    { key: "pending_verification", label: "Awaiting Verification" },
    { key: "completed", label: "Completed" },
  ];

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <FacultySidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger userName={profile.full_name} userRole="Faculty Member" profilePhotoUrl={profile.profile_photo_url} onSignOut={handleSignOut} showBackButton onProfileClick={() => navigate('/faculty/profile')} />
          <main className="flex-1 overflow-auto p-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold">My Tasks</h2>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="pending_verification">Awaiting Verification</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 h-[calc(100vh-220px)]">
              {columnConfig.map(({ key, label }) => (
                <Card key={key} className="flex flex-col h-full">
                  <CardHeader className="flex-shrink-0">
                    <CardTitle className="capitalize flex items-center gap-2 text-sm">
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
                          {(tasksByStatus as any)[key].map((task: Task) => renderTaskCard(task))}
                        </div>
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default FacultyTasks;
