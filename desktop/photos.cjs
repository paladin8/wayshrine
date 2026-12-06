const fs = require("node:fs");
const path = require("node:path");

const MAX_BYTES = 64 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Letters, digits, dot, underscore and hyphen, ending in .png: what photo mode names its files. */
const NAME = /^[\p{L}\p{N}_-][\p{L}\p{N}._-]{0,150}\.png$/u;

/**
 * Writes a photo-mode PNG into `folder`, never overwriting: a clash gets " (2)", " (3)" and so on.
 * Returns the written path. Throws on a bad name or data that is not a PNG.
 */
function savePhoto(folder, name, data) {
  if (typeof name !== "string" || !NAME.test(name) || name.includes("..")) throw new Error("Invalid photo name");
  const bytes = Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data ?? []);
  if (bytes.length > MAX_BYTES || bytes.length < PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error("Invalid photo data");
  }
  fs.mkdirSync(folder, { recursive: true });
  const stem = name.slice(0, -4);
  for (let n = 1; n < 1000; n++) {
    const file = path.join(folder, n === 1 ? name : `${stem} (${n}).png`);
    try {
      fs.writeFileSync(file, bytes, { flag: "wx" });
      return file;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  throw new Error("Too many photos with this name");
}

module.exports = { savePhoto };
