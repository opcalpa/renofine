-- Seeds 5 000 synthetic pieces into the e2e Pro account's project "RAG-eval latens" for evals/rag-latency.mjs.
-- Replace :PID with that project's id, run via the Management API or SQL editor, measure, then:
--   delete from indexed_documents where project_id = ':PID';   (cascades to the pieces, ~30 MB)
delete from indexed_documents where project_id=':PID';
with docs as (
  insert into indexed_documents (project_id, file_path, file_name, etag, mime_type, status, pages, chunk_count, indexed_at)
  select ':PID', 'projects/:PID/Last/doc'||g||'.pdf', 'doc'||g||'.pdf', 'e'||g, 'application/pdf', 'indexed', 100, 100, now()
  from generate_series(1,50) g returning id, file_path)
insert into document_chunks (document_id, project_id, file_path, page, chunk_index, content, embedding)
select d.id, ':PID', d.file_path, p, 0,
  'Sida '||p||' i '||d.file_path||'. Garanti, kakel, fog, tätskikt, faktura '||(4000+p)||' och betalning '||md5(d.file_path||p)||repeat(' Text om renovering av badrum och kök med material och arbete.', 30),
  (select array_agg(random()-0.5)::extensions.vector from generate_series(1,1536) where p>0)
from docs d, generate_series(1,100) p;
