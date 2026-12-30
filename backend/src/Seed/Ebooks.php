<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Db;
use Gimt\Support\Uploads;
use RuntimeException;

/**
 * Demo files for the digital products: a short PDF and a two-page sample each, stored like uploaded e-books.
 * Their lessons are real but general; the publisher's files replace them in the admin panel.
 */
final class Ebooks
{
    private const LEFT = 56;
    private const RIGHT = Pdf::WIDTH - 56;
    private const BOTTOM = Pdf::HEIGHT - 72;
    private const NOTICE = 'This is a demo file. It shows how downloads work and will be replaced by the complete title.';

    private Pdf $pdf;
    private float $y = 0;

    private function __construct(private readonly array $product, private readonly string $color, private readonly string $accent)
    {
    }

    public static function run(): string
    {
        $art = array_column(Data::products(), 'art', 'sku');
        $lessons = Data::load('content/ebook-lessons');
        $products = Db::all(
            "SELECT p.id, p.sku, p.name, p.slug, p.subtitle, p.short_description, p.highlights, p.created_at, c.slug AS category,
                    (SELECT GROUP_CONCAT(a.name ORDER BY pa.sort_order SEPARATOR ', ') FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE pa.product_id = p.id) AS authors,
                    (SELECT GROUP_CONCAT(t.slug ORDER BY t.sort_order) FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE pt.product_id = p.id AND t.type = 'subject') AS subjects
             FROM products p JOIN categories c ON c.id = p.category_id WHERE p.type = 'digital' ORDER BY p.id",
        );
        $rows = [];
        foreach ($products as $product) {
            $subjects = array_filter(explode(',', $product['subjects'] ?? ''), static fn (string $slug): bool => isset($lessons['subjects'][$slug]));
            $chapters = [...array_map(static fn (string $slug): array => $lessons['subjects'][$slug], array_slice($subjects, 0, 3)), ...$lessons['study_skills']];
            $title = match ($product['category']) {
                'recorded-courses' => 'Course handbook',
                'practice-papers' => 'Practice papers',
                default => 'Complete e-book',
            };
            foreach ([false, true] as $isSample) {
                $book = new self($product, $art[$product['sku']]['c1'], $art[$product['sku']]['c2']);
                $rows[] = $book->write($isSample ? array_slice($chapters, 0, 1) : $chapters, $isSample, $title);
            }
        }
        Db::insertMany('digital_files', $rows);
        return count($rows) . ' files for ' . count($products) . ' digital products';
    }

    /** Stores the file and returns its digital_files row. */
    private function write(array $chapters, bool $isSample, string $title): array
    {
        $this->pdf = new Pdf($this->product['name'], $this->product['authors'] ?? 'GIMT.Store', (string) $this->product['subtitle']);
        $this->cover($isSample);
        if (!$isSample) {
            $this->about($chapters);
        }
        foreach ($chapters as $number => $chapter) {
            $this->chapter($number + 1, $chapter, $isSample);
        }
        $this->footers();

        $file = $this->pdf->output();
        $path = bin2hex(random_bytes(20)) . '.pdf';
        $target = Uploads::ebookPath($path);
        if (!is_dir(dirname($target))) {
            mkdir(dirname($target), 0775, true);
        }
        if (file_put_contents($target, $file) !== strlen($file)) {
            throw new RuntimeException("Cannot write $target");
        }
        return [
            'product_id' => $this->product['id'],
            'title' => $isSample ? 'Free sample' : $title,
            'storage_path' => $path,
            'original_name' => $this->product['slug'] . ($isSample ? '-sample' : '') . '.pdf',
            'size_bytes' => strlen($file),
            'sha256' => hash('sha256', $file),
            'is_sample' => $isSample,
            'sort_order' => $isSample ? 2 : 1,
            'created_at' => $this->product['created_at'],
        ];
    }

    private function cover(bool $isSample): void
    {
        $this->pdf->addPage('Cover');
        $this->pdf->box(0, 0, Pdf::WIDTH, 470, $this->color);
        $this->pdf->box(0, 470, Pdf::WIDTH, 8, $this->accent);
        $this->pdf->text(self::LEFT, 72, 'GIMT.Store', 16, '#FFFFFF', bold: true);
        $this->pdf->text(self::LEFT, 90, 'Your Complete Educational Store', 10, '#FFFFFF');

        $this->y = 210;
        $this->paragraph(preg_replace('/\s*\((?:E-book|PDF|Hindi E-book)\)$/', '', $this->product['name']), 32, '#FFFFFF', bold: true, leading: 1.2);
        $this->y += 6;
        $this->paragraph((string) $this->product['subtitle'], 15, '#FFFFFF');
        if ($this->product['authors'] !== null) {
            $this->pdf->text(self::LEFT, 440, $this->product['authors'], 12, '#FFFFFF', bold: true);
        }

        $this->y = 520;
        $this->paragraph($isSample ? 'Free sample: first lesson' : 'Personal copy', 13, $this->color, bold: true);
        $this->paragraph($this->product['short_description'], 11.5);
        $this->y += 10;
        $this->paragraph(self::NOTICE, 10, '#6B7280');
    }

    private function about(array $chapters): void
    {
        $this->pdf->addPage('Contents');
        $this->y = 80;
        $this->heading('Contents');
        foreach ($chapters as $number => [$title]) {
            $this->paragraph($number + 1 . '.  ' . $title, 12);
        }
        $this->y += 14;
        $this->heading('About this title');
        foreach (json_decode($this->product['highlights'], true) as $highlight) {
            $this->bullet($highlight);
        }
        $this->y += 14;
        $this->heading('Using this file');
        $this->bullet('Open the bookmarks panel of your PDF app to jump to a lesson.');
        $this->bullet('Print the pages with questions and write your answers by hand.');
        $this->bullet('This copy is for your personal study. Please do not share or upload it.');
    }

    /** @param array{0: string, 1: list<string>, 2: list<string>, 3: list<array{string, string}>} $chapter title, paragraphs, key points, questions with answers */
    private function chapter(int $number, array $chapter, bool $isSample): void
    {
        [$title, $paragraphs, $points, $questions] = $chapter;
        $this->pdf->addPage($title);
        $this->pdf->box(0, 0, Pdf::WIDTH, 6, $this->color);
        $this->pdf->text(self::LEFT, 62, ($isSample ? 'SAMPLE LESSON' : "LESSON $number"), 10, $this->color, bold: true);
        $this->y = 92;
        $this->paragraph($title, 22, '#111827', bold: true, leading: 1.2);
        $this->y += 8;
        foreach ($paragraphs as $text) {
            $this->paragraph($text, 11.5);
            $this->y += 5;
        }
        $this->heading('Key points');
        array_map($this->bullet(...), $points);
        $this->y += 10;
        $this->heading('Try it yourself');
        foreach ($questions as $index => [$question]) {
            $this->paragraph($index + 1 . '.  ' . $question, 11.5);
        }
        $this->y += 8;
        $this->paragraph('Answers: ' . implode('   ', array_map(static fn (int $index, array $q): string => $index + 1 . ') ' . $q[1], array_keys($questions), $questions)), 10, '#4B5563');
    }

    private function heading(string $text): void
    {
        $this->room(60);
        $this->y += 6;
        $this->paragraph($text, 14, $this->color, bold: true);
        $this->y += 2;
    }

    private function bullet(string $text): void
    {
        $this->room(16);
        $this->pdf->box(self::LEFT, $this->y - 6, 4, 4, $this->accent);
        $this->paragraph($text, 11.5, indent: 14);
    }

    private function paragraph(string $text, float $size, string $color = '#1F2937', bool $bold = false, float $indent = 0, float $leading = 1.45): void
    {
        foreach (Pdf::wrap($text, self::RIGHT - self::LEFT - $indent, $size, $bold) as $line) {
            $this->room($size);
            $this->pdf->text(self::LEFT + $indent, $this->y, $line, $size, $color, $bold);
            $this->y += $size * $leading;
        }
    }

    /** Starts a new page when less than $height is left. */
    private function room(float $height): void
    {
        if ($this->y + $height > self::BOTTOM) {
            $this->pdf->addPage();
            $this->y = 72;
        }
    }

    private function footers(): void
    {
        $count = $this->pdf->pageCount();
        for ($page = 1; $page < $count; $page++) {
            $this->pdf->text(self::LEFT, Pdf::HEIGHT - 36, 'gimt.store', 9, '#6B7280', page: $page);
            $label = 'Page ' . ($page + 1) . " of $count";
            $this->pdf->text(self::RIGHT - Pdf::width($label, 9), Pdf::HEIGHT - 36, $label, 9, '#6B7280', page: $page);
        }
    }
}
