-- Staff can delete a Work log entry.
create policy hours_log_delete_staff on public.hours_log for delete using (is_staff());
