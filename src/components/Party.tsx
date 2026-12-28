import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { packPool, promptById } from "../lib/daily.ts";
import { hasAnswers, loadAnswers } from "../lib/lists-browser.ts";
import { here, live, MAX_SEATS, RULES, stays, type Ev, type Room, type Rule } from "../lib/party.ts";
import { TIERS, type Outcome } from "../lib/scoring.ts";
import { cleanCode, newCode, newId, savedSeat, Session } from "../lib/session.ts";
import { findSong, LOBBY_SONGS, playSong, stopSong, WIN_SONG, type Music, type Track } from "../lib/music.ts";
import { lineFor } from "../lib/lines.ts";
import { hasVoice, hush, say, setVoice, voiceOn, warmVoice } from "../lib/voice.ts";
import { cheer, play, soundOn } from "../lib/sound.ts";
import { Celebrate } from "./Celebrate.tsx";
import { Mech } from "./Dva.tsx";
import { ShouldCount, TopAnswer } from "./Feedback.tsx";
import { pick, playSound } from "./GameScreen.tsx";
import { Packs } from "./StartScreen.tsx";
import { useNow } from "./Timer.tsx";
import { BTN_GHOST, BTN_PRIMARY, CARD, Chip, Fit, Overlay, TierBadge } from "./ui.tsx";

const FACES = ["🐰", "🎮", "🎤", "💖", "🐯", "🐻", "🦊", "🐱", "🦍", "🐹", "🐸", "🐲", "🐡", "👻"];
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
export function Party({ invite, onExit, onLive, sound, onSound }: { invite: string; onExit: () => void; onLive: (live: boolean) => void; sound: boolean; onSound: () => void }) {
  const [, redraw] = useState(0);
  const [s, setS] = useState<Session>();
  const mine = useRef<Session>(undefined);
  const heard = useRef<(e: Ev, r: Room) => void>(undefined);
  const enter = (code: string, host: boolean, name: string, face: string) => {
    mine.current?.close();
    const me = { id: savedSeat(code)?.id ?? newId(), name, face };
    mine.current = new Session(code, me, host, () => redraw((n) => n + 1), (e, r) => (heard.current?.(e, r), say(lineFor(e, r, me.id))));
    setLink(code);
    setS(mine.current);
  };
  useEffect(() => {
    document.documentElement.classList.add("nerf"); // pink instead of red, everywhere on the page
    return () => {
      document.documentElement.classList.remove("nerf");
      hush();
    };
  }, []);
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
      <Chat s={s} chat={s.room.chat} />
      {hasVoice && <VoiceSwitch sound={sound} onSound={onSound} />}
    </div>
  );
}

/** D.Va's voice on this device only: everybody picks for themselves. */
function VoiceSwitch({ sound, onSound }: { sound: boolean; onSound: () => void }) {
  const [voice, setOn] = useState(voiceOn), on = voice && sound;
  const flip = () => {
    if (!sound) onSound(); // the game's sound is off, so she is too: one tap turns on both
    setVoice(!on);
    setOn(!on);
    warmVoice();
  };
  return (
    <button aria-pressed={on} onClick={flip} className="mx-auto flex min-h-11 items-center gap-2 rounded-full bg-black/50 px-4 text-sm font-bold ring-1 ring-white/20 hover:bg-black/70">
      {on ? "🎙️ D.Va's voice is on. Tap to mute her" : sound ? "🤐 D.Va's voice is off. Tap to turn on" : "🔇 Your sound is off, so no D.Va. Tap to turn it on"}
    </button>
  );
}

/** A K-pop preview while this screen is up (sound on only), with the link back Apple asks for. */
function Song({ song, volume }: { song: Music; volume: number }) {
  const [track, setTrack] = useState<Track>();
  useEffect(() => {
    if (!soundOn()) return;
    let on = true;
    findSong(song).then((t) => on && t && (setTrack(t), playSong(t, 800, volume)), () => undefined);
    return () => {
      on = false;
      stopSong();
    };
  }, [song, volume]);
  return track && <a href={track.link} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center text-sm text-ink/75">🎵 {track.title} · {track.artist} · Apple Music ↗</a>;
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
      <div className="flex items-center gap-4">
        <span className="bomb size-24 shrink-0" style={{ "--heat": 0, animationDuration: "1.6s" } as CSSProperties}><Mech /></span>
        <div>
          <h2 className="nerf-title font-arena text-4xl leading-none">Nerf This!</h2>
          <p className="mt-2 font-bold text-ink/85">Starring D.Va · <span lang="ko">송하나</span></p>
        </div>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-ink/85">
        <li>Online, 2 to {MAX_SEATS} players. One of you hosts, the rest join with the code or the link.</li>
        <li>D.Va's mech is about to self-destruct. Name an answer to boost it over to the next player before it blows up on you. The countdown is a different length every time.</li>
        <li>When the mech blows up, the next player gets the same prompt. A new one comes when it's back at someone who lost a life on it, when two of you have, or after about 20 right answers (with no wrong guess at all it just keeps going). Wrong guesses only cost time. You get a few seconds to read it before it starts.</li>
        <li>Rarer answers fill your bar. A full bar is an extra life.</li>
        <li>No repeats on the same question. Last one alive wins.</li>
      </ul>
      <div className="space-y-3">
        <label htmlFor="name" className="block font-black">Your name</label>
        <input id="name" value={name} maxLength={16} autoComplete="off" placeholder="Your stage name" onChange={(e) => setName(e.target.value)} className={`${INPUT} w-full`} />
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
  heard.current = (e) => e.kind === "pop" && (play("boom"), cheer(1));
  const [song] = useState(() => (room.phase === "over" ? WIN_SONG : LOBBY_SONGS[Math.floor(Math.random() * LOBBY_SONGS.length)]));
  const n = here(room).length, none = !packPool(room.off).length, over = room.phase === "over";
  const copy = () => navigator.clipboard.writeText(location.href).then(() => setCopied(true), () => undefined);
  return (
    <>
      {over && <Results s={s} room={room} />}
      <Song song={song} volume={over ? 0.35 : 0.15} />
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
          <button className={`${BTN_PRIMARY} w-full text-lg`} disabled={n < 2 || none || s.loading} onClick={() => s.start()}>
            {s.loading ? "Loading into Lijiang…" : n < 2 ? "Waiting for somebody to join…" : none ? "Turn on a category" : over ? "Encore! Play again" : "Start the show"}
          </button>
        ) : (
          <p role="status" className="text-center font-bold text-ink/80">Waiting for {hostName(room)} to {over ? "start the encore" : "start the show"}…</p>
        )}
        {s.failed && <p className="text-center text-sm text-ink/80">Couldn't load the answers. Check your connection and try again.</p>}
        {s.hosting && !over && <p className="text-sm text-ink/60">Keep this page open: if you leave, someone else takes over as host.</p>}
      </div>
      <Packs off={room.off} save={s.hosting ? (off) => s.packs(off) : undefined} title="Categories" note={s.hosting ? "" : `picked by ${hostName(room)} · `} open />
      <button className={BTN_GHOST} onClick={onExit}>← Leave</button>
    </>
  );
}

function Results({ s, room }: { s: Session; room: Room }) {
  const ranked = room.seats.filter((x) => x.place).sort((a, b) => a.place - b.place), won = ranked[0];
  const [, loaded] = useState(false);
  useEffect(() => void loadAnswers(room.asked.flatMap((id) => promptById(id) ?? [])).then(() => loaded(true), () => loaded(true)), [room.asked.length]); // came in halfway: not every question's answers are here
  return (
    <div className="space-y-5 text-center">
      <Celebrate bursts={7} />
      <p className="font-arena text-2xl text-gold"><span lang="ko">1위!</span> NO. 1 ON THE CHARTS</p>
      <h2 className="text-4xl font-black">👑 {won?.id === s.me.id ? "You win!" : `${won?.name ?? "Nobody"} wins!`}</h2>
      <ol className={`${CARD} space-y-1 text-left`} aria-label="Final standings">
        {ranked.map((x) => (
          <li key={x.id} className="flex justify-between gap-3 rounded-xl bg-white/5 px-3 py-2">
            <span className="min-w-0 truncate">{x.place}. {x.face} <b>{x.name}</b> <span className="text-sm text-ink/65">{x.place === 1 ? "center" : x.place === ranked.length ? "still a trainee" : x.place === 2 ? "lead vocal" : "backup dancer"}</span></span>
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
            return p && hasAnswers(p) && (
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

/** Every question has its own colour, so a new one never looks like the last. */
const COLORS = ["#ff8fc7", "#6fe4ff", "#fff07a", "#cdb0ff", "#8ef5c4", "#ffb38a"];

function Match({ s, room, heard }: { s: Session; room: Room; heard: Heard }) {
  const [text, setText] = useState("");
  const [armed, setArmed] = useState(false); // Enter while reading: it's thrown the moment the fuse is lit
  const [tip, setTip] = useState(""); // why it's still in my box: the spelling was fixed, or a last name isn't enough
  const box = useRef<HTMLInputElement>(null), back = useRef<Ev>(undefined);
  const me = s.seat!, holder = room.seats.find((x) => x.id === room.holder);
  const round = room.phase === "round", reading = room.phase === "read", mine = room.holder === me.id, myTurn = round && mine;
  const write = (t: string) => {
    setText(t);
    setArmed(false);
    s.type(t);
  };
  heard.current = (e, r) => {
    const own = e.who === me.id;
    if (e.kind === "cleared" || e.kind === "fresh" || (e.kind === "pop" && !stays(r, e.q))) write(""); // what was typed for the old question goes too
    if (e.kind === "cleared" || e.kind === "fresh" || e.kind === "pop") setTip("");
    if (own && e.kind === "ask") setText((t) => t || (e.text ?? "")), (back.current = e); // the host had to look at it, because my answers weren't in yet: back in the box, unless they've typed on
    if (e.kind === "pass") playSound({ tier: e.tier, points: e.points, input: e.text } as Outcome);
    if (own && (e.kind === "miss" || e.kind === "repeat")) play("whiff");
    if (e.kind === "heart") play("ding", false);
    if (e.kind === "pop") {
      play("boom");
      cheer(0.6);
      if (own) navigator.vibrate?.([200, 80, 300]);
    }
  };
  useLayoutEffect(() => {
    const e = back.current;
    if (!e || !text) return; // not in the box yet
    back.current = undefined;
    if (text === e.text) pick(box.current, e.loose ?? 0);
  });
  /** Ready to go? If not, it's back in the box with the spelling fixed, or it needs a first name: nothing is sent, and the mech stays. */
  const aim = () => {
    const a = s.aim(text);
    if (a.send !== undefined) return a;
    flushSync(() => (write(a.box), setTip(a.tip)));
    play("key");
    pick(box.current, a.loose);
  };
  // The box empties at once, not when the verdict is back: whatever they type meanwhile is theirs to keep.
  const fire = () => {
    const a = aim();
    if (!a) return;
    setText("");
    setTip("");
    setArmed(false);
    s.act({ do: "answer", text: a.send, turn: room.turn, ...(a.raw && { raw: true }) });
    s.type("");
  };
  useEffect(() => {
    warmVoice();
    if (room.phase === "countdown") say({ lines: ["gameon"], big: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!myTurn) return;
    if (Math.random() < 0.5) say({ lines: ["activating"] });
    if (armed && text.trim()) fire();
    else s.type(text); // typed ahead: now everyone sees it
    setArmed(false);
    navigator.vibrate?.(80);
    box.current?.focus({ preventScroll: true });
    play("tick");
    const t = setInterval(() => play("tick"), 1000);
    return () => clearInterval(t);
  }, [myTurn, room.turn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (reading) play("start");
  }, [reading, room.q?.n]);
  const shoot = (e: FormEvent) => {
    e.preventDefault();
    if (!mine || !text.trim()) return;
    if (myTurn) fire();
    else if (reading && aim()) setTip(""), setArmed(true);
  };

  // What just happened, read off the room's own log, so everyone sees the same thing.
  const last = room.events.findLast((e) => ["pass", "miss", "repeat", "ask"].includes(e.kind) && e.q === room.q?.id);
  const end = room.events.findLast((e) => e.kind === "pop" || e.kind === "out" || e.kind === "cleared" || e.kind === "fresh");
  const name = (id = "") => (id === me.id ? "You" : (room.seats.find((x) => x.id === id)?.name ?? "Somebody"));
  const said = last?.kind === "repeat" ? room.said.find((x) => x.text === last.text) : undefined;
  const nope = last?.who === me.id && last.kind !== "pass"; // why my answer didn't count: impossible to miss
  const scoop = last && {
    pass: `${name(last.who)}: ${last.matched ?? last.text}. ${last.message ?? ""}`,
    miss: `“${last.text}”? ${last.who === me.id ? `${last.message ?? "Nope."} Keep guessing!` : `Nope, ${name(last.who)}.`}`,
    repeat: `🔁 ALREADY SAID: “${last.text}”${said ? `, by ${said.who === me.id ? "you" : name(said.who)}` : ""}.${last.who === me.id ? " Keep guessing!" : ""}`,
    ask: `${name(last.who)}: “${last.text}”? ${last.message ?? ""}`,
  }[last.kind as "pass" | "miss" | "repeat" | "ask"];
  const sending = s.sending;
  const swap = room.phase === "swap", boom = swap && (end?.kind === "pop" || end?.kind === "out");
  const same = boom && !!end && stays(room, end.q);
  const color = COLORS[((room.q?.n ?? 1) - 1) % COLORS.length];

  return (
    <div className={`space-y-3 short:space-y-2 ${boom ? "shake-big" : ""}`} style={{ "--q": color } as CSSProperties}>
      <Overlay>
        {myTurn && <div aria-hidden className="danger-vignette" />}
        {boom && <div key={`b${room.turn}`} aria-hidden className="boom-flash" />}
        {(boom || reading) && <div key={room.phase + room.turn} aria-hidden className="goal-call" data-tier={boom ? "" : "one-in-a-krillion"}><div><Fit room="calc(100vw - 2.5rem)">{boom ? "NERF THIS!" : "NEW PROMPT!"}</Fit></div></div>}
      </Overlay>

      {!swap && (
        <p key={room.turn + room.phase} role="status" className={`holder animate-pop flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-center font-arena text-lg short:min-h-9 short:text-base ${mine ? "holder-me bg-[#c2185b] text-white" : "bg-[#1a2233] text-ink ring-1 ring-white/20"}`}>
          <Mech className="size-8 shrink-0" />
          <span className="min-w-0 truncate">{mine ? (round ? "You have the bomb!" : "You're up first!") : `${holder?.name ?? "Somebody"} ${round ? "has the bomb" : "is up first"}`}</span>
          {mine ? <Mech className="size-8 shrink-0" /> : <span aria-hidden>{holder?.face}</span>}
        </p>
      )}

      {room.phase === "countdown" ? (
        <Countdown s={s} at={room.startsAt} />
      ) : swap ? (
        <div key={room.turn} className="animate-pop rounded-3xl bg-black/70 px-5 py-6 text-center ring-2 ring-white/25" role="status">
          <p className="font-arena text-3xl">{end?.kind === "cleared" ? "✅ CLEARED! 통과!" : end?.kind === "fresh" ? "🔄 FRESH PROMPT" : end?.kind === "out" ? "💀 GG! 탈락!" : "💥 AIGO! 아이고!"}</p>
          <p className="mt-2 text-xl font-bold">{end?.kind === "cleared" ? end.message ?? "Enough answers for that one." : end?.kind === "fresh" ? `${name(end.who)} already lost a life on that one.` : `${name(end?.who)} ${end?.kind === "out" ? (end.who === me.id ? "are out." : "is out.") : end?.who === me.id ? "lose a life." : "loses a life."}`}</p>
          {same ? <p className="mt-3 text-2xl leading-tight font-black">{room.q?.prompt}</p> : end && <p className="mt-3 text-sm text-ink/65"><s>{promptById(end.q)?.prompt}</s></p>}
          <p className="mt-1 animate-pulse font-black text-yellow-200">{same ? `Same prompt! ${mine ? "You're" : `${holder?.name ?? "Somebody"} is`} up next…` : "New prompt coming up…"}</p>
        </div>
      ) : room.q && (
        <div key={room.q.n} className={`q-card rounded-3xl bg-black/65 ${reading ? "q-new" : ""}`}>
          <div className="q-bar rounded-t-[1.35rem] flex items-center justify-between gap-2 px-4 py-1.5 font-black text-black">
            <span>{reading ? `NEW PROMPT · #${room.q.n} · 새 문제` : `PROMPT #${room.q.n}`}</span>
            {reading ? <ReadTime s={s} at={room.startsAt} /> : <span className="text-sm tabular-nums">{room.q.got >= room.q.need ? `🔥 ${room.q.got} answers and going` : `${room.q.got}/${room.q.need} answers`}</span>}
          </div>
          {reading && <div aria-hidden className="q-drain h-1.5" style={{ animationDuration: `${room.rules.read}s` }} />}
          <div className="jumbo rounded-b-[1.35rem] px-5 py-4 short:py-2">
            <Chip category={room.q.category} />
            <h2 className={`jumbo-text mt-2 leading-tight font-black text-balance ${reading ? "text-3xl sm:text-5xl short:text-2xl" : "text-2xl sm:text-4xl short:text-xl"}`}>{room.q.prompt}</h2>
            {room.q.hint && <p className="mt-1 text-sm text-ink/65">{room.q.hint}</p>}
          </div>
        </div>
      )}

      {me.alive ? (
        <form onSubmit={shoot} className="flex gap-2">
          <label htmlFor="answer" className="sr-only">Your answer</label>
          <input
            ref={box}
            id="answer"
            autoFocus
            value={text}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => e.repeat && e.key === "Enter" && e.preventDefault()} // a held Enter is one Enter
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={60}
            placeholder={myTurn ? "You've got the bomb!" : reading ? "Read it first…" : "Type ahead…"}
            className={`${INPUT} flex-1 text-xl short:py-2 ${myTurn ? "ring-2 ring-sens" : ""}`}
          />
          <button className={BTN_PRIMARY} disabled={!mine || !(round || reading) || !text.trim()}>{armed ? "Ready!" : "Boost!"}</button>
        </form>
      ) : (
        <p className="text-center font-bold text-ink/70">{me.playing ? "You're out. Enjoy the show." : "You're watching. You're in the next match."}</p>
      )}
      <p aria-live="polite" className="min-h-5 text-sm text-ink/75">
        {tip && mine && !sending ? <span key={tip} className="block animate-pop rounded-2xl bg-yellow-200 px-4 py-2 text-lg leading-snug font-black text-black">{tip}</span> : round && (sending ? <span className="font-bold">⏳ “{sending}”…</span> : last?.kind === "pass" && last.who === me.id ? <span key={last.seq} className="block animate-pop rounded-2xl bg-green-300 px-4 py-2 text-lg leading-snug font-black text-black">✅ {last.matched ?? last.text}! +{last.points} {last.message}</span> : nope ? <span key={last.seq} className="block animate-pop rounded-2xl bg-yellow-200 px-4 py-2 text-lg leading-snug font-black text-black">{scoop}</span> : scoop ?? (myTurn ? "화이팅! Go go go!" : ""))}
        {reading && !tip && "It hasn't started yet. Read, and type your answer."}
      </p>

      <Arena s={s} room={room} mine={text} boom={boom ? end?.who : undefined} pass={round && last?.kind === "pass" ? last : undefined} />
      {round && room.said.length > 0 && <Said said={room.said} again={said} />}
    </div>
  );
}

// What the clock moves redraws itself, not the whole match: on an older phone that was most of the lag while typing.
/** Whole seconds left until then, by the host's clock. */
function useSecs(s: Session, at: number) {
  const left = () => Math.max(1, Math.ceil((at - s.now) / 1000));
  const [secs, setSecs] = useState(left);
  useEffect(() => {
    setSecs(left());
    const t = setInterval(() => setSecs(left()), 100);
    return () => clearInterval(t);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return secs;
}
function Countdown({ s, at }: { s: Session; at: number }) {
  const secs = useSecs(s, at);
  return (
    <div className="jumbo rounded-3xl bg-black/55 py-8 text-center ring-1 ring-white/15">
      <p key={secs} className="animate-pop font-arena text-7xl tabular-nums">{secs}</p>
      <p className="mt-2 text-xl font-black text-gold"><span lang="ko">{secs > 1 ? "준비…" : "시작!"}</span> {secs > 1 ? "Get ready" : "Showtime"}</p>
    </div>
  );
}
function ReadTime({ s, at }: { s: Session; at: number }) {
  const secs = useSecs(s, at);
  return <span className="font-arena text-xl tabular-nums" role="timer" aria-label={`${secs} seconds to read`}>{secs}</span>;
}
const Said = memo(function Said({ said, again }: { said: Room["said"]; again?: Room["said"][number] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Already said">
      {said.map((x) => (
        <li key={x.k} className={`flex items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-sm ${x === again ? "animate-pop bg-yellow-200/25 ring-2 ring-yellow-200" : "bg-white/8 ring-1 ring-white/10"}`}><b>{x.text}</b> <TierBadge tier={x.tier} /></li>
      ))}
    </ul>
  );
});

/** The cord round the table, burning down, and the mech getting hotter and faster with it. */
function Cord({ s, room, mech }: { s: Session; room: Room; mech: RefObject<HTMLSpanElement | null> }) {
  const cord = useRef<HTMLCanvasElement>(null), round = room.phase === "round";
  useEffect(() => {
    let hot = -1;
    const draw = () => {
      const left = round && room.ends ? Math.min(1, Math.max(0, room.ends - s.now) / 30_000) : 1; // 30 s: the longest fuse
      const heat = Math.round((1 - left) * 20) / 20, c = cord.current, m = mech.current;
      if (m && heat !== hot) {
        hot = heat;
        m.style.setProperty("--heat", `${heat}`);
        m.getAnimations()[0]?.updatePlaybackRate(1 / (1 - heat * 0.75)); // faster by playback rate: changing the duration mid-swing made it jump
      }
      if (!c) return;
      const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth * dpr, h = c.clientHeight * dpr, k = Math.min(1, left * 1.6), g = c.getContext("2d");
      if (!g) return;
      if (c.width !== Math.round(w) || c.height !== Math.round(h)) Object.assign(c, { width: Math.round(w), height: Math.round(h) });
      g.clearRect(0, 0, w, h);
      g.beginPath();
      g.ellipse(w / 2, h / 2, Math.max(0, w / 2 - 2 * dpr), Math.max(0, h / 2 - 2 * dpr), 0, -Math.PI / 2, -Math.PI / 2 + left * 2 * Math.PI);
      g.lineWidth = 4 * dpr;
      g.strokeStyle = `rgb(${[[255, 95], [59, 227], [59, 255]].map(([a, b]) => Math.round(a + (b - a) * k)).join()})`;
      g.stroke();
    };
    draw();
    const t = setInterval(draw, 200);
    return () => clearInterval(t);
  }, [round, room.ends, room.turn, s, mech]);
  return round && <canvas ref={cord} aria-hidden className="arena-fuse" />;
}

/** Everyone in a circle, you at the bottom, and the mech flying from one to the next. */
function Arena({ s, room, mine, boom, pass }: { s: Session; room: Room; mine: string; boom?: string; pass?: Ev }) {
  const seats = room.seats.filter((x) => x.playing), n = seats.length, small = n > 6;
  const own = Math.max(0, seats.findIndex((x) => x.id === s.me.id));
  const at = (i: number) => {
    const a = Math.PI / 2 + ((i - own) / n) * 2 * Math.PI;
    return { left: `${50 + 39 * Math.cos(a)}%`, top: `${48 + 34 * Math.sin(a)}%` };
  };
  const round = room.phase === "round", h = seats.findIndex((x) => x.id === room.holder), who = seats[h];
  const mech = useRef<HTMLSpanElement>(null);
  const typing = round && who ? (who.id === s.me.id ? mine : s.typing[who.id]) : "";
  return (
    <div className={`arena relative mx-auto w-full max-w-lg ${small ? "h-[28rem]" : n > 4 ? "h-96" : "h-80"}`}>
      <div aria-hidden className="arena-ring" />
      <Cord s={s} room={room} mech={mech} />
      <div className="absolute top-[48%] left-1/2 grid w-[46%] -translate-x-1/2 -translate-y-1/2 place-items-center text-center">
        {typing ? (
          <p className="max-w-full text-xl font-black break-words">{typing}▏</p>
        ) : pass ? (
          <div key={pass.seq} className="animate-pop">
            <p className="text-lg leading-tight font-black break-words">{pass.matched ?? pass.text}</p>
            <TierBadge tier={pass.tier!} />
            <p className="font-arena text-lg text-yellow-200">{pass.points! >= 60 && <span lang="ko">대박! </span>}+{pass.points}</p>
          </div>
        ) : null}
      </div>
      <ul aria-label="Players">
        {seats.map((x, i) => (
          <Player key={x.id} name={x.id === s.me.id ? "You" : x.name} face={x.face} alive={x.alive} lives={x.lives} meter={x.meter} hot={i === h && !boom} boom={x.id === boom} small={small} need={room.rules.heart} {...at(i)}
            note={room.now - x.seen > 6000 ? "gone quiet…" : x.last && x.alive ? `${TIERS[x.last.tier].icon} ${x.last.text}` : ""} />
        ))}
      </ul>
      {h >= 0 && !boom && (
        <div className="bomb-path" style={{ ...at(h), translate: `${parseFloat(at(h).left) > 52 ? -105 : 5}% -100%` }} role="img" aria-label={`${who.name} has the bomb`}>
          <span key={room.turn} className="bomb-throw">
            <span ref={mech} className="bomb"><Mech /></span>
          </span>
        </div>
      )}
    </div>
  );
}

/** Only plain values: the host's seats change in place, so a seat itself always looks the same to memo. */
const Player = memo(function Player({ name, face, alive, lives, meter, note, hot, boom, small, need, left, top }: { name: string; face: string; alive: boolean; lives: number; meter: number; note: string; hot: boolean; boom: boolean; small: boolean; need: number; left: string; top: string }) {
  return (
    <li className={`seat ${hot ? "seat-hot" : ""} ${boom ? "seat-boom" : ""} ${alive || boom ? "" : "opacity-60 grayscale"} ${small ? "w-19" : "w-24"}`} style={{ left, top }} data-bomb={hot || undefined}>
      {/* the gold ring around the face fills up towards an extra life */}
      <span className={`seat-face ${small ? "size-11 text-2xl" : "size-16 text-4xl"}`} style={{ "--meter": `${(100 * meter) / need}%` } as CSSProperties} role="img" aria-label={`${meter} of ${need} points to an extra life`}>
        <span aria-hidden>{boom ? "💥" : alive ? face : "💀"}</span>
      </span>
      <b className={`mt-1 max-w-full truncate rounded-full ${small ? "px-1 text-xs" : "px-2 text-sm"} ${hot ? "bg-[#c2185b] text-white" : "bg-[#0c1220]/90"}`}>{name}</b>
      <span className="text-xs" aria-label={alive ? `${lives} lives` : "out"}>{alive ? (lives > 3 || small ? `💖×${lives}` : "💖".repeat(lives)) : "out"}</span>
      {!small && <span className="h-4 max-w-full truncate text-xs text-ink/75">{note}</span>}
    </li>
  );
});

const Chat = memo(function Chat({ s, chat }: { s: Session; chat: Room["chat"] }) {
  const [text, setText] = useState("");
  const [read, setRead] = useState(0);
  const [open, setOpen] = useState(false);
  const log = useRef<HTMLUListElement>(null);
  const top = chat.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (open) setRead(top);
    log.current?.scrollTo({ top: 1e6 });
  }, [top, open]);
  return (
    <details className={CARD} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="-my-2 cursor-pointer py-2.5 font-black">💬 Stream chat {top > read && !open && <span className="ml-1 rounded-full bg-[#b3122b] px-2 py-0.5 text-xs">{top - read} new</span>}</summary>
      <ul ref={log} className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm" aria-live="polite">
        {chat.map((c) => <li key={c.seq} className="break-words"><b>{c.name}:</b> {c.text}</li>)}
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
});
