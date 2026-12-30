<?php
declare(strict_types=1);

namespace Gimt\Seo\Indexing;

use Gimt\Seo\Site;

/** What Google's answer about a page means for the owner, and what to do about it. */
final class States
{
    /** state => [severity or null when nothing has to be done, title, what it means, what to do, page of the panel] */
    public const ALL = [
        'indexed' => [null, 'In the index', 'Google knows the page and can show it.', '', null],
        'blocked' => ['high', 'Blocked by robots.txt', 'The file robots.txt forbids Google to read this page.', 'Remove the rule for this address from robots.txt.', '/admin/seo/files/robots'],
        'missing' => ['high', 'Page not found', 'The page did not exist when Google opened it.', 'Open the page. If it works, wait for Google’s next visit. If not, publish it again or redirect its address to a page that fits.', '/admin/seo/redirects/redirects'],
        'server_error' => ['high', 'Server error', 'The server answered Google with an error.', 'Open the page. If it works, check it again here in some days. If it does not, send the address to your developer or hosting company.', '/admin/seo/audit/pages?problem=page_error'],
        'no_access' => ['high', 'Google was turned away', 'The server refused to show the page to Google.', 'Ask your hosting company whether a firewall or a password keeps Google out.', null],
        'redirect_error' => ['high', 'The redirect does not work', 'The address leads on to another one, and Google does not arrive anywhere.', 'Open Redirects and correct the entry for this address.', '/admin/seo/redirects/redirects'],
        'looks_empty' => ['high', 'Looks like an empty page', 'The page opens, but Google takes it for a “not found” page, because there is hardly anything on it.', 'Add products or a useful text, or redirect the address to a page that fits.', '/admin/seo/audit/pages?problem=thin_content'],
        'hidden' => ['medium', 'Asks not to be shown', 'When Google read the page, it was marked “noindex”.', 'If it should be found, switch “Hide from search engines” off in the meta editor. If you have done that already, wait for Google’s next visit.', '/admin/seo/meta?state=hidden'],
        'other_page' => ['medium', 'Google shows another page instead', 'Google thinks that this page says the same as another one, and shows only the other one.', 'Compare it with the page that Google chose. If both are needed, give each its own title and text. If not, redirect one to the other.', '/admin/seo/meta'],
        'unused' => ['medium', 'Read, but not taken into the index', 'Google has read the page and decided not to show it for now. Often the text is short or much like other pages.', 'Write a useful text of your own for it, and link to it from other pages.', '/admin/seo/meta'],
        'unseen' => ['low', 'Not visited yet', 'Google has not read the page so far. New pages often wait for days or weeks.', 'Submit the sitemap to Google, and link to the page from a category, a collection or an article.', '/admin/seo/links'],
        'refused' => ['low', 'Google cannot check this address', 'Google did not accept the address. Usually it does not belong to the website that is chosen in the Google settings.', 'Check which website is chosen for Search Console.', '/admin/seo/search'],
        'waiting' => [null, 'Not checked yet', 'Google has not been asked about this page yet. Some pages are checked every day.', '', null],
    ];

    /**
     * Decides by the fixed values of the answer. Google's own sentence (coverage) is only shown: its wording is not
     * documented and may change.
     *
     * @param array $result from SearchConsole::inspect()
     */
    public static function of(array $result, string $path): string
    {
        return match (true) {
            in_array($result['verdict'], ['PASS', 'PARTIAL'], true) => 'indexed',
            in_array($result['indexing'], ['BLOCKED_BY_META_TAG', 'BLOCKED_BY_HTTP_HEADER'], true) => 'hidden',
            $result['robots'] === 'DISALLOWED', $result['fetch'] === 'BLOCKED_ROBOTS_TXT', $result['indexing'] === 'BLOCKED_BY_ROBOTS_TXT' => 'blocked',
            $result['fetch'] === 'NOT_FOUND' => 'missing',
            $result['fetch'] === 'SOFT_404' => 'looks_empty',
            in_array($result['fetch'], ['ACCESS_DENIED', 'ACCESS_FORBIDDEN', 'BLOCKED_4XX'], true) => 'no_access',
            in_array($result['fetch'], ['SERVER_ERROR', 'INTERNAL_CRAWL_ERROR'], true) => 'server_error',
            $result['fetch'] === 'REDIRECT_ERROR' => 'redirect_error',
            $result['fetch'] === 'INVALID_URL' => 'refused',
            $result['google_canonical'] !== null && Site::path($result['google_canonical']) !== $path => 'other_page',
            $result['crawled_at'] !== null => 'unused',
            default => 'unseen',
        };
    }

    /** @return array{state: string, severity: ?string, title: string, meaning: string, fix: string, href: ?string} */
    public static function describe(string $state): array
    {
        [$severity, $title, $meaning, $fix, $href] = self::ALL[$state];
        return compact('state', 'severity', 'title', 'meaning', 'fix', 'href');
    }
}
