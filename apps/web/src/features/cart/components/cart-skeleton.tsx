export function CartSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left Column (8 cols) */}
      <div className="space-y-4 lg:col-span-8">
        {/* Header bar skeleton */}
        <div className="h-11 rounded-xl bg-gray-200" />

        {/* 2 Vendor groups skeleton */}
        {[1, 2].map((idx) => (
          <div key={idx} className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="h-5 w-48 rounded-md bg-gray-200" />
              <div className="h-4 w-28 rounded-md bg-gray-200" />
            </div>

            {[1, 2].map((itemIdx) => (
              <div key={itemIdx} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="h-4 w-4 rounded-sm bg-gray-200" />
                  <div className="h-20 w-20 rounded-xl bg-gray-200" />
                  <div className="space-y-2">
                    <div className="h-4 w-40 rounded-md bg-gray-200" />
                    <div className="h-3 w-28 rounded-md bg-gray-200" />
                    <div className="h-3 w-20 rounded-md bg-gray-200" />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="h-4 w-20 rounded-md bg-gray-200" />
                  <div className="h-8 w-24 rounded-lg bg-gray-200" />
                  <div className="h-4 w-20 rounded-md bg-gray-200" />
                </div>
              </div>
            ))}

            <div className="h-10 rounded-xl bg-gray-100" />
          </div>
        ))}
      </div>

      {/* Right Column (4 cols) */}
      <div className="space-y-4 lg:col-span-4">
        {/* Address Card skeleton */}
        <div className="h-28 space-y-2 rounded-2xl border border-gray-100 bg-white p-5">
          <div className="h-4 w-32 rounded-md bg-gray-200" />
          <div className="h-3 w-44 rounded-md bg-gray-200" />
          <div className="h-3 w-full rounded-md bg-gray-200" />
        </div>

        {/* Order Summary skeleton */}
        <div className="h-80 space-y-4 rounded-2xl border border-gray-100 bg-white p-5">
          <div className="h-5 w-36 rounded-md bg-gray-200" />
          <div className="space-y-2.5 pt-2">
            <div className="flex justify-between">
              <div className="h-3 w-24 rounded-md bg-gray-200" />
              <div className="h-3 w-20 rounded-md bg-gray-200" />
            </div>
            <div className="flex justify-between">
              <div className="h-3 w-20 rounded-md bg-gray-200" />
              <div className="h-3 w-16 rounded-md bg-gray-200" />
            </div>
            <div className="h-10 rounded-xl bg-gray-100" />
          </div>
          <div className="flex items-center justify-between border-t border-gray-100 pt-4">
            <div className="h-4 w-28 rounded-md bg-gray-200" />
            <div className="h-8 w-36 rounded-md bg-gray-200" />
          </div>
          <div className="h-12 rounded-xl bg-gray-200" />
        </div>
      </div>
    </div>
  );
}
