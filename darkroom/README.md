# Dark Room Controller

[Русская версия](README.ru.md)

Dark Room booking for Game Creation Hub members.
Page: <https://gamcrehub.github.io/org/darkroom.html>.

The user guide is on the page itself, in the "How to use / Как пользоваться" block (English and Russian).
This file explains how the tool works and how to set it up.

## How it works

```
Member's browser                  Google Apps Script              Google Sheet
darkroom.html (GitHub Pages)  →   Code.gs (web app)           →   Bookings / Log / Users
   Google sign-in                   checks sign-in and rights
```

1. A member signs in with Google on the page. Google gives them an ID token
   that is valid for one hour.
2. The page sends every request (`list`, `create`, `delete`) with the token
   to the Apps Script URL.
3. The script checks the token with Google, looks up the address on the `Users` tab,
   and only then reads or changes the sheet.
4. The sheet belongs to the admin account and is closed to everyone else.
   Members see the data only through the page.

There is no server, no database and no cost. Everything runs on free Google quotas.

## Files

| File | What it is |
|---|---|
| `../darkroom.html` | The page: booking form, Day / Week / Month calendar, sign-in, demo mode. Settings are in the `CONFIG` object at the top of the script. |
| `Code.gs` | The server on Google Apps Script. Copy it into the Apps Script editor by hand. |
| `README.md`, `README.ru.md` | This description in English and Russian. |

## Rules

- One room. Start times go in 30-minute steps. A booking lasts 1 to 12 hours
  and starts at most 120 days ahead. Bookings cannot overlap.
- A booking can run past midnight.
- A booking can have a color and an icon. Without a color it gets an automatic shade.
- "Who is booking" is required: a name, a team or a project, up to 60 characters.
- A member deletes only their own bookings, and only before they end.
  An admin deletes any booking.
- Times are the Hub's local time, that is, the sheet's time zone. The page shows
  times as they are, so members must be in the same time zone.
- Change the limits in `SETTINGS` at the top of `Code.gs` (and `MAX_HOURS` in `darkroom.html`).

## Data and log

**Bookings**: every booking. Deleted bookings are not erased:
they get `status = deleted`, and `deleted_at` and `deleted_by` say when and by whom.

| id | created_at | email | who | start | end | status | deleted_at | deleted_by | color | icon |
|---|---|---|---|---|---|---|---|---|---|---|

**Log**: the log. Rows are only added, never changed. One action is one row.

| time | email | action | id | who | start | end | note |
|---|---|---|---|---|---|---|---|

`action`:

- `create`: a booking was created;
- `delete`: a booking was deleted; if an admin deleted it, `note` names the owner;
- `denied`: someone signed in with an address that is not on `Users`
  (logged at most once an hour per address).

For statistics, open the `Log` or `Bookings` tab and turn on a filter
(Data → Create a filter) or build a pivot table. To keep a copy,
use File → Download → CSV.

**Users**: who may sign in.

| email | admin | comment |
|---|---|---|
| gchubadmin@gmail.com | yes | owner |
| someone@gmail.com | | Team Alpha |

To let someone in, add their Google address as a new row.
To remove someone, delete the row. `yes` in the `admin` column gives admin rights.
Changes work at once.

## Setup (once, about 15 minutes)

Do everything under the gchubadmin@gmail.com account.

### 1. Sheet and script

1. Create a Google Sheet, for example "Dark Room Controller".
2. File → Settings → Time zone: the Hub's time zone. Save.
3. Extensions → Apps Script. Replace the contents of `Code.gs` with
   [`Code.gs`](Code.gs) from this repository. Save.
4. Pick `setup` in the function list and click Run. Google asks for access:
   Advanced → Go to the project → Allow.
   The script creates the `Bookings`, `Log` and `Users` tabs and adds you as an admin.

### 2. Google sign-in (OAuth Client ID)

1. Open <https://console.cloud.google.com/> and create a project, for example `gch-darkroom`.
2. Google Auth Platform → Branding (consent screen): app name and support email.
   User type: **External**.
3. Audience: click **Publish app** (status "In production"). Otherwise only
   test users can sign in. Google verification is not needed: the page asks
   only for the email address.
4. Clients → Create client → type **Web application**.
   Under **Authorized JavaScript origins** add:
   - `https://gamcrehub.github.io`
   - `http://localhost:8765`: optional, for checks on your own computer.
5. Copy the **Client ID** (looks like `1234…apps.googleusercontent.com`).

### 3. Deploy the script

1. In Apps Script: Project Settings (gear) → Script Properties →
   add the property `CLIENT_ID` with the value from step 2.
2. Deploy → New deployment → type **Web app**.
   - Execute as: **Me**.
   - Who has access: **Anyone**.
3. Click Deploy and copy the web app URL (it ends with `/exec`).

"Anyone" only means that the URL accepts requests.
Every request still checks the Google sign-in and the `Users` list.

### 4. The page

Fill in `CONFIG` at the top of the script in `darkroom.html`:

```js
const CONFIG = {
  API_URL: 'https://script.google.com/macros/s/…/exec',
  CLIENT_ID: '1234…apps.googleusercontent.com',
};
```

Commit and push. GitHub Pages updates the page in about a minute.
The Client ID and the script URL are not secret, so a public repository is fine.

### 5. Members

Add the members' addresses to the `Users` tab.

## Updating the server code

1. Paste the new `Code.gs` into the Apps Script editor and save.
2. Deploy → Manage deployments → pencil → Version: **New version** → Deploy.

The `/exec` URL stays the same. A new deployment instead of a new version
gives a new URL, and you then have to change it in `darkroom.html`.

## Demo mode

While `CONFIG` is empty, or when the page is opened with `?demo`
(`darkroom.html?demo`), the page works without a server: bookings are kept
in the browser's `localStorage`. This is handy for checking the layout and the calendar.

To open the page locally, run:

```powershell
python -m http.server 8765
```

and then open <http://localhost:8765/darkroom.html>.

## Troubleshooting

| Message | Cause |
|---|---|
| "… is not on the Hub member list" | Add the address to the `Users` tab. |
| "CLIENT_ID is not set on the server" | The script property `CLIENT_ID` is missing (step 3.1). |
| "Sign-in failed" | `CLIENT_ID` in the script and in `darkroom.html` differ. |
| The sign-in button does not show up or reports an `origin` error | The site address is not in Authorized JavaScript origins (step 2.4). |
| "Cannot reach the server" | Wrong `API_URL`, or the script is not deployed with "Anyone" access. |
| Times are off by an hour or two | Check the sheet's time zone (step 1.2). |

A sign-in lasts one hour. After that Google usually signs the member in again
on its own; otherwise the page shows the sign-in button again.
