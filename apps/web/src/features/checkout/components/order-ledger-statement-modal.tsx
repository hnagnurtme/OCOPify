import { Copy, FileText, Hash, Loader2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { createPortal } from 'react-dom';

import { useOrderStatement } from '@/features/checkout/api';
import { formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

export interface OrderLedgerStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderCode: string;
}

export function OrderLedgerStatementModal({
  isOpen,
  onClose,
  orderCode,
}: OrderLedgerStatementModalProps) {
  const { showToast } = useToast();
  const { data: statement, isLoading, isError } = useOrderStatement(orderCode, isOpen);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCopyHash = (hash: string) => {
    void navigator.clipboard.writeText(hash);
    showToast({ type: 'success', message: 'Đã sao chép mã băm SHA-256!' });
  };

  return createPortal(
    <div
      data-testid="ledger-statement-modal-overlay"
      className="backdrop-blur-xs fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
    >
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
        {/* Header Modal */}
        <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold">Sao kê Sổ cái Bất biến & Bằng chứng Đối soát</h3>
              <p className="text-xs text-slate-400">Đơn hàng #{orderCode} • Chuỗi băm SHA-256</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng sao kê"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nội dung Sổ cái */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {isLoading ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#1E4D2B]" />
            </div>
          ) : isError || !statement ? (
            <div
              data-testid="ledger-error-state"
              className="rounded-xl bg-red-50 p-6 text-center text-red-800"
            >
              Không thể tải sao kê sổ cái lúc này.
            </div>
          ) : (
            <>
              {/* Huy hiệu xác minh toàn vẹn mật mã học */}
              <div
                data-testid="ledger-integrity-banner"
                className={`flex items-center justify-between rounded-xl border p-4 ${
                  statement.ledgerIntegrityVerified
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-red-300 bg-red-50 text-red-950'
                }`}
              >
                <div className="flex items-center gap-3">
                  {statement.ledgerIntegrityVerified ? (
                    <ShieldCheck className="h-8 w-8 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-8 w-8 text-red-600" />
                  )}
                  <div>
                    <h4 className="text-sm font-bold">
                      {statement.ledgerIntegrityVerified
                        ? 'Toàn vẹn Sổ cái Mật mã học (Tamper-Proof Ledger)'
                        : 'Cảnh báo tính toàn vẹn Sổ cái'}
                    </h4>
                    <p className="text-xs opacity-80">
                      Tất cả {statement.totalLedgerEntries} bút toán kép được liên kết bằng chuỗi
                      băm SHA-256 liên tục, đảm bảo số liệu kế toán không thể bị sửa đổi trái phép.
                    </p>
                  </div>
                </div>

                <span
                  data-testid="ledger-verified-badge"
                  className="shadow-xs rounded-full bg-white/80 px-3 py-1 font-mono text-xs font-bold"
                >
                  {statement.ledgerIntegrityVerified ? 'VERIFIED' : 'FAILED'}
                </span>
              </div>

              {/* Bảng bút toán kép Sổ cái */}
              <div className="overflow-hidden rounded-xl border border-gray-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-gray-200 bg-gray-50 font-semibold uppercase text-gray-500">
                    <tr>
                      <th className="px-4 py-3">STT</th>
                      <th className="px-4 py-3">Loại bút toán</th>
                      <th className="px-4 py-3">Tài khoản</th>
                      <th className="px-4 py-3">Chiều</th>
                      <th className="px-4 py-3 text-right">Số tiền</th>
                      <th className="px-4 py-3">Băm SHA-256 (Hash)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {statement.ledgerEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        data-testid={`ledger-entry-row-${String(entry.sequenceNo)}`}
                        className="hover:bg-gray-50/80"
                      >
                        <td className="px-4 py-3 font-mono text-gray-500">#{entry.sequenceNo}</td>
                        <td className="px-4 py-3 font-semibold text-gray-900">{entry.entryType}</td>
                        <td className="px-4 py-3 text-gray-600">{entry.accountBucket}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              entry.direction === 'CREDIT'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {entry.direction}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-gray-900">
                          {formatVnd(entry.amountMinor)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              handleCopyHash(entry.entryHash);
                            }}
                            className="flex items-center gap-1 font-mono text-[11px] text-gray-500 hover:text-gray-900"
                            title={entry.entryHash}
                          >
                            <Hash className="h-3 w-3 text-gray-400" />
                            <span>{entry.entryHash.slice(0, 10)}...</span>
                            <Copy className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Footer Modal */}
        <div className="flex justify-end border-t border-gray-100 bg-gray-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg bg-gray-800 px-5 text-xs font-semibold text-white hover:bg-gray-900"
          >
            Đóng sao kê
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
