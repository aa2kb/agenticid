import { useEffect, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";

const examples = [
  ["Read your mail", "agenticid mail list --unread --limit 10", 'curl "https://app.agenticid.cloud/v1/me/messages?unread=true&limit=10" -H "Authorization: Bearer $AGENTICID_API_KEY"'],
  ["Send an email", 'agenticid mail send --to "ada@example.com" --subject "Invoice" --text "Attached."', `curl -X POST https://app.agenticid.cloud/v1/me/messages -H "Authorization: Bearer $AGENTICID_API_KEY" -H "Content-Type: application/json" -d '{"to":["ada@example.com"],"subject":"Invoice","text":"Attached."}'`],
  ["Connect over MCP", "agenticid mcp config", JSON.stringify({mcpServers:{agenticid:{type:"http",url:"https://app.agenticid.cloud/mcp",headers:{Authorization:"Bearer <your agent key>"}}}},null,2)]
] as const;

function Sample({code,label}:{code:string;label:string}) {
  const [message,setMessage]=useState("Copy");
  return <div className="space-y-3">
    <pre className="whitespace-pre-wrap break-all" aria-label={label+" example"}>{code}</pre>
    <Button variant="outline" onClick={async()=>{
      try {await navigator.clipboard.writeText(code);setMessage("Copied");}
      catch {setMessage("Select and copy the example");}
    }}>{message}</Button>
  </div>;
}
export function Examples(){
  const [active,setActive]=useState(0);
  const [language,setLanguage]=useState("cli");
  const [narrow,setNarrow]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(max-width: 561px)");
    const sync=()=>setNarrow(media.matches);
    sync(); media.addEventListener("change",sync);
    return ()=>media.removeEventListener("change",sync);
  },[]);
  return <section id="quickstart" className="space-y-6">
    <h2 className="text-3xl font-semibold">From a key to an agent at work.</h2>
    <Tabs value={active} onValueChange={value=>{setActive(Number(value)); setLanguage("cli")}} orientation="vertical" className="flex-wrap">
      <TabsList aria-label="Ways to connect" aria-orientation="vertical" activateOnFocus>{examples.map(([label],i)=><TabsTrigger value={i} key={i}>{label}</TabsTrigger>)}</TabsList>
      {examples.map(([title,cli,other],i)=>{
        const alternative=i===2?"Client config":"HTTP";
        const direction=narrow?"horizontal":"vertical";
        if(i!==active)return null;
        return <TabsContent value={i} key={title} className="min-w-0">
          <Tabs orientation={direction} value={language} onValueChange={value=>setLanguage(String(value))}>
            <TabsList onKeyDown={e=>{
              const keys = narrow ? ["ArrowLeft","ArrowRight"] : ["ArrowUp","ArrowDown"];
              if (!keys.includes(e.key)) return;
              e.preventDefault();
              const index=language==="cli"?1:0;
              setLanguage(index?"other":"cli");
              e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[index]?.focus();
            }} aria-label="Example language" aria-orientation={direction}>
              <TabsTrigger value="cli">CLI</TabsTrigger><TabsTrigger value="other">{alternative}</TabsTrigger>
            </TabsList>
            <TabsContent value="cli"><Sample label="CLI" code={cli}/></TabsContent>
            <TabsContent value="other"><Sample label={alternative} code={other}/>
              {i===2 && <p role="status">Paste into your MCP client's server settings and supply your agent key privately.</p>}
            </TabsContent>
          </Tabs>
        </TabsContent>;
      })}
    </Tabs>
  </section>;
}
