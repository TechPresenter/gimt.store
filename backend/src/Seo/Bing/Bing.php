<?php
declare(strict_types=1);

namespace Gimt\Seo\Bing;

use Gimt\Core\Config;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Seo\Site;
use Gimt\Support\Integrations;
use RuntimeException;

/** Bing Webmaster Tools with the owner's API key. The key stands in the address of every request, so addresses are never logged. */
final class Bing
{
    private const TIMEOUT = 30;
    /** InvalidUrl and NotFound: Bing has nothing about this address. */
    private const UNKNOWN = [7, 11];

    private function __construct(#[\SensitiveParameter] private readonly string $key, public readonly string $site)
    {
    }

    /** Null without a key; its site is '' until the check has found the shop. */
    public static function connected(): ?self
    {
        ['config' => $config, 'secrets' => $secrets] = Integrations::get('bing');
        return ($secrets['api_key'] ?? '') === '' ? null : new self($secrets['api_key'], $config['site'] ?? '');
    }

    /** @return list<array{url: string, is_verified: bool}> the websites of the account */
    public function sites(): array
    {
        return array_map(static fn (array $site): array => ['url' => (string) ($site['Url'] ?? ''), 'is_verified' => (bool) ($site['IsVerified'] ?? false)], self::rows($this->call('GetUserSites', [])));
    }

    /** The website of this shop among those of the account, a verified one first. */
    public static function own(array $sites): ?array
    {
        $own = array_values(array_filter($sites, static fn (array $site): bool => in_array(strtolower((string) parse_url($site['url'], PHP_URL_HOST)), Site::hosts(), true)));
        usort($own, static fn (array $a, array $b): int => $b['is_verified'] <=> $a['is_verified']);
        return $own[0] ?? null;
    }

    /**
     * Pages of the shop that other websites link to.
     *
     * @param int $page from 0
     * @return array{pages: list<string>, total: int} total = number of result pages
     */
    public function linkedPages(int $page): array
    {
        $answer = $this->call('GetLinkCounts', ['siteUrl' => $this->site, 'page' => $page]);
        return ['pages' => array_values(array_filter(array_map('strval', array_column(self::rows($answer['Links'] ?? []), 'Url')), 'strlen')), 'total' => (int) ($answer['TotalPages'] ?? 0)];
    }

    /** @return array{links: list<array{url: string, anchor: string}>, total: int} the links to one page of the shop */
    public function links(string $target, int $page): array
    {
        // Microsoft's example sends this one value as JSON text, with quotes.
        $answer = $this->call('GetUrlLinks', ['siteUrl' => $this->site, 'link' => json_encode($target, JSON_THROW_ON_ERROR), 'page' => $page]);
        return [
            'links' => array_map(static fn (array $row): array => ['url' => (string) ($row['Url'] ?? ''), 'anchor' => (string) ($row['AnchorText'] ?? '')], self::rows($answer['Details'] ?? [])),
            'total' => (int) ($answer['TotalPages'] ?? 0),
        ];
    }

    /** @return array what stands under "d" */
    private function call(string $method, array $parameters): array
    {
        try {
            $answer = Http::request('GET', Config::str('bing.api') . "/$method?" . http_build_query($parameters + ['apikey' => $this->key]), timeout: self::TIMEOUT);
        } catch (RuntimeException) {
            throw new BingException('Bing did not answer. Check the internet connection of the server and try again.');
        }
        $data = is_array($answer['json']) ? $answer['json'] : [];
        if ($answer['status'] === 200 && array_key_exists('d', $data)) {
            return is_array($data['d']) ? $data['d'] : [];
        }
        $code = (int) ($data['ErrorCode'] ?? 0);
        if (in_array($code, self::UNKNOWN, true)) {
            return [];
        }
        $isLimit = in_array($code, [4, 5], true) || $answer['status'] === 429;
        Logger::warning('Bing refused a request', ['method' => $method, 'status' => $answer['status'], 'code' => $code]);
        throw new BingException(match (true) {
            $code === 3 => 'Bing does not accept this key. Copy it again from Bing Webmaster Tools → Settings → API access.',
            $isLimit => 'Bing allows no more requests at the moment. Try again later.',
            $code === 6 => 'Bing has blocked this account. Sign in to Bing Webmaster Tools to see why.',
            in_array($code, [13, 14], true) => 'This Bing account may not see the website of the shop. Add and verify it in Bing Webmaster Tools.',
            $answer['status'] >= 500 => 'Bing has a problem at the moment. Try again in a few minutes.',
            default => 'Bing gave an answer that cannot be read (' . ($code > 0 ? "code $code" : "status {$answer['status']}") . ').',
        }, $answer['status'], $isLimit);
    }

    /** @return list<array> */
    private static function rows(array $rows): array
    {
        return array_values(array_filter($rows, 'is_array'));
    }
}
