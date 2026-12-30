<?php
declare(strict_types=1);

namespace Gimt\Seo\Overview;

use Gimt\Core\Db;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Indexing\States;
use Gimt\Seo\Job;
use Gimt\Seo\ProductData;
use Gimt\Seo\Tables;
use Gimt\Support\IndexNow;

/** "What to do next": everything the suite has found, as a list of single steps, the ones with the largest effect first. */
final class Tasks
{
    private const AUDIT_PROBLEMS = 6;
    private const SLOW = 50;
    private const FAST = 90;
    private const VITALS = ['lcp' => 'The main part of the pages appears late', 'inp' => 'The pages react slowly to a tap', 'cls' => 'The pages jump while they load'];
    /** Problems without a list of pages. */
    private const OF_THE_SHOP = ['robots_missing', 'sitemap_missing', 'no_https'];
    private const ORDER = ['high' => 0, 'medium' => 1, 'low' => 2];

    /** @var list<array{code: string, area: string, title: string, why: string, href: string, effect: string, count: ?int}> */
    private array $tasks = [];

    /**
     * @param array $data parts of SeoOverview
     * @return list<array> SeoTask[]
     */
    public static function from(array $data): array
    {
        $list = new self();
        $list->audit($data);
        $list->search($data);
        $list->links($data);
        $list->content();
        $list->speed($data);
        usort($list->tasks, static fn (array $a, array $b): int => self::ORDER[$a['effect']] <=> self::ORDER[$b['effect']]);
        return $list->tasks;
    }

    private function audit(array $data): void
    {
        if (!$data['robots']['is_open']) {
            $this->add('robots_closed', 'technology', 'Open robots.txt for Google', 'The file forbids Google to read the shop, so no page can be found.', '/admin/seo/files/robots', 'high');
        }
        if ($data['audit'] === null && $data['running'] === null) {
            $this->add('first_audit', 'technology', 'Check the shop for the first time', 'The check opens every page like a search engine does and shows what to improve.', '/admin/seo/audit', 'high');
        }
        foreach (array_slice($data['problems'], 0, self::AUDIT_PROBLEMS) as $problem) {
            $this->add("audit_{$problem['code']}", 'technology', $problem['title'], $problem['why'], in_array($problem['code'], self::OF_THE_SHOP, true) ? '/admin/seo/audit' : "/admin/seo/audit/pages?problem={$problem['code']}", $problem['severity'], $problem['count']);
        }
    }

    private function search(array $data): void
    {
        if (SearchConsole::connected() === null) {
            $this->add('connect_search', 'visibility', 'Connect Google Search Console', 'Only Google knows how often the shop is shown, for which words, and which pages are in its index. The connection is free.', '/admin/seo/search', $data['is_public'] ? 'high' : 'low');
            return;
        }
        foreach (Tables::has('seo_jobs') ? ['rankings', 'indexing'] : [] as $name) {
            $message = Job::find($name)->describe()['message'];
            if ($message !== null) {
                $this->add("job_$name", 'visibility', $name === 'rankings' ? 'The rankings could not be fetched' : 'The check of the index is waiting', $message, "/admin/seo/$name", 'medium');
            }
        }
        $rankings = $data['rankings'];
        if ($rankings === null) {
            $this->add('first_words', 'visibility', 'Choose the search words you want to follow', 'Then you see every day on which place Google shows the shop for them. Words that already bring visitors are suggested.', '/admin/seo/rankings', 'medium');
        } else {
            $rankings['near'] === 0 || $this->add('words_near', 'visibility', 'Bring search words onto the first places', 'For these words the shop stands just below the places most people click. A better title and text often move it up.', '/admin/seo/rankings?state=near', 'medium', $rankings['near']);
            $rankings['warnings'] === 0 || $this->add('words_page', 'visibility', 'Google shows another page than expected', 'For these words Google changed the page, or does not show the one you wanted. Two pages may compete with each other.', '/admin/seo/rankings?state=warning', 'low', $rankings['warnings']);
        }
        foreach ($data['indexing']['states'] ?? [] as $state) {
            if ($state['severity'] !== null) {
                $this->add("index_{$state['state']}", 'visibility', States::ALL[$state['state']][1], "{$state['meaning']} {$state['fix']}", "/admin/seo/indexing?state={$state['state']}", $state['severity'], $state['count']);
            }
        }
    }

    private function links(array $data): void
    {
        $data['broken']['backlinks'] === 0 || $this->add('links_missing', 'links', 'Other websites link to pages that no longer exist', 'Their visitors end in a dead end, and the link does not count for the shop. A redirect brings both back.', '/admin/seo/backlinks/links?state=missing', 'high', $data['broken']['backlinks']);
        $data['misses']['addresses'] === 0 || $this->add('misses', 'links', 'Visitors open addresses that do not exist', 'Send them to the page they were looking for.', '/admin/seo/redirects', 'medium', $data['misses']['addresses']);
    }

    private function content(): void
    {
        $counts = ProductData::counts();
        $missing = $counts['products_missing_description'];
        $missing === 0 || $this->add('product_descriptions', 'content', 'Describe your products', 'A product without a description is hardly found, because Google does not know what it offers.', '/admin/seo#product-data', 'medium', $missing);
        $counts['products_missing_image'] === 0 || $this->add('product_images', 'content', 'Add pictures to your products', 'Google shows products with pictures in its results; without one the product is left out there.', '/admin/seo#product-data', 'medium', $counts['products_missing_image']);
        $counts['products_missing_isbn'] === 0 || $this->add('product_isbn', 'content', 'Enter the ISBN of your books', 'Many people search for a book by its number, and Google uses it to recognise the book.', '/admin/isbn?problem=missing', 'medium', $counts['products_missing_isbn']);
        $empty = Db::value("SELECT COUNT(*) FROM categories WHERE is_active = 1 AND COALESCE(description, '') = '' AND COALESCE(seo_description, '') = ''");
        $empty === 0 || $this->add('category_texts', 'content', 'Describe your categories', 'Category pages answer general searches such as "school books". A short text tells Google what they contain.', '/admin/categories', 'low', $empty);
    }

    private function speed(array $data): void
    {
        $score = $data['scores']['speed'];
        if ($score !== null && $score < self::FAST) {
            $this->add('speed', 'speed', 'Make the pages faster', "On a phone the speed test gives $score of 100 points on average. The advice for each page is sorted by the time it saves.", '/admin/seo/speed', $score < self::SLOW ? 'high' : 'medium');
        } elseif ($score === null && $data['is_public'] && Google::pageSpeedKey() === '') {
            $this->add('speed_key', 'speed', 'Enter a key for speed tests', 'With it Google tests the pages every week and tells what your visitors measure.', '/admin/seo/speed', 'low');
        }
        foreach ($data['vitals']['metrics'] ?? [] as $metric) {
            if ($metric['rating'] !== 'good') {
                $this->add("vitals_{$metric['name']}", 'speed', self::VITALS[$metric['name']], 'Your visitors measured this with their own phones. Google uses these numbers for its ranking.', '/admin/seo/speed', $metric['rating'] === 'poor' ? 'high' : 'medium');
            }
        }
        if ($data['is_public'] && !IndexNow::enabled()) {
            $this->add('indexnow', 'visibility', 'Tell Bing about changes at once', 'With an IndexNow key new and changed pages are sent to Bing and others within a minute.', '/admin/seo/indexnow', 'low');
        }
    }

    private function add(string $code, string $area, string $title, string $why, string $href, string $effect, ?int $count = null): void
    {
        $this->tasks[] = compact('code', 'area', 'title', 'why', 'href', 'effect', 'count');
    }
}
