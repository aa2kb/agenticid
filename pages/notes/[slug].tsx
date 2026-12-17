import { Link } from "@void/react";
import { Site } from "@/components/site/site";
import { articles } from "@/lib/articles";
import type { Props } from "./[slug].server";

export default function Guide({slug}:Props) {
  const article=articles.find(a=>a.slug===slug);
  if(!article) return <Site><h1>Page not found</h1></Site>;
  return <Site><article className="mx-auto max-w-3xl space-y-6 leading-relaxed">
    <Link href="/notes">Field notes</Link>
    <h1 className="text-4xl font-semibold">{article.title}</h1>
    <p className="text-xl">{article.intro}</p>
    {article.sections.map(s=><section key={s.heading} className="space-y-3"><h2 className="text-xl font-semibold">{s.heading}</h2><p>{s.text}</p></section>)}
    <p>Photo by <Link href={article.source} reloadDocument>{article.photographer} / Unsplash</Link></p>
  </article></Site>;
}
