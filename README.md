# Paper Relay

**Can a second person replay an agent's search from a sheet of paper with a square missing?** Yes, for this example. The sheet carries the V5 image and the original receipt bytes. One extra QR tile recovers any single missing data tile.

[Open the demo](https://aetherial048.github.io/knolo-paper-relay/#en) · [Download the offline HTML](https://github.com/aetherial048/knolo-paper-relay/releases/download/v1.0.0/paper-relay.html) · [Print the A4 sheet](https://github.com/aetherial048/knolo-paper-relay/releases/download/v1.0.0/sheet.pdf) · [中文使用说明](README.zh-CN.md)

![Paper Relay recovering tile 06, with the matching bilingual guide passage and replay report](assets/desktop.png)

## Try it in a minute

1. Open the HTML in a modern browser. For an offline check, save it on the receiving device first, then disconnect. The reader, WebAssembly, Knolo core and sample data are inside the file.
2. Tile 06 is absent. The app reads the visible QR codes and uses R to rebuild it. Select **Lose two tiles** to stop replay. Restore either missing square to resume.
3. **Mix sheets** substitutes a real tile from a different search on the same image. The page rejects the mixture even though the two receipts have identical image pins.
4. Save the complete PNG. In **Scan photos**, import that PNG or take a clear photo of a printout. Add close-ups in any order. Repeated tiles count once.
5. Under **Receipt & files**, save the reconstructed originals and compare the citation with [the recorded CLI output](evidence/01-recovery.cite.json).

The field guide is original, short and bilingual. Its [five source notes](guide/) cover recovery, mixed sheets, public sharing, the limits of replay and print checks. The first query, `missing tile`, retrieves [the recovery instructions](guide/01-recovery/SKILL.md) from the very image the reader just reconstructed. The second, `public copy`, retrieves [the privacy note](guide/03-privacy/SKILL.md).

## Check the example independently

Install Node.js 20.19 or later and npm. The dependency install uses the network. After that these commands use local files.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run check
npm run capture
```

- `check` decodes the QR pixels for each sample with the first data tile omitted, compares both original files byte for byte, and runs the installed Knolo CLI's `receipt verify` and `receipt cite`. It checks those reports against the browser code and the saved outputs, runs the loss tests, then builds `out/paper-relay.html`.
- `capture` starts with an isolated home and copies only the five named sources. It invokes `knolo-box init/build/export`, mounts the exported copy, calls `knolo_search` and `knolo_get` over MCP stdio, and exports caller-redacted receipts. It compares the image bytes and both query results to the checked-in evidence. New capture times, receipt IDs and citation hashes can differ. Fresh files stay under `.scratch/`. The recorded example is never overwritten.

To verify just the committed pair after installation:

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/01-recovery.json --pack evidence/guide.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/01-recovery.json --pack evidence/guide.v5
```

| Image | SHA-256 or state root |
|---|---|
| [guide.v5](evidence/guide.v5) | `eed80da2bbd0e032857eed4c987dfe5af080b58802c82dc6f20108742281c14b` |
| State root | `sha256-eddabc3ebc35f009055a3282214cc2fcaf6a2dce50978a8f0db2b40f3c8fea21` |

| Search | Receipt | Verification | Citation |
|---|---|---|---|
| missing tile | [qr_44cdb6a4cbff4552969f6ea2](evidence/01-recovery.json) | [allow, record-and-replay](evidence/01-recovery.verify.txt) | [JSON](evidence/01-recovery.cite.json) |
| public copy | [qr_9bd4cbff8cf946a8b61720e6](evidence/03-privacy.json) | [allow, record-and-replay](evidence/03-privacy.verify.txt) | [JSON](evidence/03-privacy.cite.json) |

## Use your own public files

Choose **Make sheet** or call the [command-line adapter](scripts/relay.mjs). It takes a small V5 image and an allowed Knolo query receipt exported with `--redact`. Review every source before sharing. **The entire pack, search terms, principal and policy are readable.** This is an open transport with no encryption. Never use private questions, transcripts or memories.

```sh
node scripts/relay.mjs print evidence/guide.v5 evidence/01-recovery.json example.svg
node scripts/relay.mjs read received out/sheet.png
```

For the second command, save a PNG to `out/sheet.png` or use your own photo filenames. The output directory must be new. A host can set `RELAY_IMAGE_SHA256` to the expected 64-digit hex image pin obtained through a separate channel. The adapter prints JSON and exits with 0 on success, 2 for insufficient tiles, or 1 for an error. It creates no files on a failed verification. Existing files stay untouched.

The [wire format and tests](PROTOCOL.md) document the 4,400-byte compressed and 128 KiB decoded limits. `npm run check:browser` runs Chrome offline and generates samples in `out/`. Set `CHROME_PATH` if Chrome is installed elsewhere. Run `npm run check:pdf` afterwards with Poppler's `pdftoppm` on PATH to check both printed layouts.

## What the result means

Knolo replays the query and checks its authorization against the supplied image. The reader displays text from the mounted image. The citation identifies the files. Check the publisher's pin separately to establish which image you expected. A complete sheet can be replaced, and no check here establishes who printed it, its freshness or the truth of an answer.

## Authorship and license

Lane 3 of the [Knolo Open-Source Challenge](https://github.com/HiveForensics-AI/knolo-core/issues/294). Entrant **aetherial048** authorized OpenAI Codex to create, implement and test this entry. The original guide, project code and evidence are released under [Apache-2.0](LICENSE). See [NOTICE](NOTICE) for included components. No model, external registry or hosted service is needed for replay.
