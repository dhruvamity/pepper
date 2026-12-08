"use client";

import { usePathname } from "next/navigation";
import { SegmentedLinks } from "@/components/kit/segmented";
import { TopBar } from "@/components/nav/top-bar";
import { EmptyState } from "@/components/ui/collection";
import { useMe } from "@/lib/client/me";

const TABS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/upload", label: "Upload" },
  { href: "/admin/library", label: "Library" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const path = usePathname();
  if (isLoading || !me) return <div className="h-40 animate-pulse" />;
  if (!me.user.isAdmin) return <EmptyState title="Admins only" body="Ask the owner to add your email to ADMIN_EMAILS." />;
  return (
    <div>
      <TopBar showBack={false}>
        <h1 className="text-xl font-semibold sm:text-2xl">Admin</h1>
      </TopBar>
      <div className="px-4 pb-4 sm:px-6">
        <SegmentedLinks label="Admin sections" items={TABS} current={path} />
      </div>
      {children}
    </div>
  );
}
