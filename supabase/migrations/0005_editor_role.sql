-- The enum addition must commit before policies and functions use it.
alter type public.user_role add value 'editor';
