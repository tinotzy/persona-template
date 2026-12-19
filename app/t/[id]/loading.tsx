export default function Loading() {
  return (
    <div className="shell py-8">
      <div className="skeleton h-3 w-40" />
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="skeleton aspect-[4/5] w-full" />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="skeleton h-28" />
            <div className="skeleton h-28" />
          </div>
        </div>
        <div className="space-y-4 lg:col-span-5">
          <div className="skeleton h-40" />
          <div className="skeleton h-72" />
          <div className="skeleton h-32" />
        </div>
      </div>
    </div>
  );
}
