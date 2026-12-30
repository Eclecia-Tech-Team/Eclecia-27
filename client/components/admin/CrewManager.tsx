/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { CrewGroup, CrewPerson } from "@/lib/crew";
import type { PersonInput, TeamInput } from "@/lib/admin/crew-input";
import { deletePerson, deleteTeam, importCrew, reorderPeople, reorderTeams, savePerson, saveTeam } from "@/lib/admin/actions/crew";
import { Button, ConfirmButton, Drawer, Empty, Field, Segmented, toast, useAction } from "./ui";
import { Select } from "./Select";
import { PhotoField, photoUpload, type PickedPhoto } from "./PhotoField";

type Tier = CrewPerson["tier"];
const TIERS: { value: Tier; label: string; many: string }[] = [
  { value: "head", label: "Head", many: "Heads" },
  { value: "lead", label: "Lead", many: "Leads" },
  { value: "member", label: "Team", many: "Team" },
];

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
};

/** What the rest of this tier is called ("Tech lead"), so a new person usually needs no typing here. */
const usualRole = (team: CrewGroup | undefined, tier: Tier) => team?.people.find((p) => p.tier === tier)?.role || (team ? `${team.name} ${tier === "member" ? "team" : tier}` : "");

const move = <T,>(list: T[], from: number, to: number) => {
  const next = list.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/**
 * A list that can be put in order: drag with a mouse, or the arrows (touch and
 * keyboard). Saves once things have settled, not on every step.
 */
function Sortable<T extends { id: string; name: string }>({ items, onOrder, disabled, className, children }: { items: T[]; onOrder: (ids: string[]) => Promise<boolean>; disabled?: boolean; className?: string; children: (item: T) => ReactNode }) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const now = items.map((i) => i.id).join();
  const [seen, setSeen] = useState(now);
  const waiting = useRef<{ timer: number; send: () => void } | null>(null);
  // A changed list from the server wins over the local order.
  if (seen !== now) {
    setSeen(now);
    setOrder(null);
  }
  // Leaving before the pause is up (another team, another screen) still saves.
  useEffect(
    () => () => {
      if (!waiting.current) return;
      clearTimeout(waiting.current.timer);
      waiting.current.send();
    },
    [],
  );

  const byId = new Map(items.map((i) => [i.id, i]));
  const rows = order ? order.flatMap((id) => byId.get(id) ?? []) : items;
  const ids = rows.map((r) => r.id);

  const save = (next: string[], wait: number) => {
    if (waiting.current) clearTimeout(waiting.current.timer);
    const send = () => {
      waiting.current = null;
      void onOrder(next).then((ok) => !ok && setOrder(null));
    };
    waiting.current = { timer: window.setTimeout(send, wait), send };
  };
  const nudge = (from: number, to: number) => {
    const next = move(ids, from, to);
    setOrder(next);
    save(next, 700);
  };

  return (
    <ul className={`adm-sort ${className ?? ""}`}>
      {rows.map((item, i) => (
        <li
          key={item.id}
          data-dragged={dragged === item.id || undefined}
          draggable={!disabled}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", item.name);
            setDragged(item.id);
          }}
          onDragOver={(e) => {
            if (!dragged) return;
            e.preventDefault();
            const from = ids.indexOf(dragged);
            if (from !== i) setOrder(move(ids, from, i));
          }}
          onDrop={(e) => {
            if (!dragged) return;
            e.preventDefault();
            if (order) save(ids, 0);
          }}
          onDragEnd={(e) => {
            // Let go outside the list, or Esc: put it back.
            if (e.dataTransfer.dropEffect === "none") setOrder(null);
            setDragged(null);
          }}
        >
          {!disabled && <GripVertical aria-hidden size={15} className="adm-sort-grip" />}
          {children(item)}
          {!disabled && (
            <span className="adm-sort-arrows">
              <Button size="icon" variant="ghost" disabled={i === 0} aria-label={`Move ${item.name} up`} onClick={() => nudge(i, i - 1)}>
                <ArrowUp size={15} aria-hidden />
              </Button>
              <Button size="icon" variant="ghost" disabled={i === rows.length - 1} aria-label={`Move ${item.name} down`} onClick={() => nudge(i, i + 1)}>
                <ArrowDown size={15} aria-hidden />
              </Button>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function PersonRow({ person, note, onOpen }: { person: CrewPerson; note?: string; onOpen: () => void }) {
  return (
    <button type="button" className="adm-castrow" onClick={onOpen}>
      <span className="adm-castrow-face" aria-hidden>
        {person.photo ? <img src={person.photo.startsWith("/api/team-photo/") ? `${person.photo}?size=small` : person.photo} alt="" loading="lazy" draggable={false} /> : initials(person.name)}
      </span>
      <span className="min-w-0">
        <b>{person.name}</b>
        <small>{[note, person.role, person.study].filter(Boolean).join(" · ")}</small>
        {person.line && <em>{person.line}</em>}
      </span>
    </button>
  );
}

type PersonDraft = { id: string | null; data: PersonInput; picked: PickedPhoto | null; dirty: boolean };
type TeamDraft = { id: string | null; data: TeamInput; dirty: boolean };

const draftOf = (p: CrewPerson, team: string): PersonDraft => {
  const { id, ...rest } = p;
  return { id, data: { ...rest, team }, picked: null, dirty: false };
};

export function CrewManager({ teams, builtIn, writable }: { teams: CrewGroup[]; builtIn: { teams: number; people: number }; writable: boolean }) {
  const { run, pending } = useAction();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [person, setPerson] = useState<PersonDraft | null>(null);
  const [teamDraft, setTeamDraft] = useState<TeamDraft | null>(null);

  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const needle = q.trim().toLowerCase();
  const found = needle ? teams.flatMap((t) => t.people.filter((p) => `${p.name} ${p.role} ${p.study}`.toLowerCase().includes(needle)).map((p) => ({ p, t }))) : [];

  if (!team) {
    return (
      <Empty title={`Nothing here yet. The team sheet has ${builtIn.teams} teams and ${builtIn.people} entries.`}>
        <span className="mb-5 block">Fill it in once and everyone becomes editable here. The site already shows this list, so nothing changes there until you edit something.</span>
        {writable && (
          <Button variant="primary" disabled={pending} onClick={() => run(importCrew, { success: "Filled from the sheet" })}>
            {pending ? "Filling…" : "Fill from sheet"}
          </Button>
        )}
      </Empty>
    );
  }

  /** Runs a reorder and says whether it stuck. */
  const reorder = (fn: () => ReturnType<typeof reorderTeams>) =>
    new Promise<boolean>((done) =>
      run(
        async () => {
          try {
            const r = await fn();
            done(r.ok);
            return r;
          } catch (err) {
            done(false);
            throw err;
          }
        },
        { success: "Order saved" },
      ),
    );

  const edit = (patch: Partial<PersonInput>) => setPerson((d) => d && { ...d, data: { ...d.data, ...patch }, dirty: true });
  /** A new team or tier brings its usual role along, unless this one was written by hand. */
  const place = (patch: { team?: string; tier?: Tier }) => {
    if (!person) return;
    const was = usualRole(teams.find((t) => t.id === person.data.team), person.data.tier);
    const now = usualRole(teams.find((t) => t.id === (patch.team ?? person.data.team)), patch.tier ?? person.data.tier);
    edit({ ...patch, ...(!person.data.role || person.data.role === was ? { role: now } : {}) });
  };
  const blank = (tier: Tier, t = team): PersonDraft => ({
    id: null,
    data: { team: t.id, tier, name: "", role: usualRole(t, tier), study: "", line: "", photo: "", instagram: "", linkedin: "", email: "" },
    picked: null,
    dirty: false,
  });

  const leave = (dirty: boolean, close: () => void) => {
    if (!dirty || window.confirm("Close without saving?")) close();
  };
  const closePerson = () => leave(Boolean(person?.dirty), () => setPerson(null));
  const closeTeam = () => leave(Boolean(teamDraft?.dirty), () => setTeamDraft(null));

  const submitPerson = (another: boolean) => {
    if (!person) return;
    const { id, data, picked } = person;
    run(
      async () => {
        const upload = picked ? await photoUpload(picked).catch(() => null) : null;
        if (picked && !upload) return { ok: false as const, error: "That photo couldn't be prepared. Try a JPG or PNG." };
        return savePerson(id, data, upload);
      },
      {
        success: id ? "Saved" : `${data.name.trim()} is on the page`,
        onOk: () => {
          setTeamId(data.team);
          setPerson(another ? blank(data.tier, teams.find((t) => t.id === data.team)) : null);
        },
      },
    );
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-12">
      <aside className="hidden lg:block">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="adm-label">Teams</h2>
          {writable && (
            <Button size="sm" variant="ghost" onClick={() => setTeamDraft({ id: null, data: { name: "", about: "" }, dirty: false })}>
              + Add team
            </Button>
          )}
        </div>
        <Sortable items={teams} disabled={!writable} className="adm-sort-teams" onOrder={(ids) => reorder(() => reorderTeams(ids))}>
          {(t) => (
            <button
              type="button"
              className="adm-castteam"
              aria-current={!needle && t.id === team.id ? "true" : undefined}
              onClick={() => {
                setTeamId(t.id);
                setQ("");
              }}
            >
              <span>{t.name}</span>
              <span className="adm-num">{t.people.length}</span>
            </button>
          )}
        </Sortable>
      </aside>

      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap gap-2">
          <input type="search" className="adm-input min-w-0 flex-1 basis-60" placeholder="Find anyone, in any team…" aria-label="Find a person" value={q} onChange={(e) => setQ(e.target.value)} />
          {writable && (
            <Button variant="primary" onClick={() => setPerson(blank("member"))}>
              + Add person
            </Button>
          )}
        </div>
        {!needle && (
          <div className="mb-6 flex gap-2 lg:hidden">
            <Select className="min-w-0 flex-1" ariaLabel="Team" value={team.id} onChange={setTeamId} options={teams.map((t) => ({ value: t.id, label: t.name, hint: `${t.people.length}` }))} />
            {writable && <Button onClick={() => setTeamDraft({ id: null, data: { name: "", about: "" }, dirty: false })}>+ Team</Button>}
          </div>
        )}

        {needle ? (
          found.length ? (
            <ul className="adm-sort">
              {found.map(({ p, t }) => (
                <li key={p.id}>
                  <PersonRow person={p} note={t.name} onOpen={() => setPerson(draftOf(p, t.id))} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Nobody by that name">Check the spelling, or add them.</Empty>
          )
        ) : (
          <section key={team.id}>
            <div className="mb-6 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="adm-h2 text-parchment">{team.name}</h2>
                <p className="mt-1.5 text-[14px] text-parchment/60">{team.about || "No description yet."}</p>
              </div>
              {writable && <Button onClick={() => setTeamDraft({ id: team.id, data: { name: team.name, about: team.about }, dirty: false })}>Edit team</Button>}
            </div>
            {TIERS.map(({ value, many }) => {
              const people = team.people.filter((p) => p.tier === value);
              return <TierList key={value} title={many} people={people} writable={writable} onAdd={() => setPerson(blank(value))} onOpen={(p) => setPerson(draftOf(p, team.id))} onOrder={(ids) => reorder(() => reorderPeople(team.id, value, ids))} />;
            })}
          </section>
        )}
      </div>

      <Drawer
        open={Boolean(person)}
        onClose={closePerson}
        eyebrow={person?.id ? "On the team page" : "New person"}
        title={person?.data.name.trim() || "Someone new"}
        footer={
          person &&
          writable && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" form="crew-person" variant="primary" disabled={pending}>
                {pending ? "Saving…" : person.id ? "Save" : "Add to the page"}
              </Button>
              {person.id ? (
                <ConfirmButton
                  variant="danger"
                  className="ml-auto"
                  disabled={pending}
                  confirm="Remove for good?"
                  onConfirm={() => run(() => deletePerson(person.id!), { success: "Removed from the page", onOk: () => setPerson(null) })}
                >
                  Remove
                </ConfirmButton>
              ) : (
                <Button disabled={pending} onClick={() => (person.data.name.trim() ? submitPerson(true) : toast("Name is missing", "bad"))}>
                  Add, then another
                </Button>
              )}
            </div>
          )
        }
      >
        {person && (
          <form
            id="crew-person"
            onSubmit={(e) => {
              e.preventDefault();
              submitPerson(false);
            }}
          >
            <fieldset disabled={!writable} className="flex flex-col gap-5">
              <PhotoField src={person.data.photo} picked={person.picked} onSrc={(photo) => edit({ photo })} onPick={(picked) => setPerson((d) => d && { ...d, picked, dirty: true })} />
              <Field label="Name">
                <input className="adm-input" maxLength={60} required value={person.data.name} onChange={(e) => edit({ name: e.target.value })} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Team">
                  <Select ariaLabel="Team" value={person.data.team} onChange={(v) => place({ team: v })} options={teams.map((t) => ({ value: t.id, label: t.name }))} />
                </Field>
                <div className="flex flex-col gap-1.5">
                  <span className="adm-label">Place</span>
                  <Segmented label="Place" value={person.data.tier} onChange={(tier) => place({ tier })} options={TIERS.map((t) => ({ value: t.value, label: t.label }))} />
                </div>
                <Field label="Role">
                  <input className="adm-input" maxLength={60} value={person.data.role} onChange={(e) => edit({ role: e.target.value })} />
                </Field>
                <Field label="Department and year">
                  <input className="adm-input" maxLength={60} placeholder="CSE, 3rd year" value={person.data.study} onChange={(e) => edit({ study: e.target.value })} />
                </Field>
              </div>
              <Field label="Quote" hint={`${person.data.line.length}/140. In their own words, shown large when their window opens.`}>
                <textarea className="adm-input" rows={2} maxLength={140} value={person.data.line} onChange={(e) => edit({ line: e.target.value.replace(/\n/g, " ") })} />
              </Field>
              <Field label="Instagram">
                <input className="adm-input" placeholder="@name or link" value={person.data.instagram} onChange={(e) => edit({ instagram: e.target.value })} />
              </Field>
              <Field label="LinkedIn">
                <input className="adm-input" placeholder="linkedin.com/in/…" value={person.data.linkedin} onChange={(e) => edit({ linkedin: e.target.value })} />
              </Field>
              <Field label="Email" hint="Anyone can see this on the site. Leave it empty unless they asked for it.">
                <input className="adm-input" type="email" value={person.data.email} onChange={(e) => edit({ email: e.target.value })} />
              </Field>
            </fieldset>
          </form>
        )}
      </Drawer>

      <Drawer
        open={Boolean(teamDraft)}
        onClose={closeTeam}
        eyebrow={teamDraft?.id ? "Team" : "New team"}
        title={teamDraft?.data.name.trim() || "Untitled team"}
        footer={
          teamDraft && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" form="crew-team" variant="primary" disabled={pending}>
                {pending ? "Saving…" : teamDraft.id ? "Save" : "Add team"}
              </Button>
              {teamDraft.id && (
                <ConfirmButton
                  variant="danger"
                  className="ml-auto"
                  disabled={pending}
                  confirm={`Delete it and its ${teams.find((t) => t.id === teamDraft.id)?.people.length ?? 0} people?`}
                  onConfirm={() => run(() => deleteTeam(teamDraft.id!), { success: "Team deleted", onOk: () => setTeamDraft(null) })}
                >
                  Delete team
                </ConfirmButton>
              )}
            </div>
          )
        }
      >
        {teamDraft && (
          <form
            id="crew-team"
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveTeam(teamDraft.id, teamDraft.data), {
                success: teamDraft.id ? "Team saved" : "Team added. It shows on the page once someone is in it.",
                onOk: (r) => {
                  setTeamId(r.id);
                  setTeamDraft(null);
                },
              });
            }}
          >
            <Field label="Name">
              <input className="adm-input" maxLength={40} required value={teamDraft.data.name} onChange={(e) => setTeamDraft({ ...teamDraft, dirty: true, data: { ...teamDraft.data, name: e.target.value } })} />
            </Field>
            <Field label="What they do" hint={`${teamDraft.data.about.length}/160. One plain sentence, shown under the team's name.`}>
              <textarea className="adm-input" rows={3} maxLength={160} value={teamDraft.data.about} onChange={(e) => setTeamDraft({ ...teamDraft, dirty: true, data: { ...teamDraft.data, about: e.target.value.replace(/\n/g, " ") } })} />
            </Field>
          </form>
        )}
      </Drawer>
    </div>
  );
}

function TierList({ title, people, writable, onAdd, onOpen, onOrder }: { title: string; people: CrewPerson[]; writable: boolean; onAdd: () => void; onOpen: (p: CrewPerson) => void; onOrder: (ids: string[]) => Promise<boolean> }) {
  return (
    <div className="mb-8">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="adm-label">
          {title} <span className="adm-num ml-1 text-parchment/45">{people.length}</span>
        </h3>
        {writable && (
          <Button size="sm" variant="ghost" onClick={onAdd}>
            + Add
          </Button>
        )}
      </div>
      {people.length ? (
        <Sortable items={people} disabled={!writable} onOrder={onOrder}>
          {(p) => <PersonRow person={p} onOpen={() => onOpen(p)} />}
        </Sortable>
      ) : (
        <p className="border-t border-parchment/10 py-3 text-[13px] text-parchment/45">Nobody here.</p>
      )}
    </div>
  );
}
