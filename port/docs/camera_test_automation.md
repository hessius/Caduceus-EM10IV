# Camera test automation: work order for a separate agent

Written 2026-12-26 for the Antigravity CLI agent. It assumes no knowledge of this project. **Nothing here has been built.** Statements about the
E-M10 IV carry the project's labels: `camera-tested`, `emulator-only` or `analysis/guess`. A statement without a label is a requirement or a plan.

## 1. Goal

The owner, Jesper, tests every firmware build by hand on one camera, and that is now the slowest part of a release. Build tools that
**reduce the number of manual testing rounds**. Jesper is willing to leave the camera connected to a Mac and let software operate it.

The work is done when one command on the Mac runs a set of tests on an already flashed camera and writes a pass/fail report, with no
button presses in between. Jesper only switches the camera on before a run and off after it, when notified (section 6, "Short runs"). Each phase below is useful by itself, so stopping early still leaves something worth having.

Not in scope:
- Flashing without Jesper present. They have not approved it. Every flash is done by them, by hand.
- Judging whether a look is beautiful, or how sound and focus feel. Those stay with Jesper.
- Any v0.5.2 feature or fix. If you find a bug in one, write it down and report it.

## 2. Background you need

- Caduceus is modified firmware for the Olympus E-M10 Mark IV (body code `E140`, firmware 1.1, MN10300/AM33 CPU). Patches are added to the stock image by
  `port/scripts/build_em10iv.py`. Each feature is a folder in `port/patches/`.
- `om-emu` is an emulator that runs the firmware. `port/scripts/test_em10iv_emu.mjs` is our test suite on top of it. It runs menus and buttons
  well. It doesn't run autofocus, image processing, video recording or real section loading on E140.
- `ca_dispatch` is the firmware function that receives button events for the camera app. The **CA state** is a 16-bit number for the
  screen or mode the app is in, for example `0x5100` for live view.
- The **self-test** (`feature_selftest`) writes `EM10MOD/SELFTEST.TXT` to the card if that file already exists. It runs at power-on, or from the
  "Self-test now" button action. The power-on run is `camera-tested`. The button action is `emulator-only`.
- The **Screenshot** action (`feature_screenshot`) saves the screen as `SHOTnnnn.PNG`. Saving works on the camera (`camera-tested`). The newest version,
  which should stop torn pictures, is `emulator-only`.

Read first, in this order: `AGENTS.md`, `GEMINI.md`, `port/docs/README.md`, `port/docs/v0.5.2_selftest.md`, `port/docs/v0.5.2_scp_art_close.md`. Then read others only as a phase needs them.

## 3. Rules

`AGENTS.md` applies in full. These points matter most here, together with some that are specific to this job.

1. **Own worktree and branch.** Section 4 has the commands. Never edit the main checkout or other folders in `.worktrees/`; the v0.5.2 release is being
   finished there. Never push to `main` or to `claude/project-thread-96f6h6`. Never force-push.
2. **Never touch** the bootloader, the update routines, the early reset vectors or the `OK + Power` recovery path.
3. **Never flash, and never put a `.BIN` in `DCOLYMP/` on a card.** Mac tools must refuse to write anywhere on the card except `EM10MOD/`.
4. **Added code goes only in proven section tails or the verified extensions, and is never written to at run time.** A store into the Section 1
   extension is the leading suspect for a real crash (`v0.5.2_buttons.md`, "Test1 crash"). Keep state in the heap.
5. **Off by default.** New camera code goes in its own modules behind its own build flags. With the flags off, builds must be byte-identical to before.
6. **Addresses from other cameras are leads, never facts.** This includes everything in OMKit and om-usb.
7. **No firmware, card images or camera files in git.** `git add` explicit paths only; never `git add -A`.
8. **Report honestly.** A result produced by this automation is labelled `camera-auto`, with the image hash and run number. It becomes
   `camera-tested` only when Jesper says so.
9. **The camera belongs to one job at a time.** Ask Jesper before each camera session, because release testing has priority.

**Stop and ask Jesper** before: handing over an image to flash, buying hardware (including the hub in phase 4), starting phase 5, or any change to a rule in `AGENTS.md`.

## 4. Setup

```bash
cd ~/Dev/Caduceus-EM10IV
git fetch origin
git worktree add -b agy/camera-test-automation .worktrees/camera-test origin/claude/project-thread-0ionaf
cd .worktrees/camera-test
mkdir -p firmware && ln -s ../../../firmware/stock firmware/stock
ln -s ../../refs refs
```

- That starting branch is the v0.5.2 release branch plus this document. `main` is older and has no self-test. When v0.5.2 is merged, merge
  `origin/main` into your branch at the next phase boundary.
- `firmware/stock` and `refs` are not in git, so the links are needed for builds and the emulator. Treat both as read-only. Git may list the `refs` link as untracked, because
  the ignore rule only matches a folder. Leave it uncommitted.
- Check the setup with `node port/scripts/test_em10iv_emu.mjs --only=testSelftest | tail -n 40`.
- Keep your progress in `port/docs/camera_test_automation_log.md`: done, next steps, commands, and ideas that failed. Update it often enough that a new
  session can continue from it.
- Build into this worktree's own `dist/`, with tags such as `v0.0.0-autotest1`. Don't commit those recipes under `port/releases/`.

## 5. What has been checked, and what hasn't

| Question | Answer | Basis |
|---|---|---|
| Is there room for more code? | Yes. The Section 1 extension had about 47 KB free in test 15. For comparison, all of om-usb is 15.6 KB. Allocate through the builder's `reloc1`; never pick fixed addresses | `camera-tested` that the extension loads; size from the build |
| Can our code run in its own task and write files? | Yes. Screenshot already does | `camera-tested` |
| Can software press a button on E140? | **Unknown.** The emulator does it from outside. No function that posts a key has been proven. Leads: `appevent_get` `0x602d6f9c`, event poster `0x60cf4d1b` | `analysis/guess` |
| Has anyone done this on a related camera? | Yes. [OMKit](https://github.com/necrostaz/omkit) (OM-5 Mark II) runs scripts from the card, with key presses, dials, checks and photos, and has a hands-free USB session. [om-usb](https://github.com/r-hg/om-usb) does it over USB on the E-P7. Both are Apache-2.0 | their documentation |
| Can it shoot with the USB cable in? | Not with Sluta (Exit), which asks for the cable to be removed. Probably not as a USB drive or in MTP mode either; both projects had to work around this | `camera-tested` for Sluta; `analysis/guess` for the others |
| Can our code see the USB cable? | Probably. `fw_key(0x400)` reads 1 with no cable | `camera-tested` without a cable only |
| Does the USB cable power the camera? | **No.** It charges only while the camera is off | [Olympus manual](https://my.omsystem.com/consumer/manuals/cameras/E-M10_Mark_IV_MANUAL_EN.pdf), [FAQ](https://support.jp.omsystem.com/en/support/imsg/digicamera/qa/products/em10m4/index.html) |
| Can software turn the mode dial? | Assume no. Each run covers one dial position | `analysis/guess` |

So a connected camera runs its battery down during tests and charges only between them. Jesper has decided against buying a dummy battery, so **plan for
short runs on the normal battery**. Whether charging while on can be changed is being studied separately. Don't wait for it or depend on it.

## 6. Plan

### Short runs (applies to every phase with a camera)

One run is: Jesper switches on, the tests run, Jesper switches off, the camera charges over the same cable.

- **Length:** at most 20 minutes until phase 0 gives a measured battery life. After that, plan each run to use no more than about half the battery.
- **Order:** put the most important tests first. Save the result after every test, so a run that stops early still counts and the next run
  continues with the tests that are left.
- **Batches:** split long lists into runs by dial position. A full charge takes about four hours, so expect a few runs a day.
- **Battery:** the player stops at low battery, as in phase 3. Log the battery level at the start and end of each run if it can be read.
- **Notify Jesper** through one small script, `port/scripts/camtest_notify.py`, so the method can be changed in one place:
  1. By default, a macOS notification with a sound (`osascript`). It needs no account and works when they are near the Mac.
  2. For their phone, optionally [ntfy](https://ntfy.sh), a free app that receives messages sent to a topic name. Ask Jesper before using it, because messages pass
     through an outside server and anyone who knows the topic can read them. Use a long random topic, keep it out of git, and send no file names or personal details.
- **Send only these messages:** "Switch the camera on, dial on P. About 15 minutes.", "Done. Switch the camera off so it charges.", and
  "Stopped: the camera doesn't answer. Please check it." Remind once after 15 minutes if the camera is still on, then stop reminding.
- **Don't send "switch on" unprompted at any hour.** Ask Jesper for suitable times first. If nobody switches on, wait, and don't count it as a failure.
- **Later, if it is easy:** let the script end with the firmware's own normal power-off, so charging might start without Jesper. The camera does switch itself off after four hours of
  sleep, so such a path exists. Whether it charges with the power lever still on is unknown. Never cut power in any other way.

### Phase 0: ten minutes with the camera plus a battery timing, no new firmware

Ask Jesper to do this once, on whatever build is installed. The answers decide phase 4, so ask early and carry on with phase 1 while you wait.

Already known (Jesper, 2026-12-26, `camera-tested`): switching on with the cable in shows a menu with "Spara, MTP, Sluta" (Swedish for Storage, MTP, Exit).
Sluta doesn't allow shooting: the screen only says "USB-Kabel Bort" (remove the USB cable).

1. Answered (`camera-tested`, 2026-12-26): pulling the cable at that text brings up live view by itself, with no restart, and shooting works.
   Still open: plug the cable in while the camera is on. Does the same menu appear?
2. In the menu, find `USB Mode`. Which values are there? Can it be fixed to Storage?
3. Choose Spara (Storage). Does the card appear in Finder? Eject it there, then unplug. Does the camera return to live view by itself, or restart?
4. Plug in again without switching off. Does the card come back?
5. Set Sleep to Off. Leave live view on from a full battery, and note how long it lasts. This decides how long a run can be.
6. Switch the camera off with the cable still in the Mac. Does the charge lamp come on?

### Phase 1: learn from the bugs the emulator missed (limit: about 3 sessions)

Write `port/docs/emulator_gaps.md` with one row per bug that passed the emulator and failed on the camera. For each row give the cause, whether an emulator or build check could
have caught it, and the cost. Start with these, then search the docs and `test_logs/phase4_hardware.md`:

| Miss | First idea |
|---|---|
| Code in memory the camera never loads, or used before its section is loaded (boot loops) | Fill unloaded gaps with junk; make a section unreadable until its load time |
| A store into loaded image memory crashed the camera | Make the emulator stop on any such store by added code |
| Settings changed by a preset recall that should not have changed | Compare all settings before and after an action |
| Toggle SCP closes the ART menu in the emulator, not on the camera | Cause unknown. Needs a camera trace: phase 2 |
| Screenshot did nothing on any button | Junk in memory at start instead of zeros |
| Shutter start and half-press focus in Video | Not modelled on E140. Leave to the camera |

Then build the cheap checks that would have caught a real bug. Issue #170 lists existing om-emu crash checks to try first. `refs/` is read-only,
so patch a copy of om-emu and point `OM_EMU_DIR` at it.

**Accept when:** each new check fails on the old faulty code (or a small copy of the fault) and passes on the current build.
**Don't** try to emulate autofocus, image processing or video. That is a project of its own.

### Phase 2: record what the camera does

Build this before the player. It helps with bugs straight away, and the player can't be verified without it.

Add a module that keeps a ring buffer in the heap and writes `EM10MOD/TRACE.TXT` on request and at the end of a run. Each entry has:
time, raw key event, the event that reaches `ca_dispatch`, and the CA state before and after. Use the same file writing context as the self-test or
Screenshot. Never write to the card from a hook. Drop entries when the buffer is full, and count the drops.

On the Mac, add `trace_diff`: it plays the same keys in om-emu, records the same fields, and shows the first difference.

**First use:** the Toggle SCP bug, if it is still open. Record Delete (as Toggle SCP) twice in ART, then the real SCP button twice.

**Accept when:** the emulator's trace matches its own debug trace of the same events, tracing on or off gives the same behaviour in the test suite, and one trace from
the real camera has been read and compared.

### Phase 3: play a script from the card

At power-on, if `EM10MOD/PLAY.TXT` exists, a separate task runs it. Suggested commands, one per line:

| Command | Meaning |
|---|---|
| `key NAME [ms]`, `dial front\|rear N` | press and release a button; turn a dial |
| `wait ms`, `await state XXXX ms` | pause; wait for a CA state, with a time limit |
| `expect state XXXX`, `expect sid N V` | check the screen, or a setting |
| `half ms`, `shot`, `rec ms` | half-press; take a photo; record a clip |
| `screen NAME` | save a screenshot |
| `selftest`, `trace`, `log TEXT` | run the self-test, save the trace, write a line |

Results go to `EM10MOD/RESULT.TXT`: build tag, script name and checksum, run number, one line per step, and a final `RESULT` line. A file without
that last line means the run crashed.

Design requirements:
- **Inject keys as low as possible**, where the real buttons enter. Injecting at `ca_dispatch` would skip the part where at least one
  known bug may be. Prove it with phase 2: a scripted press and a real press must give the same trace. That is the main go/no-go test of this phase.
- **Run once.** Mark the script as used before its first step, so a crash can't repeat at every start.
- **Always release** every key, on every way out. Stop on the first failed check, on a time limit, on low battery, and on any real button press.
- **Refuse dangerous screens in the camera code itself**, not only on the Mac: format, erase, reset, firmware update, pairing and MySet save. Work from a list
  of allowed states, and stop on any state not on the list.
- **Limit wear:** use the electronic shutter where the test allows, and a maximum number of photos per script (start with 50).
- A missing, damaged or oversized script gives normal behaviour.

Do it in three steps, each its own image: (a) one harmless key such as INFO in live view, (b) menus and checks without shooting, (c) photos and video.

Put scripts in `port/tests/camera/`, one per checklist row or group, sorted by dial position. Every script must also run in om-emu as far as it can. First
targets are the `v0.5.2_rc3_release_notes.md` checklist rows. Our estimate (`analysis/guess`):

| Rows | Automation |
|---|---|
| 6-16, 18, 19 | Can probably be scripted, with files, EXIF, screenshots or CA states as proof |
| 1, 3, 4, 5, 17, 20 | Partly. They also need a flash, a dial turn, a focus judgement, a saved preset or a card change |
| 2, 21, 22 | Manual: battery removal, or a particular lens |

**Accept when:** the three steps pass on the camera, and five rows run from one script with the same result ten times in a row.

### Phase 4: a hands-free loop on the Mac, without new USB code

Write `port/scripts/camtest.py`. It copies a script to the card, starts the run, collects the results, checks them and writes a report. First version: Jesper moves the
card or the cable by hand. That is already useful, since one visit then covers a whole batch.

Then remove the hand. The idea depends on the phase 0 answers, and is unproven:
1. The camera is connected as a USB drive, through a hub that can cut power to one port. [uhubctl](https://github.com/mvp/uhubctl/) controls such hubs and lists the
   supported ones.
2. When the card appears on the Mac after the "switch on" message, the Mac writes `PLAY.TXT`, ejects the card and switches the port off. The camera sees the cable go.
3. The player starts when the cable goes, not only at power-on. It must first confirm that the card is mounted by the camera again.
4. After a time limit, or a set time after the script should have ended, the Mac switches the port on, and the card returns with the results. Then it sends the "switch off" message and leaves the port on for charging.

**Sluta doesn't allow shooting with the cable in** (`camera-tested`), and Storage and MTP probably don't either (`analysis/guess`). So the first version needs the cable pulled by hand, or the hub above. The hub works
only if switching the port off looks like a pulled cable to the camera; check that before buying one.

**Firmware alternative: ignore the cable while a test is waiting.** OMKit does something similar by forcing its camera's "charge only" choice; we saw no such choice in the E140 menu. On E140 the
lead is the cable switch that `fw_key(0x400)` reads (`analysis/guess`). Find who posts and who reads it, and whether the USB menu can be skipped for one start when `PLAY.TXT` is
present. The normal USB behaviour must return at the next start, and without a script nothing may change. If a short study (limit: 1 to 2 sessions) finds a small,
safe change, prefer it to the hub. The "Investigate USB charging while on" work faces the same question, so check its findings first and don't duplicate it.

The camera asks for a USB mode at each start, so the player may answer that one screen. After Sluta, pulling the cable leads to live view without a restart
(`camera-tested`), so the player must be able to start on that event. After Storage this is still to be checked (phase 0, step 3).

The Mac does the checking, without an AI model in the loop:
- Photos: the file opens, EXIF values match, a monochrome look has no colour, a look differs from stock by more than noise. Use a fixed scene in constant light.
- Video: length, frame rate and a sound track that isn't silent (`ffprobe`).
- Screenshots: compared with a saved reference, ignoring areas that change, such as the clock and battery. Only a failed comparison goes to an agent or to Jesper.

**Later option, not needed for the first tests: a "Testing" entry in the USB menu** (Jesper's idea). It would be a clear way to choose test mode. The hard part is the one above: making
the camera shoot with the cable in. A menu entry can't work without that, and once it works, a waiting `PLAY.TXT` can trigger it with no menu change. So solve that first,
then add the entry, or reuse Sluta, only if choosing by hand is useful. The menu's list, text and actions haven't been looked at on E140.

A cheap extra is a webcam pointed at the camera's screen. It shows boot loops and hangs, where the camera can't report anything itself.

**Accept when:** Jesper switches on when notified, leaves the camera alone, is told when to switch off, and finds a correct report for one dial position. One deliberately failing test must be reported as failed.
A hung camera must give a clear timeout, not a pass.

### Phase 5: only if phase 4 can't be made to work

Write a short comparison and ask Jesper to choose. Don't start building.
- **USB commands in the firmware**, modelled on OMKit's debug service. It uses three extra commands in MTP mode. On the Mac, Apple's ImageCaptureCore has
  [requestSendPTPCommand](https://developer.apple.com/documentation/imagecapturecore/iccameradevice.md), so a Windows PC may not be needed. libusb tools compete with the system for the camera.
  The reverse engineering on E140 is large: om-usb changes 42 places in the firmware. See issues #165 and #172.
- **Loading Caduceus from the card** (issue #147). This is the only option that removes flashing between builds, so it could save the most time in the end.
  It breaks a hard rule in `AGENTS.md` on where code may live, so Jesper must approve that first.

## 7. Handing an image to Jesper

Send one image per request, with: what is new, the hash, the exact steps, how long it takes, what to send back, and what could go wrong. Before that:
- the full emulator suite and the binary audit pass, following `port/docs/agent_release_ops.md`;
- the image is the current v0.5.2 build plus your module, so that one flash serves both jobs;
- a restore image is ready, and the battery is full.

Aim for at most five flashes in total: one for phase 2, three for phase 3 and one for phase 4.

## 8. First prompt for Antigravity

> Read `port/docs/camera_test_automation.md` in full, then `AGENTS.md` and `GEMINI.md`. Set up the worktree as in section 4 and work only there. Give me the
> phase 0 questions as a short list, then do phase 1 without waiting for my answers. Keep the log file up to date. When phase 1 is accepted,
> commit, push `agy/camera-test-automation`, summarise in at most 20 lines, and continue with phase 2 up to the point where you need me to flash.
