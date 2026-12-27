import { createRequire } from "node:module"; import { serve } from "./server.mjs"; import { resolve } from "node:path"; import { readdirSync } from "node:fs";
const [engine, dir] = process.argv.slice(2); const s = await serve(4600); s.root = resolve(dir);
const clip = readdirSync(resolve(dir, "assets")).find((f) => f.endsWith(".m4a"));
const prefs = { "media.peerconnection.ice.loopback": true, "media.peerconnection.ice.obfuscate_host_addresses": false };
for (const [name, firefoxUserPrefs] of [["qa prefs", prefs], ["no processes", { ...prefs, "network.process.enabled": false, "media.peerconnection.mtransport_process": false }], ["no proxy", { ...prefs, "network.proxy.type": 0, "media.peerconnection.ice.proxy_only": false, "media.peerconnection.ice.proxy_only_if_behind_proxy": false }]]) {
  const browser = await createRequire(import.meta.url)("playwright")[engine].launch({ firefoxUserPrefs });
  const page = await (await browser.newContext()).newPage(), q = await (await browser.newContext()).newPage();
  for (const x of [page, q]) await x.goto("http://localhost:4600/");
  await page.mouse.click(5, 5);
  console.log(`${engine} ${browser.version()} ${name} audio:`, await page.evaluate(async (u) => {
    const c = new AudioContext(), t0 = c.currentTime; await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 2000))]);
    const d = await fetch(u).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => `decoded ${b.duration.toFixed(2)} s`, (e) => `can't decode: ${e.message}`);
    await new Promise((r) => setTimeout(r, 500));
    return `${d}; m4a "${new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"')}"; state ${c.state}, clock ${t0} → ${c.currentTime}`;
  }, `/assets/${clip}`));
  const offer = await page.evaluate(async () => {
    const pc = window.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }), ch = window.ch = pc.createDataChannel("x"), t = performance.now();
    window.log = []; for (const e of ["iceconnectionstatechange", "connectionstatechange", "icegatheringstatechange", "icecandidateerror"]) pc.addEventListener(e, (x) => log.push(`${Math.round(performance.now() - t)} ${e.replace("statechange", "")} ${pc.iceConnectionState}/${pc.connectionState}/${pc.iceGatheringState} ${x.errorText ?? ""}`));
    const done = new Promise((r) => { pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && r()); setTimeout(r, 2500); });
    await pc.setLocalDescription(); await done; return pc.localDescription.toJSON();
  });
  const answer = await q.evaluate(async (o) => {
    const pc = window.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    window.got = ""; pc.ondatachannel = (e) => { window.ch = e.channel; got = e.channel.readyState; };
    await pc.setRemoteDescription(o); const done = new Promise((r) => { pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && r()); setTimeout(r, 2500); });
    await pc.setLocalDescription(); await done; return pc.localDescription.toJSON();
  }, offer);
  await page.evaluate((a) => pc.setRemoteDescription(a), answer);
  await page.waitForTimeout(12000);
  const cand = (d) => (d.sdp.match(/a=candidate.*/g) ?? []).map((x) => x.split(" ").slice(2, 8).join(" ")).join(" | ").replace(/\d+\.\d+\.\d+\.\d+/g, (ip) => (/^(10|127|172|192)\./.test(ip) ? ip : "public"));
  console.log(`${engine} ${name} rtc: offer [${cand(offer)}] answer [${cand(answer)}]; ${await page.evaluate(() => `channel ${ch.readyState}, ${pc.iceConnectionState}/${pc.connectionState}; ${log.join(", ")}`)}; other side ${await q.evaluate(() => `${pc.iceConnectionState}/${pc.connectionState} ${got}`)}`);
  await browser.close();
}
process.exit(0);
