-- The library corrections are in place: weighted exercises need equipment, flys are chest work,
-- entry-level jumps exist for beginners, and there are general warm-ups.

select tests.check((select equipment from public.exercises where owner_id is null and name = 'Conventional Deadlifts') = '{barbell}', 'a deadlift needs a barbell');
select tests.check(not exists (select 1 from public.exercises where owner_id is null and name ilike 'weighted%' and equipment = '{bodyweight}'), 'no weighted exercise is tagged bodyweight');
select tests.check((select primary_muscles from public.exercises where owner_id is null and name = 'DB Fly') = '{chest}', 'a fly is a chest exercise');
select tests.check((select count(*) from public.exercises where owner_id is null and category = 'plyometrics' and difficulty = 'beginner' and not archived) >= 3, 'beginners have jumps');
select tests.check((select count(*) from public.exercises where owner_id is null and category = 'warmup' and not archived) >= 8, 'there are general warm-ups');
select tests.check((select count(*) from public.exercises where owner_id is null and name = 'Easy Jog') = 1, 'each warm-up is added once');
select tests.check((select count(*) from public.exercises where owner_id is null and category = 'warmup' and not archived) = 13, 'all 13 warm-ups are active, including names an older archived exercise used (A-Skip)');
