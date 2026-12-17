import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Link } from "@void/react";
import { GridFrame, type Columns } from "@/components/console/grid-frame";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Toaster } from "@/components/ui/sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppTheme } from "@/components/console/app-theme";
import { PlusIcon } from "@/components/icons";
import { ThreeDotsMenuHorizontalIcon as DotsHorizontalIcon } from "@/components/icons";
import { PreviewFrame } from "./preview-frame";

const BADGES = ["default", "secondary", "outline", "primary-light", "success-light", "warning-light", "destructive-light", "info-light", "invert-light", "success", "warning", "destructive", "info"] as const;
const BUTTONS = ["default", "secondary", "outline", "ghost", "destructive", "link"] as const;

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {note && <CardDescription>{note}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2">{children}</div>;

type Invoice = { id: string; supplier: string; amount: string; status: "paid" | "due" | "late" };
const INVOICES: Invoice[] = [
  { id: "INV-2041", supplier: "Northwind Accounts", amount: "EUR 480.00", status: "due" },
  { id: "INV-2040", supplier: "Harbor Print", amount: "EUR 120.00", status: "paid" },
  { id: "INV-2039", supplier: "Lumen Cloud", amount: "EUR 910.00", status: "late" },
];
const STATUS = { paid: "success-light", due: "info-light", late: "destructive-light" } as const;
const COLUMNS: Columns<Invoice> = [
  { id: "id", header: "Invoice", size: 120, cell: ({ row }) => row.original.id },
  { id: "supplier", header: "Supplier", size: 200, cell: ({ row }) => row.original.supplier },
  { id: "amount", header: "Amount", size: 130, cell: ({ row }) => row.original.amount },
  { id: "status", header: "Status", size: 110, cell: ({ row }) => <Badge variant={STATUS[row.original.status]}>{row.original.status}</Badge> },
];

function Showcase() {
  const { appearance, density } = useAppTheme();
  const [plan, setPlan] = useState("team");
  return (
    <TooltipProvider>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 md:p-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl">Component showcase</h1>
          <p className="text-sm text-muted-foreground">
            The stock ReUI components in the Agentframe theme ({appearance}, {density}). Use the switches at the bottom right to change appearance and density; Tab through to see the keyboard focus.{" "}
            <Link href="/preview/agentframe-app" className={buttonVariants({ variant: "link", size: "xs" })}>
              Back to the app preview
            </Link>
          </p>
        </header>

        <Section title="Buttons" note="Geist Mono, 11px, uppercase, weight 500, as in the template. Variants, sizes, disabled and with an icon.">
          <Row>
            {BUTTONS.map((variant) => (
              <Button key={variant} variant={variant}>
                {variant}
              </Button>
            ))}
          </Row>
          <Row>
            <Button size="xs">Extra small</Button>
            <Button size="sm">Small</Button>
            <Button>Default</Button>
            <Button size="lg">Large</Button>
            <Button size="icon" aria-label="Add">
              <PlusIcon />
            </Button>
            <Button>
              <PlusIcon data-icon="inline-start" />
              New agent
            </Button>
            <Button disabled>Disabled</Button>
            <Button variant="outline" disabled>
              Disabled
            </Button>
          </Row>
        </Section>

        <Section title="Badges and status" note="Light variants carry state; the solid ones are for counts and emphasis. Status colours are derived (docs/agentframe-theme.md).">
          <Row>
            {BADGES.map((variant) => (
              <Badge key={variant} variant={variant}>
                {variant}
              </Badge>
            ))}
          </Row>
          <Alert>
            <AlertTitle>Heads up</AlertTitle>
            <AlertDescription>Invoice 2041 is due on 22 December. This is sample content.</AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <AlertTitle>Could not send</AlertTitle>
            <AlertDescription>The mailbox is paused. Resume it, then try again.</AlertDescription>
          </Alert>
        </Section>

        <Section title="Inputs" note="Text, textarea, select, checkbox and switch: default, focused (Tab), invalid and disabled.">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="sc-name">Agent name</Label>
              <Input id="sc-name" placeholder="Billing" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sc-bad">Address</Label>
              <Input id="sc-bad" aria-invalid defaultValue="billing@" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sc-off">Locked</Label>
              <Input id="sc-off" disabled defaultValue="billing@agenticid.cloud" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sc-plan">Plan</Label>
              <Select
                items={[
                  { value: "starter", label: "Starter" },
                  { value: "team", label: "Team" },
                  { value: "enterprise", label: "Enterprise" },
                ]}
                value={plan}
                onValueChange={(next) => setPlan(next as string)}
              >
                <SelectTrigger id="sc-plan" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="team">Team</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor="sc-notes">Notes</Label>
              <Textarea id="sc-notes" placeholder="What should the agent remember?" />
            </div>
          </div>
          <Row>
            <Label className="flex items-center gap-2">
              <Checkbox defaultChecked /> Notify me
            </Label>
            <Label className="flex items-center gap-2">
              <Checkbox disabled /> Disabled
            </Label>
            <Label className="flex items-center gap-2">
              <Switch defaultChecked /> Mail delivery
            </Label>
            <Label className="flex items-center gap-2">
              <Switch disabled /> Disabled
            </Label>
          </Row>
        </Section>

        <Section title="Menus, tooltips and tabs">
          <Row>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Actions" />}>
                <DotsHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>Billing</DropdownMenuLabel>
                <DropdownMenuItem>Open mail</DropdownMenuItem>
                <DropdownMenuItem>Copy address</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem>Suspend</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Tooltip>
              <TooltipTrigger render={<Button variant="outline" />}>Hover or focus me</TooltipTrigger>
              <TooltipContent>Tooltip in the template's ink</TooltipContent>
            </Tooltip>
          </Row>
          <Tabs defaultValue="mail">
            <TabsList>
              <TabsTrigger value="mail">Mail</TabsTrigger>
              <TabsTrigger value="files">Files</TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
            </TabsList>
            <TabsContent value="mail" className="pt-3 text-sm text-muted-foreground">
              Messages the agent has received and sent.
            </TabsContent>
            <TabsContent value="files" className="pt-3 text-sm text-muted-foreground">
              The agent's drive.
            </TabsContent>
            <TabsContent value="tasks" className="pt-3 text-sm text-muted-foreground">
              Work assigned to the agent.
            </TabsContent>
          </Tabs>
        </Section>

        <Section title="Dialogs, sheets and toasts">
          <Row>
            <Dialog>
              <DialogTrigger render={<Button variant="outline" />}>Open dialog</DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Suspend Billing?</DialogTitle>
                  <DialogDescription>It stops sending and receiving mail until you resume it. Nothing is deleted.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline">Cancel</Button>
                  <Button variant="destructive">Suspend</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Sheet>
              <SheetTrigger render={<Button variant="outline" />}>Open sheet</SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Message details</SheetTitle>
                  <SheetDescription>Invoice 2041 from Northwind Accounts.</SheetDescription>
                </SheetHeader>
              </SheetContent>
            </Sheet>
            <Button variant="outline" onClick={() => toast.success("Saved")}>
              Success toast
            </Button>
            <Button variant="outline" onClick={() => toast.error("Could not save")}>
              Error toast
            </Button>
          </Row>
        </Section>

        <Section title="Tables and lists" note="The console's data grid in a frame.">
          <GridFrame columns={COLUMNS} data={INVOICES} emptyMessage="No invoices" />
        </Section>

        <Section title="Empty and loading states">
          <div className="grid gap-4 md:grid-cols-2">
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No messages yet</EmptyTitle>
                <EmptyDescription>When the agent gets mail, it shows here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
            <div className="flex flex-col gap-3">
              <Row>
                <Spinner /> <span className="text-sm text-muted-foreground">Loading the inbox</span>
              </Row>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Progress value={42} aria-label="Storage used" />
            </div>
          </div>
        </Section>
      </main>
      <Toaster theme={appearance} />
    </TooltipProvider>
  );
}

/** The component showcase of the Agentframe redesign (issue 140): the stock ReUI components, themed, in both appearances and densities. */
export function ComponentShowcase() {
  return (
    <PreviewFrame>
      <Showcase />
    </PreviewFrame>
  );
}
