-- OPTIONAL DEMO DATA ONLY.
-- Run only against a development/test database, never a live care-record database.
-- Requires the canonical public.fall table from supabase_migration.sql.
-- Creates up to three clearly marked sample incidents for existing active residents.
-- Safe to rerun: matching demo incidents are not inserted again.

BEGIN;

WITH active_residents AS (
    SELECT
        resident_id,
        ROW_NUMBER() OVER (ORDER BY resident_id) AS sample_number
    FROM (
        SELECT resident_id
        FROM public.residents
        WHERE status = 'active'
        ORDER BY resident_id
        LIMIT 3
    ) AS selected_residents
),
demo_falls AS (
    SELECT
        resident.resident_id,
        demo.fall_datetime,
        demo.location,
        demo.description,
        demo.injury_details,
        demo.immediate_actions,
        demo.reported_by
    FROM active_residents AS resident
    JOIN LATERAL (
        VALUES
            (
                1,
                NOW() - INTERVAL '2 hours',
                'Common area (DEMO)',
                'DEMO DATA ONLY - sample incident in a common area; not a real event.',
                'DEMO DATA ONLY - sample description: no injury reported.',
                'DEMO DATA ONLY - sample action: staff notified for demonstration purposes.',
                'DEMO DATA ONLY'
            ),
            (
                2,
                NOW() - INTERVAL '3 days',
                'Bedroom (DEMO)',
                'DEMO DATA ONLY - sample incident beside a bed; not a real event.',
                'DEMO DATA ONLY - sample description: assessment details are fictional.',
                'DEMO DATA ONLY - sample action: observation recorded for demonstration purposes.',
                'DEMO DATA ONLY'
            ),
            (
                3,
                NOW() - INTERVAL '10 days',
                'Bathroom (DEMO)',
                'DEMO DATA ONLY - sample incident in a bathroom; not a real event.',
                'DEMO DATA ONLY - sample description: assessment details are fictional.',
                'DEMO DATA ONLY - sample action: follow-up noted for demonstration purposes.',
                'DEMO DATA ONLY'
            )
    ) AS demo(
        sample_number,
        fall_datetime,
        location,
        description,
        injury_details,
        immediate_actions,
        reported_by
    ) ON demo.sample_number = resident.sample_number
)
INSERT INTO public.fall (
    resident_id,
    fall_datetime,
    location,
    description,
    injury_details,
    immediate_actions,
    reported_by
)
SELECT
    demo.resident_id,
    demo.fall_datetime,
    demo.location,
    demo.description,
    demo.injury_details,
    demo.immediate_actions,
    demo.reported_by
FROM demo_falls AS demo
WHERE NOT EXISTS (
    SELECT 1
    FROM public.fall AS existing
    WHERE existing.resident_id = demo.resident_id
      AND existing.description = demo.description
      AND existing.reported_by = 'DEMO DATA ONLY'
)
RETURNING fall_id, resident_id, fall_datetime, description;

COMMIT;
