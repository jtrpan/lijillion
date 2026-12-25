import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { promptById } from "../lib/daily.ts";
import { here, live, MAX_SEATS, RULES, type Ev, type Room, type Rule, type Seat } from "../lib/party.ts";
import { TIERS, type Outcome } from "../lib/scoring.ts";
import { cleanCode, newCode, newId, savedSeat, Session } from "../lib/session.ts";
import { play } from "../lib/sound.ts";
import { Celebrate } from "./Celebrate.tsx";
import { ShouldCount, TopAnswer } from "./Feedback.tsx";
import { playSound } from "./GameScreen.tsx";
import { useNow } from "./Timer.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, Chip, TierBadge } from "./ui.tsx";

const FACES = ["🐡", "🦍", "🐹", "🐸", "🦊", "🐲", "🤖", "👻", "🥷", "🧙", "🦖", "🐐", "🐻", "🍁"];
const store = (k: string, v?: string) => {
  try {
    if (v !== undefined) localStorage.setItem(`mattillion:${k}`, v);
    return localStorage.getItem(`mattillion:${k}`) ?? "";
  } catch {
    return v ?? "";
  }
};
/** The lobby in the address bar: the invite link, and where a reload comes back to. */
const setLink = (code?: string) => history.replaceState(null, "", code ? `?room=${code}` : location.pathname);
const INPUT = "min-w-0 rounded-2xl bg-white/10 px-4 py-3 text-lg font-bold ring-1 ring-white/20 placeholder:text-ink/60 focus:bg-white/15";

/** Online multiplayer, the rules of Krillion's Puffer Party: name an answer to throw the bomb to the next player before it blows up. */
export function Party({ invite, onExit, onLive }: { invite: string; onExit: () => void; onLive: (live: boolean) => void }) {
  const [, redraw] = useState(0);
  const [s, setS] = useState<Session>();
  const mine = useRef<Session>(undefined);
  const heard = useRef<(e: Ev, r: Room) => void>(undefined);
  const enter = (code: string, host: boolean, name: string, face: string) => {
    mine.current?.close();
    const me = { id: savedSeat(code)?.id ?? newId(), name, face };
    mine.current = new Session(code, me, host, () => redraw((n) => n + 1), (e, r) => heard.current?.(e, r));
    setLink(code);
    setS(mine.current);
  };
  useEffect(() => {
    if (savedSeat(invite) && store("name")) enter(invite, false, store("name"), store("face") || FACES[0]); // a reload: straight back to my seat
    return () => {
      mine.current?.close();
      setLink();
      onLive(false);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const playing = !!s?.room && live(s.room) && !!s.seat?.playing;
  useEffect(() => onLive(playing), [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <Door invite={invite} onEnter={enter} onExit={onExit} />;
  if (!s.room || !s.seat) return <Joining s={s} onExit={onExit} />;
  return (
    <div className="space-y-5 short:space-y-2" data-link={s.hosting ? "host" : s.direct ? "direct" : "relay"}>
      {s.lost && <p role="status" className="animate-pulse text-center font-bold text-yellow-200">Lost the host. Reconnecting…</p>}
      {live(s.room) ? <Match s={s} room={s.room} heard={heard} /> : <Lobby s={s} room={s.room} heard={heard} onExit={onExit} />}
      <Chat s={s} room={s.room} />
    </div>
  );
}

function Door({ invite, onEnter, onExit }: { invite: string; onEnter: (code: string, host: boolean, name: string, face: string) => void; onExit: () => void }) {
  const [name, setName] = useState(() => store("name"));
  const [face, setFace] = useState(() => store("face") || FACES[Math.floor(Math.random() * FACES.length)]);
  const [code, setCode] = useState(invite);
  const go = (c: string, host: boolean) => {
    const n = name.trim();
    if (!n) return document.getElementById("name")?.focus();
    store("name", n);
    store("face", face);
    onEnter(c, host, n, face);
  };
  return (
    <div className="space-y-5">
      <h2 className="text-4xl font-black">💣 Pass the Bomb</h2>
      <ul className="list-disc space-y-1 pl-5 text-ink/85">
        <li>Online, 2 to {MAX_SEATS} players. One of you hosts, the rest join with the code or the link.</li>
        <li>Name an answer to throw the bomb to the next player before it blows up on you. Nobody knows how long the fuse is.</li>
        <li>Rarer answers fill your bar. A full bar is an extra life.</li>
        <li>No repeats on the same question. Last one alive wins.</li>
      </ul>
      <div className="space-y-3">
        <label htmlFor="name" className="block font-black">Your name</label>
        <input id="name" value={name} maxLength={16} autoComplete="off" placeholder="Who are you?" onChange={(e) => setName(e.target.value)} className={`${INPUT} w-full`} />
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Your face">
          {FACES.map((f) => (
            <button key={f} role="radio" aria-checked={f === face} aria-label={f} onClick={() => setFace(f)} className={`grid size-11 place-items-center rounded-full text-2xl ring-1 ${f === face ? "bg-gold/30 ring-2 ring-gold" : "bg-white/8 ring-white/15"}`}>
              {f}
            </button>
          ))}
        </div>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 4) go(code, false);
        }}
      >
        <label htmlFor="code" className="sr-only">Lobby code</label>
        <input id="code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="CODE" autoComplete="off" autoCapitalize="characters" spellCheck={false} className={`${INPUT} w-32 text-center tracking-[.2em]`} />
        <button className={`${invite ? BTN_PRIMARY : BTN_GHOST} flex-1`} disabled={code.length !== 4 || !name.trim()}>Join the lobby</button>
      </form>
      <button className={`${invite ? BTN_GHOST : BTN_PRIMARY} w-full text-lg`} disabled={!name.trim()} onClick={() => go(newCode(), true)}>Host a lobby</button>
      <button className={BTN_GHOST} onClick={onExit}>← Back</button>
    </div>
  );
}

function Joining({ s, onExit }: { s: Session; onExit: () => void }) {
  const slow = useNow(500) - s.joinedAt > 12_000;
  return (
    <div className="space-y-4 py-12 text-center">
      <p className="font-arena text-4xl tracking-[.2em]">{s.code}</p>
      {s.room ? (
        <p className="text-ink/80">{s.room.seats.length >= MAX_SEATS ? "This lobby is full." : "Taking a seat…"}</p>
      ) : (
        <p role="status" className="text-ink/80">{slow ? "Nobody's answering. Check the code, and that the host still has the game open on their screen. Still trying…" : "Looking for the lobby…"}</p>
      )}
      <button className={BTN_GHOST} onClick={onExit}>← Back</button>
    </div>
  );
}

type Heard = { current: ((e: Ev, r: Room) => void) | undefined };
const hostName = (r: Room) => r.seats.find((x) => x.id === r.host)?.name ?? "the host";

function Lobby({ s, room, heard, onExit }: { s: Session; room: Room; heard: Heard; onExit: () => void }) {
  const [copied, setCopied] = useState(false);
  heard.current = (e) => e.kind === "pop" && play("buzzer");
  const n = here(room).length, over = room.phase === "over";
  const copy = () => navigator.clipboard.writeText(location.href).then(() => setCopied(true), () => undefined);
  return (
    <>
      {over && <Results s={s} room={room} />}
      <div className={`${CARD} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-ink/60 uppercase">Lobby code</p>
            <p className="font-arena text-4xl tracking-[.15em]" data-testid="code">{room.code}</p>
          </div>
          <button className={BTN_GHOST} onClick={copy}>{copied ? "Link copied!" : "Copy invite link"}</button>
        </div>
        {!over && (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Players">
            {here(room).map((x) => (
              <li key={x.id} className="flex min-w-0 items-center gap-2 rounded-2xl bg-white/6 px-3 py-2">
                <span className="text-2xl" aria-hidden>{x.face}</span>
                <span className="min-w-0">
                  <b className="block truncate">{x.name}</b>
                  <span className="text-xs text-ink/60">{[x.id === s.me.id && "you", x.id === room.host && "host"].filter(Boolean).join(" · ") || "ready"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(RULES) as Rule[]).map((k) => (
            <div key={k}>
              <dt className="text-xs text-ink/65"><label htmlFor={`rule-${k}`}>{RULES[k][0]}</label></dt>
              <dd>
                {s.hosting ? (
                  <select id={`rule-${k}`} value={room.rules[k]} onChange={(e) => s.rule(k, Number(e.target.value))} className="min-h-11 w-full rounded-xl bg-[#1a2233] px-3 font-bold ring-1 ring-white/15">
                    {RULES[k][1].map((v) => <option key={v}>{v}</option>)}
                  </select>
                ) : (
                  <b id={`rule-${k}`}>{room.rules[k]}</b>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {s.hosting ? (
          <button className={`${BTN_PRIMARY} w-full text-lg`} disabled={n < 2 || s.loading} onClick={() => s.start()}>
            {s.loading ? "Loading into Lijiang…" : n < 2 ? "Waiting for somebody to join…" : over ? "Play again" : "Light the fuse"}
          </button>
        ) : (
          <p role="status" className="text-center font-bold text-ink/80">Waiting for {hostName(room)} to {over ? "start the next one" : "light the fuse"}…</p>
        )}
        {s.failed && <p className="text-center text-sm text-ink/80">Couldn't load the answers. Check your connection and try again.</p>}
        {s.hosting && !over && <p className="text-sm text-ink/60">Questions come from the categories you have on. Keep this page open: if you leave, someone else takes over as host.</p>}
      </div>
      <button className={BTN_GHOST} onClick={onExit}>← Leave</button>
    </>
  );
}

function Results({ s, room }: { s: Session; room: Room }) {
  const ranked = room.seats.filter((x) => x.place).sort((a, b) => a.place - b.place), won = ranked[0];
  return (
    <div className="space-y-5 text-center">
      <Celebrate lanterns />
      <h2 className="text-4xl font-black">👑 {won?.id === s.me.id ? "You win!" : `${won?.name ?? "Nobody"} wins!`}</h2>
      <ol className={`${CARD} space-y-1 text-left`} aria-label="Final standings">
        {ranked.map((x) => (
          <li key={x.id} className="flex justify-between gap-3 rounded-xl bg-white/5 px-3 py-2">
            <span className="min-w-0 truncate">{x.place}. {x.face} <b>{x.name}</b></span>
            <span className="shrink-0 text-ink/70 tabular-nums">{x.score} pts</span>
          </li>
        ))}
      </ol>
      {s.misses.map((m) => {
        const p = promptById(m.q);
        return p && <ShouldCount key={m.q + m.text} prompt={p} input={m.text} />;
      })}
      <details className={`${CARD} text-left`}>
        <summary className="-my-2 cursor-pointer py-2.5 font-black">🎆 The Plays of the Game</summary>
        <ol className="mt-3 space-y-4">
          {room.asked.map((id) => {
            const p = promptById(id);
            return p && (
              <li key={id}>
                <p className="font-bold">{p.prompt}</p>
                <TopAnswer prompt={p} className="mt-2" />
              </li>
            );
          })}
        </ol>
      </details>
    </div>
  );
}

function Match({ s, room, heard }: { s: Session; room: Room; heard: Heard }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const now = useNow(200) && s.now;
  const me = s.seat!, holder = room.seats.find((x) => x.id === room.holder);
  const round = room.phase === "round", myTurn = round && room.holder === me.id;
  const write = (t: string) => {
    setText(t);
    s.type(t);
  };
  heard.current = (e) => {
    const own = e.who === me.id;
    if (own && ["pass", "miss", "repeat", "pop"].includes(e.kind)) setText("");
    if (e.kind === "cleared") setText("");
    if (e.kind === "pass") playSound({ tier: e.tier, points: e.points, input: e.text } as Outcome);
    if (own && (e.kind === "miss" || e.kind === "repeat")) play("whiff");
    if (e.kind === "heart") play("ding");
    if (e.kind === "pop") {
      setText(""); // typed ahead for the old question
      play("buzzer");
      if (own) navigator.vibrate?.([200, 80, 300]);
    }
  };
  useEffect(() => {
    if (!myTurn) return;
    navigator.vibrate?.(80);
    box.current?.focus({ preventScroll: true });
    play("tick");
    const t = setInterval(() => play("tick"), 1000);
    return () => clearInterval(t);
  }, [myTurn, room.turn]);
  const shoot = (e: FormEvent) => {
    e.preventDefault();
    if (myTurn && text.trim()) s.act({ do: "answer", text: text.trim(), turn: room.turn });
  };

  // What just happened, read off the room's own log, so everyone sees the same thing.
  const last = room.events.findLast((e) => ["pass", "miss", "repeat", "ask"].includes(e.kind) && e.q === room.q?.id);
  const pop = room.events.findLast((e) => e.kind === "pop" || e.kind === "out" || e.kind === "cleared");
  const name = (id = "") => (id === me.id ? "You" : (room.seats.find((x) => x.id === id)?.name ?? "Somebody"));
  const said = last?.kind === "repeat" ? room.said.find((x) => x.text === last.text) : undefined;
  const nope = last?.who === me.id && last.kind !== "pass"; // why my answer didn't count: impossible to miss
  const scoop = last && {
    pass: `${name(last.who)}: ${last.matched ?? last.text}. ${last.message ?? ""}`,
    miss: `“${last.text}”? ${last.who === me.id ? `${last.message ?? "Nope."} Keep guessing!` : `Nope, ${name(last.who)}.`}`,
    repeat: `🔁 ALREADY SAID: “${last.text}”${said ? `, by ${said.who === me.id ? "you" : name(said.who)}` : ""}.${last.who === me.id ? " Keep guessing!" : ""}`,
    ask: `${name(last.who)}: “${last.text}”? ${last.message ?? ""}`,
  }[last.kind as "pass" | "miss" | "repeat" | "ask"];
  const heat = Math.min(1, Math.max(0, now - room.since) / 15_000);

  return (
    <>
      <div className={`jumbo rounded-3xl bg-black/55 px-5 py-5 ring-1 short:py-3 ${myTurn ? "ring-2 ring-sens" : "ring-white/15"}`}>
        {round && room.q ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <Chip category={room.q.category} />
              {room.q.n > 1 && room.q.got === 0 && <span className="animate-pop rounded-full bg-gold px-3 py-0.5 text-sm font-black whitespace-nowrap text-black">NEW QUESTION</span>}
              <span className="text-xs font-bold text-ink/65 tabular-nums" aria-label={`${room.q.got} of ${room.q.need} answers until the next question`}>{room.q.got}/{room.q.need}</span>
            </div>
            <h2 className="jumbo-text mt-2 text-2xl leading-tight font-black text-balance sm:text-4xl short:text-xl">{room.q.prompt}</h2>
            {room.q.hint && <p className="mt-1 text-sm text-ink/65">{room.q.hint}</p>}
          </>
        ) : room.phase === "countdown" ? (
          <div className="py-3 text-center">
            <p className="font-arena text-6xl tabular-nums">{Math.max(1, Math.ceil((room.startsAt - now) / 1000))}</p>
            <p className="mt-2 text-ink/80">{name(room.holder)} {room.holder === me.id ? "start" : "starts"} with the bomb</p>
          </div>
        ) : (
          <div className="animate-pop py-3 text-center" role="status">
            <p className="font-arena text-3xl">{pop?.kind === "cleared" ? "CLEARED!" : pop?.kind === "out" ? "💀 ELIMINATED" : "💥 NERF THIS!"}</p>
            <p className="mt-2 text-lg">{pop?.kind === "cleared" ? "New question coming up. The fuse is still burning." : `${name(pop?.who)} ${pop?.kind === "out" ? (pop.who === me.id ? "are out." : "is out.") : pop?.who === me.id ? "lose a life." : "loses a life."}`}</p>
          </div>
        )}
      </div>

      {me.alive ? (
        <form onSubmit={shoot} className="flex gap-2">
          <label htmlFor="answer" className="sr-only">Your answer</label>
          <input
            ref={box}
            id="answer"
            autoFocus
            value={text}
            onChange={(e) => write(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={60}
            placeholder={myTurn ? "You've got the bomb!" : "Type ahead…"}
            className={`${INPUT} flex-1 text-xl short:py-2 ${myTurn ? "ring-2 ring-sens" : ""}`}
          />
          <button className={BTN_PRIMARY} disabled={!myTurn || !text.trim()}>Throw</button>
        </form>
      ) : (
        <p className="text-center font-bold text-ink/70">{me.playing ? "You're out. Enjoy the show." : "You're watching. You're in the next match."}</p>
      )}
      <p aria-live="polite" className="min-h-6 text-sm text-ink/75">
        {round && (nope ? <span key={last.seq} className="block animate-pop rounded-2xl bg-yellow-200 px-4 py-2 text-lg leading-snug font-black text-black">{scoop}</span> : scoop ?? (myTurn ? "Go go go!" : `${holder?.name ?? "Somebody"} has the bomb.`))}
      </p>

      <ul className="grid grid-cols-3 gap-2 min-[420px]:grid-cols-4" aria-label="Players">
        {room.seats.filter((x) => x.playing).map((x) => (
          <Player key={x.id} x={x} me={x.id === me.id} bomb={x.id === room.holder ? heat : undefined} need={room.rules.heart} typing={x.id === room.holder && round ? (x.id === me.id ? text : s.typing[x.id]) : ""} gone={room.now - x.seen > 6000} />
        ))}
      </ul>
      {round && room.said.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Already said">
          {room.said.map((x) => (
            <li key={x.k} className={`flex items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-sm ${x === said ? "animate-pop bg-yellow-200/25 ring-2 ring-yellow-200" : "bg-white/8 ring-1 ring-white/10"}`}><b>{x.text}</b> <TierBadge tier={x.tier} /></li>
          ))}
        </ul>
      )}
    </>
  );
}

function Player({ x, me, bomb, need, typing, gone }: { x: Seat; me: boolean; bomb?: number; need: number; typing?: string; gone: boolean }) {
  return (
    <li className={`relative min-w-0 rounded-2xl px-2 py-2 text-center ring-1 ${bomb !== undefined ? "bg-sens/25 ring-2 ring-sens" : "bg-[#0c1220]/90 ring-white/10"} ${x.alive ? "" : "opacity-60 grayscale"}`} data-bomb={bomb !== undefined || undefined}>
      {bomb !== undefined && (
        <span className="bomb absolute -top-3 -right-1 text-3xl" style={{ "--heat": bomb, animationDuration: `${(1 - bomb * 0.75).toFixed(1)}s` } as CSSProperties} role="img" aria-label="has the bomb">💣</span>
      )}
      <span className="block text-2xl" aria-hidden>{x.alive ? x.face : "💀"}</span>
      <b className="block truncate text-sm">{x.name}{me && " (you)"}</b>
      <span className="block text-xs" aria-label={x.alive ? `${x.lives} lives` : "out"}>{x.alive ? (x.lives > 3 ? `❤️×${x.lives}` : "❤️".repeat(x.lives)) : "out"}</span>
      <span className="mx-auto mt-1 block h-1 w-4/5 overflow-hidden rounded bg-white/10" role="img" aria-label={`${x.meter} of ${need} points to an extra life`}>
        <span className="block h-full bg-gold" style={{ width: `${(100 * x.meter) / need}%` }} />
      </span>
      <span className="mt-1 block h-4 truncate text-xs text-ink/75">{gone ? "gone quiet…" : typing ? `${typing}▏` : x.last && x.alive ? `${TIERS[x.last.tier].icon} ${x.last.text}` : ""}</span>
    </li>
  );
}

function Chat({ s, room }: { s: Session; room: Room }) {
  const [text, setText] = useState("");
  const [read, setRead] = useState(0);
  const [open, setOpen] = useState(false);
  const log = useRef<HTMLUListElement>(null);
  const top = room.chat.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (open) setRead(top);
    log.current?.scrollTo({ top: 1e6 });
  }, [top, open]);
  return (
    <details className={CARD} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="-my-2 cursor-pointer py-2.5 font-black">💬 Trash talk {top > read && !open && <span className="ml-1 rounded-full bg-[#b3122b] px-2 py-0.5 text-xs">{top - read} new</span>}</summary>
      <ul ref={log} className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm" aria-live="polite">
        {room.chat.map((c) => <li key={c.seq} className="break-words"><b>{c.name}:</b> {c.text}</li>)}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) s.act({ do: "chat", text });
          setText("");
        }}
      >
        <label htmlFor="chat" className="sr-only">Message</label>
        <input id="chat" value={text} maxLength={160} autoComplete="off" placeholder="Say something…" onChange={(e) => setText(e.target.value)} className={`${INPUT} flex-1 text-base`} />
        <button className={BTN_GHOST} disabled={!text.trim()}>Send</button>
      </form>
    </details>
  );
}
