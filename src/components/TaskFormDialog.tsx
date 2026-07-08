import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";

const DEFAULT_TASK_TITLES = [
  "IAE",
  "Yellow Book",
  "Syllabus Completion",
  "FDP",
  "Publication",
  "NPTEL",
  "Project Applied",
];

interface Faculty {
  id: string;
  full_name: string;
}

interface TaskFormData {
  title: string;
  description: string;
  priority: string;
  due_date: string;
  due_time: string;
}

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEditing: boolean;
  initialData: TaskFormData & { faculty_id: string };
  faculty: Faculty[];
  onSubmit: (data: TaskFormData, facultyIds: string[]) => Promise<void>;
}

export function TaskFormDialog({
  open,
  onOpenChange,
  isEditing,
  initialData,
  faculty,
  onSubmit,
}: TaskFormDialogProps) {
  const [formData, setFormData] = useState<TaskFormData>({
    title: "",
    description: "",
    priority: "medium",
    due_date: "",
    due_time: "",
  });
  const [selectedFacultyIds, setSelectedFacultyIds] = useState<string[]>([]);
  const [assignMode, setAssignMode] = useState<"select" | "common">("select");
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setFormData({
        title: initialData.title,
        description: initialData.description,
        priority: initialData.priority,
        due_date: initialData.due_date,
        due_time: initialData.due_time,
      });
      if (isEditing) {
        setSelectedFacultyIds([initialData.faculty_id]);
        setAssignMode("select");
      } else {
        setSelectedFacultyIds([]);
        setAssignMode("select");
      }
      setShowTitleSuggestions(false);
    }
  }, [open, initialData, isEditing]);

  useEffect(() => {
    if (assignMode === "common") {
      setSelectedFacultyIds(faculty.map((f) => f.id));
    }
  }, [assignMode, faculty]);

  // Close suggestions on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(e.target as Node) &&
        titleInputRef.current &&
        !titleInputRef.current.contains(e.target as Node)
      ) {
        setShowTitleSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const toggleFaculty = (id: string) => {
    if (assignMode === "common") return;
    setSelectedFacultyIds((prev) =>
      prev.includes(id) ? prev.filter((fid) => fid !== id) : [...prev, id]
    );
  };

  const filteredSuggestions = DEFAULT_TASK_TITLES.filter((t) =>
    t.toLowerCase().includes(formData.title.toLowerCase())
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFacultyIds.length === 0) return;
    setIsSubmitting(true);
    try {
      await onSubmit(formData, selectedFacultyIds);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Task" : "Create Task"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {/* Task Title with suggestions */}
          <div className="relative">
            <Label htmlFor="title">Task Title *</Label>
            <Input
              ref={titleInputRef}
              id="title"
              value={formData.title}
              onChange={(e) => {
                setFormData({ ...formData, title: e.target.value });
                setShowTitleSuggestions(true);
              }}
              onFocus={() => setShowTitleSuggestions(true)}
              placeholder="Type or select a task title"
              required
              autoComplete="off"
            />
            {showTitleSuggestions && filteredSuggestions.length > 0 && (
              <div
                ref={suggestionsRef}
                className="absolute z-50 mt-1 w-full border rounded-md bg-popover shadow-md"
              >
                {filteredSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground transition-colors"
                    onClick={() => {
                      setFormData({ ...formData, title: suggestion });
                      setShowTitleSuggestions(false);
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
            />
          </div>

          {/* Faculty Assignment */}
          <div>
            <div className="flex items-center gap-4 mb-2">
              <Label className="mb-0">Assign to Faculty *</Label>
              {!isEditing && (
                <RadioGroup
                  value={assignMode}
                  onValueChange={(v) => setAssignMode(v as "select" | "common")}
                  className="flex items-center gap-3"
                >
                  <div className="flex items-center gap-1.5">
                    <RadioGroupItem value="select" id="mode-select" />
                    <Label htmlFor="mode-select" className="text-xs font-normal cursor-pointer mb-0">
                      Select
                    </Label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <RadioGroupItem value="common" id="mode-common" />
                    <Label htmlFor="mode-common" className="text-xs font-normal cursor-pointer mb-0">
                      Common to All
                    </Label>
                  </div>
                </RadioGroup>
              )}
            </div>

            {isEditing ? (
              // Single select for editing
              <Select
                value={selectedFacultyIds[0] || ""}
                onValueChange={(value) => setSelectedFacultyIds([value])}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select faculty" />
                </SelectTrigger>
                <SelectContent>
                  {faculty.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              // Multi-select checkboxes for creating
              <div className="border rounded-md">
                <ScrollArea className="h-[120px] p-2">
                  <div className="space-y-1">
                    {faculty.map((f) => (
                      <label
                        key={f.id}
                        className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent cursor-pointer text-sm"
                      >
                        <Checkbox
                          checked={selectedFacultyIds.includes(f.id)}
                          onCheckedChange={() => toggleFaculty(f.id)}
                          disabled={assignMode === "common"}
                        />
                        {f.full_name}
                      </label>
                    ))}
                    {faculty.length === 0 && (
                      <p className="text-xs text-muted-foreground text-center py-2">No faculty available</p>
                    )}
                  </div>
                </ScrollArea>
                {selectedFacultyIds.length > 0 && (
                  <div className="border-t px-3 py-1.5 text-xs text-muted-foreground">
                    {selectedFacultyIds.length} faculty selected
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Priority & Due Date */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="priority">Priority</Label>
              <Select
                value={formData.priority}
                onValueChange={(value) => setFormData({ ...formData, priority: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="due_date">Due Date</Label>
              <Input
                id="due_date"
                type="date"
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="due_time">Due Time (Optional)</Label>
            <Input
              id="due_time"
              type="time"
              value={formData.due_time}
              onChange={(e) => setFormData({ ...formData, due_time: e.target.value })}
            />
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting || selectedFacultyIds.length === 0}>
            {isSubmitting ? "Saving..." : isEditing ? "Update Task" : `Create Task${selectedFacultyIds.length > 1 ? ` for ${selectedFacultyIds.length} Faculty` : ""}`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
