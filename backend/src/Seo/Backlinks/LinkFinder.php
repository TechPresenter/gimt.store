<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use DOMDocument;
use DOMElement;
use Gimt\Seo\Site;

/** Finds the links to this shop in a page of another website. */
final class LinkFinder
{
    /** Words in "rel" that take the weight from a link, the most telling first. */
    private const KINDS = ['sponsored', 'ugc', 'nofollow'];
    /** Tags and attributes that are read here. */
    private const TAGS = ['a', 'area', 'img', 'meta'];
    private const ATTRIBUTES = ['href', 'rel', 'alt', 'name', 'content'];
    private const ATTRIBUTE = '[\s/=]*([^\s/>=]+)(?:\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>"\'][^\s>]*))?';

    /**
     * @param string $robotsHeader X-Robots-Tag of the answer
     * @return array<string, array{target: string, anchor: ?string, kind: string}> by page of the shop; of several links to
     *         one page, the one that counts for search engines
     * @throws WebException
     */
    public static function find(string $html, string $robotsHeader = ''): array
    {
        if (trim($html) === '') {
            return [];
        }
        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $document->loadHTML('<?xml encoding="UTF-8">' . self::plain(mb_scrub($html)), LIBXML_NONET | LIBXML_COMPACT);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $isClosed = self::isClosed($document, $robotsHeader);
        $links = [];
        foreach (['a', 'area'] as $tag) {
            foreach ($document->getElementsByTagName($tag) as $element) {
                $href = trim($element->getAttribute('href'));
                $target = preg_match('#^(?:https?:)?//#i', $href) === 1 ? Site::path($href) : null;
                if ($target === null || mb_strlen($target) > 255) {
                    continue;
                }
                $link = ['target' => $target, 'anchor' => self::words($element), 'kind' => self::kind($element, $isClosed)];
                if (!isset($links[$target]) || ($links[$target]['kind'] !== 'follow' && $link['kind'] === 'follow')) {
                    $links[$target] = $link;
                }
            }
        }
        return $links;
    }

    /**
     * Leaves out everything that is not read here. The parser compares every attribute of a tag with all others, so a page
     * made of one tag with some hundred thousand of them would keep the server busy for hours.
     */
    private static function plain(string $html): string
    {
        $pattern = '~<!--(?:[^-]++|-(?!->))*+(?:-->|\z)|<(script|style)(?=[\s/>])(?:[^<]++|<(?!/\1))*+(?:</\1[^>]*(?:>|\z)|\z)|<([a-z_:.][^\s/>]*)((?:' . self::ATTRIBUTE . '){0,100}+)[^>]*(?:>|\z)~i';
        return preg_replace_callback($pattern, static function (array $m): string {
            $tag = strtolower($m[2] ?? '');
            if (!in_array($tag, self::TAGS, true)) {
                return preg_match('/^[a-z][a-z0-9]*$/', $tag) === 1 ? "<$tag>" : '';
            }
            preg_match_all('~' . self::ATTRIBUTE . '~', $m[3], $attributes, PREG_SET_ORDER);
            foreach ($attributes as $attribute) {
                $name = strtolower($attribute[1]);
                $value = $attribute[2] ?? '';
                $value = in_array($value[0] ?? '', ['"', "'"], true) ? substr($value, 1, -1) : $value;
                $tag .= in_array($name, self::ATTRIBUTES, true) ? " $name=\"" . strtr($value, ['"' => '&quot;', '<' => '&lt;', '>' => '&gt;']) . '"' : '';
            }
            return "<$tag>";
        }, $html) ?? throw new WebException('This page cannot be read.');
    }

    /** "nofollow" for the whole page, in its head or in the answer of the server. */
    private static function isClosed(DOMDocument $document, string $robotsHeader): bool
    {
        $rules = $robotsHeader;
        foreach ($document->getElementsByTagName('meta') as $meta) {
            if (in_array(strtolower($meta->getAttribute('name')), ['robots', 'googlebot'], true)) {
                $rules .= ',' . $meta->getAttribute('content');
            }
        }
        return preg_match('/\b(?:nofollow|none)\b/i', $rules) === 1;
    }

    private static function kind(DOMElement $element, bool $isClosed): string
    {
        $rel = preg_split('/[\s,]+/', strtolower($element->getAttribute('rel')));
        return array_values(array_intersect(self::KINDS, $rel))[0] ?? ($isClosed ? 'nofollow' : 'follow');
    }

    /** The words people click on, or the description of the picture. */
    private static function words(DOMElement $element): ?string
    {
        $text = $element->textContent;
        foreach ($element->getElementsByTagName('img') as $image) {
            $text .= trim($text) === '' ? $image->getAttribute('alt') : '';
        }
        $text = trim(preg_replace('/\s+/u', ' ', $text . (trim($text) === '' ? $element->getAttribute('alt') : '')));
        return $text === '' ? null : mb_substr($text, 0, 255);
    }
}
