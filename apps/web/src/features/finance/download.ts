import type { FinanceFile } from './model';

/**
 * Saves a server-built `.xlsx` (base64 in JSON: the contract describes JSON
 * only, plan/09 §3.7) through a temporary object URL.
 */
export function saveFinanceFile(file: FinanceFile): void {
  const binary = atob(file.contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.fileName;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
