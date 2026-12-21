import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Kbd,
  Progress,
  RadioGroup,
  RadioGroupItem,
  ScrollArea,
  SearchField,
  Select,
  Separator,
  Skeleton,
  Spinner,
  Switch,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  Textarea,
  Button,
} from "@/components/ui";
import { FolderOpen, GitBranch } from "lucide-react";
import { SearchFieldDemo, SwitchDemo } from "./demos";
import { Row, Section } from "./sections";

export function Inputs() {
  return (
    <Section title="Input, textarea, select, search" notes="Native elements through the Toloxia React primitives; recipes live in /components/ui.">
      <Row label="Input">
        <Input className="w-64" placeholder="owner/repository" aria-label="Repository" />
        <Input className="w-64" defaultValue="vercel/next.js" aria-label="Repository, filled" />
        <Input className="w-64" disabled defaultValue="Disabled" aria-label="Repository, disabled" />
      </Row>
      <Row label="Sizes">
        <Input className="h-7 w-48 text-xs" placeholder="h-7" aria-label="Small input" />
        <Input className="w-48" placeholder="h-8" aria-label="Default input" />
        <Input className="h-9 w-48 text-sm" placeholder="h-9" aria-label="Large input" />
      </Row>
      <Row label="With a field">
        <div className="w-72">
          <Field label="Repository URL" description="Public GitHub repositories need no token.">
            <Input defaultValue="https://github.com/vercel/next.js" />
          </Field>
        </div>
        <div className="w-72">
          <Field label="Repository URL" error="Enter a GitHub URL.">
            <Input invalid defaultValue="next.js" />
          </Field>
        </div>
      </Row>
      <Row label="Textarea">
        <Textarea className="w-96" rows={3} placeholder="What should the documentation focus on?" aria-label="Notes" />
      </Row>
      <Row label="Search">
        <SearchFieldDemo />
        <SearchField className="w-56" defaultValue="" placeholder="Uncontrolled" aria-label="Uncontrolled search" />
      </Row>
      <Row label="Select">
        <Select className="w-56" defaultValue="main" aria-label="Branch" options={branches} />
        <Select
          className="w-48"
          defaultValue="ts"
          aria-label="Language"
          options={[
            { value: "ts", label: "TypeScript" },
            { value: "tsx", label: "TSX" },
            { value: "css", label: "CSS" },
          ]}
        />
        <Select className="w-40" placeholder="Sort by" aria-label="Sort, unselected" options={sortOrders} />
      </Row>
    </Section>
  );
}

export function Choices() {
  return (
    <Section title="Checkbox, radio, switch" notes="Button-based controls from the primitives: aria-checked carries the state.">
      <Row label="Checkbox">
        <Checkbox defaultChecked aria-label="Checked" />
        <Checkbox aria-label="Unchecked" />
        <Checkbox label="Include test files" defaultChecked />
        <Checkbox label="Include private repositories" />
        <Checkbox label="Disabled" disabled />
      </Row>
      <Row label="Radio">
        <RadioGroup className="w-80" defaultValue="public" aria-label="Visibility">
          <RadioGroupItem value="public" label="Public" />
          <RadioGroupItem value="private" label="Private" description="Needs a token with access to the repository." />
        </RadioGroup>
      </Row>
      <Row label="Switch">
        <SwitchDemo />
        <div className="w-72">
          <Field
            inline
            label="Send anonymous usage data"
            description="Never includes code or repository names."
          >
            <Switch aria-label="Send anonymous usage data" />
          </Field>
        </div>
        <Switch disabled defaultChecked aria-label="Disabled switch" />
      </Row>
    </Section>
  );
}

const badges = ["neutral", "accent", "success", "warning", "danger", "info", "outline"] as const;

const branches = ["main", "canary", "fix/popover-placement"].map((branch) => ({ value: branch, label: branch }));

const sortOrders = [
  { value: "recent", label: "Recently changed" },
  { value: "largest", label: "Largest first" },
  { value: "name", label: "Name" },
];

const files = [
  { path: "src/app/layout.tsx", lines: 48, size: "1.2 kB" },
  { path: "src/lib/indexing/chunker.ts", lines: 212, size: "6.8 kB" },
  { path: "src/styles/tokens.css", lines: 147, size: "3.4 kB" },
];

export function Surfaces() {
  return (
    <Section title="Badge, card, table" notes="Badges label state; cards and tables carry content.">
      <Row label="Badge">
        {badges.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
        <Badge variant="success">
          <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
          Indexed
        </Badge>
      </Row>
      <Row label="Card">
        <Card className="w-80">
          <CardHeader>
            <div>
              <CardTitle as="h4">Import repository</CardTitle>
              <CardDescription>Indexing reads the tree, then chunks and embeds each file.</CardDescription>
            </div>
            <Badge variant="accent">New</Badge>
          </CardHeader>
          <CardContent className="text-dense text-fg-secondary">
            Public repositories need no token. Private ones ask for consent before anything leaves
            this machine.
          </CardContent>
          <CardFooter>
            <Button variant="primary" size="sm">
              Continue
            </Button>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </CardFooter>
        </Card>
      </Row>
      <Row label="Table">
        <Table className="w-[28rem]">
          <THead>
            <TR>
              <TH>File</TH>
              <TH className="text-right">Lines</TH>
              <TH className="text-right">Size</TH>
            </TR>
          </THead>
          <TBody>
            {files.map((file) => (
              <TR key={file.path}>
                <TD className="font-mono text-xs">{file.path}</TD>
                <TD className="tnum text-right">{file.lines}</TD>
                <TD className="tnum text-right text-fg-secondary">{file.size}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Row>
    </Section>
  );
}

export function Feedback() {
  return (
    <Section title="Progress, skeleton, scroll, empty state" notes="Loading and empty states for every view.">
      <Row label="Progress">
        <Progress value={0} className="w-40" aria-label="Nothing done" />
        <Progress value={35} className="w-40" />
        <Progress value={100} className="w-40" />
        <Progress className="w-40" />
      </Row>
      <Row label="Skeleton">
        <div className="flex w-64 flex-col gap-2">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      </Row>
      <Row label="Scroll">
        <ScrollArea className="h-24 w-56 rounded-md border border-border">
          <ul className="flex flex-col gap-1 p-2 text-dense">
            {Array.from({ length: 12 }, (_, index) => (
              <li key={index} className="rounded-sm px-2 py-1 hover:bg-surface-raised">
                chunk-{String(index + 1).padStart(3, "0")}.ts
              </li>
            ))}
          </ul>
        </ScrollArea>
      </Row>
      <Row label="Empty state">
        <EmptyState
          className="w-[36rem] rounded-lg border border-dashed border-border"
          icon={<FolderOpen />}
          title="No repository yet"
          description="Import a GitHub repository to get an overview, an explorer and an assistant that answers with citations."
          action={
            <Button variant="primary">
              <GitBranch className="size-3.5" aria-hidden="true" />
              Import repository
            </Button>
          }
        />
      </Row>
      <Row label="Small parts">
        <span className="inline-flex items-center gap-1">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
        <span className="text-fg-secondary">Open the command palette</span>
        <Separator orientation="vertical" className="h-4" />
        <Spinner />
        <Spinner className="size-5 text-fg-muted" />
        <Separator orientation="vertical" className="h-4" />
        <Badge variant="outline">42 files</Badge>
      </Row>
    </Section>
  );
}
