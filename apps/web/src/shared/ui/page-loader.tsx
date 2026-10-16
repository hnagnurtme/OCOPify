/**
 * Full-page loading spinner.
 */
export function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="border-primary rounded-pill size-8 animate-spin border-4 border-t-transparent" />
    </div>
  );
}
