import { PageMain } from "@/components/app-shell/page";
import { LoadingRegion, Skeleton, SkeletonHeader } from "@/components/ui/skeleton";

// The list's shape: heading, roles, filters, then rows, so nothing jumps when it arrives.
export default function TeamLoading() {
  return (
    <PageMain>
      <LoadingRegion label="Loading">
        <SkeletonHeader />
        <Skeleton className="mt-6 h-12 w-full lg:h-10 lg:max-w-160" />
        <Skeleton className="mt-6 h-12 w-full lg:h-10 lg:max-w-120" />
        <div className="mt-6 flex flex-col gap-px overflow-hidden rounded-card">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-none" />
          ))}
        </div>
      </LoadingRegion>
    </PageMain>
  );
}
