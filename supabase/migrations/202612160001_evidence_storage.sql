-- Evidence storage hardening.
-- 1. Storage enforces the 50 MiB evidence cap before it accepts any bytes.
-- 2. Members may only upload directly. INSERT also covers minting signed
--    upload URLs and copying objects, and a signed URL is checked only when it
--    is created.
-- 3. The policy check moves out of `public`, so the Data API cannot call it as
--    an RPC.

update storage.buckets
set file_size_limit = 52428800
where id = 'opendram-evidence';

drop policy opendram_evidence_read on storage.objects;
drop policy opendram_evidence_insert on storage.objects;
drop function public.opendram_evidence_allowed(text, text);

-- Not exposed by the Data API. Policies run as `authenticated`, so that role
-- needs USAGE here and EXECUTE on this one function, and nothing else.
create schema opendram_policy;
revoke all on schema opendram_policy from public, anon, authenticated;
grant usage on schema opendram_policy to authenticated;

create function opendram_policy.evidence_allowed(object_name text, mode text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from opendram.evidence e
    join opendram.members m on m.user_id = auth.uid() and m.active
    join auth.sessions s on s.user_id = m.user_id
      and s.id::text = auth.jwt()->>'session_id'
      and (m.session_after is null or s.created_at >= m.session_after)
    where e.object_id::text = object_name
      and (
        (mode = 'read' and e.state = 'ready' and m.role in ('owner', 'compliance'))
        or (mode = 'upload' and e.state = 'pending' and e.uploaded_by = m.user_id
          and e.created_at > now() - interval '1 hour')
      )
  );
$$;
revoke all on function opendram_policy.evidence_allowed(text, text) from public, anon;
grant execute on function opendram_policy.evidence_allowed(text, text) to authenticated;

create policy opendram_evidence_read on storage.objects for select to authenticated
using (
  bucket_id = 'opendram-evidence'
  and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.get_authenticated_info'])
  and opendram_policy.evidence_allowed(name, 'read')
);

create policy opendram_evidence_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'opendram-evidence'
  and storage.allow_only_operation('storage.object.upload')
  and opendram_policy.evidence_allowed(name, 'upload')
);
