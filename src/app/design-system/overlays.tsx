"use client";

import { useState } from "react";
import {
  Activity,
  Braces,
  ChevronDown,
  Copy,
  Folder,
  LayoutDashboard,
  Link2,
  MessageSquare,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Trash,
} from "lucide-react";
import {
  AlertDialog,
  Button,
  Checkbox,
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxOption,
  ComboboxPortal,
  CommandPalette,
  ContextMenu,
  ContextMenuItem,
  ContextMenuLabel,
  type CommandGroup,
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Drawer,
  DrawerBody,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DropdownMenu,
  Field,
  IconButton,
  Input,
  MenuCheckboxItem,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  type PaletteCommand,
  Popover,
  Sheet,
  Tooltip,
  useToast,
} from "@/components/ui";
import { Row, Section } from "./sections";

const icon = "size-3.5";

export function Overlays() {
  return (
    <Section
      title="Dialog, drawer, sheet"
      notes="Modal surfaces on one Dialog primitive: focus is trapped, Escape and the close button dismiss, and focus returns to the trigger."
    >
      <Row label="Dialog">
        <Dialog trigger={<Button variant="primary">Import repository</Button>}>
          <DialogHeader>
            <DialogTitle>Import repository</DialogTitle>
            <DialogDescription>Public GitHub repositories need no token.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Repository URL">
              <Input defaultValue="https://github.com/vercel/next.js" aria-label="Repository URL" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose variant="ghost">Cancel</DialogClose>
            <DialogClose variant="primary">Continue</DialogClose>
          </DialogFooter>
        </Dialog>
      </Row>
      <Row label="Drawer">
        <Drawer trigger={<Button>Open drawer</Button>}>
          <DrawerHeader>
            <DrawerTitle>Indexing settings</DrawerTitle>
            <DrawerDescription>What the index reads, and what it leaves out.</DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-2 p-4">
            <Checkbox label="Include test files" defaultChecked />
            <Checkbox label="Include lockfiles" />
            <Checkbox label="Follow symbolic links" />
          </DrawerBody>
          <DrawerFooter>
            <DialogClose variant="primary">Save</DialogClose>
          </DrawerFooter>
        </Drawer>
      </Row>
      <Row label="Sheet">
        <Sheet trigger={<Button>Open sheet</Button>}>
          <DrawerHeader>
            <DrawerTitle>Assistant</DrawerTitle>
            <DrawerDescription>Answers cite the files they come from.</DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-2 p-4 text-dense text-fg-secondary">
            <p>The wider panel from the right: the dock for the assistant, or a settings surface.</p>
            <p>It closes with Escape, the close button, or a press outside.</p>
          </DrawerBody>
        </Sheet>
      </Row>
      <Row label="Alert dialog">
        <AlertDialogDemo />
      </Row>
    </Section>
  );
}

function AlertDialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete index
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete the index?"
        description="The repository stays. Overview, search and the assistant stop working until it is indexed again."
        confirmLabel="Delete index"
        destructive
      />
    </>
  );
}

export function Menus() {
  return (
    <Section
      title="Dropdown, context, navigation, popover, tooltip"
      notes="One menu engine: arrow keys move, Enter runs, Escape closes and returns focus to the trigger."
    >
      <Row label="Dropdown">
        <DropdownMenu
          icons
          trigger={
            <Button variant="outline" size="sm">
              File actions
              <ChevronDown className={icon} aria-hidden="true" />
            </Button>
          }
        >
          <MenuItem icon={<Copy />} shortcut="Ctrl C">
            Copy path
          </MenuItem>
          <MenuSub>
            <MenuSubTrigger>Reveal in</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>File explorer</MenuItem>
              <MenuItem>Architecture graph</MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSeparator />
          <MenuRadioGroup defaultValue="compact">
            <MenuLabel>Density</MenuLabel>
            <MenuRadioItem value="compact">Compact</MenuRadioItem>
            <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuCheckboxItem defaultChecked>Show line numbers</MenuCheckboxItem>
          <MenuSeparator />
          <MenuItem icon={<Trash />} danger>
            Delete file
          </MenuItem>
        </DropdownMenu>
      </Row>
      <Row label="Context">
        <ContextMenu
          icons
          trigger={
            <div
              tabIndex={0}
              className="flex h-24 w-72 cursor-default items-center justify-center rounded-md border border-dashed border-border text-center text-dense text-fg-secondary"
            >
              Right-click, long-press, or Shift+F10
            </div>
          }
        >
          <ContextMenuLabel>Open with</ContextMenuLabel>
          <ContextMenuItem>Editor</ContextMenuItem>
          <ContextMenuItem>Preview</ContextMenuItem>
          <MenuItem icon={<Copy />} shortcut="Ctrl C">
            Copy path
          </MenuItem>
        </ContextMenu>
      </Row>
      <Row label="Navigation">
        <NavigationMenu aria-label="Design system">
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Controls</NavigationMenuTrigger>
              <NavigationMenuContent>
                <NavigationMenuLink href="#button">Button</NavigationMenuLink>
                <NavigationMenuLink href="#input-textarea-select-search">Inputs</NavigationMenuLink>
                <NavigationMenuLink href="#checkbox-radio-switch">Choices</NavigationMenuLink>
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Surfaces</NavigationMenuTrigger>
              <NavigationMenuContent>
                <NavigationMenuLink href="#dialog-drawer-sheet">Dialog</NavigationMenuLink>
                <NavigationMenuLink href="#dropdown-context-navigation-popover-tooltip" current>
                  Menus
                </NavigationMenuLink>
              </NavigationMenuContent>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      </Row>
      <Row label="Popover">
        <Popover trigger={<Button variant="outline" size="sm">Filter</Button>} className="w-60">
          <p className="mb-2 text-dense font-medium text-fg">Quick filter</p>
          <div className="flex flex-col gap-2">
            <Checkbox label="Markdown only" />
            <Checkbox label="Include tests" defaultChecked />
          </div>
        </Popover>
      </Row>
      <Row label="Tooltip">
        <Tooltip content="Copy file path">
          <IconButton label="Copy file path">
            <Copy className={icon} aria-hidden="true" />
          </IconButton>
        </Tooltip>
        <Tooltip content="Open the command palette" placement="bottom">
          <Button variant="link">Command palette</Button>
        </Tooltip>
      </Row>
    </Section>
  );
}

const commands: CommandGroup<PaletteCommand>[] = [
  {
    id: "navigate",
    label: "Navigate",
    commands: [
      { id: "overview", label: "Go to overview", icon: <LayoutDashboard />, keywords: ["home"], shortcut: "G O" },
      { id: "files", label: "Go to files", icon: <Folder />, keywords: ["explorer", "tree"], shortcut: "G F" },
      { id: "architecture", label: "Go to architecture", icon: <Braces />, shortcut: "G A" },
      { id: "health", label: "Go to code health", icon: <Activity />, shortcut: "G H" },
      { id: "search", label: "Go to search", icon: <Search />, keywords: ["semantic"], shortcut: "G S" },
      { id: "assistant", label: "Open the assistant", icon: <MessageSquare />, keywords: ["chat"] },
    ],
  },
  {
    id: "theme",
    label: "Theme",
    commands: [
      { id: "theme-light", label: "Use light theme", icon: <Sun />, keywords: ["appearance"] },
      { id: "theme-dark", label: "Use dark theme", icon: <Moon />, keywords: ["appearance"] },
      { id: "theme-system", label: "Use system theme", icon: <Monitor />, keywords: ["appearance"] },
    ],
  },
  {
    id: "repository",
    label: "Repository",
    commands: [
      { id: "import", label: "Import another repository", icon: <Plus />, keywords: ["github", "add"] },
      { id: "reindex", label: "Re-index repository", icon: <RefreshCw />, keywords: ["embed", "chunks"] },
      { id: "copy-link", label: "Copy link", icon: <Link2 /> },
    ],
  },
];

function CommandPaletteDemo() {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState("(nothing run yet)");
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open command palette
      </Button>
      <span className="font-mono text-2xs text-fg-muted">{last}</span>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        groups={commands}
        onSelect={(command) => {
          setLast(command.label);
          setOpen(false);
        }}
      />
    </>
  );
}

const branches = ["main", "canary", "fix/popover-placement", "feat/repolens", "chore/upgrade-next"];

function ComboboxDemo() {
  const [value, setValue] = useState("");
  const [query, setQuery] = useState("");
  const options = branches.filter((branch) => branch.toLowerCase().includes(query.toLowerCase()));
  return (
    <>
      <Combobox value={value} onValueChange={setValue} inputValue={query} onInputValueChange={setQuery}>
        <ComboboxInput className="w-64" placeholder="Switch branch" aria-label="Branch" />
        <ComboboxPortal>
          <ComboboxContent>
            {options.map((branch) => (
              <ComboboxOption key={branch} value={branch}>
                {branch}
              </ComboboxOption>
            ))}
          </ComboboxContent>
        </ComboboxPortal>
      </Combobox>
      <span className="font-mono text-2xs text-fg-muted">{value || "(none)"}</span>
    </>
  );
}

function ToastDemo() {
  const toast = useToast();
  return (
    <>
      <Button variant="outline" onClick={() => toast.show({ title: "Indexing finished" })}>
        Toast
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.show({ title: "Changes saved", description: "The documentation was generated again." })
        }
      >
        With description
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.show({
            title: "File removed",
            description: "button.tsx was moved to the trash.",
            action: { label: "Undo", onClick: () => toast.show({ title: "Restored" }) },
          })
        }
      >
        With action
      </Button>
      <Button
        variant="danger"
        onClick={() =>
          toast.show({
            title: "Indexing failed",
            description: "The GitHub API rate limit was reached. Try again in an hour.",
            politeness: "assertive",
          })
        }
      >
        Assertive
      </Button>
    </>
  );
}

export function Pickers() {
  return (
    <Section
      title="Combobox, command palette, toast"
      notes="Type to search, arrows to move, Enter to choose. Toasts pause while hovered or focused."
    >
      <Row label="Combobox">
        <ComboboxDemo />
      </Row>
      <Row label="Command palette">
        <CommandPaletteDemo />
      </Row>
      <Row label="Toast">
        <ToastDemo />
      </Row>
    </Section>
  );
}
