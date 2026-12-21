import { notFound } from "next/navigation";
import { Bell, Copy, Plus, Trash } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Foundations } from "./foundations";
import { Choices, Feedback, Inputs, Surfaces } from "./primitives";
import { Menus, Overlays, Pickers } from "./overlays";
import { Row, Section } from "./sections";
import { Outline, Structure } from "./structure";
import { ThemeSwitcher } from "./themeSwitcher";

/** Development only: `/design-system` answers 404 in a production build. */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <header className="mb-10 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg">Design system</h1>
          <p className="mt-1 text-dense text-fg-secondary">
            Every component, its variants, sizes and states, built on Toloxia primitives.
          </p>
        </div>
        <ThemeSwitcher />
      </header>

      <Foundations />

      <Section title="Button" notes="The primitive Button, styled in Tailwind. Six variants, three sizes.">
        <Row label="Variants">
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="link">Link</Button>
        </Row>
        <Row label="Sizes">
          <Button size="sm" variant="primary">
            Small
          </Button>
          <Button size="md" variant="primary">
            Default
          </Button>
          <Button size="lg" variant="primary">
            Large
          </Button>
        </Row>
        <Row label="With icons">
          <Button variant="primary">
            <Plus className="size-3.5" aria-hidden="true" />
            Import repository
          </Button>
          <Button variant="outline">
            Copy
            <Copy className="size-3.5" aria-hidden="true" />
          </Button>
        </Row>
        <Row label="States">
          <Button disabled>Disabled</Button>
          <Button variant="primary" loading>
            Indexing
          </Button>
          <Button variant="outline" aria-disabled="true">
            aria-disabled
          </Button>
        </Row>
        <Row label="Icon buttons">
          <IconButton label="Notifications" size="sm">
            <Bell className="size-3.5" aria-hidden="true" />
          </IconButton>
          <IconButton label="Notifications" variant="ghost">
            <Bell className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Delete"
            variant="ghost"
            className="text-danger hover:bg-danger-subtle hover:text-danger"
          >
            <Trash className="size-4" aria-hidden="true" />
          </IconButton>
        </Row>
        <Row label="As a link">
          <Button variant="secondary" render={<a href="#button" />}>
            Styled as a button
          </Button>
        </Row>
      </Section>

      <Inputs />
      <Choices />
      <Structure />
      <Outline />
      <Surfaces />
      <Overlays />
      <Menus />
      <Pickers />
      <Feedback />
    </main>
  );
}
