// The shop and the server must read a mobile number in the same way: every country, written in every usual form.
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({ load: (url, context, next) => (url.endsWith('.json') ? next(url, { ...context, importAttributes: { type: 'json' } }) : next(url, context)) });
const phone = await import('../../frontend/src/lib/phone.ts');
const { default: table } = await import('../../frontend/src/lib/phone-countries.json', { with: { type: 'json' } });
const PHP = `${process.env.XAMPP_DIR ?? 'C:/xampp'}/php/php.exe`;

const texts = new Set(['', ' ', '+', '00', '0', '+0', '+91', '98765', '9876543210', '09876543210', '919876543210', '+91 98765-43210', '0091 98765 43210', '+91 (0) 98765 43210', '5876543210', '\u202a+91 98765 43210\u202c', '98765\u00a043210', '98765 43210 ext 5', '+999 12345678', '9876543210\n', '+4 4 7911 123456', '+44 (0)7911 123456', '+44 7911 12345', '+1 1 (555) 123-4567', '+1-416-555-0100', '९८७६५४३२१०', 'tel:+919876543210', 'Mob: 98765 43210,', '98765 43210 (Asha)', 'Dubai +971 50 123 4567', '98765 43210 / 98111 22222', '98765+43210', 'Asha', 'tel: 0044 7911 123456', "9876543210' OR 1=1"]);
for (const [code, trunk, lengths, start] of Object.values(table)) {
  for (const length of new Set([...lengths, lengths[0] - 1, lengths.at(-1) + 1])) {
    for (const first of ['9', '7', '0', trunk || '1', (start ?? '').replace(/\D.*$/, '')]) {
      const number = `${first}${'1234567890123456'.slice(0, Math.max(0, length - first.length))}`;
      for (const text of [`+${code}${number}`, `00${code} ${number}`, `+${code} ${trunk}${number}`, `+${code} (${trunk}) ${number.slice(0, 3)}-${number.slice(3)}`, `${trunk}${number}`]) texts.add(text);
    }
  }
}
const list = [...texts];
const script = "require $argv[1] . '/src/bootstrap.php'; echo json_encode(array_map(static fn (string $t): array => [Gimt\\Support\\Phone::parse($t), Gimt\\Support\\Phone::e164($t), Gimt\\Support\\Phone::parse($t) === null ? Gimt\\Support\\Phone::problem($t) : null], json_decode(stream_get_contents(STDIN), true)));";
const answer = spawnSync(PHP, ['-r', script, '--', fileURLToPath(new URL('../../backend', import.meta.url))], { input: JSON.stringify(list), encoding: 'utf8', maxBuffer: 1e8 });
if (answer.status !== 0) throw new Error(answer.stderr || answer.stdout);

const failed = [];
JSON.parse(answer.stdout).forEach((server, i) => {
  const shop = [phone.parsePhone(list[i]), phone.toE164(list[i]), phone.phoneProblem(list[i])];
  if (JSON.stringify(shop) !== JSON.stringify(server)) failed.push(`${JSON.stringify(list[i])}: shop ${JSON.stringify(shop)}, server ${JSON.stringify(server)}`);
  // What is stored must be read back as itself.
  if (shop[0] && phone.parsePhone(shop[0]) !== shop[0]) failed.push(`${list[i]}: ${shop[0]} is read as ${phone.parsePhone(shop[0])}`);
  if (shop[0] && phone.parsePhone(phone.readablePhone(shop[0])) !== shop[0]) failed.push(`${shop[0]} is shown as ${phone.readablePhone(shop[0])}, which is another number`);
});
// The field: whatever is typed for a chosen country comes back unchanged, letter by letter.
for (const country of phone.COUNTRIES) {
  for (const text of ['7', '79', '7911 1', ' 7911', '0', '00', '(555) 1']) {
    const back = phone.splitPhone(phone.joinPhone(country, text), country);
    if (back.country !== country || back.text !== text) failed.push(`Field ${country} ${JSON.stringify(text)} → ${JSON.stringify(back)}`);
  }
  if (phone.splitPhone('', country).country !== country) failed.push(`Field ${country}: an empty number loses the country`);
}
// The support phone, as visitors see it.
for (const [typed, shown] of [['96254 46477', '+91 96254 46477'], ['919625446477', '+91 9625446477'], ['91-96254-46477', '+91 96254-46477'], ['11 2345 6789', '+91 11 2345 6789'], ['(011) 2345 6789', '(011) 2345 6789'], ['1-800-419-0157', '1-800-419-0157'], ['1800 123 456', '1800 123 456'], ['1860 266 2666', '1860 266 2666'], ['1912', '1912'], ['120 4567890 ext 123', '+91 120 4567890 ext 123'], ['96254 46477, 96254 46478', '+91 96254 46477, 96254 46478'], ['96254 46477 / 96254 46478', '+91 96254 46477 / 96254 46478'], ['Mob: 96254 46477', '+91 96254 46477'], ['Mob: +91 96254 46477', 'Mob: +91 96254 46477'], ['9 1 96254 46477', '+91 96254 46477'], ['(120) 456-7890', '+91 (120) 456-7890'], ['Office: 011 2345 6789', 'Office: 011 2345 6789'], ['', ''], ['+44 20 7946 0958', '+44 20 7946 0958']]) {
  if (phone.publicPhone(typed) !== shown) failed.push(`Support phone "${typed}" is shown as "${phone.publicPhone(typed)}" instead of "${shown}"`);
  if (phone.publicPhone(shown) !== shown) failed.push(`Support phone "${shown}" changes when it is saved again`);
}
const first = (query) => phone.findCountries(query)[0];
for (const [query, country] of [['', 'IN'], ['+91', 'IN'], ['44', 'GB'], ['+1', 'US'], ['uk', 'GB'], ['uae', 'AE'], ['usa', 'US'], ['nepal', 'NP'], ['cote', 'CI'], ['united st', 'US'], ['bharat', 'IN'], ['turkey', 'TR'], ['0044', 'GB']]) {
  if (first(query) !== country) failed.push(`Search "${query}" finds ${first(query)} first instead of ${country}`);
}
if (phone.findCountries('zzz').length) failed.push('Nonsense finds a country');

console.log(failed.slice(0, 25).join('\n'));
console.log(failed.length ? `${failed.length} failed` : `All good: ${list.length} ways to write a number, ${phone.COUNTRIES.length} countries`);
process.exitCode = failed.length ? 1 : 0;
