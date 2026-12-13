-- Exercise library corrections from the external audit (December 2026). Mirrors supabase/data/exercise-library.json.
-- Only system exercises (owner_id is null) are touched; coaches' own exercises are not. A coach should still review the library.

-- 1. Equipment, movement pattern and level fixes:
--    weighted or barbell exercises were tagged bodyweight, so they appeared in "no equipment" sessions;
--    chest flys were listed under shoulder; a few entry-level jumps were marked intermediate, so a beginner jump session had no jumps.
update public.exercises set equipment = '{"barbell"}'::text[], updated_at = now() where owner_id is null and name = 'Conventional Deadlifts';
update public.exercises set equipment = '{"dumbbell","bench"}'::text[], updated_at = now() where owner_id is null and name = 'Single Leg Weighted Hip Thrust';
update public.exercises set equipment = '{"dumbbell","box"}'::text[], updated_at = now() where owner_id is null and name = 'Deficit Single Leg Weighted Heel Raise';
update public.exercises set equipment = '{"dumbbell","box"}'::text[], updated_at = now() where owner_id is null and name = 'Weighted Front Foot Elevated Heel Raise';
update public.exercises set equipment = '{"dumbbell"}'::text[], updated_at = now() where owner_id is null and name = 'Weighted Countermovement Jump';
update public.exercises set equipment = '{"dumbbell"}'::text[], updated_at = now() where owner_id is null and name = 'Weighted Repeat Countermovement Jumps';
update public.exercises set equipment = '{"weight plate"}'::text[], updated_at = now() where owner_id is null and name = 'Weighted Push-Ups';
update public.exercises set equipment = '{"smith machine","box"}'::text[], updated_at = now() where owner_id is null and name = 'Feet Elevated Inverted Row';
update public.exercises set equipment = '{"dumbbell"}'::text[], updated_at = now() where owner_id is null and name = 'Supine Weighted Shoulder External Rotation';
update public.exercises set equipment = '{"dumbbell"}'::text[], updated_at = now() where owner_id is null and name = 'Supine Weighted Shoulder External Rotation (Extra Range)';
update public.exercises set equipment = '{"dumbbell"}'::text[], updated_at = now() where owner_id is null and name = 'Supine Weighted Shoulder Internal Rotation';
update public.exercises set equipment = '{"dumbbell"}'::text[], updated_at = now() where owner_id is null and name = 'Weighted Deadbug';
update public.exercises set equipment = '{"dumbbell","bench"}'::text[], updated_at = now() where owner_id is null and name = 'Decline Crunch Weighted';
update public.exercises set movement_pattern = 'Horizontal push', primary_muscles = '{"chest"}'::text[], updated_at = now() where owner_id is null and name = 'DB Fly';
update public.exercises set movement_pattern = 'Horizontal push', primary_muscles = '{"chest"}'::text[], updated_at = now() where owner_id is null and name = 'Incline DB Fly';
update public.exercises set movement_pattern = 'Horizontal push', primary_muscles = '{"chest"}'::text[], updated_at = now() where owner_id is null and name = 'Machine Flys';
update public.exercises set difficulty = 'beginner', updated_at = now() where owner_id is null and name = 'Double Leg Pogos';
update public.exercises set difficulty = 'beginner', updated_at = now() where owner_id is null and name = 'Double Leg Lateral Pogos';
update public.exercises set difficulty = 'beginner', updated_at = now() where owner_id is null and name = 'Countermovement Jump';
update public.exercises set difficulty = 'beginner', updated_at = now() where owner_id is null and name = 'Seated Vertical Jump';
update public.exercises set difficulty = 'beginner', updated_at = now() where owner_id is null and name = 'Box Jumps';

-- 2. General warm-up exercises (the library had none in the warm-up category). No video yet.
insert into public.exercises (owner_id, name, category, movement_pattern, primary_muscles, equipment, difficulty, tags, source)
select null, v.name, 'warmup', v.pattern, v.muscles, v.equipment, 'beginner', '{warm-up}', 'Performance360 exercise library'
  from (values
    ('Easy Jog', 'General warm-up', '{"full body"}'::text[], '{"bodyweight"}'::text[]),
    ('Jumping Jacks', 'Jump / hop', '{"full body"}'::text[], '{"bodyweight"}'::text[]),
    ('A-Skip', 'Jump / hop', '{"lower body"}'::text[], '{"bodyweight"}'::text[]),
    ('High Knees', 'Jump / hop', '{"lower body"}'::text[], '{"bodyweight"}'::text[]),
    ('Butt Kicks', 'General warm-up', '{"lower body"}'::text[], '{"bodyweight"}'::text[]),
    ('Leg Swings (Front to Back)', 'General warm-up', '{"lower body"}'::text[], '{"bodyweight"}'::text[]),
    ('Leg Swings (Side to Side)', 'Hip adduction', '{"lower body"}'::text[], '{"bodyweight"}'::text[]),
    ('Walking Lunge with Reach', 'Squat / lunge', '{"lower body"}'::text[], '{"bodyweight"}'::text[]),
    ('Inchworm', 'General warm-up', '{"full body"}'::text[], '{"bodyweight"}'::text[]),
    ('World''s Greatest Stretch', 'General warm-up', '{"full body"}'::text[], '{"bodyweight"}'::text[]),
    ('Arm Circles', 'Shoulder / rotator cuff', '{"shoulders"}'::text[], '{"bodyweight"}'::text[]),
    ('Band Pull-Apart', 'Horizontal pull', '{"upper back","shoulders"}'::text[], '{"band"}'::text[]),
    ('Thoracic Rotation on All Fours', 'Rotation', '{"upper back"}'::text[], '{"bodyweight"}'::text[])
  ) as v(name, pattern, muscles, equipment)
 where not exists (select 1 from public.exercises e where e.owner_id is null and not e.archived and lower(e.name) = lower(v.name));
