// How the browsers in one lobby talk to each other, without a server of our own.
// Everything goes through two free public MQTT relays at once (plain WebSockets, so it works on any network, and one may be
// down), scrambled with a key made from the room code. On top of that each player tries a direct WebRTC link to the host:
// same messages, just faster. Doubles are dropped by id, so neither path has to know about the other.
const RELAYS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

export type Msg = { t: string; from: string; [k: string]: unknown };
type Bytes = Uint8Array<ArrayBuffer>;
const enc = new TextEncoder(), dec = new TextDecoder();
export const randomId = (n = 10) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => (b % 36).toString(36)).join("");

// ── just enough MQTT 3.1.1: connect, subscribe to one topic, publish at QoS 0, ping ──
const str = (s: string) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head: number, body: number[] | Bytes): Bytes {
  const size: number[] = [];
  let n = body.length;
  do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  const out = new Uint8Array(1 + size.length + body.length);
  out.set([head, ...size]);
  out.set(body, 1 + size.length);
  return out;
}
/** Take whole packets off the front of `buf`; returns what's left (half a packet). */
export function packets(buf: Bytes, each: (type: number, body: Bytes) => void): Bytes {
  for (;;) {
    let i = 1, n = 0, shift = 0, b: number;
    do {
      if (i >= buf.length) return buf;
      b = buf[i++];
      n += (b & 127) << shift;
      shift += 7;
    } while (b & 128 && shift < 28);
    if (buf.length < i + n) return buf;
    each(buf[0] >> 4, buf.slice(i, i + n));
    buf = buf.slice(i + n);
  }
}

function relay(url: string, topic: string, onData: (b: Bytes) => void) {
  let ws: WebSocket | undefined, up = false, upAt = 0, heard = 0, tries = 0, closed = false, retry = 0;
  const drop = () => {
    if (ws) { ws.onopen = ws.onmessage = ws.onclose = null; ws.close(); }
    ws = undefined;
    up = false;
    clearTimeout(retry);
    if (!closed) retry = window.setTimeout(open, Math.min(8000, 500 * 2 ** tries++));
  };
  const open = () => {
    let buf: Bytes = new Uint8Array();
    heard = Date.now();
    try { ws = new WebSocket(url, "mqtt"); } catch { return drop(); }
    const w = ws;
    w.binaryType = "arraybuffer";
    w.onclose = drop;
    w.onopen = () => w.send(packet(0x10, [...str("MQTT"), 4, 2, 0, 60, ...str(`lij${randomId(16)}`)]));
    w.onmessage = (e) => {
      heard = Date.now();
      const more = new Uint8Array(e.data as ArrayBuffer), all = new Uint8Array(buf.length + more.length);
      all.set(buf);
      all.set(more, buf.length);
      buf = packets(all, (type, body) => {
        if (type === 2) w.send(packet(0x82, [0, 1, ...str(topic), 0]));
        if (type === 9) { up = true; upAt = Date.now(); tries = 0; }
        if (type === 3) onData(body.slice(2 + body[0] * 256 + body[1]));
      });
    };
  };
  // A phone that was asleep comes back with a dead socket that never says so: ping, and start over after 12 s of silence.
  const beat = window.setInterval(() => {
    if (ws && Date.now() - heard > 12_000) drop();
    else if (up) ws?.send(packet(0xc0, []));
  }, 4000);
  open();
  return {
    send: (b: Bytes) => { if (up && ws?.readyState === 1) ws.send(packet(0x30, new Uint8Array([...str(topic), ...b]))); },
    /** How long this relay has been working (0: it isn't). */
    since: () => (up && Date.now() - heard < 5000 ? Date.now() - upAt : 0),
    close: () => { closed = true; clearInterval(beat); drop(); },
  };
}

export interface Net {
  send: (m: Omit<Msg, "from">) => void;
  /** Milliseconds that at least one relay has been up. */
  upFor: () => number;
  /** Try for a direct link to this player (the host). */
  dial: (peer: string) => void;
  direct: (peer: string) => boolean;
  close: () => void;
}

export async function connect(code: string, me: string, onMsg: (m: Msg) => void): Promise<Net> {
  const hash = (s: string) => crypto.subtle.digest("SHA-256", enc.encode(s));
  const secret = await crypto.subtle.importKey("raw", await hash(`lijillion key ${code}`), "AES-GCM", false, ["encrypt", "decrypt"]);
  const topic = "lijillion/" + [...new Uint8Array(await hash(`lijillion room ${code}`))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  const links = new Map<string, { pc: RTCPeerConnection; ch?: RTCDataChannel }>();
  const seen = new Set<string>(), sealed = new Set<string>();
  const once = (set: Set<string>, x: string) => {
    if (set.has(x)) return false;
    set.add(x);
    if (set.size > 600) for (const y of [...set].slice(0, 300)) set.delete(y);
    return true;
  };

  const take = (json: string) => {
    let m: Msg & { id: string; to?: string; sdp?: RTCSessionDescriptionInit };
    try { m = JSON.parse(json); } catch { return; }
    if (typeof m?.id !== "string" || typeof m.from !== "string" || m.from === me || (m.to && m.to !== me) || !once(seen, m.id)) return;
    if (m.t === "rtc") void shake(m.from, m.sdp).catch(() => undefined);
    else onMsg(m);
  };
  const relays = RELAYS.map((url) => relay(url, topic, (b) => {
    if (!once(sealed, b.slice(0, 12).join())) return; // the other relay's copy, or my own coming back: not worth unscrambling
    crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, secret, b.slice(12)).then((d) => take(dec.decode(d)), () => undefined); // not ours: someone else's junk
  }));
  const isOpen = (peer: string) => { const l = links.get(peer); return l?.ch?.readyState === "open" && l.pc.connectionState === "connected"; };
  const send = (m: Omit<Msg, "from">) => {
    const json = JSON.stringify({ ...m, from: me, id: randomId() });
    for (const [peer, l] of links) if (isOpen(peer)) try { l.ch!.send(json); } catch { /* the relay has it too */ }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    void crypto.subtle.encrypt({ name: "AES-GCM", iv }, secret, enc.encode(json)).then((c) => {
      const b = new Uint8Array(12 + c.byteLength);
      b.set(iv);
      b.set(new Uint8Array(c), 12);
      once(sealed, iv.join());
      for (const r of relays) r.send(b);
    });
  };

  // ── direct links ── one offer, one answer, each sent once all its network addresses are in it.
  const hang = (peer: string) => { links.get(peer)?.pc.close(); links.delete(peer); };
  const wire = (l: { ch?: RTCDataChannel }, ch: RTCDataChannel) => { l.ch = ch; ch.onmessage = (e) => take(String(e.data)); };
  const gathered = (pc: RTCPeerConnection) => new Promise<void>((done) => {
    pc.onicegatheringstatechange = () => pc.iceGatheringState === "complete" && done();
    setTimeout(done, 2500);
  });
  const line = (peer: string) => {
    hang(peer);
    const l: { pc: RTCPeerConnection; ch?: RTCDataChannel } = { pc: new RTCPeerConnection({ iceServers: STUN }) };
    links.set(peer, l);
    return l;
  };
  async function shake(peer: string, sdp?: RTCSessionDescriptionInit) {
    if (sdp?.type === "answer") return links.get(peer)?.pc.setRemoteDescription(sdp);
    if (sdp?.type !== "offer") return;
    const l = line(peer);
    l.pc.ondatachannel = (e) => wire(l, e.channel);
    await l.pc.setRemoteDescription(sdp);
    const all = gathered(l.pc);
    await l.pc.setLocalDescription();
    await all;
    send({ t: "rtc", to: peer, sdp: l.pc.localDescription!.toJSON() });
  }
  return {
    send,
    upFor: () => Math.max(...relays.map((r) => r.since())),
    direct: isOpen,
    dial: (peer) => void (async () => {
      const l = line(peer);
      wire(l, l.pc.createDataChannel("lijillion"));
      const all = gathered(l.pc);
      await l.pc.setLocalDescription();
      await all;
      send({ t: "rtc", to: peer, sdp: l.pc.localDescription!.toJSON() });
    })().catch(() => undefined), // no WebRTC here: the relay does it all
    close: () => { relays.forEach((r) => r.close()); [...links.keys()].forEach(hang); },
  };
}
