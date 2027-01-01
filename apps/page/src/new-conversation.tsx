import { keyOf } from "@tinycorp/shared/conversations";
import { PlusIcon } from "lucide-react";
import { type ReactNode, type SubmitEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SidebarGroupAction, useSidebar } from "@/components/ui/sidebar";
import { chatWith, linkTo } from "./address.ts";
import { createChannel } from "./requests.ts";

export function NewChat({ employees }: { employees: string[] }) {
  return (
    <NewConversation title="New chat" description="Talk to one person, or start a group.">
      {(openConversation) => <NewChatForm employees={employees} onDone={openConversation} />}
    </NewConversation>
  );
}

export function NewChannel({ employees }: { employees: string[] }) {
  return (
    <NewConversation title="New channel" description="A place to talk about one thing, such as a project.">
      {(openConversation) => <NewChannelForm employees={employees} onDone={openConversation} />}
    </NewConversation>
  );
}

type NewConversationProps = {
  title: string;
  description: string;
  children: (openConversation: (conversation: string) => void) => ReactNode;
};

function NewConversation({ title, description, children }: NewConversationProps) {
  const [open, setOpen] = useState(false);
  const { setOpenMobile } = useSidebar();
  function openConversation(conversation: string) {
    setOpen(false);
    setOpenMobile(false);
    location.hash = linkTo({ conversation });
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <SidebarGroupAction aria-label={title}>
          <PlusIcon />
        </SidebarGroupAction>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children(openConversation)}
      </DialogContent>
    </Dialog>
  );
}

type FormProps = { employees: string[]; onDone: (conversation: string) => void };

function NewChatForm({ employees, onDone }: FormProps) {
  const [picked, setPicked] = useState<string[]>([]);
  function start(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    onDone(chatWith(picked));
  }
  return (
    <form onSubmit={start}>
      <FieldGroup>
        <PickEmployees employees={employees} picked={picked} onPick={setPicked} />
        <Button type="submit" disabled={!picked.length}>
          Start
        </Button>
      </FieldGroup>
    </form>
  );
}

function NewChannelForm({ employees, onDone }: FormProps) {
  const [name, setName] = useState("");
  const [forEveryone, setForEveryone] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string>();

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const channel = name.trim().toLowerCase().replaceAll(/\s+/g, "-");
    setError(undefined);
    try {
      await createChannel({ channel, members: forEveryone ? "everyone" : picked });
      onDone(keyOf({ kind: "channel", channel }));
    } catch (error) {
      setError((error as Error).message);
    }
  }

  return (
    <form onSubmit={create}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="channel-name">Name</FieldLabel>
          <Input id="channel-name" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="for-everyone" checked={forEveryone} onCheckedChange={(checked) => setForEveryone(checked === true)} />
          <FieldLabel htmlFor="for-everyone">Everyone is in it, such as for a project</FieldLabel>
        </Field>
        {!forEveryone && <PickEmployees employees={employees} picked={picked} onPick={setPicked} />}
        <FieldError>{error}</FieldError>
        <Button type="submit" disabled={!name.trim() || (!forEveryone && !picked.length)}>
          Create
        </Button>
      </FieldGroup>
    </form>
  );
}

type Picking = { employees: string[]; picked: string[]; onPick: (picked: string[]) => void };

function PickEmployees({ employees, picked, onPick }: Picking) {
  if (!employees.length) return <p className="text-muted-foreground">There are no employees yet.</p>;
  return (
    <FieldSet>
      <FieldLegend variant="label">Who is in it, besides you</FieldLegend>
      {employees.map((name) => (
        <Field key={name} orientation="horizontal">
          <Checkbox
            id={`pick-${name}`}
            checked={picked.includes(name)}
            onCheckedChange={(checked) => onPick(checked === true ? [...picked, name] : picked.filter((other) => other !== name))}
          />
          <FieldLabel htmlFor={`pick-${name}`}>{name}</FieldLabel>
        </Field>
      ))}
    </FieldSet>
  );
}
