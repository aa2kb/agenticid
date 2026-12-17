import { Link } from "@void/react";
import { Item, ItemContent, ItemTitle, ItemDescription } from "@/components/ui/item";
import { Site } from "@/components/site/site";
import { posts } from "@/lib/blog/posts";

export default function Blog() {
  return <Site>
    <h1 className="max-w-3xl text-5xl font-semibold">Notes on giving agents a work identity.</h1>
    <div className="grid gap-5 md:grid-cols-2">{posts.map(p=>
      <Item key={p.slug} variant="outline" render={<Link href={`/blog/${p.slug}`}/>}>
        <ItemContent><p>{p.date}</p><ItemTitle><h2>{p.title}</h2></ItemTitle><ItemDescription>{p.description}</ItemDescription></ItemContent>
      </Item>)}</div>
  </Site>;
}
