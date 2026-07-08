-- Create table to track which announcements faculty have read
CREATE TABLE IF NOT EXISTS public.announcement_reads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(announcement_id, user_id)
);

-- Enable RLS
ALTER TABLE public.announcement_reads ENABLE ROW LEVEL SECURITY;

-- Users can view their own reads
CREATE POLICY "Users can view their own announcement reads"
ON public.announcement_reads
FOR SELECT
USING (auth.uid() = user_id);

-- Users can insert their own reads
CREATE POLICY "Users can insert their own announcement reads"
ON public.announcement_reads
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Admins can manage all reads
CREATE POLICY "Admins can manage all announcement reads"
ON public.announcement_reads
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Add target_all_departments column to announcements if not exists
ALTER TABLE public.announcements 
ADD COLUMN IF NOT EXISTS target_all_departments BOOLEAN DEFAULT false;

-- Create function to auto-delete expired announcements (can be called by cron)
CREATE OR REPLACE FUNCTION public.cleanup_expired_announcements()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.announcements
  WHERE expires_at IS NOT NULL AND expires_at < now();
END;
$$;