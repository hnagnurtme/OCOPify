export function CartSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left Column (8 cols) */}
      <div className="space-y-4 lg:col-span-8">
        {/* Header bar skeleton */}
        <div className="rounded-overlay bg-muted h-11" />

        {/* 2 Vendor groups skeleton */}
        {[1, 2].map((idx) => (
          <div key={idx} className="rounded-overlay border-border space-y-4 border bg-white p-5">
            <div className="border-border flex items-center justify-between border-b pb-3">
              <div className="rounded-control bg-muted h-5 w-48" />
              <div className="rounded-control bg-muted h-4 w-28" />
            </div>

            {[1, 2].map((itemIdx) => (
              <div key={itemIdx} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-inner bg-muted size-4" />
                  <div className="rounded-overlay bg-muted size-20" />
                  <div className="space-y-2">
                    <div className="rounded-control bg-muted h-4 w-40" />
                    <div className="rounded-control bg-muted h-3 w-28" />
                    <div className="rounded-control bg-muted h-3 w-20" />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="rounded-control bg-muted h-4 w-20" />
                  <div className="rounded-surface bg-muted h-8 w-24" />
                  <div className="rounded-control bg-muted h-4 w-20" />
                </div>
              </div>
            ))}

            <div className="rounded-overlay bg-muted h-10" />
          </div>
        ))}
      </div>

      {/* Right Column (4 cols) */}
      <div className="space-y-4 lg:col-span-4">
        {/* Address Card skeleton */}
        <div className="rounded-overlay border-border h-28 space-y-2 border bg-white p-5">
          <div className="rounded-control bg-muted h-4 w-32" />
          <div className="rounded-control bg-muted h-3 w-44" />
          <div className="rounded-control bg-muted h-3 w-full" />
        </div>

        {/* Order Summary skeleton */}
        <div className="rounded-overlay border-border h-80 space-y-4 border bg-white p-5">
          <div className="rounded-control bg-muted h-5 w-36" />
          <div className="space-y-2.5 pt-2">
            <div className="flex justify-between">
              <div className="rounded-control bg-muted h-3 w-24" />
              <div className="rounded-control bg-muted h-3 w-20" />
            </div>
            <div className="flex justify-between">
              <div className="rounded-control bg-muted h-3 w-20" />
              <div className="rounded-control bg-muted h-3 w-16" />
            </div>
            <div className="rounded-overlay bg-muted h-10" />
          </div>
          <div className="border-border flex items-center justify-between border-t pt-4">
            <div className="rounded-control bg-muted h-4 w-28" />
            <div className="rounded-control bg-muted h-8 w-36" />
          </div>
          <div className="rounded-overlay bg-muted h-12" />
        </div>
      </div>
    </div>
  );
}
