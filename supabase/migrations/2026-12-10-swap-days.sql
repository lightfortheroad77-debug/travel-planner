-- One-time update for existing databases: swap two days on the Overview.
-- Run once in the Supabase SQL Editor. Safe to run again; changes no data.
create or replace function public.swap_trip_days(
  p_trip_id uuid, p_day_a integer, p_day_b integer
) returns void language plpgsql security invoker set search_path = 'public' as $$
begin
  if not public.owns_trip(p_trip_id) then raise exception 'Not authorised'; end if;
  if p_day_a < 1 or p_day_b < 1 or p_day_a = p_day_b then raise exception 'Choose two different days'; end if;
  insert into public.trip_days(trip_id,day_number)
  values(p_trip_id,p_day_a),(p_trip_id,p_day_b)
  on conflict(trip_id,day_number) do nothing;
  update public.trip_days d
     set title=o.title, notes=o.notes, color=o.color
    from public.trip_days o
   where d.trip_id=p_trip_id and o.trip_id=p_trip_id
     and d.day_number in (p_day_a,p_day_b) and o.day_number in (p_day_a,p_day_b)
     and o.day_number <> d.day_number;
  update public.activities
     set day_number = case when day_number=p_day_a then p_day_b else p_day_a end
   where trip_id=p_trip_id and day_number in (p_day_a,p_day_b);
  update public.tasks
     set linked_day = case when linked_day=p_day_a then p_day_b else p_day_a end
   where trip_id=p_trip_id and linked_day in (p_day_a,p_day_b);
end;
$$;
revoke all on function public.swap_trip_days(uuid,integer,integer) from public;
grant execute on function public.swap_trip_days(uuid,integer,integer) to authenticated;
notify pgrst, 'reload schema';
