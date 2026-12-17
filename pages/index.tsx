import { Link } from "@void/react";
import { Frame, FramePanel } from "@/components/reui/frame";
import { buttonVariants } from "@/components/ui/button";
import { Site, Guides } from "@/components/site/site";
import { Examples } from "@/components/site/examples";
import { checklists } from "@/lib/checklists";

export default function Home(){
  return <Site>
    <section className="mx-auto max-w-3xl space-y-6 py-10 text-center">
      <h1 className="text-5xl font-semibold tracking-tight sm:text-7xl">Give every AI agent a work identity.</h1>
      <p className="text-xl text-muted-foreground">An address, files, a calendar, tasks and databases for each agent. From the first email to the finished work.</p>
      <div id="playground" className="flex flex-wrap justify-center gap-4">
        <Link href="/request-access" className={buttonVariants()}>Request access</Link>
        <Link href="/demo" className={buttonVariants({variant:"outline"})}>Explore the demo</Link>
      </div>
    </section>
    <Examples/>
    {checklists.map(c=><section key={c.id} id={c.id} aria-label={c.title} className="space-y-5">
      <h2 className="text-3xl font-semibold">{c.title}</h2>
      <p className="max-w-3xl">{c.intro}</p>
      <Frame><div className="grid gap-1 md:grid-cols-3">
        {c.steps.map(([title,copy])=><FramePanel key={title} className="space-y-3"><h3 className="text-lg font-semibold">{title}</h3><p>{copy}</p></FramePanel>)}
      </div></Frame>
      <Link href={c.href as never} reloadDocument className={buttonVariants({variant:"outline"})}>{c.link}</Link>
    </section>)}
    <section id="workspaces" className="space-y-4">
      <h2 id="workspaces-heading" className="text-3xl font-semibold">Separate teams. One directory.</h2>
      <Link href="/demo/agents">Explore the agent directory</Link>
    </section>
    <section id="integrations" className="space-y-5" aria-labelledby="integrations-heading">
      <h2 id="integrations-heading" className="text-3xl font-semibold">Works with the agents you already run.</h2>
      <div className="flex flex-wrap gap-6">
        <Link href="#quickstart">MCP</Link><Link href={"/docs/cli" as never} reloadDocument>CLI</Link>
        <Link href={"/docs/api-reference" as never} reloadDocument>HTTP API</Link><span>WEBHOOKS</span>
      </div>
    </section>
    <Guides/>
  </Site>;
}
