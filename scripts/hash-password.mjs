// Prints the SHA-256 hash of a farm sign-in password, for `passwordHash` in src/utils/farms.ts.
//
//   node scripts/hash-password.mjs "the password"
//
// The sign-in screen trims what's typed, so this trims too. Only the hash goes in the code;
// keep the password itself out of the repo.
import { createHash } from 'node:crypto';

const password = (process.argv[2] ?? '').trim();
if (!password) {
  console.error('Usage: node scripts/hash-password.mjs "the password"');
  process.exit(1);
}
console.log(createHash('sha256').update(password).digest('hex'));
