-- First, let's verify the logs table exists and has the right structure
do $$
begin
  if not exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'function_logs') then
    create table public.function_logs (
      id uuid default gen_random_uuid() primary key,
      function_name text not null,
      log_message text not null,
      created_at timestamptz default now()
    );
  end if;
end $$;

-- Create a test function that will write to the logs
create or replace function public.test_logging()
returns text
language plpgsql
security definer
as $$
begin
  -- Try to insert a test log
  insert into public.function_logs (function_name, log_message)
  values ('test_logging', 'Test log message at ' || now()::text);
  
  return 'Log entry created. Check the function_logs table.';
exception
  when others then
    -- If there's an error, try to log it
    begin
      insert into public.function_logs (function_name, log_message)
      values ('test_logging', 'Error in test_logging: ' || sqlerrm);
    exception
      when others then
        -- If we can't even log the error, return it
        return 'Failed to create log entry. Error: ' || sqlerrm;
    end;
    return 'Error occurred: ' || sqlerrm;
end;
$$;

-- Grant necessary permissions
grant execute on function public.test_logging() to authenticated;
grant select, insert on public.function_logs to authenticated;
grant usage on schema public to authenticated;

-- Add a comment
comment on function public.test_logging() is 'Test function to verify logging system works'; 