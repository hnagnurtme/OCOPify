-- Serves the admin product queue's `submittedAt`: newest VENDOR_PRODUCT_SUBMITTED
-- per product, looked up by (resource_type, resource_id, action) and ordered by
-- created_at DESC. No existing index covers these columns (vendor_id, actor_id
-- and created_at are single-column). Index only; RLS on audit_logs is untouched.
CREATE INDEX "idx_audit_logs_resource_action_created" ON "audit_logs" USING btree ("resource_type","resource_id","action","created_at" DESC NULLS LAST);
