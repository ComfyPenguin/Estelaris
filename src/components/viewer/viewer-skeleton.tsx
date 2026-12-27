export function ViewerSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 motion-safe:animate-pulse lg:grid-cols-12 lg:gap-10">
      <div className="bg-card aspect-[3/2] max-h-[62svh] rounded-lg lg:col-span-8 lg:max-h-none lg:min-h-[55svh]" />
      <div className="space-y-4 lg:col-span-4">
        <div className="bg-card h-8 w-5/6 rounded" />
        <div className="bg-card h-4 w-2/3 rounded" />
        <div className="bg-card mt-8 h-20 rounded" />
      </div>
    </div>
  );
}
