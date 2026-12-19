import { Bone, PageLoading } from "@/components/skeletons/Skeleton";

/**
 * Loading screens exist only on the two private pages (/booking-lookup, /my-trips). Never add a
 * loading.tsx above the public pages: it puts the whole page in a hidden block that JavaScript
 * swaps in, so AI crawlers that run no JavaScript read "Loading…" (tests/search-answers.test.ts).
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <PageLoading />
      <Bone className="h-9 w-2/3" />
      <Bone className="h-4 w-1/2" />
      <Bone className="h-40 w-full" />
    </div>
  );
}
