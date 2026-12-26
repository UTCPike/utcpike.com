# utcpike.com

The website for Pi Kappa Alpha, Delta Epsilon Chapter at UTC.

## How it works

- The page is `index.html`. It's hosted free on GitHub Pages, and anything saved here goes live on utcpike.com within a few minutes.
- The domain is registered at Spaceship. Renew it every year so the site stays up.
- The site runs off @utcpike. Twice a day, a free GitHub program (Actions tab, "Update from Instagram") checks the chapter's Instagram:
  - New posts and photos go into **What's new** and the photos around the site (saved in `media/` and `data/posts.json`).
  - When a post announces new officers, Google's Gemini AI reads the graphic and caption and updates the **Exec board** (names and year), the **recruitment chairmen** and the **DM buttons** (saved in `data/officers.json`).
- You don't need to touch the website when the chapter posts.
- The logo is `logo.svg`. The browser tab icon, phone home-screen icon and link preview picture are made from it automatically (Actions tab, "Make icons from the logo").

## Accounts it uses

- **Behold** (behold.so): connects @utcpike and gives the JSON feed link. That link is saved in GitHub under Settings > Secrets and variables > Actions > **Variables** as `BEHOLD_FEED_URL`.
- **Google AI Studio** (aistudio.google.com): the free Gemini key. It's saved under Settings > Secrets and variables > Actions > **Secrets** as `GEMINI_API_KEY`.
- @utcpike must stay a Professional Instagram account for Behold to work.
- **FormSubmit** (formsubmit.co): sends the "Refer a future PIKE" form to recruitment@utcpike.com. There's no account. The first time the form is used, FormSubmit emails recruitment@utcpike.com an "Activate Form" button. Tap it once, and referrals start arriving.

## Getting officer posts read correctly

The AI reads names off the graphic, so a normal announcement graphic works. It helps if the caption tags each person (for example `Recruitment Chairman: @brooksgudger`), because that's how the DM buttons learn whose inbox to open. Phone numbers only show up on the site if they're written in the post.

If the AI ever gets a name wrong, fix it by hand: open `data/officers.json`, tap the pencil, change the name, and tap **Commit changes**. Each officer looks like this:

```
{ "position": "Recruitment Chairman", "name": "Brooks Gudger", "photo": "exec/brooks-gudger.svg", "instagram": "brooksgudger", "phone": "(423) 637-4102", "hometown": "Jasper, TN" }
```

The year next to the exec board is `"term"` at the top of the same file.

Anyone whose position includes "Recruitment" shows up in the rush box with their photo, phone number and hometown, and the "Contact our rush chair" button picks one of them at random. Hometowns aren't in Instagram posts, so type them in by hand as `"hometown"`. The AI keeps a hometown as long as the same person stays on the board. `data/ai-log.json` shows what the AI decided for each post.

If Gemini is busy when a post comes in, the post waits and gets read on the next run (up to 3 tries).

To check that the AI still reads graphics correctly: Actions tab > **Update from Instagram** > **Run workflow**, check **Test the AI**, and tap **Run workflow**. Open the run and look for the `RESULT:` line. It reads a sample graphic of a made-up 2027-2028 board (drawn by `_tests/make-sample.py`) and changes nothing on the site.

## Refer a future PIKE form

The form near the bottom of the page emails each referral to recruitment@utcpike.com through FormSubmit. If a referral can't send (for example before the form is activated), the page offers to open an email with the referral filled in instead.

To send referrals somewhere else, search `index.html` for `formsubmit.co/` (it appears twice) and change recruitment@utcpike.com to the new address in both. FormSubmit will email the new address an activation button.

## Exec board photos

When every officer has a headshot, the exec board is a swipeable row of photos. When a new board is announced on Instagram, the site goes back to a plain list of names until the new headshots are added.

To add or change a headshot:

1. Open the `exec` folder, tap **Add file > Upload files**, and upload the photo (a portrait shot works best).
2. Open `data/officers.json`, tap the pencil, and put the file's name in that person's `"photo"`, for example `"photo": "exec/max-kidd.jpg"`.
3. Tap **Commit changes**. Once every officer has a photo, the photo row comes back.

## Other quick edits (you can do these from your phone)

1. Sign in to GitHub with the chapter account and open this repository.
2. Tap `index.html`, then tap the pencil icon to edit.
3. Search for the words you want to change, change them, and tap **Commit changes**.

What to search for:

- **Awards and facts:** `Recognized for results`
- **Rush steps and questions:** `How to rush PIKE`
- **Recruitment email:** `recruitment@utcpike.com` (it appears in a few places; change every one)
- **House address:** `1117 E. 11th St.` (it appears three times)

## Run the Instagram check now

Actions tab > **Update from Instagram** > **Run workflow**.

## Handing off to the next webmaster

Give them the sign-ins for:

- the chapter Gmail (externalvpdeltaepsilon@gmail.com)
- this GitHub account (UTCPike)
- Behold
- Spaceship (the domain, currently in Jack Barnes's account)
- PurelyMail (the @utcpike.com email; the president@ mailbox is the admin)

The Gemini key lives in the chapter Gmail's Google AI Studio, so it comes with the Gmail.
