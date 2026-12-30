<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

use DOMDocument;
use DOMElement;
use DOMNode;
use DOMText;

/** What a search engine finds in the HTML of one page. */
final class PageReader
{
    private const SKIPPED = ['script', 'style', 'noscript', 'template', 'svg'];
    private const MAX_IMAGES = 300;

    /** @var list<string> */
    private array $ldBlocks = [];
    /** @var array<string, string> */
    private array $meta = [];
    /** @var list<array{level: int, text: string}> */
    private array $headings = [];
    /** @var array<string, bool> path => stands in the content (not in header, footer or menu) */
    private array $links = [];
    /** @var list<array{src: string, alt: ?string, sized: bool}> */
    private array $images = [];
    /** @var list<string> */
    private array $insecure = [];
    private ?string $title = null;
    private ?string $canonical = null;
    private ?string $lang = null;
    private int $canonicals = 0;
    private int $titles = 0;
    private int $words = 0;

    private function __construct(private readonly string $path)
    {
    }

    /**
     * @return array{title: ?string, titles: int, description: ?string, canonical: ?string, canonicals: int, robots: string, lang: ?string, viewport: bool,
     *     og: array<string, string>, twitter: ?string, headings: list<array{level: int, text: string}>, words: int, links: list<string>, menu: list<string>,
     *     images: list<array{src: string, alt: ?string, sized: bool}>, insecure: list<string>, types: list<string>, findings: list<array>}
     *     canonical and image addresses are absolute or as written; links are paths of this shop
     */
    public static function read(string $html, string $path, string $robotsHeader = ''): array
    {
        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $document->loadHTML('<?xml encoding="UTF-8">' . mb_scrub($html), LIBXML_NONET | LIBXML_COMPACT);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $page = new self($path);
        $page->walk($document, false, false);
        $jsonLd = JsonLdCheck::page($page->ldBlocks);
        $content = array_keys(array_filter($page->links));
        return [
            'title' => $page->title,
            'titles' => $page->titles,
            'description' => $page->meta['description'] ?? null,
            'canonical' => $page->canonical,
            'canonicals' => $page->canonicals,
            'robots' => strtolower(trim(($page->meta['robots'] ?? '') . ', ' . ($page->meta['googlebot'] ?? '') . ", $robotsHeader", ', ')),
            'lang' => $page->lang,
            'viewport' => isset($page->meta['viewport']),
            'og' => array_filter(['title' => $page->meta['og:title'] ?? '', 'description' => $page->meta['og:description'] ?? '', 'image' => $page->meta['og:image'] ?? ''], 'strlen'),
            'twitter' => $page->meta['twitter:card'] ?? null,
            'headings' => $page->headings,
            'words' => $page->words,
            'links' => array_map('strval', $content),
            'menu' => array_map('strval', array_keys(array_filter($page->links, static fn (bool $isContent): bool => !$isContent))),
            'images' => array_slice($page->images, 0, self::MAX_IMAGES),
            'insecure' => array_values(array_unique($page->insecure)),
            'types' => array_values(array_unique($jsonLd['types'])),
            'findings' => $jsonLd['findings'],
        ];
    }

    /** @param bool $isLayout inside the header, footer or menu of the shop; everything in <main> is content */
    private function walk(DOMNode $parent, bool $isLayout, bool $isMain): void
    {
        foreach ($parent->childNodes as $node) {
            if ($node instanceof DOMText) {
                $this->words += preg_match_all('/[\p{L}\p{N}][\p{L}\p{M}\p{N}’\'.-]*/u', $isLayout ? '' : $node->data);
            } elseif ($node instanceof DOMElement) {
                $this->element($node, strtolower($node->tagName), $isLayout, $isMain);
            }
        }
    }

    private function element(DOMElement $element, string $tag, bool $isLayout, bool $isMain): void
    {
        if ($tag === 'script' && $element->getAttribute('type') === 'application/ld+json') {
            $this->ldBlocks[] = $element->textContent;
        }
        if ($tag === 'script' || $tag === 'link' || $tag === 'iframe' || $tag === 'img') {
            $this->insecure($element->getAttribute($tag === 'link' ? 'href' : 'src'), $tag === 'link' ? $element->getAttribute('rel') : 'src');
        }
        match (true) {
            $tag === 'html' => $this->lang = $element->getAttribute('lang') ?: null,
            $tag === 'title' => $this->title($element),
            $tag === 'meta' => $this->meta[strtolower($element->getAttribute('name') ?: $element->getAttribute('property'))] ??= trim($element->getAttribute('content')),
            $tag === 'link' && strtolower($element->getAttribute('rel')) === 'canonical' => $this->canonical($element->getAttribute('href')),
            $tag === 'a' && $element->hasAttribute('href') => $this->link($element->getAttribute('href'), !$isLayout),
            $tag === 'img' => $this->image($element),
            preg_match('/^h[1-6]$/', $tag) === 1 && !$isLayout => $this->headings[] = ['level' => (int) $tag[1], 'text' => mb_substr(self::text($element), 0, 150)],
            default => null,
        };
        if (!in_array($tag, self::SKIPPED, true) && $tag !== 'title') {
            $isMain = $isMain || $tag === 'main';
            $this->walk($element, !$isMain && ($isLayout || in_array($tag, ['header', 'footer', 'nav', 'dialog'], true)), $isMain);
        }
    }

    private function title(DOMElement $element): void
    {
        $this->titles++;
        $this->title ??= self::text($element) ?: null;
    }

    private function canonical(string $href): void
    {
        $this->canonicals++;
        $this->canonical ??= $href;
    }

    private function link(string $href, bool $isContent): void
    {
        $path = Fetcher::path($href, $this->path);
        if ($path !== null && $path !== $this->path) {
            $this->links[$path] = ($this->links[$path] ?? false) || $isContent;
        }
    }

    private function image(DOMElement $element): void
    {
        $src = $element->getAttribute('src');
        if ($src !== '' && !str_starts_with($src, 'data:')) {
            $this->images[] = [
                'src' => $src,
                'alt' => $element->hasAttribute('alt') ? trim($element->getAttribute('alt')) : null,
                'sized' => $element->hasAttribute('width') && $element->hasAttribute('height') || str_contains($element->getAttribute('style'), 'position:absolute'),
            ];
        }
    }

    private function insecure(string $url, string $kind): void
    {
        if (str_starts_with(strtolower($url), 'http://') && in_array($kind, ['src', 'stylesheet', 'icon', 'preload'], true)) {
            $this->insecure[] = $url;
        }
    }

    private static function text(DOMElement $element): string
    {
        return trim(preg_replace('/\s+/u', ' ', $element->textContent));
    }
}
