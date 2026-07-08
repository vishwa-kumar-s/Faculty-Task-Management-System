-- Add period_number column to student_attendance table
ALTER TABLE public.student_attendance 
ADD COLUMN IF NOT EXISTS period_number integer;

-- Add a comment for clarity
COMMENT ON COLUMN public.student_attendance.period_number IS 'Period number (1-8) for attendance tracking';

-- Create an index on period_number for better query performance
CREATE INDEX IF NOT EXISTS idx_student_attendance_period ON public.student_attendance(period_number);

-- Make subject_id nullable since we're switching to period-based attendance
ALTER TABLE public.student_attendance ALTER COLUMN subject_id DROP NOT NULL;