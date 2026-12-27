# Reading a Paper Relay sheet

The page is an optional transport for two existing Knolo files. Its marks, tile labels and recovery data stay outside the files. The format uses a single sheet per transfer. No Knolo schema, digest or verification rule changes.

## PR1

1. Preserve the exact V5 image bytes and the exact UTF-8 receipt bytes, including any final newline. Prepend two unsigned 32-bit big-endian lengths in that order, then concatenate header, image and receipt. The complete decoded size is at most 131,072 bytes. Both files are nonempty.
2. Compress the sequence as a zlib stream. The demo uses fflate level 9. There must be 1 to 4,400 compressed bytes. Compute the full SHA-256 of that stream as a transfer identifier. It detects a mix-up between sheets, including two receipts for the same image. The separate image pin still matters.
3. Split the compressed bytes into numbered 400-byte blocks. Only the final data block may be short. Fill its right side with zero bytes. At each offset, R contains the bitwise XOR of the data bytes at that offset. This can recover a single **known missing block**. It cannot locate a wrong but legible block.
4. Encode each block as one QR symbol with error correction level M and a four-module white border. The text is `PR1.<transfer-id>.<compressed-length>.<number-or-R>.<payload>`. Use 64 lowercase hex digits, canonical decimal integers and standard padded Base64. Slots run from 1 to the ceiling of length divided by 400. The 536-character payload includes padding.
5. After scanning, group by transfer ID and size. Ignore exact repeats. Reject conflicting copies, mixed pages and out-of-range slots. If one data block is missing and R is present, XOR R with the remaining blocks. With all data and R, check parity. Check the tail padding and transfer ID before bounded decompression. Check both lengths against the actual output.

The reader calls `verifyKnoloReceiptBundleV1` on the restored pair. It accepts only an allowed caller-redacted query with record-and-replay integrity. Results shown in the app come from objects in the mounted image. The citation hashes the exact receipt file. This is why the app retains original JSON bytes. A separately supplied pin is checked against the image. A lack of an external pin leaves publisher identity unconfirmed.

## Worked example

[The recorded guide](evidence/guide.v5) is 7,449 bytes. [The first receipt](evidence/01-recovery.json) adds 3,003 bytes. With the eight-byte header, 10,460 bytes compress to 4,191. Ten blocks are full, the eleventh contains 191 bytes, and R completes the sheet.

Remove block 06. A receiver can reconstruct it from R and the ten remaining blocks. Remove block 03 as well, and the report must stop before replay. Replace block 01 with block 01 of the privacy search, and the reader must reject the mixture before recovery.

## Reproducible checks

| Check | Command | Expected observation |
|---|---|---|
| QR round trip | `npm test` | Rotate real QR bitmaps 180°, encode PNG files, scan, then try every single omission. All 12 recover the pair. All 66 two-tile omissions remain incomplete. |
| Independent reader | `npm run verify` | Both searches lose the first tile. Knolo CLI verify and cite agree with core replay and saved reports. |
| Capture | `npm run capture` | Rebuild using a clean home, mount over MCP and reproduce the image and query result roots. |
| Browser | `npm run check:browser` | Local Chrome with network disabled. Both languages, six viewport widths, the three modes, a mixed upload, an external pin mismatch and three byte-exact downloads. |
| Digital print | `npm run check:pdf` | After the browser check, Poppler renders the English and Chinese A4 sheets at 96 and 200 dpi. Both full sheets and versions with 06 blanked must recover the exact files. |

Local runs used Node 24.22.1 on Windows. The unit suite and fresh capture were also checked on Node 20.20.2. Digital print tests do not measure glare, ink spread or lens distortion. If photos miss several tiles, keep the quiet zones intact and add close-ups. File input accepts PNG, JPEG or WebP in the browser. Use a rasterized image of a PDF, or the provided PNG.

The protocol is for small, intentionally public material. A person with a copy can recover all the packed data and metadata. A match on the sheet itself is a consistency check only. An independent image pin identifies the expected image, but still permits multiple different searches on that image. To identify one exact receipt file, compare its citation hash separately.
