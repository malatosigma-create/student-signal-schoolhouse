ALTER TABLE public.school_settings
  ADD COLUMN document_logo text NOT NULL DEFAULT 'badge'
  CONSTRAINT school_settings_document_logo_check CHECK (document_logo IN ('badge', 'plain'));