#!/usr/bin/env node
// Print the payment key hash (PKH) of a Cardano address. No dependencies, no secrets:
// it only needs the PUBLIC address (addr_test1...).
//   node scripts/pkh.mjs addr_test1...
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function bech32Decode(str) {
  const s = str.toLowerCase();
  const pos = s.lastIndexOf("1");
  if (pos < 1) throw new Error("Not a bech32 string");
  const hrp = s.slice(0, pos);
  const words = [...s.slice(pos + 1)].map((c) => {
    const v = CHARSET.indexOf(c);
    if (v === -1) throw new Error(`Invalid character '${c}'`);
    return v;
  });
  return { hrp, data: words.slice(0, -6) }; // drop 6-char checksum
}

function fromWords(words) {
  let acc = 0;
  let bits = 0;
  const out = [];
  for (const w of words) {
    acc = (acc << 5) | w;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

const addr = process.argv[2];
if (!addr) {
  console.error("Usage: node scripts/pkh.mjs <addr_test1...>");
  process.exit(1);
}
const { hrp, data } = bech32Decode(addr);
const bytes = fromWords(data);
const type = bytes[0] >> 4;
if (type > 7 || (type & 1) === 1) {
  console.error("This address's payment part is a script, not a key. Use a normal wallet address.");
  process.exit(1);
}
if (hrp !== "addr_test") console.warn(`Warning: '${hrp}' is not a testnet address. Use Preprod only.`);
const pkh = Buffer.from(bytes.slice(1, 29)).toString("hex");
console.log(pkh);
