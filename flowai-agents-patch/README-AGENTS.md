# FlowAI — Agents implementation

This patch implements the first real Agents CRUD layer.

## Files

- `app/agents/page.tsx`
- `app/agents/new/page.tsx`
- `app/agents/[id]/page.tsx`
- `app/api/agents/route.ts`
- `app/api/agents/[id]/route.ts`
- `components/agents/agent-form.tsx`
- `components/agents/agent-list.tsx`

## Sidebar

Your current sidebar already contains an Agents item, but it is a button without an href. Change:

```tsx
{ label: "Agents", icon: "agent" }
```

to:

```tsx
{ label: "Agents", href: "/agents", icon: "agent" }
```

## Security

The API always gets the authenticated user and current workspace server-side via `requireCurrentWorkspace()`.

The client never supplies `workspace_id` or `created_by`.

Supabase RLS remains the final authorization layer.

## Important

The schema already contains the `agents` table, enum and RLS policies, so this patch does not include SQL changes.

## Validation

Run:

```powershell
npm.cmd run build
```

Then:

1. Open `/agents`.
2. Create an agent.
3. Confirm it appears in Supabase.
4. Edit it.
5. Delete it.

The implementation does not connect agents to an LLM yet. It only persists their configuration.
