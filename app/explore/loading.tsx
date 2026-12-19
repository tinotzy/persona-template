import { SkeletonGrid } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <>
      <div className="border-b-[3px] border-ink bg-yellow">
        <div className="shell py-10">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton mt-6 h-12 w-3/4 max-w-xl" />
          <div className="skeleton mt-4 h-3 w-full max-w-lg" />
        </div>
      </div>
      <div className="shell mt-8">
        <div className="skeleton h-20 w-full" />
        <div className="mt-6">
          <SkeletonGrid count={8} />
        </div>
      </div>
    </>
  );
}
