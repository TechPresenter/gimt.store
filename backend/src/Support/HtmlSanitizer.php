<?php
declare(strict_types=1);

namespace Gimt\Support;

use DOMDocument;
use DOMElement;
use DOMNode;
use DOMText;

/**
 * Allow-list cleaner for HTML written in the admin panel. The output is built from scratch: only known tags
 * and attributes are written and all text is escaped, so markup the parser misreads cannot slip through.
 */
final class HtmlSanitizer
{
    private const TAGS = [
        'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'a', 'img', 'blockquote', 'br', 'hr',
        'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    ];
    private const ALIASES = ['h1' => 'h2', 'h5' => 'h4', 'h6' => 'h4', 'b' => 'strong', 'i' => 'em'];
    private const BLOCKS = ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'table', 'blockquote', 'hr', 'section', 'article'];
    /** Removed together with their content; other unknown tags only lose the tag. */
    private const DROPPED = [
        'script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'title', 'head',
        'textarea', 'select', 'option', 'button', 'audio', 'video', 'canvas', 'noembed', 'noframes', 'xmp', 'plaintext',
    ];

    /** Clean HTML, or null when nothing is left. */
    public static function clean(?string $html): ?string
    {
        if ($html === null || trim($html) === '') {
            return null;
        }
        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $document->loadHTML('<?xml encoding="UTF-8"><html><body>' . mb_scrub($html) . '</body></html>', LIBXML_NONET | LIBXML_COMPACT);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $body = $document->getElementsByTagName('body')->item(0);
        $clean = $body === null ? '' : trim(self::children($body));
        return $clean === '' ? null : $clean;
    }

    private static function children(DOMNode $parent): string
    {
        $html = '';
        foreach ($parent->childNodes as $node) {
            $html .= match (true) {
                $node instanceof DOMText => htmlspecialchars($node->data, ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8'),
                $node instanceof DOMElement => self::element($node),
                default => '',
            };
        }
        return $html;
    }

    private static function element(DOMElement $element): string
    {
        $tag = strtolower($element->tagName);
        if (in_array($tag, self::DROPPED, true)) {
            return '';
        }
        $tag = self::ALIASES[$tag] ?? $tag;
        $content = self::children($element);
        if ($tag === 'div' && !self::hasBlock($element)) {
            $tag = 'p';
        }
        return match (true) {
            !in_array($tag, self::TAGS, true) => $content,
            $tag === 'br', $tag === 'hr' => "<$tag>",
            $tag === 'img' => self::image($element),
            $tag === 'a' => self::link($element, $content),
            in_array($tag, ['td', 'th'], true) => "<$tag" . self::spans($element) . ">$content</$tag>",
            trim($content, " \t\r\n\u{A0}") === '' => '',
            default => "<$tag>$content</$tag>",
        };
    }

    private static function link(DOMElement $element, string $content): string
    {
        $url = self::url($element->getAttribute('href'));
        if ($url === null || !preg_match('#^(https?://|mailto:|tel:\+?[\d()-]{3,20}$|/|\#|\?|[^:]*$)#i', $url)) {
            return $content;
        }
        $rel = preg_match('#^https?://#i', $url) ? ' rel="noopener"' : '';
        return '<a href="' . self::attribute($url) . "\"$rel>$content</a>";
    }

    private static function image(DOMElement $element): string
    {
        $url = self::url($element->getAttribute('src'));
        if ($url !== null && preg_match('#^[a-z0-9_-]+/[\w./-]+\.(webp|png|jpe?g)$#i', $url)) {
            $url = "/media/$url";
        }
        if ($url === null || str_contains($url, '..') || !preg_match('#^(https://|/media/|/images/)#i', $url)) {
            return '';
        }
        $html = '<img src="' . self::attribute($url) . '" alt="' . self::attribute($element->getAttribute('alt')) . '"';
        foreach (['width', 'height'] as $name) {
            $size = (int) $element->getAttribute($name);
            $html .= $size > 0 && $size <= 4000 ? " $name=\"$size\"" : '';
        }
        return $html . ' loading="lazy">';
    }

    private static function spans(DOMElement $element): string
    {
        $html = '';
        foreach (['colspan', 'rowspan'] as $name) {
            $span = (int) $element->getAttribute($name);
            $html .= $span > 1 && $span <= 100 ? " $name=\"$span\"" : '';
        }
        return $html;
    }

    /** Browsers ignore control characters and read "\" as "/", so both are removed or refused before the scheme check. */
    private static function url(string $url): ?string
    {
        $url = preg_replace('/[\x00-\x20\x7F\x{A0}\x{2028}\x{2029}]+/u', '', $url) ?? '';
        return $url === '' || str_contains($url, '\\') || str_starts_with($url, '//') ? null : $url;
    }

    private static function attribute(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function hasBlock(DOMElement $element): bool
    {
        foreach ($element->childNodes as $child) {
            if ($child instanceof DOMElement && in_array(strtolower($child->tagName), self::BLOCKS, true)) {
                return true;
            }
        }
        return false;
    }
}
