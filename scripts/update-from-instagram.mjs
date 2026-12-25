// Pulls the newest @utcpike posts from the chapter's Behold feed, saves them for the
// "What's new" section, and reads officer announcements (graphic + caption) with
// Google's Gemini AI so the exec board and recruitment chairmen update on their own.
//
// Runs on GitHub Actions (see .github/workflows/instagram.yml). Needs:
//   BEHOLD_FEED_URL  repository variable  (the JSON feed link from behold.so)
//   GEMINI_API_KEY   repository secret    (free key from aistudio.google.com)
// Without the Gemini key it still saves posts and reads simple caption lines
// like "Recruitment Chairs: Brooks Gudger, Jackson Bourdon".

import fs from "node:fs/promises";
import path from "node:path";

const FEED_URL = (process.env.BEHOLD_FEED_URL || "").trim();
const GEMINI_KEY = (process.env.GEMINI_API_KEY || "").trim();
const MODELS = (process.env.GEMINI_MODEL || "gemini-flash-latest,gemini-3.7-flash,gemini-3.5-flash")
  .split(",").map(s => s.trim()).filter(Boolean);

const MAX_POSTS = 60;          // how many posts the site keeps
const MIN_CONFIDENCE = 0.75;   // how sure the AI must be before names change
const DATA = "data";
const MEDIA = "media";

const POSTS_FILE = path.join(DATA, "posts.json");
const OFFICERS_FILE = path.join(DATA, "officers.json");
const CHECKED_FILE = path.join(DATA, "checked.json");
const LOG_FILE = path.join(DATA, "ai-log.json");

async function readJSON(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return fallback; }
}
async function writeJSON(file, value) {
  await fs.writeFile(file, JSON.stringify(value, null, 2) + "\n");
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function bestImageUrl(post) {
  const s = post.sizes || {};
  return s.medium?.mediaUrl || s.large?.mediaUrl || s.small?.mediaUrl || post.thumbnailUrl || post.mediaUrl || "";
}
function aiImageUrls(post) {
  const pick = p => p.sizes?.large?.mediaUrl || p.sizes?.medium?.mediaUrl || p.mediaUrl || p.thumbnailUrl || "";
  const kids = Array.isArray(post.children) ? post.children : [];
  const urls = kids.length ? kids.map(pick) : [pick(post)];
  return urls.filter(Boolean).slice(0, 6);
}
function extFromUrl(url) {
  const m = url.split("?")[0].match(/\.(webp|jpe?g|png|gif|heic)$/i);
  return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
}
function mimeFromExt(ext) {
  return { webp: "image/webp", jpg: "image/jpeg", png: "image/png", gif: "image/gif", heic: "image/heic" }[ext] || "image/jpeg";
}
async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

// ---------- Reading officer announcements ----------

const POSITION_WORDS = /(president|vice|treasurer|secretary|recruit|rush|chair|social|risk|philanthrop|service|scholar|academic|alumni|house|sergeant|historian|chaplain|ifc|brotherhood|new member|membership|pledge|education|athletic|intramural|marketing|media|fundrais|events|executive|ritual|standards|external|internal)/i;

function cleanName(s) {
  return s.replace(/@\w[\w.]*/g, "").replace(/\(?\+?1?[\s.-]*\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}\)?/g, "")
    .replace(/[^\p{L}\p{M}' .-]/gu, " ").replace(/\s+/g, " ").trim();
}
function findPhone(s) {
  const m = s.match(/\(?(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : "";
}

// Fallback without AI: lines like "Recruitment Chairs: Brooks Gudger @brooksgudger, Jackson Bourdon"
function parseCaption(caption) {
  if (!caption) return [];
  const found = [];
  for (const raw of caption.split(/\n+/)) {
    const line = raw.replace(/[•▪︎*•]/g, " ").trim();
    const m = line.match(/^([A-Za-z][A-Za-z .&/'-]{2,48}?)\s*[:–—-]\s*(.+)$/);
    if (!m || !POSITION_WORDS.test(m[1])) continue;
    const position = m[1].trim();
    for (const part of m[2].split(/\s*(?:,|&|\band\b|\/)\s*/)) {
      const name = cleanName(part);
      if (name.split(" ").length < 2 || name.length > 60) continue;
      const handle = (part.match(/@([\w.]+)/) || [])[1] || "";
      found.push({ position, name, instagram: handle, phone: findPhone(part) });
    }
  }
  return found;
}

const PROMPT = `You are reading an Instagram post from @utcpike, the Pi Kappa Alpha (Delta Epsilon chapter) fraternity at the University of Tennessee at Chattanooga.

Decide whether this post announces chapter officers: a new executive board, new officers, or new chairmen (for example recruitment chairmen).

If it does, list every officer named in the image(s) or the caption, with their position and full name exactly as written. Include an officer's Instagram username only if it is clearly tied to that person (tagged next to their name in the caption or written on the graphic). Include a phone number only if one is written for that person.

Set "scope" to "full_board" if the post shows the whole executive board, or "partial" if it only announces some positions.

Set "term" to the years the board serves if the post says them (for example "2027-2028"), or "" if it does not.

Return only JSON in this exact shape:
{"is_officer_announcement": true or false, "scope": "full_board" or "partial", "term": "", "confidence": a number from 0 to 1, "officers": [{"position": "", "name": "", "instagram": "", "phone": ""}]}

Use empty strings for anything unknown. Never guess a name that is not visible. If the post is not an officer announcement, return {"is_officer_announcement": false, "scope": "partial", "term": "", "confidence": 1, "officers": []}.`;

async function askGemini(post) {
  if (!GEMINI_KEY) return null;
  const images = [];
  for (const url of aiImageUrls(post)) {
    try {
      const buf = await download(url);
      images.push({ inline_data: { mime_type: mimeFromExt(extFromUrl(url)), data: buf.toString("base64") } });
    } catch (e) { console.log("  could not load an image for the AI:", e.message); }
  }
  const caption = post.caption || "";
  const mentions = Array.isArray(post.mentions) ? post.mentions.join(", ") : "";
  const body = {
    contents: [{ parts: [
      { text: `${PROMPT}\n\nCaption:\n"""${caption}"""\n\nAccounts tagged in the caption: ${mentions || "none"}` },
      ...images
    ] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json" }
  };
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEY },
        body: JSON.stringify(body)
      });
      if (res.status === 429 || res.status >= 500) { await sleep(20000); continue; }
      if (res.status === 404 || res.status === 400) { console.log(`  model ${model} not available (${res.status}), trying the next one`); break; }
      if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = await res.json();
      const text = json.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      try {
        return { model, ...JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()) };
      } catch {
        console.log("  the AI did not return clean JSON:", text.slice(0, 200));
        return null;
      }
    }
  }
  return null;
}

function validOfficers(list) {
  if (!Array.isArray(list)) return [];
  return list.map(o => ({
    position: String(o.position || "").trim().replace(/\bchairs\b/i, "Chair").replace(/\bchairmen\b/i, "Chairman").replace(/\bdirectors\b/i, "Director").slice(0, 60),
    name: cleanName(String(o.name || "")).slice(0, 60),
    instagram: String(o.instagram || "").replace(/^@/, "").replace(/[^\w.]/g, "").slice(0, 30),
    phone: findPhone(String(o.phone || ""))
  })).filter(o => o.position && o.name.split(" ").length >= 2).slice(0, 40);
}

const normPos = p => p.toLowerCase().replace(/\bco-?/g, "").replace(/chair(man|men|woman|s|person)?/g, "chair").replace(/s\b/g, "").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
const RANK = ["vice", "president", "treasurer", "secretary", "recruit", "rush", "new member", "risk", "social", "philanthrop", "scholar", "house", "alumni"];
const rankOf = p => {
  const t = p.toLowerCase();
  if (t.includes("president") && !t.includes("vice")) return -1;
  const i = RANK.findIndex(w => t.includes(w));
  return i < 0 ? RANK.length : i;
};

// A full board where most of the names are new is the next year's board
function isNewBoard(current, found, scope) {
  if (scope !== "full_board") return false;
  const names = new Set((current.officers || []).map(o => o.name.toLowerCase()));
  const same = found.filter(o => names.has(o.name.toLowerCase())).length;
  return same < Math.ceil(found.length * 0.75);
}

function mergeOfficers(current, found, scope, newBoard) {
  const prevByName = new Map((current.officers || []).map(o => [o.name.toLowerCase(), o]));
  // Keep a person's handle or phone if they were already on the board and the post left it out.
  // Keep their headshot too, except on a new board: then the site shows names until new photos are added.
  const fresh = found.map(o => {
    const prev = prevByName.get(o.name.toLowerCase());
    return { position: o.position, name: o.name, photo: newBoard ? "" : (prev?.photo || ""), instagram: o.instagram || prev?.instagram || "", phone: o.phone || prev?.phone || "" };
  });
  let officers;
  if (scope === "full_board") {
    officers = fresh;
  } else {
    const replaced = new Set(fresh.map(o => normPos(o.position)));
    officers = (current.officers || []).filter(o => !replaced.has(normPos(o.position))).concat(fresh);
  }
  return officers.sort((a, b) => rankOf(a.position) - rankOf(b.position));
}

// The years a new board serves, like "2027-2028". Uses what the post says, or else the
// date it was posted: boards announced from July to December serve that year and the
// next; boards announced from January to June serve the year before and that year.
function termFor(aiTerm, timestamp) {
  const m = String(aiTerm || "").match(/(20\d\d)\s*[-–—\/]\s*(20)?(\d\d)\b/);
  if (m) return `${m[1]}-${m[2] ? m[2] + m[3] : m[1].slice(0, 2) + m[3]}`;
  const d = new Date(timestamp || Date.now());
  const y = d.getUTCFullYear();
  return d.getUTCMonth() >= 6 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

// ---------- Main ----------

async function main() {
  await fs.mkdir(DATA, { recursive: true });
  await fs.mkdir(MEDIA, { recursive: true });

  if (!FEED_URL) {
    console.log("BEHOLD_FEED_URL is not set yet, so there is nothing to update. Add it under Settings > Secrets and variables > Actions > Variables.");
    return;
  }

  const res = await fetch(FEED_URL);
  if (!res.ok) throw new Error(`Could not load the Behold feed (${res.status}).`);
  const feed = await res.json();
  const feedPosts = (Array.isArray(feed) ? feed : feed.posts || feed.media || []).filter(p => p && p.id);
  console.log(`Behold returned ${feedPosts.length} posts.`);

  const posts = await readJSON(POSTS_FILE, []);
  const officers = await readJSON(OFFICERS_FILE, { officers: [] });
  const checked = new Set(await readJSON(CHECKED_FILE, []));
  const log = await readJSON(LOG_FILE, []);
  const known = new Map(posts.map(p => [p.id, p]));

  // Oldest first, so the newest announcement is applied last and wins
  const ordered = [...feedPosts].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  let officersChanged = false;

  for (const post of ordered) {
    if (!known.has(post.id)) {
      const url = bestImageUrl(post);
      let image = "";
      if (url) {
        try {
          const ext = extFromUrl(url);
          image = `${MEDIA}/${post.id}.${ext}`;
          await fs.writeFile(image, await download(url));
        } catch (e) { console.log("  could not save image:", e.message); image = url; }
      }
      const record = {
        id: post.id,
        timestamp: post.timestamp,
        permalink: post.permalink || "",
        type: post.mediaType || "",
        caption: (post.prunedCaption || post.caption || "").slice(0, 900),
        image
      };
      known.set(post.id, record);
      console.log(`Saved new post ${post.id} from ${post.timestamp}.`);
    }

    if (checked.has(post.id)) continue;
    checked.add(post.id);

    let result = null;
    try { result = await askGemini(post); } catch (e) { console.log("  AI check failed:", e.message); }

    let found = [];
    let scope = "partial";
    let how = "";
    if (result && result.is_officer_announcement && Number(result.confidence) >= MIN_CONFIDENCE) {
      found = validOfficers(result.officers);
      scope = result.scope === "full_board" ? "full_board" : "partial";
      how = `AI (${result.model})`;
    } else if (!result) {
      const fromCaption = parseCaption(post.caption || "");
      if (fromCaption.length) { found = validOfficers(fromCaption); how = "caption lines"; }
    }

    log.unshift({
      checked: new Date().toISOString(),
      post: post.permalink || post.id,
      postDate: post.timestamp,
      result: found.length ? `Officer announcement read by ${how}: ${found.map(o => `${o.position}: ${o.name}`).join("; ")}` : (result ? `Not an officer announcement (confidence ${result.confidence ?? "?"})` : "No AI result and no officer lines in the caption")
    });

    // Ignore announcements older than the board already on the site (someone may have set it by hand)
    if (found.length && officers.updated && String(post.timestamp || "") < officers.updated) {
      console.log(`Skipped officers in ${post.permalink}: posted before the board on the site (${officers.updated}).`);
      log[0].result += " (older than the board on the site, so not applied)";
      found = [];
    }

    if (found.length) {
      const newBoard = isNewBoard(officers, found, scope);
      officers.officers = mergeOfficers(officers, found, scope, newBoard);
      if (newBoard) officers.term = termFor(result?.term, post.timestamp);
      officers.updated = (post.timestamp || new Date().toISOString()).slice(0, 10);
      officers.source = post.permalink || "";
      officersChanged = true;
      console.log(`Updated officers from ${post.permalink}: ${found.length} found (${scope}).`);
    }
  }

  // Newest first, keep the latest MAX_POSTS, and remove images of posts that fell off
  const all = [...known.values()].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const keep = all.slice(0, MAX_POSTS);
  for (const old of all.slice(MAX_POSTS)) {
    if (old.image && old.image.startsWith(`${MEDIA}/`)) await fs.rm(old.image, { force: true });
  }
  // Posts deleted on Instagram stay off the site too
  const liveIds = new Set(feedPosts.map(p => p.id));
  const newestFeedTime = Math.min(...feedPosts.map(p => new Date(p.timestamp).getTime()));
  const final = keep.filter(p => liveIds.has(p.id) || new Date(p.timestamp).getTime() < newestFeedTime);

  await writeJSON(POSTS_FILE, final);
  await writeJSON(CHECKED_FILE, [...checked].slice(-500));
  await writeJSON(LOG_FILE, log.slice(0, 60));
  if (officersChanged) await writeJSON(OFFICERS_FILE, officers);
  console.log(`Done. ${final.length} posts on the site.${officersChanged ? " Officers updated." : ""}`);
}

main().catch(err => { console.error(err.message); process.exit(1); });
