-- Create alterations table for tracking substitute classes
CREATE TABLE IF NOT EXISTS public.alterations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  faculty_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  absent_faculty_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  period_number INTEGER NOT NULL,
  start_time TIME,
  end_time TIME,
  classroom TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  remarks TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  approved_by UUID REFERENCES public.profiles(id),
  approved_at TIMESTAMP WITH TIME ZONE
);

-- Enable RLS
ALTER TABLE public.alterations ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Faculty can view their own alterations"
  ON public.alterations
  FOR SELECT
  USING (auth.uid() = faculty_id OR auth.uid() = absent_faculty_id OR is_admin(auth.uid()));

CREATE POLICY "Faculty can insert their own alterations"
  ON public.alterations
  FOR INSERT
  WITH CHECK (auth.uid() = faculty_id);

CREATE POLICY "Faculty can update their own alterations"
  ON public.alterations
  FOR UPDATE
  USING (auth.uid() = faculty_id OR is_admin(auth.uid()));

CREATE POLICY "Admins can manage all alterations"
  ON public.alterations
  FOR ALL
  USING (is_admin(auth.uid()));

-- Create trigger for updated_at
CREATE TRIGGER update_alterations_updated_at
  BEFORE UPDATE ON public.alterations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Add indexes for better performance
CREATE INDEX idx_alterations_faculty_id ON public.alterations(faculty_id);
CREATE INDEX idx_alterations_date ON public.alterations(date);
CREATE INDEX idx_alterations_status ON public.alterations(status);