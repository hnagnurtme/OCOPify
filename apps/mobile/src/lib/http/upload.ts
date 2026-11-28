/**
 * Uploads a local file (an `expo-image-picker` URI) straight to a presigned
 * storage URL with PUT.
 *
 * It deliberately bypasses the API client: the presigned URL already carries
 * its own signature, so it must not get the API base URL or auth headers.
 */
export async function uploadToPresignedUrl(
  uploadUrl: string,
  localUri: string,
  contentType: string,
): Promise<void> {
  const localResponse = await fetch(localUri);
  const blob = await localResponse.blob();
  await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
  });
}
