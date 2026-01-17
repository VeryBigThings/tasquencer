import * as React from "react";
import { Shield, FileText } from "lucide-react";

import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarRail,
} from "@repo/ui/components/sidebar";
import { Link } from "@tanstack/react-router";

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarContent>
        <NavMain
          items={[
            {
              title: "Contracts",
              icon: FileText,
              isActive: () => true,
              items: [
                {
                  title: "All Agreements",
                  renderLink: () => <Link to="/contracts">All Agreements</Link>,
                },
                {
                  title: "Policies",
                  renderLink: () => <Link to="/contracts/policies">Policies</Link>,
                },
                {
                  title: "Work Queue",
                  renderLink: () => <Link to="/contracts/queue">Work Queue</Link>,
                },
              ],
            },
            {
              title: "Admin",
              icon: Shield,
              isActive: () => true,
              items: [
                {
                  title: "Users",
                  renderLink: () => <Link to="/admin/users">Users</Link>,
                },
                {
                  title: "Groups",
                  renderLink: () => <Link to="/admin/groups">Groups</Link>,
                },
                {
                  title: "Roles",
                  renderLink: () => <Link to="/admin/roles">Roles</Link>,
                },
              ],
            },
          ]}
        />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
