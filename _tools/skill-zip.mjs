// Minimal single-disk ZIP for the small, known set of UTF-8 text files in one Skill.
// Fixed DOS date and no extra fields keep identical snapshots byte-for-byte reproducible.
import zlib from 'node:zlib';

function crc32(bytes) {
  if (zlib.crc32) return zlib.crc32(bytes);
  // Node 20 releases without zlib.crc32.
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

function u16(...fields) {
  const out = Buffer.alloc(2 * fields.length);
  fields.forEach((n, i) => out.writeUInt16LE(n, 2 * i));
  return out;
}
function u32(...fields) {
  const out = Buffer.alloc(4 * fields.length);
  fields.forEach((n, i) => out.writeUInt32LE(n, 4 * i));
  return out;
}

export function skillZip(files) {
  const entries = [], index = [];
  let offset = 0;
  for (const [relative, contents] of Object.entries(files)) {
    if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(relative) || relative.includes('..')) throw Error(relative);
    const name = Buffer.from('dawson-skills-radar/' + relative);
    const data = Buffer.from(contents);
    const compressed = zlib.deflateRawSync(data);
    const fields = Buffer.concat([
      u16(20, 0x800, 8, 0, 33), // version, UTF-8 flag, deflate, midnight on 1980-01-01
      u32(crc32(data), compressed.length, data.length),
      u16(name.length, 0)
    ]);
    const entry = Buffer.concat([u32(0x04034b50), fields, name, compressed]);
    entries.push(entry);
    index.push(Buffer.concat([
      u32(0x02014b50), u16(20), fields, u16(0, 0, 0), u32(0, offset), name
    ]));
    offset += entry.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.concat([
    u32(0x06054b50), u16(0, 0, index.length, index.length), u32(directory.length, offset), u16(0)
  ]);
  return Buffer.concat([...entries, directory, end]);
}
