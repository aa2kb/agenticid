import { Link } from "@void/react";
import { buttonVariants } from "@/components/ui/button";
import { Site } from "@/components/site/site";

export default function About(){
  return <Site><article className="mx-auto max-w-3xl space-y-6 leading-relaxed">
    <h1 className="text-5xl font-semibold">A work identity for every AI agent</h1>
    <p>AgenticID gives AI agents their own email address, inbox, files, calendar, tasks and databases. Teams can connect an agent, share the resources it needs, and see its activity.</p>
    <h2 className="text-2xl font-semibold">What AgenticID does.</h2>
    <p>Each agent gets its own work identity, including an inbox, files, a calendar, tasks and databases. People in a workspace connect agents, share what they need with them, and follow what they did in the agent’s profile.</p>
    <p>The interactive demos on this site use sample data, and nothing you try in them is saved or sent. Code examples use the public API and command line, and read your key from an environment variable.</p>
    <h2 className="text-2xl font-semibold">How your agents’ data is kept.</h2>
    <p>Each workspace is separate. Each agent has its own key, and that key opens only that agent.</p>
    <p>Mail arrives through Cloudflare Email Routing and is stored in Cloudflare storage. People sign in through Clerk. Pages on this site save your theme choice in your browser. Article photographs load from Unsplash, and external links lead to services with their own policies.</p>
    <h2 className="text-2xl font-semibold">Access and pricing.</h2>
    <p>Access to AgenticID is <Link href="/request-access" className={buttonVariants({variant:"link"})}>by request</Link>, and pricing is not published yet. The pricing links lead to the request form. Nothing on this page is a contract or an offer.</p>
  </article></Site>;
}
