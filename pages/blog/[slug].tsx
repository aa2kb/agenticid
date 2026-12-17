import { Link } from "@void/react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { Site } from "@/components/site/site";
import { findPost } from "@/lib/blog/posts";
import { splitPost } from "@/lib/blog/sections";
import type { Props } from "./[slug].server";

export default function Post({slug}:Props) {
  const post=findPost(slug);
  if(!post) return <Site><h1>Page not found</h1></Site>;
  const {intro,sections}=splitPost(post.body);
  return <Site><article className="mx-auto max-w-3xl space-y-6 leading-relaxed">
    <Link href="/blog">Blog</Link>
    <h1 className="text-4xl font-semibold">{post.title}</h1>
    <p>{post.author} · {post.date} · {post.readMinutes} min read</p>
    <Markdown remarkPlugins={[gfm]}>{intro}</Markdown>
    <nav aria-label="On this page" className="flex flex-col gap-2">{sections.map(s=><Link key={s.slug} href={`#${s.slug}`}>{s.title}</Link>)}</nav>
    {sections.map(s=><section key={s.slug} id={s.slug} className="space-y-4 overflow-x-auto">
      <h2 className="text-2xl font-semibold">{s.title}</h2>
      <Markdown remarkPlugins={[gfm]}>{s.body}</Markdown>
    </section>)}
    {!post.faqInBody && post.faq.map(f=><section key={f.question}><h2 className="text-xl font-semibold">{f.question}</h2><p>{f.answer}</p></section>)}
  </article></Site>;
}
