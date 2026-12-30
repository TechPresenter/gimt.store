<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Email\Design;

/** Designs a campaign can start from: key => [name, description, icon, MailDesign]. */
$row = static fn (string $table, string $slug): ?int => Db::value("SELECT id FROM $table WHERE slug = ? LIMIT 1", [$slug]);
/** Products of a group of the shop; without the group, the bestsellers. */
$from = static function (string $source, string $slug, int $limit = 4, array $more = []) use ($row): array {
    $id = $row(['collection' => 'collections', 'category' => 'categories', 'term' => 'terms'][$source], $slug);
    return ['products', ($id === null ? ['source' => 'bestsellers'] : ['source' => $source, $source => $id]) + ['limit' => $limit] + $more];
};
$products = static fn (string $source, int $limit = 4, array $more = []): array => ['products', ['source' => $source, 'limit' => $limit] + $more];
$hero = static fn (string $eyebrow, string $title, string $text, string $button, string $url, string $image, string $alt, array $style = []): array => ['hero', ['eyebrow' => $eyebrow, 'title' => $title, 'text' => $text, 'button_label' => $button, 'button_url' => $url, 'image' => "/images/email/$image.png", 'image_alt' => $alt] + $style];
$intro = static fn (string $html): array => ['text', ['html' => $html], ['style' => ['padding_top' => 24]]];
$title = static fn (string $text): array => ['heading', ['text' => $text, 'size' => 'medium'], ['style' => ['padding_top' => 24]]];
$button = static fn (string $label, string $url): array => ['button', ['label' => $label, 'url' => $url], ['style' => ['padding_bottom' => 28]]];
$tile = static fn (string $heading, string $text, string $link, string $url): array => [['heading', ['text' => $heading, 'size' => 'small']], ['text', ['html' => "<p>$text</p>", 'size' => 'small']], ['button', ['label' => $link, 'url' => $url, 'style' => 'link', 'align' => 'left']]];
$help = ['notice', ['html' => '<p><strong>Not sure which one you need?</strong> Reply to this e-mail with the class or exam, and we will help you choose.</p>'], ['style' => ['padding_bottom' => 28]]];

return [
    'new_arrivals' => ['New arrivals', 'Shows the newest products', 'sparkles', Design::compose('New in the shop this week', 'Fresh books and study material, just unpacked.', [
        $hero('Just arrived', 'New on our shelves', 'The latest books, guides and study material in one look.', 'See all new products', '/collection/new-arrivals', 'exam-books', 'A stack of new books'),
        $intro('<p>Hello {{first_name|there}},</p><p>We have unpacked new titles. These are the latest:</p>'),
        $products('new', 6),
        $button('See all new products', '/collection/new-arrivals'),
    ])],
    'exam_season' => ['Exam season', 'Guides, practice papers and tips for exams', 'graduation-cap', Design::compose('Exams ahead? A calm plan helps', 'Practice papers, guides and four tips for the last weeks.', [
        $hero('Exam season', 'Prepare with a plan', 'Guides and practice papers for school and competitive exams.', 'Choose your exam', '/exams', 'cap', 'A graduation cap on a stack of books', ['background_from' => '#0d103a', 'background_to' => '#4c1d95']),
        $intro('<p>Hello {{first_name|there}},</p><p>The weeks before an exam feel shorter than they are. A simple plan makes them count:</p>'),
        ['list', ['items' => ['Write down every topic and mark the ones you find hard', 'Study the hard topics first, when you are fresh', 'Solve one practice paper a week with a clock next to you', 'Go through your mistakes the next day'], 'marker' => 'number']],
        $title('For your preparation'),
        $from('collection', 'exam-preparation', 6),
        $button('Find your exam', '/exams'),
        $help,
    ])],
    'back_to_school' => ['Back to school', 'Everything for the new session, for parents', 'school', Design::compose('Ready for the new session?', 'Textbooks, notebooks and bags in one order.', [
        $hero('Back to school', 'One list, one order', 'Textbooks, notebooks, geometry boxes and bags for the new session.', 'Start shopping', '/collection/back-to-school', 'backpack', 'A school backpack', ['background_from' => '#1d4ed8', 'background_to' => '#7c3aed']),
        $intro('<p>Dear parents,</p><p>A new session means a long list. Tick it off from home:</p>'),
        ['columns', ['layout' => '1-1-1', 'boxed' => true], ['columns' => [
            $tile('Books', 'Textbooks for every class', 'Shop books', '/category/books-textbooks'),
            $tile('Stationery', 'Notebooks, pens and more', 'Shop stationery', '/category/school-college-stationery'),
            $tile('Essentials', 'Bags, bottles and boxes', 'Shop essentials', '/category/student-essentials'),
        ]]],
        $title('Popular for the new session'),
        $from('collection', 'back-to-school', 6),
        $button('See everything for school', '/collection/back-to-school'),
        $help,
    ])],
    'combo_offer' => ['Combo offer', 'Sets that cost less than the single products', 'package', Design::compose('Buy the set, pay less', 'Books and kits that belong together, at one price.', [
        $hero('Combo packs', 'Better together', 'Sets of books and study material that cost less than buying each one alone.', 'See all combos', '/collection/combo-packs', 'thumbs-up', 'A thumbs-up'),
        $intro('<p>Hello {{first_name|there}},</p><p>If you need more than one book for the same subject, look at the sets first. You see what you save next to each price.</p>'),
        $products('combos', 4),
        $button('See all combos', '/collection/combo-packs'),
    ])],
    'festival_sale' => ['Festival sale', 'A colourful mail with a coupon', 'gift', Design::compose('A festive offer for you, {{first_name|friend}}', 'Happy shopping, and happy holidays with a good book.', [
        $hero('Festival offer', 'Celebrate with a good book', 'Gifts for children, students and everybody who loves to read.', 'Shop the offers', '/offers', 'stem', 'A learning kit', ['background_from' => '#9d174d', 'background_to' => '#ea580c', 'button_color' => '#ffffff', 'button_text' => '#9d174d']),
        $intro('<p>Hello {{first_name|there}},</p><p>We wish you and your family a bright festival. Here is a code for your next order:</p>'),
        ['coupon', ['source' => 'fixed']],
        $title('Our biggest discounts'),
        $products('discount', 6),
        $title('Gifts that teach something'),
        $from('category', 'stem-educational-kits', 2),
        $button('Shop the offers', '/offers'),
    ])],
    'ebook_launch' => ['E-book launch', 'Introduces new e-books', 'tablet-smartphone', Design::compose('Start reading in a minute', 'New e-books for your phone, tablet or laptop.', [
        $hero('New e-books', 'No parcel, no waiting', 'Pay, download, start reading: your e-books are in your library right after the payment.', 'See the e-books', '/ebooks', 'ebook', 'A tablet with an e-book', ['background_from' => '#0f766e', 'background_to' => '#4338ca']),
        $intro('<p>Hello {{first_name|there}},</p><p>These titles are now available as e-books:</p>'),
        $products('ebooks', 4),
        $title('How it works'),
        ['list', ['items' => ['Choose an e-book and pay online', 'Open "My library" in your account', 'Download the file and read it without internet'], 'marker' => 'number']],
        $button('See the e-books', '/ebooks'),
    ])],
    'institution_letter' => ['Letter to institutions', 'For schools, colleges, coaching centres and libraries', 'building-2', Design::compose('Books and supplies for your institution', 'One contact, one quotation, one delivery.', [
        ['heading', ['text' => 'Ordering for your institution?'], ['style' => ['padding_top' => 32]]],
        ['text', ['html' => '<p>Dear Sir or Madam,</p><p>{{store_name}} supplies schools, colleges, coaching centres and libraries with textbooks, stationery, lab material and learning kits.</p><p>Send us your list with titles and quantities. We check availability and send you a quotation.</p>']],
        ['columns', ['layout' => '1-2', 'valign' => 'middle'], ['columns' => [
            [['image', ['image' => '/images/email/institution.png', 'alt' => 'A school building']]],
            [['list', ['items' => ['Quotation by e-mail', 'GST invoice', 'Help with choosing titles', 'Custom book sets for each class']]]],
        ]]],
        $button('Ask for a quotation', '/bulk-order'),
        ['text', ['html' => '<p>Would you rather talk to somebody? Call {{support_phone}} ({{support_hours}}) or reply to this e-mail.</p><p>Kind regards<br>Your team at {{store_name}}</p>'], ['style' => ['padding_bottom' => 28]]],
    ])],
    'letter' => ['Plain letter', 'Only words, like a personal mail', 'mail', Design::compose('A short note from {{store_name}}', '', [
        ['text', ['html' => '<p>Hello {{first_name|there}},</p><p>Write your message here. Short paragraphs are easier to read on a phone.</p><p>One thought per paragraph is enough.</p><p>Kind regards<br>Your team at {{store_name}}</p>'], ['style' => ['padding_top' => 32, 'padding_bottom' => 32]]],
    ])],
    'reading_list' => ['Bestsellers', 'What other customers buy most', 'trophy', Design::compose('What other students are reading', 'The books and supplies ordered most.', [
        ['icon', ['icon' => 'book-open'], ['style' => ['padding_top' => 36]]],
        ['heading', ['text' => 'Ordered most often', 'align' => 'center']],
        ['text', ['html' => '<p>Hello {{first_name|there}}, if you are looking for your next book, start with the ones others choose again and again.</p>', 'align' => 'center']],
        $products('bestsellers', 6),
        $button('See all bestsellers', '/collection/best-sellers'),
    ])],
];
