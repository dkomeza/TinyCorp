import type { ComponentProps } from "react";
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";

/** On a phone the sidebar covers the page while it is open, and elsewhere it can be closed. */
export function useSidebarInSight(): boolean {
  const { isMobile, open } = useSidebar();
  return !isMobile && open;
}

/** On a phone the sidebar covers the page, so following a link closes it. */
export function SidebarLink({ isActive, ...link }: ComponentProps<"a"> & { isActive?: boolean }) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuButton asChild isActive={isActive} className="h-auto">
      <a aria-current={isActive ? "page" : undefined} onClick={() => setOpenMobile(false)} {...link} />
    </SidebarMenuButton>
  );
}
