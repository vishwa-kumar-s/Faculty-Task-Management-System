-- Add year_of_study column to timetable table
ALTER TABLE public.timetable 
ADD COLUMN IF NOT EXISTS year_of_study integer DEFAULT 1;

-- Add section column to timetable table  
ALTER TABLE public.timetable 
ADD COLUMN IF NOT EXISTS section text;

-- Add subject abbreviation column to subjects table
ALTER TABLE public.subjects 
ADD COLUMN IF NOT EXISTS abbreviation text;

-- Add credits column to subjects table
ALTER TABLE public.subjects 
ADD COLUMN IF NOT EXISTS credits integer DEFAULT 3;