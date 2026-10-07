-- File metadata without an entity, and every document type the app knows.
--
-- 1. chk_entity_link — dropped on purpose 2026-03-24
--    (20260324100000_drop_entity_link_constraint.sql: "This enables storing
--    AI-extracted metadata (vendor, date, amount) on files that haven't been
--    linked to a specific entity yet"), then re-added 2026-05-12 when
--    purchase_order_id arrived (20260512100000). The rows it was dropped for are
--    exactly the "orphans" that re-add called drift. Since then every amount,
--    date, vendor and category set on a file that is not linked to a task, room
--    or purchase has been refused — silently, until the Files tab started
--    showing write errors (2026-10-07).
--
-- 2. task_file_links_file_type_check — allowed 6 values while the document
--    catalog (docs/dokumenttyper-2026-09.md, smartUploadService
--    DOCUMENT_TYPE_CATALOG) has 12. A drawing, delivery note, inspection report,
--    certificate or permit could not be recorded as what it is.
--
-- Revert (manual, in order):
--   ALTER TABLE public.task_file_links DROP CONSTRAINT IF EXISTS task_file_links_file_type_check;
--   ALTER TABLE public.task_file_links ADD CONSTRAINT task_file_links_file_type_check
--     CHECK (file_type IN ('invoice', 'receipt', 'contract', 'quote', 'specification', 'other'));
--   ALTER TABLE public.task_file_links ADD CONSTRAINT chk_entity_link
--     CHECK (task_id IS NOT NULL OR room_id IS NOT NULL OR material_id IS NOT NULL
--            OR purchase_order_id IS NOT NULL) NOT VALID;

ALTER TABLE public.task_file_links DROP CONSTRAINT IF EXISTS chk_entity_link;

ALTER TABLE public.task_file_links DROP CONSTRAINT IF EXISTS task_file_links_file_type_check;
ALTER TABLE public.task_file_links
  ADD CONSTRAINT task_file_links_file_type_check
  CHECK (file_type IN (
    'quote', 'invoice', 'receipt', 'delivery_note',
    'contract', 'inspection_report', 'certificate', 'permit',
    'floor_plan', 'specification',
    'product_image', 'other'
  ));
