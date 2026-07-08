-- Drop the old student_attendance table
DROP TABLE IF EXISTS public.student_attendance;

-- Create student_progress table for comprehensive tracking
CREATE TABLE public.student_progress (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  
  -- Assignment tracking
  assignment_1 BOOLEAN DEFAULT false,
  assignment_2 BOOLEAN DEFAULT false,
  assignment_3 BOOLEAN DEFAULT false,
  assignment_4 BOOLEAN DEFAULT false,
  
  -- Seminar tracking
  seminar_1 BOOLEAN DEFAULT false,
  seminar_2 BOOLEAN DEFAULT false,
  seminar_3 BOOLEAN DEFAULT false,
  
  -- Internal assessments
  internal_1_marks INTEGER,
  internal_2_marks INTEGER,
  internal_3_marks INTEGER,
  
  -- Project work
  project_submission BOOLEAN DEFAULT false,
  project_marks INTEGER,
  
  -- Lab work (if applicable)
  lab_completion BOOLEAN DEFAULT false,
  lab_marks INTEGER,
  
  -- Overall attendance percentage
  attendance_percentage DECIMAL(5,2),
  
  -- Activity tracking
  co_curricular_activities INTEGER DEFAULT 0,
  extra_curricular_activities INTEGER DEFAULT 0,
  
  -- Notes and remarks
  remarks TEXT,
  
  -- Tracking info
  last_updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  
  UNIQUE(student_id, subject_id)
);

-- Enable RLS
ALTER TABLE public.student_progress ENABLE ROW LEVEL SECURITY;

-- RLS Policies for student_progress
CREATE POLICY "Student progress viewable by authenticated users"
ON public.student_progress
FOR SELECT
USING (true);

CREATE POLICY "Admins can manage student progress"
ON public.student_progress
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Faculty can manage student progress"
ON public.student_progress
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'faculty'
  )
);

-- Add trigger for updated_at
CREATE TRIGGER update_student_progress_updated_at
BEFORE UPDATE ON public.student_progress
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for better performance
CREATE INDEX idx_student_progress_student ON public.student_progress(student_id);
CREATE INDEX idx_student_progress_subject ON public.student_progress(subject_id);