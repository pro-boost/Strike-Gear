-- Create a logging table
create table if not exists public.function_logs (
    id uuid default gen_random_uuid() primary key,
    function_name text not null,
    log_message text not null,
    created_at timestamptz default now()
);

-- Drop the existing function if it exists
drop function if exists public.update_product_positions(jsonb);
drop function if exists public.reorder_category_products(uuid, uuid[]);

-- Create the new function
create or replace function public.reorder_category_products(
  p_category_id uuid,
  ordered_product_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
  update_count integer;
  current_state jsonb;
begin
  -- Initialize result object
  result := jsonb_build_object(
    'success', false,
    'steps', jsonb_build_array(),
    'error', null,
    'current_state', null,
    'category_id', p_category_id,
    'ordered_ids', ordered_product_ids
  );

  -- Log the start of the operation
  result := jsonb_set(
    result,
    '{steps}',
    (result->'steps') || jsonb_build_object(
      'step', 'start',
      'timestamp', now(),
      'message', 'Starting category reorder operation'
    )
  );

  -- Input validation
  if p_category_id is null then
    result := jsonb_set(
      result,
      '{error}',
      jsonb_build_object(
        'message', 'Category ID is required',
        'code', 'INVALID_INPUT',
        'details', 'The category ID must not be null'
      )
    );
    return result;
  end if;

  if array_length(ordered_product_ids, 1) is null then
    result := jsonb_set(
      result,
      '{error}',
      jsonb_build_object(
        'message', 'No product IDs provided',
        'code', 'INVALID_INPUT',
        'details', 'The ordered product IDs array must not be empty'
      )
    );
    return result;
  end if;

  -- Verify category exists
  if not exists (select 1 from public.categories where id = p_category_id) then
    result := jsonb_set(
      result,
      '{error}',
      jsonb_build_object(
        'message', 'Category not found',
        'code', 'CATEGORY_NOT_FOUND',
        'details', format('Category with ID %s does not exist', p_category_id)
      )
    );
    return result;
  end if;

  -- Verify all products exist and belong to the category
  if exists (
    select 1
    from unnest(ordered_product_ids) as pid
    left join public.products p on p.id = pid
    where p.id is null or p.category_id != p_category_id
  ) then
    result := jsonb_set(
      result,
      '{error}',
      jsonb_build_object(
        'message', 'Invalid product IDs',
        'code', 'INVALID_PRODUCTS',
        'details', 'All products must exist and belong to the specified category'
      )
    );
    return result;
  end if;

  -- Capture current state
  select jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'category_id', p.category_id,
      'position', p.position
    ) order by p.position
  )
  into current_state
  from public.products p
  where p.id = any(ordered_product_ids);

  result := jsonb_set(result, '{current_state}', current_state);

  -- Log current state capture
  result := jsonb_set(
    result,
    '{steps}',
    (result->'steps') || jsonb_build_object(
      'step', 'capture_state',
      'timestamp', now(),
      'message', 'Captured current state of products',
      'state', current_state
    )
  );

  begin
    -- Update positions using array_position to get the new position
    update public.products p
    set position = array_position(ordered_product_ids, p.id) - 1
    where p.id = any(ordered_product_ids)
    and p.category_id = p_category_id;

    -- Get the count of affected rows
    get diagnostics update_count = row_count;

    -- Verify all products were updated
    if update_count != array_length(ordered_product_ids, 1) then
      raise exception 'Not all products were updated';
    end if;

    -- Log successful update
    result := jsonb_set(
      result,
      '{steps}',
      (result->'steps') || jsonb_build_object(
        'step', 'update_positions',
        'timestamp', now(),
        'message', 'Updated product positions',
        'rows_updated', update_count
      )
    );

    -- Set success to true
    result := jsonb_set(result, '{success}', 'true'::jsonb);

  exception when others then
    -- Log the error
    result := jsonb_set(
      result,
      '{error}',
      jsonb_build_object(
        'message', SQLERRM,
        'code', SQLSTATE,
        'details', 'Error occurred during position update'
      )
    );
    return result;
  end;

  return result;
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.reorder_category_products(uuid, uuid[]) to authenticated;

-- Grant access to the logs table
grant select on public.function_logs to authenticated;

-- Add comment to the function
comment on function public.reorder_category_products(uuid, uuid[]) is 'Reorders all products in a category based on the provided array of product IDs. Positions are assigned based on the order in the array, starting from 0.'; 