import { HeaderActions } from "./headerActions";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex shrink-0 items-center gap-2 text-lg max-[360px]:text-sm font-semibold tracking-[-.045em]"
      aria-label="Lunexa home"
    >
      <svg
        viewBox="0 0 28 28"
        className="size-6"
        aria-hidden="true"
        fill="currentColor"
      >
        <path d="M14 1 27 8 14 15 1 8Z" />
        <path d="m1 14 4-2.2 9 4.9 9-4.9 4 2.2-13 7Z" opacity=".65" />
        <path
          d="m1 20 4-2.2 9 4.9 9-4.9 4 2.2-13 7Z"
          className="text-accent-text"
        />
      </svg>
      Lunexa
    </Link>
  );
}

export function WorkspaceHeader({ children }: { children: ReactNode }) {
  return (
    <header className="home-header">
      <div className="flex min-h-15 items-center justify-between gap-2 pl-5 pr-3 max-[360px]:gap-1 max-[360px]:px-2">
        <Brand />
        <nav aria-label="Workspace" className="flex min-w-0 items-center gap-1">
          <HeaderActions />
          {children}
        </nav>
      </div>
    </header>
  );
}

export function Introduction() {
  return (
    <>
      <div className="workspace-intro">
        <h1>
          Map a GitHub <span>repository</span>
        </h1>
        <p>See how files connect and trace each component to its source.</p>
      </div>
      <Image
        className="stack-art"
        src="/stack.webp"
        alt=""
        width={1024}
        height={1024}
        sizes="(max-width: 767px) 240px, (max-width: 1200px) 42vw, 480px"
        preload
      />
    </>
  );
}
