-- The payout bank list is a public catalogue, but `banks_access_policy` (0015)
-- opened it only to `admin` and `public`. A shop's own request runs in `vendor`
-- mode, so `VendorBankAccountRepository.findBank` saw no row at all and every
-- change request failed with BANK_NOT_AVAILABLE, even for an active bank.
-- Reading is widened to `vendor`, still only for active rows; writing stays
-- admin-only (WITH CHECK is unchanged).
--
-- Down (by hand): re-run the 0015 body of `banks_access_policy`.
ALTER POLICY banks_access_policy ON public.banks
USING (
  current_setting('app.access_mode', true) = 'admin'
  OR (
    current_setting('app.access_mode', true) IN ('public', 'vendor')
    AND is_active = true
  )
);
