-- DR-0066: the system draws a payout batch on the 1st and the 15th. Such a batch
-- has no creator; locking, approving and paying it still record who did.
ALTER TABLE "payout_batches" ALTER COLUMN "created_by_user_id" DROP NOT NULL;
