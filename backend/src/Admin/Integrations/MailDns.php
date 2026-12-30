<?php
declare(strict_types=1);

namespace Gimt\Admin\Integrations;

use Closure;

/**
 * Looks up the three DNS entries that decide whether mails land in the inbox: SPF, DKIM and DMARC.
 * Where a provider names its entries differently for each account, the advice says so instead of guessing.
 */
final class MailDns
{
    /** Mail server => what its customers add to SPF, and the DKIM names it uses. */
    private const PROVIDERS = [
        'gmail.com' => ['spf' => '_spf.google.com', 'dkim' => ['google']],
        'zoho.in' => ['spf' => 'zohomail.in', 'dkim' => ['zmail', 'zoho']],
        'zoho.com' => ['spf' => 'zohomail.com', 'dkim' => ['zmail', 'zoho']],
        'hostinger.com' => ['spf' => '_spf.mail.hostinger.com', 'dkim' => ['hostingermail-a', 'hostingermail-b', 'hostingermail-c']],
        'office365.com' => ['spf' => 'spf.protection.outlook.com', 'dkim' => ['selector1', 'selector2']],
        'amazonaws.com' => ['spf' => 'amazonses.com', 'dkim' => []],
        'brevo.com' => ['spf' => 'spf.brevo.com', 'dkim' => ['brevo1', 'brevo2', 'mail']],
    ];
    private const COMMON = ['default', 'mail', 'dkim', 's1', 'selector1'];

    /** @param ?Closure(string): list<string> $lookup TXT records of a name; null asks the DNS */
    public function __construct(private readonly ?Closure $lookup = null)
    {
    }

    /**
     * @param string $host the mail server in use, to know the provider
     * @param ?string $selector DKIM name, when the owner knows it
     * @return list<array{key: string, label: string, state: 'ok'|'warning'|'missing', found: ?string, advice: string, record: ?array{type: string, name: string, value: string}}>
     */
    public function check(string $domain, string $host, ?string $selector): array
    {
        $provider = self::PROVIDERS[implode('.', array_slice(explode('.', $host), -2))] ?? null;
        return [$this->spf($domain, $provider), $this->dkim($domain, $provider, $selector), $this->dmarc($domain)];
    }

    private function spf(string $domain, ?array $provider): array
    {
        $found = array_values(preg_grep('/^v=spf1(\s|$)/i', $this->txt($domain)));
        $include = $provider['spf'] ?? null;
        $result = static fn (string $state, string $advice, ?string $value = null): array => [
            'key' => 'spf', 'label' => 'SPF: who may send for this domain', 'state' => $state, 'found' => $found === [] ? null : implode("\n", $found), 'advice' => $advice,
            'record' => $value === null ? null : ['type' => 'TXT', 'name' => $domain, 'value' => $value],
        ];
        if ($found === []) {
            return $include === null
                ? $result('missing', 'There is no SPF entry. Ask your e-mail provider for the text and add it as a TXT entry where you manage the domain.')
                : $result('missing', 'There is no SPF entry, so many mailboxes will treat your mails as spam. Add this one where you manage the domain.', "v=spf1 include:$include ~all");
        }
        if (count($found) > 1) {
            return $result('warning', 'There are several SPF entries. Only one is allowed, otherwise all of them are ignored. Join them into a single entry.');
        }
        if ($include !== null && !str_contains(strtolower($found[0]), $include)) {
            $value = preg_match('/\s[~?+-]?all\s*$/i', $found[0]) ? preg_replace('/\s+([~?+-]?all)\s*$/i', " include:$include $1", $found[0]) : "$found[0] include:$include ~all";
            return $result('warning', 'The SPF entry does not name your mail server. Replace it with this one, unless your provider shows you another text.', $value);
        }
        return $result('ok', $include === null ? 'There is one SPF entry. Check with your provider that it covers this mail server.' : 'Your mail server is allowed to send for this domain.');
    }

    private function dkim(string $domain, ?array $provider, ?string $selector): array
    {
        $names = $selector !== null ? [$selector] : ($provider['dkim'] ?? self::COMMON);
        $found = null;
        foreach ($names as $name) {
            foreach ($this->txt("$name._domainkey.$domain") as $text) {
                if (preg_match('/(?:^|;)\s*p=[A-Za-z0-9+\/]/', $text)) {
                    $found ??= "$name._domainkey.$domain";
                }
            }
        }
        $advice = match (true) {
            $found !== null => 'Your mails carry a signature that others can check.',
            $selector !== null => "There is no key under the name \"$selector\". Compare the name with the one your provider shows.",
            default => 'We found no DKIM key' . ($names === [] ? '. This provider gives every account its own names' : ' under the usual names of your provider') . '. Switch DKIM on in the panel of your e-mail provider and add the entries it shows you. If you have done that, enter the name (selector) above and look again.',
        };
        return ['key' => 'dkim', 'label' => 'DKIM: signature on every mail', 'state' => $found !== null ? 'ok' : ($selector === null && $provider !== null && $names !== [] ? 'missing' : 'warning'), 'found' => $found, 'advice' => $advice, 'record' => null];
    }

    private function dmarc(string $domain): array
    {
        $found = array_values(preg_grep('/^v=DMARC1\b/i', $this->txt("_dmarc.$domain")))[0] ?? null;
        $isWatching = $found !== null && preg_match('/;\s*p=none\b/i', $found) === 1;
        return [
            'key' => 'dmarc', 'label' => 'DMARC: what happens to forged mails', 'state' => $found === null ? 'missing' : 'ok', 'found' => $found,
            'advice' => match (true) {
                $found === null => 'Gmail and Yahoo ask for this entry from shops that send many mails. Start with this one: it changes nothing yet and only asks for reports.',
                $isWatching => 'The entry is there and only watches. When SPF and DKIM have been fine for some weeks, change p=none to p=quarantine, so that forged mails go to spam.',
                default => 'Forged mails in your name are kept out.',
            },
            'record' => $found === null ? ['type' => 'TXT', 'name' => "_dmarc.$domain", 'value' => "v=DMARC1; p=none; rua=mailto:postmaster@$domain"] : null,
        ];
    }

    /** @return list<string> */
    private function txt(string $name): array
    {
        if ($this->lookup !== null) {
            return ($this->lookup)($name);
        }
        // A CNAME on the way is followed by the DNS server; long texts come in pieces.
        return array_values(array_filter(array_map(static fn (array $record): string => implode('', $record['entries'] ?? [$record['txt'] ?? '']), @dns_get_record($name, DNS_TXT) ?: [])));
    }
}
