<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

/** Every problem the site check can report: how serious it is, what it means and how to fix it. */
final class Problems
{
    public const HIGH = 'high';
    public const MEDIUM = 'medium';
    public const LOW = 'low';

    /** Points a page loses for one problem of each kind; a page starts with 100. */
    public const POINTS = [self::HIGH => 30, self::MEDIUM => 8, self::LOW => 2];

    /** Problems of the words on a page; all others are about technology. */
    public const TEXTS = [
        'title_missing', 'title_duplicate', 'title_long', 'title_short', 'description_missing', 'description_duplicate', 'description_long', 'description_short',
        'h1_missing', 'h1_multiple', 'heading_order', 'thin_content', 'image_alt', 'jsonld_error', 'jsonld_advice', 'og_missing',
    ];

    /** code => [severity, title, why it matters, how to fix] */
    public const ALL = [
        // Whole site
        'robots_missing' => [self::HIGH, 'robots.txt does not open', 'Search engines read this file first. When the server answers with an error, Google may stop visiting the shop.', 'Open /robots.txt in a browser. If it shows an error, ask your developer to check the server.'],
        'sitemap_missing' => [self::HIGH, 'The sitemap does not open', 'The sitemap tells search engines which pages exist. Without it new products are found late.', 'Open /sitemap.xml in a browser. If it shows an error, ask your developer to check the server.'],
        'no_https' => [self::HIGH, 'The shop runs without https', 'Browsers warn visitors, and Google prefers secure pages.', 'Install a certificate on the server and set the shop address to https.'],

        // Can the page be opened and found?
        'page_error' => [self::HIGH, 'The page shows a server error', 'Visitors cannot use it, and search engines drop pages that keep failing.', 'Open the page. If the error stays, send the address to your developer.'],
        'page_missing' => [self::HIGH, 'A page in the sitemap does not exist', 'Search engines are sent to a page that answers "not found".', 'Publish the page again, or add a redirect to the page that replaces it.'],
        'redirect_loop' => [self::HIGH, 'Redirects go round in a circle', 'Nobody can open this address.', 'Open Redirects and remove or correct the entries for these addresses.'],
        'blocked_by_robots' => [self::HIGH, 'robots.txt blocks a page of the sitemap', 'The page is offered to search engines and forbidden at the same time, so they cannot read it.', 'Remove the rule from robots.txt under "Structured data & files".'],
        'home_hidden' => [self::HIGH, 'The homepage is hidden from search engines', 'It is marked "noindex", so the shop itself does not appear in search.', 'Open the meta editor, choose the homepage and switch "Hide from search engines" off.'],
        'canonical_broken' => [self::HIGH, 'The main address points to a page that does not work', 'Search engines are told that another page is the right one, but it cannot be opened or is hidden.', 'Ask your developer to correct the canonical link of this page.'],
        'broken_link' => [self::MEDIUM, 'A link leads to a page that does not exist', 'Visitors end in a dead end, and search engines waste time on it.', 'Edit the text or menu with the link, or add a redirect for the missing address.'],
        'noindex_in_sitemap' => [self::MEDIUM, 'A hidden page is in the sitemap', 'The sitemap recommends a page that asks not to be shown.', 'Decide which is right: show the page in the meta editor, or leave it hidden. Hidden pages leave the sitemap by themselves after some minutes.'],
        'redirect_in_sitemap' => [self::MEDIUM, 'The sitemap lists an address that moved', 'Search engines should get the final address straight away.', 'Correct the address of the record, or remove the redirect if it is no longer needed.'],
        'redirect_chain' => [self::MEDIUM, 'A redirect leads to another redirect', 'Every extra step costs time, and search engines give up after a few.', 'Open Redirects and let the first address lead straight to the last one.'],
        'link_to_redirect' => [self::LOW, 'A link leads to an old address', 'It works, but the visitor takes a detour.', 'Change the link to the new address.'],
        'canonical_missing' => [self::MEDIUM, 'No main address is given', 'The same page can be reached by several addresses, and Google has to guess which one to show.', 'Ask your developer to add a canonical link.'],
        'canonical_elsewhere' => [self::MEDIUM, 'The sitemap lists a page that names another page as the main one', 'Google will show the other page instead of this one.', 'If this page should appear in search, ask your developer to correct its canonical link.'],
        'orphan' => [self::MEDIUM, 'No page links here', 'Visitors cannot find it by clicking, and Google treats pages without links as unimportant.', 'Link it from a category, a collection or an article. "Links & images" suggests places.'],
        'deep' => [self::LOW, 'More than four clicks from the homepage', 'Pages far away from the homepage are visited less often.', 'Put it into a collection, or link it from a category or an article.'],

        // Search result
        'title_missing' => [self::HIGH, 'No title', 'The title is the blue line in Google. Without one Google makes something up.', 'Write a title in the meta editor.'],
        'title_duplicate' => [self::MEDIUM, 'Several pages share one title', 'People and Google cannot tell the pages apart.', 'Give every page its own title in the meta editor.'],
        'title_long' => [self::LOW, 'Title too long', 'Google cuts it off at about 60 letters.', 'Shorten it in the meta editor and put the important words first.'],
        'title_short' => [self::LOW, 'Very short title', 'There is room for more words that people search for.', 'Add what the page offers, such as the subject, class or exam.'],
        'description_missing' => [self::MEDIUM, 'No description', 'Google picks a sentence from the page, which often does not invite to click.', 'Write one or two sentences in the meta editor.'],
        'description_duplicate' => [self::LOW, 'Several pages share one description', 'The results look the same, so nobody knows which one to open.', 'Describe what is special about each page.'],
        'description_long' => [self::LOW, 'Description too long', 'Google shows two lines, about 150 letters, and cuts off the rest. This does no harm otherwise.', 'Put the important part first, or shorten it.'],
        'description_short' => [self::LOW, 'Very short description', 'There is room to say why somebody should open this page.', 'Add a sentence about the content, the price or the delivery.'],

        // Content
        'h1_missing' => [self::MEDIUM, 'No main heading', 'The main heading (H1) tells people and search engines what the page is about.', 'Add a heading to the page. Shop pages get theirs from the name of the record.'],
        'h1_multiple' => [self::LOW, 'More than one main heading', 'Google copes with it, but one clear heading helps people who use a screen reader.', 'Keep one H1 and use smaller headings for the rest.'],
        'heading_order' => [self::LOW, 'A heading level is skipped', 'For example an H4 straight after an H2. It has no effect on Google, but confuses screen readers.', 'Use the next smaller heading in the text editor.'],
        'thin_content' => [self::LOW, 'Very little text', 'There is no minimum length, but with a few words Google can hardly tell what the page offers.', 'Add a useful description: what it is, for whom, and what is inside.'],
        'image_alt' => [self::MEDIUM, 'Pictures without a description', 'Google Images and people who cannot see the picture need the alternative text.', 'Add the texts under "Links & images".'],
        'image_broken' => [self::MEDIUM, 'A picture does not load', 'Visitors see an empty place.', 'Upload the picture again.'],
        'image_heavy' => [self::LOW, 'Large pictures', 'Big files make the page slow on mobile data.', 'Upload the picture through the media library, which makes small versions of it.'],
        'image_unsized' => [self::LOW, 'Pictures without width and height', 'The page jumps while it loads. Google measures this (layout shift).', 'Insert pictures with the editor. For pictures of the design ask your developer.'],

        // Extras for search and sharing
        'jsonld_error' => [self::MEDIUM, 'Structured data is incomplete', 'Without the missing field Google does not show price, stock or breadcrumbs next to the result.', 'Fill in the missing value of the product, or check "Structured data & files".'],
        'jsonld_advice' => [self::LOW, 'Structured data could say more', 'Google recommends these fields. More of them make a richer result.', 'Add the value to the product, for example its ISBN or brand.'],
        'og_missing' => [self::LOW, 'No picture or title for sharing', 'WhatsApp and Facebook show a plain link.', 'Choose a picture in the meta editor.'],

        // Technology
        'slow' => [self::MEDIUM, 'The server answers slowly', 'It took more than 1.8 seconds until the page began to load.', 'Test the page under "Speed". If many pages are slow, ask your hosting company.'],
        'slowish' => [self::LOW, 'The server could answer faster', 'It took more than 0.8 seconds until the page began to load, which Google calls the limit of "good".', 'Test the page under "Speed".'],
        'too_big' => [self::HIGH, 'The page is larger than 2 MB', 'Google reads only the first 2 MB of the HTML and ignores the rest.', 'Show fewer products or sections on this page.'],
        'insecure_content' => [self::MEDIUM, 'Parts of the page load without https', 'Browsers block such parts or show a warning.', 'Change the address of the picture or script to https.'],
        'viewport_missing' => [self::MEDIUM, 'Not prepared for phones', 'Google looks at the phone version of every page first.', 'Ask your developer to add the viewport tag.'],
        'lang_missing' => [self::LOW, 'The language is not stated', 'Screen readers and translators have to guess it.', 'Ask your developer to add the language to the page.'],
    ];

    public static function severity(string $code): string
    {
        return self::ALL[$code][0];
    }

    /** @return array{code: string, severity: string, title: string, why: string, fix: string} */
    public static function describe(string $code): array
    {
        [$severity, $title, $why, $fix] = self::ALL[$code];
        return compact('code', 'severity', 'title', 'why', 'fix');
    }
}
