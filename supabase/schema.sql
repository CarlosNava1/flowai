 -- FlowAI Supabase schema
-- MVP multi-workspace: Auth + Workspaces + Documents + Chat + Agents + Automations
-- This script is designed for a fresh Supabase project and is re-runnable for development.
-- IMPORTANT: embedding dimension is provisional (1536) and must match the embeddings model chosen later.

BEGIN;

-- ============================================================
-- 1. EXTENSIONS
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- 2. ENUMS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'workspace_member_role') THEN
    CREATE TYPE public.workspace_member_role AS ENUM ('owner', 'admin', 'member');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'workspace_member_status') THEN
    CREATE TYPE public.workspace_member_status AS ENUM ('invited', 'active', 'disabled', 'left');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'document_status') THEN
    CREATE TYPE public.document_status AS ENUM ('queued', 'processing', 'ready', 'failed');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'conversation_message_role') THEN
    CREATE TYPE public.conversation_message_role AS ENUM ('user', 'assistant', 'system', 'tool');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'agent_status') THEN
    CREATE TYPE public.agent_status AS ENUM ('draft', 'active', 'paused', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'automation_status') THEN
    CREATE TYPE public.automation_status AS ENUM ('draft', 'active', 'paused', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'integration_provider') THEN
    CREATE TYPE public.integration_provider AS ENUM (
      'google_drive', 'gmail', 'slack', 'github', 'notion', 'calendar', 'crm', 'custom'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'integration_status') THEN
    CREATE TYPE public.integration_status AS ENUM ('connected', 'disconnected', 'error', 'revoked');
  END IF;
END $$;

-- ============================================================
-- 3. TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at timestamptz,
  default_workspace_id uuid,
  status text NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
  description text,
  plan_tier text NOT NULL DEFAULT 'trial',
  plan_id uuid,
  billing_status text NOT NULL DEFAULT 'active',
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  logo_url text,
  metadata jsonb
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.workspace_member_role NOT NULL DEFAULT 'member',
  status public.workspace_member_status NOT NULL DEFAULT 'active',
  joined_at timestamptz NOT NULL DEFAULT now(),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_seen_at timestamptz,
  UNIQUE(workspace_id, user_id),
  CONSTRAINT workspace_members_owner_status_ck CHECK (
    role <> 'owner' OR status = 'active'
  )
);

CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name text NOT NULL,
  original_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  file_extension text NOT NULL,
  file_size_bytes bigint NOT NULL DEFAULT 0,
  document_type text NOT NULL DEFAULT 'other',
  status public.document_status NOT NULL DEFAULT 'queued',
  checksum text,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  error_message text,
  metadata jsonb
);

CREATE TABLE IF NOT EXISTS public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL DEFAULT 0,
  content text NOT NULL,
  -- Provisional dimension. Change only when the final embedding model is selected.
  embedding vector(1536),
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(document_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL DEFAULT 'New conversation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  metadata jsonb
);

CREATE TABLE IF NOT EXISTS public.conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  role public.conversation_message_role NOT NULL DEFAULT 'user',
  content text NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  token_count integer,
  model_name text,
  metadata jsonb
);

CREATE TABLE IF NOT EXISTS public.agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name text NOT NULL,
  description text,
  system_prompt text NOT NULL,
  status public.agent_status NOT NULL DEFAULT 'draft',
  model_name text NOT NULL DEFAULT 'gpt-4o-mini',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb,
  UNIQUE(workspace_id, name)
);

CREATE TABLE IF NOT EXISTS public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name text NOT NULL,
  description text,
  trigger_type text NOT NULL DEFAULT 'manual',
  trigger_config jsonb NOT NULL DEFAULT '{}',
  actions jsonb NOT NULL DEFAULT '[]',
  enabled boolean NOT NULL DEFAULT true,
  status public.automation_status NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb,
  UNIQUE(workspace_id, name)
);

CREATE TABLE IF NOT EXISTS public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  provider public.integration_provider NOT NULL,
  external_account_id text NOT NULL,
  credential_ref text,
  scopes text[],
  status public.integration_status NOT NULL DEFAULT 'connected',
  connected_at timestamptz,
  expires_at timestamptz,
  metadata jsonb,
  UNIQUE(workspace_id, provider, external_account_id)
);

-- Circular dependency is resolved after both tables exist.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_default_workspace_fkey'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_default_workspace_fkey
      FOREIGN KEY (default_workspace_id)
      REFERENCES public.workspaces(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Ensure existing databases also default workspace ownership to the authenticated user.
ALTER TABLE public.workspaces
  ALTER COLUMN owner_id SET DEFAULT auth.uid();

-- ============================================================
-- 4. INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_profiles_default_workspace ON public.profiles(default_workspace_id);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);

CREATE INDEX IF NOT EXISTS idx_workspaces_owner ON public.workspaces(owner_id);
CREATE INDEX IF NOT EXISTS idx_workspaces_plan_tier ON public.workspaces(plan_tier);
CREATE INDEX IF NOT EXISTS idx_workspaces_archived ON public.workspaces(is_archived);
CREATE INDEX IF NOT EXISTS idx_workspaces_created_at ON public.workspaces(created_at);
CREATE INDEX IF NOT EXISTS idx_workspaces_slug ON public.workspaces(slug);

CREATE UNIQUE INDEX IF NOT EXISTS ux_workspace_members_single_active_owner
  ON public.workspace_members(workspace_id)
  WHERE role = 'owner' AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace ON public.workspace_members(workspace_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON public.workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_role ON public.workspace_members(role);
CREATE INDEX IF NOT EXISTS idx_workspace_members_status ON public.workspace_members(status);

CREATE INDEX IF NOT EXISTS idx_documents_workspace ON public.documents(workspace_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_by ON public.documents(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_documents_status ON public.documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_at ON public.documents(uploaded_at);
CREATE INDEX IF NOT EXISTS idx_documents_type ON public.documents(document_type);
CREATE INDEX IF NOT EXISTS idx_documents_name ON public.documents(name);
CREATE INDEX IF NOT EXISTS idx_documents_storage_path ON public.documents(storage_path);

CREATE INDEX IF NOT EXISTS idx_document_chunks_document ON public.document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_workspace ON public.document_chunks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_chunk_index ON public.document_chunks(chunk_index);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
  ON public.document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_conversations_workspace ON public.conversations(workspace_id);
CREATE INDEX IF NOT EXISTS idx_conversations_creator ON public.conversations(created_by);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON public.conversations(updated_at);

CREATE INDEX IF NOT EXISTS idx_conversation_messages_conversation ON public.conversation_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_workspace ON public.conversation_messages(workspace_id);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_created_at ON public.conversation_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_creator ON public.conversation_messages(created_by);

CREATE INDEX IF NOT EXISTS idx_agents_workspace ON public.agents(workspace_id);
CREATE INDEX IF NOT EXISTS idx_agents_creator ON public.agents(created_by);
CREATE INDEX IF NOT EXISTS idx_agents_status ON public.agents(status);

CREATE INDEX IF NOT EXISTS idx_automations_workspace ON public.automations(workspace_id);
CREATE INDEX IF NOT EXISTS idx_automations_creator ON public.automations(created_by);
CREATE INDEX IF NOT EXISTS idx_automations_enabled ON public.automations(enabled);
CREATE INDEX IF NOT EXISTS idx_automations_status ON public.automations(status);

CREATE INDEX IF NOT EXISTS idx_integrations_workspace ON public.integrations(workspace_id);
CREATE INDEX IF NOT EXISTS idx_integrations_provider ON public.integrations(provider);
CREATE INDEX IF NOT EXISTS idx_integrations_status ON public.integrations(status);
CREATE INDEX IF NOT EXISTS idx_integrations_expires_at ON public.integrations(expires_at);

-- ============================================================
-- 5. FUNCTIONS
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active'
      AND wm.role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_owner(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active'
      AND wm.role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION public.match_document_chunks(
  p_workspace_id uuid,
  p_query_embedding vector(1536),
  p_match_count integer,
  p_similarity_threshold double precision DEFAULT NULL
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  content text,
  metadata jsonb,
  similarity double precision
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'You do not have access to this workspace';
  END IF;

  RETURN QUERY
  SELECT
    dc.id AS chunk_id,
    dc.document_id,
    dc.content,
    dc.metadata,
    1 - (dc.embedding <=> p_query_embedding) AS similarity
  FROM public.document_chunks dc
  WHERE dc.workspace_id = p_workspace_id
    AND dc.embedding IS NOT NULL
    AND (
      p_similarity_threshold IS NULL
      OR 1 - (dc.embedding <=> p_query_embedding) >= p_similarity_threshold
    )
  ORDER BY dc.embedding <=> p_query_embedding ASC
  LIMIT GREATEST(COALESCE(p_match_count, 0), 1);
END;
$$;

-- Prevent moving any resource between workspaces.
CREATE OR REPLACE FUNCTION public.prevent_workspace_id_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id THEN
    RAISE EXCEPTION 'workspace_id cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

-- Keep document_chunks internally consistent.
CREATE OR REPLACE FUNCTION public.validate_document_chunk_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = NEW.document_id
      AND d.workspace_id = NEW.workspace_id
  ) THEN
    RAISE EXCEPTION 'document_chunks.document_id and workspace_id must belong to the same workspace';
  END IF;

  RETURN NEW;
END;
$$;

-- Keep messages internally consistent with their conversation.
CREATE OR REPLACE FUNCTION public.validate_conversation_message_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.id = NEW.conversation_id
      AND c.workspace_id = NEW.workspace_id
  ) THEN
    RAISE EXCEPTION 'conversation_messages.conversation_id and workspace_id must belong to the same workspace';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_profile_default_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.default_workspace_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.workspace_members wm
       WHERE wm.workspace_id = NEW.default_workspace_id
         AND wm.user_id = NEW.id
         AND wm.status = 'active'
     )
  THEN
    RAISE EXCEPTION 'default_workspace_id must belong to an active workspace membership for the user';
  END IF;

  RETURN NEW;
END;
$$;

-- Workspace fields that ADMIN must never change.
-- OWNER changes to owner_id are allowed only during the explicit transfer function.
CREATE OR REPLACE FUNCTION public.validate_workspace_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  transfer_allowed boolean :=
    COALESCE(current_setting('app.allow_ownership_transfer', true), 'false') = 'true';
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Workspace id and created_at cannot be changed';
  END IF;

  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    IF NOT transfer_allowed OR actor IS DISTINCT FROM OLD.owner_id THEN
      RAISE EXCEPTION 'Use transfer_workspace_ownership() to change workspace ownership';
    END IF;
  END IF;

  -- Only the current owner may change sensitive fields.
  IF (
      NEW.slug IS DISTINCT FROM OLD.slug
      OR NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
      OR NEW.plan_id IS DISTINCT FROM OLD.plan_id
      OR NEW.billing_status IS DISTINCT FROM OLD.billing_status
      OR NEW.is_archived IS DISTINCT FROM OLD.is_archived
      OR NEW.metadata IS DISTINCT FROM OLD.metadata
     )
     AND actor IS DISTINCT FROM OLD.owner_id
  THEN
    RAISE EXCEPTION 'Only the workspace owner can change sensitive workspace fields';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM set_config('app.allow_ownership_transfer', 'true', true);

  INSERT INTO public.workspace_members (workspace_id, user_id, role, status)
  VALUES (NEW.id, NEW.owner_id, 'owner', 'active')
  ON CONFLICT (workspace_id, user_id)
  DO UPDATE SET role = 'owner', status = 'active';

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, status)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      'User'
    ),
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Prevent direct ownership changes in workspace_members.
-- Ownership changes are permitted only by the explicit transfer function
-- or during workspace creation.
CREATE OR REPLACE FUNCTION public.validate_workspace_member_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  transfer_allowed boolean :=
    COALESCE(current_setting('app.allow_ownership_transfer', true), 'false') = 'true';
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'owner' AND OLD.status = 'active' THEN
      RAISE EXCEPTION 'Active workspace owner cannot be removed directly';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
  THEN
    RAISE EXCEPTION 'workspace_id and user_id cannot be changed on a membership';
  END IF;

  IF NEW.role = 'owner' AND NEW.status <> 'active' THEN
    RAISE EXCEPTION 'Owner membership must be active';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     AND (NEW.role = 'owner' OR OLD.role = 'owner')
     AND NOT transfer_allowed
  THEN
    RAISE EXCEPTION 'Ownership changes must use transfer_workspace_ownership()';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.transfer_workspace_ownership(
  p_workspace_id uuid,
  p_new_owner_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_owner uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT w.owner_id
  INTO current_owner
  FROM public.workspaces w
  WHERE w.id = p_workspace_id
  FOR UPDATE;

  IF current_owner IS NULL THEN
    RAISE EXCEPTION 'Workspace not found';
  END IF;

  IF current_owner <> auth.uid() THEN
    RAISE EXCEPTION 'Only the current workspace owner can transfer ownership';
  END IF;

  IF p_new_owner_id = current_owner THEN
    RAISE EXCEPTION 'The new owner must be different from the current owner';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = p_new_owner_id
      AND wm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'New owner must already be an active member of the workspace';
  END IF;

  PERFORM set_config('app.allow_ownership_transfer', 'true', true);

  UPDATE public.workspace_members
  SET role = 'member', status = 'active', last_seen_at = now()
  WHERE workspace_id = p_workspace_id
    AND user_id = current_owner;

  UPDATE public.workspace_members
  SET role = 'owner', status = 'active', last_seen_at = now()
  WHERE workspace_id = p_workspace_id
    AND user_id = p_new_owner_id;

  UPDATE public.workspaces
  SET owner_id = p_new_owner_id,
      updated_at = now()
  WHERE id = p_workspace_id;
END;
$$;

-- ============================================================
-- 6. FUNCTION GRANTS
-- ============================================================

REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM anon;

REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_admin(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.is_workspace_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_owner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.match_document_chunks(uuid, vector(1536), integer, double precision) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.match_document_chunks(uuid, vector(1536), integer, double precision) FROM anon;
GRANT EXECUTE ON FUNCTION public.match_document_chunks(uuid, vector(1536), integer, double precision) TO authenticated;

REVOKE ALL ON FUNCTION public.transfer_workspace_ownership(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transfer_workspace_ownership(uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.transfer_workspace_ownership(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.handle_new_workspace() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_workspace() FROM anon;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon;

REVOKE ALL ON FUNCTION public.validate_workspace_member_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_workspace_member_change() FROM anon;

REVOKE ALL ON FUNCTION public.validate_document_chunk_workspace() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_document_chunk_workspace() FROM anon;

REVOKE ALL ON FUNCTION public.validate_conversation_message_workspace() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_conversation_message_workspace() FROM anon;

REVOKE ALL ON FUNCTION public.validate_profile_default_workspace() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_profile_default_workspace() FROM anon;

REVOKE ALL ON FUNCTION public.validate_workspace_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_workspace_update() FROM anon;

REVOKE ALL ON FUNCTION public.prevent_workspace_id_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_workspace_id_change() FROM anon;

-- ============================================================
-- 7. TRIGGERS
-- ============================================================

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_profiles_default_workspace_guard ON public.profiles;
CREATE TRIGGER trg_profiles_default_workspace_guard
BEFORE INSERT OR UPDATE OF default_workspace_id
ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.validate_profile_default_workspace();

DROP TRIGGER IF EXISTS trg_workspaces_updated_at ON public.workspaces;
CREATE TRIGGER trg_workspaces_updated_at
BEFORE UPDATE ON public.workspaces
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_workspaces_update_guard ON public.workspaces;
CREATE TRIGGER trg_workspaces_update_guard
BEFORE UPDATE ON public.workspaces
FOR EACH ROW
EXECUTE FUNCTION public.validate_workspace_update();

DROP TRIGGER IF EXISTS on_workspace_created ON public.workspaces;
CREATE TRIGGER on_workspace_created
AFTER INSERT ON public.workspaces
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_workspace();

DROP TRIGGER IF EXISTS trg_workspace_members_change_guard ON public.workspace_members;
CREATE TRIGGER trg_workspace_members_change_guard
BEFORE UPDATE OF workspace_id, user_id, role, status ON public.workspace_members
FOR EACH ROW
EXECUTE FUNCTION public.validate_workspace_member_change();

DROP TRIGGER IF EXISTS trg_workspace_members_delete_guard ON public.workspace_members;
CREATE TRIGGER trg_workspace_members_delete_guard
BEFORE DELETE ON public.workspace_members
FOR EACH ROW
EXECUTE FUNCTION public.validate_workspace_member_change();

DROP TRIGGER IF EXISTS trg_documents_updated_at ON public.documents;
CREATE TRIGGER trg_documents_updated_at
BEFORE UPDATE ON public.documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_documents_workspace_guard ON public.documents;
CREATE TRIGGER trg_documents_workspace_guard
BEFORE UPDATE OF workspace_id ON public.documents
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS trg_document_chunks_workspace_guard ON public.document_chunks;
CREATE TRIGGER trg_document_chunks_workspace_guard
BEFORE INSERT OR UPDATE OF workspace_id, document_id
ON public.document_chunks
FOR EACH ROW
EXECUTE FUNCTION public.validate_document_chunk_workspace();

DROP TRIGGER IF EXISTS trg_document_chunks_workspace_immutable ON public.document_chunks;
CREATE TRIGGER trg_document_chunks_workspace_immutable
BEFORE UPDATE OF workspace_id ON public.document_chunks
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
BEFORE UPDATE ON public.conversations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_conversations_workspace_guard ON public.conversations;
CREATE TRIGGER trg_conversations_workspace_guard
BEFORE UPDATE OF workspace_id ON public.conversations
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS trg_conversation_messages_workspace_guard ON public.conversation_messages;
CREATE TRIGGER trg_conversation_messages_workspace_guard
BEFORE INSERT OR UPDATE OF workspace_id, conversation_id
ON public.conversation_messages
FOR EACH ROW
EXECUTE FUNCTION public.validate_conversation_message_workspace();

DROP TRIGGER IF EXISTS trg_conversation_messages_workspace_immutable ON public.conversation_messages;
CREATE TRIGGER trg_conversation_messages_workspace_immutable
BEFORE UPDATE OF workspace_id ON public.conversation_messages
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS trg_agents_updated_at ON public.agents;
CREATE TRIGGER trg_agents_updated_at
BEFORE UPDATE ON public.agents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_agents_workspace_guard ON public.agents;
CREATE TRIGGER trg_agents_workspace_guard
BEFORE UPDATE OF workspace_id ON public.agents
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS trg_automations_updated_at ON public.automations;
CREATE TRIGGER trg_automations_updated_at
BEFORE UPDATE ON public.automations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_automations_workspace_guard ON public.automations;
CREATE TRIGGER trg_automations_workspace_guard
BEFORE UPDATE OF workspace_id ON public.automations
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS trg_integrations_workspace_guard ON public.integrations;
CREATE TRIGGER trg_integrations_workspace_guard
BEFORE UPDATE OF workspace_id ON public.integrations
FOR EACH ROW
EXECUTE FUNCTION public.prevent_workspace_id_change();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 8. RLS
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 9. RLS POLICIES
-- No OLD/NEW is used here. Those names exist only in triggers.
-- ============================================================

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
ON public.profiles FOR SELECT
USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
ON public.profiles FOR INSERT
WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
ON public.profiles FOR UPDATE
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own"
ON public.profiles FOR DELETE
USING (id = auth.uid());

DROP POLICY IF EXISTS "workspaces_select_members" ON public.workspaces;
CREATE POLICY "workspaces_select_members"
ON public.workspaces FOR SELECT
USING (public.is_workspace_member(id));

DROP POLICY IF EXISTS "workspaces_insert_authenticated_owner" ON public.workspaces;
CREATE POLICY "workspaces_insert_authenticated_owner"
ON public.workspaces FOR INSERT
WITH CHECK (
  auth.uid() IS NOT NULL
  AND owner_id = auth.uid()
);

DROP POLICY IF EXISTS "workspaces_update_owner" ON public.workspaces;
CREATE POLICY "workspaces_update_owner"
ON public.workspaces FOR UPDATE
USING (public.is_workspace_owner(id))
WITH CHECK (public.is_workspace_owner(id));

DROP POLICY IF EXISTS "workspaces_update_admin_non_sensitive" ON public.workspaces;
CREATE POLICY "workspaces_update_admin_non_sensitive"
ON public.workspaces FOR UPDATE
USING (
  public.is_workspace_admin(id)
  AND NOT public.is_workspace_owner(id)
)
WITH CHECK (
  public.is_workspace_admin(id)
  AND NOT public.is_workspace_owner(id)
);

DROP POLICY IF EXISTS "workspaces_delete_owner" ON public.workspaces;
CREATE POLICY "workspaces_delete_owner"
ON public.workspaces FOR DELETE
USING (public.is_workspace_owner(id));

DROP POLICY IF EXISTS "workspace_members_select_workspace_members" ON public.workspace_members;
CREATE POLICY "workspace_members_select_workspace_members"
ON public.workspace_members FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "workspace_members_insert_admin_or_owner" ON public.workspace_members;
CREATE POLICY "workspace_members_insert_admin_or_owner"
ON public.workspace_members FOR INSERT
WITH CHECK (
  public.is_workspace_admin(workspace_id)
  AND role IN ('member', 'admin')
  AND user_id <> auth.uid()
);

DROP POLICY IF EXISTS "workspace_members_update_owner" ON public.workspace_members;
CREATE POLICY "workspace_members_update_owner"
ON public.workspace_members FOR UPDATE
USING (
  public.is_workspace_owner(workspace_id)
  AND user_id <> auth.uid()
  AND role <> 'owner'
)
WITH CHECK (
  public.is_workspace_owner(workspace_id)
  AND role IN ('member', 'admin')
);

DROP POLICY IF EXISTS "workspace_members_update_admin" ON public.workspace_members;
CREATE POLICY "workspace_members_update_admin"
ON public.workspace_members FOR UPDATE
USING (
  public.is_workspace_admin(workspace_id)
  AND NOT public.is_workspace_owner(workspace_id)
  AND user_id <> auth.uid()
  AND role = 'member'
)
WITH CHECK (
  public.is_workspace_admin(workspace_id)
  AND role IN ('member', 'admin')
);

DROP POLICY IF EXISTS "workspace_members_delete_owner" ON public.workspace_members;
CREATE POLICY "workspace_members_delete_owner"
ON public.workspace_members FOR DELETE
USING (
  public.is_workspace_owner(workspace_id)
  AND user_id <> auth.uid()
  AND role <> 'owner'
);

DROP POLICY IF EXISTS "workspace_members_delete_admin" ON public.workspace_members;
CREATE POLICY "workspace_members_delete_admin"
ON public.workspace_members FOR DELETE
USING (
  public.is_workspace_admin(workspace_id)
  AND NOT public.is_workspace_owner(workspace_id)
  AND role = 'member'
  AND user_id <> auth.uid()
);

DROP POLICY IF EXISTS "documents_select_members" ON public.documents;
CREATE POLICY "documents_select_members"
ON public.documents FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "documents_insert_members" ON public.documents;
CREATE POLICY "documents_insert_members"
ON public.documents FOR INSERT
WITH CHECK (
  public.is_workspace_member(workspace_id)
  AND uploaded_by = auth.uid()
);

DROP POLICY IF EXISTS "documents_update_admin_or_owner_or_uploader" ON public.documents;
CREATE POLICY "documents_update_admin_or_owner_or_uploader"
ON public.documents FOR UPDATE
USING (
  public.is_workspace_admin(workspace_id)
  OR uploaded_by = auth.uid()
)
WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "documents_delete_admin_or_owner_or_uploader" ON public.documents;
CREATE POLICY "documents_delete_admin_or_owner_or_uploader"
ON public.documents FOR DELETE
USING (
  public.is_workspace_admin(workspace_id)
  OR uploaded_by = auth.uid()
);

DROP POLICY IF EXISTS "document_chunks_select_members" ON public.document_chunks;
CREATE POLICY "document_chunks_select_members"
ON public.document_chunks FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "document_chunks_insert_members" ON public.document_chunks;
CREATE POLICY "document_chunks_insert_members"
ON public.document_chunks FOR INSERT
WITH CHECK (
  public.is_workspace_member(workspace_id)
  AND EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = document_chunks.document_id
      AND d.workspace_id = document_chunks.workspace_id
  )
);

DROP POLICY IF EXISTS "document_chunks_update_admin_or_owner" ON public.document_chunks;
CREATE POLICY "document_chunks_update_admin_or_owner"
ON public.document_chunks FOR UPDATE
USING (public.is_workspace_admin(workspace_id))
WITH CHECK (
  public.is_workspace_admin(workspace_id)
);

DROP POLICY IF EXISTS "document_chunks_delete_admin_or_owner" ON public.document_chunks;
CREATE POLICY "document_chunks_delete_admin_or_owner"
ON public.document_chunks FOR DELETE
USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "conversations_select_members" ON public.conversations;
CREATE POLICY "conversations_select_members"
ON public.conversations FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "conversations_insert_members" ON public.conversations;
CREATE POLICY "conversations_insert_members"
ON public.conversations FOR INSERT
WITH CHECK (
  public.is_workspace_member(workspace_id)
  AND created_by = auth.uid()
);

DROP POLICY IF EXISTS "conversations_update_members_or_creator" ON public.conversations;
CREATE POLICY "conversations_update_members_or_creator"
ON public.conversations FOR UPDATE
USING (
  public.is_workspace_admin(workspace_id)
  OR created_by = auth.uid()
)
WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "conversations_delete_admin_or_creator" ON public.conversations;
CREATE POLICY "conversations_delete_admin_or_creator"
ON public.conversations FOR DELETE
USING (
  public.is_workspace_admin(workspace_id)
  OR created_by = auth.uid()
);

DROP POLICY IF EXISTS "conversation_messages_select_members" ON public.conversation_messages;
CREATE POLICY "conversation_messages_select_members"
ON public.conversation_messages FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "conversation_messages_insert_members" ON public.conversation_messages;
CREATE POLICY "conversation_messages_insert_members"
ON public.conversation_messages FOR INSERT
WITH CHECK (
  public.is_workspace_member(workspace_id)
  AND EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.id = conversation_messages.conversation_id
      AND c.workspace_id = conversation_messages.workspace_id
  )
  AND (created_by = auth.uid() OR created_by IS NULL)
);

DROP POLICY IF EXISTS "conversation_messages_update_admin_or_creator" ON public.conversation_messages;
CREATE POLICY "conversation_messages_update_admin_or_creator"
ON public.conversation_messages FOR UPDATE
USING (
  public.is_workspace_admin(workspace_id)
  OR created_by = auth.uid()
)
WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "conversation_messages_delete_admin_or_creator" ON public.conversation_messages;
CREATE POLICY "conversation_messages_delete_admin_or_creator"
ON public.conversation_messages FOR DELETE
USING (
  public.is_workspace_admin(workspace_id)
  OR created_by = auth.uid()
);

DROP POLICY IF EXISTS "agents_select_members" ON public.agents;
CREATE POLICY "agents_select_members"
ON public.agents FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "agents_insert_admin_or_owner" ON public.agents;
CREATE POLICY "agents_insert_admin_or_owner"
ON public.agents FOR INSERT
WITH CHECK (
  public.is_workspace_admin(workspace_id)
  AND created_by = auth.uid()
);

DROP POLICY IF EXISTS "agents_update_admin_or_owner" ON public.agents;
CREATE POLICY "agents_update_admin_or_owner"
ON public.agents FOR UPDATE
USING (public.is_workspace_admin(workspace_id))
WITH CHECK (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "agents_delete_admin_or_owner" ON public.agents;
CREATE POLICY "agents_delete_admin_or_owner"
ON public.agents FOR DELETE
USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "automations_select_members" ON public.automations;
CREATE POLICY "automations_select_members"
ON public.automations FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "automations_insert_admin_or_owner" ON public.automations;
CREATE POLICY "automations_insert_admin_or_owner"
ON public.automations FOR INSERT
WITH CHECK (
  public.is_workspace_admin(workspace_id)
  AND created_by = auth.uid()
);

DROP POLICY IF EXISTS "automations_update_admin_or_owner" ON public.automations;
CREATE POLICY "automations_update_admin_or_owner"
ON public.automations FOR UPDATE
USING (public.is_workspace_admin(workspace_id))
WITH CHECK (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "automations_delete_admin_or_owner" ON public.automations;
CREATE POLICY "automations_delete_admin_or_owner"
ON public.automations FOR DELETE
USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "integrations_select_members" ON public.integrations;
CREATE POLICY "integrations_select_members"
ON public.integrations FOR SELECT
USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "integrations_insert_admin_or_owner" ON public.integrations;
CREATE POLICY "integrations_insert_admin_or_owner"
ON public.integrations FOR INSERT
WITH CHECK (
  public.is_workspace_admin(workspace_id)
  AND created_by = auth.uid()
);

DROP POLICY IF EXISTS "integrations_update_admin_or_owner" ON public.integrations;
CREATE POLICY "integrations_update_admin_or_owner"
ON public.integrations FOR UPDATE
USING (public.is_workspace_admin(workspace_id))
WITH CHECK (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "integrations_delete_admin_or_owner" ON public.integrations;
CREATE POLICY "integrations_delete_admin_or_owner"
ON public.integrations FOR DELETE
USING (public.is_workspace_admin(workspace_id));

-- ============================================================
-- 10. TABLE GRANTS
-- ============================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workspaces TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workspace_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.document_chunks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.conversation_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.automations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.integrations TO authenticated;

COMMIT;
