<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Seed\Dice;
use Gimt\Seo\Audit\Report;
use Gimt\Seo\Audit\Rules;
use Gimt\Seo\FieldData;
use Gimt\Seo\Google\ChromeReport;
use Gimt\Seo\Indexing\Inspector;
use Gimt\Seo\Indexing\States;
use Gimt\Seo\SpeedTests;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Integrations;

/**
 * Believable SEO data for pictures and for tests of the interface. Replaces what is there:
 *
 *   DB_NAME=gimtstore_test_panel php tests/seo_sample.php [seed=7]
 *
 * Fills site checks with their history, followed words with 200 days, daily totals of Search Console, the index state of
 * every page of the sitemap, links on invented websites, measurements of Chrome, speed tests, missing addresses and
 * redirects. The same seed gives the same numbers, seen from today. The database needs the sample products.
 *
 * The panel reads all of this without a connection. When GOOGLE_API and BING_API point to this computer, invented keys
 * are saved, too: the panel then looks connected. The public key goes to the file STUB_KEY, for seo_google_stub.php.
 * Without them such keys are removed, so that no button can send them to a real service.
 */
final class SampleSeo
{
    private const DAYS = 200;
    /** Google finishes a day after two days. */
    private const OPEN_DAYS = 2;
    private const GONE = ['/product/ncert-physics-class-12-2024', '/category/books-textbooks/old-syllabus', '/blog/board-exam-dates-2025'];
    private const MOVED = ['/product/lucent-gk' => '/product/lucents-general-knowledge-2026', '/category/school-books' => '/category/books-textbooks/school-books'];

    /** Pages that did not open in the last check, with their answer. */
    private const FAILED = ['/author/rajiv-ahir' => 404, '/product/general-knowledge-2026' => 500];

    /** Problems on pages of the site check: code => how many pages */
    private const FLAWS = ['description_missing' => 118, 'thin' => 96, 'image_alt' => 74, 'image_unsized' => 17, 'jsonld_advice' => 190, 'jsonld_error' => 26, 'og_missing' => 60, 'heading_order' => 12, 'h1_multiple' => 4, 'slowish' => 150, 'slow' => 34, 'title_same' => 22, 'link_gone' => 15, 'link_moved' => 19, 'orphan' => 14];

    /** search word, tag, wanted page, place 200 days ago, place now, impressions a day, page that is shown instead of the wanted one, created days ago */
    private const WORDS = [
        ['gimt store', 'Brand', '/', 1.6, 1.0, 14], ['gimt books', 'Brand', '/', 2.8, 1.3, 6], ['gimt publications', 'Brand', '/brand/gimt-publications', 4.1, 1.7, 4],
        ['ncert books class 10', 'School', '/class/class-10', 19, 6.2, 31], ['ncert mathematics class 10', 'School', '/product/ncert-mathematics-class-10', 13, 3.1, 22], ['ncert physics class 12', 'School', '/product/ncert-physics-class-12', 11, 2.4, 27],
        ['ncert chemistry class 12', 'School', '/product/ncert-chemistry-class-12', 14, 5.2, 18], ['ncert biology class 12', 'School', '/product/ncert-biology-class-12', 15, 7.9, 17], ['class 10 science book', 'School', '/product/ncert-science-class-10', 23, 12.5, 26],
        ['class 9 books', 'School', '/class/class-9', 34, 16.4, 12], ['class 11 physics book', 'School', '/product/ncert-physics-class-11', 15, 19.1, 10], ['class 8 science curiosity', 'School', '/product/ncert-curiosity-science-class-8', 12, 4.4, 9],
        ['school books online', 'School', '/category/books-textbooks/school-books', 41, 24, 44], ['cbse books online', 'School', null, 36, 22.4, 24], ['icse class 10 books', 'School', null, 52, 41, 7],
        ['oswaal question bank class 10', 'School', '/brand/oswaal', 24, 9.6, 15], ['class 12 maths book', 'School', '/product/ncert-mathematics-class-12', 18, 8.6, 20], ['rs aggarwal class 10', 'School', null, 27, 18.2, 11],
        ['upsc books', 'Exams', '/exam/upsc', 38, 15.2, 47], ['indian polity laxmikanth', 'Exams', '/product/indian-polity-m-laxmikanth', 16, 8.3, 52], ['ssc cgl books', 'Exams', '/exam/ssc', 27, 11.8, 33],
        ['lucent gk 2026', 'Exams', '/product/lucents-general-knowledge-2026', 9, 1.8, 38], ['lucent general knowledge', 'Exams', '/product/lucents-general-knowledge-2026', 13, 3.9, 29], ['quantitative aptitude book', 'Exams', '/product/quantitative-aptitude-all-exams', 21, 8.8, 21],
        ['ctet paper 1 book', 'Exams', '/product/ctet-paper-i-guide-classes-1-to-5', 19, 7.1, 13], ['railway group d practice set', 'Exams', '/product/rrb-group-d-25-practice-sets', 20, 10.7, 16], ['rrb ntpc book 2026', 'Exams', '/product/rrb-ntpc-exam-guide-2026', 24, 13.9, 14],
        ['nda entrance book', 'Exams', '/product/nda-and-na-entrance-exam-pathfinder', 17, 9.2, 8], ['ibps po book', 'Exams', '/product/ibps-po-and-clerk-complete-guide-2026', 18, 20.6, 12], ['ugc net paper 1 book', 'Exams', '/product/nta-ugc-net-set-jrf-paper-1', 15, 6.6, 10],
        ['ncert books for upsc', 'Exams', '/exam/upsc', 14, 4.9, 35, '/blog/ncert-books-for-upsc-prelims'], ['neet biology book', 'Exams', '/exam/medical', 45, 33, 9, '/product/ncert-biology-class-12'], ['reasoning book for competitive exams', 'Exams', null, 26, 14.8, 11],
        ['geometry box', 'Stationery', '/category/school-college-stationery/geometry-boxes', 44, 27, 19], ['a4 sketchbook', 'Stationery', '/product/hardbound-sketchbook-a4-100-pages', 20, 8.1, 9], ['camlin poster colours', 'Stationery', '/product/camlin-poster-colours-12-10-ml', 13, 5.5, 8],
        ['triangular colour pencils', 'Stationery', '/product/faber-castell-triangular-colour-pencils-24-shades', 11, 3.3, 7], ['brush pens 36 colours', 'Stationery', '/product/dual-tip-brush-pens-36-colours', 16, 11.4, 6], ['acrylic paint set', 'Stationery', null, 39, 29, 13],
        ['warli painting kit', 'Stationery', '/product/warli-painting-kit-with-terracotta-plates', 10, 2.9, 5], ['dot mandala kit', 'Stationery', '/product/dot-mandala-painting-kit', 12, 2.2, 5], ['scientific calculator', 'Stationery', '/category/educational-electronics/scientific-calculators', 58, 46, 22],
        ['robotics kit for kids', '', '/category/stem-educational-kits/robotics-kits', 35, 17.7, 14, null, 95], ['science experiment kit', '', '/category/stem-educational-kits/science-experiment-kits', 31, 21.3, 12, null, 95],
        ['books for competitive exams', '', null, 33, 14.6, 30, '/category/books-textbooks/competitive-exam-books', 60], ['study timetable for students', '', '/blog/study-timetable-you-will-follow', 16, 5.9, 41, null, 60],
        ['last 30 days before board exams', '', '/blog/last-30-days-before-board-exams', 12, 3.6, 18, null, 60], ['how to choose a school bag', '', '/blog/how-to-choose-a-school-bag', 18, 9.9, 9, null, 40],
        ['bookshop near me', '', null, null, null, 0, null, 40], ['second hand books online', '', null, null, null, 0, null, 40],
        ['cuet books 2027', 'Exams', '/exam/other-exams', null, null, null, null, 0], ['class 12 accountancy book', 'School', null, null, null, null, null, 0],
    ];

    /** website, page with the link, words of the link, page of the shop ('' = not known yet), kind, source, state, first seen days ago */
    private const LINKS = [
        ['patna-tutors.example', '/links/books', 'GIMT.Store', '/', 'follow', 'google', 'live', 410], ['examprep.example', '/upsc/best-books-2026', 'Indian Polity by Laxmikanth', '/product/indian-polity-m-laxmikanth', 'follow', 'google', 'live', 240],
        ['examprep.example', '/ssc/cgl-book-list', 'SSC CGL guide', '/product/ssc-cgl-complete-guide-2026', 'follow', 'google', 'live', 150], ['examprep.example', '/railway/group-d-books', '25 practice sets', '/product/rrb-group-d-25-practice-sets', 'follow', 'bing', 'live', 24],
        ['school-library-blog.example', '/2026/08/ncert-class-10', 'NCERT Mathematics Class 10', '/product/ncert-mathematics-class-10', 'follow', 'google', 'live', 132], ['school-library-blog.example', '/2026/11/where-to-buy', 'gimt.store', '/shop', 'follow', 'google', 'live', 38],
        ['study-circle.example', '/forum/thread-1872', 'here', '/product/ncert-physics-class-12', 'ugc', 'google', 'live', 96], ['study-circle.example', '/forum/thread-2044', 'cheapest I found', '/product/lucents-general-knowledge-2026', 'ugc', 'visits', 'live', 17],
        ['study-circle.example', '/forum/thread-1650', 'NCERT Physics', '/product/ncert-physics-class-12-2024', 'ugc', 'google', 'live', 201], ['teachers-of-bihar.example', '/resources', 'School books with delivery in Bihar', '/category/books-textbooks/school-books', 'follow', 'google', 'live', 305],
        ['teachers-of-bihar.example', '/news/book-fair', 'GIMT', '/about', 'follow', 'google', 'live', 74], ['stationery-lovers.example', '/reviews/dual-tip-brush-pens', 'Dual tip brush pens', '/product/dual-tip-brush-pens-36-colours', 'sponsored', 'google', 'live', 61],
        ['stationery-lovers.example', '/gift-guide', 'Dot mandala painting kit', '/product/dot-mandala-painting-kit', 'nofollow', 'google', 'live', 29], ['craft-corner.example', '/warli-for-beginners', 'Warli painting kit', '/product/warli-painting-kit-with-terracotta-plates', 'follow', 'google', 'live', 118],
        ['craft-corner.example', '/mandala-patterns', 'this kit', '/product/dot-mandala-painting-kit', 'follow', 'bing', 'live', 12], ['robotics-club-gaya.example', '/what-we-use', 'robotics kits', '/category/stem-educational-kits/robotics-kits', 'follow', 'google', 'live', 88],
        ['ncert-notes.example', '/class-12/physics', 'Buy the printed book', '/product/ncert-physics-class-12', 'follow', 'google', 'live', 260], ['ncert-notes.example', '/class-12/chemistry', 'Buy the printed book', '/product/ncert-chemistry-class-12', 'follow', 'google', 'live', 260],
        ['ncert-notes.example', '/class-12/biology', 'Buy the printed book', '/product/ncert-biology-class-12', 'follow', 'google', 'live', 258], ['ncert-notes.example', '/class-10/science', 'Buy the printed book', '/product/ncert-science-class-10', 'follow', 'google', 'live', 190],
        ['college-freshers.example', '/hostel-checklist', 'college essentials', '/collection/college-essentials', 'follow', 'file', 'live', 143], ['college-freshers.example', '/btech-first-year-books', 'Higher Engineering Mathematics', '/author/bs-grewal', 'follow', 'file', 'live', 143],
        ['parents-of-patna.example', '/school-bags', 'How to choose a school bag', '/blog/how-to-choose-a-school-bag', 'follow', 'google', 'live', 55], ['parents-of-patna.example', '/back-to-school', 'Back to school', '/collection/back-to-school', 'follow', 'google', 'live', 169],
        ['career-guide.example', '/ctet/books', 'CTET Paper I guide', '/product/ctet-paper-i-guide-classes-1-to-5', 'nofollow', 'google', 'live', 47], ['career-guide.example', '/nda/how-to-prepare', 'NDA Pathfinder', '/product/nda-and-na-entrance-exam-pathfinder', 'nofollow', 'google', 'live', 9],
        ['daily-gk.example', '/book-of-the-year', 'Lucent’s General Knowledge', '/product/lucents-general-knowledge-2026', 'follow', 'google', 'live', 5], ['daily-gk.example', '/old-syllabus', 'old syllabus books', '/category/books-textbooks/old-syllabus', 'follow', 'google', 'live', 220],
        ['hindi-pathshala.example', '/kitabein', 'एनसीईआरटी की किताबें', '/brand/ncert', 'follow', 'google', 'live', 83], ['bookclub-delhi.example', '/meetups/december', 'GIMT.Store', '/', 'follow', 'hand', 'live', 3],
        ['exam-dates.example', '/boards/2025', 'Board exam dates', '/blog/board-exam-dates-2025', 'follow', 'google', 'live', 330], ['timetable-tips.example', '/seven-ideas', 'a timetable you will follow', '/blog/study-timetable-you-will-follow', 'follow', 'google', 'live', 21],
        ['teachers-of-bihar.example', '/bulk-orders-for-schools', 'bulk orders', '/bulk-order', 'follow', 'google', 'live', 66], ['science-at-home.example', '/experiments/volcano', 'science experiment kit', '/category/stem-educational-kits/science-experiment-kits', 'follow', 'google', 'live', 35],
        ['coupon-hunter.example', '/stores/gimt', 'GIMT coupons', '/offers', 'nofollow', 'bing', 'live', 104], ['price-check.example', '/geometry-boxes', 'GIMT.Store', '/category/school-college-stationery/geometry-boxes', 'nofollow', 'bing', 'live', 77],
        ['upsc-diary.example', '/prelims/ncert-list', 'NCERT books for UPSC', '/blog/ncert-books-for-upsc-prelims', 'follow', 'google', 'live', 14], ['upsc-diary.example', '/economy', 'Indian Economy', '/product/indian-economy-ramesh-singh', 'follow', 'google', 'live', 92],
        ['examprep.example', '/banking/books-2024', 'Banking awareness', '/product/banking-and-financial-awareness-2026', 'follow', 'google', 'lost', 380, 'The page with the link no longer exists.', 11], ['study-circle.example', '/forum/thread-1201', 'this shop', '/', 'ugc', 'google', 'lost', 290, 'The page exists, but the link was taken out.', 20],
        ['old-school-forum.example', '/t/553', 'NCERT books', '/brand/ncert', 'follow', 'google', 'lost', 400, 'The page with the link no longer exists.', 71], ['stationery-lovers.example', '/summer-sale', 'summer sale', '/offers', 'sponsored', 'google', 'lost', 210, 'The page links to /collection/discount-store of the shop now.', 98],
        ['craft-corner.example', '/best-canvas-boards', 'canvas boards', '/product/canvas-boards-8-10-inch-pack-of-5', 'follow', 'file', 'lost', 175, 'The page exists, but the link was taken out.', 6], ['college-freshers.example', '/laptops', 'accessories', '/category/educational-electronics', 'follow', 'file', 'lost', 160, 'The page with the link no longer exists.', 44],
        ['members-only.example', '/lounge/books', null, '/shop', null, 'google', 'unreachable', 120, 'The website does not let programs read this page (status 403). Open it yourself to look.'], ['daily-gk.example', '/quiz/archive', 'GK book', '/product/general-knowledge-2026', 'follow', 'google', 'unreachable', 187, 'The website has a problem at the moment (status 503).'],
        ['messages.example', '/', null, '/product/lucents-general-knowledge-2026', null, 'visits', 'unreachable', 26, 'Visitors came from this website, but browsers often do not tell from which of its pages.'], ['quiet-library.example', '/catalogue', null, '/shop', null, 'bing', 'unreachable', 64, 'The website asks programs not to open this page (robots.txt), so the link is not checked. Open the page yourself to look.'],
        ['new-reads.example', '/2026/12/exam-season', null, '/exam/ssc', null, 'google', 'waiting', 2], ['new-reads.example', '/2026/12/gifts-for-students', null, '/collection/under-499', null, 'google', 'waiting', 2],
        ['coaching-review.example', '/patna', null, '', null, 'hand', 'waiting', 1], ['maths-made-easy.example', '/rs-aggarwal', 'RS Aggarwal', '/author/rs-aggarwal', null, 'bing', 'waiting', 4],
    ];

    /** missing address => [times opened, page with the link, last seen days ago] */
    private const MISSES = [
        '/product/ncert-physics-class-12-2024' => [84, 'https://study-circle.example/forum/thread-1650', 0], '/product/lucents-general-knowledge-2025' => [61, 'https://www.google.com/', 0], '/category/books-textbooks/old-syllabus' => [37, 'https://daily-gk.example/old-syllabus', 1],
        '/blog/board-exam-dates-2025' => [33, 'https://exam-dates.example/boards/2025', 1], '/product/ssc-cgl-complete-guide-2025' => [26, 'https://www.google.com/', 2], '/exam/upcs' => [19, null, 1], '/category/geometry-boxes' => [17, null, 3], '/product/ncert-mathematics-class-10th' => [14, 'https://www.google.com/', 4],
        '/collections/best-sellers' => [12, null, 2], '/class/10' => [11, null, 5], '/product/indian-polity-laxmikant' => [9, null, 3], '/policies/return' => [8, null, 6], '/product/camlin-water-colours' => [6, null, 9], '/brands/arihant' => [5, null, 12],
        '/author/laxmikanth' => [4, null, 8], '/sale' => [4, null, 15], '/product/physics-class-12-solutions' => [3, null, 11], '/blog/neet-2026-syllabus' => [2, 'https://www.bing.com/', 21],
    ];
    private const IGNORED_MISSES = ['/cart/checkout-old' => [23, null, 30], '/apple-touch-icon-old' => [13, null, 2]];
    private const REDIRECTS = [
        '/product/lucent-gk' => ['/product/lucents-general-knowledge-2026', 301, 214], '/category/school-books' => ['/category/books-textbooks/school-books', 301, 167], '/books' => ['/category/books-textbooks', 301, 96], '/product/upsc-combo' => ['/product/upsc-foundation-combo-polity-economy-and-modern-history', 301, 41],
        '/contact-us' => ['/contact', 301, 38], '/diwali' => ['/offers', 302, 29], '/category/stationery' => ['/category/school-college-stationery', 308, 22], '/exam/ias' => ['/exam/upsc', 301, 17], '/ebook' => ['/ebooks', 301, 9], '/become-vendor' => ['/become-a-vendor', 301, 3],
    ];

    /** p75 of the whole shop on a phone; the pages differ from it by their factor. */
    private const PHONE = ['lcp' => 2780, 'inp' => 165, 'cls' => 0.06, 'fcp' => 1640, 'ttfb' => 710];
    private const ADVICE = [
        ['title' => 'Improve image delivery', 'saving' => 'Est savings of 214 KiB'], ['title' => 'Reduce unused JavaScript', 'saving' => 'Est savings of 118 KiB'], ['title' => 'Render-blocking requests', 'saving' => 'Est savings of 340 ms'],
        ['title' => 'Use efficient cache lifetimes', 'saving' => 'Est savings of 62 KiB'], ['title' => 'Font display', 'saving' => 'Est savings of 50 ms'],
    ];
    private const DAY = 86400;
    private const HOUR = 3600;

    private readonly int $today;
    /** @var array<string, array{path: string, name: string, kind: string}> pages of the sitemap */
    private array $pages = [];
    /** @var array<string, list<string>> page => pages it links to */
    private array $links = [];

    private function __construct(private readonly Dice $dice)
    {
        $this->today = strtotime('today');
        foreach (Sitemap::data() as $kind => $rows) {
            foreach ($rows as $row) {
                $this->pages[$row['path']] = ['path' => $row['path'], 'name' => $row['name'], 'kind' => $kind];
            }
        }
    }

    public static function fill(int $seed): void
    {
        $sample = new self(new Dice($seed));
        $sample->content();
        Db::tx(static function () use ($sample): void {
            foreach (['seo_audits', 'seo_misses', 'redirects', 'seo_speed_tests', 'seo_jobs', 'seo_keywords', 'seo_search_days', 'seo_index_days', 'seo_index_pages', 'seo_backlinks', 'seo_field_data'] as $table) {
                Db::exec("DELETE FROM $table");
            }
            $sample->addresses();
            $sample->searches();
            $sample->backlinks();
            $sample->speed();
            $sample->measurements();
            $sample->jobs();
        });
        $sample->audits();
        $sample->index();
    }

    // ── Site checks ─────────────────────────────────────────

    /** Who links to whom, as the shop does it: lists to products, products to their lists and neighbours. */
    private function content(): void
    {
        $in = Db::all(
            "SELECT CONCAT('/product/', p.slug) AS product, CONCAT('/category/', IF(o.id IS NULL, '', CONCAT(o.slug, '/')), c.slug) AS list FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN categories o ON o.id = c.parent_id
             UNION ALL SELECT CONCAT('/product/', p.slug), CONCAT('/brand/', b.slug) FROM products p JOIN brands b ON b.id = p.brand_id
             UNION ALL SELECT CONCAT('/product/', p.slug), CONCAT('/author/', a.slug) FROM products p JOIN product_authors pa ON pa.product_id = p.id JOIN authors a ON a.id = pa.author_id
             UNION ALL SELECT CONCAT('/product/', p.slug), CONCAT('/', t.type, '/', t.slug) FROM products p JOIN product_terms pt ON pt.product_id = p.id JOIN terms t ON t.id = pt.term_id",
        );
        $lists = [];
        foreach ($in as ['product' => $product, 'list' => $list]) {
            if (isset($this->pages[$product], $this->pages[$list])) {
                $lists[$list][] = $this->links[$list][] = $product;
                $this->links[$product][] = $list;
            }
        }
        foreach ($lists as $products) {
            foreach ($products as $i => $product) {
                array_push($this->links[$product], ...array_slice($products, $i + 1, 3));
            }
        }
        $of = fn (string $kind): array => array_keys(array_filter($this->pages, static fn (array $page): bool => $page['kind'] === $kind));
        $this->links['/'] = [...$of('collections'), ...array_filter($of('categories'), static fn (string $path): bool => substr_count($path, '/') === 2), ...array_slice($of('products'), 0, 24)];
        $this->links['/categories'] = $of('categories');
        $this->links['/brands'] = $of('brands');
        $this->links['/collections'] = $of('collections');
        $this->links['/blog'] = $of('posts');
        $this->links['/exams'] = array_filter($of('terms'), static fn (string $path): bool => str_starts_with($path, '/exam/'));
        $this->links['/shop'] = array_slice($of('products'), 0, 48);
        foreach ([...$of('collections'), ...$of('posts')] as $path) {
            $this->links[$path] = $this->dice->some($of('products'), str_starts_with($path, '/blog/') ? 4 : 24);
        }
        foreach ($of('categories') as $path) {
            $this->links[$path] = [...$this->links[$path] ?? [], ...array_filter($of('categories'), static fn (string $other): bool => dirname($other) === $path)];
        }
    }

    /** Ten older checks with their numbers only, and two with all their pages, which Report evaluates like real ones. */
    private function audits(): void
    {
        $admin = Db::value("SELECT id FROM users WHERE role = 'super_admin' ORDER BY id LIMIT 1");
        $row = fn (int $weeks, ?int $by): array => [
            'status' => 'finished', 'started_by' => $by, 'max_pages' => 1000, 'delay_ms' => 200, 'pages_done' => count($this->pages) - 6 * max(0, $weeks - 1),
            'created_at' => $this->at(7 * $weeks + 1, '03:10'), 'finished_at' => $this->at(7 * $weeks + 1, '03:19'),
        ];
        foreach ([68, 70, 69, 75, 78, 77, 82, 85, 84, 88] as $i => $score) {
            Db::insert('seo_audits', ['score' => $score, 'indexable' => 500 + 6 * $i, 'high' => 44 - 4 * $i, 'medium' => 160 - 11 * $i, 'low' => 420 - 17 * $i, 'problems' => []] + $row(11 - $i, $i === 3 ? $admin : null));
        }
        [$before, $now] = [[], []];
        foreach (self::FLAWS as $flaw => $count) {
            $kinds = ['image_alt' => ['products', 'posts'], 'image_unsized' => ['posts', 'pages', 'collections'], 'jsonld_advice' => ['products'], 'jsonld_error' => ['products'], 'orphan' => ['products'], 'link_gone' => ['posts', 'products'], 'link_moved' => ['posts', 'products', 'pages']][$flaw] ?? null;
            $paths = array_keys(array_filter($this->pages, static fn (array $page): bool => $page['path'] !== '/' && ($kinds === null || in_array($page['kind'], $kinds, true))));
            foreach ($this->dice->some($paths, $count) as $path) {
                $kind = $this->dice->int(1, 10); // seven in ten were there before, two have been solved, one is new
                $kind < 10 && $before[$path][$flaw] = true;
                in_array($kind, [8, 9], true) || $now[$path][$flaw] = true;
            }
        }
        foreach ([[1, $before, 0], [0, $now, $admin]] as [$weeks, $flaws, $by]) {
            $id = Db::insert('seo_audits', ['site' => ['robots' => "User-agent: *\nDisallow: /cart", 'robots_status' => 200, 'sitemap_ok' => true, 'sitemap_urls' => count($this->pages), 'sitemap_files' => ['sitemap.xml' => count($this->pages)]], 'status' => 'crawling'] + $row($weeks, $by ?: null));
            Db::tx(fn () => $this->crawl($id, $flaws, $weeks === 0));
            Report::write($id, true);
            Db::update('seo_audits', ['status' => 'finished'], ['id' => $id]);
        }
    }

    private function crawl(int $audit, array $flaws, bool $isNow): void
    {
        $orphans = array_keys(array_filter($flaws, static fn (array $page): bool => isset($page['orphan'])));
        $rows = $issues = [];
        foreach ($this->pages as $path => $page) {
            if ($isNow && isset(self::FAILED[$path])) {
                $rows[] = $this->page($audit, $path, true, self::FAILED[$path], 640, 4_000);
                continue;
            }
            $flaw = $flaws[$path] ?? [];
            $facts = $this->facts($page, $flaw, $orphans);
            $ms = isset($flaw['slow']) ? $this->dice->int(1850, 3200) : (isset($flaw['slowish']) ? $this->dice->int(820, 1500) : $this->dice->int(140, 700));
            $bytes = $this->dice->int(48_000, 210_000);
            $issues[$path] = Rules::check($facts, ['path' => $path, 'ms' => $ms, 'bytes' => $bytes]);
            $facts['images'] = ['count' => count($facts['images']), 'without_alt' => array_values(array_column(array_filter($facts['images'], static fn (array $image): bool => $image['alt'] === null), 'src'))];
            $rows[] = $this->page($audit, $path, true, 200, $ms, $bytes, ['title' => $facts['title'], 'words' => $facts['words'], 'indexable' => 1, 'facts' => ['canonical_path' => $path] + $facts]);
        }
        foreach (self::GONE as $path) {
            $rows[] = $this->page($audit, $path, false, 404, 180, 9_000);
        }
        foreach (self::MOVED as $path => $to) {
            $rows[] = $this->page($audit, $path, false, 301, 60, 0, ['redirect_to' => $to]);
        }
        Db::insertMany('seo_audit_pages', $rows);
        $ids = Db::pairs('SELECT path, id FROM seo_audit_pages WHERE audit_id = ?', [$audit]);
        $found = [];
        foreach ($issues as $path => $list) {
            foreach ($list as [$code, $detail]) {
                $found[] = ['audit_id' => $audit, 'page_id' => $ids[$path], 'code' => $code, 'detail' => $detail === null ? null : mb_substr($detail, 0, 500)];
            }
        }
        Db::insertMany('seo_audit_issues', $found);
    }

    /** What the check would have read on this page. */
    private function facts(array $page, array $flaw, array $orphans): array
    {
        ['path' => $path, 'name' => $name, 'kind' => $kind] = $page;
        $title = isset($flaw['title_same']) ? 'Books and stationery | GIMT.Store' : match (true) {
            $path === '/' => 'GIMT.Store: books, stationery and learning kits online',
            mb_strlen($name) < 14 => "$name: books and study material | GIMT.Store",
            default => mb_strimwidth($name, 0, 46, '') . ' | GIMT.Store',
        };
        $headings = [['level' => 1, 'text' => $name], ['level' => 2, 'text' => $kind === 'products' ? 'Description' : 'In this section']];
        isset($flaw['h1_multiple']) && $headings[] = ['level' => 1, 'text' => 'Welcome'];
        isset($flaw['heading_order']) && $headings[] = ['level' => 4, 'text' => 'Details'];
        $images = array_map(static fn (int $n): array => ['src' => '/media/' . basename($path === '/' ? 'home' : $path) . "-$n.webp", 'alt' => $n === 2 && isset($flaw['image_alt']) ? null : $name, 'sized' => $n !== 1 || !isset($flaw['image_unsized'])], range(1, $kind === 'products' ? 3 : 8));
        $links = array_diff($this->links[$path] ?? [], $orphans);
        isset($flaw['link_gone']) && $links[] = $this->dice->pick(self::GONE);
        isset($flaw['link_moved']) && $links[] = $this->dice->pick(array_keys(self::MOVED));
        return [
            'title' => $title,
            'titles' => 1,
            'description' => isset($flaw['description_missing']) ? null : "$name at GIMT.Store: honest prices, delivery all over India and easy returns. Order online today.",
            'canonical' => Config::url($path),
            'canonicals' => 1,
            'robots' => '',
            'lang' => 'en-IN',
            'viewport' => true,
            'og' => isset($flaw['og_missing']) ? ['title' => $name] : ['title' => $name, 'description' => $name, 'image' => Config::url('/media/share.webp')],
            'twitter' => 'summary_large_image',
            'headings' => $headings,
            'words' => isset($flaw['thin']) ? $this->dice->int(18, 74) : $this->dice->int(140, 900),
            'links' => array_values(array_unique($links)),
            'menu' => ['/', '/shop', '/categories', '/ebooks', '/exams', '/collections', '/brands', '/offers', '/blog', '/help', '/contact', '/bulk-order', '/become-a-vendor', '/about', '/policies/terms', '/policies/privacy', '/policies/shipping', '/policies/returns', '/partnership'],
            'images' => $images,
            'insecure' => [],
            'types' => $kind === 'products' ? ['Product', 'BreadcrumbList'] : ['BreadcrumbList'],
            'findings' => array_values(array_filter([
                isset($flaw['jsonld_error']) ? ['type' => 'Product', 'level' => 'missing', 'text' => 'Without a picture Google shows no product result.'] : null,
                isset($flaw['jsonld_advice']) ? ['type' => 'Product', 'level' => 'advice', 'text' => 'Add the ISBN or the number of the maker (gtin).'] : null,
            ])),
        ];
    }

    private function page(int $audit, string $path, bool $isInSitemap, int $status, int $ms, int $bytes, array $more = []): array
    {
        return $more + ['audit_id' => $audit, 'path' => $path, 'path_hash' => sha1($path), 'state' => 'done', 'attempts' => 1, 'in_sitemap' => (int) $isInSitemap, 'status' => $status, 'answer_ms' => $ms, 'bytes' => $bytes, 'redirect_to' => null, 'title' => null, 'words' => 0, 'indexable' => 0, 'facts' => null];
    }

    // ── Search Console ──────────────────────────────────────

    /** Followed words with their days, and the totals of the whole shop, which hold a little more than these words. */
    private function searches(): void
    {
        $sums = [];
        foreach (self::WORDS as $word) {
            [$phrase, $tag, $wanted, $first, $last, $shown] = $word;
            [$other, $age] = [$word[6] ?? null, $word[7] ?? 150];
            $isWaiting = $shown === null;
            $id = Db::insert('seo_keywords', ['phrase' => $phrase, 'page' => $wanted, 'tag' => $tag, 'filled_until' => $isWaiting ? null : $this->day(self::OPEN_DAYS), 'created_at' => $isWaiting ? date('Y-m-d H:i:s', time() - 1800) : $this->at($age, '11:20')]);
            if ($isWaiting || $last === null) {
                continue;
            }
            $wave = $this->dice->fraction() * 2 * M_PI;
            $rows = [];
            for ($ago = min(self::DAYS, $age + 90); $ago >= 0; $ago--) {
                $way = 1 - $ago / self::DAYS;
                $place = $first + ($last - $first) * $way ** 0.8;
                $place *= 1 + 0.09 * sin($wave + $ago / 9) * min(1, $place / 4) + $this->near(0.05);
                $impressions = (int) round($shown * (0.28 + 0.22 * $way) * (1 + $this->near(0.35)));
                if ($impressions < 1 || ($last > 40 && $this->dice->chance(25))) { // rare words are not shown every day
                    continue;
                }
                $place = max(1.0, round($place, 2));
                $clicks = min($impressions, (int) floor($impressions * 0.34 / $place ** 1.05 + $this->dice->fraction()));
                // Some words show another page than wanted; words without a wanted page changed it five days ago.
                $page = match (true) {
                    $other === null => $wanted ?? '/shop',
                    $wanted === null => $ago < 5 + self::OPEN_DAYS ? $other : '/exams',
                    default => $ago < 45 || $this->dice->chance(30) ? $other : $wanted,
                };
                $rows[] = ['keyword_id' => $id, 'day' => $this->day($ago), 'clicks' => $clicks, 'impressions' => $impressions, 'position' => $place, 'page' => $page];
                $sums[$ago] = ['clicks' => ($sums[$ago]['clicks'] ?? 0) + $clicks, 'impressions' => ($sums[$ago]['impressions'] ?? 0) + $impressions];
            }
            Db::insertMany('seo_keyword_days', $rows);
        }
        $days = [];
        for ($ago = self::DAYS; $ago >= 1; $ago--) {
            $way = 1 - $ago / self::DAYS;
            $weekend = in_array(date('N', $this->today - $ago * self::DAY), ['6', '7'], true) ? 1.14 : 1.0;
            $open = $ago < self::OPEN_DAYS ? 0.6 : 1; // the last days are not complete
            $days[] = [
                'day' => $this->day($ago),
                'clicks' => (int) round($sums[$ago]['clicks'] * (1.25 + $this->near(0.1)) * $weekend * $open),
                'impressions' => (int) round($sums[$ago]['impressions'] * (1.7 + $this->near(0.12)) * $weekend * $open),
                'position' => round(24 - 8.5 * $way + $this->near(0.9), 2),
                'is_final' => (int) ($ago >= self::OPEN_DAYS),
            ];
        }
        Db::insertMany('seo_search_days', $days);
    }

    /** The sitemap with an answer of Google for almost every page; States decides what it means. */
    private function index(): void
    {
        Inspector::readSitemap();
        $good = ['verdict' => 'PASS', 'coverage' => 'Submitted and indexed', 'robots' => 'ALLOWED', 'indexing' => 'INDEXING_ALLOWED', 'fetch' => 'SUCCESSFUL'];
        $bad = ['verdict' => 'NEUTRAL'] + $good;
        $silent = ['verdict' => 'NEUTRAL', 'robots' => 'ROBOTS_TXT_STATE_UNSPECIFIED', 'indexing' => 'INDEXING_STATE_UNSPECIFIED', 'fetch' => 'PAGE_FETCH_STATE_UNSPECIFIED'];
        $answers = [
            'indexed' => $good, 'unused' => ['coverage' => 'Crawled - currently not indexed'] + $bad, 'other' => ['coverage' => 'Duplicate, Google chose different canonical than user'] + $bad, 'unseen' => ['coverage' => 'Discovered - currently not indexed'] + $silent, 'unknown' => ['coverage' => 'URL is unknown to Google'] + $silent,
            'hidden' => ['coverage' => 'Excluded by ‘noindex’ tag', 'indexing' => 'BLOCKED_BY_META_TAG'] + $bad, 'missing' => ['coverage' => 'Not found (404)', 'fetch' => 'NOT_FOUND'] + $bad, 'empty' => ['coverage' => 'Soft 404', 'fetch' => 'SOFT_404'] + $bad,
            'error' => ['coverage' => 'Server error (5xx)', 'fetch' => 'SERVER_ERROR'] + $bad, 'blocked' => ['coverage' => 'Blocked by robots.txt', 'robots' => 'DISALLOWED', 'fetch' => 'BLOCKED_ROBOTS_TXT'] + $bad,
        ];
        $weights = [
            'products' => ['indexed' => 780, 'unused' => 70, 'unseen' => 50, 'other' => 45, 'unknown' => 20, 'missing' => 10, 'error' => 5, 'waiting' => 45], 'authors' => ['indexed' => 560, 'unused' => 170, 'empty' => 80, 'unseen' => 100, 'waiting' => 90],
            'brands' => ['indexed' => 720, 'unused' => 120, 'other' => 40, 'empty' => 40, 'waiting' => 60], 'collections' => ['indexed' => 800, 'other' => 100, 'blocked' => 100], 'pages' => ['indexed' => 4, 'hidden' => 1],
        ];
        $rows = Db::all('SELECT id, path, kind FROM seo_index_pages ORDER BY id');
        Db::tx(function () use ($rows, $answers, $weights, $good): void {
            foreach ($rows as ['id' => $id, 'path' => $path, 'kind' => $kind]) {
                $answer = $path === '/' ? 'indexed' : $this->dice->weighted($weights[$kind] ?? ['indexed' => 88, 'unused' => 5, 'unseen' => 7]);
                if ($answer === 'waiting') {
                    continue;
                }
                $isRead = !in_array($answer, ['unseen', 'unknown', 'blocked'], true);
                $checked = time() - $this->dice->int(2 * self::HOUR, 4 * self::DAY);
                $result = $answers[$answer] + [
                    'crawled_at' => $isRead ? date(DATE_ATOM, $checked - $this->dice->int(self::HOUR, ($answer === 'indexed' ? 24 : 70) * self::DAY)) : null,
                    'google_canonical' => $answers[$answer] === $good ? Config::url($path) : ($answer === 'other' ? Config::url($this->dice->pick(array_filter($this->links[$path], static fn (string $other): bool => dirname($other) === '/product' && $other !== $path) ?: ['/shop'])) : null),
                    'own_canonical' => $isRead ? Config::url($path) : null,
                ];
                Db::update('seo_index_pages', [
                    'state' => States::of($result, $path), 'verdict' => $result['verdict'], 'coverage' => $result['coverage'], 'robots' => $result['robots'], 'indexing' => $result['indexing'], 'fetched' => $result['fetch'],
                    'crawled_at' => $isRead ? date('Y-m-d H:i:s', strtotime($result['crawled_at'])) : null, 'google_canonical' => $result['google_canonical'], 'own_canonical' => $result['own_canonical'], 'link' => $result['verdict'] === 'PASS' ? null : 'https://search-console.example/inspect', 'checked_at' => date('Y-m-d H:i:s', $checked),
                ], ['id' => $id]);
            }
            ['pages' => $pages, 'checked' => $checked, 'indexed' => $indexed] = array_map('intval', Db::one("SELECT COUNT(*) AS pages, SUM(state <> 'waiting') AS checked, SUM(state = 'indexed') AS indexed FROM seo_index_pages"));
            $days = [];
            for ($ago = 89; $ago >= 0; $ago--) {
                $way = 1 - $ago / 89;
                $all = $pages - (int) round(0.7 * $ago);
                $seen = min($all, (int) round($checked * min(1, 0.4 + 2.2 * $way))) - ($ago === 0 ? 0 : $this->dice->int(0, 4));
                $days[] = ['day' => $this->day($ago), 'pages' => $all, 'checked' => $seen, 'indexed' => $ago === 0 ? $indexed : min($seen, (int) round($seen * ($indexed / $checked - 0.17 * (1 - $way)) + $this->near(3)))];
            }
            Db::exec('DELETE FROM seo_index_days');
            Db::insertMany('seo_index_days', $days);
        });
    }

    // ── Links on other websites, missing addresses, redirects ───

    private function backlinks(): void
    {
        $rows = [];
        foreach (self::LINKS as $link) {
            [$domain, $page, $anchor, $target, $kind, $source, $state, $first] = $link;
            $checked = $state === 'waiting' ? null : time() - $this->dice->int(self::HOUR, 13 * self::DAY);
            $lost = $state === 'lost' ? $this->today - $link[9] * self::DAY + 41_000 : null;
            $rows[] = [
                'url' => "https://$domain$page", 'url_hash' => sha1("https://$domain$page"), 'domain' => $domain, 'target' => $target, 'anchor' => $anchor, 'kind' => $kind, 'state' => $state, 'source' => $source, 'message' => $link[8] ?? null,
                'first_seen_at' => $this->at($first, '09:00'), 'last_seen_at' => date('Y-m-d H:i:s', match ($state) { 'live' => $checked, 'lost' => $lost - 12 * self::DAY, default => $this->today - $first * self::DAY }),
                'lost_at' => $lost === null ? null : date('Y-m-d H:i:s', $lost), 'checked_at' => $checked === null ? null : date('Y-m-d H:i:s', $checked),
                'next_check_at' => date('Y-m-d H:i:s', $checked === null ? time() + self::HOUR : $checked + 14 * self::DAY), 'failures' => $state === 'unreachable' ? 3 : 0, 'target_status' => $checked === null || $target === '' ? null : (in_array($target, self::GONE, true) ? 404 : 200),
            ];
        }
        Db::insertMany('seo_backlinks', $rows);
    }

    private function addresses(): void
    {
        foreach ([[self::MISSES, 0], [self::IGNORED_MISSES, 1]] as [$misses, $isIgnored]) {
            foreach ($misses as $path => [$hits, $referrer, $ago]) {
                Db::insert('seo_misses', ['path' => $path, 'hits' => $hits, 'referrer' => $referrer, 'is_ignored' => $isIgnored, 'first_seen_at' => $this->at($ago + $this->dice->int(5, 60), '10:00'), 'last_seen_at' => date('Y-m-d H:i:s', time() - $ago * self::DAY - $this->dice->int(600, 9000))]);
            }
        }
        foreach (self::REDIRECTS as $from => [$to, $code, $hits]) {
            Db::insert('redirects', ['from_path' => $from, 'to_path' => $to, 'code' => $code, 'hits' => $hits]);
        }
    }

    // ── Speed ───────────────────────────────────────────────

    /** Every week one test of each kind of page, better from month to month; one of the last ones failed. */
    private function speed(): void
    {
        foreach (SpeedTests::templates() as $i => ['path' => $path]) {
            foreach (['mobile' => 62, 'desktop' => 88] as $strategy => $score) {
                for ($weeks = 9; $weeks >= 0; $weeks--) {
                    $got = min(99, $score + 3 * $i - 2 * $weeks + $this->dice->int(-3, 3));
                    $at = $this->at(7 * $weeks + 2, sprintf('04:%02d', 5 * $i));
                    $isFailed = $weeks === 0 && $i === 3 && $strategy === 'desktop';
                    Db::insert('seo_speed_tests', [
                        'path' => $path, 'strategy' => $strategy, 'status' => $isFailed ? 'failed' : 'done', 'score' => $isFailed ? null : $got, 'message' => $isFailed ? 'Google did not answer. Check the internet connection of the server and try again.' : null, 'created_at' => $at, 'started_at' => $at, 'finished_at' => $at,
                        'metrics' => $isFailed ? null : self::metrics($got, $strategy === 'mobile' ? 1.0 : 0.45),
                    ]);
                }
            }
        }
    }

    private static function metrics(int $score, float $size): array
    {
        $slow = (150 - $score) / 90;
        return [
            'lab' => ['lcp' => round(3400 * $slow * $size), 'cls' => round(0.04 * $slow, 3), 'fcp' => round(1750 * $slow * $size), 'ttfb' => round(520 * $slow), 'tbt' => round(240 * $slow * $size), 'si' => round(3100 * $slow * $size)],
            'field' => ['lcp' => ['value' => 2780, 'rating' => 'average'], 'inp' => ['value' => 165, 'rating' => 'fast'], 'cls' => ['value' => 0.06, 'rating' => 'fast']],
            'field_scope' => 'site',
            'advice' => array_slice(self::ADVICE, 0, $score > 90 ? 2 : 5),
        ];
    }

    /** What visitors with Chrome measured: the whole shop and its busiest pages; the others have too few visitors. */
    private function measurements(): void
    {
        $known = ['' => 1.0, '/' => 0.93, '/shop' => 1.12];
        $known += [SpeedTests::templates()[1]['path'] => 1.06];
        $rows = [];
        foreach (FieldData::pages() as ['path' => $path]) {
            foreach (['phone' => 1.0, 'computer' => 0.58] as $device => $size) {
                $factor = isset($known[$path]) && ($device === 'phone' || $path === '') ? $known[$path] * $size : null;
                $rows[] = ['path' => $path, 'device' => $device, 'checked_at' => $this->at(0, '00:40'), 'numbers' => $factor === null ? null : $this->measured($factor), 'history' => $factor === null ? null : $this->earlier($factor)];
            }
        }
        Db::insertMany('seo_field_data', $rows);
    }

    private function measured(float $factor): array
    {
        $metrics = [];
        foreach (self::PHONE as $name => $p75) {
            [, $good, $poor] = ChromeReport::METRICS[$name];
            $value = $name === 'cls' ? round($p75 * $factor, 2) : round($p75 * $factor);
            $share = max(38.0, min(96.0, round(75 + 32 * (1 - $value / $good), 1)));
            $bad = round((100 - $share) * 0.35, 1);
            $metrics[] = ['name' => $name, 'p75' => $value, 'rating' => $value <= $good ? 'good' : ($value <= $poor ? 'middling' : 'poor'), 'good' => $share, 'middling' => round(100 - $share - $bad, 1), 'poor' => $bad];
        }
        return ['from' => $this->day(30), 'to' => $this->day(3), 'metrics' => $metrics];
    }

    private function earlier(float $factor): array
    {
        return array_map(function (int $weeks) use ($factor): array {
            $slower = $factor * (1 + 0.022 * $weeks + $this->near(0.03));
            return ['to' => $this->day(3 + 7 * $weeks), 'lcp' => round(self::PHONE['lcp'] * $slower), 'inp' => round(self::PHONE['inp'] * $slower), 'cls' => round(self::PHONE['cls'] * $slower, 3)];
        }, range(24, 0));
    }

    // ── Periodic work, connection ───────────────────────────

    private function jobs(): void
    {
        $time = static fn (string $text): string => date('Y-m-d H:i:s', strtotime($text));
        $state = ['rankings' => ['site' => 'sc-domain:gimt.example', 'final' => $this->day(self::OPEN_DAYS), 'latest' => $this->day(1)], 'bing' => ['is_done' => true, 'found' => count(array_filter(self::LINKS, static fn (array $link): bool => $link[5] === 'bing'))]];
        foreach (['rankings' => ['-3 hours', '+9 hours'], 'indexing' => ['-25 minutes', '+35 minutes'], 'links' => ['-1 minute', '+1 minute'], 'bing' => ['-2 days', '+5 days'], 'visits' => ['-7 hours', '+17 hours'], 'vitals' => ['-18 hours', '+6 hours']] as $name => [$done, $next]) {
            Db::insert('seo_jobs', ['name' => $name, 'done_at' => $time($done), 'next_at' => $time($next), 'state' => $state[$name] ?? []]);
        }
    }

    /** Keys only when their services are played on this computer. @return bool whether the panel looks connected */
    public static function connect(): bool
    {
        $isLocal = static fn (string $name): bool => str_starts_with(Config::str($name), 'http://127.0.0.1:');
        array_map(Integrations::remove(...), ['google', 'bing']);
        if (!$isLocal('google.api') || !$isLocal('bing.api')) {
            return false;
        }
        $options = ['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA] + (PHP_OS_FAMILY === 'Windows' ? ['config' => dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf'] : []);
        $pair = openssl_pkey_new($options);
        openssl_pkey_export($pair, $privateKey, null, $options);
        if ((string) getenv('STUB_KEY') !== '') {
            file_put_contents(getenv('STUB_KEY'), openssl_pkey_get_details($pair)['key']);
        }
        Integrations::save('google', ['site' => 'sc-domain:gimt.example', 'client_email' => 'reader@test.iam.gserviceaccount.com', 'project_id' => 'sample', 'private_key_id' => 'sample'], ['private_key' => $privateKey, 'pagespeed_key' => 'AIzaTestTestTestTestTest1234']);
        Integrations::save('bing', ['site' => 'https://www.gimt.example/'], ['api_key' => 'abcdef0123456789abcdef0123456789']);
        return true;
    }

    private function near(float $spread): float
    {
        return $spread * (2 * $this->dice->fraction() - 1);
    }

    private function day(int $ago): string
    {
        return date('Y-m-d', strtotime("-$ago days", $this->today));
    }

    private function at(int $ago, string $time): string
    {
        return "{$this->day($ago)} $time:00";
    }
}

if (!str_starts_with((string) getenv('DB_NAME'), 'gimtstore_test')) {
    fwrite(STDERR, "Refusing to run: DB_NAME must name a database that begins with \"gimtstore_test\". Its SEO data is replaced.\n");
    exit(1);
}
require dirname(__DIR__) . '/src/bootstrap.php';
if (Config::str('db.name') !== getenv('DB_NAME')) {
    fwrite(STDERR, "Refusing to run: the shop would use another database.\n");
    exit(1);
}
$started = microtime(true);
FileCache::flush();
SampleSeo::fill((int) ($argv[1] ?? 7));
$isConnected = SampleSeo::connect();
FileCache::flush();
printf(
    "%s: %d site checks, %d words with %d days, %d pages of the index, %d links in %.1f s; %s\n",
    getenv('DB_NAME'), ...array_map(static fn (string $table): int => Db::value("SELECT COUNT(*) FROM $table"), ['seo_audits', 'seo_keywords', 'seo_keyword_days', 'seo_index_pages', 'seo_backlinks']),
    ...[microtime(true) - $started, $isConnected ? 'Google and Bing look connected' : 'not connected'],
);
