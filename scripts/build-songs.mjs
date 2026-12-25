// Looks up each song's 30-second Apple preview and writes songs.json for the game.
import fs from "node:fs";
import vm from "node:vm";
const html = fs.readFileSync("index.html", "utf8");
const m = html.match(/const SONGS=(\[[\s\S]*?\n\]);/);
const SONGS = vm.runInNewContext(m[1]);
const norm = s => (s || "").toLowerCase().replace(/[\s'’"“”.,!?·・()（）\[\]\-–—&]/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
function pick(song, results) {
  const titles = [song.t, song.tt].filter(Boolean).map(norm), keys = song.k.map(norm);
  const ok = results.filter(r => r.previewUrl && titles.some(x => norm(r.trackName).startsWith(x)));
  return ok.find(r => keys.some(k => norm(r.artistName).includes(k))) || null;
}
let old = {};
try { if (!process.env.FULL) old = JSON.parse(fs.readFileSync("songs.json", "utf8")); } catch {}
const out = {}, missing = [];
for (const song of SONGS) {
  if (old[song.t]) { out[song.t] = old[song.t]; console.log("keep", song.t); continue; }
  const artist = song.a.replace(/ft\..*|、.*|&.*/, "").trim();
  const terms = [song.t, song.tt].filter(Boolean).map(t => encodeURIComponent(artist + " " + t));
  const stores = song.l === "zh" ? ["tw", "hk", "cn", "us"] : song.l === "ko" ? ["kr", "us"] : ["us"];
  let found = null;
  for (const c of stores) for (const term of terms) {
    if (found) break;
    for (let attempt = 0; attempt < 3 && !found; attempt++) {
      try {
        const r = await fetch(`https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=15&country=${c}`);
        if (r.status === 403 || r.status === 429) { await sleep(20000); continue; }
        const d = await r.json();
        found = pick(song, d.results || []);
        break;
      } catch (e) { await sleep(2000); }
    }
    await sleep(3000);
  }
  if (found) out[song.t] = found.previewUrl; else missing.push(song.t);
  console.log(found ? "ok  " : "MISS", song.t);
}
fs.writeFileSync("songs.json", JSON.stringify(out, null, 1) + "\n");
console.log(`found ${Object.keys(out).length}, missing ${missing.length}: ${missing.join(", ")}`);
