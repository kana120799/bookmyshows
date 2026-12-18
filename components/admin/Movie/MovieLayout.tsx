"use client";

import MovieAdminList from "@/components/admin/Movie/MovieAdminList";

export default function MovieLayout() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Movies Catalog
        </h1>
        <p className="text-sm text-slate-500">
          Browse movies indexed in the database for scheduling and AI recommendations.
        </p>
      </div>
      <MovieAdminList />
    </div>
  );
}
