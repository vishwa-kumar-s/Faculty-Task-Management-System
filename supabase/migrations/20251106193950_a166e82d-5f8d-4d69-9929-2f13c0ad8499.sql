-- Add new fields to faculty_details table
ALTER TABLE public.faculty_details
ADD COLUMN IF NOT EXISTS blood_group text,
ADD COLUMN IF NOT EXISTS domain_specialization text,
ADD COLUMN IF NOT EXISTS teaching_experience integer;