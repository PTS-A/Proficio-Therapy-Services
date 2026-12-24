-- Idempotent migration: persist CREDORA platform launch epoch for consistent System Uptime
-- across restarts and deployments (no hardcoded display uptime in UI).
INSERT INTO public.system_config (id, config_data, updated_at)
VALUES (
  'credora_system_launch_v1',
  jsonb_build_object(
    'launchedAt', '2026-10-22T00:00:00-07:00',
    'label', 'CREDORA Platform Launch (PST/PDT)',
    'updatedAt', NOW()
  ),
  NOW()
)
ON CONFLICT (id) DO NOTHING;
