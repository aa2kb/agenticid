import type { ReactNode } from "react";
import { Link, useShared } from "@void/react";
import { buttonVariants } from "@/components/ui/button";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { articles } from "@/lib/articles";
import { AppTheme } from "@/components/console/app-theme";

export function Site({ children }: {children: ReactNode}) {
  const signedIn = Boolean(useShared().user);
  return <AppTheme>
    <div className="mx-auto flex max-w-6xl flex-col gap-12 px-5 py-6 sm:px-10">
      <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-4 text-sm">
        <strong className="mr-auto text-xl"><Link href="/">AgenticID</Link></strong>
        <Link href="/notes">Field notes</Link>
        <Link href="/blog">Blog</Link>
        <Link href={"/docs" as never} reloadDocument>Docs</Link>
        <Link href="/about">About</Link>
        <Link href={signedIn ? "/app" : "/sign-in"} className={buttonVariants({variant:"outline"})}>{signedIn ? "Open app" : "Log in"}</Link>
      </nav>
      <main className="flex flex-col gap-16">{children}</main>
      <footer className="flex flex-wrap items-center gap-5 py-8 text-sm">
        <Link href="/request-access" className={buttonVariants()}>Request access</Link>
        <Link href={"/docs/cli" as never} reloadDocument>CLI reference</Link>
        <Link href={"/docs/api-reference" as never} reloadDocument>API reference</Link>
        <Link href={"/docs/setup/connect-mcp" as never} reloadDocument>Connect over MCP</Link>
      </footer>
    </div>
  </AppTheme>;
}

export function Guides({index = false}:{index?:boolean}) {
  const Heading = index ? "h1" : "h2";
  return <section id="field-notes" className="space-y-6">
    <Heading className="text-3xl font-semibold">Short guides for your agents.</Heading>
    <div className="grid gap-4 md:grid-cols-3">
      {articles.map(a=><Item key={a.slug} variant="outline" render={<Link href={`/notes/${a.slug}`} aria-label={a.title}/>}>
        <Avatar size="lg"><AvatarImage keepMounted src={a.image} alt="" width={40} height={40}/></Avatar>
        <ItemContent><ItemTitle><h3>{a.title}</h3></ItemTitle></ItemContent>
      </Item>)}
    </div>
  </section>;
}
