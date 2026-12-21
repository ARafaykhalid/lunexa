"use client";

import { useState } from "react";
import {
  Activity,
  Braces,
  FileCode,
  FileText,
  Folder,
  GitBranch,
  LayoutDashboard,
  MessageSquare,
  PanelLeft,
  Search,
  Settings,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
  Button,
  Kbd,
  ResizableGroup,
  ResizableHandle,
  ResizablePanel,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarSection,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tree,
  TreeItem,
} from "@/components/ui";
import { Row, Section } from "./sections";

const icon = "size-3.5";

export function Structure() {
  return (
    <Section
      title="Tabs, accordion, sidebar"
      notes="Left and right arrow keys move between tabs. A sidebar item is a link when it has an `href`."
    >
      <Row label="Tabs">
        <Tabs defaultValue="overview" className="w-[28rem]">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="files">Files</TabsTrigger>
            <TabsTrigger value="health" disabled>
              Health
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="pt-3 text-dense text-fg-secondary">
            What the repository is for, in a few sentences, with citations.
          </TabsContent>
          <TabsContent value="files" className="pt-3 text-dense text-fg-secondary">
            The tree, with the open file highlighted.
          </TabsContent>
        </Tabs>
      </Row>
      <Row label="Accordion">
        <Accordion type="multiple" defaultValue={["what"]} className="w-[28rem]">
          <AccordionItem value="what">
            <AccordionTrigger>What gets indexed</AccordionTrigger>
            <AccordionContent>Text files under the size limit. Binaries, lockfiles and generated output are skipped.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="how">
            <AccordionTrigger>How chunks are embedded</AccordionTrigger>
            <AccordionContent>Each file is split along its structure, then each chunk is embedded with its path attached.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="who">
            <AccordionTrigger>Who sees the source</AccordionTrigger>
            <AccordionContent>Only Gemini, and only after consent. Nothing is stored outside this browser.</AccordionContent>
          </AccordionItem>
        </Accordion>
      </Row>
      <Row label="Sidebar">
        <SidebarDemo />
      </Row>
    </Section>
  );
}

function SidebarDemo() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <span className="inline-flex items-start gap-4">
      <div className="h-80 w-60 overflow-hidden rounded-md border border-border">
        <Sidebar collapsed={collapsed} aria-label="Repository">
          <SidebarHeader>
            <span className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-accent text-accent-fg">
              <GitBranch className="size-3" aria-hidden="true" />
            </span>
            {collapsed ? null : <span className="truncate text-dense font-medium text-fg">vercel/next.js</span>}
          </SidebarHeader>
          <SidebarContent>
            <SidebarSection title="Repository">
              <SidebarItem icon={<LayoutDashboard />} label="Overview" href="#sidebar" active />
              <SidebarItem icon={<Folder />} label="Files" href="#sidebar" />
              <SidebarItem icon={<Braces />} label="Architecture" href="#sidebar" />
              <SidebarItem icon={<Activity />} label="Code health" href="#sidebar" />
              <SidebarItem icon={<Search />} label="Search" href="#sidebar" />
            </SidebarSection>
            <SidebarSection title="Workspace">
              <SidebarItem icon={<MessageSquare />} label="Assistant" href="#sidebar" trailing={<Kbd>Ctrl J</Kbd>} />
              <SidebarItem icon={<Settings />} label="Settings" href="#sidebar" />
            </SidebarSection>
          </SidebarContent>
          <SidebarFooter>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed((value) => !value)}
            >
              <PanelLeft className={icon} aria-hidden="true" />
            </Button>
            {collapsed ? null : <span className="truncate text-2xs text-fg-muted">main</span>}
          </SidebarFooter>
        </Sidebar>
      </div>
      <span className="inline-flex items-center gap-2 pt-1 text-dense text-fg">
        <Switch checked={collapsed} onCheckedChange={setCollapsed} aria-label="Collapse the sidebar" />
        Collapsed
      </span>
    </span>
  );
}

function TreeDemo() {
  const [selected, setSelected] = useState("button.tsx");
  return (
    <>
      <Tree aria-label="Files" className="w-72" value={selected} onValueChange={setSelected}>
        <TreeItem value="src" label="src" defaultExpanded>
          <TreeItem value="app" label="app" defaultExpanded>
            <TreeItem value="layout.tsx" label="layout.tsx" icon={<FileCode />} />
            <TreeItem value="page.tsx" label="page.tsx" icon={<FileCode />} />
          </TreeItem>
          <TreeItem value="components" label="components" defaultExpanded>
            <TreeItem value="ui" label="ui" defaultExpanded>
              <TreeItem value="button.tsx" label="button.tsx" icon={<FileText />} trailing="1.1 kB" />
              <TreeItem value="dialog.tsx" label="dialog.tsx" icon={<FileText />} />
              <TreeItem value="tree.tsx" label="tree.tsx" icon={<FileText />} />
            </TreeItem>
          </TreeItem>
          <TreeItem value="tokens.css" label="tokens.css" icon={<FileText />} />
        </TreeItem>
        <TreeItem value="package.json" label="package.json" icon={<FileText />} />
      </Tree>
      <span className="font-mono text-2xs text-fg-muted">{selected}</span>
    </>
  );
}

export function Outline() {
  return (
    <Section
      title="Tree, breadcrumbs, resizable"
      notes="Tree: up and down arrows move, right expands, left collapses. Handles resize by drag or by arrow keys; Enter on a handle collapses a collapsible panel."
    >
      <Row label="Tree">
        <TreeDemo />
      </Row>
      <Row label="Breadcrumbs">
        <Breadcrumb aria-label="File path">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumbs">src</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumbs">components</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<span />} current>
                button.tsx
              </BreadcrumbLink>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </Row>
      <Row label="Resizable">
        <ResizableGroup className="h-64 w-full rounded-md border border-border text-dense" defaultLayout={[28, 72]}>
          <ResizablePanel className="bg-surface p-3 text-fg-secondary">
            Explorer
          </ResizablePanel>
          <ResizableHandle aria-label="Resize the explorer" />
          <ResizablePanel className="flex flex-col">
            <div className="border-b border-border-subtle p-3 text-fg">button.tsx</div>
            <ResizableGroup className="flex-1" direction="vertical" defaultLayout={[62, 38]}>
              <ResizablePanel className="p-3 text-fg-secondary">Code</ResizablePanel>
              <ResizableHandle aria-label="Resize the code pane" />
              <ResizablePanel className="border-t border-border-subtle p-3 text-fg-secondary" collapsible>
                Assistant
              </ResizablePanel>
            </ResizableGroup>
          </ResizablePanel>
        </ResizableGroup>
      </Row>
    </Section>
  );
}
